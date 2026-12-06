import { MeshoptSimplifier } from 'meshoptimizer'
import { BufferAttribute, BufferGeometry } from 'three'

// 그림자 지도 전용 단순 모양.
// 그림자 지도(2048, 30 m 범위)는 한 칸이 약 1.5 cm 라서, 그보다 작은 굴곡은 그림자에 나타나지 않는다.
// 그래서 그림자를 그리는 순간에만 각 물체의 모양을 '오차 1.2 cm 이내로 줄인 모양'으로 바꿔 끼우고, 끝나면 원래대로 돌려놓는다.
//  - three.js 는 화면에 그릴 목록을 먼저 만든 뒤 그림자 지도를 그리므로, 화면에는 언제나 원래 모양이 보인다.
//  - 새 물체를 추가하지 않으니 충돌·클릭·작업자 그림자 켜고 끄기 등 기존 동작은 그대로다.
//  - 정점 데이터는 원본을 같이 쓰고 삼각형 연결(index)만 새로 만든다. 같은 위치의 정점(UV 이음매)은 하나로 보고 줄인다.
const ERROR_M = 0.012       // 허용 오차(m). 그림자 지도 한 칸보다 작게
const MIN_TRIANGLES = 600   // 이보다 작은 물체는 줄여도 이득이 없다
const KEEP_IF_ABOVE = 0.85  // 줄여도 85 % 넘게 남으면 원본을 그대로 쓴다
const BUDGET_MS = 4         // 한 프레임에 단순화에 쓸 최대 시간 (처음 몇 초만 일함)

let ready = false
MeshoptSimplifier.ready.then(() => { ready = true }).catch(() => {})

const cache = new WeakMap() // 원본 geometry → 그림자 geometry | null(줄이지 않음)

function positions(attr) {
  const out = new Float32Array(attr.count * 3)
  for (let i = 0; i < attr.count; i++) { out[i * 3] = attr.getX(i); out[i * 3 + 1] = attr.getY(i); out[i * 3 + 2] = attr.getZ(i) }
  return out
}

// 그림자 모양을 쓸 수 있는 물체인가: 깊이만 그리므로 무늬로 구멍을 내는 재질(alphaTest·alphaMap)과
// 재질이 여러 개인 물체(그룹별로 그림)는 건드리지 않는다
function eligible(o) {
  if (!o.isMesh || Array.isArray(o.material)) return false
  const m = o.material, g = o.userData.baseGeometry ?? o.geometry
  if (!m || m.alphaTest > 0 || m.alphaMap || !g?.attributes?.position) return false
  if (g.groups.length > 1 || Object.keys(g.morphAttributes).length) return false
  return (g.index ? g.index.count : g.attributes.position.count) / 3 >= MIN_TRIANGLES
}

function build(geo, scale) {
  const attr = geo.attributes.position
  const pos = positions(attr)
  const src = geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: attr.count }, (_, i) => i)
  // UV·법선 이음매로 갈라진 정점을 위치 기준으로 하나로 묶어야 이음매를 넘어 줄일 수 있다
  // 코드로 만든 모양은 삼각형마다 정점이 따로 있고 좌표가 미세하게 어긋나 있어, 0.1 mm 격자에 맞춘 좌표로 같은 점을 찾는다
  const grid = 1e-4 / Math.max(scale, 1e-3), snapped = new Float32Array(pos.length)
  for (let i = 0; i < pos.length; i++) snapped[i] = Math.round(pos[i] / grid) * grid
  const remap = MeshoptSimplifier.generatePositionRemap(snapped, 3)
  for (let i = 0; i < src.length; i++) src[i] = remap[src[i]]
  const [indices] = MeshoptSimplifier.simplify(src, pos, 3, 0, ERROR_M / Math.max(scale, 1e-3), ['ErrorAbsolute', 'Permissive']) // Permissive: 묶은 정점의 이음매를 넘어 줄이도록 허용(깊이만 그리므로 무방)
  if (indices.length > src.length * KEEP_IF_ABOVE) return null
  const g = new BufferGeometry()
  for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a)
  g.setIndex(new BufferAttribute(attr.count < 65536 ? Uint16Array.from(indices) : indices, 1))
  if (!geo.boundingSphere) geo.computeBoundingSphere()
  if (!geo.boundingBox) geo.computeBoundingBox()
  g.boundingSphere = geo.boundingSphere
  g.boundingBox = geo.boundingBox
  g.name = `${geo.name || 'mesh'}_shadow`
  return g
}

/**
 * renderer 의 그림자 지도 그리기를 감싸, 그 순간에만 단순 모양을 끼운다. 반환값: { sweep(scene), work(), dispose() }
 *  sweep : 장면을 훑어 그림자를 드리우는 큰 물체를 대기열에 넣는다 (가끔 호출)
 *  work  : 대기열의 물체를 시간 예산 안에서 단순화한다 (매 프레임 호출)
 */
export function installShadowLod(renderer) {
  const shadowMap = renderer.shadowMap
  const original = shadowMap.render
  const tracked = new Set(), queue = []
  const swapped = []
  shadowMap.render = function (...args) {
    const on = !(import.meta.env.DEV && typeof window !== 'undefined' && window.__shadowLod === false) // 개발용 비교 스위치
    if (on) for (const o of tracked) {
      if (!o.castShadow || !o.visible) continue
      const base = o.userData.baseGeometry ?? o.geometry
      const sg = cache.get(base)
      if (!sg || o.geometry === sg) continue
      swapped.push(o, o.geometry); o.geometry = sg
    }
    try { return original.apply(this, args) } finally {
      for (let i = 0; i < swapped.length; i += 2) swapped[i].geometry = swapped[i + 1]
      swapped.length = 0
    }
  }
  return {
    sweep(scene) {
      scene.traverse((o) => {
        if (!o.castShadow || tracked.has(o) || !eligible(o)) return
        tracked.add(o)
        const base = o.userData.baseGeometry ?? o.geometry
        if (!cache.has(base)) queue.push(o)
      })
      for (const o of tracked) if (!o.parent) tracked.delete(o) // 장면에서 빠진 물체
    },
    work() {
      if (!ready || !queue.length) return
      const until = performance.now() + BUDGET_MS
      while (queue.length && performance.now() < until) {
        const o = queue.pop(), base = o.userData.baseGeometry ?? o.geometry
        if (cache.has(base)) continue
        cache.set(base, build(base, o.matrixWorld.getMaxScaleOnAxis()))
      }
    },
    stats() {
      let before = 0, after = 0, n = 0
      for (const o of tracked) {
        const base = o.userData.baseGeometry ?? o.geometry, sg = cache.get(base)
        const t = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1)
        before += t(base); after += t(sg || base); if (sg) n++
      }
      return { 대상: tracked.size, 줄인물체: n, 삼각형전: Math.round(before), 삼각형후: Math.round(after), 대기: queue.length }
    },
    dispose() { shadowMap.render = original; tracked.clear(); queue.length = 0 },
  }
}
