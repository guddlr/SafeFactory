import { Group, Mesh, CylinderGeometry, BoxGeometry, MeshStandardMaterial, Vector3, Quaternion } from 'three'
import { anatomicalPalm } from './anatomicalArm.js'
import { lookAtWorkTarget } from './workerPose.js'
import { curlFingers, PALM_GRIP } from './handGrip.js'

// 천장 조명 설치: 왼손은 조명 아랫면을 받친 채, 오른손에 쥔 드라이버로
// 조명 아랫면 테두리의 나사 세 곳을 아래에서 위로 차례로 조인다(돌리고 → 다시 쥐고 → 돌리고).
const SCREWS = [-1.25, -.65, -.05] // 오른손 쪽 아랫면 테두리 각도(rad)
const RADIUS = .21, TOOL = .19 // 나사 반지름, 손바닥에서 드라이버 끝까지
const MOVE = .55, TURN = 1.9, CYCLE = MOVE + TURN
const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x) }
const AXIS = new Vector3(0, 1, 0) // 드라이버가 놓이는 손 로컬 축(손가락 방향, 손목을 돌리면 드라이버도 제 축으로 돈다)
const TIP = new Vector3(0, .193, 0)

export function createScrewdriver() {
  const tool = new Group(); tool.name = 'screwdriver'
  const grip = new Mesh(new CylinderGeometry(.016, .014, .11, 12), new MeshStandardMaterial({ color: '#d1472c', roughness: .55 }))
  grip.position.y = .015
  const shaft = new Mesh(new CylinderGeometry(.0035, .0035, .12, 8), new MeshStandardMaterial({ color: '#c9ced1', metalness: .9, roughness: .3 }))
  shaft.position.y = .13
  const tip = new Mesh(new BoxGeometry(.012, .006, .0015), shaft.material); tip.position.y = .193
  tool.add(grip, shaft, tip)
  return tool
}
// 드라이버를 오른손 손바닥에 붙인다(손 뼈의 축척을 상쇄해 실제 크기 유지)
export function attachScrewdriver(hand) {
  let tool = hand.getObjectByName('screwdriver')
  if (!tool) { tool = createScrewdriver(); hand.add(tool) }
  hand.updateWorldMatrix(true, false)
  const s = new Vector3(); hand.getWorldScale(s)
  tool.scale.set(1 / s.x, 1 / s.y, 1 / s.z)
  tool.position.copy(PALM_GRIP)
  return tool
}

// 시간 t의 작업 단계: 어느 나사로 옮겨 가는지(move), 돌리는 각도(twist)
export function ceilingFixAt(t) {
  const n = Math.floor(t / CYCLE), local = t - n * CYCLE
  // 왼쪽 → 가운데 → 오른쪽 → 가운데 … 왕복
  const order = [0, 1, 2, 1], from = order[(n + 3) % 4], to = order[n % 4]
  const move = smooth(local / MOVE), turning = Math.max(0, local - MOVE)
  // 반 바퀴 돌리고 손목을 되돌려 다시 쥐는 것을 반복(톱니 모양)
  const k = turning / (TURN / 3), phase = k - Math.floor(k)
  const twist = turning > 0 ? (phase < .7 ? smooth(phase / .7) : 1 - smooth((phase - .7) / .3)) * 1.3 - .65 : -.65
  const push = turning > 0 ? 1 : move
  return { angle: SCREWS[from] + (SCREWS[to] - SCREWS[from]) * move, twist, push }
}

const prior = [], worldA = new Vector3(), desired = new Vector3(), q = new Quaternion(), wq = new Quaternion(), pq = new Quaternion()
const CHAIN = ['RightArm', 'RightForeArm', 'RightHand', 'Neck', 'Head']
// anchor: 조명 중심(parent 로컬), weight: 0이면 원래 자세 그대로
export function applyCeilingFix(bones, parent, anchor, scale, t, weight = 1) {
  if (weight <= 0 || !bones.RightHand) return
  const chain = CHAIN.map(n => bones[n]).filter(Boolean)
  chain.forEach((b, i) => { (prior[i] ??= new Quaternion()).copy(b.quaternion) })
  const s = ceilingFixAt(t)
  // 아랫면 테두리의 나사 위치, 드라이버는 아래에서 위로(up) 댄다
  const out = new Vector3(Math.sin(s.angle), 0, -Math.cos(s.angle))
  const screw = parent.localToWorld(anchor.clone().add(out.multiplyScalar(RADIUS * scale)))
  const inward = new Vector3(0, 1, 0).transformDirection(parent.matrixWorld)
  const reach = (TOOL + .05 * (1 - s.push)) * scale
  const palm = screw.clone().addScaledVector(inward, -reach)
  const hand = bones.RightHand, tool = hand.getObjectByName('screwdriver')
  parent.updateWorldMatrix(true, true)
  // 손을 돌리면 손바닥 위치가 조금 바뀌므로, 드라이버 끝이 나사에 닿을 때까지 목표를 세 번 보정한다
  for (let pass = 0; pass < 3; pass++) {
    anatomicalPalm(bones, 'Right', palm, parent)
    // 드라이버 축이 위(나사)를 향하도록 손을 돌리고, 그 축을 중심으로 비튼다
    hand.updateWorldMatrix(true, false)
    hand.getWorldQuaternion(wq); worldA.copy(AXIS).applyQuaternion(wq)
    q.setFromUnitVectors(worldA, inward)
    hand.parent.getWorldQuaternion(pq).invert()
    hand.quaternion.copy(pq.multiply(q.multiply(wq)))
    hand.rotateOnAxis(AXIS, s.twist)
    hand.updateWorldMatrix(false, true)
    if (!tool) break
    const tip = tool.localToWorld(TIP.clone()), goal = screw.clone().addScaledVector(inward, -.05 * (1 - s.push) * scale)
    palm.add(goal.sub(tip))
  }
  curlFingers(bones, 'Right', 'grip')
  lookAtWorkTarget(bones, screw)
  if (weight < 1) chain.forEach((b, i) => b.quaternion.slerp(prior[i], 1 - weight))
  hand.updateWorldMatrix(true, true)
}
