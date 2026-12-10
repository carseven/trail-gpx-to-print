import { useEffect, useRef, useState } from 'react'
import type { Settings } from '../config/defaults'
import type { Model } from '../core/model'
import type { PlateContent } from '../core/nameplate'
import type { TrackPoint } from '../core/types'
import type { ElementsInfo, GenerateRequest, WorkerResponse } from '../worker/protocol'

export interface ModelResult {
  model: Model
  zoom: number
  tiles: number
  elements: ElementsInfo | null
}

export interface ModelState {
  result: ModelResult | null
  busy: boolean
  progress: { done: number; total: number } | null
  error: string | null
}

const IDLE: ModelState = { result: null, busy: false, progress: null, error: null }
const DEBOUNCE_MS = 250

// Only settings that change the shape of the Model go in the key, so changing a color does not rebuild it.
function geometryKeyOf(settings: Settings, plate: PlateContent): string {
  const { color: _terrainColor, ...terrain } = settings.terrain
  const { color: _trailColor, ...trail } = settings.trail
  const { color: _plateColor, ...nameplate } = settings.nameplate
  const { startColor: _start, finishColor: _finish, ...markers } = settings.markers
  const { forest, towns, water, roads, paths, ...tiles } = settings.elements
  const elements = [
    tiles,
    ...[forest, towns, water, roads, paths].map(({ color: _color, ...rest }) => rest),
  ]
  return JSON.stringify([settings.shape, settings.base, terrain, trail, settings.mesh, elements, nameplate, markers, plate])
}

// Rebuilds the Model in a Web Worker whenever the Track, the Nameplate words, or a geometry setting changes.
export function useModel(points: TrackPoint[] | null, settings: Settings, plate: PlateContent): ModelState {
  const [state, setState] = useState<ModelState>(IDLE)
  const workerRef = useRef<Worker | null>(null)
  const requestId = useRef(0)

  useEffect(() => {
    const worker = new Worker(new URL('../worker/model.worker.ts', import.meta.url), { type: 'module' })
    workerRef.current = worker
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data
      if (message.id !== requestId.current) return
      if (message.type === 'progress') {
        setState((s) => ({ ...s, progress: { done: message.done, total: message.total } }))
      } else if (message.type === 'done') {
        setState({
          result: { model: message.model, zoom: message.zoom, tiles: message.tiles, elements: message.elements },
          busy: false,
          progress: null,
          error: null,
        })
      } else {
        setState((s) => ({ ...s, busy: false, progress: null, error: message.message }))
      }
    }
    worker.onerror = (event) => {
      setState((s) => ({ ...s, busy: false, progress: null, error: event.message || 'The model worker crashed.' }))
    }
    return () => {
      worker.terminate()
      workerRef.current = null
    }
  }, [])

  const geometryKey = geometryKeyOf(settings, plate)
  // The request effect reads the latest values from here, and re-runs only when the geometry key changes.
  const latest = useRef({ settings, plate })
  useEffect(() => {
    latest.current = { settings, plate }
  })

  useEffect(() => {
    requestId.current++
    if (!points) return
    const id = requestId.current
    const timer = setTimeout(() => {
      setState((s) => ({ ...s, busy: true, error: null }))
      const request: GenerateRequest = { id, points, settings: latest.current.settings, plate: latest.current.plate }
      workerRef.current?.postMessage(request)
    }, DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [points, geometryKey])

  return points ? state : IDLE
}
