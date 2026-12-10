import type { Settings } from '../config/defaults'
import type { PlateContent, PlateRow } from '../core/nameplate'
import type { TrackStats } from '../core/stats'
import { formatDistance, formatDuration, formatElevation } from './format'

export type PlateValueKey = keyof Settings['nameplate']['show']

export const PLATE_VALUE_KEYS: PlateValueKey[] = ['distance', 'time', 'gain', 'loss', 'maxElevation']

const FIRST_ROW: PlateValueKey[] = ['distance', 'time']
const SECOND_ROW: PlateValueKey[] = ['gain', 'loss', 'maxElevation']
const FIRST_ROW_JOINER = '   ·   '
const SECOND_ROW_JOINER = '   '

// The value the app writes from the Track. An empty string means the file has no such data.
export function automaticPlateValues(stats: TrackStats | null, settings: Settings): Record<PlateValueKey, string> {
  const { units } = settings
  const seconds = settings.stats.timeMode === 'moving' ? stats?.movingTimeS : stats?.elapsedTimeS
  return {
    distance: stats ? formatDistance(stats.distanceM, units) : '',
    time: seconds === undefined ? '' : formatDuration(seconds),
    gain: stats?.elevationGainM === undefined ? '' : `↑ ${formatElevation(stats.elevationGainM, units)}`,
    loss: stats?.elevationLossM === undefined ? '' : `↓ ${formatElevation(stats.elevationLossM, units)}`,
    maxElevation: stats?.maxElevationM === undefined ? '' : `max ${formatElevation(stats.maxElevationM, units)}`,
  }
}

// The words on the Nameplate: the Title, and up to two rows of ticked values. Edited text wins over the written value.
export function plateContent(title: string, stats: TrackStats | null, settings: Settings): PlateContent {
  const automatic = automaticPlateValues(stats, settings)
  const { show, texts } = settings.nameplate
  const text = (key: PlateValueKey) => (show[key] ? (texts[key].trim() || automatic[key]).trim() : '')
  const row = (keys: PlateValueKey[], separator: string): PlateRow => ({
    items: keys.map(text).filter((t) => t !== ''),
    separator,
  })
  return { title, rows: [row(FIRST_ROW, FIRST_ROW_JOINER), row(SECOND_ROW, SECOND_ROW_JOINER)] }
}
