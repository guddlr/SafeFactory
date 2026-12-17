import React, { Suspense, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls, useGLTF } from '@react-three/drei'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { Box3, Vector3 } from 'three'
import { createModelInstance } from './modelAppearance.js'
import { buildCaseMachine } from './caseMachines.js'
import { createGranulatorStation } from './GranulatorStation.jsx'
import { createStation as createCo2Station } from './Co2CuttingStation.jsx'
import { build as createPipeline } from './PipelineWorksite.jsx'
import recipes from './machining.json'
import { createSafetyGlasses } from './SafetyGlasses.js'
import WorkshopLighting from './WorkshopLighting.jsx'
import RealWorker from './RealWorker.jsx'
import { MapObject } from './Scene3D.jsx'
import { createTransferStand } from './transferStand.js'

const NAMES = { hand_cart: '평대차', sign_stand: '안전 입간판', press_done: '프레스 가공품', cnc_done: '가공 플랜지 대차', fire_ext: '분말소화기', hydrant: '옥내소화전', worker: '작업자 보안경', assy_done: '포장 완제품', assy_raw: '조립 부품', bollard: '볼라드', cnc: '가공기', cnc_raw: '환봉 원자재', crane_bridge: '천장크레인', crane_runway: '크레인 레일', die_rack: '금형 랙', drums_pallet: '드럼 팔레트', exit_sign: '비상구 유도등', exit_sign_l: '비상구 유도등 왼쪽', forklift: '지게차', guard_fence: '안전펜스', lamp_box: '조명 상자', pallet_jack: '핸드자키', pallet_rack: '팔레트 랙', partition: '철망 칸막이', parts_bins: '부품 상자 대차', press_raw: '철판 원자재', safety_board: '안전 게시판', tool_cabinet: '이동식 공구함', trash_bins: '분리수거함', wall_sign: '벽 표지판', weld_done: '용접 가공품', weld_raw: '용접 원자재', weld_screen: '용접 차광막', workbench: '작업대', chem_shelf: '화학물질 선반', conveyor: '컨베이어', electric_panel: '분전함', floor_opening: '바닥 개구부', forklift_aisle: '지게차 통로', ladder: '사다리', platform_edge: '작업 발판', press: '프레스', stack: '적재물', welding_zone: '용접 구역' }
const HAZARDS = new Set(['chem_shelf', 'conveyor', 'electric_panel', 'floor_opening', 'forklift_aisle', 'ladder', 'platform_edge', 'press', 'stack', 'welding_zone'])
const stations = { portable_tool:createGranulatorStation, co2_drum:createCo2Station, pipeline_opening:createPipeline }
for (const [key,title] of recipes) {
  NAMES[key] ??= title
  if (key.startsWith('case_') || stations[key] || ['confined_tank','gas_cylinders'].includes(key)) HAZARDS.add(key)
}
const STATES = { electric_panel: { door: false, door_closed: true, lock: true, puddle: false }, press: { power_on: false, power_off: true, lock: true, tag: true }, stack: { stack_bad: false, stack_good: true }, conveyor: { guard: true, guard_removed: false, blocking_box: false }, welding_zone: { flammable: false, fire_blanket: true } }
NAMES.workstation = '컴퓨터 작업 · 마우스 동작'
NAMES.sorting_station = '컨베이어 투입구 · 수거함'
Object.assign(NAMES,{transfer_stand:'운반 받침대',press_operation:'프레스 작업 동작',cnc_operation:'가공기 작업 동작',workbench_operation:'작업대 작업 동작',welding_zone_operation:'용접 작업 동작',maintenance_operation:'프레스 정비 동작',water:'바닥 물웅덩이'})
function OperationReview({name,detailed,setStats}){
  const {camera,controls}=useThree()
  const kind=name.replace('_operation',''),machine=kind==='maintenance'?'press':kind
  const spec=useMemo(()=>{
    const operation={kind,phase:0},weld=kind==='welding_zone'
    return{model:`${HAZARDS.has(machine)?'hazards':'props'}/${machine}.glb`,pos:[0,0,0],yaw:0,operation,
      attach:[{model:`characters/worker${weld?'_weld':''}.glb`,pos:weld?[.1,0,.46]:[0,0,1],yaw:180,anim:'inspect',operation,task:weld?'welding_seam':undefined}]}
  },[kind,machine])
  useEffect(()=>{camera.position.set(-1.4,1.9,2.0);camera.near=.005;camera.updateProjectionMatrix();const target=new Vector3(0,1.15,.5);if(controls){controls.target.copy(target);controls.update()}else camera.lookAt(target);setStats('실시간 작업 동작')},[camera,controls,setStats,name])
  const nodes=machine==='press'?{maintenance:kind==='maintenance',power_on:kind!=='maintenance',power_off:kind==='maintenance',lock:false,tag:false}:machine==='welding_zone'?{flammable:false,fire_blanket:true}:undefined
  return <MapObject spec={spec} nodes={nodes} detailed={detailed} onSelect={()=>{}} onHover={()=>{}} />
}
const REVIEW_WORKER = { pos: [0, 0, 0], yaw: 0, anim: 'work', foreman: true }
function WorkstationReview({ detailed, setStats }) {
  const { camera, controls } = useThree()
  useEffect(() => {
    camera.position.set(-1.25, 1.5, -.65); camera.near = .005; camera.updateProjectionMatrix()
    const target = new Vector3(0, .72, .38)
    if (controls) { controls.target.copy(target); controls.update() } else camera.lookAt(target)
    setStats('실시간 동작')
  }, [camera, controls, setStats])
  return <RealWorker spec={REVIEW_WORKER} detailed={detailed} />
}
function Asset({ name, detailed, head, setStats }) {
  const worker = name === 'worker'
  const url = worker ? '/models/characters/real/ch17.glb' : name==='transfer_stand'?'/models/props/lamp_box.glb':name==='water'?'/models/hazards/electric_panel.glb':`/models/${HAZARDS.has(name) ? 'hazards' : 'props'}/${name}.glb`
  const { scene } = useGLTF(url)
  const { camera, controls } = useThree()
  const model = useMemo(() => {
    const base = name.startsWith('case_') ? buildCaseMachine(name.slice(5))
      : stations[name] ? stations[name]()
      : name==='transfer_stand' ? createTransferStand(.9,.36,detailed)
      : worker ? cloneSkinned(scene) : createModelInstance(scene, url, detailed)
    if (!detailed) base.getObjectByName('finish_'+name)?.removeFromParent()
    if(name==='water')for(const child of [...base.children])if(child.name!=='puddle')child.removeFromParent()
    if (worker) {
      let bone, eyes
      base.traverse((o) => { if (o.isBone && o.name.endsWith('Head')) bone = o; if (o.name === 'Ch17_Eyelashes') eyes = o; if (o.isMesh) { o.material = o.material.clone(); o.material.metalness = 0; o.material.metalnessMap = null; o.material.roughness = 1 } })
      createSafetyGlasses(base, bone, eyes)
    }
    for (const [node, visible] of Object.entries(STATES[name] ?? {})) { const object = base.getObjectByName(node); if (object) object.visible = visible }
    base.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true })
    return base
  }, [scene, name, worker, detailed])
  useEffect(() => {
    const box = new Box3().setFromObject(model), size = box.getSize(new Vector3()), center = box.getCenter(new Vector3())
    let target = center, distance = Math.max(...size.toArray()) * 1.5
    if (worker && head) { target = new Vector3(0, 1.65, 0.06); distance = 0.48 }
    camera.position.copy(target).add(new Vector3(distance * 0.7, distance * 0.25, distance))
    camera.near = 0.005; camera.far = 160; camera.updateProjectionMatrix()
    if (controls) { controls.target.copy(target); controls.update() } else camera.lookAt(target)
    let triangles = 0
    model.traverse((o) => { if (o.isMesh) triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 })
    setStats(Math.round(triangles).toLocaleString())
  }, [model, camera, controls, head, worker, setStats])
  return <primitive object={model} />
}
function Review() {
  const query = new URLSearchParams(location.search)
  const [name, setName] = useState(NAMES[query.get('asset')] ? query.get('asset') : 'hand_cart')
  const [detailed, setDetailed] = useState(true), [head, setHead] = useState(true), [stats, setStats] = useState('')
  return <div style={{ width: '100vw', height: '100vh', background: '#e4e8e5', fontFamily: 'sans-serif' }}>
    <Canvas shadows dpr={[1, 1.5]} camera={{ position: [2, 2, 3], fov: 42 }}>
      <color attach="background" args={['#dce1dd']} />
      <WorkshopLighting />
      <OrbitControls makeDefault />
      <Suspense fallback={null}>{name.endsWith('_operation')?<OperationReview key={name} name={name} detailed={detailed} setStats={setStats}/>:name === 'workstation' ? <WorkstationReview detailed={detailed} setStats={setStats} /> : <Asset name={name} detailed={detailed} head={head} setStats={setStats} />}</Suspense>
      <gridHelper args={[50, 100, '#aebbb2', '#c5cfc8']} position={[0, -0.003, 0]} />
    </Canvas>
    <div style={{ position: 'absolute', top: 18, left: 18, background: 'white', padding: 18, borderRadius: 12, maxWidth: 300 }}>
      <strong>전체 소품 검토</strong><p style={{ fontSize: 13, color: '#666' }}>드래그로 회전 · 휠로 확대</p>
      <select aria-label="검토할 소품" value={name} onChange={(e) => setName(e.target.value)} style={{ padding: 8, width: '100%' }}>{Object.entries(NAMES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
      <p><label><input type="checkbox" checked={detailed} onChange={(e) => setDetailed(e.target.checked)} /> 상세 모델·재질</label></p>
      {name === 'worker' && <p><label><input type="checkbox" checked={head} onChange={(e) => setHead(e.target.checked)} /> 얼굴 확대</label></p>}
      <small>{stats}{name === 'workstation' ? '' : ' triangles'} · {Object.keys(NAMES).length}개 항목</small>
      <p><a href="/?s=1">공장으로 돌아가기</a></p>
    </div>
  </div>
}
createRoot(document.getElementById('root')).render(<Review />)
