import {useEffect,useMemo,useRef} from 'react'
import {Vector3,Quaternion,Euler,Shape,ShapeGeometry} from 'three'
import {useFrame} from '@react-three/fiber'
import {Text,Billboard} from '@react-three/drei'
import RealWorker from './RealWorker.jsx'
import {buildCaseMachine,setMachinePower} from './caseMachines.js'
import {caseMotionAt,caseWorkTime,updateCaseMachine,CASE_HIT,STOVE_CAN_LAND,toolRelease} from './caseWorkMotion.js'
import VolumeFire, { igniteAt } from './VolumeFire.jsx'
import {ELECTRIC_EFFECT,electricEffectAt} from './electricEffect.js'
import {GRATING_SAFE_STAND} from './gratingLayout.js'
import RoofSafety from './RoofSafety.jsx'
import GratingSafety from './GratingSafety.jsx'
import SiloSafety from './SiloSafety.jsx'
import VentBlower from './VentBlower.jsx'
import {ChainBarrier,FloorTape,SignStand,WebSling,DiscardedRope,CoilRestraint} from './SafetyZone.jsx'
import {createStoveStream,updateStoveStream,setStoveHeaterState} from './stoveDetails.js'
import {ROOF_SAFE_STAND} from './roofSafety.js'
// 쏟아진 신너 웅덩이: 둥근 원이 아니라 가장자리가 울퉁불퉁하고, 작업자 쪽(-y → 월드 +z)으로 갈래져 흘러간 모양
const PUDDLE_GEOMETRY=(()=>{
 const blob=(cx,cy,r,seed,fingers=[],n=96)=>{const s=new Shape()
  for(let i=0;i<=n;i++){const a=i/n*Math.PI*2
   let k=r*(1+.2*Math.sin(3*a+seed)+.12*Math.sin(5*a+seed*2.1)+.07*Math.sin(11*a+seed*.7)+.04*Math.sin(17*a+seed*3))
   for(const [dir,len,width] of fingers){const d=Math.atan2(Math.sin(a-dir),Math.cos(a-dir));k+=r*len*Math.exp(-d*d/width)}
   const x=cx+Math.cos(a)*k,y=cy+Math.sin(a)*k;i?s.lineTo(x,y):s.moveTo(x,y)}
  return s}
 return new ShapeGeometry([blob(0,0,.8,.4,[[-Math.PI/2-.35,.9,.05],[-Math.PI/2+.4,.6,.035],[.5,.3,.06]]),blob(.62,-1.55,.12,2),blob(-.45,-1.25,.09,4),blob(.1,.95,.07,1.3)])
})()
// 신너 작업 옆 용접공: 작업대 앞쪽에 당겨 놓은 강판(윗면 0.90 m) 위 이음매를 용접한다. 토치는 손바닥으로 감싸 쥐고, 왼손은 강판을 눌러 잡는다
const WELDER={model:'characters/worker_weld.glb',pos:[0,0,.32],yaw:180,nodes:{helmet:true,hair:false},anim:'weld',task:'welding_seam',weld:{seamX:.1,seamTravel:.05,seamY:.91,seamZ:-.2,direction:[-.08,-.06,-.995],thumbGrip:true,lean:.56,leftFlat:[-.2,.918,-.05],leftSlope:.4}}
const WORKER={model:'characters/worker.glb',pos:[0,0,0],yaw:0,nodes:{helmet:true,hair:false},anim:'inspect'}
export default function CaseWorkplace({spec,nodes=spec.state??{},clock:externalClock,cinematic=false,onSelect,onHover,onWitness,safetyChecks,ring,showLabel,workStopped=false,detailed=true}){
 const frame=useRef(),actor=useRef(),time=useRef(0),flow=useRef(),spark=useRef(),light=useRef(),stream=useRef(),puddle=useRef()
 const safetyAttachment=useRef(),rigging=useRef(),coilRestraint=useRef()
 const fillingStream=useRef()
 const streamGeometry=useMemo(createStoveStream,[])
 const model=useMemo(()=>buildCaseMachine(spec.program),[spec.program])
 const stopped=workStopped||nodes.power_on===false||nodes.stopped||nodes.isolated||nodes.fuel_removed||nodes.heater_safe
 const clock=()=>externalClock?externalClock():caseWorkTime(spec.program,time.current)
 // 전원을 차단(또는 격리·잠금)하면 설비 화면과 표시등이 꺼진다
 const powered=!(nodes.power_on===false||nodes.isolated||nodes.locked)
 useEffect(()=>setMachinePower(model,powered),[model,powered])
 const cinePose=useMemo(()=>({program:spec.program,clock,root:actor,workFrame:frame,floor:spec.pos[1]}),[spec.program,externalClock,stopped])
 useFrame((_,dt)=>{
  // Hold the work motion while the player talks to this worker, so the dialogue camera keeps them in frame.
  let talking=false;actor.current?.traverse(o=>{if(o.userData.talking)talking=true})
  if(!externalClock&&!stopped&&!talking)time.current+=Math.min(dt,.1)
  const t=clock(),s=updateCaseMachine(model,spec.program,t)
  if(spec.program==='stove')setStoveHeaterState(model,!cinematic&&nodes.heater_safe)
  if(workStopped&&!cinematic&&model.userData.parts.tool)model.userData.parts.tool.visible=false
  if(!cinematic&&safetyChecks?.lower&&model.userData.parts?.load){model.userData.parts.load.position.set(0,.58,0);model.userData.parts.load.rotation.set(0,0,0);if(model.userData.parts.slings)model.userData.parts.slings.visible=false}
  const parts=model.userData.parts
  if(parts.thinner)parts.thinner.visible=!!cinematic
  if(!cinematic&&nodes.sling_safe&&parts.slings)parts.slings.visible=false
  if(rigging.current&&parts.load){rigging.current.position.copy(parts.load.position);const wire=rigging.current.getObjectByName('hoist_wire');if(wire)wire.scale.y=Math.max(.01,3.04-(parts.load.position.y+1.56))}
  if(coilRestraint.current&&parts.car)coilRestraint.current.position.z=parts.car.position.z
  if(actor.current){actor.current.position.set(...s.position);actor.current.rotation.set(...s.rotation)}
  if(flow.current){
   const leak=cinematic&&t>=CASE_HIT,working=['washer','silo','stove','filling'].includes(spec.program)
   flow.current.visible=!!s.flow&&(leak||working&&!stopped)
   if(fillingStream.current)fillingStream.current.visible=spec.program==='filling'&&!!s.flow&&!stopped&&!leak
   if(spec.program==='filling'&&!leak)flow.current.visible=false
   // 난로: 신너는 방울이 아니라 통 주둥이에서 난로 위까지 한 줄기로 이어져 떨어진다
   if(stream.current){const on=spec.program==='stove'&&flow.current.visible
    stream.current.visible=on;flow.current.visible=flow.current.visible&&spec.program!=='stove'
    if(on)updateStoveStream(streamGeometry,s,t)}
   flow.current.children.forEach((m,i)=>{const age=(t*1.3+i*.071)%1,a=i*2.399
    const source=spec.program==='washer'?new Vector3(0,.045,-.52).applyEuler(new Euler(...s.toolRotation)).add(new Vector3(...s.tool)).toArray():spec.program==='co2bank'?[0,1.5,.22]:spec.program==='condensate'?[0,.85,.5]:spec.program==='filling'?[0,1.45,.02]:s.tool
    m.position.set(source[0]+Math.sin(a)*age*.3,source[1]-(spec.program==='silo'?-.2:1)*age*.6,source[2]+(leak?1:-1)*age*.7)
    m.scale.setScalar(spec.program==='co2bank'?1+age*4:1)
   })
  }
  // 난로: 떨어진 통에서 쏟아진 신너가 바닥에 웅덩이로 퍼지며 작업자 쪽으로 흘러간다
  if(puddle.current){const spill=spec.program==='stove'&&cinematic?Math.max(0,t-toolRelease('stove')-.42):0,u=1-Math.pow(1-Math.min(1,spill/1.4),2)
   puddle.current.visible=spill>0
   if(spill>0){puddle.current.position.set(STOVE_CAN_LAND[0]-.08*u,.004,STOVE_CAN_LAND[2]+.14+.3*u);puddle.current.scale.set(.08+.45*u,.1+.75*u,1)}}
  const electric=cinematic&&['welder','washer'].includes(spec.program)?electricEffectAt(t-CASE_HIT):0
  if(spark.current){spark.current.visible=electric>0;spark.current.position.set(...s.tool);spark.current.rotation.z=t*4}
  if(light.current){light.current.intensity=electric*ELECTRIC_EFFECT.intensity;light.current.position.set(...s.tool)}
 },-1)
 const fire=cinematic&&['silo','stove','solvent'].includes(spec.program)
 return <group ref={frame} position={spec.pos} rotation-y={spec.yaw*Math.PI/180} onClick={onSelect?e=>{e.stopPropagation();onSelect()}:undefined} onPointerOver={onSelect?e=>{e.stopPropagation();onHover?.(true)}:undefined} onPointerOut={onSelect?()=>onHover?.(false):undefined}>
  <primitive object={model}/>
  {spec.program==='filling'&&<mesh ref={fillingStream} position={[0,1.415,.02]} visible={false}><cylinderGeometry args={[.006,.006,.07,10]}/><meshStandardMaterial color="#c5e1e8" transparent opacity={.65} roughness={.1}/></mesh>}
  {spec.program==='solvent'&&<group position={[1.7,0,-.6]}><RealWorker spec={WELDER} frozen detailed={detailed}/></group>}
  {workStopped&&!cinematic?<group position={spec.program==='roof'?ROOF_SAFE_STAND:spec.program==='grating'?GRATING_SAFE_STAND:[-2.5,0,2]} onClick={onWitness?e=>{e.stopPropagation();onWitness()}:undefined}><RealWorker spec={WORKER} nodes={{...WORKER.nodes,harness:['roof','grating'].includes(spec.program)&&!!nodes.lifeline}} safetyAttachment={safetyAttachment} frozen standing detailed={detailed}/></group>:<group ref={actor} onClick={onWitness?e=>{e.stopPropagation();onWitness()}:undefined}><RealWorker spec={WORKER} nodes={{...WORKER.nodes,harness:spec.program==='roof'&&!!nodes.lifeline}} safetyAttachment={safetyAttachment} frozen cinePose={cinePose} detailed={detailed}/></group>}
  {!cinematic&&spec.program==='roof'&&<RoofSafety walkway={nodes.walkway} lifeline={nodes.lifeline} attachment={safetyAttachment}/>}
  {!cinematic&&spec.program==='grating'&&<GratingSafety walkway={nodes.walkway} lifeline={nodes.lifeline} attachment={safetyAttachment}/>}
  <group ref={flow}>{Array.from({length:32},(_,i)=><mesh key={i}><sphereGeometry args={[spec.program==='co2bank'?.035:.012,5,5]}/><meshStandardMaterial color={spec.program==='silo'?'#c6b89d':'#c5e1e8'} transparent opacity={.25} depthWrite={false}/></mesh>)}</group>
  {/* 기기마다 불이 나는 모양·크기:
      용제(s07): 작업대 위 신너 통에 불티가 옮겨붙어 확 타오른다
      분말 사일로(s19): 맨홀 밖으로 화염이 옆으로 뿜어져 나온다
      난로(s20): 난로 위에서 발화한 신너 불이 바닥으로 흘러 작업자 쪽으로 번진다 */}
  {fire&&spec.program==='solvent'&&<VolumeFire position={[0,.9,.1]} size={.75} clock={clock} levelAt={igniteAt(CASE_HIT,1.2)}/>}
  {fire&&spec.program==='silo'&&<VolumeFire position={[0,1.3,.5]} tilt={[Math.PI/2,0,0]} size={.95} clock={clock} levelAt={igniteAt(CASE_HIT,.35)}/>}
  {fire&&spec.program==='stove'&&<>
   <VolumeFire position={[0,.86,0]} size={.5} clock={clock} levelAt={igniteAt(CASE_HIT,.5)}/>
   {/* 난로 옆으로 흘러내린 신너 → 떨어진 통 → 바닥 웅덩이를 따라 작업자 쪽으로 차례로 번진다 */}
   <VolumeFire position={[0,0,.42]} size={.5} clock={clock} levelAt={igniteAt(CASE_HIT+.6,.6)} light={false}/>
   <VolumeFire position={[.12,0,.88]} size={.55} clock={clock} levelAt={igniteAt(12.35,.5)} light={false}/>
   <VolumeFire position={[.05,0,1.2]} size={.5} clock={clock} levelAt={igniteAt(12.75,.6)} light={false} smoke={false}/>
   <VolumeFire position={[-.05,0,1.5]} size={.42} clock={clock} levelAt={igniteAt(13.15,.6)} light={false} smoke={false}/>
  </>}
  <mesh ref={stream} geometry={streamGeometry} visible={false}><meshStandardMaterial color="#e3d6ad" roughness={.05} metalness={.1} transparent opacity={.8} depthWrite={false}/></mesh>
  <mesh ref={puddle} visible={false} rotation-x={-Math.PI/2}><primitive object={PUDDLE_GEOMETRY} attach="geometry"/><meshStandardMaterial color="#3b3222" roughness={.04} metalness={.25} transparent opacity={.72} depthWrite={false} polygonOffset polygonOffsetFactor={-2}/></mesh>
  <pointLight ref={light} color={ELECTRIC_EFFECT.lightColor} intensity={0} distance={3}/>
  <group ref={spark}>{Array.from({length:12},(_,i)=><mesh key={i} rotation-z={i*Math.PI/6} position={[Math.sin(i)*.05,Math.cos(i)*.05,0]}><boxGeometry args={[.007,.1,.007]}/><meshBasicMaterial color={ELECTRIC_EFFECT.lightColor} toneMapped={false}/></mesh>)}</group>
  {!cinematic&&<SafetyHardware kind={spec.program} nodes={nodes} checks={safetyChecks}/>}
  {/* 교체한 인증 벨트 슬링: 인양물 네 귀퉁이 → 마스터링 → 훅 (인양물을 따라감) */}
  {!cinematic&&spec.program==='hoist'&&nodes.sling_safe&&<group ref={rigging}><HoistRigging/></group>}
  {!cinematic&&spec.program==='coil'&&nodes.restraint&&<group ref={coilRestraint}><CoilRestraint/></group>}
  {ring&&<mesh rotation-x={-Math.PI/2} position={[0,.02,0]}><ringGeometry args={[2.2,2.25,48]}/><meshBasicMaterial color={ring}/></mesh>}
  {(showLabel||stopped)&&<Billboard position={[0,['grating','roof'].includes(spec.program)?4.35:2.5,-.5]}><Text fontSize={.13} maxWidth={2.5} color="#20352d" outlineColor="white" outlineWidth={.012}>{stopped?'작업 중지':spec.name}</Text></Billboard>}
 </group>
}
function SafetyHardware({kind,nodes,checks}){
 const guarded=nodes.exclusion,covered=nodes.walkway
 return <group>
  {kind==='silo'&&<SiloSafety permit={nodes.permit} vacuum={nodes.vacuum}/>}
  {/* 인양물 하부: 낙하 범위 사방을 스탠션·체인으로 막고 입구 쪽에 표지 */}
  {guarded&&kind==='hoist'&&<ChainBarrier rect={[-1.5,1.6,-.9,1.35]} sign={{position:[.6,0,1.62],title:'출입금지',lines:['인양물 하부','접근 금지']}}/>}
  {/* 코일 장착: 전도 반경을 바닥 위험 테이프로 표시하고 경고 표지판을 세움 */}
  {guarded&&kind==='coil'&&<><FloorTape rect={[-1.05,1.05,-1.15,1.5]}/><SignStand position={[1.55,0,1.85]} rotation={.35} title="경 고" lines={['코일 전도 위험','작업 반경 내 출입금지']} width={.56}/></>}
  {guarded&&!['hoist','coil'].includes(kind)&&<ChainBarrier rect={[-1.3,1.3,-.8,1.2]}/>}
  {nodes.locked&&<group position={[1.85,.96,-.42]}><mesh><boxGeometry args={[.07,.08,.035]}/><meshStandardMaterial color="#c83529"/></mesh><mesh position={[0,.055,0]}><torusGeometry args={[.025,.007,8,16,Math.PI]}/><meshStandardMaterial color="#aeb7bb" metalness={.8} roughness={.3}/></mesh></group>}
  {nodes.guard&&<group position={[0,kind==='roller'?1.3:1.35,.48]}><mesh><boxGeometry args={[1.65,.75,.025]}/><meshStandardMaterial color={kind==='solvent'?'#455b48':'#a9c8ce'} transparent opacity={kind==='solvent'?.95:.4}/></mesh>{[-.83,.83].map(x=><SafetyRod key={x} a={[x,-.65,0]} b={[x,.4,0]} r={.025}/>)}</group>}
  {/* 내린 뒤 풀어 놓은 PP 로프: 교체 전엔 인양물 위에, 교체 후엔 밖으로 빼 사용 금지 꼬리표 */}
  {kind==='hoist'&&checks?.lower&&!nodes.sling_safe&&[0,1,2].map(index=><mesh key={index} position={[.35,.62+index*.015,.25]} rotation-x={Math.PI/2}><torusGeometry args={[.12+index*.025,.009,8,28]}/><meshStandardMaterial color="#ae936b" roughness={.8}/></mesh>)}
  {kind==='hoist'&&nodes.sling_safe&&<DiscardedRope position={[-2.1,0,1.6]}/>}
  {nodes.lifeline&&!['roof','grating'].includes(kind)&&<><SafetyRod a={[-1.7,4,-1.5]} b={[1.7,4,-1.5]} r={.014}/><SafetyRod a={[-.5,4,-1.5]} b={[-.5,3.6,.25]} r={.012} color="#d2b33c"/></>}
  {kind==='grating'&&!covered&&<group userData={{noCollide:true}}>{[-1,1].map(side=><group key={side}><mesh position={[side*.61,2.125,0]}><boxGeometry args={[.018,.008,1.82]}/><meshBasicMaterial color="#ff9b31"/></mesh><mesh position={[0,2.125,side*.91]}><boxGeometry args={[1.24,.008,.018]}/><meshBasicMaterial color="#ff9b31"/></mesh></group>)}</group>}
  {nodes.tool_safe&&<group position={[.4,1.17,.23]}><mesh><boxGeometry args={[.30,.15,.15]}/><meshStandardMaterial color="#436e83"/></mesh><SafetyRod a={[.4,0,0]} b={[.4,0,-.22]} r={.025}/></group>}
  {nodes.elcb&&<group position={[1.85,1.3,-.45]}><mesh><boxGeometry args={[.15,.17,.08]}/><meshStandardMaterial color="#e4e5df"/></mesh><mesh position={[0,0,.05]}><boxGeometry args={[.04,.07,.02]}/><meshStandardMaterial color="#d69e33"/></mesh></group>}
  {covered&&!['roof','grating'].includes(kind)&&<mesh position={[0,2.15,0]}><boxGeometry args={[1.25,.07,3.1]}/><meshStandardMaterial color="#bda848" metalness={.4} roughness={.7}/></mesh>}
  {/* 이동식 송풍기 + 자바라 덕트. 아르곤 배관(s13): 배관 입구 안쪽으로 급기 / CO₂ 용기실(s24): 바닥에 고인 CO₂ 를 배기 */}
  {kind==='argon'&&nodes.ventilation&&<VentBlower position={[1.75,0,2.0]} path={[[1.25,.16,1.55],[.7,.16,1.15],[.4,.22,.8],[.3,.32,.3]]} mode="supply"/>}
  {kind==='co2bank'&&nodes.ventilation&&<VentBlower position={[2.3,0,2.7]} path={[[1.85,.16,2.3],[1.4,.16,1.9],[.95,.18,1.45]]} mode="exhaust"/>}
  {!['silo','argon','co2bank'].includes(kind)&&(nodes.ventilation||nodes.vacuum)&&<VentBlower position={[1.6,0,1.6]} path={[[1.1,.16,1.2],[.6,.3,.7]]} mode="supply"/>}
  {Object.entries(nodes).filter(([k,v])=>v&&k!=='power_on').map(([k],i)=><Billboard key={k} position={[1.85,1.4+i*.12,-.5]}><Text fontSize={.07} color="#227c52">✓ {({locked:'잠금',isolated:'격리',drained:'배출·냉각',verified:'검증 완료',permit:'작업허가',elcb:'누전 보호',repaired:'수리 완료',sling_safe:'줄걸이 교체',tool_safe:'전용 공구',lifeline:'안전대 연결',ventilation:'환기',vacuum:'방폭 집진',heater_safe:'난방설비 교체',fuel_removed:'인화물 격리',stopped:'작업 중지',guard:'방호덮개',restraint:'전도 방지',exclusion:'출입통제',walkway:'안전통로'})[k]??'안전 조치'}</Text></Billboard>)}
 </group>
}

// 인양물 그룹 원점 기준: 귀퉁이 인양점 4곳(±.65, .05, ±.38) → 마스터링(높이 1.25) → 훅 블록, 훅 위로 와이어로프가 드럼까지
function HoistRigging(){
 const ring=[0,1.25,0]
 return <group name="certified_web_slings">
  {[-.65,.65].flatMap(x=>[-.38,.38].map(z=><WebSling key={x+'_'+z} a={[x,.05,z]} b={ring}/>))}
  <mesh position={[0,1.27,0]} rotation-x={Math.PI/2}><torusGeometry args={[.06,.012,8,20]}/><meshStandardMaterial color="#9aa4a8" metalness={.85} roughness={.3}/></mesh>
  <mesh position={[0,1.36,0]}><torusGeometry args={[.045,.016,8,20,Math.PI*1.5]}/><meshStandardMaterial color="#d8b41f" metalness={.4} roughness={.4}/></mesh>
  <mesh position={[0,1.48,0]} castShadow><boxGeometry args={[.2,.16,.1]}/><meshStandardMaterial color="#e0b318" roughness={.5}/></mesh>
  <group name="hoist_wire" position={[0,1.56,0]}>{[-.1,.1].map(z=><mesh key={z} position={[0,.5,z]}><cylinderGeometry args={[.007,.007,1,6]}/><meshStandardMaterial color="#8f989c" metalness={.8} roughness={.35}/></mesh>)}</group>
 </group>
}
function SafetyRod({a,b,r=.02,color='#737f83'}){
 const transform=useMemo(()=>{const start=new Vector3(...a),end=new Vector3(...b),delta=end.clone().sub(start);return {p:start.add(end).multiplyScalar(.5),q:new Quaternion().setFromUnitVectors(new Vector3(0,1,0),delta.clone().normalize()),length:delta.length()}},[a.join(),b.join()])
 return <mesh position={transform.p} quaternion={transform.q}><cylinderGeometry args={[r,r,transform.length,10]}/><meshStandardMaterial color={color} metalness={.45} roughness={.5}/></mesh>
}
