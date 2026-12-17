import {co2CutAt,co2WorkAt,CO2_GRIP,CO2} from './co2Cutting.js'
import {applyCaughtWork} from './caughtMotion.js'
import {applyCaseWorker,caseMotionAt} from './caseWorkMotion.js'
import { applyGranulatorPose } from './granulatorMotion.js'
import { PIPE_FALL,pipelineFallAt,applyPipelineWork } from './pipelineFall.js'
import {STACK,STACK_CARRY,stackCarryAt,applyStackVictimPose,stackBodyCapsules,clearStackWorker} from './stackCollapse.js'
import { applyElectricContact } from './electricContact.js'
import { anatomicalPalm } from './anatomicalArm.js'
import { workerWaypoint } from './workerNavigation.js'
import { createWorkerHarness } from './roofSafety.js'
import {shippingRetreat} from './shippingLayout.js'
import { applyCeilingFix, attachScrewdriver } from './ceilingFix.js'
import { createToolbox, holdToolbox } from './toolbox.js'
import { curlFingers } from './handGrip.js'
import { chemicalSpillAt, gripChemicalContainer } from './chemicalSpill.js'
import { inspectionProgram, createInspectionTools, updateInspection } from './inspectionMotion.js'
import { applyLadderFallPose, groundLadderVictim, relaxFallen, raiseFallingArms, LADDER_FALL } from './ladderFall.js'
import { forkliftCollisionAt, FORKLIFT_HIT } from './forkliftCollision.js'
import { IMPACT } from './cutscene.js'
import { captureBonePose, restoreBonePose, restoreDialoguePose, lookAtWorkTarget } from './workerPose.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { createSafetyGlasses } from './SafetyGlasses.js'
import { lodGeometries, lodLevel } from './characterLod.js'
import { blinkAt, workerEyes, cloneCharacterMaterial, upgradeCharacterMaterials, varyCharacter } from './characterMaterials.js'
import { createOperationTools, updateOperator, workcellCycle } from './workcellMotion.js'
import { createWeldingTools, updateWeldingTools, weldingWorkAt } from './weldingMotion.js'
import { haulStations, transferBoxPosition, gripCarton, reachHand, TRANSFER_SECONDS, TRANSFER_EVENT } from './carryMotion.js'
import { updateWorkstationMouse } from './workstation.js'
import { CeilingWorkLight, Stand, WeldJig, Workstation, WorkQuality, workBoxAsset } from './WorkProps.jsx'
import {
  AnimationClip, AnimationMixer, AnimationUtils, DoubleSide, LoopOnce, LoopRepeat, MeshStandardMaterial,
  NumberKeyframeTrack, Quaternion, QuaternionKeyframeTrack, Vector3, Frustum, Matrix4, Sphere,
  BufferAttribute, BufferGeometry, Matrix3, Mesh,
} from 'three'

// 실사형 작업자 (Mixamo Ch17 + 모션캡처 동작). 변환: tools/3d/convert_mixamo.py
//
// spec.anim (맵 JSON) 에 따라 행동 프로그램을 돌린다.
//   walk    : path 를 따라 순찰 (걷기 동작 속도 = 이동 속도 → 발 미끄러짐 없음). carry: true 면 박스를 들고 순찰
//   haul    : 자재 운반. route 첫 점에서 줍기(손에 박스 부착) → 박스 들고 걷기 → 끝점에서 내려놓기(바닥으로 떨어짐) → 복귀
//   work    : 의자에 앉아 작업대 조립·입력 반복
//   inspect : 서서 대기·호흡 → 주변 둘러보기 → 가리키기 반복
//   weld    : 서서 손 작업 + 손끝 용접 불꽃
// frozen=true(문제 상황에 딸린 사람)이면 자세에 맞는 동작의 한 순간에 멈춘다.

const BASE = '/models/characters/real'
const CHAR_URL = `${BASE}/ch17.glb`
const CLIP_IDS = ['idle', 'look', 'walk', 'carry_walk', 'run', 'pick_up', 'put_down', 'carry', 'work_bench', 'panel', 'typing',
  'point', 'point_2', 'point_3', 'ladder_climb', 'turn_left', 'turn_right']
const CLIP_URLS = CLIP_IDS.map((id) => `${BASE}/anim/${id}.glb`)
useGLTF.preload(CHAR_URL)
CLIP_URLS.forEach((u) => useGLTF.preload(u))

const FPS = 30
// 동작별 기준 재생 속도: 받은 일반 걷기(Walking)는 1.6 m/s 로 빨라서 0.82배 → 약 1.3 m/s (이동 속도도 같이 줄어 발 미끄러짐 없음)
const CLIP_RATE = { walk: 0.82 }
const UPPER = /Spine|Neck|Head|Shoulder|Arm|Hand/
const SEATED = new Set(['work_bench', 'typing'])
// 줍기·내려놓기에서 쓸 구간(초)과 손에 붙이는/떼는 순간 (Mixamo 원본 측정값)
const PICK = { from: 0.4, to: 3.6, grab: 2.3 }
const PUT = { from: 4.3, to: 7.4, release: 5.9 }

// 스킨 메시의 정점을 머리 뼈대 하나에만 붙인다. 복제한 작업자들은 형상을 함께 쓰므로 한 번만 고친다.
// skullOnly: 머리 뼈대 높이보다 위에 있고 머리 뼈대를 주로 따르는 정점(두피·얼굴 윗부분)만 고친다 → 목·턱 밑은 그대로 부드럽게 접힌다.
function bindRigidToHead(mesh, skullOnly = false) {
  const g = mesh.geometry
  if (g.userData.rigidHead) return
  const head = mesh.skeleton.bones.findIndex((b) => /Head$/.test(b.name))
  if (head < 0) return
  const idx = g.attributes.skinIndex, w = g.attributes.skinWeight, pos = g.attributes.position
  // 정점과 머리 뼈대를 같은 기준(바인드 자세)으로 비교한다
  const headY = new Matrix4().copy(mesh.skeleton.boneInverses[head]).invert().elements[13]
  const v = new Vector3()
  for (let i = 0; i < idx.count; i++) {
    if (skullOnly) {
      let hw = 0
      for (let k = 0; k < 4; k++) if (idx.getComponent(i, k) === head) hw += w.getComponent(i, k)
      if (hw < 0.5 || v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).y < headY) continue
    }
    idx.setXYZW(i, head, 0, 0, 0)
    w.setXYZW(i, 1, 0, 0, 0)
  }
  idx.needsUpdate = w.needsUpdate = true
  g.userData.rigidHead = true
}

// 안전모를 스킨 메시에서 머리 뼈대에 직접 붙인 일반 메시로 바꾼다 (보안경과 같은 방식).
// 스킨 메시는 뼈대 행렬을 따로 올려 그리는데, 걷는 작업자에서 안전모만 한 프레임씩 늦게 그려져
// 머리 뒤로 밀렸다 돌아오며 깜빡였다. 머리 뼈대의 자식이면 머리와 항상 같은 프레임에 움직인다.
// 모양(머리 뼈대 기준 좌표)은 원본 형상마다 한 번만 만들어 모든 작업자가 함께 쓴다.
const rigidHelmetCache = new WeakMap()
function rigidHelmetGeometry(mesh) {
  const src = mesh.geometry
  if (rigidHelmetCache.has(src)) return rigidHelmetCache.get(src)
  const head = mesh.skeleton.bones.findIndex((b) => /Head$/.test(b.name))
  if (head < 0) return null
  // 메시 좌표 → 바인드 자세 월드 → 머리 뼈대 좌표
  const toHead = new Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[head], mesh.bindMatrix)
  const nrm = new Matrix3().getNormalMatrix(toHead)
  const p = src.attributes.position, n = src.attributes.normal, uv = src.attributes.uv
  const pos = new Float32Array(p.count * 3), nor = n ? new Float32Array(p.count * 3) : null
  const v = new Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(toHead).toArray(pos, i * 3)
    if (n) v.fromBufferAttribute(n, i).applyMatrix3(nrm).normalize().toArray(nor, i * 3)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  if (nor) g.setAttribute('normal', new BufferAttribute(nor, 3))
  if (uv) {
    const u = new Float32Array(uv.count * 2)
    for (let i = 0; i < uv.count; i++) { u[i * 2] = uv.getX(i); u[i * 2 + 1] = uv.getY(i) }
    g.setAttribute('uv', new BufferAttribute(u, 2))
  }
  if (src.index) g.setIndex(src.index)
  g.computeBoundingSphere()
  rigidHelmetCache.set(src, g)
  return g
}
function attachRigidHelmet(skinned, headBone) {
  const g = rigidHelmetGeometry(skinned)
  if (!g || !headBone) return skinned
  const helmet = new Mesh(g, skinned.material)
  helmet.name = skinned.name
  helmet.castShadow = skinned.castShadow
  helmet.receiveShadow = skinned.receiveShadow
  helmet.raycast = () => {}
  headBone.add(helmet)
  skinned.removeFromParent()
  return helmet
}

// ---------------------------------------------------------------- 동작 준비 (모든 작업자가 공유)
let CLIPS = null
function prepareClips(gltfs) {
  if (CLIPS) return CLIPS
  const out = {}
  gltfs.forEach((g, i) => {
    const id = CLIP_IDS[i]
    const src = g.animations.find((a) => a.duration > 0)
    if (!src) return
    const clip = src.clone()
    clip.name = id
    let speed = 0
    // 엉덩이(Hips) 수평 이동을 제자리로: 처음→끝 직선 추세를 빼고, 빠진 거리/시간 = 걷기 속도
    for (const tr of clip.tracks) {
      if (!tr.name.endsWith('Hips.position')) continue
      const v = tr.values
      const n = tr.times.length
      const T = tr.times[n - 1] || 1
      const x0 = v[0], z0 = v[2], x1 = v[(n - 1) * 3], z1 = v[(n - 1) * 3 + 2]
      speed = Math.hypot(x1 - x0, z1 - z0) / T
      for (let k = 0; k < n; k++) {
        const f = tr.times[k] / T
        v[k * 3] -= x0 + (x1 - x0) * f
        v[k * 3 + 2] -= z0 + (z1 - z0) * f
      }
    }
    const hipsY = (() => {
      const tr = clip.tracks.find((t) => t.name.endsWith('Hips.position'))
      if (!tr) return null
      let sum = 0
      for (let k = 1; k < tr.values.length; k += 3) sum += tr.values[k]
      return sum / (tr.values.length / 3)
    })()
    out[id] = { clip, speed, seated: SEATED.has(id), hipsY }
  })
  // 앉은 자세 동작 자동 판별: 엉덩이 평균 높이가 서 있는 대기 동작의 80 % 미만이면 앉은 동작
  // (예: 받은 '가리키기' 중 앉아서 가리키는 동작이 섞여 있음 → 서 있는 작업자에게 쓰면 허공에 앉음)
  const standY = out.idle?.hipsY
  if (standY) for (const c of Object.values(out)) if (c.hipsY != null && c.hipsY < standY * 0.8) c.seated = true
  // 박스 들고 걷기: 받은 모션캡처(Walking (1))를 쓰고, 없으면 하체 걷기 + 상체 박스 든 자세로 합성
  if (!out.carry_walk && out.walk && out.carry) {
    const walk = out.walk.clip
    const hold = new Map(out.carry.clip.tracks.map((t) => [t.name, t]))
    const tracks = walk.tracks.map((t) => {
      const bone = t.name.split('.')[0]
      const h = hold.get(t.name)
      if (!UPPER.test(bone) || !h) return t.clone()
      const size = h.getValueSize()
      const val = Array.from(h.values.slice(0, size))
      const Track = t instanceof QuaternionKeyframeTrack ? QuaternionKeyframeTrack : NumberKeyframeTrack
      return new Track(t.name, [0, walk.duration], [...val, ...val])
    })
    out.carry_walk = { clip: new AnimationClip('carry_walk', walk.duration, tracks), speed: out.walk.speed, seated: false }
  }
  if (out.pick_up) out.pick_win = { clip: AnimationUtils.subclip(out.pick_up.clip, 'pick_win', PICK.from * FPS, PICK.to * FPS, FPS), speed: 0 }
  if (out.put_down) out.put_win = { clip: AnimationUtils.subclip(out.put_down.clip, 'put_win', PUT.from * FPS, PUT.to * FPS, FPS), speed: 0 }
  out.metrics = measureClips(gltfs[0].scene, out)
  CLIPS = out
  if (import.meta.env.DEV) { window.__safebuildClips = out; window.__safebuildSkel = gltfs[0].scene } // 개발용 진단
  return out
}

// ---------------------------------------------------------------- 손·엉덩이 위치 측정
// 동작을 실제로 재생해 보며 손목·엉덩이 위치(작업자 발밑 기준, 정면 +Z)를 잰다.
// 이 값으로 의자 높이, 책상 높이, 박스를 집는/놓는 받침대 높이, 용접 지그 위치를 정한다 → 허공에 대고 하지 않게.
function measureClips(skeletonScene, clips) {
  const hipsObj = (() => { let h = null; skeletonScene.traverse((o) => { if (!h && /Hips$/.test(o.name)) h = o }); return h })()
  const prefix = hipsObj.name.slice(0, -4)
  const bone = (n) => skeletonScene.getObjectByName(prefix + n)
  const L = bone('LeftHand'), R = bone('RightHand'), H = hipsObj
  const sample = (id, times) => {
    const c = clips[id]
    if (!c) return null
    const mixer = new AnimationMixer(skeletonScene)
    const a = mixer.clipAction(c.clip)
    a.play()
    const acc = { l: new Vector3(), r: new Vector3(), hips: new Vector3(), minHandY: Infinity }
    for (const t of times) {
      mixer.setTime(t)
      skeletonScene.updateMatrixWorld(true)
      const l = L.getWorldPosition(new Vector3()), rr = R.getWorldPosition(new Vector3()), h = H.getWorldPosition(new Vector3())
      acc.l.add(l); acc.r.add(rr); acc.hips.add(h)
      acc.minHandY = Math.min(acc.minHandY, l.y, rr.y)
    }
    a.stop()
    mixer.uncacheRoot(skeletonScene)
    const n = times.length
    acc.l.divideScalar(n); acc.r.divideScalar(n); acc.hips.divideScalar(n)
    acc.mid = acc.l.clone().add(acc.r).multiplyScalar(0.5)
    return acc
  }
  const spread = (id, k = 12) => {
    const d = clips[id]?.clip.duration ?? 1
    return Array.from({ length: k }, (_, i) => (d * (i + 0.5)) / k)
  }
  return {
    work_bench: sample('work_bench', spread('work_bench')),
    typing: sample('typing', spread('typing')),
    grab: sample('pick_win', [PICK.grab - PICK.from]),
    release: sample('put_win', [PUT.release - PUT.from - 0.05]),
    panel: sample('panel', spread('panel', 8)),
    soleY: (() => { // 서 있는 자세에서 발끝 뼈 높이 (멈춘 자세의 발을 디딤면에 맞출 때 기준)
      const c = clips.idle
      if (!c) return 0.03
      const mixer = new AnimationMixer(skeletonScene)
      const a = mixer.clipAction(c.clip)
      a.play(); mixer.setTime(0); skeletonScene.updateMatrixWorld(true)
      const v = Math.min(bone('LeftToeBase').getWorldPosition(new Vector3()).y, bone('RightToeBase').getWorldPosition(new Vector3()).y)
      a.stop(); mixer.uncacheRoot(skeletonScene)
      return v
    })(),
  }
}

// ---------------------------------------------------------------- 행동 프로그램
// 서서 가리키기: 앉은 자세로 판별된 가리키기 동작은 빼고 고름 (없으면 생략)
function standingPoint(spec) {
  const ok = ['point', 'point_2', 'point_3'].filter((id) => CLIPS?.[id] && !CLIPS[id].seated)
  return ok.length ? [{ do: 'play', clip: ok[Math.floor(hash(spec) * ok.length)], dur: 3.2 }] : []
}
function hash(spec) {
  const [x, , z] = spec.pos
  return Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1
}

function program(spec) {
  const a = spec.anim
  if (['shipping_inspection','stack_inspection','panel_inspection'].includes(spec.task)) return inspectionProgram(spec)
  if (a === 'walk' && spec.path?.length > 1) return spec.path.map((p) => ({ do: 'walk', to: p, carry: !!spec.carry }))
  if (a === 'haul' && spec.route?.length > 1) {
    const r = spec.route
    return [
      { do: 'walk', to: r[0] },
      { do: 'face', to: haulStations(spec).supply.face },
      { do: 'play', clip: 'carry', transfer: 'pick', dur: TRANSFER_SECONDS, event: { at: TRANSFER_EVENT, act: 'grab' } },
      ...r.slice(1).map((p) => ({ do: 'walk', to: p, carry: true })),
      { do: 'face', to: haulStations(spec).drop.face },
      { do: 'play', clip: 'carry', transfer: 'put', dur: TRANSFER_SECONDS, carry: true, event: { at: TRANSFER_EVENT, act: 'release' } },
      ...r.slice(0, -1).reverse().map((p) => ({ do: 'walk', to: p })),
    ]
  }
  if (spec.task === 'toolbox_assist') return [{ do: 'play', clip: 'idle', dur: 999 }]
  if (spec.task === 'machine_monitor') return [{ do: 'play', clip: 'idle', dur: 7 }, { do: 'play', clip: 'look', dur: 5 }]
  if (a === 'work') return [{ do: 'play', clip: 'typing', dur: 20 }] // 타이핑·마우스 조작이 포함된 모션캡처
  if (a === 'weld') return [{ do: 'play', clip: 'panel', dur: 9 }]
  // inspect / 기본
  return [{ do: 'play', clip: 'idle', dur: 7 }, { do: 'play', clip: 'look', dur: 6.4 }, { do: 'play', clip: 'idle', dur: 4 },
    ...standingPoint(spec)]
}

// 문제 상황에 딸린 사람: 자세 → (동작, 멈출 시간)
const FROZEN = {
  'characters/worker_reach.glb': ['panel', 1.4], 'characters/worker_overhead.glb': ['point', 0.9],
  'characters/worker_walk.glb': ['walk', 0.9], 'characters/worker_weld.glb': ['panel', 1.2], 'characters/worker.glb': ['idle', 2],
}

// 문제 상황에 딸린 사람의 행동 종류 (작업 물건을 같이 놓기 위해)
const FROZEN_BEHAVIOR = { 'characters/worker_weld.glb': 'weld' }
const BOX_MAT = new MeshStandardMaterial({ name: 'cardboard', color: '#c49660', roughness: 0.9 })
const BOX_H = 0.3
const SPARK_MAT = new MeshStandardMaterial({ color: '#fff2c0', emissive: '#ffcc66', emissiveIntensity: 3 })
const SHIRT_TINTS = ['#ffffff', '#d8e2ff', '#fff0dc', '#e3f0e3']
const tmp = new Vector3()
const _shadowPos = new Vector3()
const SHADOW_FAR = 12 // m (그 밖 작업자 그림자는 화면에서 거의 안 보임)
// 그림자에서 빼는 부위: 몸통(옷 속, 1.8만 삼각형)·머리카락(안전모 속)·속눈썹.
// 그림자 윤곽은 옷·안전모·장화가 그대로 만들고, 빠지는 건 손·목 정도라 눈에 띄지 않는다. 작업자 그림자 비용이 절반으로 준다.
const NO_SHADOW_PARTS = new Set(['Ch17_Body', 'Ch17_Hair', 'Ch17_Eyelashes'])
const tmp2 = new Vector3()
const SCALE = (r) => 0.96 + r * 0.08 // 작업자 키 ±4 %

// 운반 받침대 위치 (월드 좌표): 공급대 = 출발점에서 집는 방향으로 '집는 순간 손 거리'만큼 앞,
// 적재대 = 도착점에서 마지막 진행 방향으로 '놓는 순간 손 거리'만큼 앞. 높이는 그 순간 손 높이 - 박스 절반.
// 작업자 자세를 몇 프레임마다 계산할지: 화면 밖 4, 18 m 넘게 멀면 3, 9 m 넘게 멀면 2, 그 밖은 매 프레임
const _lodFrustum = new Frustum(), _lodMatrix = new Matrix4(), _lodSphere = new Sphere(new Vector3(), 1.1)
let _lodCamera = null, _lodFrame = -1
function workerUpdateEvery(g, camera) {
  const frame = performance.now() >> 4
  if (_lodCamera !== camera || _lodFrame !== frame) {
    _lodMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _lodFrustum.setFromProjectionMatrix(_lodMatrix)
    _lodCamera = camera; _lodFrame = frame
  }
  g.getWorldPosition(_lodSphere.center); _lodSphere.center.y += 0.9
  if (!_lodFrustum.intersectsSphere(_lodSphere)) return 4
  const d = _lodSphere.center.distanceTo(camera.position)
  return d > 18 ? 3 : d > 9 ? 2 : 1
}

export default function RealWorker({ spec, nodes, frozen = false, standing = false, onSelect, onHover, ring, label, detailed = true, cinePose, safetyAttachment }) {
  const worldScene = useThree(s => s.scene)
  const { scene } = useGLTF(CHAR_URL)
  const animGltfs = useGLTF(CLIP_URLS)
  const clips = useMemo(() => prepareClips(animGltfs), [animGltfs])
  const r = useMemo(() => hash(spec), [spec])
  const carton = useMemo(() => workBoxAsset(BOX_MAT, [0.42, BOX_H, 0.32], detailed), [detailed])

  // 캐릭터 복제 (뼈대 포함) + 작업자마다 키·셔츠 색 조금씩 다르게
  const { model, bones, meshes, blink } = useMemo(() => {
    // Mixamo 의 Specular/Glossiness 재질이 변환되면서 금속성 값이 들어가 검게 보이는 문제 보정:
    // 사람 피부·옷은 금속이 아니므로 metalness 0, 거칠기는 텍스처 유지
    upgradeCharacterMaterials(scene)
    const m = cloneSkinned(scene)
    const bones = {}
    const meshes = {}
    m.traverse((o) => {
      if (o.isBone) bones[o.name.replace(/^mixamorig\d*/, '')] = o
      if (o.isMesh) {
        o.castShadow = !NO_SHADOW_PARTS.has(o.name)
        o.receiveShadow = true
        o.raycast = () => {} // 클릭은 아래 캡슐로 (뼈대 변형된 메시 판정은 비싸고 부정확)
        // 렌더러가 깊이 정렬용 경계 구를 구할 때 스킨 메시는 정점 5만 개를 CPU 로 변형해 계산한다(메시마다 수 ms).
        // 기본 자세 기준 구를 넉넉히(반경 3배) 키워 미리 넣는다 → 그 계산을 건너뛰고,
        // 화면 밖 작업자는 그리지 않는다(작업자 1명 ≈ 삼각형 5.4만 개). 애니메이션으로 팔다리가 뻗어도 구 안에 들어온다.
        if (o.isSkinnedMesh) {
          if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
          o.boundingSphere = o.geometry.boundingSphere.clone()
          o.boundingSphere.radius *= 3
          o.frustumCulled = true
        } else o.frustumCulled = false
        meshes[o.name] = o
      }
    })
    varyCharacter(meshes, r)
    // 안전모는 머리 뼈대만 따르는데 머리카락은 일부가 목·등 뼈대도 따른다(받은 모델의 가중치).
    // 그러면 걷거나 고개를 돌릴 때 머리카락만 따로 움직여 안전모 밖으로 삐져나온다 → 머리카락을 머리 뼈대에 고정한다.
    // 두피·얼굴 윗부분도 일부가 목을 따라 안전모와 어긋나며 두피가 드러난다 → 같이 고정한다.
    if (meshes.Ch17_Hair) bindRigidToHead(meshes.Ch17_Hair)
    if (meshes.Ch17_Body) bindRigidToHead(meshes.Ch17_Body, true)
    if (meshes.Ch17_Helmet?.isSkinnedMesh) meshes.Ch17_Helmet = attachRigidHelmet(meshes.Ch17_Helmet, bones.Head)
    // Hair and beard are one mesh. Keep each worker's appearance stable, and
    // allow a scenario to explicitly choose it with spec.beard.
    if (meshes.Ch17_Hair && (spec.beard ?? r < 0.5)) {
      const hair = meshes.Ch17_Hair.material
      // 반투명으로 섞으면 뒤의 피부색이 비쳐 머리·수염이 갈색·주황 줄무늬로 보인다 → 가닥을 불투명하게 잘라 그린다
      hair.opacity = 1
      hair.transparent = false
      hair.alphaTest = 0.4
      hair.depthWrite = true
      hair.side = DoubleSide
      hair.needsUpdate = true
    }
    if (meshes.Ch17_Shirt) {
      meshes.Ch17_Shirt.material = cloneCharacterMaterial(meshes.Ch17_Shirt.material)
      meshes.Ch17_Shirt.material.color.set(SHIRT_TINTS[Math.floor(r * SHIRT_TINTS.length)])
    }
    // 작업반장: 노란 안전모 (흰 텍스처에 색을 곱함)
    if (spec.foreman && meshes.Ch17_Helmet) {
      meshes.Ch17_Helmet.material = cloneCharacterMaterial(meshes.Ch17_Helmet.material)
      meshes.Ch17_Helmet.material.color.set('#f5c400')
    }
    m.scale.setScalar(SCALE(r))
    // 실제 눈 메시를 머리 로컬 좌표로 측정해 맞춘 곡면 보안경.
    if (bones.Head) {
      meshes.glasses = createSafetyGlasses(m, bones.Head, meshes.Ch17_Eyelashes)
    }
    return { model: m, bones, meshes, blink:workerEyes(meshes,bones.Head) }
  }, [scene, r, spec.foreman, spec.beard])

  // 보호구: nodes.helmet === false 이면 안전모 숨김 (보호구 미착용 시나리오)
  useEffect(() => {
    if (meshes.Ch17_Helmet) meshes.Ch17_Helmet.visible = nodes?.helmet !== false
    if (meshes.glasses) meshes.glasses.visible = nodes?.glasses !== false
  }, [meshes, nodes])

  const mixer = useMemo(() => new AnimationMixer(model), [model])
  useEffect(()=>{
    if(!nodes?.harness)return
    const harness=createWorkerHarness(bones)
    if(safetyAttachment)safetyAttachment.current=harness.ring
    return ()=>{if(safetyAttachment)safetyAttachment.current=null;harness.dispose()}
  },[bones,nodes?.harness,safetyAttachment])
  const st = useRef({ step: 0, t: 0, action: null, clipId: null, carrying: !!spec.carry, fired: false, yaw: (spec.yaw * Math.PI) / 180 })
  const group = useRef()
  // 멀리 있는 작업자는 그림자 맵에서 빼고(그 거리에선 그림자가 거의 안 보이고, 발밑 접촉 그림자는 AO 가 맡는다)
  // 삼각형을 줄인 모양으로 바꿔 그린다(characterLod.js: 8 m 부터 35 %, 16 m 부터 15 %)
  const shadowState = useRef({ wait: 0, on: true, lod: 0 })
  useFrame(({ camera }, dt) => {
    const st = shadowState.current
    st.wait -= dt
    if (st.wait > 0 || !group.current) return
    st.wait = 0.25
    const dist = group.current.getWorldPosition(_shadowPos).distanceTo(camera.position)
    const lod = lodLevel(dist, st.lod)
    if (lod !== st.lod || !st.lodReady) {
      let pending = false
      for (const o of Object.values(meshes)) {
        if (!o?.isSkinnedMesh) continue
        const base = o.userData.baseGeometry ??= o.geometry
        const levels = lodGeometries(base)
        if (levels === undefined) pending = true
        o.geometry = levels ? levels[lod] : base
      }
      st.lod = lod; st.lodReady = !pending
    }
    const on = dist < SHADOW_FAR
    if (on === st.on) return
    st.on = on
    model.traverse((o) => { if (o.isMesh) o.castShadow = on && !NO_SHADOW_PARTS.has(o.name) })
  })
  const dialogueData = useMemo(()=>({dialogueWorker:true}),[])
  const dialoguePose = useRef(null)
  const retreat = useRef({from:null,time:0})
  const toolbox = useMemo(() => spec.task === 'toolbox_assist' ? createToolbox() : null, [spec.task])
  const inspectionTools = useMemo(() => ['shipping_inspection','stack_inspection','panel_inspection'].includes(spec.task) ? createInspectionTools() : null, [spec.task])
  const inspectionPose = useRef(null)
  const proceduralPose = useRef(null)
  const packingTime = useRef(0)
  const weldingPose = useRef(null)
  const navigation = useRef({})
  const cineBasePose = useRef(null)
  const ceilingFix = useRef(null)
  const fallNeutralPose = useRef(null)
  const [workLight, setWorkLight] = useState(null)
  const box = useRef()
  const weldingTools = useMemo(() => (spec.task === 'welding_seam' || spec.anim === 'weld') ? createWeldingTools(bones.Head) : null, [spec.task, spec.anim, bones])
  const workstation = useRef()
  const operationTools = useMemo(() => spec.operation && spec.operation.kind !== 'welding_zone' ? createOperationTools(spec.operation.kind) : null, [spec.operation])
  const steps = useMemo(() => (frozen ? null : program(spec)), [spec, frozen])
  const behavior = frozen ? (spec.task === 'welding_seam' ? 'weld' : FROZEN_BEHAVIOR[spec.model]) : spec.anim
  const scale = SCALE(r)
  const stations = useMemo(
    () => (behavior === 'haul' && spec.route?.length > 1 ? haulStations(spec, scale) : null),
    [behavior, spec, clips, scale],
  )

  const play = (id, once = false, fade = 0.3) => {
    const s = st.current
    const c = clips[id]
    if (!c || s.clipId === id) return
    const action = mixer.clipAction(c.clip)
    action.reset()
    action.paused = false
    action.setLoop(once ? LoopOnce : LoopRepeat, Infinity)
    action.clampWhenFinished = once
    action.timeScale = (CLIP_RATE[id] ?? 1) * (0.92 + r * 0.16) // 동작별 기준 속도 × 작업자마다 미세한 차이
    action.play()
    if (s.action) s.action.crossFadeTo(action, fade, false)
    s.action = action
    s.clipId = id
  }

  // 시작: 멈춘 자세 또는 행동 프로그램 첫 단계
  useEffect(() => {
    if (frozen) {
      mixer.stopAllAction()
      if (clips.idle) {
        const idle = mixer.clipAction(clips.idle.clip)
        idle.reset().play(); idle.time = 0; mixer.update(0)
        fallNeutralPose.current = captureBonePose(bones)
        idle.stop()
      }
      const [id, t] = standing ? ['idle',0] : (cinePose?.fx === 'impact' || cinePose?.hazardId === 'H-CHEM-01') ? ['walk',0] : FROZEN[spec.model] ?? ['idle', 0]
      const c = clips[id]
      if (c) {
        const a = mixer.clipAction(c.clip)
        a.reset().play()
        a.time = t
        a.paused = true
        mixer.update(0)
        // 발 붙이기: 동작에 몸 전체가 올라가는 이동(사다리 오르기 등)이 들어 있으면 그 순간 몸이 떠 있음
        // → 낮은 쪽 발끝을 놓인 자리(디딤대·바닥) 높이에 맞춤
        const parent = model.parent
        if (parent && bones.LeftToeBase && bones.RightToeBase) {
          model.position.y = 0
          parent.updateMatrixWorld(true)
          const toeY = (b) => parent.worldToLocal(b.getWorldPosition(new Vector3())).y
          const low = Math.min(toeY(bones.LeftToeBase), toeY(bones.RightToeBase))
          model.position.y = (clips.metrics.soleY ?? 0.03) * model.scale.y - low
        }
        // 조명 교체 대상은 멈춘 자세의 손끝에 맞춰 한 번 배치한다.
        // 발 높이 보정·작업자 키·사다리 및 작업자 회전을 모두 적용한 좌표를 사용.
        const fingertip = bones.RightHandIndex4 ?? bones.RightHandIndex3 ?? bones.RightHand
        if (!standing && spec.task === 'ceiling_light' && parent && fingertip) {
          parent.updateWorldMatrix(true, true)
          // Author the fixture relative to the standing worker, not to a bent
          // finger in the imported ladder clip. Both palms support its underside.
          restoreBonePose(fallNeutralPose.current)
          model.position.y=0
          parent.updateWorldMatrix(true,true)
          const feet=Math.min(...['LeftToeBase','RightToeBase'].map(n=>parent.worldToLocal(bones[n].getWorldPosition(new Vector3())).y))
          model.position.y=(clips.metrics.soleY??.03)*model.scale.y-feet
          parent.updateWorldMatrix(true,true)
          const anchor = new Vector3(0,1.93*scale,.36*scale)
          const handWorld = parent.localToWorld(anchor.clone())
          // Frozen preview can already be at the landing frame. Remove the
          // stunt root transform when anchoring the ceiling fixture.
          const lightWorld = cinePose?.fx === 'tilt-fall' && cinePose.root.current
            ? cinePose.root.current.parent.localToWorld(cinePose.root.current.worldToLocal(handWorld.clone()))
            : handWorld.clone()
          // factory_01: 폭 24 m, 처마 6 m, 용마루 8.5 m.
          const ceilingY = 8.5 - Math.abs(lightWorld.x) * (2.5 / 12) - 0.18
          setWorkLight({ pos: anchor.toArray(), worldPos: lightWorld.toArray(), suspension: ceilingY - lightWorld.y })
          lookAtWorkTarget(bones,handWorld.clone().add(new Vector3(0,.06,0)))
          // 반대손도 확산판 가장자리를 받치도록 두 관절을 조정한다.
          parent.updateWorldMatrix(true, true)
          for(const [side,x] of [['Right',-.19],['Left',.19]]){
            const grip=parent.localToWorld(anchor.clone().add(new Vector3(x*scale,-.035,0)))
            anatomicalPalm(bones,side,grip,parent)
            curlFingers(bones,side,'open')
          }
          // 오른손은 드라이버로 갓의 나사를 조이는 동작을 한다(왼손은 계속 받침)
          attachScrewdriver(bones.RightHand)
          ceilingFix.current={parent,anchor:anchor.clone(),scale}

        } else setWorkLight(null)
        cineBasePose.current = captureBonePose(bones)
      }
    } else {
      st.current.t = -r * 3 // 시작 시점을 엇갈리게
    }
    return () => {
      mixer.stopAllAction()
      // 멈춘 뒤에도 "이미 재생 중"으로 기억하면 다시 재생하지 않아 T자(기본) 자세로 움직이게 됨 → 기억도 지움
      st.current.action = null
      st.current.clipId = null
    }
  }, [frozen, standing, mixer, clips, spec.model, spec.task, r])

  useFrame(()=>{
    if(!standing&&group.current){retreat.current.from=group.current.getWorldPosition(new Vector3());retreat.current.time=0}
  },-.5)

  // 성능: 화면 밖이거나 멀리 있는 작업자는 자세 계산(IK·애니메이션)을 몇 프레임에 한 번만 한다.
  // 가까이 화면 안의 작업자, 대화 중·사고 장면(frozen)은 매 프레임 그대로.
  const lod = useRef({ acc: 0, n: 0 })
  // A constant animation track may not write its value again on the next tick.
  const idleBase = useMemo(() => ({ active:false, chest:new Quaternion(), waist:new Quaternion() }), [bones])
  useFrame(({ clock, camera }, dt) => {
    const naturalTime=clock.elapsedTime+r*13
    blink.value = shadowState.current.lod === 0 ? blinkAt(naturalTime,r) : 0
    if (!frozen && !standing && group.current && !group.current.userData.talking) {
      const every = workerUpdateEvery(group.current, camera)
      const l = lod.current
      l.acc += dt
      if (++l.n < every) return
      dt = Math.min(l.acc, 0.1); l.acc = 0; l.n = 0
    }
    if (idleBase.active) {
      bones.Spine2?.quaternion.copy(idleBase.chest)
      bones.Spine1?.quaternion.copy(idleBase.waist)
      idleBase.active = false
    }
    if(standing&&group.current){
      dialoguePose.current=null
      restoreBonePose(fallNeutralPose.current)
      const state=retreat.current
      state.time+=Math.min(dt,.1)
      const p=Math.min(1,Math.max(0,(state.time-.25)/1.4)),ease=p*p*(3-2*p)
      group.current.position.set(...spec.pos)
      if(state.from&&spec.retreatAroundFence){
        const from=group.current.parent.worldToLocal(state.from.clone()).toArray()
        const sample=shippingRetreat(from,state.time)
        group.current.position.set(...sample.pos)
        if(sample.moving){
          const step=Math.sin(sample.phase*7)*.26
          bones.LeftUpLeg?.rotateX(step);bones.RightUpLeg?.rotateX(-step)
          bones.LeftLeg?.rotateX(Math.max(0,-step)*1.3);bones.RightLeg?.rotateX(Math.max(0,step)*1.3)
        }
      }else if(state.from&&p<1){
        const target=group.current.getWorldPosition(new Vector3()),from=state.from.clone()
        from.y=target.y
        group.current.position.copy(group.current.parent.worldToLocal(from.lerp(target,ease)))
        const step=Math.sin(p*Math.PI*6)*.22*Math.sin(p*Math.PI)
        bones.LeftUpLeg?.rotateX(step);bones.RightUpLeg?.rotateX(-step)
        bones.LeftLeg?.rotateX(Math.max(0,-step)*1.3);bones.RightLeg?.rotateX(Math.max(0,step)*1.3)
      }
      // Base pose was restored above. Move the ribcage and counterbalance at
      // the waist only after the retreat, leaving feet and work IK untouched.
      if(p===1 && !spec.carry && !st.current.carrying){
        const lean=.023*Math.sin(naturalTime*.88)
        bones.Spine?.rotateZ(lean)
        bones.Spine1?.rotateZ(-lean*.52)
        bones.Spine2?.rotateX(.014*Math.sin(naturalTime*1.72))
      }
      if(group.current.userData.talking){
        const local=group.current.parent.worldToLocal(camera.getWorldPosition(new Vector3())).sub(group.current.position)
        const delta=Math.atan2(Math.sin(Math.atan2(local.x,local.z)-group.current.rotation.y),Math.cos(Math.atan2(local.x,local.z)-group.current.rotation.y))
        group.current.rotation.y+=delta*(1-Math.exp(-dt*7))
        group.current.updateWorldMatrix(true,true)
        lookAtWorkTarget(bones,camera.getWorldPosition(new Vector3()))
      }
      if(box.current&&(st.current.carrying||spec.carry)){
        gripCarton(group.current,bones,box.current.position,scale)
      }
      return
    }
    if(group.current?.userData.talking){
      if(!dialoguePose.current)dialoguePose.current=captureBonePose(bones)
      const hasProps=!!(box.current||toolbox||operationTools||inspectionTools||weldingTools||workLight||workstation.current||cinePose?.program)
      restoreDialoguePose(dialoguePose.current,fallNeutralPose.current,hasProps)
      const local=group.current.parent.worldToLocal(camera.getWorldPosition(new Vector3())).sub(group.current.position)
      const desired=Math.atan2(local.x,local.z),current=group.current.rotation.y
      const delta=Math.atan2(Math.sin(desired-current),Math.cos(desired-current))
      if(spec.foreman)bones.Spine1?.rotateY(Math.max(-.6,Math.min(.6,delta*.5)))
      else if(!hasProps)group.current.rotation.y=current+delta*(1-Math.exp(-dt*7))
      group.current.updateWorldMatrix(true,true)
      lookAtWorkTarget(bones,camera.getWorldPosition(new Vector3()))
      return
    }
    if(dialoguePose.current){restoreBonePose(dialoguePose.current);dialoguePose.current=null}
    if (frozen && cinePose && cineBasePose.current) {
      restoreBonePose(cineBasePose.current)
      const t = cinePose.clock()
      if(['H-CAUGHT-01','H-CAUGHT-02'].includes(cinePose.hazardId)){
        restoreBonePose(fallNeutralPose.current)
        if(cinePose.workFrame.current&&cinePose.root.current)
          applyCaughtWork(bones,cinePose.workFrame.current,cinePose.root.current,cinePose.hazardId,t)
        return
      }
      if(cinePose.program){
        restoreBonePose(fallNeutralPose.current)
        const state=caseMotionAt(cinePose.program,t)
        if(state.walkDistance>0&&(t<11.2||state.backward)){
          const before=(state.backward||state.walkWeight!==undefined)?captureBonePose(bones):null
          mixer.stopAllAction();const walk=mixer.clipAction(clips.walk.clip)
          walk.enabled=true;walk.play();walk.paused=true
          const phase=(state.walkDistance/Math.max(.01,clips.walk.speed*scale))%clips.walk.clip.duration
          walk.time=state.backward?(clips.walk.clip.duration-phase)%clips.walk.clip.duration:phase;mixer.update(0)
          if(before)for(const p of before){
            // walkWeight: 걷기를 마치고 서 있는 자세로 풀기 / backStepWeight: 뒷걸음질 다리만
            const leg=/UpLeg|Leg|Foot|ToeBase/.test(p.bone.name),weight=state.walkWeight??(leg?state.backStepWeight:0)
            p.bone.quaternion.slerp(p.quaternion,1-weight);p.bone.position.lerp(p.position,1-weight)
          }
        }
        if(cinePose.workFrame.current&&cinePose.root.current)applyCaseWorker(bones,cinePose.workFrame.current,cinePose.root.current,cinePose.program,t)
        if(t>=11.9&&!['lathe','roller'].includes(cinePose.program))groundLadderVictim(bones,cinePose.root.current,cinePose.floor)
        return
      }
      if(cinePose.hazardId==='H-FALL-01'){
        const state=pipelineFallAt(t)
        restoreBonePose(fallNeutralPose.current)
        if(t>=PIPE_FALL.walkStart){
          // stopAllAction은 뼈를 바인드(T) 자세로 되돌리므로 선 자세를 먼저 저장한다
          const stand=captureBonePose(bones)
          mixer.stopAllAction()
          const walk=mixer.clipAction(clips.walk.clip)
          walk.enabled=true;walk.play();walk.paused=true
          const d=clips.walk.clip.duration
          walk.time=((state.distance/Math.max(.01,clips.walk.speed*scale))%d+d)%d
          mixer.update(0)
          // 작업 자세에서 걷기로 넘어갈 때만 섞는다(뒷걸음은 걷기 동작을 거꾸로 재생)
          if(state.walkWeight<1)for(const p of stand){p.bone.quaternion.slerp(p.quaternion,1-state.walkWeight);p.bone.position.lerp(p.position,1-state.walkWeight)}
        }
        if(cinePose.workFrame.current)applyPipelineWork(bones,cinePose.workFrame.current,t)
        if(state.air>.3&&cinePose.root.current)groundLadderVictim(bones,cinePose.root.current,cinePose.floor)
        return
      }
      if (cinePose.hazardId === 'H-FIRE-02' && weldingTools && group.current) {
        restoreBonePose(fallNeutralPose.current)
        const state=cinePose.workCycle?co2WorkAt(t):co2CutAt(t)
        if(state.reacting){bones.RightForeArm?.rotateX(-.5);bones.LeftForeArm?.rotateX(-.6)}
        updateWeldingTools(weldingTools,group.current,bones,t,true,{...CO2_GRIP,source:cinePose.workFrame.current,target:state.target,arcOn:state.on&&cinePose.powered!==false,reacting:state.reacting})
        return
      }
      if (cinePose.fx === 'fire' && weldingTools && group.current) {
        const p = Math.max(0,Math.min(1,(t-11.6)/.7)), blend=p*p*(3-2*p)
        if (p > 0) {
          for (const target of fallNeutralPose.current ?? []) {
            target.bone.quaternion.slerp(target.quaternion,blend)
          }
          bones.Spine?.rotateX(-.12*blend)
          bones.LeftArm?.rotateX(-.7*blend)
          bones.LeftForeArm?.rotateX(-1.1*blend)
          bones.RightForeArm?.rotateX(-.65*blend)
          const step=t<13.2 ? Math.sin((t-11.6)*Math.PI*2.5)*.24*blend : 0
          bones.LeftUpLeg?.rotateX(step);bones.RightUpLeg?.rotateX(-step)
          if(cinePose.workFrame.current) lookAtWorkTarget(bones,cinePose.workFrame.current.localToWorld(new Vector3(-1.15,1.2,.35)))
        }
        updateWeldingTools(weldingTools,group.current,bones,t,true,{source:cinePose.workFrame.current,reacting:t>=11.6})
        return
      }
      if (cinePose.hazardId === 'H-COLL-01') {
        // 박스를 든 채 걸어와(carry_walk) 서서 들고 있다가(carry) 무너짐에 맞는다
        const carry=stackCarryAt(t),c=carry.walking?clips.carry_walk:(clips.carry??clips.idle)
        const action=mixer.clipAction(c.clip)
        // 한 번만 켜 두면 다른 곳에서 동작이 멈춰(비활성) 걷기 자세로 굳어 미끄러진다 → 매 프레임 다시 켠다
        mixer.stopAllAction();action.enabled=true;action.play();action.paused=true;st.current.cineAction=action
        action.time=carry.walking?(carry.walkDistance/Math.max(.01,clips.walk.speed*scale))%c.clip.duration:(t*.5)%c.clip.duration
        mixer.update(0)
        applyStackVictimPose(bones,cinePose.root.current,t,fallNeutralPose.current)
        if(carry.held){
          gripCarton(cinePose.root.current,bones,STACK_CARRY.center)
          // 들고 있는 박스는 실제 작업자 위치(손 사이)를 그대로 따라가게, 세계 좌표 자세를 넘겨 준다
          const r=cinePose.root.current;r.updateWorldMatrix(true,false)
          cinePose.body.carton={position:r.localToWorld(STACK_CARRY.center.clone()),quaternion:r.getWorldQuaternion(new Quaternion())}
        }
        if(t>=STACK.contact) groundLadderVictim(bones,cinePose.root.current,cinePose.floor)
        cinePose.root.current.updateWorldMatrix(true,true)
        clearStackWorker(cinePose.root.current,bones,cinePose.workFrame.current,t)
        cinePose.body.current=stackBodyCapsules(bones)
        return
      }
      if (cinePose.hazardId === 'H-ELEC-02') {
        restoreBonePose(fallNeutralPose.current)
        if(cinePose.workFrame.current) applyGranulatorPose(bones,cinePose.workFrame.current,cinePose.root.current,t)
        if(t>=12) groundLadderVictim(bones,cinePose.root.current,cinePose.floor)
        return
      }
      if (cinePose.hazardId === 'H-ELEC-01') {
        restoreBonePose(fallNeutralPose.current)
        if(cinePose.workFrame.current) applyElectricContact(bones,cinePose.workFrame.current,t,cinePose.root.current)
        if(t>=12) groundLadderVictim(bones,cinePose.root.current,cinePose.floor)
        return
      }
      if (cinePose.hazardId === 'H-CHEM-01') {
        const state=chemicalSpillAt(t)
        mixer.stopAllAction();const walk=mixer.clipAction(clips.walk.clip)
        walk.enabled=true;walk.play();walk.paused=true
        walk.time=(state.distance / Math.max(.01,clips.walk.speed*scale)) % clips.walk.clip.duration;mixer.update(0)
        if(t<7.6) restoreBonePose(fallNeutralPose.current)
        if(t>=10.4) {
          const sample=captureBonePose(bones)
          applyLadderFallPose(bones,sample,fallNeutralPose.current,LADDER_FALL.loseBalance+(t-10.4)*1.15)
          groundLadderVictim(bones,cinePose.root.current,cinePose.floor)
        }
        if(!state.released && cinePose.workFrame.current) gripChemicalContainer(bones,cinePose.workFrame.current,t)
        if(t>=11.9) for(const side of ['Left','Right']) {
          const target=bones[`${side}Hand`].getWorldPosition(new Vector3());target.y=cinePose.floor+.08
          reachHand(bones,side,target,Math.min(1,(t-11.9)/.4))
        }
        return
      }
      if (cinePose.fx === 'impact') {
        const state = forkliftCollisionAt(t)
        // 걷기 한 주기를 넘으면 마지막 자세로 굳어 미끄러지므로, 걸은 거리에 맞춰 주기를 반복한다.
        // 걷기 동작이 멈춘(비활성) 상태로 남아 있으면 시간을 바꿔도 자세가 안 바뀌므로 매번 다시 켠다
        restoreBonePose(fallNeutralPose.current)
        if (state.walkDistance > 0) { // 걷기 시작 전에는 선 자세 그대로
          mixer.stopAllAction(); const walk = mixer.clipAction(clips.walk.clip)
          walk.enabled = true; walk.play(); walk.paused = true
          walk.time = (state.walkDistance / Math.max(.01, clips.walk.speed*scale)) % clips.walk.clip.duration; mixer.update(0)
        }
        if (t >= FORKLIFT_HIT) {
          const sample = captureBonePose(bones)
          applyLadderFallPose(bones, sample, fallNeutralPose.current, LADDER_FALL.loseBalance + (t-FORKLIFT_HIT)*1.6)
          if (cinePose.root.current) groundLadderVictim(bones, cinePose.root.current, cinePose.floor)
        }
        return
      }
      if (cinePose.fx === 'tilt-fall') {
        applyLadderFallPose(bones, cineBasePose.current, fallNeutralPose.current, t, true)
        // 균형을 잃기 전까지 나사를 조이다가, 넘어지기 시작하면 그 동작이 풀린다
        if(spec.task==='ceiling_light'&&ceilingFix.current&&t<LADDER_FALL.loseBalance+.5){const f=ceilingFix.current;applyCeilingFix(bones,f.parent,f.anchor,f.scale,t,1-Math.min(1,Math.max(0,(t-LADDER_FALL.loseBalance)/.45)))}
        if(spec.task==='ceiling_light')raiseFallingArms(bones,cinePose.root.current,t)
        if (t >= LADDER_FALL.release && cinePose.root.current) groundLadderVictim(bones, cinePose.root.current, cinePose.floor)
        if (t > LADDER_FALL.land && cinePose.root.current) {
          const blend = Math.min(1,(t-LADDER_FALL.land)/.4)
          for (const side of ['Left','Right']) {
            const hand = bones[`${side}Hand`]
            if (!hand) continue
            const target = hand.getWorldPosition(new Vector3())
            target.y = (cinePose.floor ?? 0) + .08
            reachHand(bones,side,target,blend)
          }
        }
        return
      }
      const p = Math.min(1, Math.max(0, (t - IMPACT + 0.15) / 0.9))
      const e = p * p * (3 - 2 * p)
      // 작업 자세 그대로 굳어 쓰러지지 않게: 관절을 풀어 누운 자세로 바꾸고, 쓰러지는 중에는 무릎이 꺾인다
      relaxFallen(bones, fallNeutralPose.current, e)
      const buckle = Math.sin(Math.PI * e)
      bones.Spine?.rotateX(0.22 * buckle)
      bones.LeftUpLeg?.rotateX(-0.45 * buckle); bones.RightUpLeg?.rotateX(-0.3 * buckle)
      bones.LeftLeg?.rotateX(0.8 * buckle); bones.RightLeg?.rotateX(0.6 * buckle)
      bones.LeftArm?.rotateZ(-0.35 * buckle); bones.RightArm?.rotateZ(0.3 * buckle)
    }
    if(frozen&&!cinePose&&spec.task==='ceiling_light'&&cineBasePose.current){restoreBonePose(cineBasePose.current);const f=ceilingFix.current;if(f)applyCeilingFix(bones,f.parent,f.anchor,f.scale,clock.elapsedTime)}
    if(weldingTools&&group.current&&spec.task==='welding_seam'&&!spec.weld&&!cinePose){
      if(!weldingPose.current){
        mixer.stopAllAction()
        const idle=mixer.clipAction(clips.idle.clip);idle.reset().play();idle.paused=true;mixer.update(0)
        weldingPose.current=captureBonePose(bones)
      }
      restoreBonePose(weldingPose.current)
      group.current.position.set(spec.pos[0],spec.pos[1],spec.pos[2]-.22)
      group.current.rotation.y=spec.yaw*Math.PI/180
      const time=clock.elapsedTime+(spec.operation?.phase??0),work=weldingWorkAt(time)
      updateWeldingTools(weldingTools,group.current,bones,time,true,work)
      return
    }
    if (frozen && weldingTools && group.current) updateWeldingTools(weldingTools, group.current, bones, clock.elapsedTime, true, spec.weld)
    if(frozen&&!cinePose&&group.current&&box.current&&(st.current.carrying||spec.carry)){
      gripCarton(group.current,bones,box.current.position,scale)
    }
    if (frozen || !steps || !group.current) return
    if (toolbox) {
      // 사다리 위 작업자에게 열린 공구함을 내밀고 서 있는다
      // 몸이 흔들리지 않게 선 자세 한 프레임에 고정한다
      play('idle', false, 0); st.current.action.time = 0; st.current.action.paused = true; mixer.update(0)
      holdToolbox(toolbox, group.current, bones, clock.elapsedTime, scale)
      return
    }
    if (spec.operation && operationTools) {
      restoreBonePose(proceduralPose.current)
      // 작업 시계: 사고 영상에서는 영상 시계에 묶어(spec.operation.clock) 녹화할 때마다 같은 자리·같은 동작이 되게
      if(spec.operation.kind==='shipping_packing')packingTime.current+=Math.min(dt,.1)
      const opTime=spec.operation.clock?spec.operation.clock():spec.operation.kind==='shipping_packing'?packingTime.current:clock.elapsedTime
      const cycle=workcellCycle(spec.operation.kind,opTime,spec.operation.phase,spec.operation)
      play(cycle.poseTime != null ? (cycle.poseClip ?? 'pick_up') : cycle.walk ? (cycle.holding ? 'carry_walk' : 'walk') : 'idle')
      if(cycle.poseTime != null){st.current.action.time=cycle.poseTime;st.current.action.paused=true}
      mixer.update(Math.min(dt,.1))
      proceduralPose.current=captureBonePose(bones)
      updateOperator(operationTools,group.current,bones,spec.operation,opTime)
      return
    }
    if (inspectionTools) restoreBonePose(inspectionPose.current)
    dt = Math.min(dt, 0.1)
    const s = st.current
    const g = group.current
    const step = steps[s.step % steps.length]
    s.t += dt
    const next = () => { s.step = (s.step + 1) % steps.length; s.t = 0; s.fired = false }

    if (step.do === 'walk') {
      const id = step.carry ? 'carry_walk' : 'walk'
      const waypoint=workerWaypoint(worldScene,g,step.to,navigation.current,clock.elapsedTime,!!step.carry,stations?[spec.route[0],spec.route.at(-1)]:[])
      if (waypoint.blocked) play(step.carry ? 'carry' : 'idle')
      else if (!waypoint.arrived) play(id)
      const tx=waypoint.target.x,tz=waypoint.target.z
      const dx = tx - g.position.x
      const dz = tz - g.position.z
      const dist = Math.hypot(dx, dz)
      // 방향 전환: 목표 방향으로 부드럽게 회전, 크게 돌 때는 속도를 줄여 발이 미끄러지지 않게
      if (dist > 0.03) {
        const want = Math.atan2(dx, dz)
        const diff = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw))
        s.yaw += Math.sign(diff) * Math.min(Math.abs(diff), dt * 3.5)
        const speed = (clips[id]?.speed || 0.9) * (s.action?.timeScale ?? 1) * (Math.abs(diff) > 0.8 ? 0.25 : 1)
        const stepLen = Math.min(dist, speed * dt)
        g.position.x += (dx / dist) * stepLen
        g.position.z += (dz / dist) * stepLen
      }
      if (waypoint.arrived) next()
    } else if (step.do === 'face') {
      const want = Math.atan2(step.to[0] - g.position.x, step.to[1] - g.position.z)
      let diff = ((want - s.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI
      s.yaw += Math.sign(diff) * Math.min(Math.abs(diff), dt * 3)
      play(s.carrying ? 'carry' : 'idle')
      if (Math.abs(diff) < 0.05) next()
    } else if (step.do === 'play') {
      play(step.clip, step.once)
      const ts = s.action?.timeScale || 1
      const dur = (step.once ? clips[step.clip]?.clip.duration ?? 2 : step.dur) / (step.once ? ts : 1)
      if (step.event && !s.fired && s.t >= step.event.at / (step.once ? ts : 1)) {
        s.fired = true
        if (step.event.act === 'grab') s.carrying = true
        if (step.event.act === 'release' && box.current) {
          s.carrying = false
          // 내려놓은 박스: 손을 떠난 높이에서 적재대 위로 내려앉음
          s.dropFrom = stations.drop.pos.clone()
          s.dropped = true
        }
      }
      if (s.t >= dur) next()
    }
    g.rotation.y = s.yaw
    mixer.update(dt)
    if(s.clipId==='idle' && !inspectionTools && !s.carrying && !workstation.current){
      idleBase.active = true
      if (bones.Spine2) idleBase.chest.copy(bones.Spine2.quaternion)
      if (bones.Spine1) idleBase.waist.copy(bones.Spine1.quaternion)
      bones.Spine2?.rotateX(.012*Math.sin(naturalTime*1.72))
      bones.Spine1?.rotateZ(.018*Math.sin(naturalTime*.88))
    }
    if (inspectionTools) {
      inspectionPose.current = captureBonePose(bones)
      updateInspection(inspectionTools, g, bones, step, s.t, scale)
    }
    if (workstation.current && behavior === 'work') updateWorkstationMouse(workstation.current, bones)

    // 박스: 공급대 위에서 대기 → 집는 순간 두 손 사이에 붙음 → 놓는 순간 적재대 위로 → 출발점에 돌아오면 다음 박스가 공급대에
    const b = box.current
    if (b && (stations || spec.carry)) {
      if (s.carrying || !stations) {
        b.position.copy(step.transfer ? transferBoxPosition(step.transfer, s.t, scale) : new Vector3(0, 1.15*scale, .30*scale))
        b.rotation.set(0, 0, 0)
        gripCarton(g, bones, b.position, scale)
      } else {
        if (s.dropped && step.do === 'walk' && s.step === 0) s.dropped = false // 다음 박스
        const at = s.dropped ? stations.drop : stations.supply
        tmp.copy(at.pos)
        if (s.dropped && s.dropFrom) {
          s.dropFrom.lerp(at.pos, Math.min(1, dt * 10)) // 손에서 적재대로 살짝 내려앉음
          tmp.copy(s.dropFrom)
        }
        g.worldToLocal(tmp)
        b.position.copy(tmp)
        b.rotation.set(0, at.yaw - s.yaw, 0)
        if (step.transfer) {
          const contact = step.transfer === 'pick' ? Math.min(1, s.t / .8) : Math.max(0, 1 - (s.t - TRANSFER_EVENT) / .9)
          gripCarton(g, bones, b.position, scale, contact)
        }
      }
    }
    if (weldingTools) updateWeldingTools(weldingTools, g, bones, clock.elapsedTime, spec.task === 'welding_seam')
  })

  const m = clips.metrics
  return (
    <>
    <WorkQuality.Provider value={detailed}>
    {/* 운반 받침대: 공급대(박스 쌓여 있음) / 적재대 — 월드에 고정 */}
    {stations && (
      <>
        <group position={[stations.supply.pos.x, 0, stations.supply.pos.z]}>
          <Stand top={stations.supply.top} yaw={stations.supply.yaw} depth={stations.supply.depth} />
        </group>
        <group position={[stations.drop.pos.x, 0, stations.drop.pos.z]}>
          <Stand top={stations.drop.top} yaw={stations.drop.yaw} depth={stations.drop.depth} />
        </group>
      </>
    )}
    <group ref={group} userData={dialogueData} position={spec.pos} rotation-y={(spec.yaw * Math.PI) / 180}>
      <primitive object={model} />
      {workLight && (cinePose?.fx === 'tilt-fall'
        ? createPortal(<CeilingWorkLight pos={workLight.worldPos} suspension={workLight.suspension} />, worldScene)
        : <CeilingWorkLight {...workLight} />)}
      {inspectionTools && !frozen && <primitive object={inspectionTools} />}
      {/* 동작과 맞물리는 물건 (작업자 키에 맞춰 같은 배율) */}
      <group scale={scale}>
        {behavior === 'work' && m.typing && <Workstation hips={m.typing.hips} typing={m.typing} workstationRef={workstation} />}
        {/* 전용 용접 장면의 설비는 현장에 고정되어 있으므로 작업자에 기본 작업대를 붙이지 않는다. */}
        {behavior === 'weld' && !['welding_seam', 'co2_hole'].includes(spec.task) && m.panel && <WeldJig hand={m.panel.r} />}
      </group>
      {/* 클릭 판정용 투명 캡슐 */}
      {/* onSelect 가 없으면(문제 물체에 딸린 사람) 클릭이 부모(문제 물체)로 전달됨 */}
      <mesh position={[0, 0.9, 0]} visible={false}
        onClick={onSelect ? (e) => { e.stopPropagation(); onSelect() } : undefined}
        onPointerOver={onHover ? (e) => { e.stopPropagation(); onHover(true) } : undefined}
        onPointerOut={onHover ? () => onHover(false) : undefined}>
        <cylinderGeometry args={[0.32, 0.32, 1.8, 8]} />
        <meshBasicMaterial />
      </mesh>
      {(stations || spec.carry) && (
        <mesh ref={box} castShadow {...carton} dispose={null}>
          {detailed && <mesh position={[0, BOX_H / 2 + 0.001, 0]}>
            <boxGeometry args={[0.42, 0.001, 0.045]} />
            <meshStandardMaterial color="#d2b990" roughness={0.6} />
          </mesh>}
        </mesh>
      )}
      {weldingTools && <primitive object={weldingTools} />}
      {operationTools && <primitive object={operationTools} />}
      {toolbox && !frozen && <primitive object={toolbox} />}
      {ring}
      {label}
    </group>
    </WorkQuality.Provider>
    </>
  )
}

export const isCharacter = (model) => model.startsWith('characters/')
