import { describe, expect, it } from 'vitest'
import { estimateMission } from './battery'
import { DRONES, droneById, rangeM } from './drones'
import type { LatLngPosition } from '../types/mission'

const route: LatLngPosition[] = [
  [5.6020, -0.1870],
  [5.6054, -0.1870],
]

describe('drone profiles', () => {
  it('has unique ids and sensible specs', () => {
    expect(new Set(DRONES.map((drone) => drone.id)).size).toBe(DRONES.length)
    for (const drone of DRONES) {
      expect(drone.cruiseSpeedMps).toBeGreaterThan(0)
      expect(drone.cruiseSpeedMps).toBeLessThanOrEqual(drone.maxSpeedMps)
      expect(drone.enduranceMin).toBeGreaterThan(0)
      expect(rangeM(drone)).toBeGreaterThan(0)
    }
  })

  it('falls back to the first drone for an unknown id', () => {
    expect(droneById('unknown' as never)).toBe(DRONES[0])
  })
})

describe('estimateMission with drone specs', () => {
  it('halves the flight time at double the cruise speed', () => {
    const slow = estimateMission(route, 10, 20)
    const fast = estimateMission(route, 20, 20)
    expect(fast.flightTimeMin).toBeCloseTo(slow.flightTimeMin / 2, 5)
    expect(fast.batteryUsedPct).toBeCloseTo(slow.batteryUsedPct / 2, 5)
  })

  it('uses more battery with a shorter endurance', () => {
    const shortRange = estimateMission(route, 20, 10)
    const longRange = estimateMission(route, 20, 20)
    expect(shortRange.batteryUsedPct).toBeCloseTo(longRange.batteryUsedPct * 2, 5)
  })
})
