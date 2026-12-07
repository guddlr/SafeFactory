import { Euler, Quaternion, Vector3 } from 'three'
export const STACK = {start:10.5,contact:11.34,land:12.5,settle:14.3}
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
const random=(i,k)=>{const n=Math.sin(i*127.1+k*311.7)*43758.5453;return n-Math.floor(n)}
export const STACK_BOXES=Array.from({length:54},(_,i)=>{
 const level=Math.floor(i/9),row=Math.floor(i%9/3),col=i%3
 return {i,level,pos:[-.36+row*.36+.035*level**1.4,.285+level*.32,-.36+col*.36+.01*level],rotation:[0,Math.PI/60*(level%2),-Math.PI/150*level]}
})
const STACK_PIVOT=new Vector3(.54,.125,0)
export function stackAngleAt(t){return Math.PI/2*clamp((t-STACK.start)/(STACK.land-STACK.start))**2}
function extent(q){
 const half=new Vector3(.175,.16,.175),x=new Vector3(1,0,0).applyQuaternion(q),y=new Vector3(0,1,0).applyQuaternion(q),z=new Vector3(0,0,1).applyQuaternion(q)
 return Math.abs(x.y)*half.x+Math.abs(y.y)*half.y+Math.abs(z.y)*half.z
}
export function stackBoxAt(box,t){
 const original=new Quaternion().setFromEuler(new Euler(...box.rotation))
 // The nine bottom cartons stay on the pallet; only the unstable upper load falls.
 if(box.level===0)return {position:new Vector3(...box.pos),quaternion:original,scatter:0,stationary:true}
 // 적재물은 이미 기울어 있는 쪽(+x, 부딪힌 작업자 쪽)으로 통째로 넘어진다: +x 아래 모서리를 축으로 회전
 const q=new Quaternion().setFromEuler(new Euler(0,0,-stackAngleAt(t))).multiply(original)
 const p=new Vector3(...box.pos).sub(STACK_PIVOT).applyAxisAngle(new Vector3(0,0,1),-stackAngleAt(t)).add(STACK_PIVOT)
 const dt=Math.max(0,t-STACK.land),scatter=smooth(dt/1.8)
 if(dt>0){
  // 넘어지는 방향(+x)으로 쏟아지며 좌우로 조금 퍼진다 → 쓰러진 작업자 위로 더미가 쌓인다
  const angle=(random(box.i,1)-.5)*1.6,speed=.15+random(box.i,2)*.55
  const vx=Math.cos(angle)*speed+.1,vz=Math.sin(angle)*speed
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
// 사고 전: 작업자가 박스 하나를 들고 통로 쪽에서 적재물로 곡선을 그리며 걸어오다가(영상 첫 장면부터 걷는 중)
// 들고 있던 박스로 적재물을 툭 친다. 부딪히는 순간(arrive = STACK.start) 바로 적재물이 기울기 시작하고, 반동으로 몸이 살짝 밀린다.
// 경로(작업자 기준 좌표: +z = 적재물 쪽)는 2차 베지에: 왼쪽 랙과 적재물 사이 통로에서 출발 → 적재물 정면으로 돌아 → 도착(정면을 보며 부딪힘)
export const STACK_CARRY={from:1,arrive:STACK.start,start:[4.95,-1.38],via:[-.4,-1.4],end:[-.45,.1],recoil:.06,center:new Vector3(0,1.12,.32)}
const bezier=(u)=>{const [a,b,c]=[STACK_CARRY.start,STACK_CARRY.via,STACK_CARRY.end],v=1-u;return [v*v*a[0]+2*v*u*b[0]+u*u*c[0],v*v*a[1]+2*v*u*b[1]+u*u*c[1]]}
// 같은 빠르기로 걷도록 길이 표 (u ↔ 걸은 거리)
const PATH=(()=>{const n=96,len=[0];let prev=bezier(0);for(let k=1;k<=n;k++){const p=bezier(k/n);len.push(len[k-1]+Math.hypot(p[0]-prev[0],p[1]-prev[1]));prev=p}return {n,len}})()
export const STACK_PATH_LENGTH=PATH.len[PATH.n]
function pathAt(d){
 const {n,len}=PATH;let k=1;while(k<n&&len[k]<d)k++
 const u=(k-1+Math.max(0,Math.min(1,(d-len[k-1])/(len[k]-len[k-1]||1))))/n
 const p=bezier(u),q=bezier(Math.min(1,u+.01)),r=bezier(Math.max(0,u-.01))
 return {x:p[0],z:p[1],ry:Math.atan2(q[0]-r[0],q[1]-r[1])}
}
export function stackCarryAt(t){
 const C=STACK_CARRY,a=clamp((t-C.from)/(C.arrive-C.from)),d=STACK_PATH_LENGTH*a,p=pathAt(d)
 const recoil=t>C.arrive?C.recoil*Math.sin(Math.PI/2*clamp((t-C.arrive)/.25)):0
 return {walking:t>=C.from&&t<C.arrive,walkDistance:d,x:p.x,approach:p.z-recoil,ry:a>=1?0:p.ry,held:t<STACK.contact}
}
export function stackVictimAt(t){
 const push=smooth((t-STACK.contact)/.65)*.3,fall=smooth((t-STACK.contact-.08)/1.13),c=stackCarryAt(t)
 return {x:c.x,y:0,z:(-push || 0)+c.approach,rx:-Math.PI/2*fall || 0,ry:c.ry,rz:0,fall}
}
// 들고 있던 박스 (적재물 좌표): 부딪히는 순간 손에서 놓쳐 작업자 옆으로 떨어진다.
export function heldCartonAt(t){
 const v=stackVictimAt(Math.min(t,STACK.contact)),c=STACK_CARRY.center,cos=Math.cos(v.ry),sin=Math.sin(v.ry)
 // 작업자 몸 기준 박스 위치를 걸어오는 방향(ry)으로 돌려 적재물 좌표로 (작업자는 적재물 쪽을 보도록 180° 돌아 서 있다)
 const p=new Vector3(.65-(v.x+c.x*cos+c.z*sin),c.y,1.22-(v.z-c.x*sin+c.z*cos)),q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),v.ry)
 const dt=Math.max(0,t-STACK.contact)
 if(dt>0){
  const roll=smooth(dt/.55)
  q.setFromEuler(new Euler(.35*roll,0,-Math.PI/2*roll))
  p.x+=.55*smooth(dt/.6);p.z+=.25*smooth(dt/.6)
  p.y=Math.max(.15+.06*roll,c.y-4.9*dt*dt)
 }
 return {position:p,quaternion:q}
}
const ARM=/(Shoulder|Arm|Hand)/
// 넘어지는 동안 팔은 박스를 놓고 서 있을 때처럼 몸 옆으로 내려온다 (손을 들어 올리지 않는다).
export function applyStackVictimPose(bones,root,t,neutral){
 const fall=stackVictimAt(t).fall,release=smooth((t-STACK.contact)/.4)
 if(neutral&&release>0)for(const p of neutral)if(ARM.test(p.bone.name))p.bone.quaternion.slerp(p.quaternion,release)
 bones.Spine?.rotateX(.12*release)
 bones.Head?.rotateX(.12*fall)
 bones.LeftUpLeg?.rotateX(-.28*fall);bones.RightUpLeg?.rotateX(-.16*fall)
 bones.LeftLeg?.rotateX(.62*fall);bones.RightLeg?.rotateX(.42*fall)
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
 if(t<STACK.start || t>=STACK.land)return
 for(let pass=0;pass<3;pass++){
  root.updateWorldMatrix(true,true)
  const capsules=stackBodyCapsules(bones)
  let shift=0
  for(const box of STACK_BOXES){
   const state=stackBoxAt(box,t),inv=state.quaternion.clone().invert(),direction=new Vector3(1,0,0).applyQuaternion(inv)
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
