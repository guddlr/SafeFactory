import {useEffect, useLayoutEffect, useMemo, useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {useGLTF} from '@react-three/drei'
import {addMachining} from './machining.js'
import {CanvasTexture, Color, Object3D, Matrix4} from 'three'
import {refineSurfaces} from './visualMaterials.js'
import {BELT_SPEED as SPEED, driveBelt} from './sortingLine.js'
import {MapObject} from './Scene3D.jsx'
import RealWorker from './RealWorker.jsx'
import {caughtHands,TUG_START,TUG_LOOP} from './caughtMotion.js'
const WORKER={model:'characters/worker.glb',pos:[0,0,0],yaw:0,nodes:{helmet:true,hair:false}}
// 벨트 위 이물질 흐름: 꼬리 쪽 투입 슈트 밑에서 나와 벨트를 따라 이동하고, 머리 풀리 끝에서 아래 스크랩 통으로 떨어진다.
// 다시 처음으로 돌아가는 순간은 슈트 안·통 안이라 보이지 않는다(순간이동 없음).
// 조각은 공장 바닥에서 실제로 섞여 들어오는 것들: 목재 자투리, 구겨진 골판지 조각, 잘린 PP 밴드, 얇은 철판 자투리
const BELT_TOP=.803,TAIL=-1.42,HEAD=1.54,BIN=[1.68,0,-.02],BIN_FLOOR=.082
const RUN=HEAD-TAIL,FALL=Math.sqrt(2*(BELT_TOP-BIN_FLOOR)/9.81),LOOP=RUN+FALL*SPEED+.9 // 통 안에 머무는 시간 포함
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
 const y=Math.max(BIN_FLOOR+half,BELT_TOP+half-4.905*ft*ft)
 return {p:[HEAD+SPEED*ft,y,d.z*(1-.4*k)],r:[.6*k*(i%2?1:-1),.4*i,-1.4*k]}
}
// Store each fold and chipped end relative to its moving piece. All pieces
// share two instanced draws (dry scrap and steel), including the bin contents.
function scrapParts(d){
 const [w,h,l]=d.size
 const parts=[]
 function part(size,offset=[0,0,0],rotation=[0,0,0],color=d.color){
  const obj=new Object3D()
  obj.position.fromArray(offset);obj.rotation.set(...rotation)
  obj.scale.fromArray(size);obj.updateMatrix()
  parts.push({matrix:obj.matrix,color:new Color(color)})
 }
 if(d.kind==='card'){
  part([w,.006,l],[0,-.004,0],[0,0,.12])
  part([w*.5,.005,l*.9],[w*.28,.012,0],[0,0,-.7])
  part([.004,.006,l*.95],[-w*.1,0,0],[0,0,0],'#8c7350')
 }else if(d.kind==='wood'){
  part([w,h,l])
  part([w*.18,h*.98,l*.9],[w*.42,0,0],[0,.5,0],'#c9a675')
 }else part(d.size)
 return parts
}

function scrapLayout(){
 const items=[...DEBRIS,...DEBRIS.slice(0,5),{kind:'wood',size:[.16,.035,.06],color:'#86745a'}]
 const counts=[0,0]
 const groups=items.map((d,i)=>{
  const batch=d.kind==='plate'?1:0
  const parts=scrapParts(d)
  for(const part of parts)part.index=counts[batch]++
  const pose=new Object3D()
  if(i>=DEBRIS.length){
   const j=i-DEBRIS.length
   pose.position.set(BIN[0]-.12+j*.06,BIN_FLOOR+.016+.01*j,BIN[2]+(j%2?.06:-.07))
   pose.rotation.set(0,j*.9,.2*j)
  }
  return {pose,batch,parts}
 })
 return {groups,counts,matrix:new Matrix4()}
}

// Combine floor occlusion into one unlit layer. No extra shadow camera or
// raycast targets, and the worker/removed guard footprints follow game state.
function contactMap(steppedAway,removed) {
 const canvas=document.createElement('canvas')
 canvas.width=1024;canvas.height=512
 const ctx=canvas.getContext('2d')
 ctx.scale(200,200);ctx.translate(2.26,.63)
 function contact(x,z,w,d,opacity){
  ctx.save();ctx.translate(x,z);ctx.scale(w,d)
  const g=ctx.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,'rgba(15,21,26,'+opacity+')')
  g.addColorStop(.48,'rgba(15,21,26,'+opacity*.5+')')
  g.addColorStop(1,'rgba(15,21,26,0)')
  ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore()
 }
 contact(0,0,2.12,.61,.38)
 for(const x of [-1.3,0,1.3])for(const z of [-.28,.28]){
  contact(x,z,.23,.17,.37);contact(x,z,.07,.045,.85)
 }
 contact(1.68,-.02,.44,.39,.7)
 for(const x of [1.5,1.86])for(const z of [-.17,.13])contact(x,z,.06,.045,.9)
 if(removed)contact(-.3,1.13,.36,.16,.68)
 if(!steppedAway){
  contact(1.04,.71,.47,.34,.52)
  contact(.86,.73,.135,.23,.65)
  contact(1.17,.65,.135,.23,.65)
 }
 return new CanvasTexture(canvas)
}

function Station({steppedAway,removed}){
 const {scene}=useGLTF('/models/props/sorting_station.glb')
 const station=useMemo(()=>{
  const clone=refineSurfaces(scene.clone(true))
  // Materials span both ends of the line. Keep collision limited to the cart,
  // as the hopper sits inside the conveyor's existing footprint.
  clone.userData.collisionBoxes=[{min:[1.44,0,-.23],max:[1.98,.46,.19]}]
  clone.traverse(o=>{if(o.isMesh)o.receiveShadow=o.castShadow=true})
  return addMachining(clone,'sorting_station')
 },[scene])
 const map=useMemo(()=>contactMap(steppedAway,removed),[steppedAway,removed])
 useEffect(()=>()=>map.dispose(),[map])
 return <>
  <primitive object={station} />
  <mesh position={[.30,.007,.65]} rotation-x={-Math.PI/2} renderOrder={2} raycast={()=>null} userData={{noCollide:true}}>
   <planeGeometry args={[5.12,2.56]}/>
   <meshBasicMaterial map={map} transparent depthWrite={false} toneMapped={false}/>
  </mesh>
 </>
}

export function ConveyorScrap({clock,transport,steppedAway=false,removed=true}){
 const root=useRef(),drive=useRef()
 useLayoutEffect(()=>{
  const belt=root.current.parent.getObjectByName('conveyor_detail_belt_green')
  if(!belt)return
  drive.current=driveBelt(belt)
  return ()=>{drive.current.dispose();drive.current=null}
 },[])
 const batches=useRef([])
 const {groups,counts,matrix}=useMemo(scrapLayout,[])
 useLayoutEffect(()=>{
  for(const {parts,batch} of groups){
   const mesh=batches.current[batch]
   for(const part of parts)mesh.setColorAt(part.index,part.color)
   mesh.instanceColor.needsUpdate=true
  }
 },[groups])
 useFrame(()=>{
  const t=clock(),belt=transport ? transport.current : Math.min(t,13)
  drive.current?.at(belt)
  const s=caughtHands('H-CAUGHT-01',t),k=s.tug||0
  for(let i=0;i<groups.length;i++){
   const {pose,batch,parts}=groups[i]
   if(i<DEBRIS.length){
    const {p,r}=debrisAt(i,belt)
    pose.position.fromArray(p);pose.rotation.set(...r)
   }else if(i===groups.length-1){
    pose.position.set(1.42-.25*k+.015*s.caught,.82+.35*k-.03*s.caught,.32+.2*k)
    pose.rotation.set(0,.25+3*k*Math.sin(t*23),-6*k)
   }
   pose.updateMatrix()
   for(const part of parts)batches.current[batch].setMatrixAt(part.index,matrix.multiplyMatrices(pose.matrix,part.matrix))
  }
  for(const mesh of batches.current)mesh.instanceMatrix.needsUpdate=true
 })
 return <group ref={root}>
  <Station steppedAway={steppedAway} removed={removed}/>
  {counts.map((count,i)=><instancedMesh key={i} ref={o=>{batches.current[i]=o}} args={[null,null,count]}
    frustumCulled={false} userData={{noCollide:true}} receiveShadow>
   <boxGeometry/>
   <meshStandardMaterial metalness={i ? .8 : 0} roughness={i ? .35 : .88}/>
  </instancedMesh>)}
 </group>
}
export default function CaughtWorkplace({spec,nodes={},workStopped,...props}){
 const frame=useRef(),root=useRef(),time=useRef(0),transport=useRef(0)
 // The worker repeats a tug. Material transport never rewinds with the pose.
 useFrame((_,dt)=>{
  if(workStopped||nodes.power_on===false||nodes.isolated)return
  const step=Math.min(dt,.1)
  transport.current+=step
  time.current+=step
  if(time.current>=TUG_START+TUG_LOOP)time.current-=TUG_LOOP
 },-1)
 return <group ref={frame} position={spec.pos} rotation-y={spec.yaw*Math.PI/180}>
  <MapObject {...props} attach={[]} spec={{...spec,id:undefined,pos:[0,0,0],yaw:0,attach:[],conveyorLine:undefined}} nodes={nodes}/>
  <ConveyorScrap clock={()=>time.current} transport={transport} steppedAway={!!workStopped} removed={!!nodes.guard_removed}/>
  <group position={workStopped?[2.2,0,1.8]:[1.2,0,.72]} rotation-y={Math.PI} onClick={props.onWitness?e=>{e.stopPropagation();props.onWitness()}:undefined}><group ref={root}><RealWorker spec={WORKER} frozen standing={!!workStopped} detailed={props.detailed} cinePose={workStopped?undefined:{hazardId:spec.id,clock:()=>time.current,root,workFrame:frame,floor:spec.pos[1]}}/></group></group>
 </group>
}
