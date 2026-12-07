import {useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {Text,Billboard} from '@react-three/drei'
import GranulatorStation from './GranulatorStation.jsx'
import RealWorker from './RealWorker.jsx'
const WORKER={model:'characters/worker.glb',pos:[0,0,0],yaw:0,nodes:{helmet:true,hair:false},anim:'inspect'}
export default function GranulatorWorkplace({spec,nodes={},onSelect,onHover,onWitness,showLabel,ring,detailed,workStopped}){
 const frame=useRef(),root=useRef(),time=useRef(0),stopped=workStopped||nodes.power_on===false
 useFrame((_,dt)=>{
  let talking=false
  root.current?.traverse(object=>{if(object.userData.talking)talking=true})
  if(!stopped&&!talking)time.current=(time.current+Math.min(dt,.1))%8
 },-1)
 const clock=()=>time.current
 return <group ref={frame} position={spec.pos} rotation-y={spec.yaw*Math.PI/180} onClick={onSelect?e=>{e.stopPropagation();onSelect()}:undefined} onPointerOver={onSelect?()=>onHover?.(true):undefined} onPointerOut={onSelect?()=>onHover?.(false):undefined}>
  <GranulatorStation clock={clock}/>
  <group position={workStopped?[-1.8,0,2]:[0,0,1.24]} rotation-y={Math.PI} onClick={onWitness?e=>{e.stopPropagation();onWitness()}:undefined}><group ref={root}><RealWorker spec={WORKER} frozen standing={!!workStopped} detailed={detailed} cinePose={workStopped?undefined:{hazardId:'H-ELEC-02',clock,workFrame:frame,root,floor:spec.pos[1]}}/></group></group>
  {nodes.cable_ok&&<mesh position={[-.445,.025,.755]} rotation-z={Math.PI/2}><cylinderGeometry args={[.024,.024,.25,12]}/><meshStandardMaterial color="#252c2b"/></mesh>}
  {nodes.elcb&&<group position={[-1.18,.31,.14]}><mesh><boxGeometry args={[.12,.14,.06]}/><meshStandardMaterial color="#e4e2d6"/></mesh><mesh position={[0,0,.04]}><boxGeometry args={[.03,.06,.02]}/><meshStandardMaterial color="#c39936"/></mesh></group>}
  {ring&&<mesh position={[0,.015,.4]} rotation-x={-Math.PI/2}><ringGeometry args={[1.65,1.7,48]}/><meshBasicMaterial color={ring}/></mesh>}
  {(showLabel||stopped)&&<Billboard position={[0,2,.4]}><Text fontSize={.14} color="white" outlineWidth={.01} outlineColor="#244637">{stopped?'PP보드 분쇄 작업 중지':spec.name}</Text></Billboard>}
 </group>
}
