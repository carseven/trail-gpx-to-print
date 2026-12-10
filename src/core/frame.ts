import type { Settings } from '../config/defaults'
import type { Bounds } from './dem'
import { createLocalProjection } from './geo'
import { inscribedRadius } from './shape'
import type { LonLat, Point2, TrackPoint } from './types'

export interface MapFrame {
  kind: Settings['shape']['kind']
  circumRadiusMm: number
  // Millimetres on the print per metre on the ground.
  scaleMmPerM: number
  // The Track in print millimetres, centred on the Shape.
  trailMm: Point2[]
  // Geographic box that covers the whole Shape.
  bounds: Bounds
  lonLatAt(xMm: number, yMm: number): LonLat
  // The inverse of lonLatAt.
  mmAt(lon: number, lat: number): Point2
}

const BOUNDS_MARGIN = 0.03

// Array spreads overflow the call stack on long tracks, so reduce instead.
function range(values: number[]): { min: number; max: number } {
  let min = Infinity
  let max = -Infinity
  for (const v of values) {
    if (v < min) min = v
    if (v > max) max = v
  }
  return { min, max }
}

// Fits the Track inside the Shape. The fit uses the farthest Track point, so no part of the Trail leaves the Shape.
export function planFrame(points: TrackPoint[], shape: Settings['shape']): MapFrame {
  const lonRange = range(points.map((p) => p.lon))
  const latRange = range(points.map((p) => p.lat))
  const origin: LonLat = {
    lon: (lonRange.min + lonRange.max) / 2,
    lat: (latRange.min + latRange.max) / 2,
  }
  const projection = createLocalProjection(origin)
  const theta = (shape.rotationDeg * Math.PI) / 180
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)

  const rotated = points.map((p) => {
    const { x, y } = projection.project(p)
    return { x: x * cos - y * sin, y: x * sin + y * cos }
  })
  const xRange = range(rotated.map((p) => p.x))
  const yRange = range(rotated.map((p) => p.y))
  const cx = (xRange.min + xRange.max) / 2
  const cy = (yRange.min + yRange.max) / 2
  const maxDist = range(rotated.map((p) => Math.hypot(p.x - cx, p.y - cy))).max
  if (maxDist < 1) throw new Error('The track is shorter than one metre.')

  const circumRadiusMm = shape.sizeMm / 2
  const scale = (inscribedRadius(shape.kind, circumRadiusMm) * (1 - shape.paddingRatio)) / maxDist

  const lonLatAt = (xMm: number, yMm: number): LonLat => {
    const rx = xMm / scale + cx
    const ry = yMm / scale + cy
    return projection.unproject(rx * cos + ry * sin, -rx * sin + ry * cos)
  }
  const mmAt = (lon: number, lat: number): Point2 => {
    const p = projection.project({ lon, lat })
    return { x: (p.x * cos - p.y * sin - cx) * scale, y: (p.x * sin + p.y * cos - cy) * scale }
  }

  const corners = [
    lonLatAt(-circumRadiusMm, -circumRadiusMm),
    lonLatAt(circumRadiusMm, -circumRadiusMm),
    lonLatAt(circumRadiusMm, circumRadiusMm),
    lonLatAt(-circumRadiusMm, circumRadiusMm),
  ]
  const lonSpan = range(corners.map((c) => c.lon))
  const latSpan = range(corners.map((c) => c.lat))
  const { min: west, max: east } = lonSpan
  const { min: south, max: north } = latSpan
  const padLon = (east - west) * BOUNDS_MARGIN
  const padLat = (north - south) * BOUNDS_MARGIN

  return {
    kind: shape.kind,
    circumRadiusMm,
    scaleMmPerM: scale,
    trailMm: rotated.map((p) => ({ x: (p.x - cx) * scale, y: (p.y - cy) * scale })),
    bounds: { west: west - padLon, east: east + padLon, south: south - padLat, north: north + padLat },
    lonLatAt,
    mmAt,
  }
}
