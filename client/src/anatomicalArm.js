import {Vector3} from 'three'
import {reachHand} from './carryMotion.js'
import {PALM_GRIP,curlFingers} from './handGrip.js'
// Actor +Z is forward. A low pole close to the rib cage prevents elbow-first
// reaching and forearm reversal; the wrist retains a neutral hand orientation.
export function anatomicalPalm(bones,side,target,root,elbowHint){
 const hand=bones[`${side}Hand`],shoulder=root.worldToLocal(bones[`${side}Arm`].getWorldPosition(new Vector3()))
 const localTarget=root.worldToLocal(target.clone())
 const hint=elbowHint??root.localToWorld(new Vector3(shoulder.x,shoulder.y-.45,Math.max(shoulder.z+.025,Math.min(.12,localTarget.z-.12))))
 for(let i=0;i<64;i++){
  hand.quaternion.identity();hand.updateWorldMatrix(true,true)
  const delta=target.clone().sub(hand.localToWorld(PALM_GRIP.clone()))
  if(delta.lengthSq()<.000001)break
  reachHand(bones,side,hand.getWorldPosition(new Vector3()).add(delta),.65,hint)
 }
 hand.quaternion.identity();curlFingers(bones,side,'grip');hand.updateWorldMatrix(true,true)
}
