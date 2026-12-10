import type { Font, Glyph, PathCommand } from 'opentype.js'
import { groupContours, type PolygonWithHoles } from './solid'
import type { Point2 } from './types'

export interface TextFont {
  font: Font
  // Capital letter height as a fraction of the em, so sizes can be given as the height of a capital.
  capRatio: number
}

const FALLBACK_CAP_RATIO = 0.72
const QUADRATIC_STEPS = 5
const CUBIC_STEPS = 6

export function createTextFont(font: Font): TextFont {
  const cap = font.tables.os2?.sCapHeight
  return { font, capRatio: cap ? cap / font.unitsPerEm : FALLBACK_CAP_RATIO }
}

function glyphFor(tf: TextFont, character: string): Glyph {
  const known = tf.font.charToGlyphIndex(character) !== 0
  return tf.font.charToGlyph(known ? character : '?')
}

interface Run {
  glyphs: Glyph[]
  // Left edge of each glyph, in font units.
  offsets: number[]
  width: number
}

function run(tf: TextFont, text: string): Run {
  const glyphs = [...text].map((c) => glyphFor(tf, c))
  const offsets: number[] = []
  let x = 0
  glyphs.forEach((glyph, i) => {
    if (i > 0) {
      let kern = 0
      try {
        kern = tf.font.getKerningValue(glyphs[i - 1]!, glyph) || 0
      } catch {
        kern = 0
      }
      x += kern
    }
    offsets.push(x)
    x += glyph.advanceWidth ?? 0
  })
  return { glyphs, offsets, width: x }
}

// Millimetres per font unit when capital letters are `capMm` tall.
function unitScale(tf: TextFont, capMm: number): number {
  return capMm / tf.capRatio / tf.font.unitsPerEm
}

export function textWidthMm(tf: TextFont, text: string, capMm: number): number {
  return run(tf, text).width * unitScale(tf, capMm)
}

function flatten(commands: PathCommand[]): Point2[][] {
  const rings: Point2[][] = []
  let ring: Point2[] = []
  let at: Point2 = { x: 0, y: 0 }
  const close = () => {
    if (ring.length >= 3) rings.push(ring)
    ring = []
  }
  for (const c of commands) {
    if (c.type === 'M') {
      close()
      at = { x: c.x!, y: c.y! }
      ring = [at]
    } else if (c.type === 'L') {
      at = { x: c.x!, y: c.y! }
      ring.push(at)
    } else if (c.type === 'Q') {
      const from = at
      for (let s = 1; s <= QUADRATIC_STEPS; s++) {
        const t = s / QUADRATIC_STEPS
        const u = 1 - t
        ring.push({
          x: u * u * from.x + 2 * u * t * c.x1! + t * t * c.x!,
          y: u * u * from.y + 2 * u * t * c.y1! + t * t * c.y!,
        })
      }
      at = { x: c.x!, y: c.y! }
    } else if (c.type === 'C') {
      const from = at
      for (let s = 1; s <= CUBIC_STEPS; s++) {
        const t = s / CUBIC_STEPS
        const u = 1 - t
        ring.push({
          x: u ** 3 * from.x + 3 * u * u * t * c.x1! + 3 * u * t * t * c.x2! + t ** 3 * c.x!,
          y: u ** 3 * from.y + 3 * u * u * t * c.y1! + 3 * u * t * t * c.y2! + t ** 3 * c.y!,
        })
      }
      at = { x: c.x!, y: c.y! }
    } else {
      close()
    }
  }
  close()
  return rings
}

// Letter shapes of one line in millimetres, with y pointing up. `left` is the x of the line start and `baseline` the y of the baseline.
export function textPolygons(tf: TextFont, text: string, capMm: number, left: number, baseline: number): PolygonWithHoles[] {
  const { glyphs, offsets } = run(tf, text)
  const scale = unitScale(tf, capMm)
  const polygons: PolygonWithHoles[] = []
  glyphs.forEach((glyph, i) => {
    // opentype.js returns y pointing down, so flip it. A path at font size `unitsPerEm` is in font units.
    const commands = glyph.getPath(0, 0, tf.font.unitsPerEm).commands
    const contours = flatten(commands).map((ring) =>
      ring.map((p) => ({ x: left + (offsets[i]! + p.x) * scale, y: baseline - p.y * scale })),
    )
    polygons.push(...groupContours(contours))
  })
  return polygons
}

// Shortens a line with an ellipsis until it fits `maxMm`.
export function ellipsize(tf: TextFont, text: string, capMm: number, maxMm: number): string {
  if (textWidthMm(tf, text, capMm) <= maxMm) return text
  const chars = [...text]
  while (chars.length > 1) {
    chars.pop()
    const candidate = chars.join('').trimEnd() + '…'
    if (textWidthMm(tf, candidate, capMm) <= maxMm) return candidate
  }
  return '…'
}
