import { useRef, type ReactNode } from 'react'
import type { Settings } from '../config/defaults'
import type { TrackStats } from '../core/stats'
import { strings } from '../i18n/en'
import type { ElementsInfo } from '../worker/protocol'
import {
  Advanced,
  CheckboxField,
  ColorField,
  NumberField,
  Section,
  SelectField,
  SliderField,
  TextField,
  ToggleTextField,
} from './fields'
import { elevationFactor, formatDistance, formatDuration, formatElevation, speedFactor } from './format'
import { PLATE_VALUE_KEYS, automaticPlateValues, type PlateValueKey } from './plate'
import type { LoadedTrack } from './types'

interface SidebarProps {
  settings: Settings
  update: (recipe: (draft: Settings) => void) => void
  reset: () => void
  track: LoadedTrack | null
  stats: TrackStats | null
  title: string
  onTitle: (title: string) => void
  loadError: string | null
  warnings: string[]
  plateWarnings: string[]
  markersJoined: boolean
  elementsInfo: ElementsInfo | null
  canExport: boolean
  onFile: (file: File) => void
  onSample: () => void
  onExport: () => void
}

interface ElementControlsProps {
  label: string
  enabled: boolean
  onEnabled: (enabled: boolean) => void
  amountLabel: string
  amount: number
  onAmount: (amount: number) => void
  color: string
  onColor: (color: string) => void
  children?: ReactNode
}

// One kind of map feature: a switch, how far it rises or sinks, its preview color, and extra settings.
function ElementControls(props: ElementControlsProps) {
  return (
    <div className="element">
      <CheckboxField label={props.label} checked={props.enabled} onChange={props.onEnabled} />
      {props.enabled && (
        <div className="element-body">
          <NumberField label={props.amountLabel} unit="mm" min={0.1} max={5} step={0.1} value={props.amount} onChange={props.onAmount} />
          <ColorField label={strings.elements.color} value={props.color} onChange={props.onColor} />
          {props.children}
        </div>
      )}
    </div>
  )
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
  const plateAutomatic: Record<PlateValueKey, string> = automaticPlateValues(stats, settings)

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
        {track && <TextField label={strings.nameplate.routeTitle} value={props.title} onChange={props.onTitle} />}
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
        <SliderField
          label={strings.terrain.multiplier}
          unit="×"
          min={0.5}
          max={5}
          step={0.1}
          value={settings.terrain.reliefMultiplier}
          onChange={(v) => update((d) => void (d.terrain.reliefMultiplier = v))}
        />
        <NumberField
          label={strings.terrain.baseThickness}
          unit="mm"
          min={2}
          max={50}
          step={0.5}
          value={settings.base.thicknessMm}
          onChange={(v) => update((d) => void (d.base.thicknessMm = v))}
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

      <Section title={strings.elements.title}>
        <ElementControls
          label={strings.elements.towns}
          enabled={settings.elements.towns.enabled}
          onEnabled={(v) => update((d) => void (d.elements.towns.enabled = v))}
          amountLabel={strings.elements.height}
          amount={settings.elements.towns.heightMm}
          onAmount={(v) => update((d) => void (d.elements.towns.heightMm = v))}
          color={settings.elements.towns.color}
          onColor={(v) => update((d) => void (d.elements.towns.color = v))}
        />
        <ElementControls
          label={strings.elements.roads}
          enabled={settings.elements.roads.enabled}
          onEnabled={(v) => update((d) => void (d.elements.roads.enabled = v))}
          amountLabel={strings.elements.height}
          amount={settings.elements.roads.heightMm}
          onAmount={(v) => update((d) => void (d.elements.roads.heightMm = v))}
          color={settings.elements.roads.color}
          onColor={(v) => update((d) => void (d.elements.roads.color = v))}
        >
          <SelectField
            label={strings.elements.roadDetail}
            value={settings.elements.roads.detail}
            onChange={(v) => update((d) => void (d.elements.roads.detail = v))}
            options={[
              { value: 'main', label: strings.elements.roadMain },
              { value: 'all', label: strings.elements.roadAll },
            ]}
          />
          <NumberField
            label={strings.elements.roadWidth}
            unit="mm"
            min={0.5}
            max={6}
            step={0.1}
            value={settings.elements.roads.widthMm}
            onChange={(v) => update((d) => void (d.elements.roads.widthMm = v))}
          />
        </ElementControls>
        <ElementControls
          label={strings.elements.water}
          enabled={settings.elements.water.enabled}
          onEnabled={(v) => update((d) => void (d.elements.water.enabled = v))}
          amountLabel={strings.elements.depth}
          amount={settings.elements.water.depthMm}
          onAmount={(v) => update((d) => void (d.elements.water.depthMm = v))}
          color={settings.elements.water.color}
          onColor={(v) => update((d) => void (d.elements.water.color = v))}
        >
          <NumberField
            label={strings.elements.riverWidth}
            unit="mm"
            min={0.5}
            max={6}
            step={0.1}
            value={settings.elements.water.riverWidthMm}
            onChange={(v) => update((d) => void (d.elements.water.riverWidthMm = v))}
          />
        </ElementControls>
        <ElementControls
          label={strings.elements.forest}
          enabled={settings.elements.forest.enabled}
          onEnabled={(v) => update((d) => void (d.elements.forest.enabled = v))}
          amountLabel={strings.elements.height}
          amount={settings.elements.forest.heightMm}
          onAmount={(v) => update((d) => void (d.elements.forest.heightMm = v))}
          color={settings.elements.forest.color}
          onColor={(v) => update((d) => void (d.elements.forest.color = v))}
        />
        <ElementControls
          label={strings.elements.paths}
          enabled={settings.elements.paths.enabled}
          onEnabled={(v) => update((d) => void (d.elements.paths.enabled = v))}
          amountLabel={strings.elements.height}
          amount={settings.elements.paths.heightMm}
          onAmount={(v) => update((d) => void (d.elements.paths.heightMm = v))}
          color={settings.elements.paths.color}
          onColor={(v) => update((d) => void (d.elements.paths.color = v))}
        >
          <NumberField
            label={strings.elements.pathWidth}
            unit="mm"
            min={0.5}
            max={4}
            step={0.1}
            value={settings.elements.paths.widthMm}
            onChange={(v) => update((d) => void (d.elements.paths.widthMm = v))}
          />
          <NumberField
            label={strings.elements.pathCount}
            min={1}
            max={1000}
            step={1}
            value={settings.elements.paths.maxCount}
            onChange={(v) => update((d) => void (d.elements.paths.maxCount = Math.round(v)))}
          />
        </ElementControls>
        {props.elementsInfo && (
          <>
            <p className="hint">{strings.elements.data(props.elementsInfo.zoom, props.elementsInfo.tiles)}</p>
            {settings.elements.paths.enabled && props.elementsInfo.pathsTotal > props.elementsInfo.pathsShown && (
              <p className="hint">{strings.elements.pathsShown(props.elementsInfo.pathsShown, props.elementsInfo.pathsTotal)}</p>
            )}
            {props.elementsInfo.failedTiles > 0 && (
              <p className="warning">
                {props.elementsInfo.failedTiles >= props.elementsInfo.tiles
                  ? strings.elements.allFailed
                  : strings.elements.someFailed(props.elementsInfo.failedTiles, props.elementsInfo.tiles)}
              </p>
            )}
          </>
        )}
        <Advanced>
          <NumberField
            label={strings.elements.maxZoom}
            min={1}
            max={14}
            step={1}
            value={settings.elements.maxZoom}
            onChange={(v) => update((d) => void (d.elements.maxZoom = Math.round(v)))}
          />
          <NumberField
            label={strings.elements.maxTiles}
            min={1}
            max={200}
            step={1}
            value={settings.elements.maxTiles}
            onChange={(v) => update((d) => void (d.elements.maxTiles = Math.round(v)))}
          />
        </Advanced>
      </Section>

      <Section title={strings.nameplate.title}>
        <CheckboxField
          label={strings.nameplate.enabled}
          checked={settings.nameplate.enabled}
          onChange={(v) => update((d) => void (d.nameplate.enabled = v))}
        />
        {settings.nameplate.enabled && (
          <>
            <SelectField
              label={strings.nameplate.placement}
              value={settings.nameplate.placement}
              onChange={(v) => update((d) => void (d.nameplate.placement = v))}
              options={[
                { value: 'start', label: strings.nameplate.placeStart },
                { value: 'front', label: strings.nameplate.placeFront },
              ]}
            />
            <SliderField
              label={strings.nameplate.textSize}
              unit=" mm"
              min={2}
              max={12}
              step={0.5}
              value={settings.nameplate.textSizeMm}
              onChange={(v) => update((d) => void (d.nameplate.textSizeMm = v))}
            />
            {PLATE_VALUE_KEYS.map((key) => (
              <ToggleTextField
                key={key}
                label={strings.nameplate[key]}
                checked={settings.nameplate.show[key]}
                onChecked={(v) => update((d) => void (d.nameplate.show[key] = v))}
                value={settings.nameplate.texts[key] || plateAutomatic[key]}
                onText={(text) => update((d) => void (d.nameplate.texts[key] = text === plateAutomatic[key] ? '' : text))}
                disabled={plateAutomatic[key] === ''}
                note={strings.nameplate.unavailable}
              />
            ))}
            {props.plateWarnings.map((warning) => (
              <p key={warning} className="warning">
                {warning}
              </p>
            ))}
            <Advanced>
              <NumberField
                label={strings.nameplate.slope}
                unit="°"
                min={5}
                max={60}
                step={1}
                value={settings.nameplate.slopeDeg}
                onChange={(v) => update((d) => void (d.nameplate.slopeDeg = v))}
              />
              <NumberField
                label={strings.nameplate.frontEdge}
                unit="mm"
                min={0.4}
                max={5}
                step={0.2}
                value={settings.nameplate.frontEdgeMm}
                onChange={(v) => update((d) => void (d.nameplate.frontEdgeMm = v))}
              />
              {settings.shape.kind === 'circle' && (
                <NumberField
                  label={strings.nameplate.arc}
                  unit="°"
                  min={20}
                  max={180}
                  step={5}
                  value={settings.nameplate.arcDeg}
                  onChange={(v) => update((d) => void (d.nameplate.arcDeg = v))}
                />
              )}
              <NumberField
                label={strings.nameplate.textHeight}
                unit="mm"
                min={0.2}
                max={3}
                step={0.1}
                value={settings.nameplate.textHeightMm}
                onChange={(v) => update((d) => void (d.nameplate.textHeightMm = v))}
              />
              <NumberField
                label={strings.nameplate.embed}
                unit="mm"
                min={0}
                max={2}
                step={0.1}
                value={settings.nameplate.embedMm}
                onChange={(v) => update((d) => void (d.nameplate.embedMm = v))}
              />
              <ColorField
                label={strings.nameplate.color}
                value={settings.nameplate.color}
                onChange={(v) => update((d) => void (d.nameplate.color = v))}
              />
            </Advanced>
          </>
        )}
      </Section>

      <Section title={strings.markers.title}>
        <CheckboxField
          label={strings.markers.enabled}
          checked={settings.markers.enabled}
          onChange={(v) => update((d) => void (d.markers.enabled = v))}
        />
        {settings.markers.enabled && (
          <>
            {props.markersJoined && <p className="hint">{strings.markers.joined}</p>}
            <NumberField
              label={strings.markers.size}
              unit="mm"
              min={1}
              max={10}
              step={0.5}
              value={settings.markers.sizeMm}
              onChange={(v) => update((d) => void (d.markers.sizeMm = v))}
            />
            <NumberField
              label={strings.markers.merge}
              unit="mm"
              min={0}
              max={20}
              step={0.5}
              value={settings.markers.mergeDistanceMm}
              onChange={(v) => update((d) => void (d.markers.mergeDistanceMm = v))}
            />
            <ColorField
              label={strings.markers.startColor}
              value={settings.markers.startColor}
              onChange={(v) => update((d) => void (d.markers.startColor = v))}
            />
            <ColorField
              label={strings.markers.finishColor}
              value={settings.markers.finishColor}
              onChange={(v) => update((d) => void (d.markers.finishColor = v))}
            />
          </>
        )}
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
          {strings.attribution.map}{' '}
          <a href="https://openfreemap.org" target="_blank" rel="noreferrer">
            {strings.attribution.openFreeMap}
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
