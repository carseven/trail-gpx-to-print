import type { Settings } from '../config/defaults'
import { analyzeMesh } from './validate'
import { CLASS, elementOffsets, type ElementField } from './elements'
import type { MapFrame } from './frame'
import { buildMarkers } from './markers'
import { buildTerrainMesh, buildTrailMesh, createSurfaceSampler, terrainLayout, topVertexCount } from './mesh'
import { buildPlateMesh, buildPlateText, layoutPlate, plateGeometry, plateRotation, type PlateContent } from './nameplate'
import { prepareTrailPath, trailStepMm } from './path'
import type { TextFont } from './text'
import type { Body, BodyId, TriMesh } from './types'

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

export interface Model {
  bodies: Body[]
  info: ModelInfo
}

// What the Nameplate needs to write text: the words, and the font that draws them.
export interface PlateInput {
  content: PlateContent
  font: TextFont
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
  field?: ElementField,
): Model {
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

  // Elements raise or lower the surface. The outer ring stays plain, so the walls of the print are straight.
  // The Trail rides on a copy without the water recess, so it crosses a river as a bridge.
  let vertexClass: Uint8Array | undefined
  let trailTopZ = topZ
  if (field) {
    const offsets = elementOffsets(settings.elements)
    const rim = 1 + (layout.rings - 1) * layout.sectors
    vertexClass = new Uint8Array(count)
    trailTopZ = topZ.slice()
    for (let v = 0; v < rim; v++) {
      const cls = field.classAt(layout.xy[v * 2]!, layout.xy[v * 2 + 1]!)
      const offset = offsets[cls]!
      vertexClass[v] = cls
      topZ[v] = topZ[v]! + offset
      if (cls !== CLASS.water) trailTopZ[v] = trailTopZ[v]! + offset
    }
  }

  const terrainMesh = buildTerrainMesh(layout, topZ)
  const surfaceZ = createSurfaceSampler(layout, trailTopZ)
  const floorZ = trailTopZ === topZ ? surfaceZ : createSurfaceSampler(layout, topZ)

  const step = trailStepMm(trail.widthMm)
  const path = prepareTrailPath(frame.trailMm, {
    toleranceMm: trail.simplifyToleranceMm,
    smoothingMm: trail.smoothingMm,
    widthMm: trail.widthMm,
    stepMm: step,
  })
  const trailMesh = buildTrailMesh({
    path,
    widthMm: trail.widthMm,
    heightMm: trail.heightMm,
    embedMm: trail.embedMm,
    heightSmoothing: trail.smoothingMm / step,
    surfaceZ,
    floorZ,
  })

  const meshes: [BodyId, TriMesh][] = [
    ['terrain', terrainMesh],
    ['trail', trailMesh],
  ]
  const warnings: string[] = []

  if (nameplate.enabled) {
    const rotation = plateRotation(frame.kind, nameplate.placement, path[0])
    const geometry = plateGeometry(frame.kind, frame.circumRadiusMm, base.thicknessMm, nameplate, rotation)
    meshes.push(['nameplate', buildPlateMesh(geometry)])
    if (plate) {
      const layout = layoutPlate(plate.font, plate.content, geometry, nameplate)
      warnings.push(...layout.warnings)
      const text = buildPlateText(plate.font, layout, geometry, nameplate)
      if (text.indices.length > 0) meshes.push(['text', text])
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
  if (vertexClass) {
    // The mesh has more vertices than the top surface: the bottom ring and the bottom centre follow it, and stay plain.
    const all = new Uint8Array(terrainMesh.positions.length / 3)
    all.set(vertexClass)
    bodies[0]!.vertexClass = all
  }
  const { min, max } = boundsOf(meshes.map(([, mesh]) => mesh))
  return {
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
  }
}
