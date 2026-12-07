import {useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {MapObject} from './Scene3D.jsx'
import RealWorker from './RealWorker.jsx'
import {caughtHands,TUG_START,TUG_LOOP} from './caughtMotion.js'
const WORKER={model:'characters/worker.glb',pos:[0,0,0],yaw:0,nodes:{helmet:true,hair:false}}
// 벨트 위 이물질 흐름: 꼬리 쪽 투입 슈트 밑에서 나와 벨트를 따라 이동하고, 머리 풀리 끝에서 아래 스크랩 통으로 떨어진다.
// 다시 처음으로 돌아가는 순간은 슈트 안·통 안이라 보이지 않는다(순간이동 없음).
// 조각은 공장 바닥에서 실제로 섞여 들어오는 것들: 목재 자투리, 구겨진 골판지 조각, 잘린 PP 밴드, 얇은 철판 자투리
const BELT_TOP=.80,TAIL=-1.42,HEAD=1.5,SPEED=.22,BIN=[1.68,0,-.02],BIN_FLOOR=.06
const RUN=HEAD-TAIL,FALL=.42,LOOP=RUN+FALL*SPEED+.9 // 통 안에 머무는 시간 포함
const DEBRIS=[
 {kind:'wood',size:[.13,.022,.045],color:'#a07b4f',z:-.06},
 {kind:'card',size:[.12,.03,.09],color:'#b99b6e',z:.07},
 {kind:'strap',size:[.2,.004,.016],color:'#2f5f9e',z:-.02},
 {kind:'plate',size:[.09,.004,.06],color:'#9aa3a7',z:.09},
 {kind:'wood',size:[.09,.03,.035],color:'#8d6a42',z:.02},
 {kind:'card',size:[.1,.026,.07],color:'#c4a77a',z:-.08},
 {kind:'plate',size:[.07,.004,.05],color:'#a8b0b3',z:-.01},
 {kind:'wood',size:[.15,.02,.05],color:'#b08a5a',z:.05},
]
function debrisAt(i,t){
 const d=DEBRIS[i],s=((t*SPEED+i*LOOP/DEBRIS.length)%LOOP+LOOP)%LOOP
 const half=d.size[1]/2
 if(s<=RUN)return {p:[TAIL+s,BELT_TOP+half,d.z],r:[0,.4*i,0]}
 const ft=Math.min(FALL,(s-RUN)/SPEED),k=ft/FALL
 // 머리 풀리를 넘어가며 앞으로 기울고, 포물선으로 통 바닥까지 떨어진다
 const y=Math.max(BIN_FLOOR+half,BELT_TOP+half-4.9*ft*ft*2.2)
 return {p:[HEAD+SPEED*ft+.1*k,y,d.z*(1-.4*k)],r:[.6*k*(i%2?1:-1),.4*i,-1.4*k]}
}
// 구겨진 골판지·나무 자투리는 상자를 살짝 비틀어 반듯하지 않게
function DebrisPiece({d}){
 if(d.kind==='card')return <group>
  <mesh castShadow rotation-z={.12}><boxGeometry args={[d.size[0],.006,d.size[2]]}/><meshStandardMaterial color={d.color} roughness={.95}/></mesh>
  <mesh castShadow position={[d.size[0]*.28,.012,0]} rotation-z={-.7}><boxGeometry args={[d.size[0]*.5,.005,d.size[2]*.9]}/><meshStandardMaterial color={d.color} roughness={.95}/></mesh>
  <mesh position={[-d.size[0]*.1,.004,0]}><boxGeometry args={[.004,.006,d.size[2]*.95]}/><meshStandardMaterial color="#8c7350" roughness={1}/></mesh>
 </group>
 if(d.kind==='strap')return <mesh castShadow rotation-y={.3}><boxGeometry args={d.size}/><meshStandardMaterial color={d.color} roughness={.5}/></mesh>
 if(d.kind==='plate')return <mesh castShadow rotation-x={.06}><boxGeometry args={d.size}/><meshStandardMaterial color={d.color} metalness={.8} roughness={.35}/></mesh>
 return <group>
  <mesh castShadow><boxGeometry args={d.size}/><meshStandardMaterial color={d.color} roughness={.9}/></mesh>
  <mesh position={[d.size[0]*.42,0,0]} rotation-y={.5}><boxGeometry args={[d.size[0]*.18,d.size[1]*.98,d.size[2]*.9]}/><meshStandardMaterial color="#c9a675" roughness={.95}/></mesh>
 </group>
}
export function ConveyorScrap({clock}){
 const pieces=useRef([]),stuck=useRef()
 useFrame(()=>{
  const t=clock(),belt=Math.min(t,13)
  pieces.current.forEach((o,i)=>{if(!o)return;const {p,r}=debrisAt(i,belt);o.position.set(...p);o.rotation.set(...r)})
  const s=caughtHands('H-CAUGHT-01',t),k=s.tug||0
  if(stuck.current){
   stuck.current.position.set(1.42-.25*k+.015*s.caught,.82+.35*k-.03*s.caught,.32+.2*k)
   stuck.current.rotation.set(0,.25+3*k*Math.sin(t*23),-6*k)
  }
 })
 return <group>
  {/* 물림점에 낀 목재 자투리 */}
  <group ref={stuck} position={[1.42,.82,.32]} rotation-y={.25}><DebrisPiece d={{kind:'wood',size:[.16,.035,.06],color:'#86745a'}}/></group>
  {DEBRIS.map((d,i)=><group key={i} ref={o=>{pieces.current[i]=o}}><DebrisPiece d={d}/></group>)}
  {/* 꼬리 쪽 투입 슈트: 이물질이 섞인 자재가 이 밑에서 벨트로 내려온다 */}
  <group position={[TAIL+.08,0,0]} userData={{noCollide:true}}>
   {/* 깔때기형 호퍼(위가 넓은 사각 깔때기, 안쪽은 어둡게) + 아래 짧은 배출구 */}
   <mesh position={[0,1.12,0]} rotation-y={Math.PI/4} castShadow><cylinderGeometry args={[.4,.2,.34,4,1,true]}/><meshStandardMaterial color="#8b969a" metalness={.55} roughness={.45} side={2}/></mesh>
   <mesh position={[0,1.29,0]} rotation-y={Math.PI/4}><torusGeometry args={[.4,.012,4,4]}/><meshStandardMaterial color="#6d777b" metalness={.6}/></mesh>
   <mesh position={[0,.9,0]}><boxGeometry args={[.28,.1,.28]}/><meshStandardMaterial color="#7f8a8f" metalness={.55} roughness={.45}/></mesh>
   {/* 고무 스커트(벨트 위로 늘어뜨린 가림막) */}
   <mesh position={[.145,.84,0]}><boxGeometry args={[.008,.06,.28]}/><meshStandardMaterial color="#1f2224" roughness={.95}/></mesh>
   {/* 호퍼 받침 기둥(벨트 프레임 양옆) */}
   {[-1,1].map(s=><mesh key={s} position={[0,.62,s*.33]}><boxGeometry args={[.035,1.24,.035]}/><meshStandardMaterial color="#3e494d" metalness={.5}/></mesh>)}
   {[-1,1].map(s=><mesh key={'b'+s} position={[0,.97,s*.24]}><boxGeometry args={[.03,.03,.2]}/><meshStandardMaterial color="#3e494d" metalness={.5}/></mesh>)}
  </group>
  {/* 머리 끝 아래 스크랩 통(바퀴 달린 철제 통) */}
  <group position={BIN}>
   <mesh position={[0,.02,0]} receiveShadow><boxGeometry args={[.46,.03,.4]}/><meshStandardMaterial color="#4a5458" metalness={.5} roughness={.5}/></mesh>
   {[-1,1].map(s=><mesh key={'x'+s} position={[s*.225,.24,0]} castShadow><boxGeometry args={[.012,.42,.4]}/><meshStandardMaterial color="#56707e" metalness={.45} roughness={.5}/></mesh>)}
   {[-1,1].map(s=><mesh key={'z'+s} position={[0,.24,s*.195]} castShadow><boxGeometry args={[.46,.42,.012]}/><meshStandardMaterial color="#56707e" metalness={.45} roughness={.5}/></mesh>)}
   <mesh position={[0,.452,.2]}><boxGeometry args={[.47,.02,.02]}/><meshStandardMaterial color="#3e4a50" metalness={.6}/></mesh>
   {[-1,1].map(x=>[-1,1].map(z=><mesh key={x+'_'+z} position={[x*.18,-.0,z*.15]} rotation-x={Math.PI/2}><cylinderGeometry args={[.025,.025,.02,12]}/><meshStandardMaterial color="#1f2224"/></mesh>))}
   {/* 바닥에 쌓인 이물질 */}
   {[0,1,2,3,4].map(i=><group key={i} position={[-.12+i*.06,BIN_FLOOR+.01*i,(i%2?.06:-.07)]} rotation={[0,i*.9,.2*i]}><DebrisPiece d={DEBRIS[i]}/></group>)}
  </group>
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
