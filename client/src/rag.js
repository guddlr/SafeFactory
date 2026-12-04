import { Mesh, PlaneGeometry, MeshStandardMaterial, DoubleSide, BufferAttribute, Color } from 'three'

// 롤러 표면을 닦는 면걸레: 판처럼 빳빳하지 않게, 롤러 곡면을 따라 눌리고
// 양손 바깥과 작업자 쪽 끝은 축 늘어지며, 손바닥 아래로는 주름이 모인다.
const W = .46, D = .28, NX = 30, NZ = 18
const HANDS = [-.13, .13]
const smoothstep = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x) }

export function createRag() {
  const geometry = new PlaneGeometry(W, D, NX, NZ).rotateX(-Math.PI / 2)
  const base = geometry.attributes.position.array.slice()
  // 기름때·먼지 얼룩: 롤러에 닿는 가운데와 손이 쥔 곳이 더 어둡다
  const colors = new Float32Array(base.length), clean = new Color('#dcd6c6'), dirty = new Color('#6f6a5f'), c = new Color()
  for (let i = 0; i < base.length; i += 3) {
    const x = base[i], z = base[i + 2]
    const stain = .55 * Math.exp(-((z + .03) ** 2) / .004) * (.6 + .4 * Math.sin(x * 23 + 1.3)) + .18 * Math.max(0, Math.sin(x * 61 + z * 37))
    c.copy(clean).lerp(dirty, Math.min(.75, stain)); colors.set([c.r, c.g, c.b], i)
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  const material = new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: .97, metalness: 0, side: DoubleSide })
  const rag = new Mesh(geometry, material); rag.name = 'rag'; rag.castShadow = true; rag.receiveShadow = true
  rag.userData.update = (t = 0, drawIn = 0) => {
    const pos = geometry.attributes.position, a = pos.array
    for (let i = 0; i < a.length; i += 3) {
      let x = base[i], z = base[i + 2]
      // 손바닥 쪽으로 천이 끌려 모인다(문지를 때 앞뒤로 살짝 밀림)
      const rub = .012 * Math.sin(t * 5.2)
      let y = 0
      // 롤러(반지름 약 .21) 곡면을 따라 눌림: 손에서 멀어질수록 아래로 감긴다
      y -= (z + .02) ** 2 / (2 * .21)
      // 양손 바깥쪽은 아래로 축 늘어짐
      const out = Math.max(0, Math.abs(x) - .15); y -= 7 * out * out + .45 * out
      // 작업자 쪽 끝자락은 손 앞에서 처진다
      const front = Math.max(0, z - .05); y -= 2.4 * front * front + .35 * front
      // 손바닥 아래로 모인 주름(손에서 퍼지는 물결), 천 전체의 잔주름
      for (const hx of HANDS) {
        const r = Math.hypot(x - hx, z - .01)
        y += .011 * Math.sin(r * 78 - t * 2.6) * Math.exp(-r * 9)
        x -= (x - hx) * .12 * Math.exp(-r * 14)
      }
      y += .0035 * Math.sin(x * 57 + z * 29 + .7) + .0025 * Math.sin(z * 71 - x * 23)
      // 말려 들어갈 때는 롤러 쪽(-z) 천이 먼저 끌려 들어가 팽팽해진다
      z -= drawIn * .06 * smoothstep(.1, -.14, z)
      a[i] = x + rub * smoothstep(-.14, .05, z); a[i + 1] = y; a[i + 2] = z
    }
    pos.needsUpdate = true; geometry.computeVertexNormals()
  }
  rag.userData.update(0, 0)
  return rag
}
