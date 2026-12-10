import type { TriMesh } from './types'

export interface MeshAnalysis {
  // Every edge belongs to exactly two faces, one in each direction.
  watertight: boolean
  // Positive when faces point outward.
  volume: number
}

export function analyzeMesh(mesh: TriMesh): MeshAnalysis {
  const { positions, indices } = mesh
  const vertexCount = positions.length / 3
  const directed = new Map<number, number>()
  for (let t = 0; t < indices.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = indices[t + k]!
      const b = indices[t + ((k + 1) % 3)]!
      const key = a * vertexCount + b
      directed.set(key, (directed.get(key) ?? 0) + 1)
    }
  }
  let watertight = indices.length > 0
  for (const [key, count] of directed) {
    if (count !== 1) {
      watertight = false
      break
    }
    const a = Math.floor(key / vertexCount)
    const b = key - a * vertexCount
    if (directed.get(b * vertexCount + a) !== 1) {
      watertight = false
      break
    }
  }

  let volume = 0
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t]! * 3
    const b = indices[t + 1]! * 3
    const c = indices[t + 2]! * 3
    const ax = positions[a]!
    const ay = positions[a + 1]!
    const az = positions[a + 2]!
    const bx = positions[b]!
    const by = positions[b + 1]!
    const bz = positions[b + 2]!
    const cx = positions[c]!
    const cy = positions[c + 1]!
    const cz = positions[c + 2]!
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6
  }
  return { watertight, volume }
}
