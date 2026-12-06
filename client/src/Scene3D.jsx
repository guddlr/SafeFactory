import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { configureConveyorLine } from './conveyorMotion.js'
import { configureBenchTools } from './machineDetail.js'
import { addStockLift } from './productionMotion.js'
import { addOperationMachine } from './workcellMotion.js'
import { configureGrindingBench } from './grindingMotion.js'
import { configurePackingBench } from './packingMotion.js'
import { useAnimated } from './anim.js'
import { createActionMotion } from './actionMotion.js'
import { createModelInstance } from './modelAppearance.js'
import { refineSurfaces } from './visualMaterials.js'
import { bevelMeshes } from './industrialDetail.js'
import { applyFactoryLightmap } from './factoryLightmap.js'
import { useQuality } from './quality.js'
import { FloorWear, LightShafts } from './Atmosphere.jsx'
import { createFactoryServices } from './factoryServices.js'
import RealWorker, { isCharacter } from './RealWorker.jsx'
import Co2Workplace from './Co2Workplace.jsx'
import PipelineWorkplace from './PipelineWorkplace.jsx'
import GranulatorWorkplace from './GranulatorWorkplace.jsx'
import CaughtWorkplace from './CaughtWorkplace.jsx'
import CaseWorkplace from './CaseWorkplace.jsx'
import { useFrame, useThree } from '@react-three/fiber'
import { Billboard, Text, useGLTF } from '@react-three/drei'
import { Box3, Vector3 } from 'three'

// 공장 건물 + 맵(설비·자재·위험 물체·바닥 구역선) 3D 표시

const FACTORY_URL = '/models/env/factory_01.glb'
useGLTF.preload(FACTORY_URL)
const DEG = Math.PI / 180

// 컷신 시계(0.1초마다 App 상태 갱신)로 부모가 자주 다시 렌더돼도 공장 건물은 props 가 같으면 건너뛴다
export const Factory = memo(FactoryImpl)
function FactoryImpl({ detailed = true }) {
  const { scene: source } = useGLTF(FACTORY_URL)
  const high = useQuality() === 'high'
  const env = useMemo(() => {
    const m = source.clone(true)
    m.traverse((o) => {
      if (o.isMesh) { o.receiveShadow = true; o.castShadow = detailed && ['steel', 'window_frame'].includes(o.name) }
      // 형광등·창은 HDR 로 밝게 → Bloom 이 잡아 빛 번짐이 생긴다 (캐시 재질은 건드리지 않게 복제)
      if (o.isMesh && high && o.name === 'lamp_bulb' && o.material.emissive) {
        o.material = o.material.clone()
        o.material.emissive.set('#eef4ff'); o.material.emissiveIntensity = 6; o.material.toneMapped = true
      }
      if (o.isMesh && high && o.name === 'window_glass' && o.material.emissive) {
        o.material = o.material.clone()
        o.material.emissive.set('#fff3e0'); o.material.emissiveIntensity = 1.6
        o.castShadow = false
      }
    })
    // 철골·창틀·전등갓 모서리를 실제 판금처럼 둥글게 (벽·바닥·지붕 같은 큰 면은 제외)
    if (detailed) bevelMeshes(m, (o) => ['steel', 'window_frame', 'lamp_shade'].includes(o.name))
    if (!detailed) return m
    refineSurfaces(m)
    // 고품질: Blender 로 구운 간접광(바운스) 라이트맵
    return high ? applyFactoryLightmap(m) : m
  }, [source, detailed, high])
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
      <NearestLamps lamps={lamps} intensity={detailed ? (high ? 11 : 10) : 7} distance={high ? 13 : 12} decay={detailed ? 2 : 1.8} color={high ? '#eaf1ff' : '#fff6e8'} />
      {high && detailed && <LightShafts glass={env.getObjectByName('window_glass')} />}
      {high && detailed && <FloorWear />}
      {detailed && <FactoryServices />}
    </>
  )
}

// 천장등 18개를 모두 실시간 광원으로 두면 모든 픽셀이 18번 조명 계산을 한다.
// 카메라가 보는 곳에 가까운 몇 개만 실제 광원으로 옮겨 다니게 하고, 나머지는 라이트맵·발광 전구·Bloom 이 맡는다.
// 광원 개수는 고정 (개수가 바뀌면 셰이더가 다시 컴파일되어 끊김).
const LIVE_LAMPS = 6
const _fwd = new Vector3(), _focus = new Vector3()
function NearestLamps({ lamps, intensity, ...props }) {
  const refs = useRef([])
  const count = Math.min(LIVE_LAMPS, lamps.length)
  // 매 프레임 배열을 새로 만들지 않도록 미리 잡아 둔 버퍼 (가비지 수집으로 인한 끊김 방지)
  const work = useMemo(() => ({ dist: new Float64Array(lamps.length), order: Array.from(lamps, (_, i) => i) }), [lamps])
  useFrame(({ camera }) => {
    // 시선 앞쪽 8 m 지점 기준 (수평 거리)
    camera.getWorldDirection(_fwd)
    _focus.copy(camera.position).addScaledVector(_fwd, 8)
    const { dist, order } = work
    for (let i = 0; i < lamps.length; i++) dist[i] = Math.hypot(lamps[i].x - _focus.x, lamps[i].z - _focus.z)
    // 18개뿐이라 삽입 정렬이 가장 싸다 (이전 프레임 순서가 거의 그대로라 사실상 한 번 훑기)
    for (let i = 1; i < order.length; i++) {
      const k = order[i]; let j = i - 1
      while (j >= 0 && dist[order[j]] > dist[k]) { order[j + 1] = order[j]; j-- }
      order[j + 1] = k
    }
    const cut = count < order.length ? dist[order[count]] : Infinity
    for (let i = 0; i < count; i++) {
      const l = refs.current[i]
      if (!l) continue
      const p = lamps[order[i]], d = dist[order[i]]
      l.position.copy(p)
      // 순위 경계에 가까울수록 서서히 어두워져서 광원이 바뀔 때 튀지 않는다
      l.intensity = intensity * Math.min(1, Math.max(0, (cut - d) / 2))
    }
  })
  return Array.from({ length: count }, (_, i) => (
    <pointLight key={i} ref={(l) => { refs.current[i] = l }} position={lamps[i]} intensity={intensity} {...props} />
  ))
}

// 천장·벽 설비 인프라 (스프링클러·덕트·케이블 트레이·전선관·기둥 번호·배기팬)
function FactoryServices() {
  const { group, fans } = useMemo(() => createFactoryServices(), [])
  useEffect(() => () => group.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose() }), [group])
  useFrame((_, dt) => { for (const f of fans) f.rotation.z += dt * 9 })
  return <primitive object={group} />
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
  if (isCharacter(spec.model)) return <RealWorker spec={spec} nodes={spec.nodes} standing={!!spec.standing} frozen={spec.standing||!spec.operation && !spec.path?.length && spec.task!=='panel_inspection'} detailed={detailed} />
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
const FLASH_COLOR = '#e03a3a'

// 작업자 머리 위 상태 표시 (작업 중지 / 안전 확인)
function Badge({ text, color, x = 0, y = 2.2, z = 0 }) {
  return (
    <Billboard position={[x, y, z]}>
      <Text fontSize={0.26} color="#fff" outlineWidth={0.05} outlineColor={color}>{text}</Text>
    </Billboard>
  )
}

export function MapObject(props) {
  if(props.spec.id==='H-CAUGHT-01'&&!props.spec.cinematic)return <CaughtWorkplace {...props}/>
  if(props.spec.id==='H-ELEC-02')return <GranulatorWorkplace {...props}/>
  if(props.spec.program)return <CaseWorkplace {...props}/>
  if(props.spec.model==='hazards/pipeline_opening.glb')return <PipelineWorkplace {...props}/>
  if(props.spec.model==='hazards/co2_drum.glb')return <Co2Workplace {...props}/>
  return isCharacter(props.spec.model) ? <WorkerObject {...props} /> : <ModelObject {...props} />
}

// 작업자: 실사형 캐릭터 + 행동 프로그램 (RealWorker.jsx)
function WorkerObject({ spec, nodes, ring, showLabel, onSelect, onHover, detailed, stopped, badge, flash, cinePose }) {
  return (
    <RealWorker
      spec={spec}
      frozen={!!stopped}
      cinePose={cinePose}
      detailed={detailed}
      nodes={nodes}
      onSelect={onSelect}
      onHover={onHover}
      ring={(ring || flash) && (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.45, 0.57, 40]} />
          <meshBasicMaterial color={flash ? FLASH_COLOR : ring} transparent opacity={0.85} />
        </mesh>
      )}
      label={(showLabel || badge) && (
        <>
          {showLabel && <Billboard position={[0, 2.15, 0]}>
            <Text fontSize={0.28} color="#1d2a24" outlineWidth={0.025} outlineColor="#fff">{spec.name}</Text>
          </Billboard>}
          {badge && <Badge {...badge} y={showLabel ? 2.5 : 2.2} />}
        </>
      )}
    />
  )
}

function ModelObject({ spec, nodes, ring, showLabel, onSelect, onHover, onWitness, animate, detailed, attach, flash, stopped }) {
  const grinding=spec.model==='hazards/portable_tool.glb'&&!spec.id
  const grindingTime=useRef(0)
  useFrame((_,dt)=>{if(!stopped&&nodes?.power_on!==false)grindingTime.current+=Math.min(dt,.1)},-1)
  const people = useMemo(()=>(attach ?? spec.attach)?.map(person=>grinding&&isCharacter(person.model)&&!person.standing?{...person,anim:'inspect',operation:{kind:'grinding',phase:Math.abs(spec.pos[2])%12,clock:()=>grindingTime.current,running:!stopped&&nodes?.power_on!==false}}:person),[attach,spec,grinding,stopped,nodes?.power_on])
  const url = `/models/${spec.model}`
  const { model, box } = useModel(url, nodes, animate, detailed)
  useMemo(() => {
    if(grinding)configureGrindingBench(model)
    if(spec.conveyorLine)configureConveyorLine(model,spec.conveyorLine.terminal)
    if(spec.operation) addOperationMachine(model,spec.operation.kind)
    if(spec.stockProcess)addStockLift(model,spec.stockLift,spec.stockProcess?.role,spec.stockProcess?.phase)
    if(spec.operation?.kind==='shipping_packing')configurePackingBench(model)
    else if(spec.model.endsWith('/workbench.glb'))configureBenchTools(model,spec.toolVariant ?? Math.round(Math.abs(spec.pos[0]*13+spec.pos[2]*7)))
  }, [model,spec])
  const groupRef = useRef()
  const shakeRef = useRef()
  useAnimated(groupRef, model, spec, nodes, url, !spec.cinematic && !stopped)
  // 틀린 조치: 잠깐 좌우로 흔들림
  useFrame(() => {
    const g = shakeRef.current
    if (!g) return
    const t = flash ? (performance.now() - flash) / 1000 : 1
    g.position.x = t < 0.5 ? Math.sin(t * 70) * 0.05 * (1 - t / 0.5) : 0
  })
  return (
    <group ref={groupRef} position={spec.pos} rotation-y={spec.yaw * DEG}>
      <group
        ref={shakeRef}
        // onSelect 가 없으면 할 수 있는 조치가 없는 물체 — 핸들러를 안 달아서 클릭·이름표가 없고, 클릭은 뒤 물체로 통과
        onClick={onSelect ? (e) => { e.stopPropagation(); onSelect() } : undefined}
        onPointerOver={onSelect ? (e) => { e.stopPropagation(); onHover(true) } : undefined}
        onPointerOut={onSelect ? () => onHover(false) : undefined}
      >
        <primitive object={model} />
        {people?.map((a, i) => <group key={i} onClick={onWitness && isCharacter(a.model) ? e=>{e.stopPropagation();onWitness()} : undefined}><AttachModel spec={a} detailed={detailed} /></group>)}
      </group>
      {people?.map((a, i) => a.badge && <Badge key={`b${i}`} {...a.badge} x={a.pos[0]} z={a.pos[2]} y={a.pos[1] + 2.2} />)}
      {(ring || flash) && (
        <mesh rotation-x={-Math.PI / 2} position={[box.cx, 0.02, box.cz]}>
          <ringGeometry args={[box.r - 0.12, box.r, 48]} />
          <meshBasicMaterial color={flash ? FLASH_COLOR : ring} transparent opacity={0.85} />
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
