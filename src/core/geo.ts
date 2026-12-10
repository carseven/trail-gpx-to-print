import type { LonLat } from './types'

const EARTH_RADIUS_M = 6371008.8
const DEG = Math.PI / 180

export const EQUATOR_CIRCUMFERENCE_M = 40075016.686

export function haversineM(a: LonLat, b: LonLat): number {
  const dLat = (b.lat - a.lat) * DEG
  const dLon = (b.lon - a.lon) * DEG
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

// Equirectangular projection around an origin. Accurate enough for areas of tens of kilometres.
export interface LocalProjection {
  project(p: LonLat): { x: number; y: number }
  unproject(x: number, y: number): LonLat
}

export function createLocalProjection(origin: LonLat): LocalProjection {
  const cosLat = Math.cos(origin.lat * DEG)
  return {
    project: (p) => ({
      x: (p.lon - origin.lon) * DEG * EARTH_RADIUS_M * cosLat,
      y: (p.lat - origin.lat) * DEG * EARTH_RADIUS_M,
    }),
    unproject: (x, y) => ({
      lon: origin.lon + x / (EARTH_RADIUS_M * cosLat) / DEG,
      lat: origin.lat + y / EARTH_RADIUS_M / DEG,
    }),
  }
}
