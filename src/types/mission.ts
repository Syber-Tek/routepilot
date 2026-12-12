export type LatLngPosition = [latitude: number, longitude: number]

export interface MissionEstimate {
  distanceM: number
  flightTimeMin: number
  batteryUsedPct: number
  batteryRemainingPct: number
  isLowBattery: boolean
}
