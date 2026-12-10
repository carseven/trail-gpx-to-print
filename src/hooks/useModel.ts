import { useEffect, useRef, useState } from 'react'
import type { Settings } from '../config/defaults'
import type { Model } from '../core/model'
import type { TrackPoint } from '../core/types'
import type { GenerateRequest, WorkerResponse } from '../worker/protocol'

export interface ModelResult {
  model: Model
  zoom: number
  tiles: number
}

export interface ModelState {
  result: ModelResult | null
  busy: boolean
  progress: { done: number; total: number } | null
  error: string | null
}

const IDLE: ModelState = { result: null, busy: false, progress: null, error: null }
const DEBOUNCE_MS = 250

// Rebuilds the Model in a Web Worker whenever the Track or a geometry setting changes.
export function useModel(points: TrackPoint[] | null, settings: Settings): ModelState {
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
          result: { model: message.model, zoom: message.zoom, tiles: message.tiles },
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

  const geometryKey = JSON.stringify([settings.shape, settings.plinth, settings.terrain, settings.trail, settings.mesh])
  // The request effect reads the latest settings from here, and re-runs only when the geometry key changes.
  const settingsRef = useRef(settings)
  useEffect(() => {
    settingsRef.current = settings
  })

  useEffect(() => {
    requestId.current++
    if (!points) return
    const id = requestId.current
    const timer = setTimeout(() => {
      setState((s) => ({ ...s, busy: true, error: null }))
      const request: GenerateRequest = { id, points, settings: settingsRef.current }
      workerRef.current?.postMessage(request)
    }, DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [points, geometryKey])

  return points ? state : IDLE
}
