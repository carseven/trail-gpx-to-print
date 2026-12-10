import { parse } from 'opentype.js'
import fontUrl from '../assets/fonts/Inter-Bold.woff?url'
import { loadElevationGrid, planTileRange, tileCount } from '../core/dem'
import { planFrame } from '../core/frame'
import { buildModel } from '../core/model'
import { createTextFont, type TextFont } from '../core/text'
import { createTileFetcher } from '../core/tiles'
import type { GenerateRequest, WorkerResponse } from './protocol'

const fetchTile = createTileFetcher()
let latestId = 0

let fontPromise: Promise<TextFont> | null = null
// The font loads once. A failed load is tried again on the next request.
function loadFont(): Promise<TextFont> {
  fontPromise ??= fetch(fontUrl)
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response.arrayBuffer()
    })
    .then((buffer) => createTextFont(parse(buffer)))
    .catch((error: unknown) => {
      fontPromise = null
      throw error
    })
  return fontPromise
}

function post(message: WorkerResponse, transfer: Transferable[] = []) {
  ;(self as unknown as Worker).postMessage(message, transfer)
}

async function generate({ id, points, settings, plate }: GenerateRequest) {
  const frame = planFrame(points, settings.shape)
  const spacingM = settings.mesh.resolutionMm / frame.scaleMmPerM
  const range = planTileRange({
    bounds: frame.bounds,
    spacingM,
    maxZoom: settings.terrain.maxZoom,
    maxTiles: settings.terrain.maxTiles,
  })
  const total = tileCount(range)
  post({ type: 'progress', id, done: 0, total })
  const [grid, font] = await Promise.all([
    loadElevationGrid(range, fetchTile, (done) => {
      if (id === latestId) post({ type: 'progress', id, done, total })
    }),
    settings.nameplate.enabled ? loadFont().catch(() => null) : Promise.resolve(null),
  ])
  // A newer request replaced this one while tiles were loading.
  if (id !== latestId) return
  const model = buildModel(frame, (lon, lat) => grid.sample(lon, lat), settings, font ? { font, content: plate } : undefined)
  if (settings.nameplate.enabled && !font) model.info.warnings.push('The font for the nameplate text could not be loaded.')
  const transfer = model.bodies.flatMap((b) => [b.mesh.positions.buffer, b.mesh.indices.buffer])
  post({ type: 'done', id, model, zoom: range.z, tiles: total }, transfer)
}

self.onmessage = (event: MessageEvent<GenerateRequest>) => {
  latestId = event.data.id
  generate(event.data).catch((error: unknown) => {
    if (event.data.id !== latestId) return
    post({ type: 'error', id: event.data.id, message: error instanceof Error ? error.message : String(error) })
  })
}
