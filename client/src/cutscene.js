import {STACK,stackAngleAt,stackVictimAt} from './stackCollapse.js'
import { electricContactAt } from './electricContact.js'
import {pipelineFallAt,PIPE_FALL} from './pipelineFall.js'
// 사고 장면(컷신) 카메라 컷 계산 — 모든 상황 맵 공통
// 위험 설비의 위치·방향(사례별 변형 후)으로 컷을 만든다:
//  재생은 CINE_START(1.5초)부터 → 암전까지 13초. 대본 시각 기준: 0~9초 상황(전경 → 클로즈업 → 옆 전경) / 9~14.5초 사고 순간(낮은 컷 → 반대편 → 긴장·흔들림) / 14.5초 암전 / 15초 결과 / 20초 버튼
// 대본(자막·연출 종류)은 shared/cutscenes.json (위험요소 id 별)
import { radius } from './caseVariant.js'
import { ladderFallAt, ladderTiltAt } from './ladderFall.js'

// 플레이 카메라 화각: 60°는 광각 왜곡이 커서 사진같은 55°로 (컷신 각 샷은 42~55°)
export const PLAY_FOV = 55
export const CUT = { moment: 9, blackout: 14.5, result: 15, button: 20, sound: 9 } // sound: 효과음 시작 → 암전(blackout)에 충격음
// 영상은 START 초부터 재생한다(앞 1.5초의 설정 컷을 덜어 암전까지 13초)
export const CINE_START = 1.5
export const BEATS = [[0, 9, 'c1'], [9, 14.5, 'c2']] // [시작, 끝, 자막 키]

// 바라볼 높이 (사람이 높은 곳에 있는 설비는 위로)
const FOCUS_Y = { platform_edge: 2.2, ladder: 1.7, electric_panel: 1.4, confined_tank: 1.3, chem_shelf: 1.2, gas_cylinders: 1.0, forklift_aisle: 1.1 }
const stem = (m) => m.split('/').pop().replace('.glb', '')
const BOUND = { x: 11.2, z: 19.2, y0: 0.4, y1: 7 }

/** 위험 설비 로컬 좌표(x, y, z) → 월드 좌표 (모델 정면 = 로컬 +Z, yaw 도) */
export function toWorld(h, [x, y, z]) {
  const a = (h.yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  return [h.pos[0] + x * c + z * s, y, h.pos[2] - x * s + z * c]
}

const clamp = ([x, y, z]) => [Math.max(-BOUND.x, Math.min(BOUND.x, x)), Math.max(BOUND.y0, Math.min(BOUND.y1, y)), Math.max(-BOUND.z, Math.min(BOUND.z, z))]

/** 상황(sc) → 컷 목록 [{ from, to, pos:[a,b], look:[a,b], fov, shake }] (월드 좌표) */
export function buildShots(sc, fx) {
  const h = sc.hazard
  if(h.program){
    const high=['roof','grating'].includes(h.program),y=high?3.2:1.2
    const shot=(from,to,a,b,look)=>({from,to,pos:[clamp(toWorld(h,a)),clamp(toWorld(h,b))],look:[toWorld(h,look),toWorld(h,look)],fov:52})
    if(h.program==='hoist')return [
      shot(0,4,[4.6,3.3,5.2],[4.2,3,5],[0,1.6,0]),
      shot(4,9,[2.6,2.4,3.5],[2.4,2.2,3.4],[.4,1.4,.4]),
      shot(9,11.6,[2.4,2.2,3.4],[3.4,2.8,4.8],[.5,1.2,.65]),
      shot(11.6,14.9,[3.4,2.8,4.8],[4,2.9,6.3],[.8,.65,1.9]),
    ]
    if(h.program==='lathe')return [
      shot(0,4,[3,2.5,3.6],[2.8,2.3,3.2],[0,1.1,0]),
      shot(4,9,[1.6,2.1,2.3],[1.4,1.9,2],[0,1.2,0]),
      shot(9,11.2,[1.35,1.85,1.7],[1.1,1.7,1.4],[0,1.2,.12]),
      shot(11.2,12.3,[1.1,1.7,1.4],[.9,1.6,1.2],[0,1.2,.12]),
      shot(12.3,14.9,[.9,1.6,1.2],[1.25,1.85,1.8],[0,1.15,.25]),
    ]
    if(h.program==='roller')return [
      shot(0,4,[3,2.5,3.6],[2.8,2.3,3.2],[0,1.1,0]),
      shot(4,9,[1.6,2.1,2.3],[1.4,1.9,2],[0,1.2,0]),
      shot(9,12.2,[1.4,2.3,1.2],[1.0,2.3,.65],[0,1.25,0]),
      shot(12.2,14.9,[1.0,2.3,.65],[1.2,2.35,.75],[0,1.15,.1]),
    ]
    if(h.program==='roof')return [
      shot(0,4,[8,6.8,9],[6.8,6.2,8],[0,2.6,-1]),
      shot(4,9,[2.6,4.4,3.5],[2.4,4.2,3.4],[0,3.2,.2]),
      shot(9,11.6,[2.4,4.2,3.4],[1.2,6,2],[0,2.8,0]),
      shot(11.6,12.2,[1.2,6,2],[1,5.8,1.8],[0,1.8,0]),
      shot(12.2,14.9,[3,1.2,6.5],[2.6,1.1,6.2],[.6,.55,.65]),
    ]
    // 뒷걸음질 후 쓰러지는 장면: 마지막 컷은 물러난 자리(뒤쪽 바닥)를 비춘다
    if(['silo','stove'].includes(h.program))return [shot(0,4,[4.6,y+2.1,5.2],[4.2,y+1.8,5],[0,y,0]),shot(4,9,[2.6,y+1,3.5],[2.4,y+.8,3.4],[0,y,.2]),shot(9,11.6,[2.4,y+.8,3.4],[3.2,y+1.3,4.2],[0,y,.4]),shot(11.6,14.9,[3.2,y+1.3,4.2],[3.6,y+1.9,3.9],[0,.4,1.6])]
    return [shot(0,4,[4.6,y+2.1,5.2],[4.2,y+1.8,5],[0,y,0]),shot(4,9,[2.6,y+1,3.5],[2.4,y+.8,3.4],[0,y,.2]),shot(9,11.6,[2.4,y+.8,3.4],[3.4,y+1.4,4.8],[0,y,.25]),shot(11.6,14.9,[3.4,y+1.4,4.8],high?[4.4,1.8,4.5]:[3.6,y+1.5,5.3],[high?.6:0,high?.55:.7,.65])]
  }
  const fy = FOCUS_Y[stem(h.model)] ?? 1.0
  const k = Math.max(1, radius(h) / 1.2) // 큰 설비일수록 멀리서
  const W = (x, y, z) => clamp(toWorld(h, [x * k, y, z * k]))
  const center = toWorld(h, [0, fy, 0])
  const cam = sc.camera.pos
  const toward = (f) => clamp([cam[0] + (center[0] - cam[0]) * f, cam[1] + 1.4 - f, cam[2] + (center[2] - cam[2]) * f])
  if(h.id==='H-CAUGHT-02'){
    const shot=(from,to,a,b)=>({from,to,pos:[clamp(toWorld(h,a)),clamp(toWorld(h,b))],look:[toWorld(h,[.05,1.08,.32]),toWorld(h,[.05,1.08,.32])],fov:45})
    return [shot(0,4,[2.8,2.1,3.2],[2.5,2,3]),shot(4,9,[1.6,1.7,2.1],[1.4,1.6,1.9]),shot(9,11.3,[1.4,1.6,1.9],[1.1,1.45,.8]),shot(11.3,14.9,[1.1,1.45,.8],[1.35,1.6,1.2])]
  }
  if(h.id==='H-CAUGHT-01'){
    const shot=(from,to,a,b)=>({from,to,pos:[clamp(toWorld(h,a)),clamp(toWorld(h,b))],look:[toWorld(h,[1.32,.88,.34]),toWorld(h,[1.32,.88,.34])],fov:48})
    return [shot(0,4,[3,2.5,3.6],[2.8,2.3,3.4]),shot(4,9,[2.7,1.9,3.1],[2.5,1.8,2.9]),shot(9,11.6,[2.3,1.6,2.1],[2.1,1.45,1.65]),shot(11.6,12.4,[2.1,1.45,1.65],[2,1.35,1.45]),shot(12.4,14.9,[2,1.35,1.45],[2.25,1.65,1.9])]
  }
  if(h.id==='H-FALL-01'){
    const shot=(from,to,a,b,look)=>({from,to,pos:[clamp(toWorld(h,a)),clamp(toWorld(h,b))],look:[toWorld(h,look),toWorld(h,look)],fov:52})
    return [shot(0,4,[-3.6,3.8,4.8],[-3.3,3.5,4.4],[-.7,1.7,.1]),
      shot(4,8,[-2.7,3.1,3.5],[-2.5,3,3.3],[-.9,2.1,-.1]),
      shot(8,10.5,[-2.5,3,3.3],[-2.4,3.5,3.6],[-.4,1.5,.35]),
      shot(10.5,14.9,[-2.4,3.5,3.6],[-2.3,3.6,3.5],[0,.65,.35])]
  }
  if(h.id==='H-FIRE-02') {
    const shot=(from,to,a,b,look)=>({from,to,pos:[clamp(toWorld(h,a)),clamp(toWorld(h,b))],look:[toWorld(h,look),toWorld(h,look)],fov:48})
    return [
      shot(0,4,[3.8,2.4,4.7],[3.5,2.2,4.4],[.7,1,1.3]),
      shot(4,9.5,[2.7,1.6,3.0],[2.5,1.5,2.9],[1.3,.85,1.3]),
      shot(9.5,11.1,[2.5,1.5,2.9],[3.2,2,3.7],[1.3,.85,1.3]),
      shot(11.1,14.9,[3.2,2,3.7],[3.7,2.2,4.6],[1.3,1,1.7]),
    ]
  }
  if (h.id === 'H-COLL-01') {
    const shot=(from,to,a,b,look)=>({from,to,pos:[clamp(toWorld(h,a)),clamp(toWorld(h,b))],look:[toWorld(h,look),toWorld(h,look)],fov:55})
    return [
      shot(0,5,[4.6,3.2,5.4],[4.3,3,5.2],[.5,1,.5]),
      shot(5,10.5,[4.3,3,5.2],[4.2,2.8,5.2],[.5,1,.7]),
      shot(10.5,12.5,[4.2,2.8,5.2],[4.6,2.8,5.7],[1,.8,1.2]),
      shot(12.5,14.9,[4.6,2.8,5.7],[4.8,3.2,6.2],[.8,.45,1.8]),
    ]
  }
  if (h.id === 'H-ELEC-02') {
    const shot=(from,to,a,b,look)=>({from,to,pos:[clamp(toWorld(h,a)),clamp(toWorld(h,b))],look:[toWorld(h,look),toWorld(h,look)],fov:48})
    return [
      shot(0,4,[3.4,2.4,3.9],[3.1,2.2,3.7],[0,1,.4]),
      shot(4,9,[2.3,2.05,3.2],[2.1,1.9,3.0],[0,1.18,.65]),
      shot(9,11.6,[2.1,1.9,3.0],[1.9,1.8,2.8],[.25,1.1,.64]),
      shot(11.6,14.9,[2.4,2.1,3.8],[2.7,2.2,4.5],[0,.7,1.7]),
    ]
  }
  if (h.id === 'H-ELEC-01') {
    const shot=(from,to,a,b,look)=>({from,to,pos:[clamp(toWorld(h,a)),clamp(toWorld(h,b))],look:[toWorld(h,look),toWorld(h,look)],fov:48})
    return [
      shot(0,5,[2.2,2.2,3.2],[1.9,2,2.8],[0,1.25,.35]),
      shot(5,9,[1.9,2,2.8],[1.4,1.8,1.9],[0,1.4,.3]),
      shot(9,11.8,[1.4,1.8,1.9],[1.25,1.75,1.8],[0,1.45,.25]),
      shot(11.8,12.2,[1.25,1.75,1.8],[2,2,3.6],[0,1.15,.6]),
      shot(12.2,14.9,[2,2,3.6],[2.1,1.8,4.4],[0,.55,2.1]),
    ]
  }
  if (h.id === 'H-CHEM-01') {
    const shot=(from,to,a,b,la,lb)=>({from,to,pos:[clamp(toWorld(h,a)),clamp(toWorld(h,b))],look:[toWorld(h,la),toWorld(h,lb)],fov:54})
    return [
      shot(0,4,[3.3,2.6,5.7],[3.1,2.4,5.7],[0,1,1.8],[0,1,2.1]),
      shot(4,10.4,[3.1,2.4,5.7],[3,2.3,5.9],[0,1,2.1],[0,1,2.9]),
      shot(10.4,12,[3,2.3,5.9],[3.1,2,6.1],[0,1,2.9],[.3,.65,3.4]),
      shot(12,14.9,[3.1,2.4,6.7],[3,2.3,6.9],[.3,.65,3.8],[.3,.4,4.1]),
    ]
  }
  if (fx === 'fire') {
    const shot=(from,to,a,b,look)=>({from,to,pos:[clamp(toWorld(h,a)),clamp(toWorld(h,b))],look:[toWorld(h,look),toWorld(h,look)],fov:52})
    return [
      shot(0,4,[3.8,2.8,4.3],[3.4,2.6,4.1],[-.4,1,.1]),
      shot(4,9,[2.8,2.4,3.5],[2.6,2.3,3.4],[-.4,1,.1]),
      shot(9,11.6,[3.2,2.7,4],[3.1,2.6,4],[-.55,1,.3]),
      shot(11.6,14.9,[3.1,2.6,4],[3.5,2.6,4.3],[-.55,1,.5]),
    ]
  }
  if (fx === 'impact') {
    const shot = (from,to,a,b,lookA,lookB) => ({from,to,pos:[clamp(toWorld(h,a)),clamp(toWorld(h,b))],look:[toWorld(h,lookA),toWorld(h,lookB)],fov:55})
    return [
      shot(0,4,[-4,3.4,-6],[-3.7,3.2,-6],[1.5,1,0],[1.5,1,0]),
      shot(4,9,[-3.7,3.2,-6],[-3.5,3,-6],[1.5,1,-.4],[1.5,1,-.4]),
      shot(9,12.8,[-3.5,3,-6],[-3.3,2.8,-6],[1.8,1,-.5],[1.5,.9,-1.5]),
      shot(12.8,14.9,[-3.3,2.8,-6],[-3.1,2.4,-6],[1.5,.9,-1.5],[1.5,.5,-2]),
    ]
  }
  if (fx === 'tilt-fall') {
    const shot = (from, to, a, b, la, lb, fov = 50) => ({ from, to, pos:[clamp(toWorld(h,a)),clamp(toWorld(h,b))],look:[toWorld(h,la),toWorld(h,lb)],fov })
    return [
      shot(0,3.5,[4,3.2,-4],[3.7,3,-3.8],[0,1.8,0],[0,1.8,0]),
      shot(3.5,6.5,[2.7,3.4,-2.8],[2.5,3.3,-2.7],[0,2.6,0],[0,2.6,0],46),
      shot(6.5,9,[4.6,2.8,-4],[4.3,2.8,-4],[0,1.7,-.4],[0,1.7,-.4]),
      shot(9,12.35,[4.3,2.8,-4],[4.1,2.7,-4],[0,1.7,-.5],[0,1.7,-.5]),
      // 사다리와 함께 뒤(+z)로 넘어가므로 옆으로 돌아 들어가며 쓰러지는 모습과 바닥에 누운 모습을 본다
      shot(12.35,13.5,[4.1,2.7,-4],[4.5,2.3,-1.2],[0,1.6,-.2],[.4,.7,1.1]),
      shot(13.5,14.9,[4.5,2.3,-1.2],[4.2,2,-.8],[.4,.7,1.1],[.5,.35,1.4]),
    ]
  }
  return [
    // 상황 (자막 c1)
    { from: 0, to: 3.5, pos: [toward(0), toward(0.22)], look: [center, center], fov: 46 },
    { from: 3.5, to: 6.5, pos: [W(1.5, fy + 0.4, 2.4), W(1.25, fy + 0.35, 1.9)], look: [toWorld(h, [0, fy, 0.2]), toWorld(h, [0, fy - 0.1, 0.2])], fov: 42 },
    { from: 6.5, to: 9, pos: [W(3.6, fy + 1.6, 3.4), W(3.2, fy + 1.5, 3.8)], look: [center, toWorld(h, [-0.4, fy, 0])], fov: 44 },
    // 사고 순간 (자막 c2)
    { from: 9, to: 11, pos: [W(-2.4, 0.9, 1.7), W(-2.2, 0.95, 1.5)], look: [toWorld(h, [0, fy * 0.85, 0]), toWorld(h, [0, fy * 0.85, 0])], fov: 40, shake: 0.008 },
    { from: 11, to: 12.6, pos: [W(2.2, 0.7, 0.9), W(2.0, 0.75, 1.1)], look: [toWorld(h, [0, fy * 0.7, 0]), toWorld(h, [0, fy * 0.75, 0])], fov: 36, shake: 0.015 },
    fx?.startsWith('tilt')
      // 넘어지는 설비(적재물·사다리·가스 용기)는 앞(+Z)으로 쓰러지므로 옆에서 넘어지는 모습이 보이게
      ? { from: 12.6, to: 14.9, pos: [W(4.4, fy + 1.1, 1.6), W(4.1, fy + 1.0, 1.9)], look: [toWorld(h, [0.3, fy * 0.6, 0.8]), toWorld(h, [0.3, fy * 0.45, 1.0])], fov: 48, shake: 0.02 }
      : { from: 12.6, to: 14.9, pos: [W(0.8, fy + 0.5, 1.9), W(0.6, fy + 0.4, 1.5)], look: [center, toWorld(h, [0, fy - 0.15, 0])], fov: 42, shake: 0.03 },
  ]
}

/** t 초의 카메라 { pos, look, fov } (연출 fx 반영: 흔들림·추락 시 카메라가 떨어짐) */
export function cameraAt(shots, t, fx) {
  const s = shots.find((x) => t >= x.from && t < x.to) ?? shots[shots.length - 1]
  const f = Math.min(1, Math.max(0, (t - s.from) / (s.to - s.from)))
  const mix = (a, b) => a.map((v, i) => v + (b[i] - v) * f)
  const pos = mix(...s.pos), look = mix(...s.look)
  let k = s.shake ? s.shake * (0.5 + f) : 0
  if (fx === 'shake' || fx === 'impact' || fx === 'run') k *= 1.6
  if (fx === 'fall' && t > 13.3) { // 사다리는 전용 추적 컷을 사용
    const d = Math.min(1, (t - 13.3) / 1.0), e = d * d * (3 - 2 * d)
    pos[1] = Math.max(0.6, pos[1] - e * 0.5)
    look[1] = Math.max(0.1, look[1] - e * 1.9)
  }
  if (fx === 'impact' && t > 14) k = 0.12
  return { pos: [pos[0] + Math.sin(t * 53) * k, pos[1] + Math.sin(t * 61) * k, pos[2] + Math.cos(t * 47) * k], look, fov: s.fov }
}

/** 넘어지는 설비(사다리·적재물·가스 용기) 기울기 (라디안) */
export function tiltAt(fx, t) {
  if (fx === 'tilt') return stackAngleAt(t)
  if (!fx?.startsWith('tilt')) return 0
  if (fx === 'tilt-fall') {
    return ladderTiltAt(t)
  }
  const d = Math.min(1, Math.max(0, (t - 12.9) / 1.4))
  return d * d * (fx === 'tilt' ? 0.55 : 0.45)
}

/** 불·스파크 세기 0~1 */
export function fxLevel(fx, t) {
  if (fx === 'fire' || fx === 'tilt-fire') return Math.min(1, Math.max(0, (t - 10.5) / 3.5))
  if (fx === 'spark') return electricContactAt(t).spark
  if (fx === 'gas' || fx === 'dark') return Math.min(1, Math.max(0, (t - 10) / 4))
  return 0
}

// ---------------------------------------------------------------- 사고 당사자(피해자) 움직임
// 위험 설비에 딸린 사람이 없는 맵은 사고 장면에서만 사람을 세운다 (설비 로컬 좌표, 정면 +Z)
export const VICTIM_SPAWN = {
  'H-FALL-01': { model: 'characters/worker.glb', pos: [0, 0, 1.0], yaw: 180 },
  'H-ELEC-01': { model: 'characters/worker_reach.glb', pos: [0, 0, 0.60], yaw: 180 },
  'H-CHEM-01': { model: 'characters/worker_reach.glb', pos: [0, 0, 1.0], yaw: 180 },
  'H-COLL-01': { model: 'characters/worker.glb', pos: [.65, 0, 1.22], yaw: 180 },
  'H-FIRE-02': { model: 'characters/worker_weld.glb', pos: [1.3, 0, 1.93], yaw: 180, anim:'weld',task:'co2_hole' },
}
export const IMPACT = 13 // 사고가 사람에게 닿는 순간(초) — 암전 1.5초 전

const ease = (t, a, d) => { const x = Math.min(1, Math.max(0, (t - a) / d)); return x * x * (3 - 2 * x) }

/**
 * 피해자 자세 변화 (사람 로컬: 정면 +Z, 원점 = 발). 반환 { x, y, z, rx, rz } — rx>0 앞으로 숙임/쓰러짐, rx<0 뒤로.
 * hazardId 로 끼임·추락·감전 등을 구분한다. y0 = 사람이 서 있던 높이(작업발판·사다리 위면 > 0).
 */
export function victimAt(fx, hazardId, t, y0 = 0) {
  const o = { x: 0, y: 0, z: 0, rx: 0, rz: 0 }
  if(hazardId==='H-FALL-01'){if(t<PIPE_FALL.drop)return o;const s=pipelineFallAt(t),e=pipelineFallAt(PIPE_FALL.drop);return {x:s.position[0]-e.position[0],y:s.position[1]-PIPE_FALL.height,z:0,rx:s.rx,rz:s.rz}}
  if(hazardId === 'H-FIRE-02'){o.z=-.65*ease(t,11.1,1.4) || 0;return o}
  if (hazardId === 'H-COLL-01') {const {fall,...pose}=stackVictimAt(t);return pose}
  if (fx === 'fire') { o.z=-(.75*ease(t,11.6,1.6)) || 0;return o }
  if (hazardId === 'H-ELEC-01' || hazardId === 'H-ELEC-02') { const s=electricContactAt(t);return {x:s.x,y:s.y,z:s.z,rx:s.rx,rz:s.rz} }
  if (t < IMPACT - 0.6) return o
  const j = (k) => Math.sin(t * 83) * k // 떨림
  switch (fx) {
    case 'run': case 'shake': { // 손은 접촉점에 남고 몸통은 설비 밖에서 버틴다.
      o.z = .015 * ease(t, IMPACT, .35)
      break
    }
    case 'impact': { // 부딪힘: 옆으로 튕겨 쓰러짐
      const p = ease(t, IMPACT + 0.4, 0.45)
      o.x = 1.1 * p; o.rz = -1.45 * p; o.y = 0.15 * Math.sin(p * Math.PI)
      break
    }
    case 'fall': { // 추락: 앞으로 쏠려 아래로 떨어짐 (개구부면 구멍 속으로)
      const p = ease(t, IMPACT, 0.3), d = ease(t, IMPACT + 0.3, 0.9)
      o.z = hazardId === 'H-FALL-01' ? -0.8 * d : 0.5 * p + 0.4 * d
      o.rx = 0.35 * p + 1.0 * d
      o.y = hazardId === 'H-FALL-01' ? -1.6 * d * d : -y0 * d * d
      break
    }
    case 'tilt-fall': return ladderFallAt(t, y0)
    case 'spark': { // 감전: 몸이 굳어 떨리다 뒤로 쓰러짐
      if (t > IMPACT - 0.2 && t < IMPACT + 0.9) { o.x = j(0.035); o.rx = j(0.06) }
      const d = ease(t, IMPACT + 0.9, 0.5); o.rx += -1.4 * d
      break
    }
    case 'gas': case 'dark': { // 중독·질식: 비틀거리다 앞으로 쓰러짐
      o.rz = Math.sin((t - IMPACT + 0.6) * 4) * 0.12 * ease(t, IMPACT - 0.6, 0.4)
      const d = ease(t, IMPACT + 0.6, 0.6); o.rx = 1.45 * d; o.rz *= 1 - d
      break
    }
    case 'fire': { // 화재: 뒤로 물러서다 넘어짐
      const p = ease(t, IMPACT - 0.4, 0.6); o.z = -0.7 * p
      const d = ease(t, IMPACT + 0.7, 0.5); o.rx = -1.3 * d
      break
    }
    case 'tilt': case 'tilt-fire': { // 무너진 적재물·폭발에 뒤로 밀려 쓰러짐
      const d = ease(t, IMPACT + 0.3, 0.45); o.z = (fx === 'tilt-fire' ? -1.2 : -0.5) * d; o.rx = -1.45 * d
      break
    }
  }
  return o
}

/** 먼지가 피어오르는 순간 (떨어짐·무너짐·부딪힘) — 없으면 null */
export function dustAt(fx) {
  return { fall: IMPACT + 0.9, 'tilt-fall': 13.5, tilt: STACK.land, impact: 13.35, 'tilt-fire': IMPACT + 0.2 }[fx] ?? null
}
