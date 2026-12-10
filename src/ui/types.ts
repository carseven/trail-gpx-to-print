import type { ParsedGpx } from '../core/gpx'

export interface LoadedTrack extends ParsedGpx {
  fileName: string
}
