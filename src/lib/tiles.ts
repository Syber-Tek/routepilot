import type { LatLngPosition } from '../types/mission'

/** A slippy-map tile reference (OSM/Web Mercator). */
export interface TileRef {
  x: number
  y: number
  z: number
}

export interface TileBounds {
  north: number
  south: number
  east: number
  west: number
}

/** Longitude to fractional tile column at a zoom level. */
export function lonToTileX(lng: number, zoom: number): number {
  return ((lng + 180) / 360) * 2 ** zoom
}

/** Latitude to fractional tile row at a zoom level (Mercator). */
export function latToTileY(lat: number, zoom: number): number {
  const latRad = (lat * Math.PI) / 180
  return ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * 2 ** zoom
}

/** Latitude/longitude covered by one tile. */
export function tileBounds({ x, y, z }: TileRef): TileBounds {
  const n = 2 ** z
  const west = (x / n) * 360 - 180
  const east = ((x + 1) / n) * 360 - 180
  const north = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI
  const south = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 1)) / n))) * 180) / Math.PI
  return { north, south, east, west }
}

/** Every tile needed to cover a bounding box at a zoom level. */
export function tilesForBounds(bounds: TileBounds, zoom: number): TileRef[] {
  const maxIndex = 2 ** zoom - 1
  const clamp = (value: number) => Math.min(maxIndex, Math.max(0, value))
  const x0 = clamp(Math.floor(lonToTileX(bounds.west, zoom)))
  const x1 = clamp(Math.floor(lonToTileX(bounds.east, zoom)))
  const y0 = clamp(Math.floor(latToTileY(bounds.north, zoom)))
  const y1 = clamp(Math.floor(latToTileY(bounds.south, zoom)))

  const tiles: TileRef[] = []
  for (let x = x0; x <= x1; x += 1) {
    for (let y = y0; y <= y1; y += 1) {
      tiles.push({ x, y, z: zoom })
    }
  }
  return tiles
}

/** Highest zoom whose tile count stays within the budget, so we fetch few tiles. */
export function chooseTileZoom(bounds: TileBounds, maxTiles = 16): number {
  for (let zoom = 18; zoom >= 3; zoom -= 1) {
    if (tilesForBounds(bounds, zoom).length <= maxTiles) return zoom
  }
  return 3
}

/** Bounding box of a set of positions. */
export function boundsOf(positions: LatLngPosition[]): TileBounds {
  const lats = positions.map(([latitude]) => latitude)
  const lngs = positions.map(([, longitude]) => longitude)
  return {
    north: Math.max(...lats),
    south: Math.min(...lats),
    east: Math.max(...lngs),
    west: Math.min(...lngs),
  }
}

/** Tile URL for a template such as OpenStreetMap's raster tiles. */
export function tileUrl({ x, y, z }: TileRef, template = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'): string {
  return template
    .replace('{s}', 'a')
    .replace('{z}', String(z))
    .replace('{x}', String(x))
    .replace('{y}', String(y))
    .replace('{r}', '')
}
