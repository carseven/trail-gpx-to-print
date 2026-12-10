import { XMLParser } from 'fast-xml-parser'
import type { TrackPoint } from './types'

export type GpxKind = 'track' | 'route'

export interface ParsedGpx {
  name?: string
  kind: GpxKind
  points: TrackPoint[]
}

export class GpxError extends Error {}

interface RawPoint {
  '@_lat'?: string
  '@_lon'?: string
  ele?: string
  time?: string
}

interface RawGpx {
  gpx?: {
    metadata?: { name?: string }
    trk?: { name?: string; trkseg?: { trkpt?: RawPoint[] }[] }[]
    rte?: { name?: string; rtept?: RawPoint[] }[]
  }
}

const ARRAY_TAGS = new Set(['trk', 'trkseg', 'trkpt', 'rte', 'rtept'])

const parser = new XMLParser({
  ignoreAttributes: false,
  parseTagValue: false,
  parseAttributeValue: false,
  isArray: (tagName) => ARRAY_TAGS.has(tagName),
})

function toPoint(raw: RawPoint): TrackPoint | undefined {
  if (raw['@_lat'] === undefined || raw['@_lon'] === undefined) return undefined
  const lat = Number(raw['@_lat'])
  const lon = Number(raw['@_lon'])
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return undefined
  }
  const point: TrackPoint = { lat, lon }
  const ele = raw.ele === undefined ? NaN : Number(raw.ele)
  if (Number.isFinite(ele)) point.ele = ele
  const timeMs = raw.time === undefined ? NaN : Date.parse(raw.time)
  if (Number.isFinite(timeMs)) point.timeMs = timeMs
  return point
}

// Follows every recorded point of every track segment in order. Route points are a fallback only.
export function parseGpx(xml: string): ParsedGpx {
  let doc: RawGpx
  try {
    doc = parser.parse(xml) as RawGpx
  } catch {
    throw new GpxError('The file is not valid XML.')
  }
  const gpx = doc.gpx
  if (!gpx) throw new GpxError('The file is not a GPX file.')

  const trackPoints = (gpx.trk ?? [])
    .flatMap((trk) => trk.trkseg ?? [])
    .flatMap((seg) => seg.trkpt ?? [])
    .map(toPoint)
    .filter((p): p is TrackPoint => p !== undefined)

  const routePoints = (gpx.rte ?? [])
    .flatMap((rte) => rte.rtept ?? [])
    .map(toPoint)
    .filter((p): p is TrackPoint => p !== undefined)

  const kind: GpxKind = trackPoints.length >= 2 ? 'track' : 'route'
  const points = kind === 'track' ? trackPoints : routePoints
  if (points.length < 2) throw new GpxError('The file has no track or route with at least two points.')

  const rawName = gpx.trk?.[0]?.name ?? gpx.rte?.[0]?.name ?? gpx.metadata?.name
  const name = typeof rawName === 'string' && rawName.trim() ? rawName.trim() : undefined
  return { name, kind, points }
}
