import {useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {MapObject} from './Scene3D.jsx'
import RealWorker from './RealWorker.jsx'
import {caughtHands,TUG_START,TUG_LOOP} from './caughtMotion.js'
const WORKER={model:'characters/worker.glb',pos:[0,0,0],yaw:0,nodes:{helmet:true,hair:false}}
// 풀리 물림점에 낀 조각 하나: 작업자가 쥐고 당길 때마다 조금 끌려 나왔다가 도로 물려 들어가며 흔들린다. 손이 말려 들어가면 함께 끌려 들어간다.
export function ConveyorScrap({clock}){
 const moving=useRef(),stuck=useRef()
 useFrame(()=>{
  const t=clock()
  if(moving.current)moving.current.position.x=-1.1+(Math.min(t,13)*.22)%2.0
  const s=caughtHands('H-CAUGHT-01',t),k=s.tug||0
  if(stuck.current){
   stuck.current.position.set(1.42-.25*k+.015*s.caught,.82+.35*k-.03*s.caught,.32+.2*k)
   stuck.current.rotation.set(0,.25+3*k*Math.sin(t*23),-6*k)
  }
 })
 return <group>
  <mesh ref={stuck} position={[1.42,.82,.32]} rotation-y={.25}><boxGeometry args={[.16,.035,.06]}/><meshStandardMaterial color="#86745a" roughness={.85}/></mesh>
  <group ref={moving}>{[0,1,2,3].map(i=><mesh key={i} position={[i*.14,.83,(i%2?1:-1)*.08]} rotation={[i*.4,.2*i,.1*i]}><dodecahedronGeometry args={[.045+i*.008,0]}/><meshStandardMaterial color={i%2?'#797b75':'#9b9180'}/></mesh>)}</group>
 </group>
}
export default function CaughtWorkplace({spec,nodes={},workStopped,...props}){
 const frame=useRef(),root=useRef(),time=useRef(0)
 useFrame((_,dt)=>{if(!workStopped&&nodes.power_on!==false){const n=time.current+Math.min(dt,.1);time.current=n<TUG_START+TUG_LOOP?n:n-TUG_LOOP}},-1) // 한 번 시도한 뒤에는 '세게 당기는' 구간만 이어서 되풀이(사고 시각에는 닿지 않음)
 return <group ref={frame} position={spec.pos} rotation-y={spec.yaw*Math.PI/180}>
  <MapObject {...props} attach={[]} spec={{...spec,id:undefined,pos:[0,0,0],yaw:0,attach:[],conveyorLine:undefined}} nodes={nodes}/>
  <ConveyorScrap clock={()=>time.current}/>
  <group position={workStopped?[2.2,0,1.8]:[1.2,0,.72]} rotation-y={Math.PI} onClick={props.onWitness?e=>{e.stopPropagation();props.onWitness()}:undefined}><group ref={root}><RealWorker spec={WORKER} frozen standing={!!workStopped} detailed={props.detailed} cinePose={workStopped?undefined:{hazardId:spec.id,clock:()=>time.current,root,workFrame:frame,floor:spec.pos[1]}}/></group></group>
 </group>
}
