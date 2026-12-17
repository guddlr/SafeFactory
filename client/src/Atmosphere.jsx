import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, MultiplyBlending,
  SRGBColorSpace, Vector3,
} from 'three'

// 공장 공기감: 떠다니는 먼지, 창으로 들어오는 빛줄기, 바닥의 오래된 사용 흔적.
// 모두 '위험 요소로 오인되지 않는' 수준의 저대비 표현만 쓴다
// (물웅덩이·기름 번들거림·연기처럼 보이는 것은 넣지 않음).

const SUN_DIR = new Vector3(-10, -8, -5).normalize() // WorkshopLighting 의 햇빛 방향과 동일

function seeded(seed) {
  let s = seed >>> 0
  return () => { s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5) >>> 0; return s / 4294967296 }
}

function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 32
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16)
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.4, 'rgba(255,255,255,0.35)'); grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad; g.fillRect(0, 0, 32, 32)
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace
  return t
}

/** 공중 먼지: 아주 작고 느리게 떠다님. 빛줄기·조명 아래에서만 눈에 띄는 밝기 */
// 기본값 배열은 모듈 상수로: 매 렌더 새 배열이면 useMemo 가 매번 다시 만들어 버벅이고 메모리가 샌다
const DUST_BOUNDS = [22, 5, 38]
export function DustMotes({ count = 900, bounds = DUST_BOUNDS, night = false }) {
  const points = useRef()
  const { geometry, seeds } = useMemo(() => {
    const rnd = seeded(77)
    const pos = new Float32Array(count * 3), seeds = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rnd() - 0.5) * bounds[0]
      pos[i * 3 + 1] = 0.3 + rnd() * bounds[1]
      pos[i * 3 + 2] = (rnd() - 0.5) * bounds[2]
      seeds[i] = rnd() * 100
    }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3))
    return { geometry: g, seeds }
  }, [count, bounds[0], bounds[1], bounds[2]])
  const map = useMemo(softDot, [])
  useFrame((state, dt) => {
    // R3F 시계를 쓴다: 사고영상 녹화(프레임 단위)에서도 먼지가 실제 속도로 떠다니게
    const p = geometry.attributes.position, a = p.array, t = state.clock.elapsedTime
    const step = Math.min(dt, 0.05)
    for (let i = 0; i < count; i++) {
      const s = seeds[i]
      a[i * 3] += Math.sin(t * 0.13 + s) * 0.018 * step
      a[i * 3 + 1] += (Math.sin(t * 0.09 + s * 1.7) * 0.012 + 0.004) * step
      a[i * 3 + 2] += Math.cos(t * 0.11 + s * 0.7) * 0.018 * step
      if (a[i * 3 + 1] > bounds[1] + 0.3) a[i * 3 + 1] = 0.3
    }
    p.needsUpdate = true
  })
  return (
    <points ref={points} geometry={geometry} frustumCulled={false}>
      <pointsMaterial map={map} size={0.022} sizeAttenuation transparent depthWrite={false} blending={AdditiveBlending}
        color={night ? '#6f7f99' : '#fff2dc'} opacity={night ? 0.25 : 0.55} fog toneMapped={false} />
    </points>
  )
}

const SHAFT_VERT = /* glsl */`
varying float vAlong; varying vec2 vEdge;
attribute float along; attribute vec2 edge;
void main(){ vAlong = along; vEdge = edge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const SHAFT_FRAG = /* glsl */`
uniform float uOpacity; uniform vec3 uColor; uniform float uTime;
varying float vAlong; varying vec2 vEdge;
void main(){
  float soft = smoothstep(0.0, 0.22, vEdge.x) * smoothstep(1.0, 0.78, vEdge.x) * smoothstep(0.0, 0.18, vEdge.y) * smoothstep(1.0, 0.82, vEdge.y);
  float fade = (1.0 - vAlong) * smoothstep(0.0, 0.06, vAlong);
  float flicker = 0.92 + 0.08 * sin(uTime * 0.6 + vEdge.x * 3.0);
  gl_FragColor = vec4(uColor * uOpacity * soft * fade * flicker, 1.0);
}`

/** 창(window_glass) 메시의 각 창 사각형에서 햇빛 방향으로 바닥까지 뻗는 반투명 빛기둥 */
export function LightShafts({ glass, opacity = 0.2 }) {
  const mat = useRef()
  const geometry = useMemo(() => {
    if (!glass) return null
    glass.updateWorldMatrix(true, false)
    const g = glass.geometry.index ? glass.geometry.toNonIndexed() : glass.geometry
    const p = g.attributes.position, v = new Vector3()
    // 창 유리 정점(모서리뿐)을 월드로 옮겨 햇빛이 들어오는 +x 벽의 창만 z 로 묶는다 (창 폭 2 m, 창 간격 4 m)
    const pts = []
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(glass.matrixWorld); if (v.x > 5) pts.push(v.clone()) }
    pts.sort((a, b) => a.z - b.z)
    const windows = []
    for (const q of pts) {
      const w = windows[windows.length - 1]
      if (w && q.z - w.z1 < 3) { w.z1 = Math.max(w.z1, q.z); w.y0 = Math.min(w.y0, q.y); w.y1 = Math.max(w.y1, q.y); w.x = Math.min(w.x, q.x) }
      else windows.push({ z0: q.z, z1: q.z, y0: q.y, y1: q.y, x: q.x })
    }
    const pos = [], along = [], edge = []
    const quad = (a, b, c, d, ea, eb, ec, ed, la, lb, lc, ld) => {
      for (const [P, E, L] of [[a, ea, la], [b, eb, lb], [c, ec, lc], [a, ea, la], [c, ec, lc], [d, ed, ld]]) { pos.push(...P.toArray()); edge.push(...E); along.push(L) }
    }
    for (const w of windows) {
      if (w.z1 - w.z0 < 0.3) continue
      const corners = [[w.z0, w.y0], [w.z1, w.y0], [w.z1, w.y1], [w.z0, w.y1]].map(([z, y]) => new Vector3(w.x - 0.05, y, z))
      // 바닥(y=0)까지 이어지는 길이 → 빛기둥 끝점
      const ends = corners.map((c) => c.clone().addScaledVector(SUN_DIR, c.y / -SUN_DIR.y))
      const [a, b, c, d] = corners, [A, B, C, D] = ends
      // 위·아래·앞·뒤 네 면 (edge.x = 창 폭 방향, edge.y = 창 높이 방향)
      quad(d, c, C, D, [0, 1], [1, 1], [1, 1], [0, 1], 0, 0, 1, 1)
      quad(a, b, B, A, [0, 0], [1, 0], [1, 0], [0, 0], 0, 0, 1, 1)
      quad(a, d, D, A, [0, 0], [0, 1], [0, 1], [0, 0], 0, 0, 1, 1)
      quad(b, c, C, B, [1, 0], [1, 1], [1, 1], [1, 0], 0, 0, 1, 1)
      // 단면 중앙을 가로지르는 두 장 → 정면에서 봐도 빛 덩어리로 보이게
      const mid = (p, q) => p.clone().lerp(q, 0.5)
      quad(mid(a, d), mid(b, c), mid(B, C), mid(A, D), [0, 0.5], [1, 0.5], [1, 0.5], [0, 0.5], 0, 0, 1, 1)
      quad(mid(a, b), mid(d, c), mid(D, C), mid(A, B), [0.5, 0], [0.5, 1], [0.5, 1], [0.5, 0], 0, 0, 1, 1)
    }
    const out = new BufferGeometry()
    out.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    out.setAttribute('along', new BufferAttribute(new Float32Array(along), 1))
    out.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 2))
    return out
  }, [glass])
  const uniforms = useMemo(() => ({ uOpacity: { value: opacity }, uColor: { value: new Vector3(1, 0.9, 0.74) }, uTime: { value: 0 } }), [opacity])
  useFrame((s) => { uniforms.uTime.value = s.clock.elapsedTime })
  if (!geometry) return null
  return (
    <mesh geometry={geometry} renderOrder={5} frustumCulled={false} raycast={() => {}}>
      <shaderMaterial ref={mat} vertexShader={SHAFT_VERT} fragmentShader={SHAFT_FRAG} uniforms={uniforms}
        transparent depthWrite={false} blending={AdditiveBlending} side={DoubleSide} toneMapped={false} />
    </mesh>
  )
}

function wearCanvas(w, d, scenario, pxPerM = 48) {
  const c = document.createElement('canvas')
  c.width = Math.round(w * pxPerM); c.height = Math.round(d * pxPerM)
  const g = c.getContext('2d'), rnd = seeded(2024)
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
  const X = (x) => (x + w / 2) * pxPerM, Z = (z) => (z + d / 2) * pxPerM
  // Static contact shadows share the floor layer. Dynamic inventory, people
  // and the removable guards must never leave a permanent footprint.
  const footprints = {press:[1.05,1.48],cnc:[1.85,1.38],die_rack:[1.68,.74],
    pallet_rack:[2.85,1.15],workbench:[1.7,.8],tool_cabinet:[.88,.54],electric_panel:[1,.5]}
  function shadow(x,z,sx,sz,angle,blur,alpha) {
    g.save()
    g.translate(X(x),Z(z))
    g.rotate(-angle)
    g.filter = 'blur(' + (blur*pxPerM) + 'px)'
    g.fillStyle = 'rgba(27,31,33,'+alpha+')'
    g.fillRect(-sx*pxPerM/2,-sz*pxPerM/2,sx*pxPerM,sz*pxPerM)
    g.restore()
  }
  for(const o of [scenario?.hazard,...(scenario?.props ?? [])]){
    if(!o?.model || o.path || Math.abs(o.pos[1])>.05) continue
    const name=o.model.split('/').pop().replace('.glb','')
    const dims=footprints[name]
    if(!dims) continue
    const [x,,z]=o.pos, yaw=(o.yaw||0)*Math.PI/180
    shadow(x,z,...dims,yaw,.28,.48)
    if(name==='press'){
      for(const side of [-.38,.38])
        shadow(x+side*Math.cos(yaw),z-side*Math.sin(yaw),.37,1.51,yaw,.045,.78)
    }else shadow(x,z,...dims,yaw,.08,.27)
  }
  for(const x of [-11.63,11.63])
    for(let z=-18;z<=18;z+=6)shadow(x,z,.56,.65,0,.15,.7)
  for(const z of [-19.88,19.88])shadow(0,z,24,.25,0,.17,.63)
  // 벽 쪽으로 갈수록 청소가 덜 된 회색 띠
  for (const [x0, x1] of [[0, 0.06], [1, 0.94]]) {
    const grad = g.createLinearGradient(x0 * c.width, 0, x1 * c.width, 0)
    grad.addColorStop(0, 'rgba(150,140,120,0.55)'); grad.addColorStop(1, 'rgba(150,140,120,0)')
    g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height)
  }
  // 지게차·대차 타이어 자국: 통로를 따라 길게, 아주 옅게
  g.lineCap = 'round'
  for (let k = 0; k < 9; k++) {
    const x = (rnd() - 0.5) * w * 0.7, gauge = 0.9 + rnd() * 0.25, bend = (rnd() - 0.5) * 1.6
    const z0 = -d / 2 + rnd() * d * 0.3, z1 = d / 2 - rnd() * d * 0.3
    g.strokeStyle = `rgba(70,66,60,${0.05 + rnd() * 0.05})`
    g.lineWidth = (0.12 + rnd() * 0.06) * pxPerM
    for (const off of [-gauge / 2, gauge / 2]) {
      g.beginPath(); g.moveTo(X(x + off), Z(z0))
      g.bezierCurveTo(X(x + off + bend), Z(z0 + (z1 - z0) * 0.33), X(x + off - bend), Z(z0 + (z1 - z0) * 0.66), X(x + off), Z(z1))
      g.stroke()
    }
  }
  // 회전하며 남은 짧은 호 자국
  for (let k = 0; k < 14; k++) {
    g.strokeStyle = `rgba(60,58,54,${0.05 + rnd() * 0.06})`
    g.lineWidth = (0.08 + rnd() * 0.06) * pxPerM
    g.beginPath(); g.arc(X((rnd() - 0.5) * w * 0.8), Z((rnd() - 0.5) * d * 0.9), (0.8 + rnd() * 1.6) * pxPerM, rnd() * 6.28, rnd() * 6.28 + 0.8 + rnd()); g.stroke()
  }
  // 신발 자국이 모인 듯한 흐린 얼룩 + 작은 긁힘
  for (let k = 0; k < 60; k++) {
    const r = (0.3 + rnd() * 1.4) * pxPerM, x = X((rnd() - 0.5) * w * 0.9), z = Z((rnd() - 0.5) * d * 0.95)
    const grad = g.createRadialGradient(x, z, 0, x, z, r)
    grad.addColorStop(0, `rgba(95,92,82,${0.04 + rnd() * 0.06})`); grad.addColorStop(1, 'rgba(95,92,82,0)')
    g.fillStyle = grad; g.fillRect(x - r, z - r, r * 2, r * 2)
  }
  for (let k = 0; k < 220; k++) {
    const x = X((rnd() - 0.5) * w), z = Z((rnd() - 0.5) * d), a = rnd() * Math.PI, l = (0.05 + rnd() * 0.3) * pxPerM
    g.strokeStyle = `rgba(80,78,72,${0.08 + rnd() * 0.1})`; g.lineWidth = 1
    g.beginPath(); g.moveTo(x, z); g.lineTo(x + Math.cos(a) * l, z + Math.sin(a) * l); g.stroke()
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8
  return t
}

const FLOOR_SIZE = [24, 40]
/** 바닥 전체에 곱해지는 사용 흔적 (흰색 = 변화 없음). 구역선·표지 위에도 옅게만 얹힌다 */
export function FloorWear({ size = FLOOR_SIZE, y = 0.004, scenario }) {
  const [w, d] = size
  const map = useMemo(() => wearCanvas(w, d, scenario), [w, d, scenario])
  useEffect(() => () => map.dispose(), [map])
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, y, 0]} renderOrder={1} raycast={() => {}}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={map} transparent premultipliedAlpha blending={MultiplyBlending} depthWrite={false}
        polygonOffset polygonOffsetFactor={-2} fog={false} toneMapped={false} />
    </mesh>
  )
}
