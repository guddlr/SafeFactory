import { Euler, Quaternion, Vector3 } from 'three'
import { reachHand } from './carryMotion.js'
import { curlFingers } from './handGrip.js'

export const LADDER_FALL = { loseBalance: 12.35, release: 12.75, land: 13.5, settle: 13.95 }
const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x*x*(3-2*x) }
// 사다리는 작업자 등 쪽(+z) 앞발을 축으로 넘어진다: 앞발이 바닥에 붙어 있어 땅에 파묻히지 않는다.
// 다 넘어지면 꼭대기 앞 모서리가 바닥에 닿는 각도(π/2 - atan(.46/1.81))에서 멈춘다.
export const LADDER_PIVOT = .46, LADDER_REST = Math.PI / 2 - Math.atan(.46 / 1.81)
export function ladderTiltAt(t) {
  const rock = smooth((t - LADDER_FALL.loseBalance) / .4) * .16
  const u = Math.max(0, Math.min(1, (t - LADDER_FALL.release) / .8))
  return rock + (LADDER_REST - .16) * u * u // 넘어질수록 빨라져 바닥에 '쾅' 부딪힌다
}
// 앞발 축을 중심으로 돌 때 사다리 원점이 옮겨 가는 양 (사다리 좌표)
export function ladderTiltOffset(a) {
  return [0, LADDER_PIVOT * Math.sin(a), LADDER_PIVOT * (1 - Math.cos(a))]
}
// 작업자(사다리 발판 위 z .17, 등이 +z 쪽, 시선 -z)는 사다리와 함께 뒤로 넘어간다.
// 처음엔 발판에 실려 같이 기울다가, 발이 발판에서 빠지며 사다리 옆으로 떨어져 바닥에 등을 대고 눕는다.
// 반환값은 작업자 그룹(yaw 180) 로컬 좌표의 변위: 사다리 좌표의 x, z 와 부호가 반대다.
const STAND_Z = .17, LAND = [.5, 0, .5]
export function ladderFallAt(t, height = 1.213) {
  const a = ladderTiltAt(t)
  // 발판 위 발 위치를 앞발 축으로 돌린 자리(사다리에 실려 가는 동안)
  const ry = height, rz = STAND_Z - LADDER_PIVOT
  const ride = [0, ry * Math.cos(a) - rz * Math.sin(a), LADDER_PIVOT + ry * Math.sin(a) + rz * Math.cos(a)]
  // 발이 발판에서 미끄러져 사다리 옆 바닥으로
  const off = smooth((t - 12.9) / .6), drop = Math.min(1, Math.max(0, (t - 12.9) / .6)) ** 2
  const world = [LAND[0] * off, ride[1] + (LAND[1] - ride[1]) * drop, ride[2] + (LAND[2] - ride[2]) * off]
  const settle = smooth((t - LADDER_FALL.land) / .45)
  // 몸은 사다리보다 먼저 뒤로 젖혀져 13.5초에 등이 바닥에 닿는다
  const pitch = a + (Math.PI / 2 - .04 - a) * smooth((t - 12.8) / .7)
  return {
    x: -world[0],
    y: world[1] - height,
    z: -(world[2] - STAND_Z) - .06 * settle,
    rx: -pitch,
    rz: .22 * Math.sin(Math.PI * off) * (1 - settle) + .08 * settle,
  }
}

// Bone-local pose keys: reach overhead → protect face → absorb impact → prone.
const AIR = { Spine:[.18,0,0],Head:[-.2,0,0],LeftArm:[-.6,0,-.6],RightArm:[-.8,0,.55],LeftForeArm:[-.9,0,0],RightForeArm:[-1.1,0,0],LeftUpLeg:[-.4,0,-.13],RightUpLeg:[-.2,0,.10],LeftLeg:[.75,0,0],RightLeg:[.45,0,0] }
// 사다리에서 뒤로 넘어질 때. 이 리그는 UpLeg +X = 허벅지가 앞으로, Leg -X = 무릎 굽힘. 뒤로 넘어가면 엉덩이가 접히고 무릎이 굽으며 턱을 당긴다.
const BACK_AIR = { Spine:[.22,0,0],Spine1:[.1,0,0],Head:[.28,0,0],LeftArm:[-.6,0,-.6],RightArm:[-.8,0,.55],LeftForeArm:[-.9,0,0],RightForeArm:[-1.1,0,0],LeftUpLeg:[.62,0,-.12],RightUpLeg:[.38,0,.1],LeftLeg:[-.85,0,0],RightLeg:[-.5,0,0] }
// 바닥에 누운 뒤: 팔은 서 있을 때처럼 몸 옆에 내려놓고 팔꿈치·무릎만 살짝 굽힌다 (팔을 머리 위로 든 마네킹 자세 금지)
export const PRONE = { Spine:[0,0,0],Head:[0,.6,0],LeftArm:[.05,0,-.32],RightArm:[.1,0,.26],LeftForeArm:[-.45,0,0],RightForeArm:[-.3,0,0],LeftUpLeg:[-.18,0,-.12],RightUpLeg:[0,0,.1],LeftLeg:[.35,0,0],RightLeg:[.12,0,0] }
// 사다리에서 등으로 떨어져 누운 자세: 무릎이 살짝 굽고 한쪽 다리가 들린다
const SUPINE = { ...PRONE, Head:[.15,.5,0], LeftUpLeg:[.3,0,-.14], RightUpLeg:[.06,0,.1], LeftLeg:[-.55,0,0], RightLeg:[-.15,0,0] }
// 굳은 작업 자세로 쓰러지지 않게: 모든 관절을 서 있는 기본 자세로 풀고, 누운 자연스러운 자세를 더한다 (w: 0~1)
export function relaxFallen(bones, neutralPose, w) {
  if (w <= 0) return
  for (const p of neutralPose ?? []) {
    const name = p.bone.name.replace(/^mixamorig\d*/, '')
    q.copy(p.quaternion)
    if (PRONE[name]) q.multiply(r.setFromEuler(e.set(...PRONE[name])))
    p.bone.quaternion.slerp(q, w)
  }
}
const q = new Quaternion(), r = new Quaternion(), e = new Euler()
export function applyLadderFallPose(bones, workPose, neutralPose, t, backward = false) {
  const AIRS = backward ? BACK_AIR : AIR, LIE = backward ? SUPINE : PRONE
  const release = smooth((t - LADDER_FALL.loseBalance) / .48)
  const land = smooth((t - (LADDER_FALL.land - .22)) / .62)
  for (const p of neutralPose ?? []) {
    const start = workPose.find(a => a.bone === p.bone)
    if (!start) continue
    const name = p.bone.name.replace(/^mixamorig\d*/, '')
    const air = AIRS[name] ?? [0,0,0], prone = LIE[name] ?? [0,0,0]
    q.copy(p.quaternion).multiply(r.setFromEuler(e.set(...air)))
    r.copy(p.quaternion).multiply(new Quaternion().setFromEuler(e.set(...prone)))
    q.slerp(r, land)
    p.bone.quaternion.copy(start.quaternion).slerp(q, release)
    p.bone.position.copy(start.position).lerp(p.position, release)
  }
}

// Lift the whole fallen actor by the deepest body contact, accounting for the
// actual scaled skeleton. The correction is world-up, not the rotated body axis.
const contact = new Vector3()
export function groundLadderVictim(bones, root, floor = 0) {
  root.updateWorldMatrix(true, true)
  let lowest = Infinity
  for (const [name, radius] of [['Head',.14],['Hips',.15],['Spine2',.17],['LeftHand',.05],['RightHand',.05],['LeftFoot',.07],['RightFoot',.07],['LeftLeg',.08],['RightLeg',.08]]) {
    if (bones[name]) lowest = Math.min(lowest, bones[name].getWorldPosition(contact).y - radius)
  }
  if (lowest < floor) { root.position.y += floor - lowest; root.updateWorldMatrix(true, true) }
}

// 뒤로 넘어가는 동안 무언가 잡으려는 듯 양팔을 앞·위로 번쩍 든다(손목은 팔뚝과 일직선).
// 바닥에 닿으면 팔이 풀려 몸 옆으로 떨어진다. root: 넘어지는 작업자 그룹(로컬 +y 머리, +z 정면)
const straight = new Quaternion(), aim = new Vector3(), hint = new Vector3()
export function raiseFallingArms(bones, root, t) {
  const raise = smooth((t - LADDER_FALL.loseBalance - .12) / .3) * (1 - smooth((t - LADDER_FALL.land + .05) / .4))
  if (raise <= 0 || !root) return
  root.updateWorldMatrix(true, true)
  const flail = Math.sin(Math.max(0, t - LADDER_FALL.loseBalance) * 8.5)
  for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
    aim.set(sign * (.27 + .05 * flail * sign), 1.72 + .05 * flail, .36).applyMatrix4(root.matrixWorld)
    hint.set(sign * .8, 1.2, -.3).applyMatrix4(root.matrixWorld)
    reachHand(bones, side, aim, raise, hint)
    bones[`${side}Hand`]?.quaternion.slerp(straight, raise)
    curlFingers(bones, side, 'open')
  }
}
