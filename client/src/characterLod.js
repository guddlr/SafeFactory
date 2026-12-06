import { MeshoptSimplifier } from 'meshoptimizer'
import { BufferAttribute, BufferGeometry } from 'three'

// 멀리 있는 작업자용 저해상도 모양 (LOD).
// 정점 데이터(위치·법선·UV·뼈대 가중치)는 원본을 그대로 같이 쓰고, 삼각형 연결(index)만 줄인 목록으로 바꾼다.
//  → 뼈대 애니메이션·재질·텍스처는 그대로, 그래픽카드 메모리도 index 만큼만 더 쓴다.
// 같은 모델의 작업자들은 원본 geometry 를 공유하므로 모양별로 한 번만 만들어 둔다.
export const LOD_LEVELS = [
  { near: 0, ratio: 1 },        // 가까이: 원본
  { near: 8, ratio: 0.35 },     // 8 m 부터: 삼각형 35 %
  { near: 16, ratio: 0.15 },    // 16 m 부터: 삼각형 15 %
]
const MIN_TRIANGLES = 1500 // 이보다 작은 부품(속눈썹 등)은 줄여도 이득이 없다

let ready = false
MeshoptSimplifier.ready.then(() => { ready = true }).catch(() => {})

const cache = new WeakMap()

function positions(attr) {
  const out = new Float32Array(attr.count * 3)
  for (let i = 0; i < attr.count; i++) { out[i * 3] = attr.getX(i); out[i * 3 + 1] = attr.getY(i); out[i * 3 + 2] = attr.getZ(i) }
  return out
}

function simplified(geo, ratio, pos) {
  const src = geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: geo.attributes.position.count }, (_, i) => i)
  const target = Math.max(3, Math.floor((src.length * ratio) / 3) * 3)
  // 오차 한도는 모델 크기 대비 비율. 멀수록 더 크게 허용해도 화면에선 티가 안 난다
  const [indices, ] = MeshoptSimplifier.simplify(src, pos, 3, target, ratio < 0.2 ? 0.06 : 0.025)
  const g = new BufferGeometry()
  for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a)
  const count = geo.attributes.position.count
  g.setIndex(new BufferAttribute(count < 65536 ? Uint16Array.from(indices) : indices, 1))
  g.boundingBox = geo.boundingBox
  g.boundingSphere = geo.boundingSphere
  g.name = `${geo.name || 'mesh'}_lod${ratio}`
  return g
}

/** 원본 geometry 의 단계별 모양 [원본, 35 %, 15 %]. 줄일 필요 없는 부품이면 null, 줄이는 도구가 아직 준비 전이면 undefined */
export function lodGeometries(geo) {
  if (!ready) return undefined
  if (!geo?.attributes?.position || geo.groups.length || Object.keys(geo.morphAttributes).length) return null
  if (cache.has(geo)) return cache.get(geo)
  const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3
  let levels = null
  if (tris >= MIN_TRIANGLES) {
    const pos = positions(geo.attributes.position)
    levels = LOD_LEVELS.map(l => (l.ratio === 1 ? geo : simplified(geo, l.ratio, pos)))
  }
  cache.set(geo, levels)
  return levels
}

/** 카메라 거리(m) → 단계 번호. 경계에서 깜박이지 않게 지금 단계에서 벗어날 때 1 m 여유를 둔다 */
export function lodLevel(distance, current = 0) {
  let level = 0
  for (let i = 1; i < LOD_LEVELS.length; i++) if (distance >= LOD_LEVELS[i].near + (i > current ? 1 : -1)) level = i
  return level
}
