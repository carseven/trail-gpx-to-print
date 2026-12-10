import { describe, expect, it } from 'vitest'
import { groupContours, extrudePolygons, cleanRing, signedArea } from './solid'
import { ellipsize, textPolygons, textWidthMm } from './text'
import { loadBundledFont } from './font'
import type { Point2 } from './types'
import { analyzeMesh } from './validate'

const font = loadBundledFont()
const square = (x: number, y: number, size: number): Point2[] => [
  { x, y },
  { x: x + size, y },
  { x: x + size, y: y + size },
  { x, y: y + size },
]

const flat = (x: number, y: number, h: number): [number, number, number] => [x, y, h]

describe('groupContours', () => {
  it('puts a hole inside its outer shape, whatever the direction of the contours', () => {
    const outer = square(0, 0, 10)
    const hole = square(3, 3, 4)
    for (const [o, h] of [
      [outer, hole.slice().reverse()],
      [outer.slice().reverse(), hole],
    ]) {
      const polygons = groupContours([o!, h!])
      expect(polygons).toHaveLength(1)
      expect(polygons[0]!.holes).toHaveLength(1)
      expect(signedArea(polygons[0]!.outer)).toBeGreaterThan(0)
      expect(signedArea(polygons[0]!.holes[0]!)).toBeLessThan(0)
    }
  })

  it('keeps separate shapes apart, such as the dot of an i', () => {
    expect(groupContours([square(0, 0, 2), square(5, 0, 1)])).toHaveLength(2)
  })

  it('drops repeated and collinear points', () => {
    const ring = cleanRing([
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ])
    expect(ring).toHaveLength(4)
  })
})

describe('extrudePolygons', () => {
  it('builds a closed solid with the volume of the shape times its height', () => {
    const mesh = extrudePolygons([{ outer: square(0, 0, 10), holes: [square(3, 3, 4).reverse()] }], flat, 0, 2)
    const analysis = analyzeMesh(mesh)
    expect(analysis.watertight).toBe(true)
    expect(analysis.volume).toBeCloseTo((100 - 16) * 2, 5)
  })

  it('stays closed and outward when the mapping mirrors the shape', () => {
    const mesh = extrudePolygons([{ outer: square(0, 0, 3), holes: [] }], (x, y, h) => [-x, y, h], 0, 1)
    expect(analyzeMesh(mesh).watertight).toBe(true)
    expect(analyzeMesh(mesh).volume).toBeCloseTo(9, 5)
  })
})

describe('text', () => {
  it('measures a longer text as wider and a taller size as wider', () => {
    expect(textWidthMm(font, 'Valldigna extreme', 7)).toBeGreaterThan(textWidthMm(font, 'Valldigna', 7))
    expect(textWidthMm(font, 'Valldigna', 7)).toBeGreaterThan(textWidthMm(font, 'Valldigna', 3.5))
  })

  it('writes capital letters as tall as asked', () => {
    const polygons = textPolygons(font, 'H', 7, 0, 0)
    const ys = polygons.flatMap((p) => p.outer.map((pt) => pt.y))
    expect(Math.max(...ys)).toBeCloseTo(7, 1)
    expect(Math.min(...ys)).toBeCloseTo(0, 1)
  })

  it('builds closed solids for every character the nameplate uses, including Catalan and Spanish accents', () => {
    const sample =
      'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:+-–/↑↓…·àèéíòóúïüçñÀÈÉÍÒÓÚÇÑ'
    for (const character of sample.replace(/ /g, '')) {
      const polygons = textPolygons(font, character, 7, 0, 0)
      expect(polygons.length, character).toBeGreaterThan(0)
      const mesh = extrudePolygons(polygons, flat, 0, 0.6)
      const analysis = analyzeMesh(mesh)
      expect(analysis.watertight, `closed: ${character}`).toBe(true)
      expect(analysis.volume, `volume: ${character}`).toBeGreaterThan(0)
    }
  })

  it('builds one closed body for a whole line', () => {
    const mesh = extrudePolygons(textPolygons(font, 'Valldigna extreme  ↑ 1460 m', 7, 0, 0), flat, 0, 0.6)
    expect(analyzeMesh(mesh).watertight).toBe(true)
  })

  it('replaces a character the font lacks', () => {
    expect(textPolygons(font, '✈', 7, 0, 0).length).toBeGreaterThan(0)
  })

  it('shortens text with an ellipsis until it fits', () => {
    const text = 'Tavernes de la Valldigna extreme loop'
    const short = ellipsize(font, text, 7, 40)
    expect(short.endsWith('…')).toBe(true)
    expect(textWidthMm(font, short, 7)).toBeLessThanOrEqual(40)
    expect(ellipsize(font, 'Short', 7, 40)).toBe('Short')
  })
})
