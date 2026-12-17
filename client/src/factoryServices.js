import { BoxGeometry, CanvasTexture, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, TorusGeometry } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { filletBox, filletCylinder } from './bevel.js'

// 공장 건물의 '설비 인프라' — 실제 공장 천장·벽이 비어 보이지 않게 하는 요소.
// 원칙: 안전교육 판단 대상과 헷갈릴 수 있는 것(소화기·표지판·바닥 물건·황흑 줄무늬)은 넣지 않고,
//       선반·설비·크레인(상단 5.37 m)과 부딪히지 않는 높이(벽 3 m↑, 천장 5.9 m↑)에만 둔다.
// 좌표는 factory_01.glb 기준: 기둥 x=±11.63, z=-18…18 (6 m 간격), 중도리 x=±1.2 ±4.2 ±7.2 ±10.2.

const BAYS = [-18, -12, -6, 0, 6, 12, 18]
// Keep the three lighting circuits consistent in the live scene and Cycles.
const lampProfiles = [12.5, 10, 11.5, 9.5, 12, 11].map((candela,index) =>
  Object.freeze({ candela, color: index % 3 !== 1 ? '#e4eeff' : '#fff2db' }))
export const lampProfile = index => lampProfiles[index % lampProfiles.length]
const SLOPE = 0.209 // 지붕 경사 (Δy/Δx)
/** 서까래 하단 높이 (처마 5.41 m → 용마루 쪽으로 상승) */
export const rafterBottom = (x) => 5.41 + SLOPE * (11.6 - Math.abs(x))
/** 중도리 하단 높이 */
export const purlinBottom = (x) => 6.16 + SLOPE * (10.2 - Math.abs(x))

// 금속도는 0(도장·플라스틱) 또는 1(아연도금·알루미늄·황동 등 맨 금속)
const mat = (name, color, metalness, roughness) => new MeshStandardMaterial({ name, color, metalness, roughness })
const M = {
  sprinkler: mat('sprinkler_red_paint', '#a5322a', 0, 0.55),
  galv: mat('galvanized_steel', '#a8adb0', 1, 0.42),
  rod: mat('threaded_rod_steel', '#7d8287', 1, 0.5),
  cable: mat('cable_black', '#1d1f21', 0, 0.7),
  conduit: mat('conduit_grey_paint', '#9ba1a4', 0, 0.55),
  box: mat('junction_box_grey_paint', '#c3c6c2', 0, 0.6),
  plate: mat('base_plate_steel', '#5a5f64', 0, 0.6),
  fan: mat('fan_housing_galvanized_steel', '#959a9d', 1, 0.45),
  blade: mat('fan_blade_aluminum', '#c4c8cb', 1, 0.35),
  head: mat('sprinkler_head_brass', '#b08d4a', 1, 0.35),
}

function builder() {
  const batches = new Map()
  const add = (m, g) => {
    const n = g.index ? g.toNonIndexed() : g
    if (n !== g) g.dispose()
    if (!batches.has(m)) batches.set(m, [])
    batches.get(m).push(n)
  }
  const finish = (parent, { cast = [] } = {}) => {
    for (const [m, gs] of batches) {
      const mesh = new Mesh(mergeGeometries(gs), m)
      mesh.name = `services_${m.name}`
      mesh.castShadow = cast.includes(m)
      mesh.receiveShadow = true
      mesh.raycast = () => {} // 배경 요소: 클릭·근접 상호작용 대상 아님
      parent.add(mesh)
      gs.forEach((g) => g.dispose())
    }
  }
  return { add, finish }
}

// 축 방향 원통 (z 축 / x 축 / y 축)
const alongZ = (r, x, y, z0, z1, m, seg = 12) => filletCylinder(r, z1 - z0, m, seg).rotateX(Math.PI / 2).translate(x, y, (z0 + z1) / 2)
const alongX = (r, x0, x1, y, z, m, seg = 10) => filletCylinder(r, x1 - x0, m, seg).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, y, z)
const alongY = (r, x, y0, y1, z, seg = 6) => new CylinderGeometry(r, r, y1 - y0, seg).translate(x, (y0 + y1) / 2, z)

function sprinklers(b) {
  const Y = 7.3
  for (const x of [-1.2, 1.2]) {
    b.add(M.sprinkler, alongZ(0.05, x, Y, -19.6, 19.6, M.sprinkler, 16))
    // 행거: 3 m 마다 중도리까지
    for (let z = -16.5; z <= 16.5; z += 3) b.add(M.rod, alongY(0.006, x, Y + 0.05, purlinBottom(x), z))
    // 가지관 (서까래 사이, 3 m 간격) + 아래로 향한 헤드
    for (let z = -16.5; z <= 16.5; z += 3) {
      const s = Math.sign(x), x0 = x, x1 = s * 5
      b.add(M.rod, alongZ(.062,x,Y,z-.05,z+.05,M.rod,10))
      b.add(M.rod, alongX(.03,x-.09,x+.09,Y,z,M.rod,8))
      b.add(M.sprinkler, alongX(0.018, Math.min(x0, x1), Math.max(x0, x1), Y, z, M.sprinkler))
      for (const hx of [s * 2.6, s * 3.8, s * 4.95]) {
        b.add(M.sprinkler, alongY(0.012, hx, Y - 0.1, Y, z, 8))
        b.add(M.head, new CylinderGeometry(0.022, 0.012, 0.04, 8).translate(hx, Y - 0.12, z))
      }
    }
  }
}

function duct(b) {
  const X = 4.2, Y = rafterBottom(X) - 0.42, R = 0.3
  b.add(M.galv, alongZ(R, X, Y, -19.6, 17.5, M.galv, 28))
  // 이음 띠 (1.2 m 덕트 조각마다) — 매끈한 튜브가 아니라 조립된 덕트로 보이게
  for (let z = -19; z <= 17; z += 1.2) b.add(M.galv, new TorusGeometry(R + 0.004, 0.008, 6, 28).translate(X, Y, z))
  // 끝 마개 + 서까래 사이 디퓨저(아래로 짧은 원통 + 갓)
  b.add(M.galv, new CylinderGeometry(R, R, 0.02, 28).rotateX(Math.PI / 2).translate(X, Y, 17.5))
  for (const z of [-15, -9, -3, 3, 9, 15]) {
    b.add(M.rod, new TorusGeometry(.153,.014,5,16).rotateX(Math.PI/2).translate(X,Y-R-.07,z))
    b.add(M.rod, alongY(.22,X,Y-R-.34,Y-R-.32,z,16))
    b.add(M.galv, alongY(0.14, X, Y - R - 0.25, Y - R + 0.05, z, 16))
    b.add(M.galv, new CylinderGeometry(0.16, 0.28, 0.08, 20).translate(X, Y - R - 0.29, z))
  }
  // 띠 행거 2 가닥씩, 중도리까지
  for (let z = -18; z <= 16; z += 2.4) for (const dx of [-R - 0.01, R + 0.01]) b.add(M.rod, new BoxGeometry(0.004, purlinBottom(X) - Y, 0.03).translate(X + dx, (Y + purlinBottom(X)) / 2, z))
}

function cableTray(b) {
  const X = -7.2, Y = rafterBottom(X) - 0.22, W = 0.45, z0 = -19.4, z1 = 19.4
  // 사다리형 트레이: 양쪽 C형 레일 + 30 cm 간격 가로대
  for (const s of [-1, 1]) {
    b.add(M.galv, filletBox([0.004, 0.1, z1 - z0], M.galv).translate(X + s * W / 2, Y + 0.05, (z0 + z1) / 2))
    b.add(M.galv, new BoxGeometry(0.03, 0.004, z1 - z0).translate(X + s * (W / 2 - 0.015), Y + 0.1, (z0 + z1) / 2))
    b.add(M.galv, new BoxGeometry(0.03, 0.004, z1 - z0).translate(X + s * (W / 2 - 0.015), Y, (z0 + z1) / 2))
  }
  for (let z = z0 + 0.15; z < z1; z += 0.3) b.add(M.galv, new BoxGeometry(W, 0.012, 0.03).translate(X, Y + 0.006, z))
  // 케이블 다발 (굵기·위치가 조금씩 다르게)
  const cables = [[-0.15, 0.022], [-0.09, 0.016], [-0.04, 0.026], [0.02, 0.014], [0.07, 0.02], [0.13, 0.018]]
  for (const [dx, r] of cables) b.add(M.cable, alongZ(r, X + dx, Y + 0.012 + r, z0, z1, M.cable, 8))
  for (let z = -16.5; z < 18; z += 3) {
    b.add(M.rod, new BoxGeometry(W+.055,.035,.045).translate(X,Y-.018,z))
    for (const sign of [-1,1]) {
      b.add(M.rod,alongY(.009,X+sign*.24,Y-.045,purlinBottom(X),z))
      b.add(M.rod,alongY(.018,X+sign*.24,Y-.05,Y-.034,z))
    }
  }
  // 전산볼트 행거 (1.5 m 간격, 한 쌍) + 하부 받침대
  for (let z = z0 + 0.6; z < z1; z += 1.5) {
    for (const s of [-1, 1]) b.add(M.rod, alongY(0.005, X + s * (W / 2 + 0.03), Y - 0.04, purlinBottom(X), z))
    b.add(M.galv, new BoxGeometry(W + 0.12, 0.03, 0.04).translate(X, Y - 0.025, z))
  }
}

function wallServices(b) {
  for (const s of [-1, 1]) {
    const xc = s * 11.38 // 기둥 안쪽 면에 붙인 전선관
    b.add(M.conduit, alongZ(0.025, xc, 4.3, -17.4, 17.4, M.conduit, 10))
    // 1.5 m 마다 새들 클램프
    for (let z = -17; z <= 17; z += 1.5) b.add(M.conduit, new BoxGeometry(0.05, 0.06, 0.02).translate(xc + s * 0.01, 4.3, z))
    BAYS.forEach((z, i) => {
      // 기둥 정션박스 (전선관이 들어가는 회색 박스) — 끝 기둥(출입문 쪽)은 제외
      if (Math.abs(z) < 18) b.add(M.box, filletBox([0.1, 0.24, 0.2], M.box).translate(s * 11.4, 4.3, z))
      // 격자로 하나씩: 3 m 높이 분기 박스까지 내려오는 짧은 전선관
      if (Math.abs(z) < 18 && i % 2 === 1) {
        b.add(M.conduit, alongY(0.02, s * 11.4, 3.15, 4.2, z + 0.05, 8))
        b.add(M.box, filletBox([0.12, 0.3, 0.22], M.box).translate(s * 11.39, 3.0, z + 0.05))
      }
      // 기둥 베이스 플레이트 + 앵커볼트
      b.add(M.plate, filletBox([0.45, 0.025, 0.5], M.plate).translate(s * 11.63, 0.0125, z))
      // Splice plate below the haunch, hex heads, and uneven weld beads
      // along the column foot. All fasteners join the existing batches.
      b.add(M.plate, new BoxGeometry(.02,.48,.295).translate(s*11.44,5.17,z))
      for(const dz of [-.095,.095]){
        for(const y of [5.01,5.17,5.33])
          b.add(M.rod, new CylinderGeometry(.022,.022,.025,6).rotateZ(Math.PI/2).translate(s*11.42,y,z+dz))
        b.add(M.plate,new BoxGeometry(.124,.017,.016).rotateZ(s*.95).translate(s*11.413,.078,z+dz))
      }
      for(let j=0;j<22;j++) b.add(M.rod,new CylinderGeometry(.013+.0015*Math.sin(j*3),.011,.016,6)
        .rotateX(1.38).translate(s*11.45,.027,z+(j-10.5)*.013))
      for (const dx of [-0.16, 0.16]) for (const dz of [-0.19, 0.19]) b.add(M.plate, new CylinderGeometry(0.014, 0.014, 0.05, 6).translate(s * 11.63 + dx, 0.03, z + dz))
    })
  }
}

function labelTexture(text) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64
  const g = c.getContext('2d')
  g.fillStyle = '#f1f0ea'; g.fillRect(0, 0, 128, 64)
  g.strokeStyle = '#2b2e30'; g.lineWidth = 4; g.strokeRect(4, 4, 120, 56)
  g.fillStyle = '#2b2e30'; g.font = 'bold 38px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.fillText(text, 64, 35)
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4
  return t
}

function columnLabels(parent) {
  if (typeof document === 'undefined') return
  const geo = new PlaneGeometry(0.26, 0.13)
  for (const [s, row] of [[-1, 'A'], [1, 'B']]) BAYS.forEach((z, i) => {
    const m = new Mesh(geo, new MeshStandardMaterial({ name: 'column_label', map: labelTexture(`${row}-${i + 1}`), roughness: 0.8 }))
    m.position.set(s * 11.45 - s * 0.004, 3.4, z)
    m.rotation.y = -s * Math.PI / 2 // 건물 안쪽을 향하게
    m.raycast = () => {}
    parent.add(m)
  })
}

function exhaustFans(parent) {
  const fans = []
  for (const x of [-7, 7]) {
    const unit = new Group(); unit.name = 'exhaust_fan'
    unit.position.set(x, 5.2, 19.8)
    const b = builder()
    b.add(M.fan, filletBox([1.0, 1.0, 0.22], M.fan).translate(0, 0, -0.11))
    b.add(M.fan, new CylinderGeometry(0.42, 0.42, 0.24, 32, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.13))
    // 안쪽 보호망: 동심원 + 십자
    for (const r of [0.14, 0.26, 0.38]) b.add(M.rod, new TorusGeometry(r, 0.005, 4, 32).translate(0, 0, -0.25))
    b.add(M.rod, new BoxGeometry(0.8, 0.01, 0.01).translate(0, 0, -0.25))
    b.add(M.rod, new BoxGeometry(0.01, 0.8, 0.01).translate(0, 0, -0.25))
    b.finish(unit, { cast: [M.fan] })
    const rotor = new Group(); rotor.position.z = -0.14
    const rb = builder()
    rb.add(M.blade, new CylinderGeometry(0.06, 0.06, 0.08, 16).rotateX(Math.PI / 2))
    for (let i = 0; i < 5; i++) {
      const blade = new BoxGeometry(0.34, 0.11, 0.008).translate(0.21, 0, 0).rotateX(0.35).rotateZ((i / 5) * Math.PI * 2)
      rb.add(M.blade, blade)
    }
    rb.finish(rotor)
    unit.add(rotor)
    parent.add(unit)
    fans.push(rotor)
  }
  return fans
}

/** 공장 설비 인프라 그룹 + 회전시킬 배기팬 날개 */
export function createFactoryServices() {
  const group = new Group(); group.name = 'factory_services'
  const b = builder()
  sprinklers(b); duct(b); cableTray(b); wallServices(b)
  b.finish(group, { cast: [M.galv, M.sprinkler, M.cable, M.box] })
  columnLabels(group)
  const fans = exhaustFans(group)
  return { group, fans }
}
