import { describe, expect, it } from 'vitest'
import { planRoute } from './planner'
import { segmentIntersectsZone } from './geo'
import type { LatLngPosition, NoFlyZone } from '../types/mission'

// Coordinates near Accra: 0.001° of latitude is roughly 111 m.
const start: LatLngPosition = [5.6020, -0.1870]
const goal: LatLngPosition = [5.6054, -0.1870]

function zone(vertices: LatLngPosition[]): NoFlyZone {
  return { id: `zone-${vertices.length}-${vertices[0][0]}`, vertices }
}

const middleZone = zone([
  [5.6030, -0.1880],
  [5.6030, -0.1860],
  [5.6044, -0.1860],
  [5.6044, -0.1880],
])

function expectNoZoneCrossing(path: LatLngPosition[], vertices: LatLngPosition[]): void {
  for (let i = 1; i < path.length; i += 1) {
    expect(segmentIntersectsZone(path[i - 1], path[i], vertices)).toBe(false)
  }
}

describe('planRoute', () => {
  it('plans a near-straight route when there are no zones', () => {
    const result = planRoute([start, goal], [])

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.path[0]).toEqual(start)
    expect(result.path[result.path.length - 1]).toEqual(goal)
    // The straight line is about 378 m; smoothing should stay close to it.
    expect(result.distanceM).toBeLessThan(450)
  })

  it('routes around a no-fly zone and never crosses it', () => {
    const result = planRoute([start, goal], [middleZone])

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expectNoZoneCrossing(result.path, middleZone.vertices)
    expect(result.distanceM).toBeGreaterThan(380)
  })

  it('fails explicitly when a waypoint is inside a zone', () => {
    const inside: LatLngPosition = [5.6037, -0.1870]
    const result = planRoute([start, inside], [middleZone])

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toMatch(/inside no-fly zone/)
  })

  it('fails explicitly when a wide zone wall blocks the way', () => {
    const wall = zone([
      [5.6028, -0.2000],
      [5.6028, -0.1700],
      [5.6046, -0.1700],
      [5.6046, -0.2000],
    ])
    const result = planRoute([start, goal], [wall])

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toMatch(/No safe route/)
  })

  it('passes through every waypoint in order', () => {
    const middle: LatLngPosition = [5.6030, -0.1850]
    const result = planRoute([start, middle, goal], [])

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.path).toContainEqual(middle)
    expect(result.path[0]).toEqual(start)
    expect(result.path[result.path.length - 1]).toEqual(goal)
  })

  it('returns the waypoints unchanged when there is nothing to route', () => {
    expect(planRoute([start], [])).toEqual({ ok: true, path: [start], distanceM: 0 })
    expect(planRoute([], [])).toEqual({ ok: true, path: [], distanceM: 0 })
  })
})
