import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { EquirectangularReflectionMapping, Object3D, PMREMGenerator, Vector3 } from 'three'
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

// 햇빛 그림자: 공장 전체(±24 m) 대신 카메라가 보는 곳 주변(±15 m)만 그림자 맵에 그린다.
//  → 범위 밖 물체는 그림자 패스에서 빠지고(가장 무거운 패스), 같은 2048 맵을 좁게 쓰니 가까운 그림자는 더 선명하다.
//  그림자 맵 한 칸 단위로 위치를 맞춰서 카메라가 움직여도 그림자 가장자리가 지글거리지 않는다.
const SUN_DIR = new Vector3(10, 8, 5).normalize() // 대상 → 해 방향 (Atmosphere 의 빛줄기와 같은 방향)
const SUN_DIST = 30
const SHADOW_HALF = 15 // m
const SHADOW_MAP = 2048
const TEXEL = (SHADOW_HALF * 2) / SHADOW_MAP
// 그림자 카메라(lookAt, up=+y)의 가로·세로 축
const AXIS_X = new Vector3(0, 1, 0).cross(SUN_DIR).normalize()
const AXIS_Y = SUN_DIR.clone().cross(AXIS_X).normalize()
const _fwd = new Vector3(), _focus = new Vector3(), _snapped = new Vector3()

const RECORDING = typeof location !== 'undefined' && new URLSearchParams(location.search).has('record')
const _scale = new Vector3()
function dropTinyCasters(scene) {
  scene.traverse((o) => {
    if (!o.isMesh || !o.castShadow || o.isSkinnedMesh || o.isInstancedMesh) return
    const g = o.geometry
    if (!g.boundingSphere) g.computeBoundingSphere()
    o.getWorldScale(_scale)
    if (g.boundingSphere.radius * Math.max(_scale.x, _scale.y, _scale.z) < 0.12) o.castShadow = false
  })
}

function FollowSun({ high }) {
  const light = useRef()
  const target = useMemo(() => new Object3D(), [])
  const last = useRef(new Vector3(NaN, NaN, NaN))
  const tick = useRef({ frame: 0, sweep: 0 })
  useFrame(({ camera, scene }, dt) => {
    const l = light.current
    if (!l) return
    // 성능: 그림자 맵(가장 무거운 패스)은 두 프레임에 한 번만 다시 그린다. 그림자 범위가 옮겨 가면 바로 다시 그린다.
    // 컷신 녹화 중에는 매 프레임 그린다.
    const k = tick.current
    l.shadow.autoUpdate = false
    l.shadow.needsUpdate = RECORDING || (++k.frame & 1) === 0
    // 12 cm 보다 작은 물체(볼트·라벨·손잡이 등)는 그림자를 드리우지 않게 한다: 2048 맵에서 그림자가 1~2칸이라 보이지 않는다
    k.sweep -= dt
    if (k.sweep <= 0) { k.sweep = 2; dropTinyCasters(scene) }
    camera.getWorldDirection(_fwd); _fwd.y = 0
    if (_fwd.lengthSq() < 1e-6) _fwd.set(0, 0, -1)
    _focus.copy(camera.position).addScaledVector(_fwd.normalize(), 8); _focus.y = 0
    const x = Math.round(_focus.dot(AXIS_X) / TEXEL) * TEXEL
    const y = Math.round(_focus.dot(AXIS_Y) / TEXEL) * TEXEL
    _snapped.copy(AXIS_X).multiplyScalar(x).addScaledVector(AXIS_Y, y).addScaledVector(SUN_DIR, _focus.dot(SUN_DIR))
    if (_snapped.equals(last.current)) return
    last.current.copy(_snapped); l.shadow.needsUpdate = true
    target.position.copy(_snapped); target.updateMatrixWorld()
    l.position.copy(_snapped).addScaledVector(SUN_DIR, SUN_DIST)
  })
  return (
    <>
      <primitive object={target} />
      {/* +x 쪽 창으로 들어오는 오후 햇빛 (유일한 그림자 광원) */}
      <directionalLight ref={light} target={target} position={SUN_DIR.clone().multiplyScalar(SUN_DIST).toArray()}
        intensity={high ? 1.55 : 1.2} color={high ? '#ffe6c4' : '#fff4df'} castShadow
        shadow-mapSize={[SHADOW_MAP, SHADOW_MAP]} shadow-bias={-0.0006} shadow-normalBias={0.04}
        shadow-radius={high ? 3 : 1} shadow-blurSamples={8}
        shadow-camera-left={-SHADOW_HALF} shadow-camera-right={SHADOW_HALF} shadow-camera-top={SHADOW_HALF} shadow-camera-bottom={-SHADOW_HALF}
        shadow-camera-near={1} shadow-camera-far={SUN_DIST + 30} />
    </>
  )
}

export default function WorkshopLighting() {
  const high = useQuality() === 'high'
  useWorkshopEnvironment(high)
  return (
    <>
      {/* 천장 등 아래의 차가운 실내광 + 바닥에서 튀는 초록빛 반사 */}
      <hemisphereLight args={[high ? '#dde7f2' : '#e4edf5', '#5f685c', high ? 0.28 : 0.35]} />
      <FollowSun high={high} />
      <directionalLight position={[-10, 5, -10]} intensity={high ? 0.22 : 0.3} color="#d9e7ff" />
    </>
  )
}
