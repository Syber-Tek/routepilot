import type { LatLngPosition } from '../types/mission'
import { distanceBetweenM } from './geo'

/**
 * Position at a given distance along a path, clamped to its ends.
 * Linear interpolation is fine here because map segments are short.
 */
export function positionAtDistance(path: LatLngPosition[], distanceM: number): LatLngPosition {
  if (path.length === 0) return [0, 0]
  if (path.length === 1 || distanceM <= 0) return path[0]

  let remainingM = distanceM
  for (let i = 1; i < path.length; i += 1) {
    const segmentM = distanceBetweenM(path[i - 1], path[i])
    if (remainingM <= segmentM) {
      const ratio = segmentM === 0 ? 0 : remainingM / segmentM
      const [latA, lngA] = path[i - 1]
      const [latB, lngB] = path[i]
      return [latA + (latB - latA) * ratio, lngA + (lngB - lngA) * ratio]
    }
    remainingM -= segmentM
  }
  return path[path.length - 1]
}

/**
 * Waypoints the drone has not passed yet on its flight path, in mission order.
 * Waypoints are leg endpoints, so they appear on the path in order.
 */
export function remainingWaypoints(
  waypoints: LatLngPosition[],
  path: LatLngPosition[],
  flownM: number,
): LatLngPosition[] {
  const cumulativeM: number[] = [0]
  for (let i = 1; i < path.length; i += 1) {
    cumulativeM[i] = cumulativeM[i - 1] + distanceBetweenM(path[i - 1], path[i])
  }

  const remaining: LatLngPosition[] = []
  let searchFrom = 0
  for (const waypoint of waypoints) {
    let onPath = -1
    for (let i = searchFrom; i < path.length; i += 1) {
      if (path[i][0] === waypoint[0] && path[i][1] === waypoint[1]) {
        onPath = i
        break
      }
    }
    if (onPath === -1) {
      remaining.push(waypoint)
      continue
    }
    searchFrom = onPath + 1
    if (cumulativeM[onPath] > flownM) remaining.push(waypoint)
  }
  return remaining
}
