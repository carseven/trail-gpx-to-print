// Single source of truth for every default. The UI must expose each value as an editable setting.

export type ShapeKind = 'circle' | 'hexagon'
export type TimeMode = 'moving' | 'elapsed'
export type ExportMode = 'single-color' | 'multi-color'
export type Units = 'metric' | 'imperial'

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
  plinth: { heightMm: number }
  terrain: {
    exaggeration: 'auto' | number
    autoReliefMm: number
    autoMin: number
    autoMax: number
    // Lowest Terrain point stays this far above the plinth top so recessed water never cuts into the plinth.
    minThicknessMm: number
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
  elements: {
    water: { enabled: boolean; depthMm: number; color: string }
    forest: { enabled: boolean; heightMm: number; color: string }
    roads: { enabled: boolean; heightMm: number; minWidthMm: number; color: string }
  }
  label: {
    enabled: boolean
    style: 'raised' | 'inset'
    depthMm: number
    title: string
    showDistance: boolean
    showElevationGain: boolean
    showElevationLoss: boolean
    showTime: boolean
    color: string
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

export const DEFAULT_SETTINGS: Settings = {
  printer: {
    name: 'Bambu Lab A1',
    bedMm: { x: 256, y: 256, z: 256 },
    nozzleMm: 0.4,
    minLineWidthMm: 0.4,
    maxColors: 4,
  },
  shape: { kind: 'hexagon', sizeMm: 150, rotationDeg: 0, paddingRatio: 0.1 },
  plinth: { heightMm: 8 },
  terrain: {
    exaggeration: 'auto',
    autoReliefMm: 12,
    autoMin: 1,
    autoMax: 5,
    minThicknessMm: 1,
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
  mesh: { resolutionMm: 0.5 },
  elements: {
    water: { enabled: false, depthMm: 0.6, color: '#2F80ED' },
    forest: { enabled: false, heightMm: 0.4, color: '#2E7D32' },
    roads: { enabled: false, heightMm: 0.4, minWidthMm: 1, color: TERRAIN_COLOR },
  },
  label: {
    enabled: false,
    style: 'raised',
    depthMm: 0.6,
    title: '',
    showDistance: true,
    showElevationGain: true,
    showElevationLoss: true,
    showTime: true,
    color: TERRAIN_COLOR,
  },
  stats: {
    timeMode: 'moving',
    movingMinSpeedMps: 0.5,
    elevationSmoothingPoints: 5,
    elevationThresholdM: 3,
  },
  export: { mode: 'single-color', showReferenceColors: true },
  units: 'metric',
}
