import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Settings } from '../config/defaults'
import { planFrame } from './frame'
import { buildModel } from './model'
import { encodeStl } from './stl'
import type { TrackPoint } from './types'

const loop: TrackPoint[] = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 59) * Math.PI * 1.6
  return { lat: 46.5 + 0.03 * Math.sin(a), lon: 8 + 0.05 * Math.cos(a) * (1 + a / 8) }
})

// A smooth mountain at the centre of the loop.
const mountain = (lon: number, lat: number) =>
  500 + 1500 * Math.exp(-(((lon - 8) / 0.04) ** 2 + ((lat - 46.5) / 0.03) ** 2))

function settingsWith(patch: Partial<Settings['shape']> = {}): Settings {
  return {
    ...DEFAULT_SETTINGS,
    shape: { ...DEFAULT_SETTINGS.shape, sizeMm: 60, ...patch },
    mesh: { resolutionMm: 1 },
  }
}

describe('planFrame', () => {
  it('keeps the whole Track inside the Shape and honours padding', () => {
    const settings = settingsWith({ kind: 'hexagon', paddingRatio: 0.1 })
    const frame = planFrame(loop, settings.shape)
    const apothem = (30 * Math.sqrt(3)) / 2
    const farthest = Math.max(...frame.trailMm.map((p) => Math.hypot(p.x, p.y)))
    expect(farthest).toBeCloseTo(apothem * 0.9, 4)
    expect(frame.bounds.west).toBeLessThan(8)
    expect(frame.bounds.east).toBeGreaterThan(8)
  })

  it('rotates the map', () => {
    const base = planFrame(loop, settingsWith().shape)
    const turned = planFrame(loop, settingsWith({ rotationDeg: 90 }).shape)
    expect(turned.trailMm[0]).not.toEqual(base.trailMm[0])
  })
})

describe('buildModel', () => {
  const settings = settingsWith({ kind: 'hexagon' })
  const frame = planFrame(loop, settings.shape)
  const model = buildModel(frame, mountain, settings)

  it('produces closed Terrain and Trail bodies', () => {
    expect(model.bodies.map((b) => [b.id, b.watertight])).toEqual([
      ['terrain', true],
      ['trail', true],
    ])
  })

  it('stacks plinth, minimum thickness, relief and trail height', () => {
    const { plinth, terrain, trail } = settings
    const expected = plinth.heightMm + terrain.minThicknessMm + model.info.reliefMm + trail.heightMm
    expect(model.info.sizeMm.z).toBeLessThanOrEqual(expected + 0.01)
    expect(model.info.sizeMm.z).toBeGreaterThan(plinth.heightMm + terrain.minThicknessMm)
  })

  it('clamps automatic exaggeration and accepts a manual value', () => {
    expect(model.info.exaggeration).toBeGreaterThanOrEqual(settings.terrain.autoMin)
    expect(model.info.exaggeration).toBeLessThanOrEqual(settings.terrain.autoMax)
    const manual = buildModel(frame, mountain, {
      ...settings,
      terrain: { ...settings.terrain, exaggeration: 2 },
    })
    expect(manual.info.exaggeration).toBe(2)
  })

  it('fits the print size', () => {
    expect(model.info.sizeMm.x).toBeCloseTo(60, 0)
    expect(model.info.sizeMm.y).toBeCloseTo(60 * Math.cos(Math.PI / 6), 0)
  })

  it('handles flat terrain', () => {
    const flat = buildModel(frame, () => 100, settings)
    expect(flat.info.exaggeration).toBe(1)
    expect(flat.bodies.every((b) => b.watertight)).toBe(true)
  })
})

describe('encodeStl', () => {
  it('writes one 50-byte record per triangle across all bodies', () => {
    const settings = settingsWith({ kind: 'circle' })
    const model = buildModel(planFrame(loop, settings.shape), mountain, settings)
    const triangles = model.bodies.reduce((sum, b) => sum + b.mesh.indices.length / 3, 0)
    const stl = encodeStl(model.bodies.map((b) => b.mesh))
    expect(stl.byteLength).toBe(84 + triangles * 50)
    expect(new DataView(stl).getUint32(80, true)).toBe(triangles)
  })
})
