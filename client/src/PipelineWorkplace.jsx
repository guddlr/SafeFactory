import {useCallback,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {Billboard,Text} from '@react-three/drei'
import PipelineWorksite from './PipelineWorksite.jsx'
import RealWorker from './RealWorker.jsx'
const WORKER={model:'characters/worker.glb',pos:[-.9,1.2,.30],yaw:180}
export default function PipelineWorkplace({spec,nodes={},onSelect,onHover,onWitness,ring,showLabel,flash,detailed,workStopped}){
 const frame=useRef(),root=useRef(),time=useRef(0)
 useFrame((_,dt)=>{if(!workStopped&&!nodes.cover)time.current=(time.current+dt)%(6/1.1)})
 const clock=useCallback(()=>workStopped||nodes.cover?7.6:time.current,[workStopped,nodes.cover])
 return <group ref={frame} position={spec.pos} rotation-y={spec.yaw*Math.PI/180}
   onClick={onSelect?e=>{e.stopPropagation();onSelect()}:undefined}
   onPointerOver={onSelect?e=>{e.stopPropagation();onHover?.(true)}:undefined} onPointerOut={onSelect?()=>onHover?.(false):undefined}>
  <PipelineWorksite nodes={nodes} clock={clock}/>
  <group ref={root} onClick={onWitness?e=>{e.stopPropagation();onWitness()}:undefined}><RealWorker spec={workStopped?{model:'characters/worker.glb',pos:[-2.7,0,2],yaw:0}:WORKER} frozen standing={!!workStopped} detailed={detailed} cinePose={workStopped?undefined:{hazardId:'H-FALL-01',fx:'fall',clock,workFrame:frame,root}}/></group>
  {(ring||flash)&&<mesh rotation-x={-Math.PI/2} position={[0,1.205,.3]}><ringGeometry args={[1.7,1.8,48]}/><meshBasicMaterial color={flash?'#e03a3a':ring} transparent opacity={.8}/></mesh>}
  {showLabel&&<Billboard position={[0,3.2,.3]}><Text fontSize={.15} color="#fff" outlineWidth={.015} outlineColor="#26362e">{spec.name}</Text></Billboard>}
 </group>
}
