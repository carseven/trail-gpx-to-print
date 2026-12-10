import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Settings } from '../config/defaults'
import type { PlateContent } from '../core/nameplate'
import type { TrackStats } from '../core/stats'
import { automaticPlateValues, plateContent } from './plate'

const stats: TrackStats = {
  distanceM: 36330,
  elevationGainM: 1460,
  elevationLossM: 1461,
  maxElevationM: 766,
  movingTimeS: 27600,
  elapsedTimeS: 32760,
}

const withNameplate = (patch: Partial<Settings['nameplate']>): Settings => ({
  ...DEFAULT_SETTINGS,
  nameplate: { ...DEFAULT_SETTINGS.nameplate, ...patch },
})

// Each row as one line of text, the way it prints when it fits.
const lines = (content: PlateContent) => content.rows.map((row) => row.items.join(row.separator))

describe('plateContent', () => {
  it('writes every value from the Track, in two rows', () => {
    expect(plateContent('Valldigna extreme', stats, DEFAULT_SETTINGS)).toEqual({
      title: 'Valldigna extreme',
      rows: [
        { items: ['36.33 km', '7 h 40 min'], separator: '   ·   ' },
        { items: ['↑ 1460 m', '↓ 1461 m', 'max 766 m'], separator: '   ' },
      ],
    })
  })

  it('follows the units and the time mode', () => {
    const settings: Settings = { ...DEFAULT_SETTINGS, units: 'imperial', stats: { ...DEFAULT_SETTINGS.stats, timeMode: 'elapsed' } }
    const [first, second] = lines(plateContent('x', stats, settings))
    expect(first).toBe('22.57 mi   ·   9 h 06 min')
    expect(second).toBe('↑ 4790 ft   ↓ 4793 ft   max 2513 ft')
  })

  it('leaves out unticked values and closes up the row', () => {
    const settings = withNameplate({ show: { ...DEFAULT_SETTINGS.nameplate.show, time: false, gain: false, loss: false } })
    expect(lines(plateContent('x', stats, settings))).toEqual(['36.33 km', 'max 766 m'])
    const none = withNameplate({ show: { distance: false, time: false, gain: false, loss: false, maxElevation: false } })
    expect(lines(plateContent('x', stats, none))).toEqual(['', ''])
  })

  it('uses edited text instead of the written value', () => {
    const settings = withNameplate({ texts: { ...DEFAULT_SETTINGS.nameplate.texts, distance: '36 km', maxElevation: 'Puntal 766 m' } })
    expect(lines(plateContent('x', stats, settings))).toEqual(['36 km   ·   7 h 40 min', '↑ 1460 m   ↓ 1461 m   Puntal 766 m'])
  })

  it('skips values the file does not have', () => {
    const bare: TrackStats = { distanceM: 5000 }
    expect(automaticPlateValues(bare, DEFAULT_SETTINGS)).toEqual({ distance: '5.00 km', time: '', gain: '', loss: '', maxElevation: '' })
    expect(lines(plateContent('x', bare, DEFAULT_SETTINGS))).toEqual(['5.00 km', ''])
    expect(lines(plateContent('x', null, DEFAULT_SETTINGS))).toEqual(['', ''])
  })
})
