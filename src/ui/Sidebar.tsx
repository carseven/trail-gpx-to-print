import { useRef } from 'react'
import type { Settings } from '../config/defaults'
import type { TrackStats } from '../core/stats'
import { strings } from '../i18n/en'
import { Advanced, CheckboxField, ColorField, NumberField, Section, SelectField, SliderField, TextField } from './fields'
import { elevationFactor, formatDistance, formatDuration, formatElevation, speedFactor } from './format'
import type { LoadedTrack } from './types'

interface SidebarProps {
  settings: Settings
  update: (recipe: (draft: Settings) => void) => void
  reset: () => void
  track: LoadedTrack | null
  stats: TrackStats | null
  loadError: string | null
  warnings: string[]
  canExport: boolean
  onFile: (file: File) => void
  onSample: () => void
  onExport: () => void
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function StatsTable({ stats, settings }: { stats: TrackStats; settings: Settings }) {
  const { units } = settings
  const s = strings.stats
  const time = settings.stats.timeMode === 'moving' ? stats.movingTimeS : stats.elapsedTimeS
  return (
    <dl className="stats">
      <StatRow label={s.distance} value={formatDistance(stats.distanceM, units)} />
      <StatRow
        label={s.gain}
        value={stats.elevationGainM === undefined ? s.noElevation : formatElevation(stats.elevationGainM, units)}
      />
      <StatRow
        label={s.loss}
        value={stats.elevationLossM === undefined ? s.noElevation : formatElevation(stats.elevationLossM, units)}
      />
      <StatRow
        label={s.maxElevation}
        value={stats.maxElevationM === undefined ? s.noElevation : formatElevation(stats.maxElevationM, units)}
      />
      <StatRow
        label={settings.stats.timeMode === 'moving' ? s.moving : s.elapsed}
        value={time === undefined ? s.noTime : formatDuration(time)}
      />
    </dl>
  )
}

export function Sidebar(props: SidebarProps) {
  const { settings, update, track, stats } = props
  const fileInput = useRef<HTMLInputElement>(null)
  const { units } = settings
  const speedUnit = units === 'metric' ? 'km/h' : 'mph'
  const elevationUnit = units === 'metric' ? 'm' : 'ft'

  return (
    <aside className="sidebar">
      <header>
        <h1>{strings.appTitle}</h1>
        <p>{strings.tagline}</p>
      </header>

      <Section title={strings.gpx.title}>
        <div className="button-row">
          <button type="button" className="primary" onClick={() => fileInput.current?.click()}>
            {strings.gpx.choose}
          </button>
          <button type="button" onClick={props.onSample}>
            {strings.gpx.sample}
          </button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept=".gpx,application/gpx+xml,text/xml,application/xml"
          hidden
          data-testid="gpx-input"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) props.onFile(file)
            event.target.value = ''
          }}
        />
        <p className="hint">{strings.gpx.drop}</p>
        {track && <p className="status">{strings.gpx.loaded(track.name ?? track.fileName, track.points.length)}</p>}
        {track?.kind === 'route' && <p className="warning">{strings.gpx.routeWarning}</p>}
        {props.loadError && (
          <p className="error" role="alert">
            {props.loadError}
          </p>
        )}
      </Section>

      {stats && (
        <Section title={strings.stats.title}>
          <StatsTable stats={stats} settings={settings} />
          <SelectField
            label={strings.stats.timeMode}
            value={settings.stats.timeMode}
            onChange={(v) => update((d) => void (d.stats.timeMode = v))}
            options={[
              { value: 'moving', label: strings.stats.moving },
              { value: 'elapsed', label: strings.stats.elapsed },
            ]}
          />
          <Advanced>
            <NumberField
              label={strings.stats.minSpeed}
              unit={speedUnit}
              min={0}
              max={20}
              step={0.1}
              value={Number((settings.stats.movingMinSpeedMps * speedFactor(units)).toFixed(2))}
              onChange={(v) => update((d) => void (d.stats.movingMinSpeedMps = v / speedFactor(units)))}
            />
            <NumberField
              label={strings.stats.smoothing}
              min={1}
              max={51}
              step={2}
              value={settings.stats.elevationSmoothingPoints}
              onChange={(v) => update((d) => void (d.stats.elevationSmoothingPoints = Math.round(v)))}
            />
            <NumberField
              label={strings.stats.threshold}
              unit={elevationUnit}
              min={0}
              max={50}
              step={0.5}
              value={Number((settings.stats.elevationThresholdM * elevationFactor(units)).toFixed(2))}
              onChange={(v) => update((d) => void (d.stats.elevationThresholdM = v / elevationFactor(units)))}
            />
          </Advanced>
        </Section>
      )}

      <Section title={strings.shape.title}>
        <SelectField
          label={strings.shape.kind}
          value={settings.shape.kind}
          onChange={(v) => update((d) => void (d.shape.kind = v))}
          options={[
            { value: 'hexagon', label: strings.shape.hexagon },
            { value: 'circle', label: strings.shape.circle },
          ]}
        />
        <NumberField
          label={strings.shape.size}
          unit="mm"
          min={30}
          max={400}
          step={5}
          value={settings.shape.sizeMm}
          onChange={(v) => update((d) => void (d.shape.sizeMm = v))}
        />
        <SliderField
          label={strings.shape.rotation}
          unit="°"
          min={0}
          max={360}
          step={5}
          value={settings.shape.rotationDeg}
          onChange={(v) => update((d) => void (d.shape.rotationDeg = v))}
        />
        <SliderField
          label={strings.shape.padding}
          unit="%"
          min={2}
          max={40}
          step={1}
          value={Math.round(settings.shape.paddingRatio * 100)}
          onChange={(v) => update((d) => void (d.shape.paddingRatio = v / 100))}
        />
      </Section>

      <Section title={strings.terrain.title}>
        <SelectField
          label={strings.terrain.exaggeration}
          value={settings.terrain.exaggeration === 'auto' ? 'auto' : 'manual'}
          onChange={(v) => update((d) => void (d.terrain.exaggeration = v === 'auto' ? 'auto' : 1.5))}
          options={[
            { value: 'auto', label: strings.terrain.auto },
            { value: 'manual', label: strings.terrain.manual },
          ]}
        />
        {settings.terrain.exaggeration === 'auto' ? (
          <NumberField
            label={strings.terrain.autoRelief}
            unit="mm"
            min={1}
            max={80}
            step={1}
            value={settings.terrain.autoReliefMm}
            onChange={(v) => update((d) => void (d.terrain.autoReliefMm = v))}
          />
        ) : (
          <NumberField
            label={strings.terrain.factor}
            unit="×"
            min={0.1}
            max={20}
            step={0.1}
            value={settings.terrain.exaggeration}
            onChange={(v) => update((d) => void (d.terrain.exaggeration = v))}
          />
        )}
        <NumberField
          label={strings.terrain.plinth}
          unit="mm"
          min={0}
          max={50}
          step={0.5}
          value={settings.plinth.heightMm}
          onChange={(v) => update((d) => void (d.plinth.heightMm = v))}
        />
        <NumberField
          label={strings.terrain.minThickness}
          unit="mm"
          min={0.4}
          max={20}
          step={0.2}
          value={settings.terrain.minThicknessMm}
          onChange={(v) => update((d) => void (d.terrain.minThicknessMm = v))}
        />
        <ColorField
          label={strings.terrain.color}
          value={settings.terrain.color}
          onChange={(v) => update((d) => void (d.terrain.color = v))}
        />
        {settings.terrain.exaggeration === 'auto' && (
          <Advanced>
            <NumberField
              label={strings.terrain.autoMin}
              unit="×"
              min={0.1}
              max={20}
              step={0.1}
              value={settings.terrain.autoMin}
              onChange={(v) => update((d) => void (d.terrain.autoMin = v))}
            />
            <NumberField
              label={strings.terrain.autoMax}
              unit="×"
              min={0.1}
              max={20}
              step={0.1}
              value={settings.terrain.autoMax}
              onChange={(v) => update((d) => void (d.terrain.autoMax = v))}
            />
          </Advanced>
        )}
      </Section>

      <Section title={strings.trail.title}>
        <NumberField
          label={strings.trail.width}
          unit="mm"
          min={0.4}
          max={10}
          step={0.1}
          value={settings.trail.widthMm}
          onChange={(v) => update((d) => void (d.trail.widthMm = v))}
        />
        <NumberField
          label={strings.trail.height}
          unit="mm"
          min={0.2}
          max={5}
          step={0.1}
          value={settings.trail.heightMm}
          onChange={(v) => update((d) => void (d.trail.heightMm = v))}
        />
        <NumberField
          label={strings.trail.smoothing}
          unit="mm"
          min={0}
          max={5}
          step={0.1}
          value={settings.trail.smoothingMm}
          onChange={(v) => update((d) => void (d.trail.smoothingMm = v))}
        />
        <ColorField
          label={strings.trail.color}
          value={settings.trail.color}
          onChange={(v) => update((d) => void (d.trail.color = v))}
        />
        <Advanced>
          <NumberField
            label={strings.trail.embed}
            unit="mm"
            min={0}
            max={2}
            step={0.1}
            value={settings.trail.embedMm}
            onChange={(v) => update((d) => void (d.trail.embedMm = v))}
          />
          <NumberField
            label={strings.trail.simplify}
            unit="mm"
            min={0}
            max={2}
            step={0.05}
            value={settings.trail.simplifyToleranceMm}
            onChange={(v) => update((d) => void (d.trail.simplifyToleranceMm = v))}
          />
        </Advanced>
      </Section>

      <Section title={strings.quality.title} defaultOpen={false}>
        <NumberField
          label={strings.quality.resolution}
          unit="mm"
          min={0.2}
          max={3}
          step={0.1}
          value={settings.mesh.resolutionMm}
          onChange={(v) => update((d) => void (d.mesh.resolutionMm = v))}
        />
        <NumberField
          label={strings.quality.maxZoom}
          min={4}
          max={15}
          step={1}
          value={settings.terrain.maxZoom}
          onChange={(v) => update((d) => void (d.terrain.maxZoom = Math.round(v)))}
        />
        <NumberField
          label={strings.quality.maxTiles}
          min={1}
          max={64}
          step={1}
          value={settings.terrain.maxTiles}
          onChange={(v) => update((d) => void (d.terrain.maxTiles = Math.round(v)))}
        />
      </Section>

      <Section title={strings.printer.title} defaultOpen={false}>
        <TextField
          label={strings.printer.name}
          value={settings.printer.name}
          onChange={(v) => update((d) => void (d.printer.name = v))}
        />
        <NumberField
          label={strings.printer.bedX}
          unit="mm"
          min={20}
          max={2000}
          value={settings.printer.bedMm.x}
          onChange={(v) => update((d) => void (d.printer.bedMm.x = v))}
        />
        <NumberField
          label={strings.printer.bedY}
          unit="mm"
          min={20}
          max={2000}
          value={settings.printer.bedMm.y}
          onChange={(v) => update((d) => void (d.printer.bedMm.y = v))}
        />
        <NumberField
          label={strings.printer.bedZ}
          unit="mm"
          min={20}
          max={2000}
          value={settings.printer.bedMm.z}
          onChange={(v) => update((d) => void (d.printer.bedMm.z = v))}
        />
        <NumberField
          label={strings.printer.nozzle}
          unit="mm"
          min={0.1}
          max={2}
          step={0.1}
          value={settings.printer.nozzleMm}
          onChange={(v) => update((d) => void (d.printer.nozzleMm = v))}
        />
      </Section>

      <Section title={strings.preview.title}>
        <SelectField
          label={strings.preview.mode}
          value={settings.export.mode}
          onChange={(v) => update((d) => void (d.export.mode = v))}
          options={[
            { value: 'single-color', label: strings.preview.singleColor },
            { value: 'multi-color', label: strings.preview.multiColor, disabled: true },
          ]}
        />
        <CheckboxField
          label={strings.preview.referenceColors}
          checked={settings.export.showReferenceColors}
          onChange={(v) => update((d) => void (d.export.showReferenceColors = v))}
        />
        <SelectField
          label={strings.preview.units}
          value={settings.units}
          onChange={(v) => update((d) => void (d.units = v))}
          options={[
            { value: 'metric', label: strings.preview.metric },
            { value: 'imperial', label: strings.preview.imperial },
          ]}
        />
        {props.warnings.map((warning) => (
          <p key={warning} className="warning">
            {warning}
          </p>
        ))}
        <div className="button-row">
          <button type="button" className="primary" disabled={!props.canExport} onClick={props.onExport}>
            {strings.preview.download}
          </button>
          <button type="button" onClick={props.reset}>
            {strings.preview.reset}
          </button>
        </div>
      </Section>

      <footer>
        <p>{strings.privacy}</p>
        <p>
          {strings.attribution.terrain}{' '}
          <a href="https://mapterhorn.com/attribution" target="_blank" rel="noreferrer">
            {strings.attribution.mapterhorn}
          </a>
          {' · '}
          <a href="https://github.com/carseven/trail-gpx-to-print" target="_blank" rel="noreferrer">
            GitHub
          </a>
        </p>
      </footer>
    </aside>
  )
}
