import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../config/defaults'
import { buildPlateMesh, buildPlateText, layoutPlate, plateGeometry, plateRotation } from './nameplate'
import { loadBundledFont } from './font'
import { analyzeMesh } from './validate'

const DEG = Math.PI / 180

const font = loadBundledFont()
const s = DEFAULT_SETTINGS.nameplate
const rows = [
  { items: ['36.33 km', '7 h 40 min'], separator: '   ·   ' },
  { items: ['↑ 1460 m', '↓ 1461 m', 'max 766 m'], separator: '   ' },
]
const content = { title: 'Valldigna extreme', rows }

const hexagon = plateGeometry('hexagon', 75, 10, s)
const circle = plateGeometry('circle', 75, 10, s)

function bounds(positions: Float32Array) {
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k]!, positions[i + k]!)
      hi[k] = Math.max(hi[k]!, positions[i + k]!)
    }
  }
  return { lo, hi }
}

describe('plateGeometry', () => {
  it('derives the length and the slope length from the slope, the base thickness and the front edge', () => {
    expect(hexagon.length).toBeCloseTo(9 / Math.tan((20 * Math.PI) / 180), 6)
    expect(hexagon.slopeLength).toBeCloseTo(9 / Math.sin((20 * Math.PI) / 180), 6)
  })

  it('keeps the front edge below the base thickness and the slope in a sane range', () => {
    const odd = plateGeometry('hexagon', 75, 5, { ...s, frontEdgeMm: 9, slopeDeg: 89 })
    expect(odd.frontEdge).toBeLessThan(5)
    expect(odd.slope).toBeLessThanOrEqual((60 * Math.PI) / 180 + 1e-9)
  })
})

describe('buildPlateMesh', () => {
  it('builds a closed wedge as wide as the front face of a hexagon', () => {
    const mesh = buildPlateMesh(hexagon)
    const analysis = analyzeMesh(mesh)
    expect(analysis.watertight).toBe(true)
    const { lo, hi } = bounds(mesh.positions)
    const apothem = 75 * Math.cos(Math.PI / 6)
    expect(lo[0]).toBeCloseTo(-37.5, 5)
    expect(hi[0]).toBeCloseTo(37.5, 5)
    expect(lo[1]).toBeCloseTo(-apothem - hexagon.length, 5)
    expect(hi[1]).toBeCloseTo(-apothem + hexagon.embed, 5)
    expect(lo[2]).toBe(0)
    expect(hi[2]).toBeCloseTo(10, 5)
    // Pentagon profile area (shoelace) times the width of the front face.
    const profile = [
      [-hexagon.embed, 0],
      [hexagon.length, 0],
      [hexagon.length, hexagon.frontEdge],
      [0, 10],
      [-hexagon.embed, 10],
    ] as const
    let area = 0
    profile.forEach(([d, z], i) => {
      const [d2, z2] = profile[(i + 1) % profile.length]!
      area += d * z2 - d2 * z
    })
    expect(analysis.volume).toBeCloseTo((Math.abs(area) / 2) * 75, 1)
  })

  it('builds a closed band that follows the front arc of a circle', () => {
    const mesh = buildPlateMesh(circle)
    expect(analyzeMesh(mesh).watertight).toBe(true)
    let farthest = 0
    let nearest = Infinity
    let widest = 0
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const x = mesh.positions[i]!
      const y = mesh.positions[i + 1]!
      farthest = Math.max(farthest, Math.hypot(x, y))
      nearest = Math.min(nearest, Math.hypot(x, y))
      widest = Math.max(widest, Math.abs(Math.atan2(x, -y)))
      expect(y).toBeLessThan(0)
    }
    expect(farthest).toBeCloseTo(75 + circle.length, 4)
    expect(nearest).toBeCloseTo(75 - circle.embed, 4)
    expect(widest).toBeCloseTo(circle.arc / 2, 4)
  })
})

describe('plateRotation', () => {
  it('keeps the plate at the front when asked, or when the start has no clear side', () => {
    expect(plateRotation('hexagon', 'front', { x: 40, y: 10 })).toBe(0)
    expect(plateRotation('circle', 'front', { x: 40, y: 10 })).toBe(0)
    expect(plateRotation('hexagon', 'start', undefined)).toBe(0)
    expect(plateRotation('circle', 'start', { x: 0.2, y: -0.3 })).toBe(0)
  })

  it('puts a circle plate straight in line with the start', () => {
    // The plate is built facing -y, so a start straight down needs no turn, and a start to the right needs a quarter turn back.
    expect(plateRotation('circle', 'start', { x: 0, y: -50 })).toBeCloseTo(0, 9)
    expect(plateRotation('circle', 'start', { x: 50, y: 0 })).toBeCloseTo(90 * DEG, 9)
    expect(plateRotation('circle', 'start', { x: 0, y: 50 })).toBeCloseTo(180 * DEG, 9)
  })

  it('snaps a hexagon plate to the face nearest the start', () => {
    // Hexagon faces face 30°, 90°, 150°, … so the faces next to the front sit at 210° and 330°.
    const near = (x: number, y: number) => {
      const degrees = Math.round((plateRotation('hexagon', 'start', { x, y }) / DEG) * 1000) / 1000
      return ((degrees % 360) + 360) % 360
    }
    expect(near(0, -50)).toBe(0)
    expect(near(30, -50)).toBe(60)
    expect(near(-30, -50)).toBe(300)
    expect(near(50, 0)).toBe(120)
    expect(near(0, 50)).toBe(180)
    expect(near(-50, 5)).toBe(240)
  })
})

describe('a turned plate', () => {
  it('sits on the wall it was turned to and stays closed, for a hexagon and a circle', () => {
    for (const [kind, rotation] of [
      ['hexagon', 120 * DEG],
      ['circle', 37 * DEG],
    ] as const) {
      const g = plateGeometry(kind, 75, 10, s, rotation)
      const mesh = buildPlateMesh(g)
      expect(analyzeMesh(mesh).watertight, kind).toBe(true)
      // The plate centre line points away from the origin along the front direction turned by `rotation`.
      const outward = { x: Math.cos(-Math.PI / 2 + rotation), y: Math.sin(-Math.PI / 2 + rotation) }
      let farthest = 0
      let centreX = 0
      let centreY = 0
      for (let i = 0; i < mesh.positions.length; i += 3) {
        const x = mesh.positions[i]!
        const y = mesh.positions[i + 1]!
        farthest = Math.max(farthest, x * outward.x + y * outward.y)
        centreX += x
        centreY += y
      }
      const apothem = kind === 'hexagon' ? 75 * Math.cos(Math.PI / 6) : 75
      expect(farthest, kind).toBeCloseTo(apothem + g.length, 3)
      const count = mesh.positions.length / 3
      expect((centreX / count) * outward.x + (centreY / count) * outward.y, kind).toBeGreaterThan(apothem)
    }
  })

  it('turns the letters with the plate and keeps them on the surface', () => {
    const rotation = 120 * DEG
    const g = plateGeometry('hexagon', 75, 10, s, rotation)
    const layout = layoutPlate(font, content, g, s)
    const mesh = buildPlateText(font, layout, g, s)
    expect(analyzeMesh(mesh).watertight).toBe(true)
    const outward = { x: Math.cos(-Math.PI / 2 + rotation), y: Math.sin(-Math.PI / 2 + rotation) }
    const sideways = { x: -outward.y, y: outward.x }
    const apothem = 75 * Math.cos(Math.PI / 6)
    const sin = Math.sin(g.slope)
    const cos = Math.cos(g.slope)
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const x = mesh.positions[i]!
      const y = mesh.positions[i + 1]!
      const z = mesh.positions[i + 2]!
      const out = x * outward.x + y * outward.y - apothem
      const side = x * sideways.x + y * sideways.y
      expect(Math.abs(side)).toBeLessThanOrEqual(37.5 - 2.9)
      // Height above the sloped surface stays between the embed depth and the letter height.
      const above = (z - 10 + out * (sin / cos)) * cos
      expect(above).toBeGreaterThanOrEqual(-0.3 - 1e-4)
      expect(above).toBeLessThanOrEqual(0.6 + 1e-4)
    }
  })
})

describe('layoutPlate', () => {
  it('puts the Title and the value rows from top to bottom inside the plate', () => {
    const { lines, warnings } = layoutPlate(font, content, hexagon, s)
    expect(warnings).toEqual([])
    expect(lines.map((l) => l.capMm)).toEqual([5, 3, 3])
    for (let i = 1; i < lines.length; i++) expect(lines[i]!.baselineV).toBeGreaterThan(lines[i - 1]!.baselineV)
    expect(lines[0]!.baselineV - 5).toBeGreaterThan(1.9)
    expect(lines[2]!.baselineV).toBeLessThan(hexagon.slopeLength - 1.9)
    for (const l of lines) expect(l.widthMm).toBeLessThanOrEqual(75 - 6)
  })

  it('scales the Title and the value rows together from one text size', () => {
    const small = layoutPlate(font, content, hexagon, { ...s, textSizeMm: 3 })
    expect(small.warnings).toEqual([])
    expect(small.lines[0]!.capMm).toBeCloseTo(3, 6)
    expect(small.lines.slice(1).map((l) => l.capMm)).toEqual([expect.closeTo(1.8, 6), expect.closeTo(1.8, 6)])
    const medium = layoutPlate(font, content, hexagon, { ...s, textSizeMm: 4 })
    expect(medium.lines[0]!.capMm).toBeCloseTo(4, 6)
    expect(medium.lines[1]!.capMm).toBeCloseTo(2.4, 6)
  })

  it('breaks a value row that is too wide, and keeps every line the same size', () => {
    const narrow = plateGeometry('hexagon', 55, 10, s)
    const { lines, warnings } = layoutPlate(font, content, narrow, s)
    expect(warnings).toEqual([])
    // The time row fits on one line, and the elevation row breaks into two.
    const values = lines.slice(1)
    expect(values).toHaveLength(3)
    const text = values.map((l) => l.text).join(' ')
    for (const part of ['36.33 km', '7 h 40 min', '1460 m', '1461 m', 'max 766 m']) expect(text).toContain(part)
    expect(text).not.toContain('…')
    expect(new Set(values.map((l) => l.capMm)).size).toBe(1)
    for (const l of lines) expect(l.widthMm).toBeLessThanOrEqual(55 - 6)
  })

  it('shrinks all the text together on a small plate, and never beyond the text size', () => {
    const small = plateGeometry('hexagon', 45, 10, s)
    const { lines, warnings } = layoutPlate(font, content, small, s)
    expect(warnings).toEqual([])
    const values = lines.slice(1)
    expect(new Set(values.map((l) => l.capMm)).size).toBe(1)
    expect(values[0]!.capMm).toBeLessThan(3)
    expect(values[0]!.capMm).toBeGreaterThanOrEqual(2.2 - 1e-9)
    expect(lines[0]!.capMm).toBeLessThan(5)
    expect(lines.at(-1)!.baselineV).toBeLessThan(small.slopeLength)
    for (const l of lines) expect(l.widthMm).toBeLessThanOrEqual(45 - 6)
    // The text size is the largest size: a plate with room keeps it.
    expect(layoutPlate(font, content, hexagon, s).lines[0]!.capMm).toBe(5)
  })

  it('shortens a single value that is wider than the plate, even at the smallest size', () => {
    const narrow = plateGeometry('hexagon', 45, 10, s)
    const wide = { title: 'x', rows: [{ items: ['a'.repeat(200)], separator: '' }] }
    const { lines, warnings } = layoutPlate(font, wide, narrow, s)
    expect(lines.at(-1)!.text.endsWith('…')).toBe(true)
    expect(warnings.join(' ')).toContain('too long')
  })

  it('shrinks, then wraps, then shortens a long Title', () => {
    const shrunk = layoutPlate(font, { title: 'Tavernes de la Valldigna loop', rows }, hexagon, s)
    expect(shrunk.lines[0]!.capMm).toBeCloseTo(3.25, 6)
    expect(shrunk.lines[0]!.text).toBe('Tavernes de la Valldigna loop')

    const wrapped = layoutPlate(font, { title: 'The long way round the Valldigna valley', rows }, hexagon, s)
    expect(wrapped.lines.slice(0, 2).every((l) => Math.abs(l.capMm - 3.25) < 1e-6)).toBe(true)
    expect(wrapped.lines[0]!.text + ' ' + wrapped.lines[1]!.text).toContain('Valldigna')
    expect(wrapped.warnings).toEqual([])

    const huge = 'Supercalifragilisticexpialidocious'.repeat(3)
    const cut = layoutPlate(font, { title: huge, rows }, hexagon, s)
    expect(cut.lines[0]!.text.endsWith('…')).toBe(true)
    expect(cut.warnings.join(' ')).toContain('too long')
  })

  it('leaves out empty rows and centres what remains', () => {
    const none = layoutPlate(font, { title: 'Only a title', rows: [{ items: [], separator: '' }, { items: ['', ' '], separator: '' }] }, hexagon, s)
    expect(none.lines).toHaveLength(1)
    const top = none.lines[0]!.baselineV - 5
    expect(top).toBeCloseTo((hexagon.slopeLength - 5) / 2, 5)
    expect(layoutPlate(font, { title: '', rows: [] }, hexagon, s).lines).toEqual([])
  })

  it('warns when the text cannot fit the height of a short plate and auto-fit is off', () => {
    const flatPlate = plateGeometry('hexagon', 75, 10, { ...s, slopeDeg: 60 })
    const result = layoutPlate(font, content, flatPlate, { ...s, autoFit: false })
    expect(result.warnings.join(' ')).toContain('taller than the plate')
  })

  it('fits a small model by shrinking all the text, with no cut text and no overflow', () => {
    // A 75 mm model has a plate of 31.5 mm of usable width.
    const small = plateGeometry('hexagon', 37.5, 10, s)
    const { lines, warnings } = layoutPlate(font, content, small, s)
    const titleLines = lines.filter((l) => l.capMm === lines[0]!.capMm).map((l) => l.text)
    expect(titleLines.join(' ')).toBe(content.title)
    expect(lines.some((l) => l.text.includes('…'))).toBe(false)
    expect(warnings.join(' ')).not.toMatch(/too long|shortened|taller/)
    for (const l of lines) expect(l.widthMm).toBeLessThanOrEqual(37.5 - 6 + 1e-6)
    expect(lines.at(-1)!.baselineV).toBeLessThan(small.slopeLength - 1.9)
    expect(lines[0]!.capMm).toBeLessThan(3.67)
    expect(new Set(lines.slice(titleLines.length).map((l) => l.capMm)).size).toBe(1)
  })

  it('makes the plate longer with a flatter slope when the Base is thin, and keeps the text readable', () => {
    // A 75 mm model with a thin Base: the plate is too short at the default slope.
    const thin = plateGeometry('hexagon', 43.3, 5, s)
    const old = layoutPlate(font, content, thin, { ...s, autoFit: false })
    expect(old.warnings.join(' ')).toMatch(/taller than the plate|shortened/)

    const fitted = layoutPlate(font, content, thin, s)
    expect(fitted.geometry.slope).toBeLessThan(thin.slope)
    expect(fitted.geometry.length).toBeGreaterThan(thin.length)
    // The Base and the front edge stay as they are, so the plate still meets the Base at its thickness.
    expect(fitted.geometry.baseThickness).toBe(thin.baseThickness)
    expect(fitted.geometry.frontEdge).toBe(thin.frontEdge)
    expect(fitted.geometry.length * Math.tan(fitted.geometry.slope)).toBeCloseTo(thin.baseThickness - thin.frontEdge, 6)
    expect(fitted.lines.some((l) => l.text.includes('…'))).toBe(false)
    expect(fitted.lines.at(-1)!.capMm).toBeGreaterThanOrEqual(2.2 - 1e-9)
    expect(fitted.lines.at(-1)!.baselineV).toBeLessThan(fitted.geometry.slopeLength - 1.9)
    expect(fitted.warnings.join(' ')).toContain('plate slope')
    expect(fitted.warnings.join(' ')).not.toContain('may not print well')
  })

  it('leaves the slope alone when the text fits, and when auto-fit is off', () => {
    expect(layoutPlate(font, content, hexagon, s).geometry).toBe(hexagon)
    const thin = plateGeometry('hexagon', 43.3, 5, s)
    expect(layoutPlate(font, content, thin, { ...s, autoFit: false }).geometry).toBe(thin)
  })

  it('warns when auto-fit had to shrink the value rows below a printable size', () => {
    const tiny = plateGeometry('hexagon', 15, 10, s)
    const { lines, warnings } = layoutPlate(font, content, tiny, s)
    expect(lines.at(-1)!.capMm).toBeLessThan(2.2)
    expect(warnings.join(' ')).toContain('may not print well')
    // A roomy plate has no such warning.
    expect(layoutPlate(font, content, hexagon, s).warnings).toEqual([])
  })

  it('keeps the exact text size when auto-fit is off, and says when it does not fit', () => {
    const small = plateGeometry('hexagon', 37.5, 10, s)
    const exact = layoutPlate(font, content, small, { ...s, autoFit: false })
    expect(exact.lines.at(-1)!.capMm).toBeCloseTo(3, 6)
    expect(exact.warnings.length).toBeGreaterThan(0)
    expect(layoutPlate(font, content, hexagon, { ...s, autoFit: false })).toEqual(layoutPlate(font, content, hexagon, s))
  })
})

describe('buildPlateText', () => {
  it('lays raised letters on a sloped hexagon plate, inside the plate', () => {
    const layout = layoutPlate(font, content, hexagon, s)
    const mesh = buildPlateText(font, layout, hexagon, s)
    expect(analyzeMesh(mesh).watertight).toBe(true)
    const sin = Math.sin(hexagon.slope)
    const cos = Math.cos(hexagon.slope)
    const apothem = 75 * Math.cos(Math.PI / 6)
    let top = -Infinity
    let bottom = Infinity
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const x = mesh.positions[i]!
      const y = mesh.positions[i + 1]!
      const z = mesh.positions[i + 2]!
      const height = (y + apothem) * -sin + (z - 10) * cos
      top = Math.max(top, height)
      bottom = Math.min(bottom, height)
      expect(Math.abs(x)).toBeLessThanOrEqual(37.5 - 2.9)
      expect(-(y + apothem)).toBeLessThanOrEqual(hexagon.length)
    }
    expect(top).toBeCloseTo(0.6, 4)
    expect(bottom).toBeCloseTo(-0.3, 4)
  })

  it('bends the letters around the front arc of a circle', () => {
    const layout = layoutPlate(font, content, circle, s)
    const mesh = buildPlateText(font, layout, circle, s)
    expect(analyzeMesh(mesh).watertight).toBe(true)
    const tan = Math.tan(circle.slope)
    const cos = Math.cos(circle.slope)
    let top = -Infinity
    let bottom = Infinity
    let widest = 0
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const x = mesh.positions[i]!
      const y = mesh.positions[i + 1]!
      const z = mesh.positions[i + 2]!
      const height = (z - 10 + (Math.hypot(x, y) - 75) * tan) * cos
      top = Math.max(top, height)
      bottom = Math.min(bottom, height)
      widest = Math.max(widest, Math.abs(Math.atan2(x, -y)))
    }
    expect(top).toBeCloseTo(0.6, 4)
    expect(bottom).toBeCloseTo(-0.3, 4)
    expect(widest).toBeLessThan(circle.arc / 2)
  })
})
