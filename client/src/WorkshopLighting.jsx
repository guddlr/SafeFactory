import { useEffect, useMemo, useRef } from 'react'
import { useQuality } from './quality.js'
import { useFrame, useThree } from '@react-three/fiber'
import { EquirectangularReflectionMapping, Object3D, PMREMGenerator, Vector3 } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'
import { useProgress } from '@react-three/drei'
import { installShadowLod } from './shadowLod.js'
import { captureProbe, probeTune, setHdriIrradiance, setProbeBox } from './reflectionProbe.js'
import { createContactShadow } from './contactShadow.js'
import { LENS, setPhotoLens } from './photoTone.js'

const HDRI_URL = '/hdri/factory_1k.hdr' // Poly Haven empty_warehouse_01 (CC0)

const HDRI_INTENSITY = 0.55
const HDRI_ROTATION = 1.2 // 밝은 창 쪽을 햇빛 방향(+x)에 맞춤
// 반사 프로브는 실제 장면을 선형 밝기 그대로 찍으므로 반사 세기 1 이 물리적으로 맞다.
// 확산광은 HDRI 의 SH 계수로 계속 계산하고 HDRI 때와 같은 세기(0.55)가 되게 나눠 준다
const PROBE_INTENSITY = 1
// 불러오기가 끝난 뒤 이만큼 조용하면 찍는다 (그림자·라이트맵 적용 대기)
const PROBE_SETTLE = 1.5
// 개발용: ?noprobe 면 프로브를 찍지 않고 HDRI 반사를 그대로 쓴다 (전후 비교)
const NO_PROBE = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('noprobe')
// 개발용: ?nocontact 면 바닥 접촉 그늘을 굽지 않는다 (전후 비교)
const NO_CONTACT = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('nocontact')

// HDRI 가 늦게 오더라도 RoomEnvironment 로 먼저 그려 두고 교체한다.
// 모델을 모두 불러온 뒤에는 공장 내부를 직접 찍은 반사 프로브로 바꾼다 (reflectionProbe.js).
function useWorkshopEnvironment(high) {
  const { gl, scene } = useThree()
  const env = useRef({})
  useEffect(() => {
    const generator = new PMREMGenerator(gl)
    generator.compileCubemapShader() // 반사 프로브(큐브맵 → PMREM) 셰이더를 현장에 들어가기 전에 준비
    const room = new RoomEnvironment()
    let target = generator.fromScene(room, 0.04)
    room.dispose()
    // 저사양은 접촉 그늘을 만들지 않는다 (굽기용 렌더 타깃·바닥 위 반투명 판 한 장 생략)
    const contact = high ? createContactShadow() : null
    if (contact) scene.add(contact.plane)
    const e = env.current = { generator, target, hdr: false, probe: null, quiet: 0, captured: false, contact, sweep: 0 }
    const previous = scene.environment, previousIntensity = scene.environmentIntensity, previousRotation = scene.environmentRotation?.y ?? 0
    scene.environment = target.texture
    scene.environmentIntensity = 0.4
    let alive = true
    new RGBELoader().load(HDRI_URL, (hdr) => {
      if (!alive) { hdr.dispose(); return }
      hdr.mapping = EquirectangularReflectionMapping
      const next = generator.fromEquirectangular(hdr)
      target.dispose()
      target = e.target = next
      e.hdr = true
      e.captured = false // HDRI 를 반영해 다시 찍는다
      // 프로브를 쓰는 동안에도 확산광은 이 HDRI 로 계산한다 (SH 9계수)
      setHdriIrradiance(gl, hdr, HDRI_ROTATION)
        .then(() => { if (alive) e.sh = true })
        .catch(() => { /* SH 를 못 구하면 프로브 없이 HDRI 만 쓴다 */ })
        .finally(() => hdr.dispose())
      if (e.probe) return // 다시 찍을 때까지 기존 프로브를 유지
      scene.environment = target.texture
      scene.environmentIntensity = HDRI_INTENSITY
      if (scene.environmentRotation) scene.environmentRotation.y = HDRI_ROTATION
    }, undefined, () => { /* HDRI 없으면 RoomEnvironment 를 그대로 쓰고 프로브는 찍지 않는다 */ })
    return () => {
      alive = false
      setProbeBox(false)
      scene.environment = previous; scene.environmentIntensity = previousIntensity
      if (scene.environmentRotation) scene.environmentRotation.y = previousRotation
      e.probe?.dispose()
      if (contact) { scene.remove(contact.plane); contact.dispose() }
      setPhotoLens(null)
      target.dispose(); generator.dispose()
      env.current = {}
    }
  }, [gl, scene, high])

  // 모델을 모두 불러오고 잠시 지나면 찍는다. 새 모델을 불러오면 끝난 뒤 다시 찍는다
  useFrame((state, dt) => {
    const e = env.current
    if (!e.generator) return
    setPhotoLens(gl, state.clock.elapsedTime)
    // 접촉 그늘: 구운 뒤 움직인 물체가 생기면 그 물체를 빼고 다시 굽는다 (1초마다 확인)
    if (e.contact && e.contactBaked && (e.sweep -= dt) <= 0) {
      e.sweep = 1
      if (e.contact.sweep(scene)) e.contact.bake(gl, scene)
    }
    // 저사양은 반사 프로브를 찍지 않고 HDRI 반사를 그대로 쓴다 (큐브 6면 촬영·PMREM 생략)
    if (NO_PROBE || !high || !e.sh) return
    // 훅으로 구독하면 다른 컴포넌트 렌더 중에 이 컴포넌트를 갱신하게 되므로 매 프레임 값을 직접 읽는다
    if (useProgress.getState().active) { e.quiet = 0; e.captured = false; return }
    if (e.captured) return
    // 셰이더 컴파일이 계속되는 동안(새 재질이 처음 그려지는 중)에는 기다린다
    const programs = gl.info.programs?.length ?? 0
    if (programs !== e.programs) { e.programs = programs; e.quiet = 0; return }
    e.quiet += dt
    if (e.quiet < PROBE_SETTLE) return
    // 접촉 그늘을 먼저 구워 반사 프로브에도 들어가게 한다
    if (!NO_CONTACT) { e.contact.bake(gl, scene); e.contact.sweep(scene); e.contactBaked = true }
    const previousEnv = scene.environment, previousIntensity = scene.environmentIntensity, previousRotation = scene.environmentRotation?.y ?? 0
    // 찍는 동안에는 HDRI 로 그린다 (프로브가 자기 자신을 비추지 않게)
    scene.environment = e.target.texture
    scene.environmentIntensity = HDRI_INTENSITY
    if (scene.environmentRotation) scene.environmentRotation.y = HDRI_ROTATION
    const probe = captureProbe(gl, scene, e.generator)
    if (!probe) {
      // 아직 공장이 그려지지 않았다 (불러오는 중 안개 화면). 되돌리고 잠시 뒤 다시 찍는다
      scene.environment = previousEnv; scene.environmentIntensity = previousIntensity
      if (scene.environmentRotation) scene.environmentRotation.y = previousRotation
      e.quiet = 0
      return
    }
    e.captured = true
    e.probe?.dispose()
    e.probe = probe
    scene.environment = probe.texture
    scene.environmentIntensity = PROBE_INTENSITY
    probeTune.x = HDRI_INTENSITY / PROBE_INTENSITY
    if (scene.environmentRotation) scene.environmentRotation.y = 0 // 실제 장면에서 찍었으므로 돌리지 않는다
    setProbeBox(true)
    if (import.meta.env.DEV) window.__probe = { scene, gl, env: e, tune: probeTune, lens: LENS } // 개발용: 콘솔에서 프로브 확인
  })
}

// 24 × 40 m 공장의 벽과 지붕을 한 장의 고정 그림자 맵에 담는다.
const SUN_DIR = new Vector3(10, 8, 5).normalize() // 대상 → 해 방향 (Atmosphere 의 빛줄기와 같은 방향)
const SUN_DIST = 30
const SHADOW_HALF = 24 // m
const SHADOW_MAP = 2048
const LOW_SHADOW_MAP = 1024 // 저사양: 그림자 칸 4배 크게 (그리는 픽셀 1/4)
const SUN_TARGET = [0, 4.25, 0] // 벽 높이 8.5 m의 중간
const SUN_POSITION = new Vector3(...SUN_TARGET).addScaledVector(SUN_DIR, SUN_DIST).toArray()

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

function WorkshopSun({ high }) {
  const light = useRef()
  const target = useMemo(() => new Object3D(), [])
  const tick = useRef({ frame: 0, sweep: 0 })
  // 그림자 지도는 단순한 모양으로 그린다 (shadowLod.js: 오차 1.2 cm 이내, 화면에는 원래 모양)
  const gl = useThree((s) => s.gl)
  const shadowLod = useRef(null)
  useEffect(() => {
    const lod = installShadowLod(gl)
    shadowLod.current = lod
    if (import.meta.env.DEV) window.__shadowLodStats = () => lod.stats()
    return () => { lod.dispose(); shadowLod.current = null }
  }, [gl])
  useFrame(({ scene }, dt) => {
    const l = light.current
    if (!l) return
    shadowLod.current?.work()
    // 실시간으로 움직이는 물체의 그림자는 두 프레임에 한 번 갱신한다.
    // 컷신 녹화 중에는 매 프레임 그린다.
    const k = tick.current
    l.shadow.autoUpdate = false
    l.shadow.needsUpdate = RECORDING || (k.frame++ & 1) === 0
    // 12 cm 보다 작은 물체(볼트·라벨·손잡이 등)는 그림자를 드리우지 않게 한다: 2048 맵에서 그림자가 1~2칸이라 보이지 않는다
    k.sweep -= dt
    if (k.sweep <= 0) { k.sweep = 2; dropTinyCasters(scene); shadowLod.current?.sweep(scene) }
  })
  return (
    <>
      <primitive object={target} position={SUN_TARGET} />
      {/* +x 쪽 창으로 들어오는 오후 햇빛 (유일한 그림자 광원) */}
      <directionalLight ref={light} target={target} position={SUN_POSITION}
        intensity={1.65} color="#fff0d9" castShadow
        shadow-mapSize={high ? [SHADOW_MAP, SHADOW_MAP] : [LOW_SHADOW_MAP, LOW_SHADOW_MAP]} shadow-bias={-0.00035} shadow-normalBias={0.022}
        shadow-radius={1.65} shadow-blurSamples={8}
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
      <hemisphereLight args={['#dae8f7', '#596659', 0.21]} />
      <WorkshopSun high={high} />
      <directionalLight position={[-10, 5, -10]} intensity={0.16} color="#d9e7ff" />
    </>
  )
}
