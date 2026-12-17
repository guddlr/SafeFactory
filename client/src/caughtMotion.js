import {Quaternion,Vector3} from 'three'
import {anatomicalPalm} from './anatomicalArm.js'
import {PALM_GRIP, curlFingers} from './handGrip.js'
import {lookAtWorkTarget} from './workerPose.js'

// 컨베이어(H-CAUGHT-01) 이물질 제거: 꼬리 풀리 옆 물림점(NIP)에 끼인 조각 하나를 빼려는 한 번의 시도.
// 물림점 앞에 쪼그려 앉음 → 손 뻗어 조각을 잡음 → 안 빠져서 몇 번 잡아당김 → 더 깊이 넣어 세게 당기다가 11.6초에 손이 풀리에 말려 들어간다.
// 왼손은 벨트 옆 프레임을 짚는다. 게임 현장에서는 '세게 당기는' 구간(TUG_LOOP)을 이어서 되풀이한다.
const NIP=[1.44,.83,.325],READY=[1.40,.89,.36],REST=[1.34,.80,.42],DEEP=[1.452,.808,.306]
const BACK=[-.30,.55,.35].map(v=>v/Math.hypot(.30,.55,.35)) // 당기는 방향(몸 쪽·위)
export const TUG_START=9,TUG_LOOP=2.6,CROUCH=[1.9,3.3] // 쪼그려 앉는 시작·끝 시각
const REST_STAND=[1.36,.92,.40],LEFT_STAND=[1.06,.95,.46]
const mix=(a,b,f)=>a.map((v,i)=>v+(b[i]-v)*f)
const ease=f=>Math.max(0,Math.min(1,f))**2*(3-2*Math.max(0,Math.min(1,f)))
// 한 번 잡아당김(u: 0~1): 빠르게 당겼다가 걸려서 천천히 되돌아온다
export const crouchAt=t=>ease((t-CROUCH[0])/(CROUCH[1]-CROUCH[0]))
const yank=u=>u<.3?ease(u/.3):1-ease((u-.3)/.7)
const add=(a,d,k)=>a.map((v,i)=>v+d[i]*k)
const palmAxis = PALM_GRIP.clone().normalize()
// Roll the supporting palm toward the rail around the solved wrist-to-grip
// axis. This preserves the IK contact instead of sliding the wrist sideways.
function braceRail(bones, amount) {
 const hand=bones.LeftHand
 const down=new Vector3(0,-1,0).applyQuaternion(hand.getWorldQuaternion(new Quaternion()).invert())
 const normal=new Vector3(0,0,1).projectOnPlane(palmAxis).normalize()
 const angle=Math.atan2(palmAxis.clone().cross(normal).dot(down),normal.dot(down))
 hand.rotateOnAxis(palmAxis,Math.max(-1.25,Math.min(1.25,angle))*amount)
 curlFingers(bones,'Left','flat')
 hand.updateWorldMatrix(true,true)
}
export function conveyorAttempt(t){
 // 앉기 전에는 손을 무릎 높이쯤에 두었다가, 앉으면서 물림점 옆으로 내린다
 if(t<3.4)return {hand:mix(REST_STAND,REST,crouchAt(t)),stage:'look',tug:0,grip:0}
 if(t<5.4){const f=(t-3.4)/2.0
  // 물림점 위에서 손가락으로 조각을 더듬어 찾는다
  const feel=f>.7?Math.sin((f-.7)/.3*Math.PI*2)*.006:0
  return {hand:add(mix(REST,NIP,ease(f)),[1,0,0],feel),stage:'reach',tug:0,grip:ease((f-.75)/.25)}}
 if(t<TUG_START){
  // 조각을 쥐고 세 번 당겨 보지만 꿈쩍 않는다 (조금씩 세게)
  const u=(t-5.4)/((TUG_START-5.4)/3),n=Math.floor(u),k=yank(u-n)*(.018+.006*n)
  return {hand:add(NIP,BACK,k),stage:'tug',tug:k,grip:1}
 }
 // 더 깊이 손을 넣어 세게 잡아당긴다 (주기 TUG_LOOP 동안 두 번)
 const w=((t-TUG_START)%TUG_LOOP)/TUG_LOOP,into=ease(Math.min(1,(t-TUG_START)/.6))
 const k=yank((w*2)%1)*.034
 return {hand:add(mix(NIP,DEEP,into),BACK,k),stage:'pull',tug:k,grip:1}
}
// 끼임 시각(사고 장면 시계). 프레스(H-CAUGHT-02)는 램이 11.45~11.7초에 내려와 손을 누른다
export const CAUGHT_START={'H-CAUGHT-01':11.6,'H-CAUGHT-02':11.6}
export const PRESS_RAM_DOWN=11.45
const pressPull=t=>Math.max(0,Math.min(1,(t-CAUGHT_START['H-CAUGHT-02']-.15)/.45))
export function caughtHands(id,t){
 const start=CAUGHT_START[id]
 const caught=Math.max(0,Math.min(1,(t-start)/.35))
 if(id==='H-CAUGHT-02'){
  const work=Math.sin(Math.min(t,start)*2.2)*.025*(1-caught)
  // 끼인 뒤: 왼손으로 금형 받침(볼스터)을 짚어 밀며 오른손을 빼내려고 버틴다
  const pull=pressPull(t)
  return {right:[.10,1.015,.34+work*(1-caught)],left:mix([-.08,1.16,.50],[-.16,1.0,.40],pull),caught,pull}
 }
 const a=conveyorAttempt(Math.min(t,start))
 const into=[NIP[0]+.02,NIP[1]-.04,NIP[2]-.01]  // 풀리 회전 방향으로 아래·안쪽으로 말려 들어간 손
 const jerk=caught?Math.sin(Math.max(0,t-start)*15)*.008*caught:0
 const right=mix(a.hand,into,caught).map((v,i)=>v+(i===1?jerk:0))
 // 왼손: 벨트 옆 프레임 윗면을 짚고, 끼인 뒤에는 팔을 버텨 밀어낸다
 const left=mix(LEFT_STAND,[1.13+.03*caught,.814,.29],crouchAt(t))
 return {right,left,caught,stage:caught>0?'caught':a.stage,tug:a.tug,grip:a.grip}
}
export function applyCaughtWork(bones,frame,root,id,t){
 const state=caughtHands(id,t)
 root.updateWorldMatrix(true,true)
 // 서 있는 기본 자세의 발목 위치·발 방향(작업 틀 기준)을 먼저 재 둔다 → 상체를 숙여도 발은 이 자리에 디딘다
 const sides=['Left','Right'].filter(x=>bones[x+'Foot']&&bones[x+'Leg']&&bones[x+'UpLeg'])
 const planted=Object.fromEntries(sides.map(x=>[x,{ankle:frame.worldToLocal(bones[x+'Foot'].getWorldPosition(new Vector3())),quat:bones[x+'Foot'].getWorldQuaternion(new Quaternion())}]))
 if(id==='H-CAUGHT-01'){
  const pull=state.caught,reach=state.stage==='look'?0:state.stage==='reach'?Math.min(1,Math.max(0,(t-3.4)/2)):1,sq=crouchAt(t),heave=(state.tug||0)/.034
  // 쪼그려 앉기: 골반을 낮추고 살짝 뒤로 빼며(무릎은 다리 IK 가 접는다) 상체는 덜 숙인다
  bones.Hips.position.y-=.03+.36*sq+.03*pull
  bones.Hips.position.z-=.06*sq
  bones.Hips.position.x+=.08 // 몸통도 모터 왼쪽으로
  bones.Hips.rotateY(.22)
  const strain=Math.sin(Math.max(0,t-12.1)*12)*.025*pull
  bones.Spine?.rotateX(.48-.16*sq+.14*reach+.06*(state.stage==='pull'||pull?1:0)-.10*heave+.16*pull+strain)
  bones.Spine1?.rotateX(.08)
  bones.Spine1?.rotateY(-.10-.06*pull)
  bones.Spine2?.rotateZ(-.08-.10*pull)
  root.updateWorldMatrix(true,true)
  // 풀리 쪽 오른발은 반 걸음 앞(설비 쪽)으로, 왼발은 조금 뒤로 디뎌 버틴다. 끼인 뒤에는 뒷발로 더 버틴다
  // 꼬리 아래 구동 모터(x 1.3~1.6, 작업자 쪽으로 z .67까지)를 피해 두 발을 모터 왼쪽(벨트 쪽)에 딛는다. 앉으면 왼발을 더 벌려 버틴다
  const step={Right:[-.17,0,-.03],Left:[-.16-.06*sq,0,.04+.05*pull]}
  for(const x of sides){
   const target=frame.localToWorld(planted[x].ankle.clone().add(new Vector3(...step[x])))
   plantLeg(bones,x,target,planted[x].quat)
  }
 }else{
  // 손이 눌린 뒤: 골반을 뒤로 빼고 무릎을 굽혀 체중을 실어 당기며, 상체가 경련하듯 떨린다(발은 제자리)
  const pull=state.pull||0,strain=Math.sin(Math.max(0,t-11.75)*13)*.02*pull
  bones.Hips.position.y-=.035*pull
  bones.Spine?.rotateX(.66+.04*state.caught-.03*pull+strain)
  bones.Spine1?.rotateX(.28-.06*pull)
  bones.Spine1?.rotateY(-.06*state.caught)
  bones.Spine2?.rotateZ(.09*pull+strain*.6)
  root.updateWorldMatrix(true,true)
  for(const x of sides)plantLeg(bones,x,frame.localToWorld(planted[x].ankle.clone()),planted[x].quat)
 }
 root.updateWorldMatrix(true,true)
 for(const [side,target] of [['Right',state.right],['Left',state.left]])
  anatomicalPalm(bones,side,frame.localToWorld(new Vector3(...target)),root)
 if(id==='H-CAUGHT-01'){
  braceRail(bones,crouchAt(t))
  // Close the fingers progressively as the piece is grasped.
  const grip=state.grip
  for(const finger of ['Index','Middle','Ring','Pinky']){
   for(let i=1;i<=3;i++){
    const joint=bones['RightHand'+finger+i]
    if(joint)joint.rotation.x=.15+(joint.rotation.x-.15)*grip
   }
  }
  bones.RightHand.updateWorldMatrix(true,true)
 }
 // 시선: 컨베이어 작업자는 끼인 조각(물림점)을 계속 본다
 lookAtWorkTarget(bones,frame.localToWorld(new Vector3(...(id==='H-CAUGHT-01'?NIP:state.right))))
 return state
}

// 다리 2관절 IK: 무릎 각도는 코사인 법칙으로, 허벅지는 발목이 목표를 향하도록 돌린 뒤, 발은 원래 방향(바닥에 평평)으로 둔다
function plantLeg(bones,side,target,footQuat){
 const up=bones[side+'UpLeg'],leg=bones[side+'Leg'],foot=bones[side+'Foot']
 const P=o=>o.getWorldPosition(new Vector3())
 up.updateWorldMatrix(true,true)
 const hip=P(up),knee=P(leg),ankle=P(foot)
 const l1=hip.distanceTo(knee),l2=knee.distanceTo(ankle)
 const d=Math.min(l1+l2-1e-3,Math.max(Math.abs(l1-l2)+1e-3,hip.distanceTo(target)))
 const want=Math.acos(Math.min(1,Math.max(-1,(l1*l1+l2*l2-d*d)/(2*l1*l2))))
 // 굽힘 각(0 = 곧게 폄)을 다리가 실제로 접히는 면의 축으로 맞춘다 (뼈의 X축이 무릎 축과 어긋나도 길이가 정확하도록)
 const thigh=knee.clone().sub(hip),shin=ankle.clone().sub(knee),now=thigh.angleTo(shin)
 let axis=thigh.clone().cross(shin)
 if(axis.lengthSq()<1e-8)axis=new Vector3(1,0,0).applyQuaternion(leg.getWorldQuaternion(new Quaternion()))
 axis.normalize()
 const bend=new Quaternion().setFromAxisAngle(axis,(Math.PI-want)-now)
 leg.quaternion.copy(leg.parent.getWorldQuaternion(new Quaternion()).invert().multiply(bend.multiply(leg.getWorldQuaternion(new Quaternion()))))
 up.updateWorldMatrix(true,true)
 const from=P(foot).sub(hip).normalize(),to=target.clone().sub(hip).normalize()
 const swing=new Quaternion().setFromUnitVectors(from,to)
 const parent=up.parent.getWorldQuaternion(new Quaternion())
 up.quaternion.copy(parent.clone().invert().multiply(swing.multiply(up.getWorldQuaternion(new Quaternion()))))
 up.updateWorldMatrix(true,true)
 foot.quaternion.copy(leg.getWorldQuaternion(new Quaternion()).invert().multiply(footQuat))
 foot.updateWorldMatrix(true,true)
}
