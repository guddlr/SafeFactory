import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, SRGBColorSpace, DoubleSide } from 'three'

// 롤러 컨베이어에 달라붙은 택배·출고 라벨.
// 상자에서 떨어진 라벨이 롤러 둘레에 감겨 붙고, 일부는 반쯤 떼어져 끝이 말려 올라가 있으며,
// 이미 떼어 낸 자리에는 누렇고 끈적한 접착제 자국과 찢긴 종이 조각이 남아 있다.

function labelTexture(seed) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 384
  const g = c.getContext('2d'), w = 256, h = 384
  let s = seed; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280
  g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, w, h)
  // 감열지 라벨: 굵은 테두리 칸, 수신처 문구, 큰 숫자, 바코드
  g.strokeStyle = '#1a1a1a'; g.lineWidth = 4; g.strokeRect(8, 8, w - 16, h - 16)
  g.lineWidth = 3; for (const y of [86, 190, 250]) { g.beginPath(); g.moveTo(8, y); g.lineTo(w - 8, y); g.stroke() }
  g.fillStyle = '#1a1a1a'; g.font = '900 30px system-ui,sans-serif'; g.fillText('TO', 18, 42)
  g.font = '600 15px system-ui,sans-serif'
  for (let i = 0; i < 3; i++) g.fillRect(64, 22 + i * 20, 90 + rnd() * 90, 9)
  g.font = '900 58px system-ui,sans-serif'; g.fillText(String(100 + Math.floor(rnd() * 899)), 18, 160)
  g.fillRect(150, 110, 80, 60); g.fillStyle = '#f4f1e8'; g.font = '900 40px system-ui,sans-serif'; g.fillText(seed % 2 ? 'B2' : 'A7', 160, 156)
  g.fillStyle = '#1a1a1a'; for (let i = 0; i < 4; i++) g.fillRect(18, 202 + i * 11, 60 + rnd() * 150, 6)
  let x = 22
  while (x < w - 26) { const bw = 1 + Math.floor(rnd() * 4); g.fillRect(x, 262, bw, 82); x += bw + 1 + Math.floor(rnd() * 3) }
  g.font = '500 13px monospace'; g.fillText(`${seed}0482 1937 55${seed}`, 40, 362)
  // 롤러에 눌리고 닦인 얼룩, 신너에 번진 자국
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(70,60,40,${.04 + rnd() * .08})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 6 + rnd() * 30, 3 + rnd() * 10, rnd() * 3, 0, 7); g.fill() }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4
  return t
}

// 반지름 r 롤러 위에 감긴 띠: 롤러 꼭대기(angle 0)에서 둘레를 따라 arc(m) 만큼 감기고,
// peel 길이(m)만큼은 롤러에서 떨어져 접선 방향으로 뻗다가 위로 말려 올라간다.
// 롤러 축은 z, 띠 너비 width 는 z 방향. 가운데 기준 각 center(rad, +면 +x 쪽).
function wrappedStrip(r, width, arc, center = 0, peel = 0, curl = 0) {
  const nu = 28, nv = 6, pos = [], uv = [], idx = []
  const total = arc + peel
  for (let i = 0; i <= nu; i++) {
    const s = (i / nu) * total - arc / 2
    let x, y
    if (s <= arc / 2) { const a = center + s / r; x = Math.sin(a) * r; y = Math.cos(a) * r }
    else {
      const a = center + arc / (2 * r), d = s - arc / 2
      const tx = Math.cos(a), ty = -Math.sin(a) // 롤러를 따라 내려가던 방향
      const bend = curl * d * d / Math.max(peel, 1e-3) // 위로 말려 올라감
      x = Math.sin(a) * r + tx * d - Math.sin(a) * 0 + 0
      y = Math.cos(a) * r + ty * d + bend * 1.0
      x += Math.sin(a) * bend * .3
    }
    for (let j = 0; j <= nv; j++) {
      const z = (j / nv - .5) * width
      // 가장자리는 아주 살짝 들뜸
      const lift = .0006 * Math.abs(j / nv - .5) * 2
      const k = 1 + lift / r
      pos.push(x * k, y * k, z); uv.push(j / nv, 1 - i / nu)
    }
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + nv + 1
    idx.push(a, b, a + 1, b, b + 1, a + 1)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(idx); geo.computeVertexNormals()
  return geo
}

const residueMat = new MeshStandardMaterial({ name: 'label_adhesive_residue', color: '#c9b98c', roughness: .35, metalness: 0, transparent: true, opacity: .72, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })
const paperMat = new MeshStandardMaterial({ name: 'torn_label_paper', color: '#e8e3d6', roughness: .85, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 })

// rollers: 롤러 중심 x 목록, y: 롤러 중심 높이, r: 롤러 반지름
export function createConveyorStickers({ rollers, y, r }) {
  const root = new Group(); root.name = 'conveyor_stickers'
  const R = r + .0012
  const add = (geo, mat, x, z) => { const m = new Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; root.add(m); return m }
  // 1) 롤러에 고스란히 감겨 붙은 라벨
  add(wrappedStrip(R, .10, .15, .15), new MeshStandardMaterial({ map: labelTexture(3), roughness: .6, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }), rollers[1], .06)
  // 2) 반쯤 떼어져 끝이 말려 올라간 라벨(작업자 쪽 롤러)
  add(wrappedStrip(R, .095, .07, -.35, .06, .05), new MeshStandardMaterial({ map: labelTexture(8), roughness: .6, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }), rollers[2], .15)
  // 3) 떼어 낸 자리: 누런 접착제 자국 + 찢겨 남은 종이 조각
  add(wrappedStrip(R + .0004, .085, .11, .05), residueMat, rollers[0], .14)
  add(wrappedStrip(R + .0004, .06, .07, -.2), residueMat, rollers[2], -.04)
  add(wrappedStrip(R + .0008, .03, .025, .08), paperMat, rollers[0], .17)
  add(wrappedStrip(R + .0008, .02, .03, -.02), paperMat, rollers[0], .115)
  add(wrappedStrip(R + .0008, .025, .02, -.24), paperMat, rollers[2], -.03)
  return root
}
