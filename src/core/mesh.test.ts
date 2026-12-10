import { describe, expect, it } from 'vitest'
import {
  buildTerrainMesh,
  buildTrailMesh,
  createSurfaceSampler,
  terrainLayout,
  topVertexCount,
} from './mesh'
import { resamplePath } from './path'
import { inscribedRadius, shapeRadiusAt } from './shape'
import { analyzeMesh } from './validate'

const slopeZ = (x: number, y: number) => 10 + 0.05 * x + 0.03 * y

function terrainFor(kind: 'circle' | 'hexagon', radius = 20, resolution = 2) {
  const layout = terrainLayout(kind, radius, resolution)
  const topZ = new Float32Array(topVertexCount(layout))
  for (let v = 0; v < topZ.length; v++) topZ[v] = slopeZ(layout.xy[v * 2]!, layout.xy[v * 2 + 1]!)
  return { layout, topZ, mesh: buildTerrainMesh(layout, topZ) }
}

describe('shape', () => {
  it('places hexagon corners on the circumradius and edge midpoints on the apothem', () => {
    expect(shapeRadiusAt('hexagon', 10, 0)).toBeCloseTo(10)
    expect(shapeRadiusAt('hexagon', 10, Math.PI / 3)).toBeCloseTo(10)
    expect(shapeRadiusAt('hexagon', 10, Math.PI / 6)).toBeCloseTo(inscribedRadius('hexagon', 10))
  })
})

describe('buildTerrainMesh', () => {
  it.each(['circle', 'hexagon'] as const)('builds a closed, outward-facing %s solid', (kind) => {
    const { mesh } = terrainFor(kind)
    const analysis = analyzeMesh(mesh)
    expect(analysis.watertight).toBe(true)
    expect(analysis.volume).toBeGreaterThan(0)
  })

  it('has a vertex on every hexagon corner', () => {
    const { layout } = terrainFor('hexagon', 20, 3)
    const outer = (j: number) => 1 + (layout.rings - 1) * layout.sectors + j
    const corner = outer(0)
    expect(layout.xy[corner * 2]).toBeCloseTo(20)
    expect(layout.xy[corner * 2 + 1]).toBeCloseTo(0)
    const second = outer(layout.sectors / 6)
    expect(layout.xy[second * 2]).toBeCloseTo(10, 4)
    expect(layout.xy[second * 2 + 1]).toBeCloseTo(Math.sqrt(300), 4)
  })
})

describe('createSurfaceSampler', () => {
  it('reproduces vertex heights and follows a plane between vertices', () => {
    const { layout, topZ } = terrainFor('circle')
    const sample = createSurfaceSampler(layout, topZ)
    const v = 1 + 4 * layout.sectors + 7
    expect(sample(layout.xy[v * 2]!, layout.xy[v * 2 + 1]!)).toBeCloseTo(topZ[v]!, 3)
    for (const [x, y] of [
      [3.3, 4.1],
      [-7.7, 2.2],
      [10, -9],
    ] as const) {
      expect(sample(x, y)).toBeCloseTo(slopeZ(x, y), 1)
    }
  })
})

describe('buildTrailMesh', () => {
  const path = resamplePath(
    [
      { x: -10, y: -5 },
      { x: 0, y: 0 },
      { x: 10, y: -5 },
      { x: 12, y: 6 },
    ],
    0.5,
  )

  it('builds a closed ridge that rises above the surface', () => {
    const mesh = buildTrailMesh({ path, widthMm: 1.2, heightMm: 0.8, embedMm: 0.3, heightSmoothing: 0, surfaceZ: slopeZ })
    const analysis = analyzeMesh(mesh)
    expect(analysis.watertight).toBe(true)
    expect(analysis.volume).toBeGreaterThan(0)
    const zs = Array.from({ length: mesh.positions.length / 3 }, (_, i) => mesh.positions[i * 3 + 2]!)
    const surface = slopeZ(0, 0)
    expect(Math.max(...zs)).toBeGreaterThan(surface + 0.7)
    expect(Math.min(...zs)).toBeLessThan(surface - 0.2)
  })

  it('smooths the ridge height along the path without leaving the surface', () => {
    const bumpy = (x: number, y: number) => slopeZ(x, y) + (Math.sin(x * 9) > 0 ? 0.6 : -0.6)
    const topRange = (smoothing: number) => {
      const mesh = buildTrailMesh({ path, widthMm: 1.2, heightMm: 0.8, embedMm: 0.3, heightSmoothing: smoothing, surfaceZ: bumpy })
      let steepest = 0
      for (let i = 1; i < path.length; i++) {
        const before = mesh.positions[((i - 1) * 4 + 2) * 3 + 2]!
        const after = mesh.positions[(i * 4 + 2) * 3 + 2]!
        steepest = Math.max(steepest, Math.abs(after - before))
      }
      return { steepest, watertight: analyzeMesh(mesh).watertight }
    }
    const rough = topRange(0)
    const smooth = topRange(4)
    expect(smooth.steepest).toBeLessThan(rough.steepest / 2)
    expect(smooth.watertight).toBe(true)
  })
})
