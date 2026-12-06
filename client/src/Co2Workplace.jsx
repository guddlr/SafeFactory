import {useCallback,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {Billboard,Text} from '@react-three/drei'
import Co2CuttingStation from './Co2CuttingStation.jsx'
import RealWorker from './RealWorker.jsx'

const BEFORE_CUT=()=>0
const WORKER={model:'characters/worker_weld.glb',pos:[1.3,0,1.93],yaw:180,anim:'weld',task:'co2_hole'}
// The interactive exercise and accident movie share the same welder/drum model.
export default function Co2Workplace({spec,nodes={},onSelect,onHover,onWitness,ring,showLabel,flash,detailed,workStopped}) {
  const frame=useRef(),actor=useRef(),time=useRef(0)
  const stopped=nodes.power_on===false
  useFrame((_,dt)=>{
    let talking=false
    actor.current?.traverse(object=>{if(object.userData.talking)talking=true})
    if(!stopped&&!workStopped&&!talking)time.current+=Math.min(dt,.1)
  },-1)
  const clock=useCallback(()=>time.current,[])
  const status=nodes.gas_checked?'가스 측정 · 안전 확인 완료':nodes.cleaned?'잔류물·유증기 제거 완료':stopped?'용접 전원 차단 · 작업 중지':workStopped?'용단 작업 중지 · 전원 차단 필요':null
  return <group position={spec.pos} rotation-y={spec.yaw*Math.PI/180} ref={frame}
    onClick={onSelect?e=>{e.stopPropagation();onSelect()}:undefined}
    onPointerOver={onSelect?e=>{e.stopPropagation();onHover?.(true)}:undefined}
    onPointerOut={onSelect?()=>onHover?.(false):undefined}>
    <Co2CuttingStation clock={BEFORE_CUT} powered={!stopped}/>
    <group ref={actor} onClick={onWitness?e=>{e.stopPropagation();onWitness()}:undefined}><RealWorker spec={workStopped?{model:'characters/worker.glb',pos:[-1.8,0,2],yaw:0}:WORKER} frozen standing={!!workStopped} detailed={detailed}
      cinePose={workStopped?undefined:{hazardId:'H-FIRE-02',fx:'tilt-fire',workCycle:true,powered:!stopped,clock,workFrame:frame,root:actor,floor:spec.pos[1]}}/></group>
    <Text position={[1.3,.48,1.306]} fontSize={.035} color="#fff2c4" maxWidth={.34} textAlign="center">신나 사용 용기</Text>
    {nodes.cleaned&&<group position={[.75,.12,.8]}><mesh><cylinderGeometry args={[.12,.10,.24,24,1,true]}/><meshStandardMaterial color="#b9c8cc" metalness={.6} roughness={.35}/></mesh></group>}
    {nodes.gas_checked&&<group position={[.82,.2,1.15]}>
      <mesh><boxGeometry args={[.12,.17,.065]}/><meshStandardMaterial color="#d6ad28"/></mesh>
      <mesh position={[0,.02,.034]}><planeGeometry args={[.08,.07]}/><meshBasicMaterial color="#77d197"/></mesh>
      <Text position={[0,.02,.036]} fontSize={.019} color="#153c2c">확인</Text>
    </group>}
    {(ring||flash)&&<mesh rotation-x={-Math.PI/2} position={[.4,.02,1.2]}><ringGeometry args={[1.65,1.75,48]}/><meshBasicMaterial color={flash?'#e03a3a':ring} transparent opacity={.8}/></mesh>}
    {(showLabel||status)&&<Billboard position={[.5,2.35,1.2]}><Text fontSize={.15} color="#fff" outlineWidth={.015} outlineColor="#1d3029">{status??spec.name}</Text></Billboard>}
  </group>
}
