// Drone profiles used by the planner and the flight simulation.
// Speeds are cruise speeds in m/s, endurance is in minutes at that speed.
export type DroneId = 'fpv' | 'racing' | 'cinematic'

export interface DroneSpec {
  id: DroneId
  name: string
  tagline: string
  cruiseSpeedMps: number
  maxSpeedMps: number
  enduranceMin: number
}

export const DRONES: DroneSpec[] = [
  {
    id: 'fpv',
    name: 'FPV Freestyle',
    tagline: 'Agile all-rounder with a camera up front',
    cruiseSpeedMps: 15,
    maxSpeedMps: 25,
    enduranceMin: 12,
  },
  {
    id: 'racing',
    name: 'Racing Quad',
    tagline: 'The fastest option, but thirsty',
    cruiseSpeedMps: 30,
    maxSpeedMps: 45,
    enduranceMin: 7,
  },
  {
    id: 'cinematic',
    name: 'Long-Range FPV',
    tagline: 'Rocket-style cruiser built for distance',
    cruiseSpeedMps: 22,
    maxSpeedMps: 35,
    enduranceMin: 28,
  },
]

export const DEFAULT_DRONE_ID: DroneId = 'fpv'

export function droneById(id: DroneId): DroneSpec {
  return DRONES.find((drone) => drone.id === id) ?? DRONES[0]
}

/** Distance the drone can fly on a full battery, in metres. */
export function rangeM(drone: DroneSpec): number {
  return drone.cruiseSpeedMps * drone.enduranceMin * 60
}
