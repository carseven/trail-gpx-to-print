import { useCallback, useMemo, useState, type DragEvent } from 'react'
import { useSettings } from './config/storage'
import { elementColors } from './core/elements'
import { GpxError, parseGpx } from './core/gpx'
import { computeStats } from './core/stats'
import { encodeStl } from './core/stl'
import { useModel } from './hooks/useModel'
import { strings } from './i18n/en'
import { slugify } from './ui/format'
import { plateContent } from './ui/plate'
import { Sidebar } from './ui/Sidebar'
import type { LoadedTrack } from './ui/types'
import { Viewer } from './ui/Viewer'
import './App.css'

const REFERENCE_FALLBACK = '#B8B8B8'

function download(buffer: ArrayBuffer, fileName: string) {
  const url = URL.createObjectURL(new Blob([buffer], { type: 'model/stl' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

function App() {
  const { settings, update, reset } = useSettings()
  const [track, setTrack] = useState<LoadedTrack | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  // null means the Title follows the name in the GPX file.
  const [titleEdit, setTitleEdit] = useState<string | null>(null)

  const points = track?.points ?? null
  const stats = useMemo(() => (points ? computeStats(points, settings.stats) : null), [points, settings.stats])
  const title = titleEdit ?? track?.name ?? track?.fileName.replace(/\.gpx$/i, '') ?? ''
  const plate = useMemo(() => plateContent(title, stats, settings), [title, stats, settings])
  const modelState = useModel(points, settings, plate)
  const result = modelState.result

  const loadText = useCallback((text: string, fileName: string) => {
    try {
      setTrack({ ...parseGpx(text), fileName })
      setTitleEdit(null)
      setLoadError(null)
    } catch (error) {
      setLoadError(error instanceof GpxError ? error.message : 'The file could not be read.')
    }
  }, [])

  const onFile = useCallback(
    (file: File) => {
      file.text().then((text) => loadText(text, file.name), () => setLoadError('The file could not be read.'))
    },
    [loadText],
  )

  const onSample = useCallback(() => {
    fetch(`${import.meta.env.BASE_URL}sample.gpx`)
      .then((response) => response.text())
      .then((text) => loadText(text, 'sample.gpx'), () => setLoadError('The sample route could not be loaded.'))
  }, [loadText])

  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    const file = event.dataTransfer.files[0]
    if (file) onFile(file)
  }

  const warnings = useMemo(() => {
    const list: string[] = []
    const { bedMm, nozzleMm } = settings.printer
    if (result) {
      const size = result.model.info.sizeMm
      const fits = size.x <= bedMm.x && size.y <= bedMm.y && size.z <= bedMm.z
      if (!fits) {
        const fmt = (x: number, y: number, z: number) => `${Math.round(x)} × ${Math.round(y)} × ${Math.round(z)}`
        list.push(strings.warnings.bed(fmt(size.x, size.y, size.z), fmt(bedMm.x, bedMm.y, bedMm.z)))
      }
    }
    if (settings.trail.widthMm < nozzleMm * 3 - 1e-9) list.push(strings.warnings.thinTrail(nozzleMm * 3))
    return list
  }, [result, settings.printer, settings.trail.widthMm])

  const showColors = settings.export.showReferenceColors || settings.export.mode === 'multi-color'
  const paint = (color: string) => (showColors ? color : REFERENCE_FALLBACK)
  // A string key keeps the palette array stable, so the preview recolors only when a color changes.
  const paletteKey = elementColors(settings.elements, settings.terrain.color).join(',')
  const palette = useMemo(() => (showColors ? paletteKey.split(',') : undefined), [showColors, paletteKey])
  const colors = {
    terrain: paint(settings.terrain.color),
    trail: paint(settings.trail.color),
    // The plate is part of the Base, so it shares the Terrain color.
    nameplate: paint(settings.terrain.color),
    text: paint(settings.nameplate.color),
    start: paint(settings.markers.startColor),
    finish: paint(settings.markers.finishColor),
  }

  const onExport = () => {
    if (!result) return
    const name = slugify(title) || 'trail'
    download(encodeStl(result.model.bodies.map((b) => b.mesh)), `${name}-${settings.shape.kind}-${settings.shape.sizeMm}mm.stl`)
  }

  const info = result?.model.info
  const closed = result?.model.bodies.every((b) => b.watertight)

  return (
    <div className="app" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
      <Sidebar
        settings={settings}
        update={update}
        reset={reset}
        track={track}
        stats={stats}
        title={title}
        onTitle={setTitleEdit}
        loadError={loadError}
        warnings={warnings}
        plateWarnings={info?.warnings ?? []}
        markersJoined={info?.markersMerged ?? false}
        elementsInfo={result?.elements ?? null}
        canExport={Boolean(result) && !modelState.busy}
        onFile={onFile}
        onSample={onSample}
        onExport={onExport}
      />
      <main className="viewer">
        {result && info ? (
          <Viewer
            bodies={result.model.bodies}
            colors={colors}
            palette={palette}
            sizeMm={settings.shape.sizeMm}
            heightMm={info.sizeMm.z}
          />
        ) : (
          <div className="placeholder">{strings.viewer.empty}</div>
        )}

        {modelState.busy && (
          <div className="overlay" role="status">
            {modelState.progress && modelState.progress.total > 0 && modelState.progress.done < modelState.progress.total
              ? strings.viewer.tiles(modelState.progress.done, modelState.progress.total)
              : strings.viewer.loading}
          </div>
        )}
        {modelState.error && (
          <div className="overlay error" role="alert">
            {modelState.error}
          </div>
        )}

        {result && info && (
          <dl className="info" data-testid="model-info">
            <div>
              <dt>{strings.viewer.size}</dt>
              <dd>
                {info.sizeMm.x.toFixed(0)} × {info.sizeMm.y.toFixed(0)} × {info.sizeMm.z.toFixed(1)} mm
              </dd>
            </div>
            <div>
              <dt>{strings.viewer.relief}</dt>
              <dd>{info.reliefMm.toFixed(1)} mm</dd>
            </div>
            <div>
              <dt>{strings.viewer.exaggeration}</dt>
              <dd>{info.exaggeration.toFixed(2)}×</dd>
            </div>
            <div>
              <dt>{strings.viewer.zoom}</dt>
              <dd>
                z{result.zoom} · {result.tiles} {result.tiles === 1 ? 'tile' : 'tiles'}
              </dd>
            </div>
            <div>
              <dt>{strings.viewer.mesh}</dt>
              <dd className={closed ? 'ok' : 'error'}>
                {closed ? strings.viewer.watertight : strings.viewer.notWatertight}
              </dd>
            </div>
          </dl>
        )}
      </main>
    </div>
  )
}

export default App
