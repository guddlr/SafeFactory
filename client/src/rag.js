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

// 손바닥으로 눌러 닦는 작은 면걸레(신너 묻힌 천): 판이 아니라 손 아래로 뭉쳐 주름이 모이고,
// 가장자리는 얇게 처지며 모서리 한쪽은 접혀 있다. 신너에 젖은 가운데는 짙고, 닦아 낸 때가 줄무늬로 묻어 있다.
// palm: 손바닥이 누르는 곳(천 기준 좌표 x,z)
export function createWipeCloth(palm = [0, -.03]) {
  const CW = .26, CD = .22, nx = 26, nz = 22
  const geometry = new PlaneGeometry(CW, CD, nx, nz).rotateX(-Math.PI / 2)
  const base = geometry.attributes.position.array.slice()
  const colors = new Float32Array(base.length), cotton = new Color('#e6e0d2'), wet = new Color('#a39a86'), grime = new Color('#5d574c'), c = new Color()
  for (let i = 0; i < base.length; i += 3) {
    const x = base[i], z = base[i + 2], r = Math.hypot(x - palm[0], z - palm[1])
    const soak = Math.exp(-r * r / .006) * (.8 + .2 * Math.sin(x * 40 + z * 23))
    const streak = Math.max(0, Math.sin(z * 90 + Math.sin(x * 17) * 2)) ** 3 * smoothstep(.1, .02, Math.abs(z + .03)) * .7
    c.copy(cotton).lerp(wet, Math.min(.8, soak)).lerp(grime, Math.min(.55, streak + .08 * Math.max(0, Math.sin(x * 53 - z * 31))))
    colors.set([c.r, c.g, c.b], i)
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  const material = new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: .93, metalness: 0, side: DoubleSide })
  const cloth = new Mesh(geometry, material); cloth.name = 'wipe_cloth'; cloth.castShadow = true; cloth.receiveShadow = true
  cloth.userData.update = (t = 0, press = 1) => {
    const a = geometry.attributes.position.array
    const slide = .01 * Math.sin(t * 7.5) // 문지를 때 천이 손을 따라 조금 끌렸다 돌아옴
    for (let i = 0; i < a.length; i += 3) {
      let x = base[i], z = base[i + 2]
      const dx = x - palm[0], dz = z - palm[1], r = Math.hypot(dx, dz), ang = Math.atan2(dz, dx)
      // 손바닥 밑으로 천이 모여 둥글게 뭉친다(눌린 정도만큼 낮아짐)
      let y = .016 * Math.exp(-r * r / .0035) * (1 - .35 * press)
      // 손에서 바깥으로 퍼지는 굵은 주름 몇 갈래
      y += .006 * Math.max(0, Math.sin(ang * 5 + 1.1 + r * 6)) * smoothstep(.02, .06, r) * Math.exp(-r * 9)
      // 가장자리는 얇게 처지고 물결친다
      const ex = Math.max(0, Math.abs(x) - CW / 2 + .05), ez = Math.max(0, Math.abs(z) - CD / 2 + .05)
      y -= 1.8 * (ex * ex + ez * ez) - .004 * Math.sin(x * 70 + z * 45) * smoothstep(0, .04, ex + ez)
      // 오른쪽 앞 모서리는 반쯤 접혀 겹쳐 있다
      const fold = smoothstep(.05, .11, x + z * .6 + .02 * Math.sin(z * 40))
      if (fold > 0) { x -= fold * .05; z -= fold * .025; y += fold * .007 }
      // 천이 손 쪽으로 끌려 모이고, 문지를 때 같이 밀린다
      x -= dx * .18 * Math.exp(-r * 12); z -= dz * .18 * Math.exp(-r * 12)
      x += slide * Math.exp(-r * 6)
      y += .0018 * Math.sin(x * 120 + z * 85) + .0012 * Math.sin(z * 150 - x * 60)
      a[i] = x; a[i + 1] = Math.max(y, -.012); a[i + 2] = z
    }
    geometry.attributes.position.needsUpdate = true; geometry.computeVertexNormals()
  }
  cloth.userData.update(0, 1)
  return cloth
}
