import type { Point2 } from './types'

const EPSILON = 1e-9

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
        len < EPSILON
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

// Points spaced evenly along the path, ends included. The spacing is the closest value to `step` that fits the length.
export function resamplePath(path: Point2[], step: number): Point2[] {
  const count = path.length
  if (count < 2) return path.slice()
  const cumulative = new Float64Array(count)
  for (let i = 1; i < count; i++) {
    cumulative[i] = cumulative[i - 1]! + Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.y - path[i - 1]!.y)
  }
  const total = cumulative[count - 1]!
  if (total < EPSILON) return [path[0]!, path[count - 1]!]

  const samples = Math.max(2, Math.round(total / step) + 1)
  const out: Point2[] = []
  let segment = 0
  for (let k = 0; k < samples; k++) {
    const distance = (k * total) / (samples - 1)
    while (segment < count - 2 && cumulative[segment + 1]! < distance) segment++
    const length = cumulative[segment + 1]! - cumulative[segment]!
    const t = length > 0 ? (distance - cumulative[segment]!) / length : 0
    const a = path[segment]!
    const b = path[segment + 1]!
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  }
  return out
}

function gaussianKernel(sigmaSamples: number, maxRadius = Infinity): Float64Array {
  const radius = Math.max(1, Math.min(maxRadius, Math.ceil(sigmaSamples * 3)))
  const kernel = new Float64Array(radius * 2 + 1)
  let sum = 0
  for (let i = -radius; i <= radius; i++) {
    const w = Math.exp(-(i * i) / (2 * sigmaSamples * sigmaSamples))
    kernel[i + radius] = w
    sum += w
  }
  for (let i = 0; i < kernel.length; i++) kernel[i]! /= sum
  return kernel
}

// Point `i` of the path, extended past each end by mirroring the path through the end point. The ends stay fixed under symmetric smoothing.
function mirroredAt(path: Point2[], i: number): Point2 {
  const n = path.length
  if (i < 0) {
    const p = path[Math.min(-i, n - 1)]!
    return { x: 2 * path[0]!.x - p.x, y: 2 * path[0]!.y - p.y }
  }
  if (i >= n) {
    const p = path[Math.max(0, 2 * (n - 1) - i)]!
    return { x: 2 * path[n - 1]!.x - p.x, y: 2 * path[n - 1]!.y - p.y }
  }
  return path[i]!
}

function smoothedPoint(path: Point2[], i: number, kernel: Float64Array): Point2 {
  const radius = (kernel.length - 1) / 2
  let x = 0
  let y = 0
  for (let k = -radius; k <= radius; k++) {
    const p = mirroredAt(path, i + k)
    const w = kernel[k + radius]!
    x += p.x * w
    y += p.y * w
  }
  return { x, y }
}

// Gaussian smoothing of evenly spaced points. The ends stay fixed.
export function smoothPath(path: Point2[], sigmaMm: number, stepMm: number): Point2[] {
  const sigma = sigmaMm / stepMm
  const n = path.length
  if (sigma < 0.3 || n < 3) return path
  const kernel = gaussianKernel(sigma, n - 1)
  return path.map((_, i) => smoothedPoint(path, i, kernel))
}

// The same smoothing for one value per point, such as heights. The end values repeat past each end.
export function smoothSeries(values: ArrayLike<number>, sigmaSamples: number): Float64Array {
  const n = values.length
  const out = new Float64Array(n)
  if (sigmaSamples < 0.3 || n < 3) {
    for (let i = 0; i < n; i++) out[i] = values[i]!
    return out
  }
  const kernel = gaussianKernel(sigmaSamples)
  const radius = (kernel.length - 1) / 2
  for (let i = 0; i < n; i++) {
    let sum = 0
    for (let k = -radius; k <= radius; k++) {
      sum += values[Math.min(n - 1, Math.max(0, i + k))]! * kernel[k + radius]!
    }
    out[i] = sum
  }
  return out
}

// Curvature (1 / radius) of the circle through three points.
export function curvatureAt(a: Point2, b: Point2, c: Point2): number {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const bcx = c.x - b.x
  const bcy = c.y - b.y
  const cross = abx * bcy - aby * bcx
  const denominator = Math.hypot(abx, aby) * Math.hypot(bcx, bcy) * Math.hypot(c.x - a.x, c.y - a.y)
  return denominator < EPSILON ? 0 : (2 * Math.abs(cross)) / denominator
}

const MAX_CURVATURE_ROUNDS = 300
const CURVATURE_SMOOTHING_SAMPLES = 1
const CURVATURE_DILATION = 3

// Rounds off every bend tighter than `minRadius`, so a ridge of that half-width never folds over itself.
// Each round smooths only the points around a too-tight bend, then spaces the points evenly again,
// so the points do not bunch up and the bend opens out. Call `maxCurvature` afterwards: a very tight hairpin
// can need more rounds than allowed.
export function limitCurvature(path: Point2[], minRadius: number): Point2[] {
  if (path.length < 3) return path
  const limit = 1 / minRadius
  const kernel = gaussianKernel(CURVATURE_SMOOTHING_SAMPLES)
  let spacing = 0
  for (let i = 1; i < path.length; i++) spacing += Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.y - path[i - 1]!.y)
  spacing /= path.length - 1

  let current = path
  for (let round = 0; round < MAX_CURVATURE_ROUNDS; round++) {
    const n = current.length
    const near = new Uint8Array(n)
    let any = false
    for (let i = 1; i < n - 1; i++) {
      if (curvatureAt(current[i - 1]!, current[i]!, current[i + 1]!) > limit) {
        any = true
        for (let k = Math.max(1, i - CURVATURE_DILATION); k <= Math.min(n - 2, i + CURVATURE_DILATION); k++) near[k] = 1
      }
    }
    if (!any) break
    const relaxed = current.map((p, i) => (near[i] === 1 ? smoothedPoint(current, i, kernel) : p))
    current = resamplePath(relaxed, spacing)
    if (current.length < 3) break
  }
  return current
}

export function maxCurvature(path: Point2[]): number {
  let worst = 0
  for (let i = 1; i < path.length - 1; i++) worst = Math.max(worst, curvatureAt(path[i - 1]!, path[i]!, path[i + 1]!))
  return worst
}

export interface TrailPathOptions {
  toleranceMm: number
  smoothingMm: number
  widthMm: number
  stepMm: number
}

// Spacing of the points that carry the ridge. It stays fine enough to follow the tightest bend the width allows.
export function trailStepMm(widthMm: number): number {
  return Math.max(0.1, Math.min(0.4, widthMm * 0.25))
}

const MAX_SMOOTHING_ATTEMPTS = 8

// Turns a noisy Track into a path a ridge can follow: simplified, evenly spaced, smoothed, and free of bends tighter than the ridge.
// A bend that survives the rounding passes gets more smoothing, so the result always fits the ridge.
export function prepareTrailPath(raw: Point2[], options: TrailPathOptions): Point2[] {
  const simplified = simplifyPath(raw, options.toleranceMm)
  const uniform = resamplePath(simplified, options.stepMm)
  const minRadius = options.widthMm * 0.55
  let sigma = options.smoothingMm
  let result = limitCurvature(smoothPath(uniform, sigma, options.stepMm), minRadius)
  for (let attempt = 0; attempt < MAX_SMOOTHING_ATTEMPTS && maxCurvature(result) > (1 / minRadius) * 1.001; attempt++) {
    sigma = Math.max(sigma * 1.6, minRadius)
    result = limitCurvature(smoothPath(uniform, sigma, options.stepMm), minRadius)
  }
  return result
}
