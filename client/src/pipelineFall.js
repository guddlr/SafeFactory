import {Vector3} from 'three'
import {gripTool,curlFingers} from './handGrip.js'
import {lookAtWorkTarget} from './workerPose.js'
export const PIPE_FALL={workEnd:7.6,walkStart:9.2,drop:10.5,height:1.2,startX:-.9,edgeX:-.25}
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
export function pipelineFallAt(t){
 const walk=Math.max(0,Math.min(1,(t-PIPE_FALL.walkStart)/(PIPE_FALL.drop-PIPE_FALL.walkStart)))
 const air=Math.max(0,t-PIPE_FALL.drop),fall=Math.min(3.8,.3*air+4.9*air*air)
 const distance=(PIPE_FALL.edgeX-PIPE_FALL.startX)*walk
 const angle=t<PIPE_FALL.workEnd?Math.sin(t*Math.PI*1.1)*.24:Math.sin(PIPE_FALL.workEnd*Math.PI*1.1)*.24
 const origin=new Vector3(-.9,2.45,-.10),right=new Vector3(.075,-.18,.06).applyAxisAngle(new Vector3(0,0,1),angle).add(origin)
 return {position:[PIPE_FALL.startX+distance+.2*Math.min(air,.6),PIPE_FALL.height-fall,.30],yaw:Math.PI-Math.PI/2*smooth((t-7.8)/1.1),distance,walking:t>=PIPE_FALL.walkStart&&t<PIPE_FALL.drop,
  air,rx:.08*smooth(air/.5),rz:-.08*smooth(air/.6)||0,angle,right:right.toArray(),left:[-1.04,2.45,-.04],work:1-smooth((t-PIPE_FALL.workEnd)/.6)}
}
export function applyPipelineWork(bones,frame,t){
 const s=pipelineFallAt(t)
 if(s.work>0){
  lookAtWorkTarget(bones,frame.localToWorld(new Vector3(-.9,2.45,-.10)))
  for(const [side,target]of [['Right',s.right],['Left',s.left]]){
   const hand=bones[`${side}Hand`],start=hand.getWorldPosition(new Vector3()),desired=frame.localToWorld(new Vector3(...target))
   gripTool(bones,side,start.lerp(desired,s.work),new Vector3(0,0,-1).transformDirection(frame.matrixWorld),new Vector3(0,-1,0),true)
  }
 }
 if(s.air>0){
  const f=smooth(s.air/.22)
  bones.LeftArm?.rotateZ(-.6*f);bones.RightArm?.rotateZ(.55*f)
  bones.LeftForeArm?.rotateX(-.4*f);bones.RightForeArm?.rotateX(-.45*f)
  bones.LeftLeg?.rotateX(.35*f);bones.RightLeg?.rotateX(.2*f)
  curlFingers(bones,'Left','open');curlFingers(bones,'Right','open')
 }
 return s
}
