import type { Settings } from '../config/defaults'
import { analyzeMesh } from './validate'
import type { Point2, TriMesh } from './types'

const AXIS_EPSILON = 1e-9
const SEGMENTS = 28
const DOME_STEPS = 8

// Flips every triangle, which turns a mesh inside out.
export function flipMesh(mesh: TriMesh): TriMesh {
  const indices = mesh.indices.slice()
  for (let t = 0; t < indices.length; t += 3) {
    const swap = indices[t + 1]!
    indices[t + 1] = indices[t + 2]!
    indices[t + 2] = swap
  }
  return { positions: mesh.positions, indices }
}

// Turns a mesh with negative volume the right way round.
export function orientOutward(mesh: TriMesh): TriMesh {
  return analyzeMesh(mesh).volume < 0 ? flipMesh(mesh) : mesh
}

// Spins a (radius, height) profile around the vertical axis at (cx, cy).
// A profile point on the axis becomes one shared vertex, so a profile from axis to axis gives a closed solid.
// A closed profile that stays off the axis gives a ring.
export function revolve(profile: [number, number][], cx: number, cy: number, closed: boolean): TriMesh {
  const first = new Int32Array(profile.length)
  const onAxis = profile.map(([r]) => Math.abs(r) < AXIS_EPSILON)
  const positions: number[] = []
  let count = 0
  profile.forEach(([r, z], i) => {
    first[i] = count
    if (onAxis[i]) {
      positions.push(cx, cy, z)
      count += 1
    } else {
      for (let j = 0; j < SEGMENTS; j++) {
        const a = (2 * Math.PI * j) / SEGMENTS
        positions.push(cx + r * Math.cos(a), cy + r * Math.sin(a), z)
      }
      count += SEGMENTS
    }
  })

  const indices: number[] = []
  const link = (i: number, k: number) => {
    for (let j = 0; j < SEGMENTS; j++) {
      const j1 = (j + 1) % SEGMENTS
      const a = first[i]! + (onAxis[i] ? 0 : j)
      const b = first[i]! + (onAxis[i] ? 0 : j1)
      const d = first[k]! + (onAxis[k] ? 0 : j)
      const c = first[k]! + (onAxis[k] ? 0 : j1)
      if (!onAxis[i]) indices.push(a, b, c)
      if (!onAxis[k]) indices.push(a, c, d)
    }
  }
  for (let i = 0; i < profile.length - 1; i++) link(i, i + 1)
  if (closed) link(profile.length - 1, 0)
  return orientOutward({ positions: Float32Array.from(positions), indices: Uint32Array.from(indices) })
}

export interface MarkerSurface {
  surfaceZ: (x: number, y: number) => number
}

// Lowest and highest Terrain height under a round footprint.
function footprintRange(surface: MarkerSurface, x: number, y: number, radius: number): { low: number; high: number } {
  let low = surface.surfaceZ(x, y)
  let high = low
  for (const scale of [0.5, 1]) {
    for (let k = 0; k < 12; k++) {
      const a = (2 * Math.PI * k) / 12
      const z = surface.surfaceZ(x + radius * scale * Math.cos(a), y + radius * scale * Math.sin(a))
      low = Math.min(low, z)
      high = Math.max(high, z)
    }
  }
  return { low, high }
}

export function domeMesh(surface: MarkerSurface, at: Point2, size: number, embed: number): TriMesh {
  const radius = size / 2
  const { low, high } = footprintRange(surface, at.x, at.y, radius)
  const profile: [number, number][] = [
    [0, low - embed],
    [radius, low - embed],
    [radius, high],
  ]
  for (let k = 1; k <= DOME_STEPS; k++) {
    const a = (Math.PI / 2) * (k / DOME_STEPS)
    profile.push([radius * Math.cos(a), high + radius * Math.sin(a)])
  }
  profile[profile.length - 1] = [0, high + radius]
  return revolve(profile, at.x, at.y, false)
}

export function pillarMesh(surface: MarkerSurface, at: Point2, size: number, embed: number): TriMesh {
  const radius = size / 2
  const { low, high } = footprintRange(surface, at.x, at.y, radius)
  return revolve(
    [
      [0, low - embed],
      [radius, low - embed],
      [radius, high + size],
      [0, high + size],
    ],
    at.x,
    at.y,
    false,
  )
}

const RING_GAP = 0.5
const RING_WIDTH = 0.9
const RING_HEIGHT = 0.8

// A flat ring around a pillar. It stays 0.5 mm clear of the pillar so the two print as separate shapes.
export function ringMesh(surface: MarkerSurface, at: Point2, size: number, embed: number): TriMesh {
  const inner = size / 2 + RING_GAP
  const outer = inner + RING_WIDTH
  const { low, high } = footprintRange(surface, at.x, at.y, outer)
  return revolve(
    [
      [inner, low - embed],
      [outer, low - embed],
      [outer, high + RING_HEIGHT],
      [inner, high + RING_HEIGHT],
    ],
    at.x,
    at.y,
    true,
  )
}

export interface MarkerBodies {
  start: TriMesh
  finish: TriMesh
  merged: boolean
}

// A dome marks the start and a pillar the finish. Ends closer than the merge distance share one pillar with a ring around it.
export function buildMarkers(
  surface: MarkerSurface,
  path: Point2[],
  options: Settings['markers'],
  embedMm: number,
): MarkerBodies | null {
  if (path.length < 2) return null
  const a = path[0]!
  const b = path[path.length - 1]!
  const merged = Math.hypot(a.x - b.x, a.y - b.y) < options.mergeDistanceMm
  if (merged) {
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    return {
      start: ringMesh(surface, middle, options.sizeMm, embedMm),
      finish: pillarMesh(surface, middle, options.sizeMm, embedMm),
      merged,
    }
  }
  return {
    start: domeMesh(surface, a, options.sizeMm, embedMm),
    finish: pillarMesh(surface, b, options.sizeMm, embedMm),
    merged,
  }
}
