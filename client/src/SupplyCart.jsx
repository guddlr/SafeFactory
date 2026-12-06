import { useEffect, useMemo, useRef } from 'react'
import { Html, RoundedBox } from '@react-three/drei'
import { createPortal, useFrame } from '@react-three/fiber'
import { Box3, CanvasTexture, Color, LatheGeometry, PerspectiveCamera, SRGBColorSpace, Scene, Vector2, Vector3, WebGLRenderTarget } from 'three'
import { SUPPLY_NAME } from './interactions.js'
import { SupplyShape } from './supplyModels.jsx'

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
    {/* 긴 물건(대걸레·빗자루) 거치대: 카트 끝 기둥에 단 걸쇠 */}
    {items.some(it => it.upright) && [0.95, 0.55].map(y => <mesh key={y} position={[-0.61, y, 0]} castShadow><boxGeometry args={[0.03, 0.025, 0.5]} /><meshStandardMaterial {...STEEL} /></mesh>)}
    {items.map(it => <group key={it.id} position={[it.local[0], it.upright ? 0 : 0.85, it.local[2]]}>
      <group scale={it.scale ?? 1}><SupplyShape name={it.name} upright={it.upright} /></group>
      <mesh position-y={it.upright ? 0.65 : 0.1}
        onClick={e => { if (e.delta > 6 || !reach.includes(it.id)) return; e.stopPropagation(); onPick(it.name) }}
        onPointerOver={e => { if (reach.includes(it.id)) { e.stopPropagation(); document.body.style.cursor = 'pointer' } }}
        onPointerOut={() => { document.body.style.cursor = '' }}>
        {it.upright ? <boxGeometry args={[0.16, 1.3, 0.2]} /> : <boxGeometry args={[Math.max(0.12, 1.08 / items.filter(o => !o.upright).length - 0.02), 0.3, 0.45]} />}<meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <Html position={[0, it.upright ? 1.4 : 0.34, 0]} center zIndexRange={[38, 0]} style={{ pointerEvents: 'none' }}>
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
    <group ref={root}><SupplyShape name={name} /></group>
  </>, scene)
}
export function ItemIconBaker({ names, onIcon }) {
  const known = names.filter(n => iconCache.has(n)), todo = names.filter(n => !iconCache.has(n))
  // 이미 찍은 것은 바로 알려 준다
  useEffect(() => known.forEach(n => onIcon(n, iconCache.get(n))), [known.join()])
  return <>{todo.map(n => <IconShot key={n} name={n} onIcon={onIcon} />)}</>
}
