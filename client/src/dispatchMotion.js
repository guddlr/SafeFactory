import {Vector3,Quaternion,Euler} from 'three'
import {conveyorCycle,conveyorStationCycle,createConveyorTools,updateConveyorProduct,CONVEYOR_OFFSETS,CONVEYOR} from './conveyorMotion.js'
import {gripTool} from './handGrip.js'
import {lookAtWorkTarget} from './workerPose.js'
const smooth=(a,b,t)=>{const f=Math.max(0,Math.min(1,(t-a)/(b-a)));return f*f*(3-2*f)}
const mix=(a,b,f)=>a.map((v,i)=>v+(b[i]-v)*f)
export function shippingSlot(item){const batch=Math.floor(item/8),r=((item%8)+8)%8,accepted=batch*6+Math.min(r,5),k=((accepted%6)+6)%6;return[3.1+(k%3-1)*.30,.22+Math.floor(k/3)*.18,.24]}
export function dispatchCycle(time){
  const item=Math.floor((time-CONVEYOR_OFFSETS.pack-8.82)/10),lane=((item%2)+2)%2
  const absolute=CONVEYOR_OFFSETS.pack+item*10,t=time-absolute
  const source=conveyorStationCycle({kind:'conveyor_pack',lane},absolute+8.82)
  const end=[1.87,0,0],corner=[2.20,0,.78],slot=shippingSlot(item),drop=[slot[0],0,.66],heading=Math.atan2(.33,.78)
  const c={...source,t,item,role:'dispatch',worker:end,yaw:-Math.PI/2,stage:'wait',walk:false,holding:false,holdingCarton:true,visible:false,cartonVisible:!source.reject,carton:[1.36,.897,lane?-.12:.12],close:1,cartonYaw:lane?Math.PI:0}
  if(source.reject||item<0){c.cartonVisible=false;return c}
  if(t<9.7){c.stage='pick';c.holding=true;c.carton=mix([1.36,.897,lane?-.12:.12],[1.53,1.08,0],smooth(8.82,9.7,t));c.cartonYaw=(lane?Math.PI:0)+(Math.PI/2-(lane?Math.PI:0))*smooth(8.82,9.7,t);c.poseTime=1.25-.85*smooth(8.82,9.7,t);c.poseClip='pick_up'}
  else if(t<10.15){c.holding=true;c.yaw=-Math.PI/2+(heading+Math.PI/2)*smooth(9.7,10.15,t);c.stage='turn'}
  else if(t<11.15){c.holding=true;c.worker=mix(end,corner,smooth(10.15,11.15,t));c.yaw=heading;c.walk=true;c.stage='carry'}
  else if(t<12.15){c.holding=true;c.worker=mix(corner,drop,smooth(11.15,12.15,t));c.yaw=Math.atan2(drop[0]-corner[0],drop[2]-corner[2]);c.walk=true;c.stage='carry'}
  else if(t<12.5){c.holding=true;c.worker=drop;c.yaw=Math.PI/2+Math.PI/2*smooth(12.15,12.5,t);c.stage='turn'}
  else if(t<14.5){c.worker=drop;c.yaw=Math.PI;c.stage='deposit';c.holding=t<13.9;c.carton=mix([slot[0],1.08,.32],slot,smooth(12.5,13.9,t));c.poseClip='put_down';c.poseTime=t<13.9?3+(slot[1]>.3?1.95:2.6)*smooth(12.5,13.9,t):(slot[1]>.3?4.95:5.6)+(slot[1]>.3?3.35:2.7)*smooth(13.9,14.5,t)}
  else if(t<16){c.worker=mix(drop,corner,smooth(14.5,16,t));c.yaw=Math.atan2(corner[0]-drop[0],corner[2]-drop[2]);c.walk=true;c.stage='return';c.carton=slot}
  else if(t<17.7){c.worker=mix(corner,end,smooth(16,17.7,t));c.yaw=heading-Math.PI;c.walk=true;c.stage='return';c.carton=slot}
  else{c.yaw=heading-Math.PI+(-Math.PI/2-heading+Math.PI)*smooth(17.7,18.82,t);c.carton=slot}
  if(['turn','carry'].includes(c.stage))c.carton=[c.worker[0]+Math.sin(c.yaw)*.34,1.08,c.worker[2]+Math.cos(c.yaw)*.34]
  if(c.stage!=='pick')c.cartonYaw=c.holding?c.yaw-Math.PI:0
  c.part=c.carton
  return c
}
export const createDispatchTools=createConveyorTools
export function updateDispatchWorker(root,worker,bones,operation,time){
  const c=dispatchCycle(time);worker.position.set(...c.worker);worker.rotation.y=c.yaw;if(c.stage==='deposit'&&bones.Spine){
    worker.updateWorldMatrix(true,true)
    const basis=worker.getWorldQuaternion(new Quaternion()),delta=basis.clone().multiply(new Quaternion().setFromEuler(new Euler(.25,0,-.40))).multiply(basis.clone().invert()),spine=bones.Spine
    spine.quaternion.copy(spine.parent.getWorldQuaternion(new Quaternion()).invert().multiply(delta).multiply(spine.getWorldQuaternion(new Quaternion())))
  };worker.updateWorldMatrix(true,true)
  updateConveyorProduct(root,worker.parent,c);root.getObjectByName('packing_carton').visible=false
  if(c.holding){
    const carton=root.getObjectByName('packing_carton'),forward=new Vector3(0,0,1).transformDirection(worker.matrixWorld)
    for(const [side,sign]of [['Right',1],['Left',-1]])gripTool(bones,side,carton.localToWorld(new Vector3(sign*.15,0,0)),c.stage==='deposit'?forward:new Vector3(0,-1,0),c.stage==='deposit'?new Vector3(0,-1,0):forward,c.stage==='deposit')
    lookAtWorkTarget(bones,carton.getWorldPosition(new Vector3()))
  }
  return c
}
