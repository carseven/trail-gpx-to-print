import type { Manifold } from 'manifold-3d'
import { beforeAll, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Settings } from '../config/defaults'
import { loadBundledFont } from './font'
import { planFrame } from './frame'
import { loadManifold, toManifold, type Wasm } from './manifold'
import { buildModelParts } from './model'
import { cutIntoPieces } from './pieces'
import type { TrackPoint } from './types'

const font = loadBundledFont()
const plate = {
  font,
  content: {
    title: 'Valldigna extreme',
    rows: [
      { items: ['36.33 km', '7 h 40 min'], separator: '   ·   ' },
      { items: ['↑ 1460 m', '↓ 1461 m', 'max 766 m'], separator: '   ' },
    ],
  },
}

const loop: TrackPoint[] = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 59) * Math.PI * 1.6
  return { lat: 46.5 + 0.03 * Math.sin(a), lon: 8 + 0.05 * Math.cos(a) * (1 + a / 8) }
})

const mountain = (lon: number, lat: number) => 500 + 1500 * Math.exp(-(((lon - 8) / 0.04) ** 2 + ((lat - 46.5) / 0.03) ** 2))

function settingsWith(patch: (s: Settings) => void = () => {}): Settings {
  const s = structuredClone(DEFAULT_SETTINGS)
  s.mesh.resolutionMm = 1
  s.export.mode = 'separate-pieces'
  patch(s)
  return s
}

let wasm: Wasm

function cut(settings: Settings, track: TrackPoint[] = loop) {
  const parts = buildModelParts(planFrame(track, settings.shape), mountain, settings, plate)
  return { parts, model: cutIntoPieces(wasm, parts, settings) }
}

const solidOf = (model: ReturnType<typeof cut>['model'], id: string) => {
  const body = model.bodies.find((b) => b.id === id)
  return body ? toManifold(wasm, body.mesh) : null
}

// How much two pieces overlap, in cubic millimetres.
const overlap = (a: Manifold, b: Manifold) => Math.abs(wasm.Manifold.intersection(a, b).volume())

beforeAll(async () => {
  wasm = await loadManifold()
})

describe('cutIntoPieces', () => {
  const settings = settingsWith()
  let model: ReturnType<typeof cut>['model']
  beforeAll(() => {
    model = cut(settings).model
  })

  it('makes the map piece, the Trail strip, and the letters, all closed', () => {
    expect(model.bodies.map((b) => b.id)).toEqual(['terrain', 'trail', 'text'])
    expect(model.bodies.every((b) => b.watertight)).toBe(true)
    expect(model.pieces).toMatchObject({ trail: true, letters: true })
    expect(model.pieces!.warnings).toEqual([])
  })

  it('leaves no overlap between the pieces', () => {
    const base = solidOf(model, 'terrain')!
    expect(overlap(base, solidOf(model, 'trail')!)).toBeLessThan(1e-3)
    expect(overlap(base, solidOf(model, 'text')!)).toBeLessThan(1e-3)
  })

  it('cuts the groove wider than the strip, with a fit gap on every side', () => {
    const noMarkers = cut(settingsWith((s) => void (s.markers.enabled = false))).model
    const base = solidOf(noMarkers, 'terrain')!
    const strip = solidOf(noMarkers, 'trail')!
    const gap = settings.export.pieces.gapMm
    // Moving the strip by less than the gap in any direction along the ground does not make it hit the walls.
    // A tight bend can leave a speck of overlap, so the check allows a tenth of a cubic millimetre, against hundreds when it really hits.
    for (const [dx, dy] of [[0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]] as const) {
      expect(overlap(base, strip.translate(dx, dy, 0))).toBeLessThan(0.1)
    }
    expect(gap).toBeGreaterThan(0.15)
    // Moving it by more than the gap does make it hit a wall somewhere.
    expect(overlap(base, strip.translate(0.6, 0, 0)) + overlap(base, strip.translate(-0.6, 0, 0))).toBeGreaterThan(10)
  })

  it('sinks the strip into the groove by the cut depth and lets it stand out by the Trail height', () => {
    const { trail, export: ex } = settings
    const strip = model.bodies.find((b) => b.id === 'trail')!.mesh
    const base = model.bodies.find((b) => b.id === 'terrain')!.mesh
    const zs = (m: { positions: Float32Array }) => Array.from(m.positions).filter((_, i) => i % 3 === 2)
    // The strip is as thick as the cut depth minus the floor clearance, plus the Trail height, wherever the terrain is level.
    expect(Math.max(...zs(strip)) - Math.min(...zs(strip))).toBeGreaterThan(trail.heightMm + ex.pieces.cutDepthMm - ex.pieces.floorClearanceMm - 0.01)
    expect(Math.max(...zs(base))).toBeGreaterThan(Math.min(...zs(strip)))
  })

  it('lays the letters flat on the bed, as thick as the recess depth plus the letter height', () => {
    const flat = model.pieces!.flatLetters!
    const zs = Array.from(flat.positions).filter((_, i) => i % 3 === 2)
    const { cutDepthMm, floorClearanceMm } = settings.export.pieces
    expect(Math.min(...zs)).toBeCloseTo(0, 4)
    expect(Math.max(...zs)).toBeCloseTo(cutDepthMm - floorClearanceMm + settings.nameplate.textHeightMm, 4)
  })

  it('puts the start and finish markers on the Trail strip, with round cutouts in the map piece', () => {
    const stripWith = solidOf(model, 'trail')!
    const baseWith = solidOf(model, 'terrain')!
    const without = cut(settingsWith((s) => void (s.markers.enabled = false))).model
    expect(stripWith.volume()).toBeGreaterThan(solidOf(without, 'trail')!.volume())
    expect(baseWith.volume()).toBeLessThan(solidOf(without, 'terrain')!.volume())
    // The markers fit their cutouts with the fit gap, like the rest of the strip.
    for (const [dx, dy] of [[0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]] as const) {
      expect(overlap(baseWith, stripWith.translate(dx, dy, 0))).toBeLessThan(0.1)
    }
    expect(stripWith.decompose().length).toBeLessThanOrEqual(2)
  })

  it('keeps the markers in the map piece when the Trail is not separate', () => {
    const fused = cut(settingsWith((s) => void (s.export.pieces.trail = false))).model
    const noMarkers = cut(settingsWith((s) => {
      s.export.pieces.trail = false
      s.markers.enabled = false
    })).model
    expect(solidOf(fused, 'terrain')!.volume()).toBeGreaterThan(solidOf(noMarkers, 'terrain')!.volume())
  })
})

describe('cutIntoPieces with some pieces switched off', () => {
  it('fuses the Trail into the map piece when it is not separate', () => {
    const { model } = cut(settingsWith((s) => void (s.export.pieces.trail = false)))
    expect(model.bodies.map((b) => b.id)).toEqual(['terrain', 'text'])
    expect(model.bodies.every((b) => b.watertight)).toBe(true)
    expect(model.pieces).toMatchObject({ trail: false, letters: true })
  })

  it('fuses the letters into the map piece when they are not separate', () => {
    const { model } = cut(settingsWith((s) => void (s.export.pieces.letters = false)))
    expect(model.bodies.map((b) => b.id)).toEqual(['terrain', 'trail'])
    expect(model.pieces).toMatchObject({ trail: true, letters: false, flatLetters: null })
  })

  it('makes one closed piece when nothing is separate, and has no text piece without a Nameplate', () => {
    const none = cut(settingsWith((s) => void ((s.export.pieces.trail = false), (s.export.pieces.letters = false)))).model
    expect(none.bodies.map((b) => b.id)).toEqual(['terrain'])
    expect(none.bodies[0]!.watertight).toBe(true)
    const bare = cut(settingsWith((s) => void (s.nameplate.enabled = false))).model
    expect(bare.bodies.map((b) => b.id)).toEqual(['terrain', 'trail'])
    expect(bare.pieces!.letters).toBe(false)
  })

  it('keeps the letters fused and says why when the plate is too thin for recesses', () => {
    const thin = (s: Settings) => {
      s.base.thicknessMm = 3
      s.nameplate.autoFit = false
    }
    const { model } = cut(settingsWith(thin))
    expect(model.bodies.map((b) => b.id)).toEqual(['terrain', 'trail'])
    expect(model.pieces!.letters).toBe(false)
    expect(model.pieces!.warnings.join(' ')).toContain('too thin')
    expect(model.bodies.every((b) => b.watertight)).toBe(true)
  })

  it('cuts the letter recesses on a thin Base when auto-fit flattens the plate', () => {
    const { model } = cut(settingsWith((s) => void (s.base.thicknessMm = 3)))
    expect(model.bodies.map((b) => b.id)).toEqual(['terrain', 'trail', 'text'])
    expect(model.pieces!.letters).toBe(true)
    expect(model.bodies.every((b) => b.watertight)).toBe(true)
  })

  it('carries the shared ring and pillar of a circular route on the Trail strip as one solid', () => {
    const circuit: TrackPoint[] = Array.from({ length: 80 }, (_, i) => {
      const a = (i / 79) * Math.PI * 2
      return { lat: 46.5 + 0.02 * Math.sin(a), lon: 8 + 0.03 * Math.cos(a) }
    })
    const { parts, model } = cut(settingsWith(), circuit)
    expect(parts.model.info.markersMerged).toBe(true)
    expect(model.bodies.map((b) => b.id)).toEqual(['terrain', 'trail', 'text'])
    expect(model.bodies.every((b) => b.watertight)).toBe(true)
    const strip = solidOf(model, 'trail')!
    expect(strip.decompose()).toHaveLength(1)
    expect(overlap(solidOf(model, 'terrain')!, strip)).toBeLessThan(1e-3)
  })

  it('cuts a circle plate too', () => {
    const { model } = cut(settingsWith((s) => void (s.shape.kind = 'circle')))
    expect(model.bodies.map((b) => b.id)).toEqual(['terrain', 'trail', 'text'])
    expect(model.bodies.every((b) => b.watertight)).toBe(true)
  })
})
