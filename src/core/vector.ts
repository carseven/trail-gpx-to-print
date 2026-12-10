import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { tileCount, tileRangeForBounds, type Bounds, type TileRange } from './dem'

// The layers of the OpenFreeMap tiles that the Elements read.
export const MAP_LAYERS = ['landcover', 'landuse', 'building', 'water', 'waterway', 'transportation'] as const
export type MapLayer = (typeof MAP_LAYERS)[number]

// OpenFreeMap tiles stop at this zoom.
const MAX_VECTOR_ZOOM = 14

export type MapProps = Record<string, string | number | boolean>

export interface MapFeature {
  layer: MapLayer
  props: MapProps
  // Polygons fill by the even-odd rule, so holes need no extra marking. Lines are stroked.
  geometry: 'polygon' | 'line'
  // Every ring or line is a flat array of lon, lat pairs.
  parts: Float64Array[]
}

const TILEJSON_URL = 'https://tiles.openfreemap.org/planet'
const CONCURRENCY = 6

const RAD = 180 / Math.PI

function tileLon(x: number, z: number): number {
  return (x / 2 ** z) * 360 - 180
}

function tileLat(y: number, z: number): number {
  return Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * RAD
}

export function decodeVectorTile(buffer: ArrayBuffer | Uint8Array, z: number, x: number, y: number): MapFeature[] {
  const tile = new VectorTile(new PbfReader(buffer))
  const features: MapFeature[] = []
  for (const name of MAP_LAYERS) {
    const layer = tile.layers[name]
    if (!layer) continue
    for (let i = 0; i < layer.length; i++) {
      const feature = layer.feature(i)
      // Types 2 and 3 are lines and polygons. Points belong to the place names.
      if (feature.type !== 2 && feature.type !== 3) continue
      const parts = feature.loadGeometry().map((ring) => {
        const out = new Float64Array(ring.length * 2)
        ring.forEach((point, k) => {
          out[k * 2] = tileLon(x + point.x / feature.extent, z)
          out[k * 2 + 1] = tileLat(y + point.y / feature.extent, z)
        })
        return out
      })
      features.push({ layer: name, props: { ...feature.properties }, geometry: feature.type === 3 ? 'polygon' : 'line', parts })
    }
  }
  return features
}

// Returns the features of one tile, or an empty list for a tile that does not exist.
export type VectorTileFetcher = (z: number, x: number, y: number) => Promise<MapFeature[]>

let template: Promise<string> | null = null

// Tile URLs carry the data version, so the app asks for the current one before the first tile.
function tileUrlTemplate(): Promise<string> {
  template ??= fetch(TILEJSON_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response.json() as Promise<{ tiles?: string[] }>
    })
    .then((json) => {
      const url = json.tiles?.[0]
      if (!url) throw new Error('the tile list is missing')
      return url
    })
    .catch((error: unknown) => {
      template = null
      throw error
    })
  return template
}

async function fetchAndDecode(z: number, x: number, y: number): Promise<MapFeature[]> {
  const url = (await tileUrlTemplate()).replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
  let lastError: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url)
      if (response.status === 404) return []
      if (!response.ok) throw new Error(`Map tile ${z}/${x}/${y} failed with HTTP ${response.status}.`)
      return decodeVectorTile(await response.arrayBuffer(), z, x, y)
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Map tile download failed.')
}

// Keeps recent tiles in memory, so changing a setting does not download them again.
export function createVectorTileFetcher(maxCached = 96): VectorTileFetcher {
  const cache = new Map<string, Promise<MapFeature[]>>()
  return (z, x, y) => {
    const key = `${z}/${x}/${y}`
    const hit = cache.get(key)
    if (hit) {
      cache.delete(key)
      cache.set(key, hit)
      return hit
    }
    const pending = fetchAndDecode(z, x, y)
    pending.catch(() => cache.delete(key))
    cache.set(key, pending)
    while (cache.size > maxCached) cache.delete(cache.keys().next().value!)
    return pending
  }
}

export interface VectorTiles {
  features: MapFeature[]
  // Tiles that could not be loaded. The rest still draws.
  failed: number
}

// A tile that fails does not stop the others. The caller decides how to report the gap.
export async function loadVectorTiles(
  range: TileRange,
  fetchTile: VectorTileFetcher,
  onProgress?: (done: number, total: number) => void,
): Promise<VectorTiles> {
  const jobs: [number, number][] = []
  for (let y = range.y0; y <= range.y1; y++) for (let x = range.x0; x <= range.x1; x++) jobs.push([x, y])
  const total = tileCount(range)
  const features: MapFeature[] = []
  let failed = 0
  let done = 0
  let next = 0
  const worker = async () => {
    while (next < jobs.length) {
      const [x, y] = jobs[next++]!
      try {
        const tile = await fetchTile(range.z, x, y)
        for (const feature of tile) features.push(feature)
      } catch {
        failed++
      }
      onProgress?.(++done, total)
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, worker))
  return { features, failed }
}

// The highest zoom, up to the limit of the tiles, whose tile count fits the budget.
export function planVectorRange(bounds: Bounds, opts: { maxZoom: number; maxTiles: number }): TileRange {
  let z = Math.max(1, Math.min(MAX_VECTOR_ZOOM, opts.maxZoom))
  let range = tileRangeForBounds(bounds, z)
  while (z > 1 && tileCount(range) > opts.maxTiles) {
    z--
    range = tileRangeForBounds(bounds, z)
  }
  return range
}
