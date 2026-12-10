export interface LonLat {
  lon: number
  lat: number
}

export interface TrackPoint extends LonLat {
  ele?: number
  // Milliseconds since the Unix epoch.
  timeMs?: number
}

export interface Point2 {
  x: number
  y: number
}

export interface TriMesh {
  positions: Float32Array
  indices: Uint32Array
}

export type BodyId = 'terrain' | 'trail' | 'nameplate' | 'text' | 'start' | 'finish'

export interface Body {
  id: BodyId
  mesh: TriMesh
  watertight: boolean
  // Element class of every mesh vertex, for the colors of the preview. Only the Terrain has it.
  vertexClass?: Uint8Array
}
