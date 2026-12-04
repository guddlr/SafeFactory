import { Vector3, Quaternion } from 'three'
// 발판·개구부 추락: 가장자리 앞에 멈춰 선 작업자가 오른발을 구멍 위로 내딛는다(step).
// 디딜 곳이 없으니 오른발이 그대로 구멍 아래로 빠지고 몸이 꺼지며 앞으로 쏠린다(sink).
// 그동안 왼발은 발판 위 원래 자리에 붙어 무릎이 꺾인 채 버티다가(IK 고정),
// release 시점에 미끄러져 같이 떨어진다(air: 자유 낙하 시간).
export const SLIP = { step: .3, release: .78 }
SLIP.sink = SLIP.release // 자유 낙하가 시작되는 시각(앞발이 구멍에 들어간 뒤)
const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x) }

// u: 오른발을 내딛기 시작한 뒤 지난 시간
export function footSlipAt(u) {
  const step = smooth(u / SLIP.step), sink = smooth((u - .14) / .55)
  const air = Math.max(0, u - SLIP.release)
  return { step, sink, drop: .5 * sink, forward: .2 * sink, pitch: .32 * sink, air }
}

const a = new Vector3(), k = new Vector3(), f = new Vector3(), goal = new Vector3(), axis = new Vector3()
const pole = new Vector3(), bend = new Vector3(), from = new Vector3(), to = new Vector3(), target = new Vector3()
const q = new Quaternion(), wq = new Quaternion(), pq = new Quaternion()
function rotateTo(bone, origin, current, aim) {
  from.subVectors(current, origin).normalize(); to.subVectors(aim, origin).normalize()
  q.setFromUnitVectors(from, to); bone.getWorldQuaternion(wq); bone.parent.getWorldQuaternion(pq).invert()
  bone.quaternion.copy(pq.multiply(q.multiply(wq))); bone.updateWorldMatrix(false, true)
}
// 두 관절 다리 IK: 발목을 world 목표에 붙이고 무릎은 forward 쪽으로 꺾는다.
export function pinFoot(bones, side, worldTarget, forward, w = 1) {
  const up = bones[`${side}UpLeg`], leg = bones[`${side}Leg`], foot = bones[`${side}Foot`]
  if (!up || !leg || !foot || w <= 0) return
  up.getWorldPosition(a); leg.getWorldPosition(k); foot.getWorldPosition(f)
  goal.copy(f).lerp(worldTarget, w)
  const l1 = a.distanceTo(k), l2 = k.distanceTo(f), d = Math.max(.001, Math.min(l1 + l2 - 1e-4, a.distanceTo(goal)))
  axis.subVectors(goal, a).normalize()
  pole.copy(forward).addScaledVector(axis, -forward.dot(axis))
  if (pole.lengthSq() < 1e-8) pole.subVectors(k, a).addScaledVector(axis, -pole.dot(axis))
  pole.normalize()
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  bend.copy(a).addScaledVector(axis, along).addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - along * along)))
  goal.copy(a).addScaledVector(axis, d)
  rotateTo(up, a, k, bend); leg.getWorldPosition(k); foot.getWorldPosition(f); rotateTo(leg, k, f, goal)
}

// parent: 작업자 root 위치가 표현된 좌표계(정면 +x), pin: 뒷발이 서 있던 발판 위 지점 {x, y}
export function applyFootSlip(bones, u, parent, pin) {
  if (u <= 0) return
  const { step, sink, air } = footSlipAt(u), released = smooth(air / .3)
  // 앞발(오른발): 허벅지를 들어 구멍 위로 내딛고 → 디딜 곳 없이 곧게 펴진 채 아래로 빠진다
  bones.RightUpLeg?.rotateX(.62 * step - .42 * sink - .4 * released)
  bones.RightLeg?.rotateX(-.55 * step * (1 - sink) - .08 - .3 * released) // 이 리그는 -X가 무릎 굽힘
  // 몸은 빠진 발 쪽으로 쏠리고 팔은 균형을 잡으려 벌어진다(팔 자세는 각 장면에서 덧씌움)
  bones.Spine?.rotateX(.12 * sink); bones.Spine1?.rotateZ(-.07 * sink)
  bones.Hips?.updateWorldMatrix(true, true)
  // 뒷발(왼발): 발판 위 제자리에 붙어 무릎이 꺾였다가, 미끄러지면 끌려 들어간다
  const hold = smooth(u / .1) * (1 - smooth((u - SLIP.release + .04) / .22))
  if (parent && pin && hold > 0) {
    const foot = bones.LeftFoot.getWorldPosition(target)
    parent.worldToLocal(foot)
    target.set(pin.x, pin.y + (pin.ankle ?? .09), foot.z)
    parent.localToWorld(target)
    pinFoot(bones, 'Left', target, new Vector3(1, -.6, 0).transformDirection(parent.matrixWorld), hold)
    bones.LeftFoot?.rotateX(.55 * sink * hold) // 발끝으로 발판을 딛고 버틴다
  }
  if (released > 0) { bones.LeftUpLeg?.rotateX(-.15 * released); bones.LeftLeg?.rotateX(-.6 * released) }
}
