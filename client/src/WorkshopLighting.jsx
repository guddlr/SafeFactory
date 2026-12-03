import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { EquirectangularReflectionMapping, PMREMGenerator } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'
import { useQuality } from './quality.js'

const HDRI_URL = '/hdri/factory_1k.hdr' // Poly Haven empty_warehouse_01 (CC0)

// 반사·환경광: 고품질은 실제 공장 HDRI, 저품질은 가벼운 RoomEnvironment.
// HDRI 가 늦게 오더라도 RoomEnvironment 로 먼저 그려 두고 교체한다.
function useWorkshopEnvironment(high) {
  const { gl, scene } = useThree()
  useEffect(() => {
    const generator = new PMREMGenerator(gl)
    const room = new RoomEnvironment()
    let target = generator.fromScene(room, 0.04)
    room.dispose()
    const previous = scene.environment, previousIntensity = scene.environmentIntensity, previousRotation = scene.environmentRotation?.y ?? 0
    scene.environment = target.texture
    scene.environmentIntensity = 0.4
    let alive = true
    if (high) {
      new RGBELoader().load(HDRI_URL, (hdr) => {
        if (!alive) { hdr.dispose(); return }
        hdr.mapping = EquirectangularReflectionMapping
        const next = generator.fromEquirectangular(hdr)
        hdr.dispose()
        target.dispose()
        target = next
        scene.environment = target.texture
        scene.environmentIntensity = 0.55
        if (scene.environmentRotation) scene.environmentRotation.y = 1.2 // 밝은 창 쪽을 햇빛 방향(+x)에 맞춤
      }, undefined, () => { /* HDRI 없으면 RoomEnvironment 유지 */ })
    }
    return () => {
      alive = false
      scene.environment = previous; scene.environmentIntensity = previousIntensity
      if (scene.environmentRotation) scene.environmentRotation.y = previousRotation
      target.dispose(); generator.dispose()
    }
  }, [gl, scene, high])
}

export default function WorkshopLighting() {
  const high = useQuality() === 'high'
  useWorkshopEnvironment(high)
  return (
    <>
      {/* 천장 등 아래의 차가운 실내광 + 바닥에서 튀는 초록빛 반사 */}
      <hemisphereLight args={[high ? '#dde7f2' : '#e4edf5', '#5f685c', high ? 0.28 : 0.35]} />
      {/* +x 쪽 창으로 들어오는 오후 햇빛 (유일한 그림자 광원) */}
      <directionalLight position={[10, 8, 5]} intensity={high ? 1.55 : 1.2} color={high ? '#ffe6c4' : '#fff4df'} castShadow
        shadow-mapSize={high ? [4096, 4096] : [2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.04}
        shadow-radius={high ? 6 : 1} shadow-blurSamples={high ? 16 : 8}
        shadow-camera-left={-24} shadow-camera-right={24} shadow-camera-top={25} shadow-camera-bottom={-25}
        shadow-camera-near={0.5} shadow-camera-far={65} />
      <directionalLight position={[-10, 5, -10]} intensity={high ? 0.22 : 0.3} color="#d9e7ff" />
    </>
  )
}
