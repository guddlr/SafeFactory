import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { PMREMGenerator } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

export default function WorkshopLighting() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const room = new RoomEnvironment()
    const generator = new PMREMGenerator(gl)
    const target = generator.fromScene(room, 0.04)
    const previous = scene.environment, previousIntensity = scene.environmentIntensity
    scene.environment = target.texture
    scene.environmentIntensity = 0.4
    room.dispose(); generator.dispose()
    return () => {
      scene.environment = previous; scene.environmentIntensity = previousIntensity
      target.dispose()
    }
  }, [gl, scene])
  return (
    <>
      <hemisphereLight args={['#e4edf5', '#6c7064', 0.35]} />
      <directionalLight position={[10, 8, 5]} intensity={1.2} color="#fff4df" castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0008} shadow-normalBias={0.04}
        shadow-camera-left={-24} shadow-camera-right={24} shadow-camera-top={25} shadow-camera-bottom={-25}
        shadow-camera-near={0.5} shadow-camera-far={65} />
      <directionalLight position={[-10, 5, -10]} intensity={0.3} color="#d9e7ff" />
    </>
  )
}
