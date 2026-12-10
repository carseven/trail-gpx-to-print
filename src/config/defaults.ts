// Single source of truth for every default. The UI must expose each value as an editable setting.

export type ShapeKind = 'circle' | 'hexagon'
export type TimeMode = 'moving' | 'elapsed'
export type ExportMode = 'single-color' | 'multi-color'
export type Units = 'metric' | 'imperial'
// Main roads are motorways down to tertiary roads. All adds minor and service roads.
export type RoadDetail = 'main' | 'all'

export interface Settings {
  printer: {
    name: string
    bedMm: { x: number; y: number; z: number }
    nozzleMm: number
    minLineWidthMm: number
    // Bodies beyond this count need manual filament changes.
    maxColors: number
  }
  shape: {
    kind: ShapeKind
    // Width across the shape (diameter for a circle, across corners for a hexagon).
    sizeMm: number
    rotationDeg: number
    // Free space around the Track when the Map Area is fitted automatically.
    paddingRatio: number
  }
  // The solid block under the lowest Terrain point. The Nameplate rises to this height.
  base: { thicknessMm: number }
  terrain: {
    exaggeration: 'auto' | number
    autoReliefMm: number
    autoMin: number
    autoMax: number
    // Multiplies the exaggeration from either mode.
    reliefMultiplier: number
    color: string
    // Highest tile zoom to request. The app picks a lower zoom when the print resolution needs less.
    maxZoom: number
    // Upper bound on tiles per Model, which caps memory and download size.
    maxTiles: number
  }
  trail: {
    heightMm: number
    widthMm: number
    // Removes GPS points that lie closer than this to a straight line between their neighbours.
    simplifyToleranceMm: number
    // Rounds the path and the ridge height at print scale. Zero keeps the Track as it is, apart from bends tighter than the ridge.
    smoothingMm: number
    // The ridge sinks this far below the Terrain surface so it fuses with the Terrain in a single-color print.
    embedMm: number
    color: string
  }
  mesh: {
    // Spacing between Terrain mesh vertices. Smaller values give finer detail and larger files.
    resolutionMm: number
  }
  // Real map features, drawn as small height changes on the Terrain. Heights are offsets from the Terrain surface.
  elements: {
    // Highest vector tile zoom to request. The app picks a lower zoom when the area needs more than maxTiles.
    maxZoom: number
    maxTiles: number
    forest: { enabled: boolean; heightMm: number; color: string }
    towns: { enabled: boolean; heightMm: number; color: string }
    water: { enabled: boolean; depthMm: number; riverWidthMm: number; color: string }
    roads: { enabled: boolean; detail: RoadDetail; widthMm: number; heightMm: number; color: string }
    paths: { enabled: boolean; widthMm: number; heightMm: number; maxCount: number; color: string }
  }
  nameplate: {
    enabled: boolean
    // Where the plate goes: on the wall nearest the start of the Track, or always on the front.
    placement: 'start' | 'front'
    // Slope of the plate surface from the bed. The plate meets the Base at the Base thickness.
    slopeDeg: number
    // Thickness of the plate at its front edge.
    frontEdgeMm: number
    // Width of the plate on a circle, as an angle around the front. A hexagon plate fills the front face.
    arcDeg: number
    // Height of the raised letters above the plate.
    textHeightMm: number
    // Capital letter height of the Title. The value rows are STAT_TEXT_SHARE of it. The Title shrinks, then wraps, when it does not fit.
    textSizeMm: number
    // Letters and plate sink this far into the solid below so they fuse in a single-color print.
    embedMm: number
    color: string
    show: { distance: boolean; time: boolean; gain: boolean; loss: boolean; maxElevation: boolean }
    // Edited text per value. An empty string means the app writes the value from the Track.
    texts: { distance: string; time: string; gain: string; loss: string; maxElevation: string }
  }
  markers: {
    enabled: boolean
    // Width of the dome and the pillar.
    sizeMm: number
    // Ends closer than this on the print share one combined marker.
    mergeDistanceMm: number
    startColor: string
    finishColor: string
  }
  stats: {
    timeMode: TimeMode
    // Points slower than this speed do not count as moving time.
    movingMinSpeedMps: number
    elevationSmoothingPoints: number
    // Elevation changes below this value do not count as gain or loss.
    elevationThresholdM: number
  }
  export: {
    mode: ExportMode
    // In single-color mode, preview in element colors as a painting guide. The export stays single-color.
    showReferenceColors: boolean
  }
  units: Units
}

const TERRAIN_COLOR = '#9E9E9E'
// The value rows are this share of the Title size, so one setting scales all the text.
export const STAT_TEXT_SHARE = 0.6
// Black letters read best on the grey plate. Saved settings from before this default keep their color unless it was the old grey.
const NAMEPLATE_TEXT_COLOR = '#111111'
export const OLD_NAMEPLATE_TEXT_COLOR = TERRAIN_COLOR

export const DEFAULT_SETTINGS: Settings = {
  printer: {
    name: 'Bambu Lab A1',
    bedMm: { x: 256, y: 256, z: 256 },
    nozzleMm: 0.4,
    minLineWidthMm: 0.4,
    maxColors: 4,
  },
  shape: { kind: 'hexagon', sizeMm: 150, rotationDeg: 0, paddingRatio: 0.1 },
  base: { thicknessMm: 10 },
  terrain: {
    exaggeration: 'auto',
    autoReliefMm: 12,
    autoMin: 1,
    autoMax: 5,
    reliefMultiplier: 1,
    color: TERRAIN_COLOR,
    maxZoom: 14,
    maxTiles: 16,
  },
  trail: {
    heightMm: 0.8,
    widthMm: 1.2,
    simplifyToleranceMm: 0.1,
    smoothingMm: 0.8,
    embedMm: 0.3,
    color: '#FC4C02',
  },
  mesh: { resolutionMm: 0.3 },
  elements: {
    maxZoom: 14,
    maxTiles: 64,
    forest: { enabled: true, heightMm: 0.3, color: '#2E7D32' },
    towns: { enabled: true, heightMm: 0.8, color: '#D8C3A5' },
    water: { enabled: true, depthMm: 0.6, riverWidthMm: 1.2, color: '#2F80ED' },
    roads: { enabled: true, detail: 'main', widthMm: 1, heightMm: 0.5, color: '#F2F2F2' },
    paths: { enabled: false, widthMm: 0.8, heightMm: 0.4, maxCount: 80, color: '#8D6E63' },
  },
  nameplate: {
    enabled: true,
    placement: 'start',
    slopeDeg: 20,
    frontEdgeMm: 1,
    arcDeg: 60,
    textHeightMm: 0.6,
    textSizeMm: 5,
    embedMm: 0.3,
    color: NAMEPLATE_TEXT_COLOR,
    show: { distance: true, time: true, gain: true, loss: true, maxElevation: true },
    texts: { distance: '', time: '', gain: '', loss: '', maxElevation: '' },
  },
  markers: { enabled: true, sizeMm: 3, mergeDistanceMm: 3, startColor: '#2E9E4F', finishColor: '#D32F2F' },
  stats: {
    timeMode: 'moving',
    movingMinSpeedMps: 0.5,
    elevationSmoothingPoints: 5,
    elevationThresholdM: 3,
  },
  export: { mode: 'single-color', showReferenceColors: true },
  units: 'metric',
}
