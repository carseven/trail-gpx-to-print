import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Settings } from '../config/defaults'
import { buildElementField, CLASS, ClassGrid, classifyFeature, elementOffsets } from './elements'
import { planFrame } from './frame'
import type { TrackPoint } from './types'
import type { MapFeature, MapLayer } from './vector'

const elements = DEFAULT_SETTINGS.elements

const withElements = (patch: (e: Settings['elements']) => void): Settings['elements'] => {
  const copy = structuredClone(elements)
  patch(copy)
  return copy
}

const polygon = (layer: MapLayer, kind: string, ring: number[] = []): MapFeature => ({
  layer,
  props: { class: kind },
  geometry: 'polygon',
  parts: [Float64Array.from(ring)],
})

const line = (layer: MapLayer, kind: string, props: Record<string, string> = {}): MapFeature => ({
  layer,
  props: { class: kind, ...props },
  geometry: 'line',
  parts: [Float64Array.from([])],
})

describe('classifyFeature', () => {
  it('maps land cover, land use, water and buildings to polygon classes', () => {
    expect(classifyFeature(polygon('landcover', 'wood'), elements)).toEqual({ cls: CLASS.forest, widthMm: 0 })
    expect(classifyFeature(polygon('landcover', 'grass'), elements)).toBeNull()
    expect(classifyFeature(polygon('landuse', 'residential'), elements)).toEqual({ cls: CLASS.town, widthMm: 0 })
    expect(classifyFeature(polygon('landuse', 'cemetery'), elements)).toBeNull()
    expect(classifyFeature(polygon('building', 'house'), elements)).toEqual({ cls: CLASS.town, widthMm: 0 })
    expect(classifyFeature(polygon('water', 'lake'), elements)).toEqual({ cls: CLASS.water, widthMm: 0 })
    expect(classifyFeature(polygon('water', 'swimming_pool'), elements)).toBeNull()
  })

  it('strokes rivers at the river width and leaves out streams', () => {
    expect(classifyFeature(line('waterway', 'river'), elements)).toEqual({ cls: CLASS.water, widthMm: 1.2 })
    expect(classifyFeature(line('waterway', 'canal'), elements)).toEqual({ cls: CLASS.water, widthMm: 1.2 })
    expect(classifyFeature(line('waterway', 'stream'), elements)).toBeNull()
  })

  it('widens roads by their rank, hides minor roads unless asked, and skips tunnels', () => {
    expect(classifyFeature(line('transportation', 'motorway'), elements)!.widthMm).toBeCloseTo(4 / 3, 9)
    expect(classifyFeature(line('transportation', 'secondary'), elements)!.widthMm).toBeCloseTo(1, 9)
    expect(classifyFeature(line('transportation', 'minor'), elements)).toBeNull()
    const all = withElements((e) => void (e.roads.detail = 'all'))
    expect(classifyFeature(line('transportation', 'minor'), all)!.widthMm).toBeCloseTo(2 / 3, 9)
    expect(classifyFeature(line('transportation', 'primary', { brunnel: 'tunnel' }), elements)).toBeNull()
    expect(classifyFeature(line('transportation', 'primary', { brunnel: 'bridge' }), elements)).not.toBeNull()
    expect(classifyFeature(line('transportation', 'rail'), all)).toBeNull()
  })

  it('draws paths and tracks only when they are on', () => {
    expect(classifyFeature(line('transportation', 'path'), elements)).toBeNull()
    const on = withElements((e) => void (e.paths.enabled = true))
    expect(classifyFeature(line('transportation', 'path'), on)).toEqual({ cls: CLASS.path, widthMm: 0.8 })
    expect(classifyFeature(line('transportation', 'track'), on)!.cls).toBe(CLASS.path)
  })

  it('draws nothing for a class that is off', () => {
    const off = withElements((e) => {
      e.forest.enabled = false
      e.towns.enabled = false
      e.water.enabled = false
      e.roads.enabled = false
    })
    expect(classifyFeature(polygon('landcover', 'wood'), off)).toBeNull()
    expect(classifyFeature(polygon('building', 'house'), off)).toBeNull()
    expect(classifyFeature(polygon('water', 'lake'), off)).toBeNull()
    expect(classifyFeature(line('waterway', 'river'), off)).toBeNull()
    expect(classifyFeature(line('transportation', 'primary'), off)).toBeNull()
  })
})

describe('elementOffsets', () => {
  it('lowers water and raises everything else, in class order', () => {
    const offsets = elementOffsets(elements)
    expect(offsets).toHaveLength(6)
    expect(offsets[CLASS.plain]).toBe(0)
    expect(offsets[CLASS.water]).toBe(-0.6)
    expect(offsets[CLASS.forest]).toBe(0.3)
    expect(offsets[CLASS.town]).toBe(0.8)
    expect(offsets[CLASS.road]).toBe(0.5)
  })
})

describe('ClassGrid', () => {
  // x from -10 to 10 and y from -10 to 10 in half-millimetre cells.
  const grid = () => new ClassGrid(10, 0.5)
  const square = (x0: number, y0: number, x1: number, y1: number) => [x0, y0, x1, y0, x1, y1, x0, y1]

  it('fills the inside of a polygon and nothing else', () => {
    const g = grid()
    g.fillPolygon([Float64Array.from(square(-4, -3, 4, 3))], 2)
    expect(g.classAt(0, 0)).toBe(2)
    expect(g.classAt(3.7, 2.7)).toBe(2)
    expect(g.classAt(4.4, 0)).toBe(0)
    expect(g.classAt(0, -3.4)).toBe(0)
    expect(g.classAt(-30, 0)).toBe(0)
  })

  it('leaves a hole where a ring lies inside another', () => {
    const g = grid()
    g.fillPolygon([Float64Array.from(square(-6, -6, 6, 6)), Float64Array.from(square(-2, -2, 2, 2))], 1)
    expect(g.classAt(4, 4)).toBe(1)
    expect(g.classAt(0, 0)).toBe(0)
  })

  it('fills a triangle whichever way it winds, and clips a polygon that leaves the grid', () => {
    const a = grid()
    const b = grid()
    a.fillPolygon([Float64Array.from([-5, -5, 5, -5, 0, 5])], 3)
    b.fillPolygon([Float64Array.from([0, 5, 5, -5, -5, -5])], 3)
    expect(a.data).toEqual(b.data)
    expect(a.classAt(0, 0)).toBe(3)
    expect(a.classAt(-4.5, 4)).toBe(0)
    const c = grid()
    c.fillPolygon([Float64Array.from(square(-50, -50, 50, 50))], 1)
    expect(c.classAt(9.7, 9.7)).toBe(1)
    expect(c.classAt(-9.7, -9.7)).toBe(1)
  })

  it('strokes a line with its width and round ends', () => {
    const g = grid()
    g.strokeLine(Float64Array.from([-5, 0, 5, 0]), 2, 5)
    expect(g.classAt(0, 0.8)).toBe(5)
    expect(g.classAt(0, -0.8)).toBe(5)
    expect(g.classAt(0, 1.4)).toBe(0)
    expect(g.classAt(5.6, 0)).toBe(5)
    expect(g.classAt(6.4, 0)).toBe(0)
  })

  it('strokes a long diagonal without gaps', () => {
    const g = grid()
    g.strokeLine(Float64Array.from([-9, -9, 9, 9]), 1, 4)
    for (let t = -8.5; t <= 8.5; t += 0.5) expect(g.classAt(t, t)).toBe(4)
    expect(g.classAt(-3, 3)).toBe(0)
  })
})

describe('buildElementField', () => {
  const track: TrackPoint[] = Array.from({ length: 40 }, (_, i) => ({
    lat: 46.5 + 0.02 * Math.sin((i / 39) * Math.PI * 2),
    lon: 8 + 0.03 * Math.cos((i / 39) * Math.PI * 2),
  }))
  const settings = { ...DEFAULT_SETTINGS, shape: { ...DEFAULT_SETTINGS.shape, sizeMm: 100 } }
  const frame = planFrame(track, settings.shape)
  const ring = (west: number, south: number, east: number, north: number) => [west, south, east, south, east, north, west, north]
  const around = (half: number) => ring(8 - half, 46.5 - half, 8 + half, 46.5 + half)

  it('lets roads cover water, and water cover towns and forest', () => {
    const features: MapFeature[] = [
      polygon('landcover', 'wood', ring(7.98, 46.45, 8.02, 46.55)),
      polygon('landuse', 'residential', around(0.014)),
      polygon('water', 'lake', around(0.008)),
      { layer: 'transportation', props: { class: 'primary' }, geometry: 'line', parts: [Float64Array.from([7.9, 46.5, 8.1, 46.5])] },
    ]
    const { field } = buildElementField(features, frame, elements, 0.25)
    const at = (lon: number, lat: number) => {
      const p = frame.mmAt(lon, lat)
      return field.classAt(p.x, p.y)
    }
    expect(at(8, 46.5)).toBe(CLASS.road)
    expect(at(8, 46.504)).toBe(CLASS.water)
    expect(at(8, 46.511)).toBe(CLASS.town)
    expect(at(8, 46.517)).toBe(CLASS.forest)
    expect(at(8.025, 46.505)).toBe(CLASS.plain)
  })

  it('keeps only the longest paths, up to the limit, and reports the rest', () => {
    const on = withElements((e) => {
      e.paths.enabled = true
      e.paths.maxCount = 2
    })
    const path = (lat: number, length: number): MapFeature => ({
      layer: 'transportation',
      props: { class: 'path' },
      geometry: 'line',
      parts: [Float64Array.from([8 - length / 2, lat, 8 + length / 2, lat])],
    })
    const features = [path(46.49, 0.02), path(46.5, 0.04), path(46.51, 0.03)]
    const { field, report } = buildElementField(features, frame, on, 0.25)
    expect(report).toEqual({ pathsTotal: 3, pathsShown: 2 })
    const at = (lat: number) => {
      const p = frame.mmAt(8, lat)
      return field.classAt(p.x, p.y)
    }
    expect(at(46.5)).toBe(CLASS.path)
    expect(at(46.51)).toBe(CLASS.path)
    expect(at(46.49)).toBe(CLASS.plain)
  })

  it('skips features that lie outside the Shape', () => {
    const far = polygon('landcover', 'wood', ring(20, 60, 21, 61))
    const { field } = buildElementField([far], frame, elements, 0.5)
    expect(field.data.every((v) => v === 0)).toBe(true)
  })

  it('leaves out an area that is narrower than the smallest printable feature', () => {
    // 0.0004° is about 44 m, which is under one millimetre of print at this scale.
    const hut = polygon('building', 'house', ring(8, 46.5, 8.0004, 46.5004))
    const big = polygon('landcover', 'wood', ring(7.99, 46.49, 8.01, 46.51))
    const at = (field: { classAt(x: number, y: number): number }) => {
      const p = frame.mmAt(8.0002, 46.5002)
      return field.classAt(p.x, p.y)
    }
    expect(at(buildElementField([hut], frame, elements, 0.1, 0).field)).toBe(CLASS.town)
    expect(at(buildElementField([hut], frame, elements, 0.1, 1).field)).toBe(CLASS.plain)
    expect(at(buildElementField([big], frame, elements, 0.1, 1).field)).toBe(CLASS.forest)
  })
})
