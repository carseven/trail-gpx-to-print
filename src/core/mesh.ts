import type { ShapeKind } from '../config/defaults'
import { shapePerimeter, shapeRadiusAt } from './shape'
import type { Point2, TriMesh } from './types'

// The base of every Model is a polar grid: a centre vertex, `rings` rings of `sectors` vertices each.
// Shared indices make the mesh closed by construction.
export interface TerrainLayout {
  kind: ShapeKind
  circumRadiusMm: number
  sectors: number
  rings: number
  // x, y of every top vertex. Vertex 0 is the centre. Ring i, sector j is 1 + (i - 1) * sectors + j.
  xy: Float32Array
}

export function terrainLayout(kind: ShapeKind, circumRadiusMm: number, resolutionMm: number): TerrainLayout {
  // A multiple of 6 puts a vertex on every hexagon corner.
  const sectors = Math.max(24, Math.ceil(shapePerimeter(kind, circumRadiusMm) / resolutionMm / 6) * 6)
  const rings = Math.max(2, Math.ceil(circumRadiusMm / resolutionMm))
  const xy = new Float32Array((1 + rings * sectors) * 2)
  for (let i = 1; i <= rings; i++) {
    for (let j = 0; j < sectors; j++) {
      const theta = (2 * Math.PI * j) / sectors
      const r = (i / rings) * shapeRadiusAt(kind, circumRadiusMm, theta)
      const v = 1 + (i - 1) * sectors + j
      xy[v * 2] = r * Math.cos(theta)
      xy[v * 2 + 1] = r * Math.sin(theta)
    }
  }
  return { kind, circumRadiusMm, sectors, rings, xy }
}

export function topVertexCount(layout: TerrainLayout): number {
  return 1 + layout.rings * layout.sectors
}

// A solid with a flat bottom at z = 0, vertical walls, and a top surface given by `topZ` per top vertex.
export function buildTerrainMesh(layout: TerrainLayout, topZ: Float32Array): TriMesh {
  const { sectors: n, rings: m } = layout
  const top = topVertexCount(layout)
  const vertexCount = top + n + 1
  const positions = new Float32Array(vertexCount * 3)
  for (let v = 0; v < top; v++) {
    positions[v * 3] = layout.xy[v * 2]!
    positions[v * 3 + 1] = layout.xy[v * 2 + 1]!
    positions[v * 3 + 2] = topZ[v]!
  }
  // Bottom ring B_j (z = 0) sits below the outer ring, followed by the bottom centre.
  const bottomRing = top
  const bottomCentre = top + n
  for (let j = 0; j < n; j++) {
    const outer = 1 + (m - 1) * n + j
    positions[(bottomRing + j) * 3] = layout.xy[outer * 2]!
    positions[(bottomRing + j) * 3 + 1] = layout.xy[outer * 2 + 1]!
  }

  const triangleCount = n + (m - 1) * n * 2 + n * 2 + n
  const indices = new Uint32Array(triangleCount * 3)
  let t = 0
  const push = (a: number, b: number, c: number) => {
    indices[t++] = a
    indices[t++] = b
    indices[t++] = c
  }
  const ring = (i: number, j: number) => 1 + (i - 1) * n + (j % n)

  for (let j = 0; j < n; j++) push(0, ring(1, j), ring(1, j + 1))
  for (let i = 1; i < m; i++) {
    for (let j = 0; j < n; j++) {
      push(ring(i, j), ring(i + 1, j), ring(i + 1, j + 1))
      push(ring(i, j), ring(i + 1, j + 1), ring(i, j + 1))
    }
  }
  for (let j = 0; j < n; j++) {
    const next = (j + 1) % n
    push(ring(m, j), bottomRing + j, bottomRing + next)
    push(ring(m, j), bottomRing + next, ring(m, next))
    push(bottomCentre, bottomRing + next, bottomRing + j)
  }
  return { positions, indices }
}

// Height of the triangulated top surface at any point, so the Trail rides exactly on the printed Terrain.
export function createSurfaceSampler(layout: TerrainLayout, topZ: Float32Array): (x: number, y: number) => number {
  const { sectors: n, rings: m, kind, circumRadiusMm } = layout
  const ring = (i: number, j: number) => 1 + (i - 1) * n + (j % n)
  return (x, y) => {
    let theta = Math.atan2(y, x)
    if (theta < 0) theta += 2 * Math.PI
    const rho = Math.min(1, Math.hypot(x, y) / shapeRadiusAt(kind, circumRadiusMm, theta))
    const u = (theta / (2 * Math.PI)) * n
    const j = Math.min(n - 1, Math.floor(u))
    const tt = u - j
    const v = rho * m
    const i = Math.min(m - 1, Math.floor(v))
    const s = v - i
    if (i === 0) {
      const centre = topZ[0]!
      return centre + s * (topZ[ring(1, j)]! * (1 - tt) + topZ[ring(1, j + 1)]! * tt - centre)
    }
    const a = topZ[ring(i, j)]!
    const b = topZ[ring(i + 1, j)]!
    const c = topZ[ring(i + 1, j + 1)]!
    const d = topZ[ring(i, j + 1)]!
    return s >= tt ? a + s * (b - a) + tt * (c - b) : a + s * (c - d) + tt * (d - a)
  }
}

export function simplifyPath(path: Point2[], tolerance: number): Point2[] {
  const deduped = path.filter((p, i) => i === 0 || Math.hypot(p.x - path[i - 1]!.x, p.y - path[i - 1]!.y) > 1e-6)
  if (deduped.length < 3 || tolerance <= 0) return deduped
  const keep = new Uint8Array(deduped.length)
  keep[0] = 1
  keep[deduped.length - 1] = 1
  const stack: [number, number][] = [[0, deduped.length - 1]]
  while (stack.length > 0) {
    const [from, to] = stack.pop()!
    const a = deduped[from]!
    const b = deduped[to]!
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    let worst = -1
    let worstDist = tolerance
    for (let k = from + 1; k < to; k++) {
      const p = deduped[k]!
      const dist =
        len < 1e-9
          ? Math.hypot(p.x - a.x, p.y - a.y)
          : Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / len
      if (dist > worstDist) {
        worstDist = dist
        worst = k
      }
    }
    if (worst >= 0) {
      keep[worst] = 1
      stack.push([from, worst], [worst, to])
    }
  }
  return deduped.filter((_, i) => keep[i] === 1)
}

export function densifyPath(path: Point2[], maxSegment: number): Point2[] {
  const out: Point2[] = []
  for (let i = 0; i < path.length; i++) {
    const a = path[i]!
    out.push(a)
    const b = path[i + 1]
    if (!b) break
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / maxSegment)
    for (let s = 1; s < steps; s++) {
      out.push({ x: a.x + ((b.x - a.x) * s) / steps, y: a.y + ((b.y - a.y) * s) / steps })
    }
  }
  return out
}

export interface TrailOptions {
  path: Point2[]
  widthMm: number
  heightMm: number
  embedMm: number
  surfaceZ: (x: number, y: number) => number
}

const MITER_LIMIT = 2

// A ridge with a rectangular cross-section along the path. Its sides follow the Terrain surface.
export function buildTrailMesh(opts: TrailOptions): TriMesh {
  const { path, widthMm, heightMm, embedMm, surfaceZ } = opts
  const n = path.length
  if (n < 2) return { positions: new Float32Array(0), indices: new Uint32Array(0) }
  const half = widthMm / 2

  const dirs: Point2[] = []
  for (let i = 0; i < n - 1; i++) {
    const a = path[i]!
    const b = path[i + 1]!
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
    dirs.push({ x: (b.x - a.x) / len, y: (b.y - a.y) / len })
  }

  // Section i holds four vertices: left-bottom, right-bottom, left-top, right-top. Left is counter-clockwise of travel.
  const positions = new Float32Array(n * 4 * 3)
  for (let i = 0; i < n; i++) {
    const prev = dirs[Math.max(0, i - 1)]!
    const next = dirs[Math.min(n - 2, i)]!
    let nx = -(prev.y + next.y)
    let ny = prev.x + next.x
    const nLen = Math.hypot(nx, ny)
    if (nLen < 1e-6) {
      nx = -next.y
      ny = next.x
    } else {
      nx /= nLen
      ny /= nLen
    }
    const cosHalf = Math.max(1 / MITER_LIMIT, nx * -next.y + ny * next.x)
    const offset = half / cosHalf
    const p = path[i]!
    const lx = p.x + nx * offset
    const ly = p.y + ny * offset
    const rx = p.x - nx * offset
    const ry = p.y - ny * offset
    const zl = surfaceZ(lx, ly)
    const zr = surfaceZ(rx, ry)
    const base = i * 12
    positions.set([lx, ly, zl - embedMm, rx, ry, zr - embedMm, lx, ly, zl + heightMm, rx, ry, zr + heightMm], base)
  }

  const indices = new Uint32Array(((n - 1) * 8 + 4) * 3)
  let t = 0
  const push = (a: number, b: number, c: number) => {
    indices[t++] = a
    indices[t++] = b
    indices[t++] = c
  }
  const lb = (i: number) => i * 4
  const rb = (i: number) => i * 4 + 1
  const lt = (i: number) => i * 4 + 2
  const rt = (i: number) => i * 4 + 3
  for (let i = 0; i < n - 1; i++) {
    const k = i + 1
    push(lt(i), rt(i), rt(k))
    push(lt(i), rt(k), lt(k))
    push(lb(i), lb(k), rb(k))
    push(lb(i), rb(k), rb(i))
    push(lb(i), lt(i), lt(k))
    push(lb(i), lt(k), lb(k))
    push(rb(i), rb(k), rt(k))
    push(rb(i), rt(k), rt(i))
  }
  push(lb(0), rt(0), lt(0))
  push(lb(0), rb(0), rt(0))
  const e = n - 1
  push(lb(e), lt(e), rt(e))
  push(lb(e), rt(e), rb(e))
  return { positions, indices }
}
