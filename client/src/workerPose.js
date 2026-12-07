import { Quaternion, Vector3 } from 'three'
// Restore the pre-IK pose before the next mixer sample. Constant animation
// tracks may skip writes; procedural offsets must never accumulate on them.
export function captureBonePose(bones){return Object.values(bones).map(bone=>({bone,position:bone.position.clone(),quaternion:bone.quaternion.clone(),scale:bone.scale.clone()}))}
export function restoreBonePose(pose){for(const p of pose??[]){p.bone.position.copy(p.position);p.bone.quaternion.copy(p.quaternion);p.bone.scale.copy(p.scale)}}
export function restoreDialoguePose(savedPose,neutralPose,hasProps){
  restoreBonePose(hasProps?savedPose:(neutralPose??savedPose))
}
export function lookAtWorkTarget(bones,target){
  for(const [name,weight,limit] of [['Neck',.35,.30],['Head',1,.75]]){
    const bone=bones[name];if(!bone)continue
    bone.updateWorldMatrix(true,true)
    const current=bone.getWorldQuaternion(new Quaternion()),forward=new Vector3(0,0,1).applyQuaternion(current)
    const desired=target.clone().sub(bone.getWorldPosition(new Vector3())).normalize()
    const delta=new Quaternion().setFromUnitVectors(forward,desired),angle=forward.angleTo(desired)
    delta.slerp(new Quaternion(),1-Math.min(weight,limit/Math.max(.0001,angle)))
    bone.quaternion.copy(bone.parent.getWorldQuaternion(new Quaternion()).invert().multiply(delta.multiply(current)))
    bone.updateWorldMatrix(false,true)
  }
}
