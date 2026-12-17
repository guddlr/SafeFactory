// 라이트맵용 두 번째 UV(uv1)를 '같은 코드'로 만든다.
//  - client/tools/export-lightmap-scene.mjs 가 Blender 굽기용 장면을 만들 때
//  - 브라우저가 공장 메시에 라이트맵을 입힐 때
// 두 쪽이 같은 삼각형 순서(toNonIndexed)와 같은 계산을 쓰므로 GLB 를 다시 내보낼 필요가 없다.
// 같은 평면 위 삼각형을 한 차트로 묶어(창 주변 벽 조각도 한 장) 평면 좌표로 펼치고 선반 방식으로 채운다.

const PLANE_TOLERANCE = 0.02 // m: 이보다 가까운 평행 면은 같은 차트

function sub(p, i, j) { return [p[j] - p[i], p[j + 1] - p[i + 1], p[j + 2] - p[i + 2]] }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
function norm(a) { const l = Math.hypot(...a); return l > 0 ? a.map((v) => v / l) : a }
const dot = (a, p, i) => a[0] * p[i] + a[1] * p[i + 1] + a[2] * p[i + 2]

/**
 * @param {ArrayLike<number>} positions 비인덱스 삼각형 정점 (월드 좌표, xyz 연속)
 * @param {{ size?: number, padding?: number, focus?: number[], backWeight?: number }} opts
 *   size: 아틀라스 픽셀, padding: 차트 사이 여백(px),
 *   focus: 건물 안쪽 기준점 — 이 점을 등진 면(바깥벽·바닥 밑면)은 backWeight 배율의 낮은 해상도
 * @returns {{ uv: Float32Array, rects: {x:number,y:number,w:number,h:number}[] }} 정점별 uv1 과 차트 픽셀 영역
 */
export function lightmapLayout(positions, { size = 1024, padding = 4, focus = null, backWeight = 0.1 } = {}) {
  const triCount = Math.floor(positions.length / 9)
  const charts = new Map(), order = []
  const triChart = new Array(triCount)
  for (let t = 0; t < triCount; t++) {
    const i = t * 9
    const n = norm(cross(sub(positions, i, i + 3), sub(positions, i, i + 6)))
    if (!Number.isFinite(n[0]) || Math.hypot(...n) < 0.5) { triChart[t] = null; continue }
    const key = `${n.map((v) => Math.round(v * 200)).join(',')}|${Math.round(dot(n, positions, i) / PLANE_TOLERANCE)}`
    let c = charts.get(key)
    if (!c) {
      const helper = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
      const u = norm(cross(helper, n)), v = cross(n, u)
      let weight = 1
      if (focus) {
        const cx = (positions[i] + positions[i + 3] + positions[i + 6]) / 3, cy = (positions[i + 1] + positions[i + 4] + positions[i + 7]) / 3, cz = (positions[i + 2] + positions[i + 5] + positions[i + 8]) / 3
        if (n[0] * (focus[0] - cx) + n[1] * (focus[1] - cy) + n[2] * (focus[2] - cz) <= 0) weight = backWeight
      }
      c = { key, u, v, weight, min: [Infinity, Infinity], max: [-Infinity, -Infinity] }
      charts.set(key, c); order.push(c)
    }
    triChart[t] = c
    for (let k = 0; k < 3; k++) {
      const s = dot(c.u, positions, i + k * 3), r = dot(c.v, positions, i + k * 3)
      c.min[0] = Math.min(c.min[0], s); c.max[0] = Math.max(c.max[0], s)
      c.min[1] = Math.min(c.min[1], r); c.max[1] = Math.max(c.max[1], r)
    }
  }
  // 큰 차트부터 (높이 → 폭 → 생성 순서) — 결정론적 정렬
  // 차트 크기(m)에 가중치를 곱해 '화면에 보이는 면'에 해상도를 몰아준다
  const sorted = order.map((c, index) => ({ c, index, w: (c.max[0] - c.min[0]) * c.weight, h: (c.max[1] - c.min[1]) * c.weight }))
    .sort((a, b) => (b.h - a.h) || (b.w - a.w) || (a.index - b.index))
  const area = sorted.reduce((s, e) => s + Math.max(e.w, 0.01) * Math.max(e.h, 0.01), 0)
  let density = Math.sqrt((size * size * 0.8) / Math.max(area, 1e-6)) // px per m
  for (let attempt = 0; attempt < 200; attempt++, density *= 0.96) {
    let x = 0, y = 0, shelf = 0, ok = true
    for (const e of sorted) {
      const w = Math.max(1, Math.ceil(e.w * density)) + padding * 2, h = Math.max(1, Math.ceil(e.h * density)) + padding * 2
      if (x + w > size) { x = 0; y += shelf; shelf = 0 }
      if (w > size || y + h > size) { ok = false; break }
      e.x = x; e.y = y; x += w; shelf = Math.max(shelf, h)
    }
    if (ok) break
  }
  const uv = new Float32Array(triCount * 6)
  const place = new Map(sorted.map((e) => [e.c, e]))
  for (let t = 0; t < triCount; t++) {
    const c = triChart[t]
    if (!c) continue
    const e = place.get(c)
    for (let k = 0; k < 3; k++) {
      const i = t * 9 + k * 3
      uv[t * 6 + k * 2] = (e.x + padding + (dot(c.u, positions, i) - c.min[0]) * density * c.weight) / size
      uv[t * 6 + k * 2 + 1] = (e.y + padding + (dot(c.v, positions, i) - c.min[1]) * density * c.weight) / size
    }
  }
  const rects = sorted.map((e) => ({ x: e.x + padding, y: e.y + padding, w: Math.max(1, Math.ceil(e.w * density)), h: Math.max(1, Math.ceil(e.h * density)) }))
  return { uv, rects }
}

export const lightmapUV = (positions, opts) => lightmapLayout(positions, opts).uv

/** 공장 라이트맵: 굽는 메시별 아틀라스 크기 + 건물 안쪽 기준점 (export 스크립트·클라이언트 공통) */
export const FACTORY_LIGHTMAP = { meshes: { floor: 1024, walls: 1024, roof: 1024 }, focus: [0, 4, 0] }
export const factoryLightmapLayout = (name, positions) =>
  lightmapLayout(positions, { size: FACTORY_LIGHTMAP.meshes[name], focus: FACTORY_LIGHTMAP.focus })
