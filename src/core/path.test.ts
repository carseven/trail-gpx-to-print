import { describe, expect, it } from 'vitest'
import { buildTrailMesh } from './mesh'
import {
  limitCurvature,
  maxCurvature,
  prepareTrailPath,
  resamplePath,
  simplifyPath,
  smoothPath,
  smoothSeries,
  trailStepMm,
} from './path'
import type { Point2 } from './types'

// Straight legs joined by semicircular turns, like switchbacks seen from above.
// Legs sit `2 * radius` apart, so a ridge wider than that cannot follow the turns.
function hairpins(legs: number, length: number, radius: number): Point2[] {
  const out: Point2[] = []
  for (let leg = 0; leg < legs; leg++) {
    const dir = leg % 2 === 0 ? 1 : -1
    const y = leg * 2 * radius
    const start = dir === 1 ? 0 : length
    const end = dir === 1 ? length : 0
    for (let i = 0; i <= 20; i++) out.push({ x: start + ((end - start) * i) / 20, y })
    if (leg < legs - 1) {
      for (let a = -90; a <= 90; a += 10) {
        const t = (a * Math.PI) / 180
        out.push({ x: end + dir * radius * Math.cos(t), y: y + radius + radius * Math.sin(t) })
      }
    }
  }
  return out
}

// Number of ridge sections where a side edge runs backwards along the path, which is what spikes look like.
function foldedSections(path: Point2[], widthMm: number): number {
  const mesh = buildTrailMesh({ path, widthMm, heightMm: 0.8, embedMm: 0.3, heightSmoothing: 0, surfaceZ: () => 0 })
  const p = mesh.positions
  const top = (i: number, side: 0 | 1) => ({ x: p[(i * 4 + 2 + side) * 3]!, y: p[(i * 4 + 2 + side) * 3 + 1]! })
  let folded = 0
  for (let i = 0; i < path.length - 1; i++) {
    const tx = path[i + 1]!.x - path[i]!.x
    const ty = path[i + 1]!.y - path[i]!.y
    const backwards = ([0, 1] as const).some((side) => {
      const a = top(i, side)
      const b = top(i + 1, side)
      return (b.x - a.x) * tx + (b.y - a.y) * ty <= 0
    })
    if (backwards) folded++
  }
  return folded
}

describe('simplifyPath', () => {
  it('drops collinear points and keeps corners', () => {
    const path = [
      { x: 0, y: 0 },
      { x: 1, y: 0.01 },
      { x: 2, y: 0 },
      { x: 2, y: 5 },
    ]
    expect(simplifyPath(path, 0.1)).toEqual([path[0], path[2], path[3]])
  })
})

describe('resamplePath', () => {
  it('spaces points evenly and keeps both ends', () => {
    const out = resamplePath(
      [
        { x: 0, y: 0 },
        { x: 3, y: 0 },
        { x: 3, y: 4 },
      ],
      0.5,
    )
    expect(out[0]).toEqual({ x: 0, y: 0 })
    expect(out[out.length - 1]).toEqual({ x: 3, y: 4 })
    const gaps = out.slice(1).map((p, i) => Math.hypot(p.x - out[i]!.x, p.y - out[i]!.y))
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.15)
    expect(out).toHaveLength(15)
  })
})

describe('smoothPath', () => {
  const jagged = resamplePath(
    Array.from({ length: 41 }, (_, i) => ({ x: i * 0.5, y: i % 2 === 0 ? 0.3 : -0.3 })),
    0.25,
  )

  it('removes jitter and keeps the ends in place', () => {
    const smooth = smoothPath(jagged, 0.8, 0.25)
    const amplitude = Math.max(...smooth.slice(8, -8).map((p) => Math.abs(p.y)))
    expect(amplitude).toBeLessThan(0.05)
    expect(smooth[0]!.x).toBeCloseTo(jagged[0]!.x, 9)
    expect(smooth[0]!.y).toBeCloseTo(jagged[0]!.y, 9)
    expect(smooth[smooth.length - 1]!.x).toBeCloseTo(jagged[jagged.length - 1]!.x, 9)
    expect(smooth[smooth.length - 1]!.y).toBeCloseTo(jagged[jagged.length - 1]!.y, 9)
  })

  it('leaves the path alone when smoothing is zero', () => {
    expect(smoothPath(jagged, 0, 0.25)).toBe(jagged)
  })
})

describe('smoothSeries', () => {
  it('levels a staircase and keeps a constant series constant', () => {
    const steps = Array.from({ length: 40 }, (_, i) => (i < 20 ? 0 : 1))
    const smooth = smoothSeries(steps, 3)
    expect(smooth[10]).toBeCloseTo(0, 2)
    expect(smooth[19]).toBeGreaterThan(0.1)
    expect(smooth[19]).toBeLessThan(0.9)
    expect(Array.from(smoothSeries([5, 5, 5, 5, 5], 2)).every((v) => Math.abs(v - 5) < 1e-9)).toBe(true)
  })
})

describe('limitCurvature', () => {
  it('rounds a sharp corner to the minimum radius', () => {
    const corner = resamplePath(
      [
        { x: 0, y: 0 },
        { x: 6, y: 0 },
        { x: 6, y: 6 },
      ],
      0.15,
    )
    expect(maxCurvature(corner)).toBeGreaterThan(1 / 0.66)
    expect(maxCurvature(limitCurvature(corner, 0.66))).toBeLessThanOrEqual(1 / 0.66 + 1e-9)
  })

  it('leaves gentle paths unchanged', () => {
    const arc = Array.from({ length: 30 }, (_, i) => ({ x: 5 * Math.cos(i / 10), y: 5 * Math.sin(i / 10) }))
    expect(limitCurvature(arc, 0.66)).toEqual(arc)
  })
})

describe('prepareTrailPath', () => {
  const width = 1.2
  const options = { toleranceMm: 0.1, smoothingMm: 0.8, widthMm: width, stepMm: trailStepMm(width) }

  it('keeps the ends and the overall direction of the Track', () => {
    const noisy = Array.from({ length: 200 }, (_, i) => ({ x: i * 0.2, y: Math.sin(i / 20) * 3 + (i % 3) * 0.05 }))
    const path = prepareTrailPath(noisy, options)
    expect(path[0]!.x).toBeCloseTo(noisy[0]!.x, 6)
    expect(path[0]!.y).toBeCloseTo(noisy[0]!.y, 6)
    expect(path[path.length - 1]!.x).toBeCloseTo(noisy[noisy.length - 1]!.x, 6)
    expect(path[Math.floor(path.length / 2)]!.y).toBeCloseTo(Math.sin(100 / 20) * 3, 0)
  })

  it('stops a ridge from folding over itself on tight switchbacks', () => {
    const track = hairpins(6, 10, 0.2)
    expect(foldedSections(resamplePath(track, 0.05), width)).toBeGreaterThan(0)
    const path = prepareTrailPath(track, options)
    expect(maxCurvature(path)).toBeLessThanOrEqual(1 / (width * 0.55) + 1e-9)
    expect(foldedSections(path, width)).toBe(0)
  })

  it('still avoids folds when smoothing is off', () => {
    const path = prepareTrailPath(hairpins(6, 10, 0.2), { ...options, smoothingMm: 0 })
    expect(foldedSections(path, width)).toBe(0)
  })

  it('keeps a wide hairpin close to the Track', () => {
    const track = hairpins(3, 20, 4)
    const path = prepareTrailPath(track, options)
    const farthest = Math.max(
      ...track.map((p) => Math.min(...path.map((q) => Math.hypot(p.x - q.x, p.y - q.y)))),
    )
    expect(farthest).toBeLessThan(0.3)
  })
})
