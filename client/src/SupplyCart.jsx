import { useRef } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Vector3 } from 'three'
import { ITEMS, SUPPLY_NAME } from './interactions.js'

// 현장에 놓인 노란 '안전용품 보관함'. 조치에 필요한 물건(자물쇠, 대걸레, 방호덮개…)이 위에 놓여 있고,
// 가까이 가서 클릭하면 집는다 (손에 든 물건 → 크게 보기 화면에서 사용).
const v = new Vector3()

function Shape({ name }) {
  const it = ITEMS[name] ?? {}, c = it.color ?? '#888'
  const m = <meshStandardMaterial color={c} roughness={0.6} />
  switch (it.shape) {
    case 'padlock': return <group position-y={0.06}><mesh><boxGeometry args={[0.09, 0.09, 0.04]} />{m}</mesh><mesh position-y={0.06}><torusGeometry args={[0.03, 0.008, 8, 16, Math.PI]} /><meshStandardMaterial color="#bbb" metalness={0.8} roughness={0.3} /></mesh></group>
    case 'sign': return <group position-y={0.13}><mesh rotation-x={-0.25}><boxGeometry args={[0.3, 0.22, 0.012]} />{m}</mesh><mesh position={[0, 0, 0.008]} rotation-x={-0.25}><boxGeometry args={[0.2, 0.05, 0.002]} /><meshBasicMaterial color="#fff" /></mesh></group>
    case 'mop': case 'broom': return <group rotation-x={Math.PI / 2} position-y={0.05}><mesh><cylinderGeometry args={[0.015, 0.015, 1.0, 8]} /><meshStandardMaterial color="#cfcfcf" /></mesh><mesh position-y={-0.52}><boxGeometry args={[0.08, it.shape === 'mop' ? 0.12 : 0.1, 0.3]} />{m}</mesh></group>
    case 'tape': return <mesh position-y={0.03} rotation-x={Math.PI / 2}><torusGeometry args={[0.05, 0.022, 8, 18]} />{m}</mesh>
    case 'panel': return <mesh position-y={0.03}><boxGeometry args={[0.42, 0.04, 0.32]} />{m}</mesh>
    case 'plank': return <mesh position-y={0.03}><boxGeometry args={[0.3, 0.05, 0.42]} />{m}</mesh>
    case 'fence': return <group position-y={0.16}>{[-0.15, 0.15].map(x => <mesh key={x} position-x={x}><boxGeometry args={[0.03, 0.32, 0.03]} />{m}</mesh>)}{[0.05, -0.07].map(y => <mesh key={y} position-y={y}><boxGeometry args={[0.32, 0.03, 0.02]} />{m}</mesh>)}</group>
    case 'harness': return <group position-y={0.04}><mesh rotation-x={Math.PI / 2}><torusGeometry args={[0.09, 0.02, 8, 18]} />{m}</mesh><mesh position={[0.12, 0, 0]}><torusGeometry args={[0.03, 0.008, 6, 12]} /><meshStandardMaterial color="#ccc" metalness={0.8} /></mesh></group>
    case 'platform': return <group position-y={0.12}><mesh><boxGeometry args={[0.24, 0.24, 0.2]} /><meshStandardMaterial color={c} wireframe /></mesh><mesh position-y={0.12}><boxGeometry args={[0.26, 0.02, 0.22]} />{m}</mesh></group>
    case 'fitting': return <mesh position-y={0.05} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.04, 0.04, 0.16, 12]} /><meshStandardMaterial color={c} metalness={0.7} roughness={0.3} /></mesh>
    case 'hose': case 'cable': case 'sling': return <mesh position-y={0.03} rotation-x={Math.PI / 2}><torusGeometry args={[0.1, 0.018, 8, 22]} />{m}</mesh>
    case 'meter': return <group position-y={0.08}><mesh><boxGeometry args={[0.09, 0.16, 0.05]} />{m}</mesh><mesh position={[0, 0.03, 0.026]}><boxGeometry args={[0.06, 0.05, 0.002]} /><meshBasicMaterial color="#9fe6b7" /></mesh></group>
    case 'breaker': return <group position-y={0.07}><mesh><boxGeometry args={[0.1, 0.14, 0.08]} />{m}</mesh><mesh position={[0, 0.02, 0.045]}><boxGeometry args={[0.03, 0.04, 0.02]} /><meshStandardMaterial color="#222" /></mesh></group>
    case 'fan': return <group position-y={0.15}><mesh rotation-x={Math.PI / 2}><cylinderGeometry args={[0.14, 0.14, 0.12, 18]} />{m}</mesh></group>
    case 'tool': return <group position-y={0.05}><mesh rotation-z={Math.PI / 2}><cylinderGeometry args={[0.03, 0.03, 0.22, 10]} />{m}</mesh><mesh position-x={0.13}><cylinderGeometry args={[0.06, 0.06, 0.01, 18]} /><meshStandardMaterial color="#666" /></mesh></group>
    case 'bracket': return <group position-y={0.05}><mesh><boxGeometry args={[0.32, 0.04, 0.06]} />{m}</mesh><mesh position={[0.14, 0.09, 0]}><boxGeometry args={[0.04, 0.18, 0.06]} />{m}</mesh></group>
    case 'vacuum': return <group position-y={0.13}><mesh><cylinderGeometry args={[0.1, 0.1, 0.26, 16]} />{m}</mesh><mesh position={[0.13, 0.05, 0]} rotation-z={1.2}><cylinderGeometry args={[0.015, 0.015, 0.2, 8]} /><meshStandardMaterial color="#222" /></mesh></group>
    case 'paper': return <group position-y={0.02}><mesh><boxGeometry args={[0.22, 0.012, 0.3]} /><meshStandardMaterial color="#8b6b3d" /></mesh><mesh position-y={0.008}><boxGeometry args={[0.19, 0.004, 0.26]} /><meshStandardMaterial color="#fafafa" /></mesh></group>
    case 'heater': return <mesh position-y={0.14}><boxGeometry args={[0.24, 0.28, 0.12]} />{m}</mesh>
    case 'pin': return <group position-y={0.03}><mesh rotation-z={Math.PI / 2}><cylinderGeometry args={[0.01, 0.01, 0.14, 8]} /><meshStandardMaterial color="#ccc" metalness={0.8} /></mesh><mesh position-x={-0.08} rotation-y={Math.PI / 2}><torusGeometry args={[0.025, 0.006, 6, 12]} />{m}</mesh></group>
    default: return <mesh position-y={0.06}><boxGeometry args={[0.12, 0.12, 0.12]} />{m}</mesh>
  }
}

const stripe = [-0.45, -0.15, 0.15, 0.45]

export default function SupplyCart({ spot, items, labels = true, reach = [], onPick }) {
  const tags = useRef({}), sign = useRef()
  useFrame(({ camera }) => {
    for (const it of items) { const t = tags.current[it.id]; if (t) t.style.display = labels && camera.position.distanceTo(v.set(...it.pos)) < 4.5 ? '' : 'none' }
    if (sign.current) sign.current.style.display = labels && camera.position.distanceTo(v.set(...spot.pos)) < 14 ? '' : 'none'
  })
  return <group name="supply_cart" position={spot.pos} rotation-y={spot.yaw}>
    {/* 노란 보관함: 상판 + 다리 + 하단 선반 + 검정 사선 띠 */}
    <mesh position-y={0.8} castShadow receiveShadow><boxGeometry args={[1.2, 0.06, 0.6]} /><meshStandardMaterial color="#f2c200" roughness={0.5} /></mesh>
    <mesh position-y={0.25} receiveShadow><boxGeometry args={[1.14, 0.04, 0.56]} /><meshStandardMaterial color="#d9ad00" /></mesh>
    {[[-0.56, -0.26], [0.56, -0.26], [-0.56, 0.26], [0.56, 0.26]].map(([x, z]) => <mesh key={`${x}${z}`} position={[x, 0.4, z]} castShadow><boxGeometry args={[0.05, 0.8, 0.05]} /><meshStandardMaterial color="#333" /></mesh>)}
    {stripe.map(x => <mesh key={x} position={[x, 0.8, 0.302]} rotation-z={0.6}><boxGeometry args={[0.06, 0.1, 0.004]} /><meshBasicMaterial color="#111" /></mesh>)}
    <Html position={[0, 1.55, 0]} center zIndexRange={[38, 0]} style={{ pointerEvents: 'none' }}>
      <div ref={sign} className="supply-sign">🧰 {SUPPLY_NAME}</div>
    </Html>
    {items.map(it => <group key={it.id} position={it.local}>
      <Shape name={it.name} />
      <mesh position-y={0.1}
        onClick={e => { if (e.delta > 6 || !reach.includes(it.id)) return; e.stopPropagation(); onPick(it.name) }}
        onPointerOver={e => { if (reach.includes(it.id)) { e.stopPropagation(); document.body.style.cursor = 'pointer' } }}
        onPointerOut={() => { document.body.style.cursor = '' }}>
        <boxGeometry args={[0.32, 0.3, 0.45]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <Html position={[0, 0.38, 0]} center zIndexRange={[38, 0]} style={{ pointerEvents: 'none' }}>
        <div ref={o => { tags.current[it.id] = o }} className="supply-tag">{ITEMS[it.name]?.icon} {it.name}</div>
      </Html>
    </group>)}
  </group>
}
