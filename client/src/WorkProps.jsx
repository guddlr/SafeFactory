import { createContext, useContext, useMemo } from 'react'
import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { refineSurfaces } from './visualMaterials.js'
import { createWorkstation } from './workstation.js'
import { createTransferStand } from './transferStand.js'

export const WorkQuality = createContext(true)
const boxCache = new WeakMap()
export function workBoxAsset(mat, size, detailed = true) {
  let variants = boxCache.get(mat)
  if (!variants) { variants = new Map(); boxCache.set(mat, variants) }
  const key = `${size.join(',')}:${detailed}`
  if (!variants.has(key)) {
    const g = detailed ? new RoundedBoxGeometry(...size, 1, Math.min(0.012, Math.min(...size) * 0.15)) : new BoxGeometry(...size)
    const mesh = new Mesh(g, mat)
    if (detailed) refineSurfaces(mesh)
    variants.set(key, { geometry: mesh.geometry, material: mesh.material })
  }
  return variants.get(key)
}

// 작업자 동작과 맞물리는 물건들. 크기·높이는 RealWorker 가 동작에서 잰 손·엉덩이 위치(metrics)로 정한다.
//   Workstation : 컴퓨터 작업 — 사무용 의자(엉덩이 높이) + 작업 책상(타자 손 높이) + 키보드·모니터·부품함
//   WeldJig     : 용접 — 토치 끝 높이의 용접 지그와 작업물
//   Stand       : 운반 — 박스를 집는 공급대 / 내려놓는 적재대 (박스 바닥 높이에 맞춤)

const M = {
  frame: new MeshStandardMaterial({ color: '#4a5058', roughness: 0.5, metalness: 0.4 }),
  seat: new MeshStandardMaterial({ color: '#23272c', roughness: 0.8 }),
  top: new MeshStandardMaterial({ color: '#b9b2a3', roughness: 0.7 }),
  esd: new MeshStandardMaterial({ color: '#4f7f6a', roughness: 0.8 }), // 정전기 방지 매트
  device: new MeshStandardMaterial({ color: '#d9dcdf', roughness: 0.4, metalness: 0.3 }),
  pcb: new MeshStandardMaterial({ color: '#2f6e3b', roughness: 0.5 }),
  bin: new MeshStandardMaterial({ color: '#2c5ea8', roughness: 0.6 }),
  key: new MeshStandardMaterial({ color: '#1f2226', roughness: 0.6 }),
  screen: new MeshStandardMaterial({ color: '#2a4a6a', emissive: '#1d4f86', emissiveIntensity: 0.6, roughness: 0.3 }),
  steel: new MeshStandardMaterial({ color: '#7d838b', roughness: 0.35, metalness: 0.6 }),
  hot: new MeshStandardMaterial({ color: '#8a8f96', emissive: '#ff6a1a', emissiveIntensity: 0.35, roughness: 0.4, metalness: 0.5 }),
  wood: new MeshStandardMaterial({ color: '#b0844f', roughness: 0.9 }),
  box1: new MeshStandardMaterial({ color: '#c49660', roughness: 0.9 }),
  box2: new MeshStandardMaterial({ color: '#b98a55', roughness: 0.9 }),
}
const MATERIAL_NAMES = { frame: 'steel_dark', seat: 'rubber_seat', top: 'bench_top', esd: 'rubber_esd', device: 'paint_device', pcb: 'plastic_pcb', bin: 'tote_blue', key: 'plastic_key', screen: 'screen', steel: 'steel', hot: 'hot', wood: 'wood', box1: 'cardboard', box2: 'cardboard_dark' }
Object.entries(M).forEach(([key, material]) => { material.name = MATERIAL_NAMES[key] })

function Box({ size, pos, mat, rot }) {
  const detailed = useContext(WorkQuality)
  const asset = useMemo(() => workBoxAsset(mat, size, detailed), [mat, size.join(','), detailed])
  return (
    <mesh position={pos} rotation={rot} {...asset} castShadow receiveShadow dispose={null} />
  )
}

function Cyl({ r, h, pos, mat }) {
  return (
    <mesh position={pos} material={mat} castShadow receiveShadow>
      <cylinderGeometry args={[r, r, h, 32]} />
    </mesh>
  )
}

// 앉은 작업 자리. hips: 엉덩이 평균 위치, bench: 조립 동작 손 위치, typing: 입력 동작 손 위치 (모두 작업자 기준)
export function Workstation({ hips, typing, workstationRef }) {
  const detailed = useContext(WorkQuality)
  const model = useMemo(() => createWorkstation(hips, typing, detailed), [hips, typing, detailed])
  return <primitive ref={workstationRef} object={model} dispose={null} />
}

// 교체 중인 펜던트: 손끝이 아래 확산판에 닿도록 배치. 소등 상태이며
// 천장 고정판까지 연결선을 연장한다. 다른 구역의 공통 조명에는 영향 없음.
export function CeilingWorkLight({ pos, suspension }) {
  const cableBottom = 0.32
  const cableLength = Math.max(0.05, suspension - cableBottom)
  return (
    <group name="ceiling_work_light" position={pos}>
      <mesh position={[0, 0.15, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.08, 0.34, 0.24, 32]} />
        <meshStandardMaterial color="#626a6c" metalness={0.45} roughness={0.5} />
      </mesh>
      <mesh name="work_light_diffuser" position={[0, 0.015, 0]}>
        <cylinderGeometry args={[0.27, 0.27, 0.03, 32]} />
        <meshStandardMaterial color="#e2e3dc" roughness={0.65} />
      </mesh>
      <Cyl r={0.065} h={0.06} pos={[0, 0.3, 0]} mat={M.frame} />
      <Cyl r={0.012} h={cableLength} pos={[0, cableBottom + cableLength / 2, 0]} mat={M.key} />
      <Box size={[0.22, 0.06, 0.22]} pos={[0, suspension, 0]} mat={M.frame} />
    </group>
  )
}

// 용접 지그: 오른손(토치) 바로 앞·아래에 작업물이 오도록
export function WeldJig({ hand }) {
  const top = hand.y - 0.1
  const z = hand.z + 0.12
  return (
    <group position={[hand.x, 0, z]}>
      <Box size={[0.5, 0.03, 0.5]} pos={[0, 0.015, 0]} mat={M.frame} />
      <Cyl r={0.04} h={top - 0.06} pos={[0, (top - 0.06) / 2 + 0.03, 0]} mat={M.frame} />
      <Box size={[0.4, 0.03, 0.3]} pos={[0, top - 0.045, 0]} mat={M.steel} />
      {/* 클램프로 잡은 철판 두 장 (맞대기 용접) */}
      <Box size={[0.17, 0.012, 0.22]} pos={[-0.09, top - 0.024, 0]} mat={M.steel} />
      <Box size={[0.17, 0.012, 0.22]} pos={[0.09, top - 0.024, 0]} mat={M.steel} />
      <Box size={[0.012, 0.014, 0.2]} pos={[0, top - 0.02, 0]} mat={M.hot} />
      {[-0.17, 0.17].map((x) => <Box key={x} size={[0.03, 0.06, 0.06]} pos={[x, top, 0.08]} mat={M.frame} />)}
    </group>
  )
}

// 운반 받침대: top = 박스 바닥 높이. 낮으면 팔레트, 높으면 다리 달린 작업대
export function Stand({ top, yaw = 0, stack = 0, depth = .9 }) {
  const detailed = useContext(WorkQuality)
  const model = useMemo(() => createTransferStand(top, depth, detailed), [top, depth, detailed])
  const h = top < .25 ? .14 : top
  return (
    <group rotation-y={yaw}>
      <primitive object={model} dispose={null} />
      {/* 공급대: 뒤쪽에 박스 몇 개 쌓아 둠 */}
      {Array.from({ length: stack }, (_, i) => (
        <Box key={i} size={[0.42, 0.3, 0.32]} pos={[(i % 2 ? 0.12 : -0.12), h + 0.15 + Math.floor(i / 2) * 0.3, 0.3]}
          mat={i % 2 ? M.box2 : M.box1} />
      ))}
    </group>
  )
}
