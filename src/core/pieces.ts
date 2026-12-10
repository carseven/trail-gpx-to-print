import type { Manifold } from 'manifold-3d'
import type { Settings } from '../config/defaults'
import { createScope, toManifold, toMesh, type Wasm } from './manifold'
import { buildTrailMesh } from './mesh'
import type { Model, ModelParts } from './model'
import { plateLetters, plateSurface, type PlateLetterLine } from './nameplate'
import { extrudePolygons, groupContours, type PolygonWithHoles } from './solid'
import type { Body, BodyId, Point2, TriMesh } from './types'
import { analyzeMesh } from './validate'

// A cutter reaches this far above its piece, so it opens the surface cleanly.
const CUT_ABOVE_MM = 2
// The plate keeps at least this much material under a letter recess, which is two layers.
const MIN_FLOOR_MM = 0.4
// A recess shallower than this holds a letter too weakly.
const MIN_RECESS_MM = 0.4

function concat(meshes: TriMesh[]): TriMesh {
  const positions = new Float32Array(meshes.reduce((sum, m) => sum + m.positions.length, 0))
  const indices = new Uint32Array(meshes.reduce((sum, m) => sum + m.indices.length, 0))
  let vertexOffset = 0
  let positionOffset = 0
  let indexOffset = 0
  for (const mesh of meshes) {
    positions.set(mesh.positions, positionOffset)
    for (let i = 0; i < mesh.indices.length; i++) indices[indexOffset + i] = mesh.indices[i]! + vertexOffset
    vertexOffset += mesh.positions.length / 3
    positionOffset += mesh.positions.length
    indexOffset += mesh.indices.length
  }
  return { positions, indices }
}

// Grows the letter outlines by the fit gap, with round corners. The offset runs in the geometry engine.
function growPolygons(wasm: Wasm, polygons: PolygonWithHoles[], deltaMm: number): PolygonWithHoles[] {
  const contours = polygons.flatMap((p) => [p.outer, ...p.holes]).map((ring) => ring.map((p): [number, number] => [p.x, p.y]))
  const section = new wasm.CrossSection(contours)
  const grown = section.offset(deltaMm, 'Round')
  const rings = grown.toPolygons().map((ring) => ring.map(([x, y]) => ({ x, y })))
  section.delete()
  grown.delete()
  return groupContours(rings)
}

interface LetterPieces {
  // The letters as they sit in their recesses on the plate.
  assembled: TriMesh
  // The recesses to cut out of the plate.
  cutter: TriMesh
  // The letters laid flat for printing, with their bottom on the bed.
  flat: TriMesh
}

// How deep the letter recess can go before it leaves too little plate under the lowest line.
function letterDepth(lines: PlateLetterLine[], plate: NonNullable<ModelParts['context']['plate']>, wantedMm: number, warnings: string[]): number | null {
  const g = plate.geometry
  const lowest = Math.max(...lines.map((l) => l.baselineV))
  const thickness = g.baseThickness - lowest * Math.sin(g.slope)
  const room = (thickness - MIN_FLOOR_MM) * Math.cos(g.slope)
  const depth = Math.min(wantedMm, room)
  if (depth < MIN_RECESS_MM) {
    warnings.push('The plate is too thin under the letters for recesses, so the letters stay part of the map piece.')
    return null
  }
  if (depth < wantedMm - 1e-6) {
    warnings.push(`The plate is thin under the lowest line, so the letter recesses are ${depth.toFixed(1)} mm deep instead of ${wantedMm} mm.`)
  }
  return depth
}

function buildLetterPieces(
  wasm: Wasm,
  lines: PlateLetterLine[],
  plate: NonNullable<ModelParts['context']['plate']>,
  settings: Settings,
  depthMm: number,
): LetterPieces {
  const { gapMm, floorClearanceMm } = settings.export.pieces
  const { textHeightMm } = settings.nameplate
  const pieceBottom = -(depthMm - floorClearanceMm)
  const assembled: TriMesh[] = []
  const cutter: TriMesh[] = []
  const flat: TriMesh[] = []
  for (const line of lines) {
    const place = plateSurface(plate.geometry, line.baselineV)
    assembled.push(extrudePolygons(line.polygons, place, pieceBottom, textHeightMm))
    cutter.push(extrudePolygons(growPolygons(wasm, line.polygons, gapMm), place, -depthMm, CUT_ABOVE_MM))
    // Flat, a line sits at its distance down the slope and its bottom rests on z = 0.
    flat.push(extrudePolygons(line.polygons, (x, y, h) => [x, y - line.baselineV, h - pieceBottom], pieceBottom, textHeightMm))
  }
  return { assembled: concat(assembled), cutter: concat(cutter), flat: concat(flat) }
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

// A cutout must be longer than its strip at both ends, or the strip would have no gap there.
function extendEnds(path: Point2[], by: number): Point2[] {
  const first = path[0]!
  const second = path[1]!
  const last = path[path.length - 1]!
  const before = path[path.length - 2]!
  const unit = (a: Point2, b: Point2) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
    return { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
  }
  const head = unit(second, first)
  const tail = unit(before, last)
  return [{ x: first.x + head.x * by, y: first.y + head.y * by }, ...path, { x: last.x + tail.x * by, y: last.y + tail.y * by }]
}

interface MarkerPiece {
  // The marker with a round foot under it, so the marker and the strip print as one solid.
  solid: Manifold
  // The round cutout in the map piece, wider than the foot by the fit gap.
  cutter: Manifold
}

// A marker is a revolved shape, so its footprint is a circle. The foot reaches down to the floor of the cutout, like the strip.
function buildMarkerPiece(wasm: Wasm, scope: ReturnType<typeof createScope>, marker: Manifold, mesh: TriMesh, settings: Settings): MarkerPiece {
  const { min, max } = boundsOf([mesh])
  const { gapMm, floorClearanceMm, cutDepthMm } = settings.export.pieces
  const { embedMm } = settings.trail
  const depth = Math.max(0.1, cutDepthMm)
  const centre: [number, number] = [(min[0]! + max[0]!) / 2, (min[1]! + max[1]!) / 2]
  const radius = (max[0]! - min[0]!) / 2
  // The marker is sunk by the embed below the lowest Terrain point under it.
  const lowest = min[2]! + embedMm
  const footBottom = lowest - (depth - floorClearanceMm)
  const footTop = min[2]! + Math.max(embedMm, 0.1)
  const foot = scope.track(wasm.Manifold.cylinder(footTop - footBottom, radius, radius, 28).translate(centre[0], centre[1], footBottom))
  const cutBottom = lowest - depth
  const reach = radius + gapMm
  const cutter = scope.track(wasm.Manifold.cylinder(max[2]! + CUT_ABOVE_MM - cutBottom, reach, reach, 56).translate(centre[0], centre[1], cutBottom))
  return { solid: scope.track(wasm.Manifold.union([marker, foot])), cutter }
}

// Single Extruder Mode. The map piece keeps the Terrain and the Nameplate. Each piece that prints on its own leaves a cutout
// in the map piece, wider by the fit gap, and is built to sit in it. The start and finish markers belong to the Trail strip,
// so one glued piece carries the whole Trail. Without a separate strip they stay in the map piece.
export function cutIntoPieces(wasm: Wasm, parts: ModelParts, settings: Settings): Model {
  const { model, context } = parts
  const { pieces } = settings.export
  const warnings: string[] = []
  const scope = createScope()
  const solid = (name: string, mesh: TriMesh): Manifold => {
    try {
      return scope.track(toManifold(wasm, mesh))
    } catch (error) {
      const code = error instanceof Error && 'code' in error ? String((error as { code: unknown }).code) : String(error)
      throw new Error(`The ${name} is not a closed solid, so it cannot be cut into pieces (${code}).`)
    }
  }
  const meshOf = (id: BodyId) => model.bodies.find((b) => b.id === id)?.mesh

  try {
    const terrain = meshOf('terrain')!
    const plate = meshOf('nameplate')
    const text = meshOf('text')
    const ridge = meshOf('trail')!
    const markers = (['start', 'finish'] as const).flatMap((id) => meshOf(id) ?? [])

    const trailSeparate = pieces.trail && context.path.length >= 2
    let letters: LetterPieces | null = null
    if (pieces.letters && text && context.plate) {
      const lines = plateLetters(context.plate.font, context.plate.layout)
      const depth = lines.length > 0 ? letterDepth(lines, context.plate, pieces.cutDepthMm, warnings) : null
      if (depth !== null) letters = buildLetterPieces(wasm, lines, context.plate, settings, depth)
    }

    // Everything that does not print on its own is fused into the map piece.
    const fused = [solid('terrain', terrain)]
    if (plate) fused.push(solid('nameplate', plate))
    if (!trailSeparate) fused.push(solid('trail', ridge))
    if (!letters && text) fused.push(solid('nameplate text', text))
    let base = scope.track(wasm.Manifold.union(fused))

    const cutters: Manifold[] = []
    const markerSolids = markers.map((m, i) => solid(`marker ${i + 1}`, m))
    const stripParts: Manifold[] = []
    let stripMesh: TriMesh | null = null
    if (trailSeparate) {
      const width = settings.trail.widthMm
      const depth = Math.max(0.1, pieces.cutDepthMm)
      const shared = { heightSmoothing: context.heightSmoothing, surfaceZ: context.surfaceZ }
      stripMesh = buildTrailMesh({
        ...shared,
        path: context.path,
        widthMm: width,
        heightMm: settings.trail.heightMm,
        embedMm: Math.max(0.05, depth - pieces.floorClearanceMm),
      })
      cutters.push(
        solid(
          'trail cutout',
          buildTrailMesh({
            ...shared,
            path: extendEnds(context.path, pieces.gapMm),
            widthMm: width + 2 * pieces.gapMm,
            heightMm: settings.trail.heightMm + CUT_ABOVE_MM,
            embedMm: depth,
          }),
        ),
      )
      stripParts.push(solid('trail strip', stripMesh))
      markers.forEach((mesh, i) => {
        const piece = buildMarkerPiece(wasm, scope, markerSolids[i]!, mesh, settings)
        stripParts.push(piece.solid)
        cutters.push(piece.cutter)
      })
    }
    if (letters) cutters.push(solid('letter cutouts', letters.cutter))
    if (cutters.length > 0) base = scope.track(base.subtract(scope.track(wasm.Manifold.union(cutters))))

    if (trailSeparate) {
      stripMesh = toMesh(scope.track(wasm.Manifold.union(stripParts)))
    } else if (markerSolids.length > 0) {
      base = scope.track(wasm.Manifold.union([base, ...markerSolids]))
    }

    const bodies: Body[] = []
    const add = (id: BodyId, mesh: TriMesh) => bodies.push({ id, mesh, watertight: analyzeMesh(mesh).watertight })
    add('terrain', toMesh(base))
    if (stripMesh && stripMesh.indices.length > 0) add('trail', stripMesh)
    if (letters) add('text', letters.assembled)

    const { min, max } = boundsOf(bodies.map((b) => b.mesh))
    return {
      bodies,
      info: { ...model.info, sizeMm: { x: max[0]! - min[0]!, y: max[1]! - min[1]!, z: max[2]! - min[2]! } },
      pieces: {
        trail: bodies.some((b) => b.id === 'trail'),
        letters: letters !== null,
        flatLetters: letters ? letters.flat : null,
        warnings,
      },
    }
  } finally {
    scope.release()
  }
}
