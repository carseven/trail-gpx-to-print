import type { Manifold, ManifoldToplevel } from 'manifold-3d'
import type { TriMesh } from './types'

export type Wasm = ManifoldToplevel

let loaded: Promise<Wasm> | null = null

// The geometry engine is a 600 KB WebAssembly file. It loads on first use, so a Model without separate pieces never downloads it.
// In the browser the caller gives the URL of the file. Under Node the default location works.
export function loadManifold(wasmUrl?: string): Promise<Wasm> {
  loaded ??= import('manifold-3d')
    .then(async ({ default: Module }) => {
      const wasm = await Module(wasmUrl ? { locateFile: () => wasmUrl } : undefined)
      wasm.setup()
      return wasm
    })
    .catch((error: unknown) => {
      loaded = null
      throw error
    })
  return loaded
}

// Throws when the mesh is not a closed solid with outward faces.
export function toManifold(wasm: Wasm, mesh: TriMesh): Manifold {
  return new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: mesh.positions, triVerts: mesh.indices }))
}

export function toMesh(manifold: Manifold): TriMesh {
  const mesh = manifold.getMesh()
  // The arrays belong to the engine, so they are copied before the solid is freed. Extra vertex properties would sit after x, y, z.
  if (mesh.numProp === 3) return { positions: mesh.vertProperties.slice(), indices: mesh.triVerts.slice() }
  const count = mesh.vertProperties.length / mesh.numProp
  const positions = new Float32Array(count * 3)
  for (let v = 0; v < count; v++) {
    positions[v * 3] = mesh.vertProperties[v * mesh.numProp]!
    positions[v * 3 + 1] = mesh.vertProperties[v * mesh.numProp + 1]!
    positions[v * 3 + 2] = mesh.vertProperties[v * mesh.numProp + 2]!
  }
  return { positions, indices: mesh.triVerts.slice() }
}

// Frees the memory of solids that live inside the WebAssembly module. JavaScript does not free it on its own.
export function createScope() {
  const owned: { delete(): void }[] = []
  return {
    track<T extends { delete(): void }>(item: T): T {
      owned.push(item)
      return item
    },
    release() {
      for (const item of owned) item.delete()
      owned.length = 0
    },
  }
}
