import { STAT_TEXT_SHARE, type Settings, type ShapeKind } from '../config/defaults'
import { orientOutward } from './markers'
import { extrudePolygons, type PolygonWithHoles } from './solid'
import { ellipsize, textPolygons, textWidthMm, type TextFont } from './text'
import type { TriMesh } from './types'

const DEG = Math.PI / 180
const MIN_SLOPE_DEG = 5
const MAX_SLOPE_DEG = 60
const MIN_EDGE_GAP = 0.2
const SECTION_SPACING_MM = 0.4
const SIDE_MARGIN_MM = 3
const TOP_MARGIN_MM = 2
// A Title that does not fit shrinks to this share of its size, but never below the smallest size that still prints well.
const SMALL_TITLE_SHARE = 0.65
const MIN_TITLE_MM = 3
const MIN_STAT_MM = 2.2
// Auto-fit never shrinks a value row below this, whatever the plate size.
const SMALLEST_STAT_MM = 1

export interface PlateGeometry {
  kind: ShapeKind
  // Circumradius of the Shape: the wall radius of a circle, and the side length of a hexagon.
  radius: number
  baseThickness: number
  frontEdge: number
  slope: number
  arc: number
  embed: number
  // How far the plate sticks out from the wall.
  length: number
  // Length of the sloped surface from the wall to the front edge.
  slopeLength: number
  // Turn of the plate around the vertical axis, counter-clockwise from the front (the -y side), in radians.
  rotation: number
}

export function plateGeometry(
  kind: ShapeKind,
  radius: number,
  baseThickness: number,
  s: Settings['nameplate'],
  rotation = 0,
): PlateGeometry {
  const slope = Math.min(MAX_SLOPE_DEG, Math.max(MIN_SLOPE_DEG, s.slopeDeg)) * DEG
  const frontEdge = Math.max(0.2, Math.min(s.frontEdgeMm, baseThickness - MIN_EDGE_GAP))
  const rise = baseThickness - frontEdge
  return {
    kind,
    radius,
    baseThickness,
    frontEdge,
    slope,
    arc: Math.min(Math.PI, Math.max(10 * DEG, s.arcDeg * DEG)),
    embed: s.embedMm,
    length: rise / Math.tan(slope),
    slopeLength: rise / Math.sin(slope),
    rotation,
  }
}

const FRONT_ANGLE = -Math.PI / 2
const HEX_FACE_STEP = Math.PI / 3
// A start this close to the centre has no clear side, so the plate stays at the front.
const MIN_START_DISTANCE_MM = 1

// The turn that puts the plate on the wall nearest the start. A hexagon plate snaps to the closest face,
// and a circle plate centres on the start direction. `start` is in print millimetres, centred on the Shape.
export function plateRotation(
  kind: ShapeKind,
  placement: Settings['nameplate']['placement'],
  start: { x: number; y: number } | undefined,
): number {
  if (placement === 'front' || !start || Math.hypot(start.x, start.y) < MIN_START_DISTANCE_MM) return 0
  const towardStart = Math.atan2(start.y, start.x)
  if (kind === 'circle') return towardStart - FRONT_ANGLE
  // Hexagon face centres sit at 30°, 90°, … so the front face is the one at -90°.
  const faces = Math.round((towardStart - FRONT_ANGLE) / HEX_FACE_STEP)
  return faces * HEX_FACE_STEP
}

function apothem(g: PlateGeometry): number {
  return g.radius * Math.cos(Math.PI / 6)
}

function turn(g: PlateGeometry, x: number, y: number, z: number): [number, number, number] {
  const cos = Math.cos(g.rotation)
  const sin = Math.sin(g.rotation)
  return [x * cos - y * sin, x * sin + y * cos, z]
}

// A position on the plate. `d` is the distance out from the wall, `z` the height, and `s` runs along the plate:
// across the face on a hexagon, and around the arc on a circle (an angle from the plate centre).
function plateAt(g: PlateGeometry, s: number, d: number, z: number): [number, number, number] {
  if (g.kind === 'hexagon') return turn(g, s, -apothem(g) - d, z)
  const theta = FRONT_ANGLE + s
  const r = g.radius + d
  return turn(g, r * Math.cos(theta), r * Math.sin(theta), z)
}

// The plate is a wedge: a pentagon profile swept along the front face (hexagon) or the front arc (circle).
// The part behind the wall sinks into the solid below, so the plate fuses with it.
export function buildPlateMesh(g: PlateGeometry): TriMesh {
  const profile: [number, number][] = [
    [-g.embed, 0],
    [g.length, 0],
    [g.length, g.frontEdge],
    [0, g.baseThickness],
    [-g.embed, g.baseThickness],
  ]
  const from = g.kind === 'hexagon' ? -g.radius / 2 : -g.arc / 2
  const to = -from
  const sections = g.kind === 'hexagon' ? 1 : Math.max(2, Math.ceil((g.arc * g.radius) / SECTION_SPACING_MM))

  const positions: number[] = []
  for (let k = 0; k <= sections; k++) {
    const s = from + ((to - from) * k) / sections
    for (const [d, z] of profile) positions.push(...plateAt(g, s, d, z))
  }

  const indices: number[] = []
  const at = (k: number, i: number) => k * 5 + (i % 5)
  for (let k = 0; k < sections; k++) {
    for (let i = 0; i < 5; i++) {
      indices.push(at(k, i), at(k, i + 1), at(k + 1, i + 1))
      indices.push(at(k, i), at(k + 1, i + 1), at(k + 1, i))
    }
  }
  for (let i = 1; i <= 3; i++) {
    indices.push(at(0, 0), at(0, i + 1), at(0, i))
    indices.push(at(sections, 0), at(sections, i), at(sections, i + 1))
  }
  return orientOutward({ positions: Float32Array.from(positions), indices: Uint32Array.from(indices) })
}

// Maps a flat letter point (x along the line, y up the slope) onto the plate. A line follows the curve on a circle.
export function plateSurface(g: PlateGeometry, baselineV: number) {
  const sin = Math.sin(g.slope)
  const cos = Math.cos(g.slope)
  const rowRadius = g.radius + baselineV * cos
  return (x: number, y: number, height: number): [number, number, number] => {
    const v = baselineV - y
    const d = v * cos
    const z = g.baseThickness - v * sin
    if (g.kind === 'hexagon') return turn(g, x, -apothem(g) - d - height * sin, z + height * cos)
    const theta = FRONT_ANGLE + x / rowRadius
    const r = g.radius + d + height * sin
    return turn(g, r * Math.cos(theta), r * Math.sin(theta), z + height * cos)
  }
}

export interface PlateRow {
  // Values that sit side by side, already written out with their units. A row that is too wide breaks between them.
  items: string[]
  separator: string
}

export interface PlateContent {
  title: string
  rows: PlateRow[]
}

export interface PlacedLine {
  text: string
  capMm: number
  widthMm: number
  // Distance down the slope from the wall to the baseline.
  baselineV: number
}

export interface PlateLayout {
  lines: PlacedLine[]
  warnings: string[]
  // The plate the lines sit on. Auto-fit can make its slope flatter, so the plate is longer.
  geometry: PlateGeometry
}

function wrapTwoLines(tf: TextFont, title: string, capMm: number, maxMm: number): string[] | null {
  const words = title.split(/\s+/).filter(Boolean)
  if (words.length < 2) return null
  let best: string[] | null = null
  for (let split = 1; split < words.length; split++) {
    const lines = [words.slice(0, split).join(' '), words.slice(split).join(' ')]
    const widest = Math.max(...lines.map((l) => textWidthMm(tf, l, capMm)))
    if (widest <= maxMm && (!best || widest < Math.max(...best.map((l) => textWidthMm(tf, l, capMm))))) best = lines
  }
  return best
}

// A row that is too wide for the plate breaks between its values, so no value is cut.
function breakRow(tf: TextFont, row: PlateRow, capMm: number, maxMm: number): string[] {
  const lines: string[] = []
  let current = ''
  for (const item of row.items.map((i) => i.trim()).filter(Boolean)) {
    const joined = current === '' ? item : current + row.separator + item
    if (current !== '' && textWidthMm(tf, joined, capMm) > maxMm) {
      lines.push(current)
      current = item
    } else {
      current = joined
    }
  }
  if (current !== '') lines.push(current)
  return lines
}

function stackLines(
  rows: { text: string; capMm: number; gapBefore: number }[],
  g: PlateGeometry,
  tf: TextFont,
): { lines: PlacedLine[]; height: number } {
  const total = rows.reduce((sum, r, i) => sum + r.capMm + (i > 0 ? r.gapBefore : 0), 0)
  const top = Math.max(TOP_MARGIN_MM, (g.slopeLength - total) / 2)
  const lines: PlacedLine[] = []
  let v = top
  rows.forEach((r, i) => {
    v += (i > 0 ? r.gapBefore : 0) + r.capMm
    lines.push({ text: r.text, capMm: r.capMm, widthMm: textWidthMm(tf, r.text, r.capMm), baselineV: v })
  })
  return { lines, height: top + total + TOP_MARGIN_MM }
}

// A step of the text shrinking to fit: each try is this share of the one before.
const FIT_STEP = 0.95

// Places the text at one text size. The Title shrinks first, then wraps onto two lines, then ends with an ellipsis.
// A value row that is too wide breaks into more lines. Any warning means the text does not fit at this size.
function layoutAtSize(tf: TextFont, content: PlateContent, g: PlateGeometry, size: number): PlateLayout {
  const available = (g.kind === 'hexagon' ? g.radius : g.radius * g.arc) - 2 * SIDE_MARGIN_MM
  const warnings: string[] = []
  const title = content.title.trim()

  const items = content.rows.flatMap((row) => row.items.map((item) => item.trim()).filter(Boolean))
  // All value lines share one size, so the plate reads evenly. Only a single value wider than the plate makes them shrink.
  let statCap = size * STAT_TEXT_SHARE
  while (items.some((text) => textWidthMm(tf, text, statCap) > available) && statCap > MIN_STAT_MM) statCap *= 0.92
  const placedRows = content.rows
    .flatMap((row) => breakRow(tf, row, statCap, available))
    .map((text) => {
      const fitted = textWidthMm(tf, text, statCap) <= available ? text : ellipsize(tf, text, statCap, available)
      if (fitted !== text) warnings.push('A value is too long for the plate and was shortened. Lower the text size or untick a value.')
      return { text: fitted, capMm: statCap, gapBefore: 0.6 * statCap }
    })

  const titleCap = size
  const small = Math.min(titleCap, Math.max(MIN_TITLE_MM, titleCap * SMALL_TITLE_SHARE))
  const candidates: { cap: number; lines: string[]; truncated: boolean }[] = []
  if (title !== '') {
    if (textWidthMm(tf, title, titleCap) <= available) candidates.push({ cap: titleCap, lines: [title], truncated: false })
    if (textWidthMm(tf, title, small) <= available) candidates.push({ cap: small, lines: [title], truncated: false })
    const wrapped = wrapTwoLines(tf, title, small, available)
    if (wrapped) candidates.push({ cap: small, lines: wrapped, truncated: false })
    candidates.push({ cap: small, lines: [ellipsize(tf, title, small, available)], truncated: true })
  } else {
    candidates.push({ cap: small, lines: [], truncated: false })
  }

  const build = (c: { cap: number; lines: string[] }) =>
    stackLines(
      [
        ...c.lines.map((text, i) => ({ text, capMm: c.cap, gapBefore: 0.5 * c.cap * (i > 0 ? 1 : 0) })),
        ...placedRows.map((r, i) => ({ ...r, gapBefore: i === 0 && c.lines.length > 0 ? 0.45 * c.cap : r.gapBefore })),
      ],
      g,
      tf,
    )

  // The first candidate whose lines also fit the plate from top to bottom wins. A hexagon plate or a circle plate is as tall as its slope.
  const chosen = candidates.find((c) => build(c).height <= g.slopeLength) ?? candidates[candidates.length - 1]!
  if (chosen.truncated) warnings.push('The title is too long, so it was shortened.')
  const result = build(chosen)
  if (result.height > g.slopeLength) {
    warnings.push('The text is taller than the plate. Use a shorter title, fewer values, or a longer slope.')
  }
  return { lines: result.lines, warnings: [...new Set(warnings)], geometry: g }
}

function withSlope(g: PlateGeometry, slope: number): PlateGeometry {
  const rise = g.baseThickness - g.frontEdge
  return { ...g, slope, length: rise / Math.tan(slope), slopeLength: rise / Math.sin(slope) }
}

// The plate with its slope lowered in 1° steps down to the flattest slope. A flatter slope makes a longer plate for the same Base.
function flatterPlates(g: PlateGeometry): PlateGeometry[] {
  const plates: PlateGeometry[] = []
  const start = g.slope / DEG
  for (let degrees = start - 1; degrees > MIN_SLOPE_DEG; degrees -= 1) plates.push(withSlope(g, degrees * DEG))
  if (start > MIN_SLOPE_DEG) plates.push(withSlope(g, MIN_SLOPE_DEG * DEG))
  return plates
}

function sizesDown(from: number, to: number): number[] {
  const sizes = [from]
  for (let size = from; size > to + 1e-9; ) {
    size = Math.max(to, size * FIT_STEP)
    sizes.push(size)
  }
  return sizes
}

// The text size setting is the largest size. With auto-fit on, a text that does not fit the plate changes in this order,
// and the first step that fits wins:
// 1. All the text shrinks together, down to value rows of MIN_STAT_MM, which still print well.
// 2. The plate gets a flatter slope, so it is longer. This helps when the Base is thin or the model is small.
// 3. The text shrinks further, down to value rows of SMALLEST_STAT_MM, with the flattest slope that lets it fit. This gets a warning.
// With auto-fit off, the text keeps the text size and any overflow stays a warning.
export function layoutPlate(tf: TextFont, content: PlateContent, g: PlateGeometry, s: Settings['nameplate']): PlateLayout {
  const largest = s.textSizeMm
  const first = layoutAtSize(tf, content, g, largest)
  if (!s.autoFit || first.warnings.length === 0) return first

  const readable = Math.min(largest, MIN_STAT_MM / STAT_TEXT_SHARE)
  const smallest = Math.min(largest, SMALLEST_STAT_MM / STAT_TEXT_SHARE)
  const flatter = flatterPlates(g)
  const attempt = (size: number, plate: PlateGeometry) => {
    const layout = layoutAtSize(tf, content, plate, size)
    return layout.warnings.length === 0 ? { layout, size } : null
  }

  let found: { layout: PlateLayout; size: number } | null = null
  for (const size of sizesDown(largest, readable)) {
    found = attempt(size, g)
    if (found) break
  }
  for (const plate of flatter) {
    if (found) break
    found = attempt(readable, plate)
  }
  for (const size of sizesDown(readable, smallest).slice(1)) {
    if (found) break
    for (const plate of [g, ...flatter]) {
      found = attempt(size, plate)
      if (found) break
    }
  }

  // Nothing fits, so show the closest try: the smallest text on the flattest plate, with its warnings.
  const { layout, size } = found ?? { layout: layoutAtSize(tf, content, flatter.at(-1) ?? g, smallest), size: smallest }
  if (layout.geometry.slope < g.slope - 1e-9) {
    const from = Math.round(g.slope / DEG)
    const to = Math.round(layout.geometry.slope / DEG)
    layout.warnings.push(
      `The text did not fit the plate, so the plate slope is ${to}° instead of ${from}°. The plate is longer now. A thicker Base or a larger Size across also gives the text more room.`,
    )
  }
  if (size < largest - 1e-9 && size * STAT_TEXT_SHARE < MIN_STAT_MM - 1e-9) {
    const rows = (size * STAT_TEXT_SHARE).toFixed(1)
    layout.warnings.push(`The text had to shrink a lot, so the value rows are only ${rows} mm tall and may not print well. Use a larger Size across, fewer values, or a shorter title.`)
  }
  return layout
}

export interface PlateLetterLine {
  // The flat outlines of the letters of one line, as the font draws them. They sit on the baseline and read along x.
  polygons: PolygonWithHoles[]
  // Distance down the slope from the wall to the baseline.
  baselineV: number
}

// The letter outlines of every line, before they are laid on the plate.
export function plateLetters(tf: TextFont, layout: PlateLayout): PlateLetterLine[] {
  return layout.lines.flatMap((line) => {
    const polygons = textPolygons(tf, line.text, line.capMm, -line.widthMm / 2, 0)
    return polygons.length === 0 ? [] : [{ polygons, baselineV: line.baselineV }]
  })
}

// Raised letters for every placed line, as one closed body.
export function buildPlateText(tf: TextFont, layout: PlateLayout, g: PlateGeometry, s: Settings['nameplate']): TriMesh {
  const positions: number[] = []
  const indices: number[] = []
  for (const line of plateLetters(tf, layout)) {
    const mesh = extrudePolygons(line.polygons, plateSurface(g, line.baselineV), -s.embedMm, s.textHeightMm)
    const offset = positions.length / 3
    for (const p of mesh.positions) positions.push(p)
    for (const i of mesh.indices) indices.push(i + offset)
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) }
}
