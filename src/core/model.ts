import type { Settings } from '../config/defaults'
import { analyzeMesh } from './validate'
import type { MapFrame } from './frame'
import { buildMarkers } from './markers'
import { buildTerrainMesh, buildTrailMesh, createSurfaceSampler, terrainLayout, topVertexCount } from './mesh'
import {
  buildPlateMesh,
  buildPlateText,
  layoutPlate,
  plateGeometry,
  plateRotation,
  type PlateContent,
  type PlateGeometry,
  type PlateLayout,
} from './nameplate'
import { prepareTrailPath, trailStepMm } from './path'
import type { TextFont } from './text'
import type { Body, BodyId, Point2, TriMesh } from './types'

export interface ModelInfo {
  minElevationM: number
  maxElevationM: number
  // The factor that was applied: the automatic or manual value times the Relief multiplier.
  exaggeration: number
  // Relief of the Terrain in print millimetres, after exaggeration.
  reliefMm: number
  sizeMm: { x: number; y: number; z: number }
  trailPoints: number
  // True when the two ends of the Trail met and share one marker.
  markersMerged: boolean
  // Problems with the Nameplate text, such as a Title that had to be shortened.
  warnings: string[]
}

// The result of Single Extruder Mode: the pieces that print one color at a time.
export interface PiecesResult {
  // Which pieces came out separate. A piece that could not be cut stays fused into the map piece.
  trail: boolean
  letters: boolean
  // The letters laid flat for printing, one shell per letter. Null when the letters are not separate.
  flatLetters: TriMesh | null
  warnings: string[]
}

export interface Model {
  bodies: Body[]
  info: ModelInfo
  // Set when the Model was cut into pieces. The bodies are then the map piece, the Trail strip, and the letters.
  pieces?: PiecesResult
}

// What the Nameplate needs to write text: the words, and the font that draws them.
export interface PlateInput {
  content: PlateContent
  font: TextFont
}

// What Single Extruder Mode needs beyond the finished bodies. It stays in the worker.
export interface PieceContext {
  path: Point2[]
  // The Trail path was prepared for a ridge this wide, so a wider cutout around it stays free of folds.
  pathWidthMm: number
  heightSmoothing: number
  surfaceZ: (x: number, y: number) => number
  plate: { font: TextFont; layout: PlateLayout; geometry: PlateGeometry } | null
}

export interface ModelParts {
  model: Model
  context: PieceContext
}

function boundsOf(meshes: TriMesh[]): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const { positions } of meshes) {
    for (let i = 0; i < positions.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = positions[i + k]!
        if (v < min[k]!) min[k] = v
        if (v > max[k]!) max[k] = v
      }
    }
  }
  return { min, max }
}

export function buildModel(
  frame: MapFrame,
  elevationAt: (lon: number, lat: number) => number,
  settings: Settings,
  plate?: PlateInput,
): Model {
  return buildModelParts(frame, elevationAt, settings, plate).model
}

// Builds the Model and keeps what Single Extruder Mode needs to cut it into pieces afterwards.
export function buildModelParts(
  frame: MapFrame,
  elevationAt: (lon: number, lat: number) => number,
  settings: Settings,
  plate?: PlateInput,
): ModelParts {
  const layout = terrainLayout(frame.kind, frame.circumRadiusMm, settings.mesh.resolutionMm)
  const count = topVertexCount(layout)

  const elevations = new Float32Array(count)
  let minE = Infinity
  let maxE = -Infinity
  for (let v = 0; v < count; v++) {
    const { lon, lat } = frame.lonLatAt(layout.xy[v * 2]!, layout.xy[v * 2 + 1]!)
    const e = elevationAt(lon, lat)
    elevations[v] = e
    if (e < minE) minE = e
    if (e > maxE) maxE = e
  }

  const { terrain, base, trail, nameplate, markers } = settings
  const reliefAt1x = (maxE - minE) * frame.scaleMmPerM
  const baseExaggeration =
    terrain.exaggeration === 'auto'
      ? reliefAt1x <= 0
        ? 1
        : Math.max(terrain.autoMin, Math.min(terrain.autoMax, terrain.autoReliefMm / reliefAt1x))
      : terrain.exaggeration
  const exaggeration = baseExaggeration * terrain.reliefMultiplier
  const zScale = frame.scaleMmPerM * exaggeration
  const topZ = new Float32Array(count)
  for (let v = 0; v < count; v++) topZ[v] = base.thicknessMm + (elevations[v]! - minE) * zScale

  const terrainMesh = buildTerrainMesh(layout, topZ)
  const surfaceZ = createSurfaceSampler(layout, topZ)

  // A separate Trail strip sits in a groove that is wider than the strip, so the path must stay smooth enough for the groove.
  const { pieces } = settings.export
  const pathWidthMm = settings.export.mode === 'separate-pieces' && pieces.trail ? trail.widthMm + 2 * pieces.gapMm : trail.widthMm
  const step = trailStepMm(pathWidthMm)
  const path = prepareTrailPath(frame.trailMm, {
    toleranceMm: trail.simplifyToleranceMm,
    smoothingMm: trail.smoothingMm,
    widthMm: pathWidthMm,
    stepMm: step,
  })
  const trailMesh = buildTrailMesh({
    path,
    widthMm: trail.widthMm,
    heightMm: trail.heightMm,
    embedMm: trail.embedMm,
    heightSmoothing: trail.smoothingMm / step,
    surfaceZ,
  })

  const meshes: [BodyId, TriMesh][] = [
    ['terrain', terrainMesh],
    ['trail', trailMesh],
  ]
  const warnings: string[] = []
  let plateContext: PieceContext['plate'] = null

  if (nameplate.enabled) {
    const rotation = plateRotation(frame.kind, nameplate.placement, path[0])
    let geometry = plateGeometry(frame.kind, frame.circumRadiusMm, base.thicknessMm, nameplate, rotation)
    const layout = plate ? layoutPlate(plate.font, plate.content, geometry, nameplate) : null
    if (layout) {
      // Auto-fit can flatten the slope, so the plate and its text follow the plate of the layout.
      geometry = layout.geometry
      warnings.push(...layout.warnings)
    }
    meshes.push(['nameplate', buildPlateMesh(geometry)])
    if (plate && layout) {
      const text = buildPlateText(plate.font, layout, geometry, nameplate)
      if (text.indices.length > 0) {
        meshes.push(['text', text])
        plateContext = { font: plate.font, layout, geometry }
      }
    }
  }

  let markersMerged = false
  if (markers.enabled) {
    const result = buildMarkers({ surfaceZ }, path, markers, trail.embedMm)
    if (result) {
      markersMerged = result.merged
      meshes.push(['start', result.start], ['finish', result.finish])
    }
  }

  const bodies: Body[] = meshes.map(([id, mesh]) => ({ id, mesh, watertight: analyzeMesh(mesh).watertight }))
  const { min, max } = boundsOf(meshes.map(([, mesh]) => mesh))
  return {
    model: {
      bodies,
      info: {
        minElevationM: minE,
        maxElevationM: maxE,
        exaggeration,
        reliefMm: (maxE - minE) * zScale,
        sizeMm: { x: max[0]! - min[0]!, y: max[1]! - min[1]!, z: max[2]! - min[2]! },
        trailPoints: path.length,
        markersMerged,
        warnings,
      },
    },
    context: { path, pathWidthMm, heightSmoothing: trail.smoothingMm / step, surfaceZ, plate: plateContext },
  }
}
