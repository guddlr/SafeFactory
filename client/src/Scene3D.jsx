import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { configureConveyorLine } from './conveyorMotion.js'
import { configureBenchTools } from './machineDetail.js'
import { addStockLift } from './productionMotion.js'
import { addOperationMachine } from './workcellMotion.js'
import { useAnimated } from './anim.js'
import { createActionMotion } from './actionMotion.js'
import { createModelInstance } from './modelAppearance.js'
import { refineSurfaces } from './visualMaterials.js'
import RealWorker, { isCharacter } from './RealWorker.jsx'
import { useFrame, useThree } from '@react-three/fiber'
import { Billboard, Text, useGLTF } from '@react-three/drei'
import { Box3, Vector3 } from 'three'

// 공장 건물 + 맵(설비·자재·위험 물체·바닥 구역선) 3D 표시

const FACTORY_URL = '/models/env/factory_01.glb'
useGLTF.preload(FACTORY_URL)
const DEG = Math.PI / 180

export function Factory({ detailed = true }) {
  const { scene: source } = useGLTF(FACTORY_URL)
  const env = useMemo(() => {
    const m = source.clone(true)
    m.traverse((o) => {
      if (o.isMesh) { o.receiveShadow = true; o.castShadow = detailed && ['steel', 'window_frame'].includes(o.name) }
    })
    return detailed ? refineSurfaces(m) : m
  }, [source, detailed])
  const lamps = useMemo(() => {
    env.updateMatrixWorld(true)
    const out = []
    env.traverse((o) => {
      if (o.isMesh) o.receiveShadow = true
      if (/^lamp_\d+$/.test(o.name)) out.push(o.getWorldPosition(new Vector3()))
    })
    return out
  }, [env])
  return (
    <>
      <primitive object={env} />
      {lamps.map((p, i) => (
        <pointLight key={i} position={p} intensity={detailed ? 10 : 7} distance={12} decay={detailed ? 2 : 1.8} color="#fff6e8" />
      ))}
    </>
  )
}

// 바닥 구역선 (노란 테두리 사각형)
export function Zones({ zones }) {
  return zones.map((z, i) => {
    const t = z.kind === 'aisle' ? 0.1 : 0.08
    const across = [[z.x, z.z - z.d / 2, z.w, t], [z.x, z.z + z.d / 2, z.w, t]]
    const along = [[z.x - z.w / 2, z.z, t, z.d], [z.x + z.w / 2, z.z, t, z.d]]
    // 보행 통로(aisle)는 긴 방향 두 줄만 칠함, 설비 구역은 네 변
    const edges = z.kind === 'aisle' ? (z.d >= z.w ? along : across) : [...across, ...along]
    return edges.map(([x, zz, w, d], k) => (
      <mesh key={`${i}-${k}`} position={[x, 0.006, zz]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={z.color} />
      </mesh>
    ))
  })
}

function useModel(url, nodes, animate = false, detailed = true) {
  const { scene: src } = useGLTF(url)
  const model = useMemo(() => createModelInstance(src, url, detailed), [src, url, detailed])
  const motion = useMemo(() => createActionMotion(model), [model])
  useLayoutEffect(() => { motion.setState(nodes ?? {}, animate) }, [motion, nodes, animate])
  useEffect(() => () => motion.dispose(), [motion])
  useFrame((_, dt) => motion.update(dt))
  // 선택 고리·이름표 위치: 몸체(body) 기준 크기
  const box = useMemo(() => {
    const b = new Box3().setFromObject(model.getObjectByName('body') ?? model)
    const size = b.getSize(new Vector3())
    const center = b.getCenter(new Vector3())
    return { r: Math.min(4.5, Math.max(0.5, Math.max(size.x, size.z) / 2 + 0.25)), cx: center.x, cz: center.z, top: b.max.y }
  }, [model])
  return { model, box }
}

function AttachModel({ spec, detailed }) {
  // 문제 물체에 딸린 사람: 실사 작업자를 자세에 맞는 한 순간에 멈춘 모습으로
  if (isCharacter(spec.model)) return <RealWorker spec={spec} nodes={spec.nodes} frozen={!spec.operation && !spec.path?.length} detailed={detailed} />
  return <AttachMesh spec={spec} detailed={detailed} />
}

function AttachMesh({ spec, detailed }) {
  const { model } = useModel(`/models/${spec.model}`, spec.nodes, false, detailed)
  return (
    <group position={spec.pos} rotation-y={spec.yaw * DEG}>
      <primitive object={model} />
    </group>
  )
}

/**
 * 맵의 물체 하나 (설비·자재·위험 물체). 클릭하면 onSelect.
 *  ring: 선택 고리 색 (없으면 숨김), showLabel: 이름표 표시
 */
export function MapObject(props) {
  return isCharacter(props.spec.model) ? <WorkerObject {...props} /> : <ModelObject {...props} />
}

// 작업자: 실사형 캐릭터 + 행동 프로그램 (RealWorker.jsx)
function WorkerObject({ spec, nodes, ring, showLabel, onSelect, onHover, detailed }) {
  return (
    <RealWorker
      spec={spec}
      detailed={detailed}
      nodes={nodes}
      onSelect={onSelect}
      onHover={onHover}
      ring={ring && (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.45, 0.57, 40]} />
          <meshBasicMaterial color={ring} transparent opacity={0.85} />
        </mesh>
      )}
      label={showLabel && (
        <Billboard position={[0, 2.15, 0]}>
          <Text fontSize={0.28} color="#1d2a24" outlineWidth={0.025} outlineColor="#fff">{spec.name}</Text>
        </Billboard>
      )}
    />
  )
}

function ModelObject({ spec, nodes, ring, showLabel, onSelect, onHover, animate, detailed }) {
  const url = `/models/${spec.model}`
  const { model, box } = useModel(url, nodes, animate, detailed)
  useMemo(() => {
    if(spec.conveyorLine)configureConveyorLine(model,spec.conveyorLine.terminal)
    if(spec.operation) addOperationMachine(model,spec.operation.kind)
    if(spec.stockProcess)addStockLift(model,spec.stockLift,spec.stockProcess?.role,spec.stockProcess?.phase)
    if(spec.model.endsWith('/workbench.glb'))configureBenchTools(model,spec.toolVariant ?? Math.round(Math.abs(spec.pos[0]*13+spec.pos[2]*7)))
  }, [model,spec])
  const groupRef = useRef()
  useAnimated(groupRef, model, spec, nodes, url)
  return (
    <group ref={groupRef} position={spec.pos} rotation-y={spec.yaw * DEG}>
      <group
        onClick={(e) => { e.stopPropagation(); onSelect() }}
        onPointerOver={(e) => { e.stopPropagation(); onHover(true) }}
        onPointerOut={() => onHover(false)}
      >
        <primitive object={model} />
        {spec.attach?.map((a, i) => <AttachModel key={i} spec={a} detailed={detailed} />)}
      </group>
      {ring && (
        <mesh rotation-x={-Math.PI / 2} position={[box.cx, 0.02, box.cz]}>
          <ringGeometry args={[box.r - 0.12, box.r, 48]} />
          <meshBasicMaterial color={ring} transparent opacity={0.85} />
        </mesh>
      )}
      {showLabel && (
        <Billboard position={[box.cx, box.top + 0.35, box.cz]}>
          <Text fontSize={0.28} color="#1d2a24" outlineWidth={0.025} outlineColor="#fff">{spec.name}</Text>
        </Billboard>
      )}
    </group>
  )
}

// 상황이 바뀔 때 카메라를 그 맵의 시작 위치로
export function CameraStart({ pos, target }) {
  const { camera, controls } = useThree()
  useEffect(() => {
    camera.position.set(...pos)
    if (controls) { controls.target.set(...target); controls.update() } else camera.lookAt(...target)
  }, [camera, controls, pos, target])
  return null
}

export function useHover() {
  const [hovered, setHovered] = useState(null)
  return [hovered, setHovered]
}
