import { describe, expect, it } from 'vitest'
import { positionAtDistance, remainingWaypoints } from './flight'
import type { LatLngPosition } from '../types/mission'

// 0.001° of latitude is roughly 111 m.
const a: LatLngPosition = [5.6000, -0.187]
const b: LatLngPosition = [5.6010, -0.187]
const c: LatLngPosition = [5.6020, -0.187]
const path = [a, b, c]

describe('positionAtDistance', () => {
  it('clamps to the ends', () => {
    expect(positionAtDistance(path, -10)).toEqual(a)
    expect(positionAtDistance(path, 10_000)).toEqual(c)
  })

  it('interpolates between vertices', () => {
    const middle = positionAtDistance(path, 111)
    expect(middle[0]).toBeCloseTo(5.601, 3)
    expect(middle[1]).toBeCloseTo(-0.187, 5)
  })
})

describe('remainingWaypoints', () => {
  it('drops waypoints already passed', () => {
    // b is about 111 m in, so at 150 m only c is still ahead.
    expect(remainingWaypoints([a, b, c], path, 150)).toEqual([c])
  })

  it('keeps everything ahead at the start', () => {
    // The start point itself is where the drone already is, so it is not "remaining".
    expect(remainingWaypoints([a, b, c], path, 0)).toEqual([b, c])
  })

  it('keeps a loop target that appears again at the end', () => {
    const loopPath = [a, b, a]
    expect(remainingWaypoints([a, b, a], loopPath, 150)).toEqual([a])
  })

  it('returns nothing after the end', () => {
    expect(remainingWaypoints([a, b, c], path, 500)).toEqual([])
  })
})
