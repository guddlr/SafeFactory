import {useMemo,useRef} from 'react'
import {Vector3,Quaternion,Euler} from 'three'
import {useFrame} from '@react-three/fiber'
import {Text,Billboard} from '@react-three/drei'
import RealWorker from './RealWorker.jsx'
import {buildCaseMachine} from './caseMachines.js'
import {caseMotionAt,caseWorkTime,updateCaseMachine,CASE_HIT} from './caseWorkMotion.js'
import CinematicFire from './CinematicFire.jsx'
import {ELECTRIC_EFFECT,electricEffectAt} from './electricEffect.js'
const WELDER={model:'characters/worker_weld.glb',pos:[0,0,.25],yaw:180,nodes:{helmet:true,hair:false},anim:'weld',task:'welding_seam'}
const WORKER={model:'characters/worker.glb',pos:[0,0,0],yaw:0,nodes:{helmet:true,hair:false},anim:'inspect'}
export default function CaseWorkplace({spec,nodes=spec.state??{},clock:externalClock,cinematic=false,onSelect,onHover,onWitness,safetyChecks,ring,showLabel,workStopped=false,detailed=true}){
 const frame=useRef(),actor=useRef(),time=useRef(0),flow=useRef(),spark=useRef(),light=useRef()
 const model=useMemo(()=>buildCaseMachine(spec.program),[spec.program])
 const stopped=workStopped||nodes.power_on===false||nodes.stopped||nodes.isolated||nodes.fuel_removed
 const clock=()=>externalClock?externalClock():caseWorkTime(spec.program,time.current)
 const cinePose=useMemo(()=>({program:spec.program,clock,root:actor,workFrame:frame,floor:spec.pos[1]}),[spec.program,externalClock,stopped])
 useFrame((_,dt)=>{
  // Hold the work motion while the player talks to this worker, so the dialogue camera keeps them in frame.
  let talking=false;actor.current?.traverse(o=>{if(o.userData.talking)talking=true})
  if(!externalClock&&!stopped&&!talking)time.current+=Math.min(dt,.1)
  const t=clock(),s=updateCaseMachine(model,spec.program,t)
  if(workStopped&&!cinematic&&model.userData.parts.tool)model.userData.parts.tool.visible=false
  if(!cinematic&&safetyChecks?.lower&&model.userData.parts?.load){model.userData.parts.load.position.set(0,.58,0);model.userData.parts.load.rotation.set(0,0,0);if(model.userData.parts.slings)model.userData.parts.slings.visible=false}
  if(actor.current){actor.current.position.set(...s.position);actor.current.rotation.set(...s.rotation)}
  if(flow.current){
   const leak=cinematic&&t>=CASE_HIT,working=['washer','silo','stove','filling'].includes(spec.program)
   flow.current.visible=!!s.flow&&(leak||working&&!stopped)
   flow.current.children.forEach((m,i)=>{const age=(t*1.3+i*.071)%1,a=i*2.399
    const source=spec.program==='washer'?new Vector3(0,.045,-.52).applyEuler(new Euler(...s.toolRotation)).add(new Vector3(...s.tool)).toArray():spec.program==='co2bank'?[0,1.5,.1]:spec.program==='condensate'?[0,.85,.5]:s.tool
    m.position.set(source[0]+Math.sin(a)*age*.3,source[1]-(spec.program==='silo'?-.2:1)*age*.6,source[2]+(leak?1:-1)*age*.7)
    m.scale.setScalar(spec.program==='co2bank'?1+age*4:1)
   })
  }
  const electric=cinematic&&['welder','washer'].includes(spec.program)?electricEffectAt(t-CASE_HIT):0
  if(spark.current){spark.current.visible=electric>0;spark.current.position.set(...s.tool);spark.current.rotation.z=t*4}
  if(light.current){light.current.intensity=electric*ELECTRIC_EFFECT.intensity;light.current.position.set(...s.tool)}
 },-1)
 const fire=cinematic&&['silo','stove','solvent'].includes(spec.program)
 return <group ref={frame} position={spec.pos} rotation-y={spec.yaw*Math.PI/180} onClick={onSelect?e=>{e.stopPropagation();onSelect()}:undefined} onPointerOver={onSelect?e=>{e.stopPropagation();onHover?.(true)}:undefined} onPointerOut={onSelect?()=>onHover?.(false):undefined}>
  <primitive object={model}/>
  {spec.program==='solvent'&&<group position={[1.7,0,-.6]}><RealWorker spec={WELDER} frozen detailed={detailed}/></group>}
  {workStopped&&!cinematic?<group position={spec.program==='roof'?[2.5,2.26,1]:spec.program==='grating'?[1.2,2.1,1.2]:[-2.5,0,2]} onClick={onWitness?e=>{e.stopPropagation();onWitness()}:undefined}><RealWorker spec={WORKER} nodes={WORKER.nodes} frozen standing detailed={detailed}/></group>:<group ref={actor} onClick={onWitness?e=>{e.stopPropagation();onWitness()}:undefined}><RealWorker spec={WORKER} nodes={WORKER.nodes} frozen cinePose={cinePose} detailed={detailed}/></group>}
  <group ref={flow}>{Array.from({length:32},(_,i)=><mesh key={i}><sphereGeometry args={[spec.program==='co2bank'?.035:.012,5,5]}/><meshStandardMaterial color={spec.program==='silo'?'#c6b89d':'#c5e1e8'} transparent opacity={.25} depthWrite={false}/></mesh>)}</group>
  {fire&&<CinematicFire position={spec.program==='silo'?[0,1.3,.5]:[0,.9,.1]} clock={()=>clock()-(spec.program==='solvent'?.7:2.2)} fx="fire"/>}
  <pointLight ref={light} color={ELECTRIC_EFFECT.lightColor} intensity={0} distance={3}/>
  <group ref={spark}>{Array.from({length:12},(_,i)=><mesh key={i} rotation-z={i*Math.PI/6} position={[Math.sin(i)*.05,Math.cos(i)*.05,0]}><boxGeometry args={[.007,.1,.007]}/><meshBasicMaterial color={ELECTRIC_EFFECT.lightColor} toneMapped={false}/></mesh>)}</group>
  {!cinematic&&<SafetyHardware kind={spec.program} nodes={nodes}/>}
  {ring&&<mesh rotation-x={-Math.PI/2} position={[0,.02,0]}><ringGeometry args={[2.2,2.25,48]}/><meshBasicMaterial color={ring}/></mesh>}
  {(showLabel||stopped)&&<Billboard position={[0,['grating','roof'].includes(spec.program)?4.35:2.5,-.5]}><Text fontSize={.13} maxWidth={2.5} color="#20352d" outlineColor="white" outlineWidth={.012}>{stopped?'작업 중지':spec.name}</Text></Billboard>}
 </group>
}
function SafetyHardware({kind,nodes}){
 const guarded=nodes.exclusion,covered=nodes.walkway
 return <group>
  {guarded&&[-1,1].map(x=><group key={x} position={[x*1.2,0,.5]}><mesh position={[0,.5,0]}><boxGeometry args={[.04,1,.04]}/><meshStandardMaterial color="#d6ac32"/></mesh><mesh position={[0,1,.0]}><boxGeometry args={[.05,.04,1.5]}/><meshStandardMaterial color="#d6ac32"/></mesh></group>)}
  {nodes.locked&&<group position={[1.85,.96,-.42]}><mesh><boxGeometry args={[.07,.08,.035]}/><meshStandardMaterial color="#c83529"/></mesh><mesh position={[0,.055,0]}><torusGeometry args={[.025,.007,8,16,Math.PI]}/><meshStandardMaterial color="#aeb7bb" metalness={.8} roughness={.3}/></mesh></group>}
  {nodes.guard&&<group position={[0,kind==='roller'?1.3:1.35,.48]}><mesh><boxGeometry args={[1.65,.75,.025]}/><meshStandardMaterial color={kind==='solvent'?'#455b48':'#a9c8ce'} transparent opacity={kind==='solvent'?.95:.4}/></mesh>{[-.83,.83].map(x=><SafetyRod key={x} a={[x,-.65,0]} b={[x,.4,0]} r={.025}/>)}</group>}
  {nodes.restraint&&[-1,1].map(x=><group key={x}><mesh position={[x*.75,1.05,-.65]}><boxGeometry args={[.10,.7,.7]}/><meshStandardMaterial color="#d6ac32"/></mesh><SafetyRod a={[x*.75,.8,-.9]} b={[x*.75,1.4,-.4]} r={.025}/></group>)}
  {nodes.sling_safe&&[-1,1].map(x=><SafetyRod key={x} a={[x*.65,.65,0]} b={[0,2.95,0]} r={.025} color="#357caf"/>)}
  {nodes.lifeline&&<><SafetyRod a={[-1.7,4,-1.5]} b={[1.7,4,-1.5]} r={.014}/><SafetyRod a={[-.5,4,-1.5]} b={[-.5,3.6,.25]} r={.012} color="#d2b33c"/></>}
  {nodes.tool_safe&&<group position={[.4,1.17,.23]}><mesh><boxGeometry args={[.30,.15,.15]}/><meshStandardMaterial color="#436e83"/></mesh><SafetyRod a={[.4,0,0]} b={[.4,0,-.22]} r={.025}/></group>}
  {nodes.elcb&&<group position={[1.85,1.3,-.45]}><mesh><boxGeometry args={[.15,.17,.08]}/><meshStandardMaterial color="#e4e5df"/></mesh><mesh position={[0,0,.05]}><boxGeometry args={[.04,.07,.02]}/><meshStandardMaterial color="#d69e33"/></mesh></group>}
  {covered&&<mesh position={[0,kind==='roof'?2.45:2.15,0]}><boxGeometry args={[1.25,.07,3.1]}/><meshStandardMaterial color="#bda848" metalness={.4} roughness={.7}/></mesh>}
  {(nodes.ventilation||nodes.vacuum)&&<group position={[1.4,.3,1.5]}><mesh rotation-x={Math.PI/2}><cylinderGeometry args={[.25,.25,.45,24]}/><meshStandardMaterial color="#bc963e"/></mesh><mesh><boxGeometry args={[.6,.05,.6]}/><meshStandardMaterial color="#404c51"/></mesh></group>}
  {Object.entries(nodes).filter(([k,v])=>v&&k!=='power_on').map(([k],i)=><Billboard key={k} position={[1.85,1.4+i*.12,-.5]}><Text fontSize={.07} color="#227c52">✓ {({locked:'잠금',isolated:'격리',drained:'배출·냉각',verified:'검증 완료',permit:'작업허가',elcb:'누전 보호',repaired:'수리 완료',sling_safe:'줄걸이 교체',tool_safe:'전용 공구',lifeline:'안전대 연결',ventilation:'환기',vacuum:'방폭 집진',heater_safe:'난방설비 교체',fuel_removed:'인화물 격리',stopped:'작업 중지',guard:'방호덮개',restraint:'전도 방지',exclusion:'출입통제',walkway:'안전통로'})[k]??'안전 조치'}</Text></Billboard>)}
 </group>
}

function SafetyRod({a,b,r=.02,color='#737f83'}){
 const transform=useMemo(()=>{const start=new Vector3(...a),end=new Vector3(...b),delta=end.clone().sub(start);return {p:start.add(end).multiplyScalar(.5),q:new Quaternion().setFromUnitVectors(new Vector3(0,1,0),delta.clone().normalize()),length:delta.length()}},[a.join(),b.join()])
 return <mesh position={transform.p} quaternion={transform.q}><cylinderGeometry args={[r,r,transform.length,10]}/><meshStandardMaterial color={color} metalness={.45} roughness={.5}/></mesh>
}
