import {Vector3} from 'three'
import {anatomicalPalm} from './anatomicalArm.js'
import {lookAtWorkTarget} from './workerPose.js'

export function caughtHands(id,t){
 const start=id==='H-CAUGHT-01'?11.6:13
 const caught=Math.max(0,Math.min(1,(t-start)/.35))
 const work=Math.sin(Math.min(t,start)*2.2)*.025*(1-caught)
 return id==='H-CAUGHT-02'
  ? {right:[.10,1.015,.34+work*(1-caught)],left:[-.08,1.16,.50],caught}
  // 끼인 뒤 왼손은 베드 가장자리를 짚고 버틴다 (몸이 숙여지며 어깨가 내려오므로 몸 쪽으로 당기면 팔이 닿지 않아 손이 뜬다)
  : {right:[1.38+.045*caught,.82-.075*caught,.40+work-.10*caught],left:[1.13+.02*caught,.88-.02*caught,.46-.01*caught],caught}
}
export function applyCaughtWork(bones,frame,root,id,t){
 const state=caughtHands(id,t)
 if(id==='H-CAUGHT-01'){
  bones.Hips.position.y-=.065+.045*state.caught
  for(const side of ['Left','Right']){
   bones[`${side}UpLeg`]?.rotateX(-.35-.12*state.caught)
   bones[`${side}Leg`]?.rotateX(.70+.24*state.caught)
  }
 }
 // Keep pelvis and feet outside the machine. Only the spine flexes slightly;
 // rotating the whole actor about the feet drove the torso through the bed.
 const strain=id==='H-CAUGHT-01'?Math.sin(Math.max(0,t-12.1)*12)*.025*state.caught:0
 bones.Spine?.rotateX((id==='H-CAUGHT-02'?.66:.48)+(id==='H-CAUGHT-01'?.23:.04)*state.caught+strain)
 if(id==='H-CAUGHT-01')bones.Spine2?.rotateZ(-.12*state.caught)
 if(id==='H-CAUGHT-02')bones.Spine1?.rotateX(.28)
 bones.Spine1?.rotateY(-.06*state.caught)
 root.updateWorldMatrix(true,true)
 for(const [side,target] of [['Right',state.right],['Left',state.left]])
  anatomicalPalm(bones,side,frame.localToWorld(new Vector3(...target)),root)
 lookAtWorkTarget(bones,frame.localToWorld(new Vector3(...state.right)))
 return state
}
