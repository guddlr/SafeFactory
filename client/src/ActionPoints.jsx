import { useEffect, useRef } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Box3, Vector3 } from 'three'
import { cabinetFront, thinnerTask } from './thinnerTask.js'
import { toWorld } from './cutscene.js'
import { SHIPPING_FENCE_X,SHIPPING_SAFE_STAND } from './shippingLayout.js'
import { actionLocalPosition } from './actionLocations.js'

// 설비에서 직접 해야 하는 조치(전원 차단, 잠금, 표지 부착…)의 위치를 깜박이는 주황색 표시로 보여 준다.
// 위치는 설비 모델 안의 같은 이름 부품(power_on, lock, tag, guard…)을 찾아 잡고,
// 없으면 찾은 부품 옆, 그것도 없으면 설비 조작 기준점(설비 앞, 손 높이)에 놓는다. 24개 시나리오 공통.
const NAMES = {
  power_off: n => [n, 'power_on', 'power_off', 'body__switch_grey', 'switch', 'isolated__button_red', 'body__button_red'],
  lock: n => [n, 'lock', 'locked', 'isolated', 'power_off', 'body__switch_grey'],
  tag: n => [n, 'tag', 'sign', 'maintenance__sign_maintenance'],
}
const LABEL_NEAR = 5 // 가까이 가야 대상 이름이 보인다
const box = new Box3(), v = new Vector3()

function named(anchor, p) {
  const root = anchor?.current
  if (root) {
    root.updateMatrixWorld(true)
    for (const name of (NAMES[p.action] ?? (n => [n]))(p.node)) {
      const o = name && root.getObjectByName(name)
      if (!o) continue
      box.setFromObject(o)
      if (box.isEmpty()) continue
      const size = box.getSize(v).length()
      if (size > 4) continue // 너무 큰 부품(구조물 전체)은 표시 위치로 쓰지 않음
      return box.getCenter(new Vector3()).toArray()
    }
  }
  return null
}

// 이름으로 못 찾은 조치는: 같은 설비에서 찾은 부품 옆에 붙이고,
// 하나도 못 찾았으면 설비 조작 기준점(설비 앞, 손 높이)에 나란히 놓는다.
function placeAll(sc, anchor, points, checks) {
  const found = points.map(p => named(anchor, p))
  const ref = found.find(Boolean)
  const yaw = (sc.hazard.yaw ?? 0) * Math.PI / 180
  const elevated = ['roof', 'grating'].includes(sc.hazard.program)
  let k = 0
  return points.map((p, i) => {
    if (p.action === 'remove' && thinnerTask(sc)) return cabinetFront(sc, 1)
    const local=actionLocalPosition(sc,p.action,checks)
    if(local)return toWorld(sc.hazard,local)
    if (found[i]) return found[i]
    if (ref) { k++; const s = 0.45 * k; return [ref[0] + Math.cos(yaw) * s, ref[1] + 0.15 * k, ref[2] - Math.sin(yaw) * s] }
    const n = points.length, t = n > 1 ? (i / (n - 1) - 0.5) * 1.4 : 0
    return toWorld(sc.hazard, [t, (sc.hazard.program === 'grating' ? 3.2 : elevated ? 3.4 : 1.25) + (i % 2) * 0.3, 0.6])
  })
}

export default function ActionPoints({ sc, anchor, points, reach, onPoints, onPick, checks }) {
  const placed = useRef([]), key = points.map(p => p.id).join(), wait = useRef(0), sent = useRef('')
  const groups = useRef({}), tags = useRef({})
  useEffect(() => { wait.current = 0 }, [key])
  useFrame(({ camera, clock }, dt) => {
    wait.current -= dt
    if (wait.current <= 0) {
      wait.current = 1
      const list = []
      const spots = placeAll(sc, anchor, points, checks)
      points.forEach((p, i) => {
        const pos = [...spots[i]]
        if(list.some(q=>Math.hypot(q.pos[0]-pos[0],q.pos[1]-pos[1],q.pos[2]-pos[2])<.08))return
        list.push({ ...p, pos })
      })
      placed.current = list
      const sig = list.map(p => p.id + p.pos.map(n => n.toFixed(2)).join(',')).join('|')
      if (sig !== sent.current) { sent.current = sig; onPoints(list) }
    }
    const pulse = 1 + Math.sin(clock.elapsedTime * 5) * 0.18
    for(const point of points){const group=groups.current[point.id];if(group)group.visible=placed.current.some(placedPoint=>placedPoint.id===point.id)}
    for (const p of placed.current) {
      const g = groups.current[p.id]
      if (g) { g.position.set(...p.pos); g.children[0]?.scale.setScalar(pulse) }
      const t = tags.current[p.id]
      if (t) t.style.display = camera.position.distanceTo(v.set(...p.pos)) < LABEL_NEAR ? '' : 'none'
    }
  })
  useEffect(() => () => { document.body.style.cursor = '' }, [])
  return <group name="action_points">
    {sc.hazard.model==='hazards/forklift_aisle.glb'&&<group position={sc.hazard.pos} rotation-y={(sc.hazard.yaw??0)*Math.PI/180} userData={{noCollide:true}}>
      <mesh position={[SHIPPING_SAFE_STAND[0],.013,SHIPPING_SAFE_STAND[2]]} rotation-x={-Math.PI/2}><ringGeometry args={[.36,.40,4]}/><meshBasicMaterial color="#57a97b"/></mesh>
      {points.some(point=>point.action==='tag')&&[-1.55,-.45].map(xpos=><mesh key={xpos} position={[xpos,.012,0]}><boxGeometry args={[.025,.005,8]}/><meshBasicMaterial color="#ff9b31" transparent opacity={.65}/></mesh>)}
      {points.some(point=>point.action==='install')&&Array.from({length:15},(_,index)=><mesh key={index} position={[SHIPPING_FENCE_X,.018,-3.5+index*.5]}><boxGeometry args={[.12,.006,.26]}/><meshBasicMaterial color="#ff6a00"/></mesh>)}
    </group>}
    {sc.hazard.program==='hoist'&&points.some(point=>point.action==='install')&&<group position={sc.hazard.pos} rotation-y={(sc.hazard.yaw??0)*Math.PI/180} userData={{noCollide:true}}>
      {/* 펜스가 설 자리: 인양물 낙하 범위 사방 (CaseWorkplace ChainBarrier rect 와 같음) */}
      {[[-1.5,.225,.035,2.25],[1.6,.225,.035,2.25]].map(([x,z,w,d])=><mesh key={x} position={[x,.015,z]}><boxGeometry args={[w,.006,d]}/><meshBasicMaterial color="#ff9b31"/></mesh>)}
      {[-.9,1.35].map(z=><mesh key={z} position={[.05,.015,z]}><boxGeometry args={[3.1,.006,.035]}/><meshBasicMaterial color="#ff9b31"/></mesh>)}
    </group>}
    {points.map(p => <group key={p.id} ref={o => { groups.current[p.id] = o }} position={[0, -100, 0]}>
      <mesh renderOrder={998}>
        <sphereGeometry args={[0.065, 20, 14]} />
        <meshBasicMaterial color="#ff6a00" depthTest={false} transparent opacity={0.95} />
      </mesh>
      <mesh renderOrder={997}>
        <sphereGeometry args={[0.12, 20, 14]} />
        <meshBasicMaterial color="#ffb070" depthTest={false} transparent opacity={0.4} />
      </mesh>
      {/* 눌러지는 범위는 표시보다 넉넉하게 */}
      <mesh
        onClick={e => { if (e.delta > 6 || !reach?.includes(p.id)) return; e.stopPropagation(); onPick(p.action) }}
        onPointerOver={e => { if (reach?.includes(p.id)) { e.stopPropagation(); document.body.style.cursor = 'pointer' } }}
        onPointerOut={() => { document.body.style.cursor = '' }}>
        <sphereGeometry args={[0.25, 12, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <Html position={[0, 0.2, 0]} center zIndexRange={[39, 0]} style={{ pointerEvents: 'none' }}>
        <div ref={o => { tags.current[p.id] = o }} className="action-point-tag">{p.target ?? p.label}</div>
      </Html>
    </group>)}
  </group>
}
