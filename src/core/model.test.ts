import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Settings } from '../config/defaults'
import { CLASS, elementOffsets } from './elements'
import { planFrame } from './frame'
import { buildModel } from './model'
import { encodeStl } from './stl'
import { loadTestFont } from './testFont'
import type { TrackPoint } from './types'

const font = loadTestFont()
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

// A route that ends where it starts.
const closedLoop: TrackPoint[] = Array.from({ length: 80 }, (_, i) => {
  const a = (i / 79) * Math.PI * 2
  return { lat: 46.5 + 0.03 * Math.sin(a), lon: 8 + 0.05 * Math.cos(a) }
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

// Terrain and Trail only, so the size checks do not include the Nameplate and the markers.
function bareSettings(patch: Partial<Settings['shape']> = {}): Settings {
  const s = settingsWith(patch)
  return { ...s, nameplate: { ...s.nameplate, enabled: false }, markers: { ...s.markers, enabled: false } }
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

  it('converts between print millimetres and coordinates both ways, also when rotated', () => {
    for (const rotationDeg of [0, 70]) {
      const frame = planFrame(loop, settingsWith({ rotationDeg }).shape)
      for (const [x, y] of [[0, 0], [12.5, -7], [-20, 18]] as const) {
        const back = frame.mmAt(frame.lonLatAt(x, y).lon, frame.lonLatAt(x, y).lat)
        expect(back.x).toBeCloseTo(x, 6)
        expect(back.y).toBeCloseTo(y, 6)
      }
      const start = loop[0]!
      expect(frame.mmAt(start.lon, start.lat).x).toBeCloseTo(frame.trailMm[0]!.x, 6)
      expect(frame.mmAt(start.lon, start.lat).y).toBeCloseTo(frame.trailMm[0]!.y, 6)
    }
  })

  it('rotates the map', () => {
    const base = planFrame(loop, settingsWith().shape)
    const turned = planFrame(loop, settingsWith({ rotationDeg: 90 }).shape)
    expect(turned.trailMm[0]).not.toEqual(base.trailMm[0])
  })
})

describe('buildModel', () => {
  const settings = bareSettings({ kind: 'hexagon' })
  const frame = planFrame(loop, settings.shape)
  const model = buildModel(frame, mountain, settings)

  it('produces closed Terrain and Trail bodies', () => {
    expect(model.bodies.map((b) => [b.id, b.watertight])).toEqual([
      ['terrain', true],
      ['trail', true],
    ])
  })

  it('stacks base thickness, relief and trail height', () => {
    const { base, trail } = settings
    const expected = base.thicknessMm + model.info.reliefMm + trail.heightMm
    expect(model.info.sizeMm.z).toBeLessThanOrEqual(expected + 0.01)
    expect(model.info.sizeMm.z).toBeGreaterThan(base.thicknessMm)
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

  it('multiplies the exaggeration of either mode by the Relief multiplier', () => {
    const doubled = buildModel(frame, mountain, { ...settings, terrain: { ...settings.terrain, reliefMultiplier: 2 } })
    expect(doubled.info.exaggeration).toBeCloseTo(model.info.exaggeration * 2, 9)
    expect(doubled.info.reliefMm).toBeCloseTo(model.info.reliefMm * 2, 6)
    const manual = buildModel(frame, mountain, {
      ...settings,
      terrain: { ...settings.terrain, exaggeration: 1.5, reliefMultiplier: 3 },
    })
    expect(manual.info.exaggeration).toBeCloseTo(4.5, 9)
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

describe('buildModel with the Nameplate and the markers', () => {
  it.each(['hexagon', 'circle'] as const)('builds closed bodies for a %s, with a plate that sticks out of the front', (kind) => {
    const settings = settingsWith({ kind, sizeMm: 150 })
    const front = { ...settings, nameplate: { ...settings.nameplate, placement: 'front' as const } }
    const model = buildModel(planFrame(loop, front.shape), mountain, front, plate)
    expect(model.bodies.map((b) => b.id)).toEqual(['terrain', 'trail', 'nameplate', 'text', 'start', 'finish'])
    expect(model.bodies.every((b) => b.watertight)).toBe(true)
    expect(model.info.warnings).toEqual([])
    const bare = buildModel(planFrame(loop, settings.shape), mountain, bareSettings({ kind, sizeMm: 150 }))
    const length = (settings.base.thicknessMm - settings.nameplate.frontEdgeMm) / Math.tan((settings.nameplate.slopeDeg * Math.PI) / 180)
    expect(model.info.sizeMm.y - bare.info.sizeMm.y).toBeCloseTo(length, 1)
  })

  it.each(['hexagon', 'circle'] as const)('puts the plate on the wall nearest the start for a %s', (kind) => {
    const settings = settingsWith({ kind, sizeMm: 150 })
    const frame = planFrame(loop, settings.shape)
    const model = buildModel(frame, mountain, settings, plate)
    const mesh = model.bodies.find((b) => b.id === 'nameplate')!.mesh
    let x = 0
    let y = 0
    for (let i = 0; i < mesh.positions.length; i += 3) {
      x += mesh.positions[i]!
      y += mesh.positions[i + 1]!
    }
    const plateAngle = Math.atan2(y, x)
    const start = frame.trailMm[0]!
    const startAngle = Math.atan2(start.y, start.x)
    const apart = Math.abs(Math.atan2(Math.sin(plateAngle - startAngle), Math.cos(plateAngle - startAngle)))
    // A circle plate points straight at the start, and a hexagon plate is on the face within 30° of it.
    expect(apart).toBeLessThanOrEqual(kind === 'circle' ? 0.02 : Math.PI / 6 + 0.02)
    expect(model.bodies.every((b) => b.watertight)).toBe(true)
  })

  it('leaves out the plate text when no font is given, and the plate when it is off', () => {
    const settings = settingsWith({ kind: 'hexagon' })
    const frame = planFrame(loop, settings.shape)
    expect(buildModel(frame, mountain, settings).bodies.map((b) => b.id)).toEqual(['terrain', 'trail', 'nameplate', 'start', 'finish'])
    const off = { ...settings, nameplate: { ...settings.nameplate, enabled: false } }
    expect(buildModel(frame, mountain, off, plate).bodies.map((b) => b.id)).toEqual(['terrain', 'trail', 'start', 'finish'])
  })

  it('draws separate markers for an open route and one shared marker for a loop', () => {
    const settings = settingsWith({ kind: 'hexagon' })
    expect(buildModel(planFrame(loop, settings.shape), mountain, settings).info.markersMerged).toBe(false)
    expect(buildModel(planFrame(closedLoop, settings.shape), mountain, settings).info.markersMerged).toBe(true)
  })

  it('reports a Title that had to be shortened', () => {
    const settings = settingsWith({ kind: 'hexagon' })
    const long = { ...plate, content: { ...plate.content, title: 'Supercalifragilisticexpialidocious'.repeat(3) } }
    const model = buildModel(planFrame(loop, settings.shape), mountain, settings, long)
    expect(model.info.warnings.join(' ')).toContain('too long')
  })
})

describe('buildModel with Elements', () => {
  const settings = bareSettings({ kind: 'hexagon' })
  const frame = planFrame(loop, settings.shape)
  const plain = buildModel(frame, mountain, settings)
  // Water on the west half, town on the east half, a road along the middle.
  const field = {
    classAt: (x: number) => (Math.abs(x) < 0.6 ? CLASS.road : x < 0 ? CLASS.water : CLASS.town),
  }
  const withField = buildModel(frame, mountain, settings, undefined, field)
  const offsets = elementOffsets(settings.elements)

  const terrain = (m: typeof plain) => m.bodies.find((b) => b.id === 'terrain')!
  const trail = (m: typeof plain) => m.bodies.find((b) => b.id === 'trail')!.mesh.positions

  it('keeps every body closed', () => {
    expect(withField.bodies.every((b) => b.watertight)).toBe(true)
  })

  it('moves each Terrain vertex by the offset of its class, and leaves the outer ring and the bottom alone', () => {
    const a = terrain(plain).mesh.positions
    const b = terrain(withField).mesh.positions
    const classes = terrain(withField).vertexClass!
    expect(classes).toHaveLength(a.length / 3)
    expect(terrain(plain).vertexClass).toBeUndefined()
    const seen = new Set<number>()
    for (let v = 0; v < classes.length; v++) {
      expect(b[v * 3 + 2]! - a[v * 3 + 2]!).toBeCloseTo(offsets[classes[v]!]!, 4)
      seen.add(classes[v]!)
    }
    expect([...seen].sort()).toEqual([CLASS.plain, CLASS.town, CLASS.water, CLASS.road])
    // The bottom ring and the bottom centre are the last vertices, and they have no class.
    const bottom = a.length / 3 - 1
    expect(classes[bottom]).toBe(CLASS.plain)
    expect(b[bottom * 3 + 2]).toBe(0)
  })

  it('lets the Trail cross water as a bridge: its top stays at the plain surface, and its feet reach the recess', () => {
    const lake = buildModel(frame, mountain, settings, undefined, { classAt: () => CLASS.water })
    const range = (positions: Float32Array) => {
      let high = -Infinity
      let low = Infinity
      for (let i = 2; i < positions.length; i += 3) {
        high = Math.max(high, positions[i]!)
        low = Math.min(low, positions[i]!)
      }
      return { high, low }
    }
    const dry = range(trail(plain))
    const wet = range(trail(lake))
    expect(wet.high).toBeCloseTo(dry.high, 3)
    expect(wet.low).toBeLessThan(dry.low - 0.3)
    expect(lake.bodies.every((b) => b.watertight)).toBe(true)
  })

  it('is the same model without a field', () => {
    expect(terrain(buildModel(frame, mountain, settings, undefined, undefined)).mesh.positions).toEqual(terrain(plain).mesh.positions)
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
