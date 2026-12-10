import earcut from 'earcut'
import { orientOutward } from './markers'
import type { Point2, TriMesh } from './types'

export interface PolygonWithHoles {
  outer: Point2[]
  holes: Point2[][]
}

const POINT_EPSILON = 1e-7
const COLLINEAR_EPSILON = 1e-12

export function signedArea(ring: Point2[]): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    sum += a.x * b.y - b.x * a.y
  }
  return sum / 2
}

// Drops repeated points and points on a straight run. earcut drops such points on its own, which would leave gaps in the walls.
export function cleanRing(ring: Point2[]): Point2[] {
  let points = ring.filter((p, i) => {
    const q = ring[(i + 1) % ring.length]!
    return Math.hypot(p.x - q.x, p.y - q.y) > POINT_EPSILON
  })
  let changed = true
  while (changed && points.length >= 3) {
    changed = false
    const next: Point2[] = []
    for (let i = 0; i < points.length; i++) {
      const a = points[(i + points.length - 1) % points.length]!
      const b = points[i]!
      const c = points[(i + 1) % points.length]!
      const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
      if (Math.abs(cross) <= COLLINEAR_EPSILON) changed = true
      else next.push(b)
    }
    points = next
  }
  return points
}

function contains(ring: Point2[], p: Point2): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!
    const b = ring[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

// Sorts the contours of one glyph into outer shapes and holes. The biggest contour sets the outer direction,
// so the grouping works for TrueType and CFF fonts alike. A hole belongs to the smallest outer shape around it.
export function groupContours(contours: Point2[][]): PolygonWithHoles[] {
  const rings = contours.map(cleanRing).filter((r) => r.length >= 3)
  if (rings.length === 0) return []
  const areas = rings.map(signedArea)
  let biggest = 0
  areas.forEach((a, i) => {
    if (Math.abs(a) > Math.abs(areas[biggest]!)) biggest = i
  })
  const outerSign = Math.sign(areas[biggest]!)

  const polygons: PolygonWithHoles[] = []
  const outerIndexes: number[] = []
  rings.forEach((ring, i) => {
    if (Math.sign(areas[i]!) === outerSign) {
      outerIndexes.push(i)
      polygons.push({ outer: areas[i]! > 0 ? ring : ring.slice().reverse(), holes: [] })
    }
  })
  rings.forEach((ring, i) => {
    if (Math.sign(areas[i]!) === outerSign) return
    let best = -1
    outerIndexes.forEach((o, k) => {
      if (!contains(rings[o]!, ring[0]!)) return
      if (best < 0 || Math.abs(areas[o]!) < Math.abs(areas[outerIndexes[best]!]!)) best = k
    })
    if (best >= 0) polygons[best]!.holes.push(areas[i]! < 0 ? ring : ring.slice().reverse())
  })
  return polygons
}

export type Placer = (x: number, y: number, height: number) => [number, number, number]

// Extrudes flat shapes into closed solids. `place` maps a flat point and a height to 3D, which lets the same letters
// lie on a slope or bend around a circle. The solid runs from `bottom` to `top` along the surface normal.
export function extrudePolygons(polygons: PolygonWithHoles[], place: Placer, bottom: number, top: number): TriMesh {
  const positions: number[] = []
  const indices: number[] = []

  for (const polygon of polygons) {
    const rings = [polygon.outer, ...polygon.holes]
    const flat: number[] = []
    const holeStarts: number[] = []
    const ringStarts: number[] = []
    let count = 0
    rings.forEach((ring, k) => {
      if (k > 0) holeStarts.push(count)
      ringStarts.push(count)
      for (const p of ring) flat.push(p.x, p.y)
      count += ring.length
    })

    const base = positions.length / 3
    for (let i = 0; i < count; i++) {
      positions.push(...place(flat[i * 2]!, flat[i * 2 + 1]!, top))
    }
    for (let i = 0; i < count; i++) {
      positions.push(...place(flat[i * 2]!, flat[i * 2 + 1]!, bottom))
    }

    const triangles = earcut(flat, holeStarts, 2)
    for (let t = 0; t < triangles.length; t += 3) {
      const a0 = triangles[t]!
      const b = triangles[t + 1]!
      const c0 = triangles[t + 2]!
      const cross =
        (flat[b * 2]! - flat[a0 * 2]!) * (flat[c0 * 2 + 1]! - flat[a0 * 2 + 1]!) -
        (flat[b * 2 + 1]! - flat[a0 * 2 + 1]!) * (flat[c0 * 2]! - flat[a0 * 2]!)
      const a = cross < 0 ? c0 : a0
      const c = cross < 0 ? a0 : c0
      indices.push(base + a, base + b, base + c)
      indices.push(base + count + a, base + count + c, base + count + b)
    }

    rings.forEach((ring, k) => {
      const start = ringStarts[k]!
      for (let i = 0; i < ring.length; i++) {
        const a = start + i
        const b = start + ((i + 1) % ring.length)
        indices.push(base + count + a, base + count + b, base + b)
        indices.push(base + count + a, base + b, base + a)
      }
    })
  }
  return orientOutward({ positions: Float32Array.from(positions), indices: Uint32Array.from(indices) })
}
