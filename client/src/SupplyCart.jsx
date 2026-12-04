import { useEffect, useMemo, useRef } from 'react'
import { Html, RoundedBox } from '@react-three/drei'
import { createPortal, useFrame } from '@react-three/fiber'
import { Box3, CanvasTexture, Color, LatheGeometry, PerspectiveCamera, SRGBColorSpace, Scene, Vector2, Vector3, WebGLRenderTarget } from 'three'
import { ITEMS, SUPPLY_NAME } from './interactions.js'

// 현장에 놓인 '안전용품 보관함' — 실제 현장의 강철 공구 카트(분체도장 노랑, 2단 트레이, 손잡이, 바퀴).
// 조치에 필요한 물건(자물쇠, 조작 금지 표지, 방호덮개…)이 위 트레이에 놓여 있고, 가까이 가서 집는다.
const v = new Vector3()

// 글자가 들어간 표지·라벨 텍스처 (같은 내용은 한 번만 만든다)
const texCache = new Map()
function labelTexture(key, draw, w = 256, h = 384) {
  if (texCache.has(key)) return texCache.get(key)
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4
  texCache.set(key, t); return t
}
// 잠금 꼬리표(LOTO 태그): 위 '위험' 머리띠 + 흰 바탕 문구 + 끈 구멍
const tagTexture = (title, body, color) => labelTexture(`tag:${title}:${body}:${color}`, (g, w, h) => {
  g.fillStyle = '#f7f5ef'; g.fillRect(0, 0, w, h)
  g.fillStyle = color; g.fillRect(0, 0, w, h * 0.36)
  g.fillStyle = '#111'; g.fillRect(0, h * 0.36, w, 6)
  g.beginPath(); g.arc(w / 2, h * 0.09, 16, 0, Math.PI * 2); g.fillStyle = '#d9d9d9'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#8a8a8a'; g.stroke()
  g.fillStyle = color === '#f2c200' ? '#111' : '#fff'; g.textAlign = 'center'; g.font = '900 54px system-ui,sans-serif'; g.fillText(title, w / 2, h * 0.3)
  g.fillStyle = '#111'; g.font = '800 40px system-ui,sans-serif'
  body.split('\n').forEach((l, i) => g.fillText(l, w / 2, h * 0.52 + i * 50))
  g.font = '500 20px system-ui,sans-serif'; g.fillStyle = '#555'; g.fillText('성명 ________  일시 ______', w / 2, h * 0.93)
})
const cartLabel = () => labelTexture('cart-label', (g, w, h) => {
  for (let i = -2; i < 14; i++) { g.fillStyle = i % 2 ? '#111' : '#f2c200'; g.beginPath(); g.moveTo(i * 40, 0); g.lineTo(i * 40 + 40, 0); g.lineTo(i * 40, h); g.lineTo(i * 40 - 40, h); g.fill() }
  g.fillStyle = '#f7f5ef'; g.fillRect(w * 0.18, 8, w * 0.64, h - 16)
  g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 46px system-ui,sans-serif'; g.fillText('안전용품', w / 2, h / 2 + 2)
}, 512, 80)

// 재질
const STEEL = { color: '#b9bec2', metalness: 0.85, roughness: 0.32 }
const PAINT = { color: '#e6b20e', metalness: 0.25, roughness: 0.48 }
const RUBBER = { color: '#1d1d1f', roughness: 0.85 }

// 청테이프 롤: 바깥 테이프 + 안쪽 종이 심 (가운데 구멍 뚫린 회전체)
const ring = (ri, ro, h) => new LatheGeometry([new Vector2(ri, -h / 2), new Vector2(ro, -h / 2), new Vector2(ro, h / 2), new Vector2(ri, h / 2), new Vector2(ri, -h / 2)], 36)
const TAPE = ring(0.026, 0.055, 0.048), CORE = ring(0.022, 0.0262, 0.05)

function Padlock({ color }) {
  // 잠금용 안전 자물쇠: 색 플라스틱 몸통 + 긴 스테인리스 고리 + 열쇠구멍, 실제 크기보다 약간 크게
  return <group position-y={0.0} rotation-y={0.5}>
    <RoundedBox args={[0.052, 0.066, 0.026]} radius={0.008} smoothness={3} position-y={0.034} castShadow><meshStandardMaterial color={color} roughness={0.38} /></RoundedBox>
    <mesh position={[0, 0.045, 0.0135]}><cylinderGeometry args={[0.005, 0.005, 0.002, 12]} /><meshStandardMaterial color="#c9c9c9" metalness={0.9} roughness={0.25} /></mesh>
    <mesh position={[0, 0.039, 0.0145]}><boxGeometry args={[0.0022, 0.009, 0.002]} /><meshStandardMaterial color="#222" /></mesh>
    {[-0.017, 0.017].map(x => <mesh key={x} position={[x, 0.083, 0]} castShadow><cylinderGeometry args={[0.0035, 0.0035, 0.035, 10]} /><meshStandardMaterial {...STEEL} /></mesh>)}
    <mesh position-y={0.1} castShadow><torusGeometry args={[0.017, 0.0035, 10, 20, Math.PI]} /><meshStandardMaterial {...STEEL} /></mesh>
  </group>
}

function Tag({ name, color }) {
  // 조작 금지 꼬리표 / 위험 표지: 받침대에 비스듬히 세운 플라스틱 판 + 인쇄 문구
  const map = useMemo(() => name.includes('조작')
    ? tagTexture('위 험', '조작 금지\n정비 중', color)
    : tagTexture('경 고', name.replace(' 표지', '').replace(' ', '\n'), color), [name, color])
  return <group>
    <mesh position={[0, 0.006, 0.02]} receiveShadow><boxGeometry args={[0.13, 0.012, 0.05]} /><meshStandardMaterial color="#3b3b3d" roughness={0.7} /></mesh>
    <group position={[0, 0.012, 0.012]} rotation-x={-0.32}>
      <mesh position-y={0.105} castShadow><boxGeometry args={[0.15, 0.22, 0.003]} /><meshStandardMaterial color="#f7f5ef" roughness={0.55} /></mesh>
      <mesh position={[0, 0.105, 0.0017]}><planeGeometry args={[0.15, 0.22]} /><meshStandardMaterial map={map} roughness={0.55} /></mesh>
      {/* 고정용 케이블 타이 */}
      <mesh position={[0, 0.2, 0.004]} rotation-x={Math.PI / 2}><torusGeometry args={[0.012, 0.0016, 6, 14]} /><meshStandardMaterial color="#222" roughness={0.6} /></mesh>
    </group>
  </group>
}

function Tape({ color }) {
  return <group position-y={0.024}>
    <mesh geometry={TAPE} castShadow receiveShadow><meshStandardMaterial color={color} roughness={0.78} metalness={0.05} /></mesh>
    <mesh geometry={CORE}><meshStandardMaterial color="#a8834f" roughness={0.9} /></mesh>
    {/* 끝이 살짝 들린 테이프 자락 */}
    <mesh position={[0.055, -0.004, 0.012]} rotation-y={0.25}><boxGeometry args={[0.004, 0.044, 0.03]} /><meshStandardMaterial color={color} roughness={0.78} /></mesh>
  </group>
}

function Shape({ name }) {
  const it = ITEMS[name] ?? {}, c = it.color ?? '#888'
  const m = <meshStandardMaterial color={c} roughness={0.55} />
  switch (it.shape) {
    case 'padlock': return <Padlock color={c} />
    case 'sign': return <Tag name={name} color={c} />
    case 'tape': return <Tape color={c} />
    case 'mop': case 'broom': return <group rotation-x={Math.PI / 2} position-y={0.03}>
      <mesh castShadow><cylinderGeometry args={[0.012, 0.012, 1.0, 10]} /><meshStandardMaterial {...STEEL} /></mesh>
      <mesh position-y={0.5}><cylinderGeometry args={[0.014, 0.014, 0.08, 10]} /><meshStandardMaterial {...RUBBER} /></mesh>
      <RoundedBox args={[0.06, 0.05, 0.3]} radius={0.012} position-y={-0.52} castShadow>{m}</RoundedBox>
      {Array.from({ length: 9 }, (_, i) => <mesh key={i} position={[0.0, -0.57, -0.13 + i * 0.0325]}><boxGeometry args={[0.05, it.shape === 'mop' ? 0.1 : 0.07, 0.02]} /><meshStandardMaterial color={it.shape === 'mop' ? '#e8e4da' : '#c8a060'} roughness={0.95} /></mesh>)}
    </group>
    case 'panel': return <RoundedBox args={[0.42, 0.03, 0.32]} radius={0.008} position-y={0.015} castShadow>{m}</RoundedBox>
    case 'plank': return <RoundedBox args={[0.3, 0.04, 0.42]} radius={0.006} position-y={0.02} castShadow>{m}</RoundedBox>
    case 'fence': return <group position-y={0.16}>{[-0.15, 0.15].map(x => <mesh key={x} position-x={x} castShadow><boxGeometry args={[0.03, 0.32, 0.03]} />{m}</mesh>)}{[0.05, -0.07].map(y => <mesh key={y} position-y={y}><boxGeometry args={[0.32, 0.03, 0.02]} />{m}</mesh>)}</group>
    case 'harness': return <group position-y={0.02}><mesh rotation-x={Math.PI / 2} castShadow><torusGeometry args={[0.09, 0.018, 8, 24]} />{m}</mesh><mesh position={[0.12, 0, 0]}><torusGeometry args={[0.028, 0.006, 8, 16]} /><meshStandardMaterial {...STEEL} /></mesh></group>
    case 'platform': return <group position-y={0.12}><mesh><boxGeometry args={[0.24, 0.24, 0.2]} /><meshStandardMaterial color={c} wireframe /></mesh><mesh position-y={0.12}><boxGeometry args={[0.26, 0.02, 0.22]} />{m}</mesh></group>
    case 'fitting': return <mesh position-y={0.04} rotation-z={Math.PI / 2} castShadow><cylinderGeometry args={[0.04, 0.04, 0.16, 16]} /><meshStandardMaterial color={c} metalness={0.8} roughness={0.3} /></mesh>
    case 'hose': case 'cable': case 'sling': return <group position-y={0.018}>{[0, 1, 2].map(i => <mesh key={i} position-y={i * 0.02} rotation-x={Math.PI / 2} castShadow><torusGeometry args={[0.1 - i * 0.008, 0.012, 8, 28]} />{m}</mesh>)}</group>
    case 'meter': return <group position-y={0.0}><RoundedBox args={[0.08, 0.15, 0.04]} radius={0.012} position-y={0.075} castShadow>{m}</RoundedBox><mesh position={[0, 0.1, 0.0205]}><planeGeometry args={[0.055, 0.045]} /><meshBasicMaterial color="#9fe6b7" /></mesh><mesh position={[0, 0.045, 0.0205]}><planeGeometry args={[0.05, 0.03]} /><meshStandardMaterial color="#222" /></mesh></group>
    case 'breaker': return <group><RoundedBox args={[0.1, 0.14, 0.08]} radius={0.008} position-y={0.07} castShadow>{m}</RoundedBox><mesh position={[0, 0.09, 0.045]}><boxGeometry args={[0.03, 0.04, 0.02]} /><meshStandardMaterial color="#222" /></mesh></group>
    case 'fan': return <group position-y={0.15}><mesh rotation-x={Math.PI / 2} castShadow><cylinderGeometry args={[0.14, 0.14, 0.12, 24]} />{m}</mesh></group>
    case 'tool': return <group position-y={0.04}><mesh rotation-z={Math.PI / 2} castShadow><cylinderGeometry args={[0.03, 0.03, 0.22, 14]} />{m}</mesh><mesh position-x={0.13}><cylinderGeometry args={[0.06, 0.06, 0.01, 24]} /><meshStandardMaterial color="#666" metalness={0.6} /></mesh></group>
    case 'bracket': return <group position-y={0.02}><mesh castShadow><boxGeometry args={[0.32, 0.04, 0.06]} />{m}</mesh><mesh position={[0.14, 0.09, 0]}><boxGeometry args={[0.04, 0.18, 0.06]} />{m}</mesh></group>
    case 'vacuum': return <group position-y={0.13}><mesh castShadow><cylinderGeometry args={[0.1, 0.1, 0.26, 20]} />{m}</mesh><mesh position={[0.13, 0.05, 0]} rotation-z={1.2}><cylinderGeometry args={[0.015, 0.015, 0.2, 8]} /><meshStandardMaterial {...RUBBER} /></mesh></group>
    case 'paper': return <group position-y={0.0}><mesh position-y={0.006}><boxGeometry args={[0.22, 0.012, 0.3]} /><meshStandardMaterial color="#8b6b3d" /></mesh><mesh position-y={0.014}><boxGeometry args={[0.19, 0.004, 0.26]} /><meshStandardMaterial color="#fafafa" /></mesh></group>
    case 'heater': return <RoundedBox args={[0.24, 0.28, 0.12]} radius={0.015} position-y={0.14} castShadow>{m}</RoundedBox>
    case 'pin': return <group position-y={0.012}><mesh rotation-z={Math.PI / 2}><cylinderGeometry args={[0.01, 0.01, 0.14, 8]} /><meshStandardMaterial {...STEEL} /></mesh><mesh position-x={-0.08} rotation-y={Math.PI / 2}><torusGeometry args={[0.025, 0.006, 6, 12]} />{m}</mesh></group>
    default: return <RoundedBox args={[0.12, 0.12, 0.12]} radius={0.01} position-y={0.06}>{m}</RoundedBox>
  }
}

// 트레이: 바닥판 + 둘레 턱(물건이 굴러떨어지지 않게)
function Tray({ y }) {
  return <group position-y={y}>
    <RoundedBox args={[1.2, 0.025, 0.62]} radius={0.01} castShadow receiveShadow><meshStandardMaterial {...PAINT} /></RoundedBox>
    {[[0, 0.3], [0, -0.3]].map(([x, z]) => <RoundedBox key={z} args={[1.2, 0.05, 0.02]} radius={0.008} position={[x, 0.03, z]} castShadow><meshStandardMaterial {...PAINT} /></RoundedBox>)}
    {[0.59, -0.59].map(x => <RoundedBox key={x} args={[0.02, 0.05, 0.62]} radius={0.008} position={[x, 0.03, 0]} castShadow><meshStandardMaterial {...PAINT} /></RoundedBox>)}
  </group>
}

function Caster({ x, z }) {
  return <group position={[x, 0, z]}>
    <mesh position-y={0.112}><boxGeometry args={[0.06, 0.008, 0.06]} /><meshStandardMaterial {...STEEL} /></mesh>
    {[-0.018, 0.018].map(o => <mesh key={o} position={[o, 0.08, 0.01]}><boxGeometry args={[0.004, 0.06, 0.04]} /><meshStandardMaterial {...STEEL} /></mesh>)}
    <mesh position={[0, 0.045, 0.015]} rotation-z={Math.PI / 2} castShadow><cylinderGeometry args={[0.045, 0.045, 0.03, 20]} /><meshStandardMaterial {...RUBBER} /></mesh>
    <mesh position={[0, 0.045, 0.015]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.02, 0.02, 0.032, 14]} /><meshStandardMaterial color="#888" metalness={0.7} roughness={0.35} /></mesh>
  </group>
}

export default function SupplyCart({ spot, items, labels = true, reach = [], onPick }) {
  const tags = useRef({}), sign = useRef()
  const label = useMemo(cartLabel, [])
  useFrame(({ camera }) => {
    for (const it of items) { const t = tags.current[it.id]; if (t) t.style.display = labels && camera.position.distanceTo(v.set(...it.pos)) < 4.5 ? '' : 'none' }
    if (sign.current) sign.current.style.display = labels && camera.position.distanceTo(v.set(...spot.pos)) < 14 ? '' : 'none'
  })
  return <group name="supply_cart" position={spot.pos} rotation-y={spot.yaw}>
    {/* 노란 강철 카트: 위·아래 트레이 + 모서리 기둥 + 손잡이 + 바퀴 4개 */}
    <Tray y={0.835} />
    <Tray y={0.3} />
    {[[-0.575, -0.285], [0.575, -0.285], [-0.575, 0.285], [0.575, 0.285]].map(([x, z]) => <group key={`${x}${z}`}>
      <mesh position={[x, 0.5, z]} castShadow><cylinderGeometry args={[0.016, 0.016, 0.76, 12]} /><meshStandardMaterial {...STEEL} /></mesh>
      <Caster x={x * 0.95} z={z * 0.9} />
    </group>)}
    {/* 미는 손잡이: 손잡이 쪽 두 기둥을 위로 연장하고, 그 끝에서 팔을 빼 고무 그립을 잇는다 */}
    {[-0.285, 0.285].map(z => <group key={z}>
      <mesh position={[0.575, 0.94, z]} castShadow><cylinderGeometry args={[0.016, 0.016, 0.12, 12]} /><meshStandardMaterial {...STEEL} /></mesh>
      <mesh position={[0.575, 1.0, z]}><sphereGeometry args={[0.016, 12, 8]} /><meshStandardMaterial {...STEEL} /></mesh>
      <mesh position={[0.6375, 1.0, z]} rotation-z={Math.PI / 2} castShadow><cylinderGeometry args={[0.014, 0.014, 0.125, 10]} /><meshStandardMaterial {...STEEL} /></mesh>
    </group>)}
    <mesh position={[0.7, 1.0, 0]} rotation-x={Math.PI / 2} castShadow><cylinderGeometry args={[0.018, 0.018, 0.6, 14]} /><meshStandardMaterial {...RUBBER} /></mesh>
    {/* 앞면 라벨 (노랑·검정 사선 띠 + '안전용품') */}
    {[1, -1].map(s => <mesh key={s} position={[0, 0.865, s * 0.3105]} rotation-y={s < 0 ? Math.PI : 0}><planeGeometry args={[0.72, 0.045]} /><meshStandardMaterial map={label} roughness={0.5} /></mesh>)}
    {/* 아래 칸: 장갑 상자 · 빨간 잠금 공구함 (꾸밈) */}
    <RoundedBox args={[0.34, 0.16, 0.24]} radius={0.01} position={[-0.3, 0.405, 0.02]} castShadow><meshStandardMaterial color="#c8382b" roughness={0.4} metalness={0.3} /></RoundedBox>
    <mesh position={[-0.3, 0.5, 0.02]} rotation-x={Math.PI / 2}><torusGeometry args={[0.04, 0.007, 8, 16, Math.PI]} /><meshStandardMaterial {...RUBBER} /></mesh>
    <RoundedBox args={[0.24, 0.1, 0.13]} radius={0.006} position={[0.18, 0.375, -0.05]} castShadow><meshStandardMaterial color="#e9eef2" roughness={0.8} /></RoundedBox>
    <mesh position={[0.18, 0.426, -0.05]}><boxGeometry args={[0.1, 0.003, 0.05]} /><meshStandardMaterial color="#3a6fc4" /></mesh>
    <Html position={[0, 1.55, 0]} center zIndexRange={[38, 0]} style={{ pointerEvents: 'none' }}>
      <div ref={sign} className="supply-sign">{SUPPLY_NAME}</div>
    </Html>
    {items.map(it => <group key={it.id} position={[it.local[0], 0.85, it.local[2]]}>
      <Shape name={it.name} />
      <mesh position-y={0.1}
        onClick={e => { if (e.delta > 6 || !reach.includes(it.id)) return; e.stopPropagation(); onPick(it.name) }}
        onPointerOver={e => { if (reach.includes(it.id)) { e.stopPropagation(); document.body.style.cursor = 'pointer' } }}
        onPointerOut={() => { document.body.style.cursor = '' }}>
        <boxGeometry args={[0.3, 0.3, 0.45]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <Html position={[0, 0.34, 0]} center zIndexRange={[38, 0]} style={{ pointerEvents: 'none' }}>
        <div ref={o => { tags.current[it.id] = o }} className="supply-tag">{it.name}</div>
      </Html>
    </group>)}
  </group>
}

// 핫바 칸에 넣을 실제 물품 그림: 보관함과 같은 3D 모형을 한 번씩 찍어 이미지(dataURL)로 만든다
const ICON = 128, iconCache = new Map()
/** 찍어 둔 실제 물품 그림(dataURL). 아직 없으면 undefined */
export const itemIconUrl = name => iconCache.get(name)
function IconShot({ name, onIcon }) {
  const scene = useMemo(() => new Scene(), []), frames = useRef(0), root = useRef()
  useFrame(({ gl }) => {
    if (++frames.current < 3 || frames.current > 3 || !root.current) return
    const box = new Box3().setFromObject(root.current), c = box.getCenter(new Vector3()), r = box.getSize(new Vector3()).length() / 2 || 0.1
    const cam = new PerspectiveCamera(28, 1, 0.01, 20), dir = new Vector3(0.55, 0.6, 1).normalize()
    cam.position.copy(c).addScaledVector(dir, r / Math.sin((28 / 2) * Math.PI / 180) * 1.02); cam.lookAt(c)
    const rt = new WebGLRenderTarget(ICON, ICON, { samples: 4 }); rt.texture.colorSpace = SRGBColorSpace
    const prevTarget = gl.getRenderTarget(), prevColor = gl.getClearColor(new Color()), prevAlpha = gl.getClearAlpha()
    gl.setRenderTarget(rt); gl.setClearColor(0x000000, 0); gl.clear(); gl.render(scene, cam)
    const px = new Uint8Array(ICON * ICON * 4); gl.readRenderTargetPixels(rt, 0, 0, ICON, ICON, px)
    gl.setRenderTarget(prevTarget); gl.setClearColor(prevColor, prevAlpha); rt.dispose()
    const cv = document.createElement('canvas'); cv.width = cv.height = ICON
    const img = cv.getContext('2d').createImageData(ICON, ICON)
    for (let y = 0; y < ICON; y++) img.data.set(px.subarray((ICON - 1 - y) * ICON * 4, (ICON - y) * ICON * 4), y * ICON * 4) // 위아래 뒤집기
    cv.getContext('2d').putImageData(img, 0, 0)
    const url = cv.toDataURL(); iconCache.set(name, url); onIcon(name, url)
  })
  return createPortal(<>
    <ambientLight intensity={1.1} />
    <directionalLight position={[1, 2, 2]} intensity={2.4} />
    <directionalLight position={[-2, 1, -1]} intensity={0.8} />
    <group ref={root}><Shape name={name} /></group>
  </>, scene)
}
export function ItemIconBaker({ names, onIcon }) {
  const known = names.filter(n => iconCache.has(n)), todo = names.filter(n => !iconCache.has(n))
  // 이미 찍은 것은 바로 알려 준다
  useEffect(() => known.forEach(n => onIcon(n, iconCache.get(n))), [known.join()])
  return <>{todo.map(n => <IconShot key={n} name={n} onIcon={onIcon} />)}</>
}
