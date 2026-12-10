import type { Settings } from '../config/defaults'
import { analyzeMesh } from './validate'
import type { MapFrame } from './frame'
import { buildTerrainMesh, buildTrailMesh, createSurfaceSampler, terrainLayout, topVertexCount } from './mesh'
import { prepareTrailPath, trailStepMm } from './path'
import type { Body, TriMesh } from './types'

export interface ModelInfo {
  minElevationM: number
  maxElevationM: number
  exaggeration: number
  // Relief of the Terrain in print millimetres, after exaggeration.
  reliefMm: number
  sizeMm: { x: number; y: number; z: number }
  trailPoints: number
}

export interface Model {
  bodies: Body[]
  info: ModelInfo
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

  const { terrain, plinth, trail } = settings
  const reliefAt1x = (maxE - minE) * frame.scaleMmPerM
  const exaggeration =
    terrain.exaggeration === 'auto'
      ? reliefAt1x <= 0
        ? 1
        : Math.max(terrain.autoMin, Math.min(terrain.autoMax, terrain.autoReliefMm / reliefAt1x))
      : terrain.exaggeration
  const zScale = frame.scaleMmPerM * exaggeration
  const baseZ = plinth.heightMm + terrain.minThicknessMm
  const topZ = new Float32Array(count)
  for (let v = 0; v < count; v++) topZ[v] = baseZ + (elevations[v]! - minE) * zScale

  const terrainMesh = buildTerrainMesh(layout, topZ)
  const surfaceZ = createSurfaceSampler(layout, topZ)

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
  })

  const bodies: Body[] = [
    { id: 'terrain', mesh: terrainMesh, watertight: analyzeMesh(terrainMesh).watertight },
    { id: 'trail', mesh: trailMesh, watertight: analyzeMesh(trailMesh).watertight },
  ]
  const { min, max } = boundsOf([terrainMesh, trailMesh])
  return {
    bodies,
    info: {
      minElevationM: minE,
      maxElevationM: maxE,
      exaggeration,
      reliefMm: (maxE - minE) * zScale,
      sizeMm: { x: max[0]! - min[0]!, y: max[1]! - min[1]!, z: max[2]! - min[2]! },
      trailPoints: path.length,
    },
  }
}
