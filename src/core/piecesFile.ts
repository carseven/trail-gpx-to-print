import type { Settings } from '../config/defaults'
import type { Model } from './model'
import { encode3mf, layoutOnBed, type ThreeMfPiece } from './threemf'

// The pieces of Single Extruder Mode as one 3MF file. Every piece lies on the bed, ready to print. The letters are laid flat.
// Returns null when the Model was not cut into pieces.
export function buildPiecesFile(model: Model, settings: Settings, title: string): Uint8Array<ArrayBuffer> | null {
  if (!model.pieces) return null
  const meshOf = (id: string) => model.bodies.find((b) => b.id === id)?.mesh
  const pieces: ThreeMfPiece[] = []
  const map = meshOf('terrain')
  if (map) pieces.push({ name: 'Map', color: settings.terrain.color, mesh: map })
  const strip = meshOf('trail')
  if (strip) pieces.push({ name: 'Trail strip', color: settings.trail.color, mesh: strip })
  if (model.pieces.flatLetters) pieces.push({ name: 'Letters', color: settings.nameplate.color, mesh: model.pieces.flatLetters })
  const { x, y } = settings.printer.bedMm
  return encode3mf(pieces, layoutOnBed(pieces.map((p) => p.mesh), { x, y }), title)
}
