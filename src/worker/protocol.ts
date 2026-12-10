import type { Settings } from '../config/defaults'
import type { Model } from '../core/model'
import type { PlateContent } from '../core/nameplate'
import type { TrackPoint } from '../core/types'

export interface GenerateRequest {
  id: number
  points: TrackPoint[]
  settings: Settings
  plate: PlateContent
}

export type WorkerResponse =
  | { type: 'progress'; id: number; done: number; total: number }
  | { type: 'done'; id: number; model: Model; zoom: number; tiles: number }
  | { type: 'error'; id: number; message: string }
