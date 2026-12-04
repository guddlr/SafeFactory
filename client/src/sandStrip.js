import { Mesh, BufferGeometry, BufferAttribute, MeshStandardMaterial, DoubleSide } from 'three'

// 선반 사포 띠(슈샤인 방식): 한 장의 띠가 가공물 뒤쪽을 반 바퀴 넘게 감싸고,
// 위·아래에서 접선으로 빠져나와 작업자의 양손까지 끊김 없이 이어진다.
// 좌표: 도구 원점 = 가공물 축, (y, z) 평면에 띠 중심선, x = 띠 폭 방향.
const R = .068, W = .05, ARC = 40, TAIL = 8
const material = new MeshStandardMaterial({ name: 'emery_cloth', color: '#a8814f', roughness: .95, metalness: 0, side: DoubleSide })

// 손 쪽 점 g에서 원에 긋는 접선의 접점 각도(+y에서 +z 쪽으로 잰 각). sign: +1 아래·뒤쪽, -1 위쪽
function tangentAngle(g, sign) {
  const d = Math.max(R * 1.02, Math.hypot(g[0], g[1]))
  return Math.atan2(g[1], g[0]) + sign * Math.acos(R / d)
}

export function createSandStrip() {
  const n = TAIL + ARC + TAIL + 1
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(n * 2 * 3), 3))
  const index = []
  for (let i = 0; i < n - 1; i++) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  geometry.setIndex(index)
  const strip = new Mesh(geometry, material); strip.name = 'sand_strip'; strip.castShadow = true; strip.receiveShadow = true
  const points = Array.from({ length: n }, () => [0, 0])
  // upper, lower: 두 손이 쥔 끝 [y, z] (가공물 축 기준)
  strip.userData.update = (upper, lower) => {
    const a0 = tangentAngle(lower, 1), a1 = tangentAngle(upper, -1) + Math.PI * 2
    let k = 0
    for (let i = 0; i < TAIL; i++, k++) { const u = i / TAIL; points[k][0] = lower[0] + (R * Math.cos(a0) - lower[0]) * u; points[k][1] = lower[1] + (R * Math.sin(a0) - lower[1]) * u }
    for (let i = 0; i <= ARC; i++, k++) { const a = a0 + (a1 - a0) * i / ARC; points[k][0] = R * Math.cos(a); points[k][1] = R * Math.sin(a) }
    for (let i = 1; i <= TAIL; i++, k++) { const u = i / TAIL; points[k][0] = R * Math.cos(a1) + (upper[0] - R * Math.cos(a1)) * u; points[k][1] = R * Math.sin(a1) + (upper[1] - R * Math.sin(a1)) * u }
    const p = geometry.attributes.position.array
    for (let i = 0; i < n; i++) {
      const [y, z] = points[i]
      p.set([-W / 2, y, z, W / 2, y, z], i * 6)
    }
    geometry.attributes.position.needsUpdate = true
    geometry.computeVertexNormals(); geometry.computeBoundingSphere()
  }
  return strip
}
