import {Vector3,Euler,Object3D,Quaternion} from 'three'
import {gripTool,curlFingers} from './handGrip.js'
import {lookAtWorkTarget} from './workerPose.js'
import {reachHand} from './carryMotion.js'
import {footSlipAt,applyFootSlip,SLIP} from './footSlip.js'
// workEnd: 렌치 작업 끝 / walkStart: 개구부 쪽으로 걷기 시작 / drop: 첫 걸음의 오른발이 개구부 위로 나가는 순간
export const PIPE_FALL={workEnd:7.6,walkStart:9.75,drop:10.3,height:1.2,startX:-.9,edgeX:-.78}
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
export function pipelineFallAt(t){
 // 작업을 마치면 개구부 쪽으로 돌아서서 걷기 시작하고, 첫 걸음의 오른발이 구멍 위로 나가 빠진다(sink).
 // 발판에 남은 왼발이 미끄러지면 자유 낙하(air)한다.
 const forward=(PIPE_FALL.edgeX-PIPE_FALL.startX)*Math.max(0,Math.min(1,(t-PIPE_FALL.walkStart)/(PIPE_FALL.drop-PIPE_FALL.walkStart)))
 const foot=footSlipAt(t-PIPE_FALL.drop),air=foot.air,fall=Math.min(PIPE_FALL.height,foot.drop+4.9*air*air)
 const angle=t<PIPE_FALL.workEnd?Math.sin(t*Math.PI*1.1)*.24:Math.sin(PIPE_FALL.workEnd*Math.PI*1.1)*.24
 const origin=new Vector3(-.9,2.45,-.10),right=new Vector3(.075,-.18,.06).applyAxisAngle(new Vector3(0,0,1),angle).add(origin)
 const yaw=Math.PI-Math.PI/2*smooth((t-8.9)/.85),pitch=foot.pitch+(Math.PI/2-.42)*smooth((air-.02)/.42),roll=-.12*smooth(air/.5)||0
 // distance: 걸은 거리 — 걷기 동작의 재생 위치로 쓰여 발이 미끄러지지 않는다
 const distance=forward
 return {position:[PIPE_FALL.startX+forward+foot.forward+.15*smooth(air/.4),PIPE_FALL.height-fall,.30],yaw,distance,walking:t>=PIPE_FALL.walkStart&&t<PIPE_FALL.drop,
  air,slip:t-PIPE_FALL.drop,walkWeight:smooth((t-PIPE_FALL.walkStart)/.25),rx:pitch,rz:roll,rotation:new Euler(pitch,yaw,roll,'YXZ').reorder('XYZ').toArray().slice(0,3),angle,right:right.toArray(),left:[-1.04,2.45,-.04],work:1-smooth((t-PIPE_FALL.workEnd)/.6)}
}
const body=new Object3D(),_straight=new Quaternion()
export function applyPipelineWork(bones,frame,t){
 const s=pipelineFallAt(t)
 if(s.work>0){
  lookAtWorkTarget(bones,frame.localToWorld(new Vector3(-.9,2.45,-.10)))
  for(const [side,target]of [['Right',s.right],['Left',s.left]]){
   const hand=bones[`${side}Hand`],start=hand.getWorldPosition(new Vector3()),desired=frame.localToWorld(new Vector3(...target))
   gripTool(bones,side,start.lerp(desired,s.work),new Vector3(0,0,-1).transformDirection(frame.matrixWorld),new Vector3(0,-1,0),true)
  }
 }
 applyFootSlip(bones,s.slip,frame,{x:PIPE_FALL.edgeX,y:PIPE_FALL.height})
 // 발이 빠지는 순간부터 팔을 앞·위로 들어 무언가를 잡으려 하고, 떨어진 뒤에도 머리 옆에 든 채로 엎어진다
 // 뒷발마저 미끄러져 몸이 떨어지기 시작할 때 팔을 든다(그 전에는 걷던 팔 그대로)
 const u=s.slip,raise=smooth((u-SLIP.release+.1)/.28)
 if(raise>0){
  const settle=smooth((s.air-.45)/.4),flail=Math.sin(Math.max(0,u)*9)*(1-settle)
  body.position.set(...s.position);body.rotation.set(...s.rotation);body.updateMatrix()
  body.matrixWorld.multiplyMatrices(frame.matrixWorld,body.matrix)
  for(const [side,sign]of [['Left',1],['Right',-1]]){
   const target=new Vector3(sign*(.30+.06*flail*sign),1.58+.1*raise-.12*settle,.32-.26*settle).applyMatrix4(body.matrixWorld)
   const hint=new Vector3(sign*.8,1.2,-.3).applyMatrix4(body.matrixWorld)
   reachHand(bones,side,target,raise,hint)
   // 손목은 꺾지 않고 팔뚝과 일직선으로 편다
   bones[`${side}Hand`].quaternion.slerp(_straight,raise)
   curlFingers(bones,side,'open')
  }
 }
 return s
}
export {SLIP}
