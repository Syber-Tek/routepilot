import { pathDistanceM } from './geo'
import type { LatLngPosition, MissionEstimate } from '../types/mission'

// Deliberately simple model: wind, payload, climbing and turning are ignored.
export const CRUISE_SPEED_MPS = 10
export const MAX_ENDURANCE_MIN = 20
export const LOW_BATTERY_PCT = 20

/** Flight time in minutes for a distance at a cruise speed. */
export function flightTimeMin(distanceM: number, speedMps: number = CRUISE_SPEED_MPS): number {
  if (speedMps <= 0) return 0
  return distanceM / speedMps / 60
}

/** Battery used in percent of maximum endurance. */
export function batteryUsedPct(timeMin: number, enduranceMin: number = MAX_ENDURANCE_MIN): number {
  if (enduranceMin <= 0) return 0
  return (timeMin / enduranceMin) * 100
}

export function estimateMission(
  waypoints: LatLngPosition[],
  speedMps: number = CRUISE_SPEED_MPS,
  enduranceMin: number = MAX_ENDURANCE_MIN,
): MissionEstimate {
  const distanceM = pathDistanceM(waypoints)
  const timeMin = flightTimeMin(distanceM, speedMps)
  const usedPct = batteryUsedPct(timeMin, enduranceMin)
  const remainingPct = Math.max(0, 100 - usedPct)

  return {
    distanceM,
    flightTimeMin: timeMin,
    batteryUsedPct: usedPct,
    batteryRemainingPct: remainingPct,
    isLowBattery: waypoints.length > 1 && remainingPct < LOW_BATTERY_PCT,
  }
}
