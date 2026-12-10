import { parse } from 'opentype.js'
import fontUrl from '../assets/fonts/Inter-Bold.woff?url'
import { loadElevationGrid, planTileRange, tileCount } from '../core/dem'
import { anyElementEnabled, buildElementField, type ElementField } from '../core/elements'
import { planFrame } from '../core/frame'
import { buildModel } from '../core/model'
import { createTextFont, type TextFont } from '../core/text'
import { createTileFetcher } from '../core/tiles'
import { createVectorTileFetcher, loadVectorTiles, planVectorRange } from '../core/vector'
import type { ElementsInfo, GenerateRequest, WorkerResponse } from './protocol'

const fetchTile = createTileFetcher()
const fetchMapTile = createVectorTileFetcher()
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
  const vectorRange = anyElementEnabled(settings.elements)
    ? planVectorRange(frame.bounds, { maxZoom: settings.elements.maxZoom, maxTiles: settings.elements.maxTiles })
    : null
  const elevationTotal = tileCount(range)
  const mapTotal = vectorRange ? tileCount(vectorRange) : 0
  let elevationDone = 0
  let mapDone = 0
  const report = () => {
    if (id === latestId) post({ type: 'progress', id, done: elevationDone + mapDone, total: elevationTotal + mapTotal })
  }
  report()
  const [grid, font, map] = await Promise.all([
    loadElevationGrid(range, fetchTile, (done) => {
      elevationDone = done
      report()
    }),
    settings.nameplate.enabled ? loadFont().catch(() => null) : Promise.resolve(null),
    vectorRange
      ? loadVectorTiles(vectorRange, fetchMapTile, (done) => {
          mapDone = done
          report()
        })
      : Promise.resolve(null),
  ])
  // A newer request replaced this one while tiles were loading.
  if (id !== latestId) return

  let field: ElementField | undefined
  let elements: ElementsInfo | null = null
  if (vectorRange && map) {
    const failedAll = map.failed >= mapTotal
    const spacing = settings.mesh.resolutionMm
    const built = failedAll
      ? null
      : buildElementField(map.features, frame, settings.elements, Math.max(0.1, spacing / 2), 3 * spacing)
    field = built?.field
    elements = {
      zoom: vectorRange.z,
      tiles: mapTotal,
      failedTiles: map.failed,
      pathsTotal: built?.report.pathsTotal ?? 0,
      pathsShown: built?.report.pathsShown ?? 0,
    }
  }

  const model = buildModel(frame, (lon, lat) => grid.sample(lon, lat), settings, font ? { font, content: plate } : undefined, field)
  if (settings.nameplate.enabled && !font) model.info.warnings.push('The font for the nameplate text could not be loaded.')
  const transfer = model.bodies.flatMap((b) => [
    b.mesh.positions.buffer,
    b.mesh.indices.buffer,
    ...(b.vertexClass ? [b.vertexClass.buffer] : []),
  ])
  post({ type: 'done', id, model, zoom: range.z, tiles: elevationTotal, elements }, transfer)
}

self.onmessage = (event: MessageEvent<GenerateRequest>) => {
  latestId = event.data.id
  generate(event.data).catch((error: unknown) => {
    if (event.data.id !== latestId) return
    post({ type: 'error', id: event.data.id, message: error instanceof Error ? error.message : String(error) })
  })
}
