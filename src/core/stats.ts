import type { Settings } from '../config/defaults'
import { haversineM } from './geo'
import type { TrackPoint } from './types'

export interface TrackStats {
  distanceM: number
  elevationGainM?: number
  elevationLossM?: number
  minElevationM?: number
  maxElevationM?: number
  movingTimeS?: number
  elapsedTimeS?: number
}

type StatsSettings = Settings['stats']

function movingAverage(values: number[], window: number): number[] {
  const half = Math.max(0, Math.floor(window / 2))
  return values.map((_, i) => {
    const from = Math.max(0, i - half)
    const to = Math.min(values.length - 1, i + half)
    let sum = 0
    for (let j = from; j <= to; j++) sum += values[j]!
    return sum / (to - from + 1)
  })
}

// A change counts once it exceeds the threshold since the last counted level, which ignores GPS noise.
export function gainAndLoss(elevations: number[], threshold: number): { gain: number; loss: number } {
  let gain = 0
  let loss = 0
  let anchor = elevations[0]
  if (anchor === undefined) return { gain, loss }
  for (const value of elevations) {
    if (value - anchor >= threshold) {
      gain += value - anchor
      anchor = value
    } else if (anchor - value >= threshold) {
      loss += anchor - value
      anchor = value
    }
  }
  return { gain, loss }
}

export function computeStats(points: TrackPoint[], settings: StatsSettings): TrackStats {
  let distanceM = 0
  let movingMs = 0
  let hasTime = true
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    const d = haversineM(a, b)
    distanceM += d
    if (a.timeMs === undefined || b.timeMs === undefined || b.timeMs < a.timeMs) {
      hasTime = false
      continue
    }
    const dt = (b.timeMs - a.timeMs) / 1000
    if (dt > 0 && d / dt >= settings.movingMinSpeedMps) movingMs += dt * 1000
  }

  const stats: TrackStats = { distanceM }

  const first = points[0]
  const last = points[points.length - 1]
  if (hasTime && first?.timeMs !== undefined && last?.timeMs !== undefined) {
    stats.elapsedTimeS = (last.timeMs - first.timeMs) / 1000
    stats.movingTimeS = movingMs / 1000
  }

  const elevations = points.map((p) => p.ele).filter((e): e is number => e !== undefined)
  if (elevations.length >= 2 && elevations.length === points.length) {
    const smooth = movingAverage(elevations, settings.elevationSmoothingPoints)
    const { gain, loss } = gainAndLoss(smooth, settings.elevationThresholdM)
    stats.elevationGainM = gain
    stats.elevationLossM = loss
    stats.minElevationM = smooth.reduce((a, b) => Math.min(a, b))
    stats.maxElevationM = smooth.reduce((a, b) => Math.max(a, b))
  }
  return stats
}
