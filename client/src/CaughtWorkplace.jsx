import {useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {MapObject} from './Scene3D.jsx'
import RealWorker from './RealWorker.jsx'
const WORKER={model:'characters/worker.glb',pos:[0,0,0],yaw:0,nodes:{helmet:true,hair:false}}
export function ConveyorScrap({clock}){
 const moving=useRef()
 useFrame(()=>{if(moving.current)moving.current.position.x=-1.1+(Math.min(clock(),13)*.22)%2.0})
 return <group>
  <mesh position={[1.39,.81,.31]} rotation-y={.25}><boxGeometry args={[.24,.045,.07]}/><meshStandardMaterial color="#86745a"/></mesh>
  <group ref={moving}>{[0,1,2,3].map(i=><mesh key={i} position={[i*.14,.83,(i%2?1:-1)*.08]} rotation={[i*.4,.2*i,.1*i]}><dodecahedronGeometry args={[.045+i*.008,0]}/><meshStandardMaterial color={i%2?'#797b75':'#9b9180'}/></mesh>)}</group>
 </group>
}
export default function CaughtWorkplace({spec,nodes={},workStopped,...props}){
 const frame=useRef(),root=useRef(),time=useRef(0)
 useFrame((_,dt)=>{if(!workStopped&&nodes.power_on!==false)time.current=(time.current+Math.min(dt,.1))%8},-1)
 return <group ref={frame} position={spec.pos} rotation-y={spec.yaw*Math.PI/180}>
  <MapObject {...props} attach={[]} spec={{...spec,id:undefined,pos:[0,0,0],yaw:0,attach:[],conveyorLine:undefined}} nodes={nodes}/>
  <ConveyorScrap clock={()=>time.current}/>
  <group position={workStopped?[2.2,0,1.8]:[1.2,0,.72]} rotation-y={Math.PI} onClick={props.onWitness?e=>{e.stopPropagation();props.onWitness()}:undefined}><group ref={root}><RealWorker spec={WORKER} frozen standing={!!workStopped} detailed={props.detailed} cinePose={workStopped?undefined:{hazardId:spec.id,clock:()=>time.current,root,workFrame:frame,floor:spec.pos[1]}}/></group></group>
 </group>
}
