import { booleanIntersects, booleanPointInPolygon, buffer, lineString, point } from '@turf/turf'
import type { Feature, MultiPolygon, Polygon } from 'geojson'
import type { LatLngPosition, NoFlyZone } from '../types/mission'
import { pathDistanceM, pointInZone, toLngLat, zonePolygon } from './geo'

// A course grid keeps A* cheap enough to run in the browser on every change.
export const GRID_STEP_M = 25
// Zones are inflated by this margin when routing, so the drone keeps clear of them.
export const SAFETY_MARGIN_M = 30
const MAX_GRID_CELLS = 60_000
const GRID_PADDING_M = 200
const METERS_PER_DEG_LAT = 111_320

export type RouteResult =
  | { ok: true; path: LatLngPosition[]; distanceM: number }
  | { ok: false; reason: string }

type BlockedArea = Feature<Polygon | MultiPolygon>

/** Fast flat-earth distance, only used as an A* heuristic. */
function approxDistanceM(a: LatLngPosition, b: LatLngPosition): number {
  const midLatRad = ((a[0] + b[0]) / 2) * (Math.PI / 180)
  const dLatM = (b[0] - a[0]) * METERS_PER_DEG_LAT
  const dLngM = (b[1] - a[1]) * METERS_PER_DEG_LAT * Math.cos(midLatRad)
  return Math.hypot(dLatM, dLngM)
}

function buildBlockedAreas(zones: NoFlyZone[]): BlockedArea[] {
  return zones
    .filter((zone) => zone.vertices.length >= 3)
    .map((zone) => buffer(zonePolygon(zone.vertices), SAFETY_MARGIN_M, { units: 'meters' }))
    .filter((area): area is BlockedArea => area !== undefined)
}

function isBlocked(position: LatLngPosition, areas: BlockedArea[]): boolean {
  const turfPoint = point(toLngLat(position))
  return areas.some((area) => booleanPointInPolygon(turfPoint, area))
}

function segmentBlocked(a: LatLngPosition, b: LatLngPosition, areas: BlockedArea[]): boolean {
  const segment = lineString([toLngLat(a), toLngLat(b)])
  return areas.some((area) => booleanIntersects(segment, area))
}

/** Binary min-heap so A* does not scan the whole open set on every step. */
class MinHeap {
  private heap: { cell: number; priority: number }[] = []

  get size(): number {
    return this.heap.length
  }

  push(cell: number, priority: number): void {
    this.heap.push({ cell, priority })
    let index = this.heap.length - 1
    while (index > 0) {
      const parent = (index - 1) >> 1
      if (this.heap[parent].priority <= this.heap[index].priority) break
      ;[this.heap[parent], this.heap[index]] = [this.heap[index], this.heap[parent]]
      index = parent
    }
  }

  pop(): number {
    const top = this.heap[0]
    const last = this.heap.pop()
    if (this.heap.length > 0 && last) {
      this.heap[0] = last
      let index = 0
      for (;;) {
        const left = index * 2 + 1
        const right = left + 1
        let smallest = index
        if (left < this.heap.length && this.heap[left].priority < this.heap[smallest].priority) smallest = left
        if (right < this.heap.length && this.heap[right].priority < this.heap[smallest].priority) smallest = right
        if (smallest === index) break
        ;[this.heap[smallest], this.heap[index]] = [this.heap[index], this.heap[smallest]]
        index = smallest
      }
    }
    return top.cell
  }
}

/** Shortcut a grid path, but only keep a shortcut if it clears every zone. */
function smoothPath(path: LatLngPosition[], areas: BlockedArea[]): LatLngPosition[] {
  if (path.length <= 2) return path

  const smoothed: LatLngPosition[] = [path[0]]
  let from = 0
  while (from < path.length - 1) {
    let to = path.length - 1
    while (to > from + 1 && segmentBlocked(path[from], path[to], areas)) to -= 1
    smoothed.push(path[to])
    from = to
  }
  return smoothed
}

function planLeg(start: LatLngPosition, goal: LatLngPosition, areas: BlockedArea[]): LatLngPosition[] | null {
  const midLatRad = ((start[0] + goal[0]) / 2) * (Math.PI / 180)
  const latPad = GRID_PADDING_M / METERS_PER_DEG_LAT
  const lngPad = GRID_PADDING_M / (METERS_PER_DEG_LAT * Math.cos(midLatRad))
  const minLat = Math.min(start[0], goal[0]) - latPad
  const maxLat = Math.max(start[0], goal[0]) + latPad
  const minLng = Math.min(start[1], goal[1]) - lngPad
  const maxLng = Math.max(start[1], goal[1]) + lngPad

  let latStep = GRID_STEP_M / METERS_PER_DEG_LAT
  let lngStep = GRID_STEP_M / (METERS_PER_DEG_LAT * Math.cos(midLatRad))
  let rows = Math.max(2, Math.ceil((maxLat - minLat) / latStep) + 1)
  let cols = Math.max(2, Math.ceil((maxLng - minLng) / lngStep) + 1)

  // A long leg must not explode the grid, so grow the cells instead.
  if (rows * cols > MAX_GRID_CELLS) {
    const scale = Math.sqrt((rows * cols) / MAX_GRID_CELLS)
    latStep *= scale
    lngStep *= scale
    rows = Math.max(2, Math.ceil((maxLat - minLat) / latStep) + 1)
    cols = Math.max(2, Math.ceil((maxLng - minLng) / lngStep) + 1)
  }

  const positionAt = (row: number, col: number): LatLngPosition => [minLat + row * latStep, minLng + col * lngStep]
  const toRow = (lat: number) => Math.min(rows - 1, Math.max(0, Math.round((lat - minLat) / latStep)))
  const toCol = (lng: number) => Math.min(cols - 1, Math.max(0, Math.round((lng - minLng) / lngStep)))

  const startIdx = toRow(start[0]) * cols + toCol(start[1])
  const goalIdx = toRow(goal[0]) * cols + toCol(goal[1])

  const blocked = new Uint8Array(rows * cols)
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (isBlocked(positionAt(row, col), areas)) blocked[row * cols + col] = 1
    }
  }
  // The waypoints themselves were checked against the raw zones, so keep their cells usable.
  blocked[startIdx] = 0
  blocked[goalIdx] = 0

  if (startIdx === goalIdx) return [start, goal]

  const stepM = latStep * METERS_PER_DEG_LAT
  const gScore = new Float64Array(rows * cols).fill(Infinity)
  const cameFrom = new Int32Array(rows * cols).fill(-1)
  const closed = new Uint8Array(rows * cols)
  const open = new MinHeap()

  gScore[startIdx] = 0
  open.push(startIdx, approxDistanceM(start, goal) / stepM)

  // 8 directions. Diagonals are only allowed when both sides are open, so a
  // corner between two blocked cells cannot be cut through.
  const directions = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [-1, 1], [1, -1], [1, 1],
  ]

  while (open.size > 0) {
    const current = open.pop()
    if (current === goalIdx) break
    if (closed[current]) continue
    closed[current] = 1

    const row = Math.floor(current / cols)
    const col = current % cols

    for (const [dr, dc] of directions) {
      const nextRow = row + dr
      const nextCol = col + dc
      if (nextRow < 0 || nextRow >= rows || nextCol < 0 || nextCol >= cols) continue

      const nextIdx = nextRow * cols + nextCol
      if (blocked[nextIdx] || closed[nextIdx]) continue

      const diagonal = dr !== 0 && dc !== 0
      if (diagonal && (blocked[row * cols + nextCol] || blocked[nextRow * cols + col])) continue

      const tentative = gScore[current] + (diagonal ? Math.SQRT2 : 1)
      if (tentative >= gScore[nextIdx]) continue

      gScore[nextIdx] = tentative
      cameFrom[nextIdx] = current
      open.push(nextIdx, tentative + approxDistanceM(positionAt(nextRow, nextCol), goal) / stepM)
    }
  }

  if (cameFrom[goalIdx] === -1) return null

  const cellPath: LatLngPosition[] = []
  let current = goalIdx
  while (current !== -1) {
    cellPath.push(positionAt(Math.floor(current / cols), current % cols))
    if (current === startIdx) break
    current = cameFrom[current]
  }
  cellPath.reverse()
  // Snap the ends to the real waypoints so legs join cleanly.
  cellPath[0] = start
  cellPath[cellPath.length - 1] = goal

  return smoothPath(cellPath, areas)
}

/**
 * Plan a route through every waypoint in order, avoiding all no-fly zones
 * plus their safety margin. Returns an explicit failure when no safe route
 * exists; callers must never draw a straight line instead.
 */
export function planRoute(waypoints: LatLngPosition[], zones: NoFlyZone[]): RouteResult {
  if (waypoints.length < 2) {
    return { ok: true, path: waypoints, distanceM: 0 }
  }

  for (let i = 0; i < waypoints.length; i += 1) {
    const zoneIndex = zones.findIndex((zone) => pointInZone(waypoints[i], zone.vertices))
    if (zoneIndex !== -1) {
      return { ok: false, reason: `Waypoint ${i + 1} is inside no-fly zone ${zoneIndex + 1}.` }
    }
  }

  const areas = buildBlockedAreas(zones)
  const path: LatLngPosition[] = [waypoints[0]]

  for (let i = 1; i < waypoints.length; i += 1) {
    const leg = planLeg(waypoints[i - 1], waypoints[i], areas)
    if (!leg) {
      return { ok: false, reason: `No safe route between waypoint ${i} and ${i + 1}.` }
    }
    path.push(...leg.slice(1))
  }

  return { ok: true, path, distanceM: pathDistanceM(path) }
}
