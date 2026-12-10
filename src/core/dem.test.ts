import { describe, expect, it } from 'vitest'
import {
  decodeTerrarium,
  ElevationGrid,
  lonLatToWorldPixel,
  loadElevationGrid,
  planTileRange,
  TILE_SIZE,
  tileCount,
} from './dem'

describe('decodeTerrarium', () => {
  it('decodes metres from RGB', () => {
    // 128 * 256 + 0 + 0 - 32768 = 0 m. R=130, G=10, B=128 gives 512 + 10 + 0.5 m.
    const rgba = new Uint8ClampedArray([128, 0, 0, 255, 130, 10, 128, 255])
    expect(Array.from(decodeTerrarium(rgba))).toEqual([0, 522.5])
  })
})

describe('planTileRange', () => {
  const bounds = { west: 7.7, east: 7.9, south: 46.6, north: 46.75 }

  it('keeps the tile count under the limit', () => {
    const range = planTileRange({ bounds, spacingM: 1, maxZoom: 14, maxTiles: 16 })
    expect(tileCount(range)).toBeLessThanOrEqual(16)
  })

  it('picks a lower zoom for a coarser mesh', () => {
    const fine = planTileRange({ bounds, spacingM: 10, maxZoom: 14, maxTiles: 100 })
    const coarse = planTileRange({ bounds, spacingM: 100, maxZoom: 14, maxTiles: 100 })
    expect(coarse.z).toBeLessThan(fine.z)
  })

  it('never exceeds the maximum zoom', () => {
    expect(planTileRange({ bounds, spacingM: 0.1, maxZoom: 12, maxTiles: 10_000 }).z).toBe(12)
  })
})

describe('ElevationGrid', () => {
  it('interpolates elevation linearly and treats a missing tile as sea level', async () => {
    const z = 8
    const world = lonLatToWorldPixel(7.5, 46.5, z)
    const tx = Math.floor(world.x / TILE_SIZE)
    const ty = Math.floor(world.y / TILE_SIZE)
    const slope = new Float32Array(TILE_SIZE * TILE_SIZE)
    for (let y = 0; y < TILE_SIZE; y++) for (let x = 0; x < TILE_SIZE; x++) slope[y * TILE_SIZE + x] = x * 2
    const grid = await loadElevationGrid(
      { z, x0: tx, x1: tx + 1, y0: ty, y1: ty },
      async (_z, x) => (x === tx ? slope : null),
    )
    const inside = lonLatToWorldPixel(7.5, 46.5, z)
    const expected = (inside.x - tx * TILE_SIZE - 0.5) * 2
    expect(grid.sample(7.5, 46.5)).toBeCloseTo(expected, 3)

    const east = lonLatToWorldPixel(7.5, 46.5, z)
    const missingLon = ((east.x + TILE_SIZE) / (TILE_SIZE * 2 ** z)) * 360 - 180
    expect(grid.sample(missingLon, 46.5)).toBe(0)
  })

  it('clamps outside the grid', () => {
    const data = new Float32Array(TILE_SIZE * TILE_SIZE).fill(7)
    const grid = new ElevationGrid({ z: 0, x0: 0, x1: 0, y0: 0, y1: 0 }, data)
    expect(grid.sample(500, 0)).toBe(7)
  })
})
