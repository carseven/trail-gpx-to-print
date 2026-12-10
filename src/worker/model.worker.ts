import { loadElevationGrid, planTileRange, tileCount } from '../core/dem'
import { loadBundledFont } from '../core/font'
import { planFrame } from '../core/frame'
import { loadManifold } from '../core/manifold'
import { buildModelParts } from '../core/model'
import { cutIntoPieces } from '../core/pieces'
import type { TextFont } from '../core/text'
import { createTileFetcher } from '../core/tiles'
import manifoldWasm from 'manifold-3d/manifold.wasm?url'
import type { GenerateRequest, WorkerResponse } from './protocol'

const fetchTile = createTileFetcher()
let latestId = 0

let font: TextFont | null = null
// The font is bundled in the app, so it loads without the network. It is read once.
function bundledFont(): TextFont {
  font ??= loadBundledFont()
  return font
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
  const grid = await loadElevationGrid(range, fetchTile, (done) => {
    if (id === latestId) post({ type: 'progress', id, done, total })
  })
  // A newer request replaced this one while tiles were loading.
  if (id !== latestId) return
  const parts = buildModelParts(
    frame,
    (lon, lat) => grid.sample(lon, lat),
    settings,
    settings.nameplate.enabled ? { font: bundledFont(), content: plate } : undefined,
  )
  // Single Extruder Mode cuts the Model into pieces with a geometry engine that loads only when this mode is on.
  const model = settings.export.mode === 'separate-pieces' ? cutIntoPieces(await loadManifold(manifoldWasm), parts, settings) : parts.model
  if (id !== latestId) return
  const transfer = [
    ...model.bodies.flatMap((b) => [b.mesh.positions.buffer, b.mesh.indices.buffer]),
    ...(model.pieces?.flatLetters ? [model.pieces.flatLetters.positions.buffer, model.pieces.flatLetters.indices.buffer] : []),
  ]
  post({ type: 'done', id, model, zoom: range.z, tiles: total }, transfer)
}

self.onmessage = (event: MessageEvent<GenerateRequest>) => {
  latestId = event.data.id
  generate(event.data).catch((error: unknown) => {
    if (event.data.id !== latestId) return
    post({ type: 'error', id: event.data.id, message: error instanceof Error ? error.message : String(error) })
  })
}
