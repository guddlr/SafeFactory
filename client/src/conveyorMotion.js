import { lookAtWorkTarget } from './workerPose.js'
import { Group, Mesh, BoxGeometry, MeshStandardMaterial, Vector3, Quaternion } from 'three'
import { detailBuilder } from './referenceProps.js'
import { gripTool } from './handGrip.js'
const metal=new MeshStandardMaterial({color:'#adb8be',metalness:.75,roughness:.34})
const blue=new MeshStandardMaterial({color:'#225b7d',roughness:.65})
const red=new MeshStandardMaterial({color:'#ad4a39',roughness:.6})
const cardboard=new MeshStandardMaterial({color:'#bba079',roughness:.92})
const dark=new MeshStandardMaterial({color:'#3e494d',metalness:.5,roughness:.5})
const smooth=(a,b,t)=>{const f=Math.max(0,Math.min(1,(t-a)/(b-a)));return f*f*(3-2*f)}
const lerp=(a,b,f)=>a.map((x,i)=>x+(b[i]-x)*f)
const lift=(a,b,f)=>{const p=lerp(a,b,f);p[1]+=.13*Math.sin(Math.PI*f);return p}
const BIN=[.76,.875,.64],BELT=[0,.85,.12],HELD=[.08,1.13,.32]
// Every station follows the same item ID, speed and 20 s line takt.
export const CONVEYOR={stagger:1.8,speed:.5,pitch:6.4,period:20,feedRelease:3,inspectHold:4,packTime:5}
export const CONVEYOR_OFFSETS={feed:0,inspect:15.8,pack:31.7}
export function conveyorCycle(kind,time,phase=0){
  const role=kind.replace('conveyor_',''),elapsed=time+phase-CONVEYOR_OFFSETS[role]
  const t=((elapsed%CONVEYOR.period)+CONVEYOR.period)%CONVEYOR.period,item=Math.floor(elapsed/CONVEYOR.period)
  const reject=((item%4)+4)%4===3,eye=[.08,1.52,.34]
  const c={t,item,role,worker:[.18,0,.64],yaw:Math.PI,walk:false,holding:false,visible:true,turn:0,reject,stage:'wait',carton:[.76,.90,.64],cartonVisible:false,close:0}
  if(role==='feed'){
    if(t<.6){c.part=BIN;c.stage='reach'}
    else if(t<1.8){c.part=lift(BIN,HELD,smooth(.6,1.8,t));c.holding=true;c.stage='pick'}
    else if(t<3){c.part=lerp(HELD,BELT,smooth(1.8,3,t));c.holding=true;c.stage='place'}
    else{c.part=[(t-3)*CONVEYOR.speed,.85,.12];c.visible=t<15.8;c.stage='feed'}
  }else if(role==='inspect'){
    if(t<1){c.part=lerp(BELT,eye,smooth(0,1,t));c.holding=true;c.stage='lift'}
    else if(t<2.4){c.part=eye;c.holding=true;c.stage='inspect';c.turn=Math.sin((t-1)*Math.PI)*.4}
    else if(t<4){c.part=lift(eye,reject?BIN:BELT,smooth(2.4,4,t));c.holding=true;c.stage=reject?'reject':'return'}
    else{c.part=reject?BIN:[(t-4)*CONVEYOR.speed,.85,.12];c.visible=reject||t<16.8}
  }else{
    c.cartonVisible=!reject&&t<8.82
    if(reject){c.part=BELT;c.visible=false}
    else if(t<.8){c.part=lerp(BELT,HELD,smooth(0,.8,t));c.holding=true;c.stage='lift'}
    else if(t<1.6){c.part=lift(HELD,BIN,smooth(.8,1.6,t));c.holding=true;c.stage='insert'}
    else if(t<2.5){c.part=BIN;c.stage='fold';c.close=smooth(1.6,2.5,t)}
    else if(t<3){c.part=BIN;c.stage='seal';c.close=1}
    else if(t<4){c.carton=lift([.76,.90,.64],[.08,1.15,.32],smooth(3,4,t));c.stage='lift_carton';c.holding=true;c.close=1}
    else if(t<5){c.carton=lerp([.08,1.15,.32],[0,.897,.12],smooth(4,5,t));c.stage='place_carton';c.holding=true;c.close=1}
    else{c.carton=[Math.min(1.36,(t-5)*CONVEYOR.speed),.897,.12];c.stage='dispatch';c.close=1}
    c.part??=c.carton;c.visible=!reject&&t<2.5
  }
  c.holdingCarton=role==='pack'&&['lift_carton','place_carton'].includes(c.stage)
  // A departing product must never drive the actor's position or orientation.
  const interacting=c.holding||['reach','fold','seal'].includes(c.stage)
  const target=role==='pack'&&t>=1.6?c.carton:c.part
  c.twist=interacting?-.80*smooth(.25,.75,target[0]):0
  c.lean=interacting?.52*smooth(.25,.75,target[0]):0
  if(interacting){c.poseClip='pick_up';c.poseTime=.4+.82*(1-smooth(.85,1.25,target[1]))}
  return c
}
export function configureConveyorLine(model,terminal=false){
  for(const name of ['cargo_1','cargo_2']){const old=model.getObjectByName(name);if(old)old.visible=false}
  if(terminal||model.getObjectByName('line_transfer_bridge'))return
  const root=new Group();root.name='line_transfer_bridge';model.add(root);const b=detailBuilder(root,'line_transfer_bridge')
  for(const x of [1.52,1.58,1.64])b.cyl(metal,.025,.51,[x,.785,0],[Math.PI/2,0,0])
  for(const z of [-.28,.28])b.box(dark,[.20,.04,.025],[1.58,.76,z]);b.finish()
}
export function addConveyorStation(model,kind,lane=0){
  if(model.getObjectByName('conveyor_station_'+lane))return
  for(const name of ['cargo_1','cargo_2']){const old=model.getObjectByName(name);if(old)old.visible=false}
  const removed=model.getObjectByName('guard_removed');if(removed&&kind==='conveyor_inspect'&&lane===0)removed.position.x+=.45
  const root=new Group();root.name='conveyor_station_'+lane;root.position.x=(kind==='conveyor_pack'?-.45:0)+lane*CONVEYOR.stagger;root.rotation.y=lane?Math.PI:0;model.add(root);const b=detailBuilder(root,'conveyor_station')
  b.box(dark,[.52,.035,.46],[.76,.79,.64])
  for(const x of [.53,.99])for(const z of [.46,.82])b.box(dark,[.035,.76,.035],[x,.38,z])
  const material=kind==='conveyor_pack'?cardboard:kind==='conveyor_inspect'?red:blue
  if(kind!=='conveyor_pack'){
  b.box(material,[.52,.014,.42],[.76,.82,.64])
  for(const x of [.507,1.013])b.box(material,[.014,.20,.42],[x,.92,.64])
  for(const z of [.437,.843])b.box(material,[.52,.20,.014],[.76,.92,z])
  }
  b.finish()
  // Visible reserve stock stays below the rim; the handled item is independent.
  if(kind==='conveyor_feed')for(const x of [.61,.91])for(const z of [.52,.76]){const m=new Mesh(new BoxGeometry(.14,.06,.10),metal);m.position.set(x,.858,z);root.add(m)}
}
export function createConveyorTools(){
  const root=new Group();root.name='conveyor_tools';const part=new Mesh(new BoxGeometry(.14,.08,.12),metal);part.name='conveyor_product';root.add(part)
  const mark=new Mesh(new BoxGeometry(.035,.001,.025),red);mark.name='reject_mark';mark.position.y=.0406;part.add(mark)
  const carton=new Group();carton.name='packing_carton';root.add(carton);const b=detailBuilder(carton,'packing_carton')
  b.box(cardboard,[.28,.008,.22],[0,-.086,0])
  for(const x of [-.137,.137])b.box(cardboard,[.006,.18,.22],[x,0,0])
  for(const z of [-.107,.107])b.box(cardboard,[.28,.18,.006],[0,0,z]);b.finish()
  for(const sign of [-1,1]){const flap=new Group();flap.name='carton_flap_'+sign;flap.position.set(sign*.14,.09,0);const m=new Mesh(new BoxGeometry(.14,.005,.22),cardboard);m.position.x=sign*.07;flap.add(m);carton.add(flap)}
  const tape=new Mesh(new BoxGeometry(.035,.002,.225),new MeshStandardMaterial({color:'#c9b080',roughness:.5}));tape.name='carton_tape';tape.position.y=.094;carton.add(tape)
  return root
}
export function updateConveyorWorker(root,worker,bones,operation,time){
  const c=conveyorStationCycle(operation,time),frame=worker.parent
  worker.position.set(...c.worker);worker.rotation.y=c.yaw
  // Preserve the planted pelvis/legs; only spine, head and arms use the pickup pose.
  const names=['Hips','LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','RightUpLeg','RightLeg','RightFoot','RightToeBase']
  if(!worker.userData.conveyorFeet)worker.userData.conveyorFeet=names.filter(n=>bones[n]).map(n=>({n,p:bones[n].position.clone(),q:bones[n].quaternion.clone()}))
  for(const {n,p,q} of worker.userData.conveyorFeet){bones[n].position.copy(p);bones[n].quaternion.copy(q)}
  if(bones.Spine){bones.Spine.rotateY(c.twist*.45);bones.Spine.rotateZ(c.lean);if(c.poseTime!=null)bones.Spine.rotateX(.22*(1-smooth(.85,1.25,(c.holdingCarton?c.carton:c.part)[1])))}
  if(bones.Spine1)bones.Spine1.rotateY(c.twist*.55)
  // The sampled shallow pickup pose already bends the torso.
  worker.updateWorldMatrix(true,true)
  updateConveyorProduct(root,frame,c)
  const part=root.getObjectByName('conveyor_product'),carton=root.getObjectByName('packing_carton')
  if(operation.line){part.visible=false;carton.visible=false}
  if(c.holding){
    const forward=new Vector3(0,0,1).transformDirection(worker.matrixWorld)
    for(const [side,sign] of [['Right',1],...((c.role==='inspect'&&c.part[1]>1.25)||(c.holdingCarton)?[['Left',-1]]:[])]){
      const target=c.holdingCarton?carton.localToWorld(new Vector3(sign*.15,0,0)):part.localToWorld(new Vector3(sign*.075,0,0))
      gripTool(bones,side,target,new Vector3(0,-1,0),forward)
    }
  }
  if(c.stage==='fold'||c.stage==='seal'){
    const f=c.stage==='seal'?smooth(2.5,2.9,c.t):c.close
    for(const [side,sign] of [['Right',1],['Left',-1]]){
      const target=carton.localToWorld(new Vector3(c.stage==='seal'?sign*.035:sign*.14*(1-f),.11,c.stage==='seal'?-.09+.18*f:0))
      gripTool(bones,side,target,new Vector3(0,-1,0),new Vector3(0,0,-1).transformDirection(frame.matrixWorld))
    }
  }
  if(c.holding||['reach','fold','seal'].includes(c.stage))lookAtWorkTarget(bones,frame.localToWorld(new Vector3(...(c.role==='pack'&&c.t>=1.6?c.carton:c.part))))
  return c
}

export function updateConveyorProduct(root,frame,c){
  const part=root.getObjectByName('conveyor_product');part.visible=c.visible
  part.position.copy(root.worldToLocal(frame.localToWorld(new Vector3(...c.part))))
  const q=frame.getWorldQuaternion(new Quaternion()).multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),c.turn))
  part.quaternion.copy(root.getWorldQuaternion(new Quaternion()).invert().multiply(q));part.updateWorldMatrix(true,true)
  part.getObjectByName('reject_mark').visible=c.role==='inspect'&&c.reject
  const carton=root.getObjectByName('packing_carton');carton.visible=(c.role==='pack'||c.role==='dispatch')&&c.cartonVisible
  carton.position.copy(root.worldToLocal(frame.localToWorld(new Vector3(...c.carton))));carton.quaternion.copy(root.getWorldQuaternion(new Quaternion()).invert().multiply(frame.getWorldQuaternion(new Quaternion()).multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),c.cartonYaw??0))))
  for(const sign of [-1,1])carton.getObjectByName('carton_flap_'+sign).rotation.z=sign*Math.PI*c.close
  carton.getObjectByName('carton_tape').visible=c.t>=2.9;carton.updateWorldMatrix(true,true)
}

export function conveyorStationCycle(operation,time){
  const lane=operation.lane??0,c=conveyorCycle(operation.kind,time,(operation.phase??0)-lane*10)
  c.item=c.item*2+lane;c.lane=lane
  if(c.item<0){c.holding=false;c.visible=false;c.cartonVisible=false;c.stage='wait';c.poseTime=undefined;c.twist=0;c.lean=0}
  const offset=(c.role==='pack'?-.45:0)+lane*CONVEYOR.stagger
  if(lane){
    c.worker=[-.18,0,-.64];c.yaw=0
    c.part=c.part.map((v,i)=>i===1?v:-v);c.carton=c.carton.map((v,i)=>i===1?v:-v)
    if(c.stage==='feed'||c.role==='inspect'&&c.t>=4&&!c.reject)c.part[0]*=-1
    c.turn+=Math.PI;c.cartonYaw=Math.PI
  }
  c.worker[0]+=offset;c.part=[c.part[0]+offset,c.part[1],c.part[2]];c.carton=[c.carton[0]+offset,c.carton[1],c.carton[2]]
  if(c.role==='pack'&&c.stage==='dispatch')c.carton=[Math.min(1.36,offset+(c.t-5)*CONVEYOR.speed),.897,lane?-.12:.12]
  return c
}
export function conveyorLineItems(time){
  const active=[]
  for(const lane of [0,1])for(const role of ['feed','inspect','pack']){
    const c=conveyorStationCycle({kind:'conveyor_'+role,lane},time)
    // Inspect -> pack distance is 55 cm shorter after moving packing upstream.
    if(role==='inspect'&&!c.reject&&c.t>=15.9)c.visible=false
    if(c.visible||c.cartonVisible)active.push(c)
  }
  return active
}
