import { Box3, Matrix4, Vector3 } from 'three'

// 플레이어(1인칭·3인칭)가 설비·작업대·선반·작업자를 뚫고 지나가지 못하게 하는 충돌.
// 장면을 훑어 바닥 근처에 서 있는 물체마다 바닥면(XZ) 상자를 만들고, 플레이어는 반지름 r 인 원으로 본다.
//  - 바닥·벽·지붕처럼 아주 큰 것, 머리 위(조명·배관)에 있는 것, 바닥에 깔린 얇은 것은 뺀다
//  - 계단·사다리(climb_*)는 floorAt 으로 오르내리므로 뺀다
//  - 작업자는 엉덩이 뼈 위치의 원으로 본다 (손에 든 공구는 따로 막지 않음)

const SKIP_NAMES = new Set(['factory_services', 'climb_ladder', 'climb_stairs'])
const LOW = 0.25      // 이보다 낮은 물체는 밟고 지나감 (바닥 선·호스·웅덩이)
const HIGH = 2.6      // 바닥이 이보다 높은 물체는 머리 위 물체
const BIG = 8         // 한 변이 이보다 크면 바닥·벽·지붕
const THIN = 0.03     // 양쪽이 모두 이보다 가는 것은 무시
export const PLAYER_RADIUS = 0.28
const WORKER_RADIUS = 0.3
const STEP = 0.3      // 발 위 이 높이까지는 넘어감
const BODY = 1.75     // 몸 높이

const box = new Box3(), v = new Vector3(), m = new Matrix4()
const ex = new Vector3(), ey = new Vector3(), ez = new Vector3()

function addMesh(o, matrix, geoBox, out) {
  box.copy(geoBox).applyMatrix4(matrix)
  if (box.max.y < LOW || box.min.y > HIGH) return
  const sx = box.max.x - box.min.x, sz = box.max.z - box.min.z
  if (sx > BIG || sz > BIG || (sx < THIN && sz < THIN)) return
  matrix.extractBasis(ex, ey, ez)
  const ly = ey.length()
  const upright = ly > 1e-6 && Math.abs(ey.y) / ly > 0.97
  let c
  if (upright) {
    // 세로축이 서 있으면 물체 방향대로 돌아간 상자 (대각선으로 놓인 설비도 정확히)
    geoBox.getCenter(v).applyMatrix4(matrix)
    const ax = ex.x, az = ex.z, la = Math.hypot(ax, az)
    if (la < 1e-6) return
    const hx = (geoBox.max.x - geoBox.min.x) / 2 * la
    const hz = (geoBox.max.z - geoBox.min.z) / 2 * Math.hypot(ez.x, ez.z)
    c = { cx: v.x, cz: v.z, ax: ax / la, az: az / la, ha: hx, hb: hz }
  } else {
    box.getCenter(v)
    c = { cx: v.x, cz: v.z, ax: 1, az: 0, ha: sx / 2, hb: sz / 2 }
  }
  if (c.ha < THIN / 2 && c.hb < THIN / 2) return
  c.y0 = box.min.y; c.y1 = box.max.y
  out.push(c)
  return c
}

// 성능: 물체마다 지난번 위치(matrixWorld)와 결과를 기억해 두고, 움직이지 않았으면 다시 계산하지 않는다
const meshCache = new WeakMap(), hipsCache = new WeakMap()
function sameMatrix(a, b) { for (let i = 0; i < 16; i++) if (a[i] !== b[i]) return false; return true }

function isEffect(o) {
  const mats = Array.isArray(o.material) ? o.material : [o.material]
  return mats.every(mt => !mt || (mt.transparent && (mt.opacity < 0.95 || mt.depthWrite === false)) || mt.blending > 1)
}

// 장면 전체를 훑어 정지 물체 상자 목록과 작업자 목록을 만든다
export function buildColliders(scene) {
  const boxes = [], workers = []
  const walk = (o) => {
    if (!o.visible || SKIP_NAMES.has(o.name) || o.userData.noCollide) return
    if(o.userData.collisionBoxes){
      for(const bounds of o.userData.collisionBoxes){
        const collider=addMesh(o,o.matrixWorld,new Box3(new Vector3(...bounds.min),new Vector3(...bounds.max)),boxes)
        if(collider&&bounds.stepHeight)collider.stepHeight=bounds.stepHeight
      }
      return
    }
    if (o.userData.dialogueWorker) {
      let hips = hipsCache.get(o)
      if (hips === undefined) { hips = null; o.traverse(b => { if (!hips && b.isBone && /hips/i.test(b.name)) hips = b }); hipsCache.set(o, hips) }
      const node = hips || o
      if (!workers.some(w => w.node === node)) workers.push({ node })
      return
    }
    const hit = o.isMesh && !o.isInstancedMesh ? meshCache.get(o) : null
    if (hit && hit.geo === o.geometry && sameMatrix(hit.e, o.matrixWorld.elements)) { if (hit.c) boxes.push(hit.c) }
    else if (o.isMesh && (o.isSkinnedMesh || !o.geometry || isEffect(o))) { if (!o.isInstancedMesh) meshCache.set(o, { geo: o.geometry, e: o.matrixWorld.elements.slice(), c: null }) }
    else if (o.isMesh) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
      const gb = o.geometry.boundingBox
      if (o.isInstancedMesh) {
        const n = Math.min(o.count, 400)
        for (let i = 0; i < n; i++) { o.getMatrixAt(i, m); m.premultiply(o.matrixWorld); addMesh(o, m, gb, boxes) }
      } else meshCache.set(o, { geo: o.geometry, e: o.matrixWorld.elements.slice(), c: addMesh(o, o.matrixWorld, gb, boxes) ?? null })
    }
    for (const ch of o.children) walk(ch)
  }
  walk(scene)
  return { boxes, workers }
}

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

// p(카메라 위치, x·z 만 고침)를 충돌체 밖으로 밀어낸다. 벽을 따라 미끄러지듯 움직인다.
export function collide(p, feet, cols, r = PLAYER_RADIUS) {
  if (!cols) return
  const lo = feet + STEP, hi = feet + BODY
  for (let pass = 0; pass < 2; pass++) {
    for (const c of cols.boxes) {
      if(c.stepHeight&&c.y1<feet+c.stepHeight)continue
      if (c.y1 < lo || c.y0 > hi) continue
      const dx = p.x - c.cx, dz = p.z - c.cz
      let la = dx * c.ax + dz * c.az, lb = -dx * c.az + dz * c.ax
      if (Math.abs(la) > c.ha + r || Math.abs(lb) > c.hb + r) continue
      const ea = la - clamp(la, -c.ha, c.ha), eb = lb - clamp(lb, -c.hb, c.hb)
      const d = Math.hypot(ea, eb)
      if (d >= r) continue
      if (d > 1e-6) { la += ea / d * (r - d); lb += eb / d * (r - d) }
      else if (c.ha - Math.abs(la) < c.hb - Math.abs(lb)) la = Math.sign(la || 1) * (c.ha + r)
      else lb = Math.sign(lb || 1) * (c.hb + r)
      p.x = c.cx + la * c.ax - lb * c.az; p.z = c.cz + la * c.az + lb * c.ax
    }
    for (const w of cols.workers) {
      w.node.getWorldPosition(v)
      if (v.y + 0.9 < lo || v.y - 1.2 > hi) continue
      const dx = p.x - v.x, dz = p.z - v.z, d = Math.hypot(dx, dz), min = r + WORKER_RADIUS
      if (d >= min) continue
      if (d > 1e-6) { p.x = v.x + dx / d * min; p.z = v.z + dz / d * min } else p.x = v.x + min
    }
  }
}
