import type { Settings } from '../config/defaults'
import type { MapFrame } from './frame'
import type { MapFeature } from './vector'

type Elements = Settings['elements']

// Classes in drawing order. A class with a larger id covers the ones below it, so roads end up on top.
export const CLASS = { plain: 0, forest: 1, town: 2, water: 3, path: 4, road: 5 } as const
export const CLASS_COUNT = 6

// Height change of each class against the plain Terrain, in millimetres.
export function elementOffsets(elements: Elements): number[] {
  return [0, elements.forest.heightMm, elements.towns.heightMm, -elements.water.depthMm, elements.paths.heightMm, elements.roads.heightMm]
}

export function elementColors(elements: Elements, plainColor: string): string[] {
  return [
    plainColor,
    elements.forest.color,
    elements.towns.color,
    elements.water.color,
    elements.paths.color,
    elements.roads.color,
  ]
}

export function anyElementEnabled(elements: Elements): boolean {
  return (
    elements.forest.enabled ||
    elements.towns.enabled ||
    elements.water.enabled ||
    elements.roads.enabled ||
    elements.paths.enabled
  )
}

const TOWN_LANDUSE = new Set(['residential', 'suburb', 'commercial', 'retail', 'industrial'])
// Wider roads for the bigger classes, so the road network keeps its hierarchy at print size.
const ROAD_WIDTH_FACTOR: Record<string, number> = {
  motorway: 4 / 3,
  trunk: 4 / 3,
  primary: 4 / 3,
  secondary: 1,
  tertiary: 1,
  minor: 2 / 3,
  service: 2 / 3,
}
const MAIN_ROADS = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary'])
const MIN_WIDTH_MM = 0.5

export interface Classified {
  cls: number
  // Zero fills the polygon. A positive width strokes the line.
  widthMm: number
}

export function classifyFeature(feature: MapFeature, elements: Elements): Classified | null {
  const kind = String(feature.props.class ?? '')
  const polygon = feature.geometry === 'polygon'
  switch (feature.layer) {
    case 'landcover':
      return elements.forest.enabled && polygon && kind === 'wood' ? { cls: CLASS.forest, widthMm: 0 } : null
    case 'landuse':
      return elements.towns.enabled && polygon && TOWN_LANDUSE.has(kind) ? { cls: CLASS.town, widthMm: 0 } : null
    case 'building':
      return elements.towns.enabled && polygon ? { cls: CLASS.town, widthMm: 0 } : null
    case 'water':
      return elements.water.enabled && polygon && kind !== 'swimming_pool' ? { cls: CLASS.water, widthMm: 0 } : null
    case 'waterway':
      return elements.water.enabled && !polygon && (kind === 'river' || kind === 'canal')
        ? { cls: CLASS.water, widthMm: Math.max(MIN_WIDTH_MM, elements.water.riverWidthMm) }
        : null
    case 'transportation': {
      // Tunnels run under the ground, so they have no place on the surface.
      if (polygon || feature.props.brunnel === 'tunnel') return null
      if (kind === 'track' || kind === 'path') {
        return elements.paths.enabled ? { cls: CLASS.path, widthMm: Math.max(MIN_WIDTH_MM, elements.paths.widthMm) } : null
      }
      const factor = ROAD_WIDTH_FACTOR[kind]
      if (factor === undefined || !elements.roads.enabled) return null
      if (!MAIN_ROADS.has(kind) && elements.roads.detail !== 'all') return null
      return { cls: CLASS.road, widthMm: Math.max(MIN_WIDTH_MM, elements.roads.widthMm * factor) }
    }
    default:
      return null
  }
}

// A square grid of class ids over the Shape. Cell (i, j) covers [i, i + 1) × [j, j + 1) cells from the lower left corner.
export class ClassGrid {
  readonly cellMm: number
  readonly size: number
  readonly halfMm: number
  readonly data: Uint8Array

  constructor(halfMm: number, cellMm: number) {
    this.halfMm = halfMm
    this.cellMm = cellMm
    this.size = Math.max(1, Math.ceil((2 * halfMm) / cellMm))
    this.data = new Uint8Array(this.size * this.size)
  }

  classAt(x: number, y: number): number {
    const i = Math.floor((x + this.halfMm) / this.cellMm)
    const j = Math.floor((y + this.halfMm) / this.cellMm)
    return i < 0 || j < 0 || i >= this.size || j >= this.size ? 0 : this.data[j * this.size + i]!
  }

  // Fills the area inside the rings by the even-odd rule. Each ring is a flat array of x, y pairs in millimetres.
  fillPolygon(rings: ArrayLike<number>[], cls: number): void {
    const { size, cellMm, halfMm, data } = this
    interface Edge {
      u: number
      slope: number
      v0: number
      first: number
      last: number
    }
    const edges: Edge[] = []
    for (const ring of rings) {
      const count = ring.length / 2
      for (let k = 0; k < count; k++) {
        const next = (k + 1) % count
        let u0 = (ring[k * 2]! + halfMm) / cellMm
        let v0 = (ring[k * 2 + 1]! + halfMm) / cellMm
        let u1 = (ring[next * 2]! + halfMm) / cellMm
        let v1 = (ring[next * 2 + 1]! + halfMm) / cellMm
        if (v0 === v1) continue
        if (v0 > v1) {
          ;[u0, v0, u1, v1] = [u1, v1, u0, v0]
        }
        // Rows whose centre lies in [v0, v1).
        const first = Math.max(0, Math.ceil(v0 - 0.5))
        const last = Math.min(size - 1, Math.ceil(v1 - 0.5) - 1)
        if (first > last) continue
        edges.push({ u: u0, slope: (u1 - u0) / (v1 - v0), v0, first, last })
      }
    }
    if (edges.length === 0) return
    edges.sort((a, b) => a.first - b.first)
    let active: Edge[] = []
    let nextEdge = 0
    const crossings: number[] = []
    const firstRow = edges[0]!.first
    for (let j = firstRow; j < size; j++) {
      while (nextEdge < edges.length && edges[nextEdge]!.first <= j) active.push(edges[nextEdge++]!)
      active = active.filter((edge) => edge.last >= j)
      if (active.length === 0 && nextEdge >= edges.length) break
      crossings.length = 0
      const v = j + 0.5
      for (const edge of active) crossings.push(edge.u + (v - edge.v0) * edge.slope)
      crossings.sort((a, b) => a - b)
      for (let c = 0; c + 1 < crossings.length; c += 2) {
        const from = Math.max(0, Math.ceil(crossings[c]! - 0.5))
        const to = Math.min(size, Math.ceil(crossings[c + 1]! - 0.5))
        if (to > from) data.fill(cls, j * size + from, j * size + to)
      }
    }
  }

  // Paints a line of the given width with round ends. The line is a flat array of x, y pairs in millimetres.
  strokeLine(line: ArrayLike<number>, widthMm: number, cls: number): void {
    const { size, cellMm, halfMm, data } = this
    const half = widthMm / 2
    const reach = half / cellMm
    const maxPiece = Math.max(cellMm, 3 * half)
    const paint = (ax: number, ay: number, bx: number, by: number) => {
      const ua = (ax + halfMm) / cellMm
      const va = (ay + halfMm) / cellMm
      const ub = (bx + halfMm) / cellMm
      const vb = (by + halfMm) / cellMm
      const i0 = Math.max(0, Math.floor(Math.min(ua, ub) - reach))
      const i1 = Math.min(size - 1, Math.ceil(Math.max(ua, ub) + reach))
      const j0 = Math.max(0, Math.floor(Math.min(va, vb) - reach))
      const j1 = Math.min(size - 1, Math.ceil(Math.max(va, vb) + reach))
      const du = ub - ua
      const dv = vb - va
      const lengthSq = du * du + dv * dv
      const reachSq = reach * reach
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const pu = i + 0.5 - ua
          const pv = j + 0.5 - va
          const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, (pu * du + pv * dv) / lengthSq))
          const du2 = pu - t * du
          const dv2 = pv - t * dv
          if (du2 * du2 + dv2 * dv2 <= reachSq) data[j * size + i] = cls
        }
      }
    }
    const count = line.length / 2
    if (count === 1) paint(line[0]!, line[1]!, line[0]!, line[1]!)
    for (let k = 0; k + 1 < count; k++) {
      const ax = line[k * 2]!
      const ay = line[k * 2 + 1]!
      const bx = line[k * 2 + 2]!
      const by = line[k * 2 + 3]!
      const pieces = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / maxPiece))
      for (let p = 0; p < pieces; p++) {
        paint(ax + ((bx - ax) * p) / pieces, ay + ((by - ay) * p) / pieces, ax + ((bx - ax) * (p + 1)) / pieces, ay + ((by - ay) * (p + 1)) / pieces)
      }
    }
  }
}

export interface ElementField {
  classAt(x: number, y: number): number
}

export interface ElementReport {
  // Paths in the map data, and how many of them the cap kept.
  pathsTotal: number
  pathsShown: number
}

interface Drawing extends Classified {
  // Parts in print millimetres, as flat x, y arrays.
  parts: Float64Array[]
  lengthMm: number
}

function lengthOf(part: Float64Array): number {
  let sum = 0
  for (let k = 2; k < part.length; k += 2) sum += Math.hypot(part[k]! - part[k - 2]!, part[k + 1]! - part[k - 1]!)
  return sum
}

// Draws every feature that the settings allow onto a grid, with roads on top of water, towns and forest.
// An area narrower than minFeatureMm in either direction is too small to print, so it is left out.
export function buildElementField(
  features: MapFeature[],
  frame: MapFrame,
  elements: Elements,
  cellMm: number,
  minFeatureMm = 0,
): { field: ClassGrid; report: ElementReport } {
  const half = frame.circumRadiusMm
  const drawings: Drawing[] = []
  for (const feature of features) {
    const kind = classifyFeature(feature, elements)
    if (!kind) continue
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    const parts = feature.parts.map((part) => {
      const out = new Float64Array(part.length)
      for (let k = 0; k < part.length; k += 2) {
        const p = frame.mmAt(part[k]!, part[k + 1]!)
        out[k] = p.x
        out[k + 1] = p.y
        if (p.x < minX) minX = p.x
        if (p.x > maxX) maxX = p.x
        if (p.y < minY) minY = p.y
        if (p.y > maxY) maxY = p.y
      }
      return out
    })
    const reach = kind.widthMm / 2
    if (maxX + reach < -half || minX - reach > half || maxY + reach < -half || minY - reach > half) continue
    if (kind.widthMm === 0 && Math.min(maxX - minX, maxY - minY) < minFeatureMm) continue
    const lengthMm = kind.cls === CLASS.path ? parts.reduce((sum, part) => sum + lengthOf(part), 0) : 0
    drawings.push({ ...kind, parts, lengthMm })
  }

  const paths = drawings.filter((d) => d.cls === CLASS.path).sort((a, b) => b.lengthMm - a.lengthMm)
  const kept = new Set(paths.slice(0, Math.max(0, Math.round(elements.paths.maxCount))))
  const ordered = drawings.filter((d) => d.cls !== CLASS.path || kept.has(d)).sort((a, b) => a.cls - b.cls)

  const grid = new ClassGrid(half, cellMm)
  for (const drawing of ordered) {
    if (drawing.widthMm === 0) grid.fillPolygon(drawing.parts, drawing.cls)
    else for (const part of drawing.parts) grid.strokeLine(part, drawing.widthMm, drawing.cls)
  }
  return { field: grid, report: { pathsTotal: paths.length, pathsShown: Math.min(paths.length, kept.size) } }
}
