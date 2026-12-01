import { updateOperationMachine } from './workcellMotion.js'
import { updateStockProcess } from './productionMotion.js'
import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'

// 기계·작업자 움직임 (매 프레임 노드 위치·회전을 바꿈)
//
// 기계 (모델 파일로 자동 판단)
//   press.glb    : 가동 중(power_on && !maintenance)이면 슬라이드가 오르내리고 플라이휠이 회전. 정비 중·전원 차단이면 멈춤
//   conveyor.glb : 벨트 위 박스(cargo_1, cargo_2)가 +X 방향으로 흘러가고 끝에서 다시 처음으로
//   cnc.glb      : 주축(spindle) 회전
// 작업자·차량 (맵 JSON 의 spec.anim / spec.path)
//   walk    : 팔다리 흔들기 + path 를 따라 이동 (path 가 있으면 지게차도 이동)
//   work    : 작업대에서 손을 번갈아 움직임
//   weld    : 토치 끝 불꽃(spark) 깜박임 + 손 미세 떨림
//   inspect : 서류를 보며 몸을 천천히 좌우로 돌림
// 문제 상황에 딸린 사람(hazard.attach)은 움직이지 않는다.

const PARTS = ['arm_l', 'arm_r', 'leg_l', 'leg_r', 'slide', 'flywheel', 'cargo_1', 'cargo_2', 'spindle', 'spark']
const BELT_HALF = 1.35 // 컨베이어 벨트 위 박스가 오갈 X 범위 (±)

function seed(spec) {
  const [x, , z] = spec.pos
  return Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 10
}

function buildPath(points) {
  const pts = points.map(([x, z]) => ({ x, z }))
  const segs = []
  let total = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    segs.push({ a, b, len, start: total })
    total += len
  }
  return { segs, total }
}

function machineKind(url, nodes) {
  if (url.endsWith('/press.glb')) return nodes?.power_on && !nodes?.maintenance ? 'press' : null
  if (url.endsWith('/conveyor.glb')) return nodes?.stopped || nodes?.power_on===false || nodes?.isolated ? null : 'conveyor'
  if (url.endsWith('/cnc.glb')) return 'cnc'
  return null
}

export function useAnimated(groupRef, model, spec, nodes, url, enabled = true) {
  const rig = useMemo(() => {
    const out = {}
    for (const n of PARTS) {
      const o = model.getObjectByName(n)
      if (o) out[n] = { o, rot: o.rotation.clone(), pos: o.position.clone() }
    }
    return out
  }, [model])
  const path = useMemo(() => (spec.path?.length > 1 ? buildPath(spec.path) : null), [spec.path])
  const phase = useMemo(() => seed(spec), [spec])
  const machine = machineKind(url, nodes)
  const anim = spec.anim

  useFrame(({ clock }, dt) => {
    if (!enabled) return
    const t = clock.elapsedTime + phase
    const r = rig
    if(spec.stockProcess)updateStockProcess(model,spec.stockProcess,clock.elapsedTime)

    // ---------------- 기계
    if (spec.operation) {
      updateOperationMachine(model,spec.operation,clock.elapsedTime,dt)
    } else if (machine === 'press') {
      if (r.slide) r.slide.o.position.y = r.slide.pos.y - 0.11 * (0.5 - 0.5 * Math.cos(t * 4))
      if (r.flywheel) r.flywheel.o.rotation.x += dt * 5
    } else if (machine === 'conveyor') {
      for (const [k, off] of [['cargo_1', 0], ['cargo_2', 1.4]]) {
        const c = r[k]
        if (!c) continue
        const span = BELT_HALF * 2
        c.o.position.x = -BELT_HALF + ((((t * 0.35 + off) % span) + span) % span)
      }
    } else if (machine === 'cnc') {
      if (r.spindle) r.spindle.o.rotation.y += dt * 18
    }

    // ---------------- 작업자
    if (anim === 'walk') {
      const s = Math.sin(t * 6)
      if (r.leg_l) r.leg_l.o.rotation.x = s * 0.45
      if (r.leg_r) r.leg_r.o.rotation.x = -s * 0.45
      if (r.arm_l) r.arm_l.o.rotation.x = -s * 0.35
      if (r.arm_r) r.arm_r.o.rotation.x = s * 0.35
    } else if (anim === 'work') {
      if (r.arm_l) r.arm_l.o.rotation.x = r.arm_l.rot.x + Math.sin(t * 2.2) * 0.18
      if (r.arm_r) r.arm_r.o.rotation.x = r.arm_r.rot.x + Math.sin(t * 2.2 + 1.7) * 0.18
    } else if (anim === 'weld') {
      if (r.arm_r) r.arm_r.o.rotation.x = r.arm_r.rot.x + Math.sin(t * 9) * 0.03
      if (r.spark) {
        const on = Math.sin(t * 37) + Math.sin(t * 23) > 0.2
        r.spark.o.visible = on
        r.spark.o.scale.setScalar(on ? 0.7 + Math.random() * 0.9 : 0.01)
      }
    } else if (anim === 'inspect' && groupRef.current) {
      groupRef.current.rotation.y = (spec.yaw * Math.PI) / 180 + Math.sin(t * 0.5) * 0.45
      if (r.arm_r) r.arm_r.o.rotation.x = r.arm_r.rot.x + Math.sin(t * 0.8) * 0.08
    }

    // ---------------- 경로 이동 (걷는 사람·지게차)
    if (path && groupRef.current) {
      const speed = spec.speed ?? 1.1
      const d = (t * speed) % path.total
      const seg = path.segs.find((sg) => d >= sg.start && d < sg.start + sg.len) ?? path.segs[0]
      const k = seg.len ? (d - seg.start) / seg.len : 0
      const x = seg.a.x + (seg.b.x - seg.a.x) * k
      const z = seg.a.z + (seg.b.z - seg.a.z) * k
      groupRef.current.position.x = x
      groupRef.current.position.z = z
      // fixedYaw: 방향은 그대로 두고 위치만 오감 (천장크레인 거더처럼 앞뒤로 미끄러지는 설비)
      if (!spec.fixedYaw) groupRef.current.rotation.y = Math.atan2(seg.b.x - seg.a.x, seg.b.z - seg.a.z) + ((spec.pathYaw ?? 0) * Math.PI) / 180
    }
  })
}
