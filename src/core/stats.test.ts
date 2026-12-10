import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../config/defaults'
import { computeStats, gainAndLoss } from './stats'
import type { TrackPoint } from './types'

const stats = DEFAULT_SETTINGS.stats

describe('gainAndLoss', () => {
  it('ignores changes below the threshold', () => {
    expect(gainAndLoss([100, 101, 100, 101, 100], 3)).toEqual({ gain: 0, loss: 0 })
  })

  it('counts climbs and descents above the threshold', () => {
    const { gain, loss } = gainAndLoss([100, 110, 120, 105, 130], 3)
    expect(gain).toBe(20 + 25)
    expect(loss).toBe(15)
  })
})

describe('computeStats', () => {
  const start = Date.parse('2026-01-01T10:00:00Z')
  // 0.001° of latitude is about 111 m.
  const points: TrackPoint[] = [
    { lat: 42, lon: 1, ele: 1000, timeMs: start },
    { lat: 42.001, lon: 1, ele: 1020, timeMs: start + 60_000 },
    // A ten-minute rest: 111 m in 600 s is 0.19 m/s, below the moving threshold.
    { lat: 42.002, lon: 1, ele: 1040, timeMs: start + 660_000 },
  ]

  it('measures distance and elevation', () => {
    const result = computeStats(points, { ...stats, elevationSmoothingPoints: 1 })
    expect(result.distanceM).toBeGreaterThan(220)
    expect(result.distanceM).toBeLessThan(224)
    expect(result.elevationGainM).toBe(40)
    expect(result.elevationLossM).toBe(0)
    expect(result.minElevationM).toBe(1000)
    expect(result.maxElevationM).toBe(1040)
  })

  it('separates moving time from elapsed time', () => {
    const result = computeStats(points, stats)
    expect(result.elapsedTimeS).toBe(660)
    expect(result.movingTimeS).toBe(60)
    expect(computeStats(points, { ...stats, movingMinSpeedMps: 0.1 }).movingTimeS).toBe(660)
  })

  it('omits time and elevation when the file has none', () => {
    const result = computeStats(
      [
        { lat: 42, lon: 1 },
        { lat: 42.001, lon: 1 },
      ],
      stats,
    )
    expect(result.elapsedTimeS).toBeUndefined()
    expect(result.movingTimeS).toBeUndefined()
    expect(result.elevationGainM).toBeUndefined()
  })
})
