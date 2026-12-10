import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../config/defaults'
import { buildPlateMesh, buildPlateText, layoutPlate, plateGeometry } from './nameplate'
import { loadTestFont } from './testFont'
import { analyzeMesh } from './validate'

const font = loadTestFont()
const s = DEFAULT_SETTINGS.nameplate
const rows = ['36.33 km   ·   7 h 40 min', '↑ 1460 m   ↓ 1461 m   max 766 m']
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

  it('shrinks a long Title, then wraps it, then shortens it', () => {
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
    const none = layoutPlate(font, { title: 'Only a title', rows: ['', ''] }, hexagon, s)
    expect(none.lines).toHaveLength(1)
    const top = none.lines[0]!.baselineV - 5
    expect(top).toBeCloseTo((hexagon.slopeLength - 5) / 2, 5)
    expect(layoutPlate(font, { title: '', rows: [] }, hexagon, s).lines).toEqual([])
  })

  it('warns when the text cannot fit the height of a short plate', () => {
    const flatPlate = plateGeometry('hexagon', 75, 10, { ...s, slopeDeg: 60 })
    const result = layoutPlate(font, content, flatPlate, s)
    expect(result.warnings.join(' ')).toContain('taller than the plate')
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
