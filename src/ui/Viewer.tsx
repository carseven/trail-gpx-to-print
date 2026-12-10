import { OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import { BufferAttribute, BufferGeometry } from 'three'
import type { Body } from '../core/types'

interface ViewerProps {
  bodies: Body[]
  colors: Record<Body['id'], string>
  sizeMm: number
  heightMm: number
}

function BodyMesh({ body, color }: { body: Body; color: string }) {
  const geometry = useMemo(() => {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(body.mesh.positions, 3))
    g.setIndex(new BufferAttribute(body.mesh.indices, 1))
    g.computeVertexNormals()
    return g
  }, [body.mesh])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color={color} roughness={0.85} metalness={0} />
    </mesh>
  )
}

export function Viewer({ bodies, colors, sizeMm, heightMm }: ViewerProps) {
  // Stable objects: a new camera object on every render would reset the camera position the user orbited to.
  const [camera] = useState(() => ({
    up: [0, 0, 1] as [number, number, number],
    position: [0, -sizeMm * 1.5, sizeMm * 1.1] as [number, number, number],
    fov: 35,
    near: 1,
    far: 5000,
  }))
  const target = useMemo<[number, number, number]>(() => [0, 0, heightMm / 3], [heightMm])

  return (
    // The model is Z-up, as slicers expect, so the camera up vector is Z.
    <Canvas camera={camera}>
      <color attach="background" args={['#14181d']} />
      <hemisphereLight args={['#ffffff', '#3a4350', 0.9]} position={[0, 0, 1]} />
      <directionalLight position={[-sizeMm, -sizeMm * 0.6, sizeMm * 1.5]} intensity={2.4} />
      <directionalLight position={[sizeMm, sizeMm, sizeMm * 0.5]} intensity={0.6} />
      {bodies.map((body) => (
        <BodyMesh key={body.id} body={body} color={colors[body.id]} />
      ))}
      <OrbitControls makeDefault target={target} maxPolarAngle={Math.PI * 0.95} />
    </Canvas>
  )
}
