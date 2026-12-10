import type { TriMesh } from './types'

const HEADER_BYTES = 80
const TRIANGLE_BYTES = 50

// Binary STL in millimetres. Several meshes merge into one file.
export function encodeStl(meshes: TriMesh[]): ArrayBuffer {
  const triangles = meshes.reduce((sum, m) => sum + m.indices.length / 3, 0)
  const buffer = new ArrayBuffer(HEADER_BYTES + 4 + triangles * TRIANGLE_BYTES)
  const view = new DataView(buffer)
  new TextEncoder().encodeInto('trail-gpx-to-print', new Uint8Array(buffer, 0, HEADER_BYTES))
  view.setUint32(HEADER_BYTES, triangles, true)

  let offset = HEADER_BYTES + 4
  for (const { positions, indices } of meshes) {
    for (let t = 0; t < indices.length; t += 3) {
      const a = indices[t]! * 3
      const b = indices[t + 1]! * 3
      const c = indices[t + 2]! * 3
      const ux = positions[b]! - positions[a]!
      const uy = positions[b + 1]! - positions[a + 1]!
      const uz = positions[b + 2]! - positions[a + 2]!
      const vx = positions[c]! - positions[a]!
      const vy = positions[c + 1]! - positions[a + 1]!
      const vz = positions[c + 2]! - positions[a + 2]!
      let nx = uy * vz - uz * vy
      let ny = uz * vx - ux * vz
      let nz = ux * vy - uy * vx
      const len = Math.hypot(nx, ny, nz) || 1
      nx /= len
      ny /= len
      nz /= len
      view.setFloat32(offset, nx, true)
      view.setFloat32(offset + 4, ny, true)
      view.setFloat32(offset + 8, nz, true)
      let o = offset + 12
      for (const v of [a, b, c]) {
        view.setFloat32(o, positions[v]!, true)
        view.setFloat32(o + 4, positions[v + 1]!, true)
        view.setFloat32(o + 8, positions[v + 2]!, true)
        o += 12
      }
      view.setUint16(o, 0, true)
      offset += TRIANGLE_BYTES
    }
  }
  return buffer
}
