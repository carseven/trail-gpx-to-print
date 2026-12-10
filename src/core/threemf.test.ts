import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { encode3mf, layoutOnBed } from './threemf'
import type { TriMesh } from './types'

// A box from (x0, y0, z0) to (x1, y1, z1) with outward faces.
function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): TriMesh {
  const positions = Float32Array.from([x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1])
  const indices = Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7])
  return { positions, indices }
}

const bed = { x: 256, y: 256 }

function placedBox(mesh: TriMesh, at: { x: number; y: number; z: number }) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const p = [mesh.positions[i]! + at.x, mesh.positions[i + 1]! + at.y, mesh.positions[i + 2]! + at.z]
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k]!, p[k]!)
      max[k] = Math.max(max[k]!, p[k]!)
    }
  }
  return { min, max }
}

describe('layoutOnBed', () => {
  const meshes = [box(-75, -65, 0, 75, 65, 22), box(-40, -30, 3, 60, 40, 15), box(10, 10, 5, 40, 20, 8)]
  const placements = layoutOnBed(meshes, bed)
  const boxes = meshes.map((m, i) => placedBox(m, placements[i]!))

  it('puts the lowest point of every piece on the bed', () => {
    for (const b of boxes) expect(b.min[2]).toBeCloseTo(0, 6)
  })

  it('keeps the pieces apart and inside the bed when they fit, and centres the group', () => {
    for (const b of boxes) {
      expect(b.min[0]).toBeGreaterThanOrEqual(0)
      expect(b.max[0]).toBeLessThanOrEqual(bed.x)
      expect(b.min[1]).toBeGreaterThanOrEqual(0)
      expect(b.max[1]).toBeLessThanOrEqual(bed.y)
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!
        const b = boxes[j]!
        const apart = a.max[0]! < b.min[0]! || b.max[0]! < a.min[0]! || a.max[1]! < b.min[1]! || b.max[1]! < a.min[1]!
        expect(apart).toBe(true)
      }
    }
    const left = Math.min(...boxes.map((b) => b.min[0]!))
    const right = Math.max(...boxes.map((b) => b.max[0]!))
    expect(left + right).toBeCloseTo(bed.x, 3)
  })

  it('starts a new row when the next piece does not fit beside the others', () => {
    const wide = [box(0, 0, 0, 150, 20, 5), box(0, 0, 0, 150, 20, 5)]
    const [first, second] = layoutOnBed(wide, bed)
    expect(second!.y).toBeGreaterThan(first!.y + 20)
  })
})

describe('encode3mf', () => {
  const pieces = [
    { name: 'Map', color: '#9e9e9e', mesh: box(0, 0, 0, 10, 10, 5) },
    { name: 'Trail & strip', color: '#FC4C02', mesh: box(0, 0, 0, 20, 2, 1) },
  ]
  const placements = [{ x: 5, y: 6, z: 0 }, { x: 30, y: 6, z: 0.5 }]
  const files = unzipSync(encode3mf(pieces, placements, 'Valldigna <extreme>'))
  const model = strFromU8(files['3D/3dmodel.model']!)

  it('writes the three files of a 3MF package', () => {
    expect(Object.keys(files).sort()).toEqual(['3D/3dmodel.model', '[Content_Types].xml', '_rels/.rels'])
    expect(strFromU8(files['[Content_Types].xml']!)).toContain('3dmanufacturing-3dmodel+xml')
  })

  it('writes one named, colored object per piece with all its triangles', () => {
    expect(model).toContain('unit="millimeter"')
    expect(model.match(/<object /g)).toHaveLength(2)
    expect(model.match(/<vertex /g)).toHaveLength(16)
    expect(model.match(/<triangle /g)).toHaveLength(24)
    expect(model).toContain('name="Trail &amp; strip"')
    expect(model).toContain('displaycolor="#FC4C02FF"')
    expect(model).toContain('Valldigna &lt;extreme&gt;')
  })

  it('places each object with a transform', () => {
    expect(model).toContain('<item objectid="2" transform="1 0 0 0 1 0 0 0 1 5.000 6.000 0.000"/>')
    expect(model).toContain('<item objectid="3" transform="1 0 0 0 1 0 0 0 1 30.000 6.000 0.500"/>')
  })
})
