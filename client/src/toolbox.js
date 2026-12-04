import { Group, Mesh, BoxGeometry, CylinderGeometry, MeshStandardMaterial, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { reachHand } from './carryMotion.js'
import { curlFingers } from './handGrip.js'
import { lookAtWorkTarget } from './workerPose.js'

// 실제 제품 치수를 따른 5단 캔틸레버 강철 공구함(빨간 분체도장):
// 닫힘 530×200×200 mm, 펼치면 폭 약 640 mm (예: Lasertools 1310, Kennedy 560 mm형).
// 아래 몸통 1칸 + 가운데 트레이 2칸 + 위 트레이 2칸이 양 끝의 링크 팔로 계단처럼 벌어진다.
const RED = new MeshStandardMaterial({ color: '#b5161c', roughness: .42, metalness: .22 })
const RED_IN = new MeshStandardMaterial({ color: '#8f1216', roughness: .6, metalness: .15 })
const ZINC = new MeshStandardMaterial({ color: '#b9bfc3', roughness: .32, metalness: .9 })
const CHROME = new MeshStandardMaterial({ color: '#d9dde0', roughness: .18, metalness: 1 })
const BLACK = new MeshStandardMaterial({ color: '#1b1d1f', roughness: .55, metalness: .05 })
const YELLOW = new MeshStandardMaterial({ color: '#e2a812', roughness: .5, metalness: .05 })
const BLUE = new MeshStandardMaterial({ color: '#1f5fae', roughness: .5, metalness: .05 })
const WOOD = new MeshStandardMaterial({ color: '#9a6b3d', roughness: .7, metalness: 0 })

const L = .53, T = .0012 * 6 // 길이, 판 두께(시각용으로 약간 두껍게)
function add(parent, geometry, material, pos, rot) {
  const m = new Mesh(geometry, material); m.position.set(...pos); if (rot) m.rotation.set(...rot)
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m
}
// 위가 열린 상자(바닥 + 네 벽, 모서리를 둥글게 접은 강판)
function tray(len, w, h) {
  const g = new Group(), r = .004
  add(g, new RoundedBoxGeometry(len, T, w, 2, r), RED_IN, [0, T / 2, 0])
  for (const s of [-1, 1]) {
    add(g, new RoundedBoxGeometry(len, h, T, 2, r), RED, [0, h / 2, s * (w / 2 - T / 2)])
    add(g, new RoundedBoxGeometry(T, h, w, 2, r), RED, [s * (len / 2 - T / 2), h / 2, 0])
    // 윗단을 안쪽으로 말아 접은 테두리
    add(g, new BoxGeometry(len, .006, .012), RED, [0, h - .003, s * (w / 2 - .006)])
  }
  return g
}
function screwdriver(color, len = .17) {
  const g = new Group()
  add(g, new CylinderGeometry(.011, .012, .085, 10), color, [0, 0, 0], [0, 0, Math.PI / 2])
  add(g, new CylinderGeometry(.003, .003, len - .085, 6), CHROME, [(len) / 2, 0, 0], [0, 0, Math.PI / 2])
  return g
}
function wrench(len) {
  const g = new Group()
  add(g, new BoxGeometry(len, .005, .018), CHROME, [0, 0, 0])
  add(g, new CylinderGeometry(.017, .017, .006, 14), CHROME, [len / 2, 0, 0])
  add(g, new CylinderGeometry(.014, .014, .006, 6), CHROME, [-len / 2, 0, 0])
  return g
}
function pliers() {
  const g = new Group()
  for (const s of [-1, 1]) add(g, new BoxGeometry(.11, .012, .014), RED, [-.03, .004, s * .012], [0, s * .1, 0])
  add(g, new BoxGeometry(.06, .008, .02), BLACK, [.055, .004, 0])
  return g
}

export function createToolbox() {
  const box = new Group(); box.name = 'toolbox'
  // 아래 몸통: 530×200, 높이 115 mm, 양 끝 고정 손잡이 대신 걸쇠와 고무발
  const body = tray(L, .2, .115); box.add(body)
  for (const x of [-.2, .2]) for (const z of [-.07, .07]) add(box, new CylinderGeometry(.009, .009, .006, 10), BLACK, [x, -.003, z])
  add(box, new BoxGeometry(.05, .03, .004), CHROME, [0, .085, .102]) // 앞 걸쇠
  add(box, new BoxGeometry(.022, .012, .006), ZINC, [0, .1, .104])
  // 몸통 안: 망치, 큰 스패너, 테이프
  const hammer = new Group(); add(hammer, new BoxGeometry(.26, .022, .026), WOOD, [0, 0, 0]); add(hammer, new BoxGeometry(.03, .03, .1), BLACK, [.14, 0, 0])
  hammer.position.set(-.05, .03, -.04); body.add(hammer)
  const big = wrench(.3); big.position.set(.04, .02, .05); big.rotation.y = .05; body.add(big)
  add(body, new CylinderGeometry(.035, .035, .025, 18), YELLOW, [.19, .025, -.05])

  // 트레이: [폭, 높이, 길이, 펼친 z, 펼친 y]
  const tiers = [[.1, .048, .51, .155, .085], [.085, .042, .49, .262, .15]]
  const trays = []
  for (const [i, [w, h, len, z, y]] of tiers.entries()) for (const s of [-1, 1]) {
    const t = tray(len, w, h); t.position.set(0, y, s * z); box.add(t); trays.push(t)
    // 칸막이
    for (const x of [-.12, .08]) add(t, new BoxGeometry(T, h * .8, w - .01), RED_IN, [x, h * .4, 0])
    // 링크 팔: 양 끝에서 아래 칸의 모서리와 이 트레이를 잇는 납작한 강철 막대 두 개(평행 사변형)
    const fromZ = i === 0 ? s * .05 : s * .155, fromY = i === 0 ? .1 : .085 + .042
    for (const end of [-1, 1]) {
      const ex = end * (L / 2 + .006)
      for (const dz of [-.03, .03]) {
        const a = new Vector3(ex, fromY - .015, fromZ + dz), b = new Vector3(ex, y + h * .4, s * z + dz), mid = a.clone().add(b).multiplyScalar(.5)
        const len2 = a.distanceTo(b), bar = add(box, new BoxGeometry(.004, len2, .016), ZINC, mid.toArray())
        bar.rotation.x = -Math.atan2(b.z - a.z, b.y - a.y)
        for (const p of [a, b]) add(box, new CylinderGeometry(.006, .006, .01, 10), CHROME, p.toArray(), [0, 0, Math.PI / 2])
      }
    }
    // 위 트레이 바깥쪽: 접힌 들손(펼치면 눕는다)
    if (i === 1) {
      add(t, new CylinderGeometry(.006, .006, .3, 10), BLACK, [0, h + .004, s * (w / 2 - .012)], [0, 0, Math.PI / 2])
      for (const x of [-.16, .16]) add(t, new BoxGeometry(.008, .01, .016), ZINC, [x, h + .004, s * (w / 2 - .012)])
    }
  }
  // 트레이 속 공구
  const [m0, m1, t0, t1] = trays
  for (const [k, c] of [[0, RED], [1, YELLOW], [2, BLUE], [3, BLACK]]) { const d = screwdriver(c, .16 + k * .01); d.position.set(-.2 + k * .045, .016, 0); d.rotation.y = Math.PI / 2 + (k % 2 ? .1 : -.1); d.scale.setScalar(.55); m0.add(d) }
  const p = pliers(); p.position.set(.12, .012, 0); m1.add(p)
  const sw = wrench(.16); sw.position.set(-.08, .012, .01); m1.add(sw)
  for (let k = 0; k < 9; k++) add(t0, new CylinderGeometry(.008 + k * .0008, .008 + k * .0008, .03, 10), CHROME, [-.21 + k * .028, .018, 0])
  for (let k = 0; k < 6; k++) add(t1, new CylinderGeometry(.004, .004, .045, 6), CHROME, [-.1 + k * .03, .01, 0], [0, 0, Math.PI / 2])
  return box
}

// 공구함을 사다리 위 작업자 쪽으로 열어 내민다. root: 작업자 그룹(정면 +z), scale: 작업자 키 비율
export function holdToolbox(box, root, bones, t, scale = 1, lookAt = null) {
  // 어깨 높이로 들어 받는 사람 쪽(위·앞)으로 열린 면이 보이게 살짝 기울인다(흔들지 않음)
  box.position.set(0, 1.34 * scale, .44 * scale)
  box.rotation.set(.22, 0, 0)
  root.updateWorldMatrix(true, true); box.updateWorldMatrix(true, false)
  for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
    // 양 끝 벽 아래쪽을 손바닥으로 감싸 받친다
    const target = box.localToWorld(new Vector3(sign * (L / 2 + .035), .03, 0))
    reachHand(bones, side, target, 1, root.localToWorld(new Vector3(sign * .45, .9 * scale, .1)))
    curlFingers(bones, side, 'grip')
  }
  lookAtWorkTarget(bones, lookAt ?? root.localToWorld(new Vector3(0, 2.7 * scale, 1.7 * scale)))
}
