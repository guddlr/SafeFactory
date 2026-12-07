import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { AnimationMixer, Vector3 } from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { player, WALK_SPEED, RUN_SPEED, JUMP_SPEED } from './playerState.js'
import { gripTool } from './handGrip.js'

// 1인칭 플레이어의 몸 (Mixamo Ch18). 카메라(눈) 바로 뒤·아래에 서서 내가 움직이는 대로
// 서기 → 걷기 → 달리기 동작을 속도에 맞춰 섞고, 점프는 실제 점프 동작(Mixamo)을 공중에 뜬 정도에 맞춰 재생한다.
// 머리는 시야를 가리지 않게 숨기고, 내려다보면 몸·다리가 보이며 그림자도 진다.
const BASE = '/models/characters/real/'
// run = Standard Run (팔꿈치를 굽혀 앞뒤로 흔드는 달리기), jump = Jumping (제자리 점프), runJump = Running Jump (달리다 뛰는 점프)
const ANIMS = { idle: 'anim/idle.glb', walk: 'anim/walk.glb', run: 'anim/run.glb', jump: 'anim/jump.glb', runJump: 'anim/run_jump.glb' }
// 점프 동작에서 공중 구간(발이 떨어진 때 → 닿는 때)과 착지 구간(무릎으로 받고 일어서는 때)의 클립 시간(초).
// 엉덩이 높이 곡선을 재서 정했다: Jumping 0.46초 도약·1.10초 착지, Running Jump 0초~0.72초 공중
// landMix: 착지 자세를 얼마나 섞을지. Jumping 원본은 큰 점프라 착지 때 깊게 쪼그려 앉으므로 게임의 낮은 점프(0.46 m)에 맞게 줄인다
const JUMPS = { stand: { clip: 'jump', air: [0.52, 1.08], land: [1.10, 1.5], landMix: 0.5 }, run: { clip: 'runJump', air: [0.0, 0.72], land: [0.72, 0.9], landMix: 1 } }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// 동작 클립을 Ch18 뼈 이름(mixamorig…)에 맞추고, 앞으로 나아가는 이동(루트 모션)은 빼서 제자리 동작으로 만든다.
// 빼기 전에 잰 이동 속도(m/s)는 재생 속도를 걷는 속도에 맞추는 데 쓴다.
// 점프 동작은 몸이 떠오르는 높이를 게임의 점프(중력)가 맡으므로, 엉덩이가 처음 높이보다 올라가는 부분도 뺀다
// (웅크리며 내려가는 부분은 남긴다).
function inPlace(clip, scale, noLift = false) {
  const c = clip.clone()
  let speed = 0
  for (const tr of c.tracks) {
    tr.name = tr.name.replace(/^mixamorig\d+/, 'mixamorig')
    if (!tr.name.endsWith('Hips.position')) continue
    const v = tr.values, n = tr.times.length, T = tr.times[n - 1] || 1
    const dx = v[(n - 1) * 3] - v[0], dz = v[(n - 1) * 3 + 2] - v[2]
    speed = Math.hypot(dx, dz) / T * scale // 뼈 부모 단위 → 월드(m) 환산은 아래 unit 으로 보정
    const x0 = v[0], y0 = v[1], z0 = v[2]
    for (let k = 0; k < n; k++) { v[k * 3] = x0; v[k * 3 + 2] = z0; if (noLift) v[k * 3 + 1] = Math.min(v[k * 3 + 1], y0) }
  }
  return { clip: c, speed }
}

export default function PlayerBody({ eye = 1.6 }) {
  const body = useGLTF(BASE + 'ch18.glb')
  const idle = useGLTF(BASE + ANIMS.idle), walk = useGLTF(BASE + ANIMS.walk), run = useGLTF(BASE + ANIMS.run)
  const jump = useGLTF(BASE + ANIMS.jump), runJump = useGLTF(BASE + ANIMS.runJump)
  const group = useRef()
  const rig = useMemo(() => {
    const model = cloneSkinned(body.scene)
    const bones = {}
    model.traverse(o => {
      if (o.isBone) bones[o.name.replace(/^mixamorig\d*/, '')] = o
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false }
    })
    // 키를 눈높이에 맞춘다: 서 있는 자세의 머리 뼈 높이 + 눈까지 약 7 cm
    model.updateMatrixWorld(true)
    const head = bones.Head ? bones.Head.getWorldPosition(new Vector3()).y : 1.6
    const scale = eye / (head + 0.07)
    model.scale.setScalar(scale)
    const mixer = new AnimationMixer(model)
    const unit = 1 // 클립 위치 단위는 모델과 같다 (scale 은 걸음 속도 계산에만 곱함)
    const make = (g, noLift) => { const r = inPlace(g.animations[0], scale * unit, noLift); const a = mixer.clipAction(r.clip); a.play(); a.setEffectiveWeight(0); return { action: a, speed: r.speed } }
    const clips = { idle: make(idle), walk: make(walk), run: make(run), jump: make(jump, true), runJump: make(runJump, true) }
    // 점프 동작은 시간이 저절로 흐르지 않고, 매 프레임 공중에 뜬 정도에 맞춰 시간을 정해 준다
    for (const k of ['jump', 'runJump']) clips[k].action.paused = true
    clips.idle.action.setEffectiveWeight(1)
    return { model, bones, mixer, clips, scale }
  }, [body, idle, walk, run, jump, runJump, eye])
  useEffect(() => () => rig.mixer.stopAllAction(), [rig])

  const fwd = useMemo(() => new Vector3(), [])
  const jumpKind = useRef('stand'), wasAir = useRef(false)
  // 3인칭에서 몸 전체가 바라보는 방향 (가는 쪽으로 부드럽게 돈다)
  const bodyYaw = useRef(null)
  const v = useMemo(() => ({ f: new Vector3(), r: new Vector3(), u: new Vector3(), palm: new Vector3(), x: new Vector3(), z: new Vector3(), fingers: new Vector3(), across: new Vector3() }), [])
  useFrame(({ camera }, dt) => {
    const g = group.current
    if (!g) return
    g.visible = player.active
    if (!player.active) return
    const { mixer, clips, bones } = rig
    // 걷기·달리기 섞기: 0 → 걷는 속도까지 서기→걷기, 그 위로 걷기→달리기
    const s = player.speed, inAir = player.air > 0.01
    const third = player.view === 'third'
    // 3인칭은 몸 전체를 가는 쪽으로 돌려 앞으로 걷는다 (뒷걸음·옆걸음 없음)
    const back = !third && Math.abs(player.moveYaw) > 2.0 && s > 0.3
    const move = smooth(0.15, 1.2, s), runW = smooth(WALK_SPEED * 1.05, RUN_SPEED * 0.9, s)
    // 점프: 뛰는 순간 움직이고 있었으면 달리기 점프, 서 있었으면 제자리 점프.
    // 공중 구간은 위로 솟는 속도로 진행도를 정해(0 = 발 뗌, 0.5 = 꼭대기, 1 = 착지) 그 시간의 자세를 보이고,
    // 땅에 닿으면 착지 구간(무릎으로 받고 일어서기)을 이어 재생하면서 걷기·달리기로 넘어간다
    if (inAir && !wasAir.current) jumpKind.current = s > 1.2 ? 'run' : 'stand'
    wasAir.current = inAir
    const J = JUMPS[jumpKind.current], landDur = J.land[1] - J.land[0]
    let jumpW = 0, jumpTime = 0
    if (inAir) {
      const p = Math.min(1, Math.max(0, (JUMP_SPEED - player.vy) / (2 * JUMP_SPEED)))
      jumpW = 1; jumpTime = J.air[0] + p * (J.air[1] - J.air[0])
    } else if (player.landT < landDur) {
      jumpW = J.landMix * (1 - smooth(landDur * (move > 0.3 ? 0.15 : 0.3), landDur, player.landT)); jumpTime = J.land[0] + player.landT
    }
    for (const k of ['jump', 'runJump']) {
      const a = clips[k].action, on = k === J.clip
      a.setEffectiveWeight(on ? jumpW : 0); if (on) a.time = jumpTime
    }
    const ground = 1 - jumpW
    clips.idle.action.setEffectiveWeight((1 - move) * ground)
    clips.walk.action.setEffectiveWeight(move * (1 - runW) * ground)
    clips.run.action.setEffectiveWeight(move * runW * ground)
    const dir = back ? -1 : 1
    clips.walk.action.timeScale = dir * Math.max(0.4, s / Math.max(0.5, clips.walk.speed || 1.4))
    clips.run.action.timeScale = dir * Math.max(0.5, s / Math.max(1, clips.run.speed || 4))
    mixer.update(Math.min(dt, 0.1))

    // 몸 위치·방향: 1인칭은 카메라가 머리 바로 앞에 오도록 몸을 뒤로, 3인칭은 눈 바로 아래에 몸 전체를 세운다
    const behind = third ? 0.05 : 0.15
    fwd.set(Math.sin(player.yaw), 0, Math.cos(player.yaw))
    g.position.set(player.feet[0] - fwd.x * behind, player.feet[1], player.feet[2] - fwd.z * behind)
    if (third) {
      // 3인칭: 움직이는 동안 몸 전체(머리·상체·다리)를 이동 방향으로 부드럽게 돌린다. 멈추면 마지막 방향 그대로 선다
      if (bodyYaw.current == null) bodyYaw.current = player.yaw
      if (s > 0.3) {
        const goal = player.yaw + player.moveYaw
        const d = Math.atan2(Math.sin(goal - bodyYaw.current), Math.cos(goal - bodyYaw.current))
        bodyYaw.current += d * Math.min(1, dt * 10)
      }
      g.rotation.y = bodyYaw.current
    } else {
      bodyYaw.current = player.yaw
      g.rotation.y = player.yaw
      // 1인칭 옆걸음·뒷걸음: 골반(다리)은 가는 쪽으로 틀고 상체는 다시 앞을 보게 (시야가 돌지 않게)
      let twist = 0
      if (s > 0.3) twist = back ? Math.atan2(Math.sin(player.moveYaw - Math.PI), Math.cos(player.moveYaw - Math.PI)) : player.moveYaw
      twist = Math.max(-1.1, Math.min(1.1, twist)) * move
      if (bones.Hips && twist) { bones.Hips.rotateY(twist); bones.Spine?.rotateY(-twist * 0.55); bones.Spine1?.rotateY(-twist * 0.45) }
    }

    // 1인칭 팔: 걷기 동작 그대로면 팔이 옆구리에 늘어져 시야 끝에 손 하나만 어색하게 걸린다.
    // 서서 앞을 볼 때는 두 손을 시야 아래쪽 앞에 가볍게 들고(손가락은 살짝 굽힘),
    // 걷거나 뛰기 시작하면 원래 걷기·달리기 동작처럼 팔을 앞뒤로 흔들며 간다.
    // 발밑을 내려다볼 때도 원래 동작으로 돌아가 몸·다리가 보이게 한다.
    if (!third) {
      camera.getWorldDirection(v.f)
      const ready = (1 - smooth(-0.62, -0.95, v.f.y)) * (1 - smooth(0.1, 0.8, s)) * (1 - jumpW)
      if (ready > 0.01) {
        g.updateMatrixWorld(true)
        v.r.crossVectors(v.f, camera.up).normalize(); v.u.crossVectors(v.r, v.f).normalize()
        for (const [side, sign] of [['Right', 1], ['Left', -1]]) {
          v.palm.copy(camera.position).addScaledVector(v.f, 0.42).addScaledVector(v.r, sign * 0.15).addScaledVector(v.u, -0.2)
          // 손가락은 앞쪽, 손바닥은 안쪽·아래를 향하게
          v.fingers.copy(v.f).addScaledVector(v.r, -sign * 0.25).normalize()
          v.z.copy(v.u).multiplyScalar(-0.6).addScaledVector(v.r, -sign * 0.8).normalize()
          v.x.crossVectors(v.fingers, v.z).normalize()
          v.across.copy(v.x).multiplyScalar(side === 'Right' ? -1 : 1)
          const hand = bones[side + 'Hand']
          const before = ready < 0.99 && hand ? [bones[side + 'Arm'].quaternion.clone(), bones[side + 'ForeArm'].quaternion.clone(), hand.quaternion.clone()] : null
          gripTool(bones, side, v.palm, v.across, v.fingers, false, 0.8, 'relaxed')
          if (before) [bones[side + 'Arm'], bones[side + 'ForeArm'], hand].forEach((b, i) => b.quaternion.slerpQuaternions(before[i], b.quaternion.clone(), ready))
        }
      }
    }
    // 1인칭에서는 내 머리를 숨긴다 (시야 가림 방지), 3인칭에서는 보인다
    if (bones.Head) bones.Head.scale.setScalar(third ? 1 : 0.001)
  })
  return <group ref={group} visible={false} userData={{ noCollide: true }}><primitive object={rig.model} /></group>
}

useGLTF.preload(BASE + 'ch18.glb')
