import { PbfWriter } from 'pbf'
import { describe, expect, it } from 'vitest'
import { tileCount, type TileRange } from './dem'
import { decodeVectorTile, loadVectorTiles, planVectorRange, type MapFeature } from './vector'

const zigzag = (n: number) => (n << 1) ^ (n >> 31)

interface FeatureSpec {
  type: 1 | 2 | 3
  tags: Record<string, string>
  geometry: number[]
}

// Writes a vector tile with the given layers, the way a tile server does.
function encodeTile(layers: Record<string, FeatureSpec[]>): Uint8Array {
  const pbf = new PbfWriter()
  for (const [name, features] of Object.entries(layers)) {
    pbf.writeMessage(3, (_: null, w: PbfWriter) => {
      w.writeVarintField(15, 2)
      w.writeStringField(1, name)
      const keys: string[] = []
      const values: string[] = []
      for (const feature of features) {
        w.writeMessage(2, (_f: null, fw: PbfWriter) => {
          const tags: number[] = []
          for (const [key, value] of Object.entries(feature.tags)) {
            if (!keys.includes(key)) keys.push(key)
            if (!values.includes(value)) values.push(value)
            tags.push(keys.indexOf(key), values.indexOf(value))
          }
          fw.writePackedVarint(2, tags)
          fw.writeVarintField(3, feature.type)
          fw.writePackedVarint(4, feature.geometry)
        }, null)
      }
      for (const key of keys) w.writeStringField(3, key)
      for (const value of values) w.writeMessage(4, (_v: null, vw: PbfWriter) => vw.writeStringField(1, value), null)
      w.writeVarintField(5, 4096)
    }, null)
  }
  return pbf.finish()
}

// A square from (1024, 1024) to (3072, 3072) of a 4096 tile: moveTo, three lineTo, closePath.
const square = [9, zigzag(1024), zigzag(1024), 26, zigzag(2048), 0, 0, zigzag(2048), zigzag(-2048), 0, 15]
// A line from (0, 0) to (4096, 4096).
const diagonal = [9, 0, 0, 10, zigzag(4096), zigzag(4096)]

describe('decodeVectorTile', () => {
  const bytes = encodeTile({
    landcover: [{ type: 3, tags: { class: 'wood' }, geometry: square }],
    transportation: [
      { type: 2, tags: { class: 'primary', brunnel: 'bridge' }, geometry: diagonal },
      { type: 1, tags: { class: 'bus_stop' }, geometry: [9, 10, 10] },
    ],
    poi: [{ type: 3, tags: { class: 'park' }, geometry: square }],
  })

  it('reads polygons and lines of the layers the Elements need, with their properties', () => {
    const features = decodeVectorTile(bytes, 0, 0, 0)
    expect(features.map((f) => [f.layer, f.geometry, f.props.class])).toEqual([
      ['landcover', 'polygon', 'wood'],
      ['transportation', 'line', 'primary'],
    ])
    expect(features[1]!.props.brunnel).toBe('bridge')
  })

  it('turns tile coordinates into longitude and latitude', () => {
    const [forest, road] = decodeVectorTile(bytes, 0, 0, 0) as [MapFeature, MapFeature]
    const ring = forest.parts[0]!
    // The first corner is a quarter of the way into the world tile.
    expect(ring[0]).toBeCloseTo(-90, 6)
    expect(ring[1]).toBeCloseTo(66.5133, 3)
    expect(ring[4]).toBeCloseTo(90, 6)
    expect(ring[5]).toBeCloseTo(-66.5133, 3)
    // The road runs from the north-west to the south-east corner of the world tile.
    expect(road.parts[0]![0]).toBeCloseTo(-180, 6)
    expect(road.parts[0]![1]).toBeGreaterThan(85)
    expect(road.parts[0]![2]).toBeCloseTo(180, 6)
  })

  it('places the same feature further east in the next tile of a deeper zoom', () => {
    const west = decodeVectorTile(bytes, 1, 0, 0)[0]!.parts[0]![0]!
    const east = decodeVectorTile(bytes, 1, 1, 0)[0]!.parts[0]![0]!
    expect(east - west).toBeCloseTo(180, 6)
  })
})

describe('planVectorRange', () => {
  const bounds = { west: 0.1, east: 0.7, south: 40, north: 40.4 }

  it('takes the highest zoom that fits the tile budget', () => {
    const range = planVectorRange(bounds, { maxZoom: 14, maxTiles: 64 })
    expect(range.z).toBeLessThanOrEqual(14)
    expect(tileCount(range)).toBeLessThanOrEqual(64)
    const finer = planVectorRange(bounds, { maxZoom: 14, maxTiles: 10000 })
    expect(finer.z).toBe(14)
    expect(range.z).toBeLessThan(finer.z)
  })

  it('stays below the highest zoom setting and the tile limit of the data', () => {
    expect(planVectorRange(bounds, { maxZoom: 9, maxTiles: 10000 }).z).toBe(9)
    expect(planVectorRange(bounds, { maxZoom: 20, maxTiles: 10000 }).z).toBe(14)
  })

  it('falls back to a single tile when the budget is one', () => {
    expect(tileCount(planVectorRange(bounds, { maxZoom: 14, maxTiles: 1 }))).toBe(1)
  })
})

describe('loadVectorTiles', () => {
  const range: TileRange = { z: 3, x0: 2, x1: 4, y0: 1, y1: 2 }
  const feature = (x: number): MapFeature => ({ layer: 'water', props: { x }, geometry: 'polygon', parts: [] })

  it('collects the features of every tile and reports progress', async () => {
    const progress: number[] = []
    const result = await loadVectorTiles(range, async (_z, x) => [feature(x)], (done) => progress.push(done))
    expect(result.failed).toBe(0)
    expect(result.features).toHaveLength(6)
    expect(progress.at(-1)).toBe(6)
  })

  it('keeps going when a tile fails, and counts the failure', async () => {
    const result = await loadVectorTiles(range, async (_z, x, y) => {
      if (x === 3 && y === 1) throw new Error('offline')
      return [feature(x)]
    })
    expect(result.failed).toBe(1)
    expect(result.features).toHaveLength(5)
  })
})
