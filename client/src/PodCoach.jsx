import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { MathUtils, Vector3 } from 'three'

export default function PodCoach() {
  const { scene } = useGLTF('/models/coaches/pod.glb')
  const pod = useMemo(() => scene.clone(), [scene])
  const target = useMemo(() => new Vector3(), [])
  const body = useRef()
  const initialized = useRef(false)

  useFrame(({ camera, clock }, dt) => {
    const depth = 1.05
    const halfHeight = depth * Math.tan(MathUtils.degToRad(camera.fov / 2))
    const halfWidth = halfHeight * camera.aspect
    const time = clock.elapsedTime
    target.set(Math.min(.68, halfWidth * .69), halfHeight * .12 + .014 * Math.sin(time * 2), -depth)
    target.applyQuaternion(camera.quaternion).add(camera.position)
    const group = body.current
    if (!initialized.current || group.position.distanceToSquared(target) > .16) {
      group.position.copy(target)
      initialized.current = true
    } else {
      group.position.lerp(target, 1 - Math.exp(-14 * dt))
    }
    group.lookAt(camera.position)
    group.rotateY(.2)
    group.rotateZ(.04 * Math.sin(time * 1.5))
    group.scale.setScalar(Math.min(.19, halfWidth * .23))
  })

  return <group ref={body} name="pod-coach" dispose={null}><primitive object={pod} /></group>
}
