import type { ShapeKind } from '../config/defaults'

const HEX_SECTOR = Math.PI / 3
const HEX_APOTHEM_RATIO = Math.cos(Math.PI / 6)

// A hexagon has corners at 0°, 60°, and so on, which gives it flat edges on top and bottom.
export function inscribedRadius(kind: ShapeKind, circumRadius: number): number {
  return kind === 'circle' ? circumRadius : circumRadius * HEX_APOTHEM_RATIO
}

export function shapeRadiusAt(kind: ShapeKind, circumRadius: number, theta: number): number {
  if (kind === 'circle') return circumRadius
  const local = ((theta % HEX_SECTOR) + HEX_SECTOR) % HEX_SECTOR - HEX_SECTOR / 2
  return (circumRadius * HEX_APOTHEM_RATIO) / Math.cos(local)
}

export function shapePerimeter(kind: ShapeKind, circumRadius: number): number {
  return kind === 'circle' ? 2 * Math.PI * circumRadius : 6 * circumRadius
}
