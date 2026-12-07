import { Vector3 } from 'three'
import { reachHand } from './carryMotion.js'
import { curlFingers } from './handGrip.js'
import { electricEffectAt } from './electricEffect.js'
import { lookAtWorkTarget } from './workerPose.js'

// Copper busbar front face in build_electric_panel.py, between the blue bars.
export const LIVE_TERMINAL = [0,1.51,.055]
export const ELECTRIC = { reach:9, contact:11.2, release:11.42, fall:12.2, settle:13.3 }
const smooth = x => {x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
export function electricContactAt(t) {
  const hit=smooth((t-ELECTRIC.contact)/.12), relax=smooth((t-ELECTRIC.release)/.7)
  const withdraw=smooth((t-ELECTRIC.release)/.65), sink=smooth((t-12)/.6)
  const fall=smooth((t-ELECTRIC.fall)/(ELECTRIC.settle-ELECTRIC.fall))
  const phase=Math.max(0,Math.min(1,(t-ELECTRIC.contact)/(ELECTRIC.fall-ELECTRIC.contact)))
  const shiver=phase>0 && phase<1 ? Math.sin(phase*Math.PI)*Math.sin((t-ELECTRIC.contact)*Math.PI*8) : 0
  return {reach:smooth((t-ELECTRIC.reach)/(ELECTRIC.contact-ELECTRIC.reach)),withdraw,
    recoil:hit*(1-relax),sink,fall,shiver,
    x:.006*shiver || 0,y:-.10*sink*(1-fall) || 0,z:-.36*withdraw-.55*fall || 0,rx:-.06*hit*(1-relax)*withdraw-Math.PI/2*fall || 0,rz:.009*shiver || 0,
    spark:electricEffectAt(t-ELECTRIC.contact)}
}

export function applyElectricContact(bones,frame,t,actorRoot) {
  const state=electricContactAt(t)
  bones.Spine?.rotateZ(.009*state.shiver)
  bones.LeftShoulder?.rotateZ(.035*state.recoil)
  bones.Spine?.rotateX(.12*state.reach*(1-state.withdraw)+.12*state.sink)
  bones.LeftUpLeg?.rotateX(-.32*state.sink);bones.RightUpLeg?.rotateX(-.27*state.sink)
  bones.LeftLeg?.rotateX(.55*state.sink);bones.RightLeg?.rotateX(.48*state.sink)
  // 손을 뻗기 전: 패널 앞에서 계기·차단기를 이리저리 살펴보며 몸무게를 옮긴다(가만히 서 있지 않는다).
  // 손을 뻗기 시작하면 시선이 만질 단자로 모인다.
  if(t<ELECTRIC.release){
    const w=Math.min(t,ELECTRIC.contact),focus=state.reach
    bones.Spine?.rotateZ(.05*Math.sin(w*1.3+1)*(1-focus));bones.Spine?.rotateX(.06*Math.sin(w*.9)*(1-focus))
    const scan=new Vector3(.4*Math.sin(w*1.5+.5),1.4+.3*Math.sin(w*1.1+1),LIVE_TERMINAL[2]).lerp(new Vector3(...LIVE_TERMINAL),focus)
    lookAtWorkTarget(bones,frame.localToWorld(scan))
  }
  const hand=bones.RightHand,tip=bones.RightHandIndex4
  if(!hand || !tip)return
  // The idle clip's elbow plane points backwards. Establish a relaxed,
  // forward-bending arm before using its fingertip as the reach origin.
  // Actor-local +Z is forward, regardless of the panel/actor world rotation.
  const localPoint=p=>actorRoot ? actorRoot.localToWorld(new Vector3(...p)) : frame.localToWorld(new Vector3(-p[0],p[1],.60-p[2]))
  reachHand(bones,'Right',localPoint([-.25,.88,.20]),1,localPoint([-.25,.80,.04]))
  curlFingers(bones,'Right','point')
  // Begin with an open hand; form the pressing pose as the arm rises.
  // Finish before contact so the existing fingertip/contact solve stays exact.
  const press=smooth((t-ELECTRIC.reach-.15)/(ELECTRIC.contact-ELECTRIC.reach-.4))
  for(const finger of ['Index','Middle','Ring','Pinky']) {
    for(let i=1;i<=3;i++) {
      const joint=bones[`RightHand${finger}${i}`]
      if(joint)joint.rotation.x*=press
    }
  }
  for(let i=1;i<=3;i++) {
    const joint=bones[`RightHandThumb${i}`]
    if(joint){joint.rotation.x*=press;joint.rotation.y*=press;joint.rotation.z*=.25+.75*press}
  }
  hand.updateWorldMatrix(true,true)
  const start=tip.getWorldPosition(new Vector3())
  const contact=frame.localToWorld(new Vector3(...LIVE_TERMINAL))
  const withdrawn=actorRoot ? actorRoot.localToWorld(new Vector3(-.22,1.24,.18)) : frame.localToWorld(new Vector3(.22,1.24,.78))
  const target=start.lerp(contact,state.reach).lerp(withdrawn,state.withdraw)
  // Solve the fingertip itself, not the wrist, so the visible skin meets copper.
  for(let i=0;i<96;i++) {
    hand.quaternion.identity();hand.updateWorldMatrix(true,true)
    const delta=target.clone().sub(tip.getWorldPosition(new Vector3()))
    if(delta.lengthSq()<.00000004)break
    reachHand(bones,'Right',hand.getWorldPosition(new Vector3()).add(delta),.8,localPoint([-.25,.80,.04]))
  }
  if(actorRoot && state.withdraw>0) {
    // After releasing the panel, solve wrists instead of a pointing fingertip.
    // Elbows stay below and behind the hands, in front of the torso. Keeping
    // the old reaching pole ahead of the wrist reversed the forearm on falling.
    for(const [side,sign] of [['Right',-1],['Left',1]]) {
      const joints=['Arm','ForeArm','Hand'].map(name=>bones[`${side}${name}`])
      const before=joints.map(bone=>bone.quaternion.clone())
      reachHand(bones,side,localPoint([sign*.24,1.40,.30]),1,localPoint([sign*.25,.80,.04]))
      bones[`${side}Hand`].quaternion.identity()
      joints.forEach((bone,i)=>bone.quaternion.slerpQuaternions(before[i],bone.quaternion.clone(),state.withdraw))
      curlFingers(bones,side,'open')
      actorRoot.updateWorldMatrix(true,true)
    }
  }
}
