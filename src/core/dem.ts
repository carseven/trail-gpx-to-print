import { EQUATOR_CIRCUMFERENCE_M } from './geo'

export const TILE_SIZE = 512

export interface Bounds {
  west: number
  south: number
  east: number
  north: number
}

export interface TileRange {
  z: number
  x0: number
  x1: number
  y0: number
  y1: number
}

// Returns the elevations of one tile in metres (TILE_SIZE × TILE_SIZE), or null for a tile without data such as open sea.
export type TileFetcher = (z: number, x: number, y: number) => Promise<Float32Array | null>

export function tileCount(range: TileRange): number {
  return (range.x1 - range.x0 + 1) * (range.y1 - range.y0 + 1)
}

export function lonLatToWorldPixel(lon: number, lat: number, z: number): { x: number; y: number } {
  const world = TILE_SIZE * 2 ** z
  const clampedLat = Math.max(-85.0511287, Math.min(85.0511287, lat))
  const rad = (clampedLat * Math.PI) / 180
  return {
    x: ((lon + 180) / 360) * world,
    y: ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * world,
  }
}

export function tileRangeForBounds(bounds: Bounds, z: number): TileRange {
  const max = 2 ** z - 1
  const nw = lonLatToWorldPixel(bounds.west, bounds.north, z)
  const se = lonLatToWorldPixel(bounds.east, bounds.south, z)
  const clamp = (v: number) => Math.max(0, Math.min(max, v))
  return {
    z,
    x0: clamp(Math.floor(nw.x / TILE_SIZE)),
    x1: clamp(Math.floor(se.x / TILE_SIZE)),
    y0: clamp(Math.floor(nw.y / TILE_SIZE)),
    y1: clamp(Math.floor(se.y / TILE_SIZE)),
  }
}

// Picks the lowest zoom whose pixels are no coarser than the mesh spacing, then lowers it until the tile count fits.
export function planTileRange(opts: {
  bounds: Bounds
  spacingM: number
  maxZoom: number
  maxTiles: number
}): TileRange {
  const centerLat = (opts.bounds.north + opts.bounds.south) / 2
  const cos = Math.max(0.01, Math.cos((centerLat * Math.PI) / 180))
  const wanted = Math.ceil(Math.log2((EQUATOR_CIRCUMFERENCE_M * cos) / (TILE_SIZE * Math.max(0.1, opts.spacingM))))
  let z = Math.max(3, Math.min(opts.maxZoom, wanted))
  let range = tileRangeForBounds(opts.bounds, z)
  while (z > 3 && tileCount(range) > opts.maxTiles) {
    z--
    range = tileRangeForBounds(opts.bounds, z)
  }
  return range
}

// Terrarium encoding: metres = R * 256 + G + B / 256 - 32768.
export function decodeTerrarium(rgba: ArrayLike<number>): Float32Array {
  const pixels = rgba.length / 4
  const out = new Float32Array(pixels)
  for (let i = 0; i < pixels; i++) {
    out[i] = rgba[i * 4]! * 256 + rgba[i * 4 + 1]! + rgba[i * 4 + 2]! / 256 - 32768
  }
  return out
}

export class ElevationGrid {
  private readonly range: TileRange
  private readonly data: Float32Array

  constructor(range: TileRange, data: Float32Array) {
    this.range = range
    this.data = data
  }

  private get width(): number {
    return (this.range.x1 - this.range.x0 + 1) * TILE_SIZE
  }

  private get height(): number {
    return (this.range.y1 - this.range.y0 + 1) * TILE_SIZE
  }

  // Bilinear sample in metres. Positions outside the grid clamp to its edge.
  sample(lon: number, lat: number): number {
    const world = lonLatToWorldPixel(lon, lat, this.range.z)
    const u = world.x - this.range.x0 * TILE_SIZE - 0.5
    const v = world.y - this.range.y0 * TILE_SIZE - 0.5
    const maxU = this.width - 1
    const maxV = this.height - 1
    const cu = Math.max(0, Math.min(maxU, u))
    const cv = Math.max(0, Math.min(maxV, v))
    const iu = Math.min(maxU - 1, Math.floor(cu))
    const iv = Math.min(maxV - 1, Math.floor(cv))
    const fu = Math.max(0, cu - iu)
    const fv = Math.max(0, cv - iv)
    const w = this.width
    const i00 = this.data[iv * w + iu]!
    const i10 = this.data[iv * w + Math.min(maxU, iu + 1)]!
    const i01 = this.data[Math.min(maxV, iv + 1) * w + iu]!
    const i11 = this.data[Math.min(maxV, iv + 1) * w + Math.min(maxU, iu + 1)]!
    return (i00 * (1 - fu) + i10 * fu) * (1 - fv) + (i01 * (1 - fu) + i11 * fu) * fv
  }
}

export async function loadElevationGrid(
  range: TileRange,
  fetchTile: TileFetcher,
  onProgress?: (done: number, total: number) => void,
): Promise<ElevationGrid> {
  const cols = range.x1 - range.x0 + 1
  const rows = range.y1 - range.y0 + 1
  const width = cols * TILE_SIZE
  const data = new Float32Array(width * rows * TILE_SIZE)
  const total = cols * rows
  let done = 0
  const jobs: Promise<void>[] = []
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      jobs.push(
        fetchTile(range.z, range.x0 + tx, range.y0 + ty).then((tile) => {
          if (tile) {
            for (let row = 0; row < TILE_SIZE; row++) {
              const src = row * TILE_SIZE
              data.set(tile.subarray(src, src + TILE_SIZE), (ty * TILE_SIZE + row) * width + tx * TILE_SIZE)
            }
          }
          onProgress?.(++done, total)
        }),
      )
    }
  }
  await Promise.all(jobs)
  return new ElevationGrid(range, data)
}
