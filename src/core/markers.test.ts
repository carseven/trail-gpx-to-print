import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../config/defaults'
import { buildMarkers, domeMesh, pillarMesh, revolve, ringMesh } from './markers'
import { analyzeMesh } from './validate'

const slope = { surfaceZ: (x: number, y: number) => 10 + 0.2 * x + 0.1 * y }
const flat = { surfaceZ: () => 10 }
const options = DEFAULT_SETTINGS.markers

function zRange(mesh: { positions: Float32Array }) {
  let low = Infinity
  let high = -Infinity
  for (let i = 2; i < mesh.positions.length; i += 3) {
    low = Math.min(low, mesh.positions[i]!)
    high = Math.max(high, mesh.positions[i]!)
  }
  return { low, high }
}

describe('revolve', () => {
  it('builds a closed solid with positive volume from an axis-to-axis profile', () => {
    const mesh = revolve(
      [
        [0, 0],
        [1, 0],
        [1, 2],
        [0, 2],
      ],
      0,
      0,
      false,
    )
    const analysis = analyzeMesh(mesh)
    expect(analysis.watertight).toBe(true)
    // A 28-sided prism of radius 1 and height 2.
    expect(analysis.volume).toBeCloseTo(2 * 0.5 * 28 * Math.sin((2 * Math.PI) / 28), 4)
  })

  it('builds a closed ring from a closed profile', () => {
    const mesh = revolve(
      [
        [2, 0],
        [3, 0],
        [3, 1],
        [2, 1],
      ],
      0,
      0,
      true,
    )
    const analysis = analyzeMesh(mesh)
    expect(analysis.watertight).toBe(true)
    expect(analysis.volume).toBeGreaterThan(0)
  })
})

describe('markers', () => {
  it('builds closed shapes that sink into a sloping Terrain and rise above it', () => {
    for (const mesh of [domeMesh(slope, { x: 5, y: 5 }, 3, 0.3), pillarMesh(slope, { x: 5, y: 5 }, 3, 0.3)]) {
      expect(analyzeMesh(mesh).watertight).toBe(true)
      expect(analyzeMesh(mesh).volume).toBeGreaterThan(0)
      const surfaceAtCentre = slope.surfaceZ(5, 5)
      expect(zRange(mesh).low).toBeLessThan(surfaceAtCentre - 0.3)
    }
    expect(zRange(domeMesh(flat, { x: 0, y: 0 }, 3, 0.3)).high).toBeCloseTo(11.5, 5)
    expect(zRange(pillarMesh(flat, { x: 0, y: 0 }, 3, 0.3)).high).toBeCloseTo(13, 5)
  })

  it('builds a closed ring that does not touch its pillar', () => {
    const ring = ringMesh(flat, { x: 0, y: 0 }, 3, 0.3)
    expect(analyzeMesh(ring).watertight).toBe(true)
    let nearest = Infinity
    for (let i = 0; i < ring.positions.length; i += 3) nearest = Math.min(nearest, Math.hypot(ring.positions[i]!, ring.positions[i + 1]!))
    expect(nearest).toBeGreaterThanOrEqual(1.5 + 0.5 - 1e-6)
  })

  it('draws a dome and a pillar for separate ends', () => {
    const result = buildMarkers(flat, [{ x: 0, y: 0 }, { x: 20, y: 0 }], options, 0.3)!
    expect(result.merged).toBe(false)
    expect(zRange(result.start).high).toBeCloseTo(11.5, 5)
    expect(zRange(result.finish).high).toBeCloseTo(13, 5)
  })

  it('merges ends that meet into one pillar with a ring', () => {
    const result = buildMarkers(flat, [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 1, y: 0.5 }], options, 0.3)!
    expect(result.merged).toBe(true)
    expect(zRange(result.finish).high).toBeCloseTo(13, 5)
    expect(zRange(result.start).high).toBeCloseTo(10.8, 5)
    expect(analyzeMesh(result.start).watertight).toBe(true)
    expect(analyzeMesh(result.finish).watertight).toBe(true)
  })

  it('makes no marker for a single point', () => {
    expect(buildMarkers(flat, [{ x: 0, y: 0 }], options, 0.3)).toBeNull()
  })
})
