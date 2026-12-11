import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { Vector3 } from 'three'
import { player } from './playerState.js'
import { createPodSwim } from './podOrbit.js'

export default function PodCoach() {
  const { scene } = useGLTF('/models/coaches/pod.glb')
  const pod = useMemo(() => scene.clone(), [scene])
  const swim = useMemo(() => createPodSwim(), [])
  const offset = useMemo(() => new Vector3(), [])
  const center = useMemo(() => new Vector3(), [])
  const body = useRef()

  useFrame((_, dt) => {
    const group = body.current
    group.visible = !!player.eye
    if (!group.visible) return
    center.fromArray(player.feet)
    center.y += 1.24
    group.scale.setScalar(player.view === 'third' ? .12 : .24)
    group.position.copy(center).add(swim(dt, offset))
    group.lookAt(center)
  })

  return <group ref={body} name="pod-coach" dispose={null}><primitive object={pod} /></group>
}
