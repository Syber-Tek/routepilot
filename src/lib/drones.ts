// Drone profiles used by the planner and the flight simulation.
// Speeds are cruise speeds in m/s, endurance is in minutes at that speed.
export type DroneId =
  | 'fpv'
  | 'racing'
  | 'cinematic'
  | 'whoop'
  | 'heavy'
  | 'dji-mini'
  | 'dji-mavic'
  | 'dji-avata'
  | 'dji-fpv'
  | 'record'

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
    tagline: 'Very fast, but thirsty',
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
  {
    id: 'whoop',
    name: 'Tiny Whoop',
    tagline: 'Ducted props, happy indoors and up close',
    cruiseSpeedMps: 6,
    maxSpeedMps: 10,
    enduranceMin: 5,
  },
  {
    id: 'heavy',
    name: 'Heavy-Lift Cargo',
    tagline: 'Slow, steady, carries a payload',
    cruiseSpeedMps: 8,
    maxSpeedMps: 12,
    enduranceMin: 35,
  },
  {
    id: 'dji-mini',
    name: 'DJI Mini 4 Pro',
    tagline: 'Pocket camera drone, under 250 g',
    cruiseSpeedMps: 10,
    maxSpeedMps: 16,
    enduranceMin: 34,
  },
  {
    id: 'dji-mavic',
    name: 'DJI Mavic 3 Pro',
    tagline: 'Three-camera flagship',
    cruiseSpeedMps: 12,
    maxSpeedMps: 21,
    enduranceMin: 43,
  },
  {
    id: 'dji-avata',
    name: 'DJI Avata 2',
    tagline: 'Cinewhoop FPV with full prop guards',
    cruiseSpeedMps: 14,
    maxSpeedMps: 27,
    enduranceMin: 23,
  },
  {
    id: 'dji-fpv',
    name: 'DJI FPV',
    tagline: 'Hybrid FPV cruiser, 140 km/h top speed',
    cruiseSpeedMps: 20,
    maxSpeedMps: 39,
    enduranceMin: 20,
  },
  {
    // Real Guinness record: 657.59 km/h (408.60 mph), Cape Town, 11 Dec 2025.
    // Endurance is a simulated guess for this demo, not an official figure.
    id: 'record',
    name: 'Peregreen V4',
    tagline: 'Guinness record holder: 657.59 km/h',
    cruiseSpeedMps: 60,
    maxSpeedMps: 182.7,
    enduranceMin: 3,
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

/** m/s to km/h, for display next to the m/s figures. */
export function toKmh(speedMps: number): number {
  return speedMps * 3.6
}
