export type LatLngPosition = [latitude: number, longitude: number]

/** Which kind of feature a map click creates. */
export type MapMode = 'waypoint' | 'zone'

export interface NoFlyZone {
  id: string
  /** Polygon corners; Leaflet closes the shape when drawing. */
  vertices: LatLngPosition[]
}

export interface MissionEstimate {
  distanceM: number
  flightTimeMin: number
  batteryUsedPct: number
  batteryRemainingPct: number
  isLowBattery: boolean
}
