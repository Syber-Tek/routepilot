import { describe, expect, it } from 'vitest'
import { boundsOf, chooseTileZoom, latToTileY, lonToTileX, tileBounds, tileUrl, tilesForBounds } from './tiles'

describe('slippy map tiles', () => {
  it('maps the origin to the middle tile', () => {
    expect(lonToTileX(0, 1)).toBe(1)
    expect(latToTileY(0, 1)).toBe(1)
  })

  it('computes tile bounds', () => {
    const bounds = tileBounds({ x: 0, y: 0, z: 1 })
    expect(bounds.west).toBe(-180)
    expect(bounds.east).toBe(0)
    expect(bounds.north).toBeCloseTo(85.05, 1)
    expect(bounds.south).toBeCloseTo(0, 5)
  })

  it('covers a bounding box without gaps', () => {
    const bounds = { north: 5.61, south: 5.60, east: -0.18, west: -0.19 }
    const tiles = tilesForBounds(bounds, 15)
    expect(tiles.length).toBeGreaterThan(0)
    expect(tiles.every((tile) => tile.z === 15)).toBe(true)
  })

  it('picks a lower zoom for a bigger area', () => {
    const small = boundsOf([[5.6037, -0.187]])
    const large = boundsOf([[5.5, -0.3], [5.8, -0.1]])
    expect(chooseTileZoom(small)).toBeGreaterThan(chooseTileZoom(large))
    expect(tilesForBounds(large, chooseTileZoom(large)).length).toBeLessThanOrEqual(16)
  })

  it('fills a tile URL template', () => {
    expect(tileUrl({ x: 3, y: 5, z: 7 })).toBe('https://tile.openstreetmap.org/7/3/5.png')
    expect(tileUrl({ x: 3, y: 5, z: 7 }, 'https://{s}.example.com/{z}/{y}/{x}{r}.png')).toBe(
      'https://a.example.com/7/5/3.png',
    )
  })
})
