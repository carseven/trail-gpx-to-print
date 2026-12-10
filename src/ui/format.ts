import type { Units } from '../config/defaults'

const FEET_PER_METRE = 3.28084
const METRES_PER_MILE = 1609.344

export function formatDistance(metres: number, units: Units): string {
  return units === 'metric' ? `${(metres / 1000).toFixed(2)} km` : `${(metres / METRES_PER_MILE).toFixed(2)} mi`
}

export function formatElevation(metres: number, units: Units): string {
  return units === 'metric' ? `${Math.round(metres)} m` : `${Math.round(metres * FEET_PER_METRE)} ft`
}

export function formatDuration(seconds: number): string {
  const totalMinutes = Math.round(seconds / 60)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return hours > 0 ? `${hours} h ${String(minutes).padStart(2, '0')} min` : `${minutes} min`
}

export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '-')
}

// Conversion factors between the stored metric values and what the user sees.
export function speedFactor(units: Units): number {
  return units === 'metric' ? 3.6 : 2.23694
}

export function elevationFactor(units: Units): number {
  return units === 'metric' ? 1 : FEET_PER_METRE
}
