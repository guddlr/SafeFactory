import {Vector3} from 'three'
import {anatomicalPalm} from './anatomicalArm.js'
import {lookAtWorkTarget} from './workerPose.js'

export function caughtHands(id,t){
 const caught=Math.max(0,Math.min(1,(t-13)/.35))
 const work=Math.sin(Math.min(t,13)*2.2)*.025*(1-caught)
 return id==='H-CAUGHT-02'
  ? {right:[.10,1.015,.34+work*(1-caught)],left:[-.08,1.16,.50],caught}
  : {right:[1.38,.82,.40+work],left:[1.13,.88,.46],caught}
}
export function applyCaughtWork(bones,frame,root,id,t){
 const state=caughtHands(id,t)
 if(id==='H-CAUGHT-01'){
  bones.Hips.position.y-=.065
  for(const side of ['Left','Right']){
   bones[`${side}UpLeg`]?.rotateX(-.35)
   bones[`${side}Leg`]?.rotateX(.70)
  }
 }
 // Keep pelvis and feet outside the machine. Only the spine flexes slightly;
 // rotating the whole actor about the feet drove the torso through the bed.
 bones.Spine?.rotateX((id==='H-CAUGHT-02'?.66:.48)+.04*state.caught)
 if(id==='H-CAUGHT-02')bones.Spine1?.rotateX(.28)
 bones.Spine1?.rotateY(-.06*state.caught)
 root.updateWorldMatrix(true,true)
 for(const [side,target] of [['Right',state.right],['Left',state.left]])
  anatomicalPalm(bones,side,frame.localToWorld(new Vector3(...target)),root)
 lookAtWorkTarget(bones,frame.localToWorld(new Vector3(...state.right)))
 return state
}
