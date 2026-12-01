import { Euler, Quaternion, Vector3 } from 'three'
import { reachHand } from './carryMotion.js'
export const STACK = {start:10.5,contact:11.34,land:12.5,settle:14.3}
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
const random=(i,k)=>{const n=Math.sin(i*127.1+k*311.7)*43758.5453;return n-Math.floor(n)}
export const STACK_BOXES=Array.from({length:54},(_,i)=>{
 const level=Math.floor(i/9),row=Math.floor(i%9/3),col=i%3
 return {i,level,pos:[-.36+row*.36+.035*level**1.4,.285+level*.32,-.36+col*.36+.01*level],rotation:[0,Math.PI/60*(level%2),-Math.PI/150*level]}
})
export function stackAngleAt(t){return Math.PI/2*clamp((t-STACK.start)/(STACK.land-STACK.start))**2}
function extent(q){
 const half=new Vector3(.175,.16,.175),x=new Vector3(1,0,0).applyQuaternion(q),y=new Vector3(0,1,0).applyQuaternion(q),z=new Vector3(0,0,1).applyQuaternion(q)
 return Math.abs(x.y)*half.x+Math.abs(y.y)*half.y+Math.abs(z.y)*half.z
}
export function stackBoxAt(box,t){
 const original=new Quaternion().setFromEuler(new Euler(...box.rotation))
 // The nine bottom cartons stay on the pallet; only the unstable upper load falls.
 if(box.level===0)return {position:new Vector3(...box.pos),quaternion:original,scatter:0,stationary:true}
 const q=new Quaternion().setFromEuler(new Euler(stackAngleAt(t),0,0)).multiply(original)
 const p=new Vector3(...box.pos).sub(new Vector3(0,.125,.54)).applyAxisAngle(new Vector3(1,0,0),stackAngleAt(t)).add(new Vector3(0,.125,.54))
 const dt=Math.max(0,t-STACK.land),scatter=smooth(dt/1.8)
 if(dt>0){
  const angle=random(box.i,1)*Math.PI*2,speed=.5+random(box.i,2)*1.6
  const vx=Math.cos(angle)*speed,vz=Math.sin(angle)*speed+.25
  const vy=.15+random(box.i,3)*.65
  const initialY=p.y,flight=(vy+Math.sqrt(vy*vy+19.6*Math.max(0,initialY-.18)))/9.8
  const drift=Math.min(dt,flight)+(1-Math.exp(-3*Math.max(0,dt-flight)))/3
  p.x+=vx*drift;p.z+=vz*drift
  // Independent tumbling, one small bounce and frictional settling. No grid targets.
  const rest=new Quaternion().setFromEuler(new Euler(box.i%3===0?Math.PI/2:0,random(box.i,4)*Math.PI*2,box.i%4===0?Math.PI/2:0))
  const spin=new Quaternion().setFromEuler(new Euler((random(box.i,5)-.5)*dt*4,(random(box.i,6)-.5)*dt*5,0))
  q.multiply(spin).slerp(rest,smooth((dt-flight)/.55))
  const floor=extent(q)+.008
  if(dt<flight)p.y=Math.max(floor,initialY+vy*dt-4.9*dt*dt)
  else {const after=dt-flight,bounce=.10+random(box.i,7)*.18;p.y=floor+Math.max(0,bounce*Math.sin(Math.min(1,after/.45)*Math.PI))}
 }
 p.y=Math.max(p.y,extent(q)+.008)
 return {position:p,quaternion:q,scatter,stationary:false}
}
export function stackVictimAt(t){
 const push=smooth((t-STACK.contact)/.65),fall=smooth((t-STACK.contact-.08)/1.13)
 return {x:0,y:0,z:-.55*push || 0,rx:-Math.PI/2*fall || 0,rz:0,fall}
}
export function applyStackVictimPose(bones,root,t){
 const brace=smooth((t-10.9)/.6),fall=stackVictimAt(t).fall
 bones.Spine?.rotateX(.12*brace)
 bones.Head?.rotateX(.12*fall)
 bones.LeftUpLeg?.rotateX(-.28*fall);bones.RightUpLeg?.rotateX(-.16*fall)
 bones.LeftLeg?.rotateX(.62*fall);bones.RightLeg?.rotateX(.42*fall)
 for(const [side,sign] of [['Left',1],['Right',-1]]) {
  const hand=bones[side+'Hand'],target=root.localToWorld(new Vector3(sign*.24,1.25+.12*(1-fall),.24))
  const start=hand.getWorldPosition(new Vector3())
  reachHand(bones,side,start.lerp(target,brace),1,root.localToWorld(new Vector3(sign*.4,1.05,.16)))
 }
}
export function stackBodyCapsules(bones){
 return [['Hips','Spine2',.21],['Spine2','Neck',.20],['Neck','Head',.18],['LeftArm','LeftForeArm',.095],['RightArm','RightForeArm',.095],['LeftForeArm','LeftHand',.075],['RightForeArm','RightHand',.075],['LeftUpLeg','LeftLeg',.14],['RightUpLeg','RightLeg',.14],['LeftLeg','LeftFoot',.12],['RightLeg','RightFoot',.12]].map(([a,b,r])=>[bones[a].getWorldPosition(new Vector3()),bones[b].getWorldPosition(new Vector3()),r])
}
// Separate an oriented carton from the actual animated body. Falling cartons may
// rest on the torso/limbs, but their volume cannot pass through the worker.
export function separateStackBox(state,capsules,frame){
 if(state.stationary || state.scatter===0 || !capsules?.length)return state
 const q=state.quaternion,inv=q.clone().invert(),p=state.position
 for(let pass=0;pass<5;pass++)for(const [wa,wb,r] of capsules){
  const a=frame.worldToLocal(wa.clone()),b=frame.worldToLocal(wb.clone())
  for(let k=0;k<=6;k++){
   const center=a.clone().lerp(b,k/6),local=center.clone().sub(p).applyQuaternion(inv)
   const closest=local.clone().clamp(new Vector3(-.175,-.16,-.175),new Vector3(.175,.16,.175))
   const delta=local.clone().sub(closest),distance=delta.length()
   if(distance>=r+.008)continue
   if(state.scatter>0 && p.y>center.y){p.y=Math.max(p.y,center.y+r+extent(q)+.008);continue}
   if(distance>.00001)p.addScaledVector(delta.applyQuaternion(q).normalize(),-(r+.008-distance))
   else p.z+=.08
  }
 }
 p.y=Math.max(p.y,extent(q)+.008)
 return state
}

// Keep the unbroken load rigid: until ground impact, move the whole worker in
// the load's direction instead of moving individual boxes around their body.
export function clearStackWorker(root,bones,frame,t){
 if(t<STACK.contact || t>=STACK.land)return
 for(let pass=0;pass<3;pass++){
  root.updateWorldMatrix(true,true)
  const capsules=stackBodyCapsules(bones)
  let shift=0
  for(const box of STACK_BOXES){
   const state=stackBoxAt(box,t),inv=state.quaternion.clone().invert(),direction=new Vector3(0,0,1).applyQuaternion(inv)
   for(const [wa,wb,r] of capsules){
    const a=frame.worldToLocal(wa.clone()),b=frame.worldToLocal(wb.clone())
    for(let k=0;k<=6;k++){
     const p=a.clone().lerp(b,k/6).sub(state.position).applyQuaternion(inv)
     const half=new Vector3(.175+r+.008,.16+r+.008,.175+r+.008)
     if(Math.abs(p.x)>=half.x || Math.abs(p.y)>=half.y || Math.abs(p.z)>=half.z)continue
     let exit=Infinity
     for(const axis of ['x','y','z'])if(Math.abs(direction[axis])>.0001)exit=Math.min(exit,((direction[axis]>0?half[axis]:-half[axis])-p[axis])/direction[axis])
     shift=Math.max(shift,exit+.003)
    }
   }
  }
  if(shift<.0001)break
  root.position.z-=shift
 }
 root.updateWorldMatrix(true,true)
}
