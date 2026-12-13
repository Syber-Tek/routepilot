import { booleanIntersects, booleanPointInPolygon, distance, lineString, point, polygon } from '@turf/turf'
import type { LatLngPosition } from '../types/mission'

export const METERS_PER_DEG_LAT = 111_320

// Leaflet uses [lat, lng]; Turf and GeoJSON expect [lng, lat].
// Convert here only, so the rest of the app never mixes the two orders.
export function toLngLat([latitude, longitude]: LatLngPosition): [number, number] {
  return [longitude, latitude]
}

/** Great-circle distance between two map positions, in metres. */
export function distanceBetweenM(a: LatLngPosition, b: LatLngPosition): number {
  return distance(toLngLat(a), toLngLat(b), { units: 'meters' })
}

/** Total length of the waypoint path, in metres. */
export function pathDistanceM(waypoints: LatLngPosition[]): number {
  let totalM = 0
  for (let i = 1; i < waypoints.length; i += 1) {
    totalM += distanceBetweenM(waypoints[i - 1], waypoints[i])
  }
  return totalM
}

/** Turf needs the first and last corner of a polygon ring to be the same. */
export function closedRing(vertices: LatLngPosition[]): [number, number][] {
  const ring = vertices.map(toLngLat)
  if (ring.length > 0) ring.push(ring[0])
  return ring
}

/** Build a Turf polygon from map corners. Requires at least three corners. */
export function zonePolygon(vertices: LatLngPosition[]) {
  return polygon([closedRing(vertices)])
}

export function pointInZone(position: LatLngPosition, vertices: LatLngPosition[]): boolean {
  if (vertices.length < 3) return false
  return booleanPointInPolygon(point(toLngLat(position)), zonePolygon(vertices))
}

export function segmentIntersectsZone(a: LatLngPosition, b: LatLngPosition, vertices: LatLngPosition[]): boolean {
  if (vertices.length < 3) return false
  return booleanIntersects(lineString([toLngLat(a), toLngLat(b)]), zonePolygon(vertices))
}

/** Flat-earth offset in metres from an origin: [eastM, northM]. Good enough at city scale. */
export function toLocalMeters(origin: LatLngPosition, position: LatLngPosition): [number, number] {
  const originLatRad = origin[0] * (Math.PI / 180)
  const eastM = (position[1] - origin[1]) * METERS_PER_DEG_LAT * Math.cos(originLatRad)
  const northM = (position[0] - origin[0]) * METERS_PER_DEG_LAT
  return [eastM, northM]
}
