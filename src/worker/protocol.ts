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

export interface ElementsInfo {
  zoom: number
  tiles: number
  // Map tiles that could not be loaded. When it equals tiles, no map data is drawn.
  failedTiles: number
  pathsTotal: number
  pathsShown: number
}

export type WorkerResponse =
  | { type: 'progress'; id: number; done: number; total: number }
  | { type: 'done'; id: number; model: Model; zoom: number; tiles: number; elements: ElementsInfo | null }
  | { type: 'error'; id: number; message: string }
