import { Group, Matrix4, Mesh, MeshStandardMaterial, SphereGeometry, Vector3, Quaternion, BoxGeometry, Euler } from 'three'
import { detailBuilder } from './referenceProps.js'
import { reachHand } from './carryMotion.js'
import { gripTool, PALM_GRIP } from './handGrip.js'
const dark=new MeshStandardMaterial({name:'torch_rubber',color:'#242a2e',roughness:.7})
const steel=new MeshStandardMaterial({name:'torch_steel',color:'#a4aeb2',metalness:.8,roughness:.3})
const copper=new MeshStandardMaterial({name:'torch_copper',color:'#ad7445',metalness:.7,roughness:.4})
const arc=new MeshStandardMaterial({color:'#f3faff',emissive:'#8bcfff',emissiveIntensity:5,toneMapped:false})
const ember=new MeshStandardMaterial({color:'#ffb148',emissive:'#ff8b20',emissiveIntensity:3,toneMapped:false})
export function createWeldingTools(head) {
  const root=new Group(),torch=new Group();torch.name='welding_torch';root.add(torch)
  const b=detailBuilder(torch,'mig_torch')
  // 손잡이(앞쪽이 길어 엄지를 얹을 자리가 있음) + 아래쪽 방아쇠
  b.cyl(dark,.023,.19,[0,0,.05],[Math.PI/2,0,0]);b.box(dark,[.016,.02,.05],[0,.024,.045])
  b.tube(steel,[[0,0,.145],[0,0,.17],[0,.018,.215],[0,.018,.265]],.010)
  b.cyl(copper,.017,.067,[0,.018,.294],[Math.PI/2,0,0]);b.cyl(dark,.012,.005,[0,.018,.329],[Math.PI/2,0,0])
  b.cyl(copper,.002,.009,[0,.018,.335],[Math.PI/2,0,0]);b.finish()
  const sleeve=new Group();sleeve.name='two_hand_grip_sleeve';sleeve.visible=false;torch.add(sleeve)
  const sleeveBuild=detailBuilder(sleeve,'rear_grip');sleeveBuild.cyl(dark,.023,.10,[0,0,-.09],[Math.PI/2,0,0]);sleeveBuild.finish()
  const tip=new Group();tip.name='torch_tip';tip.position.set(0,.018,.34);torch.add(tip)
  const contact=new Group();contact.name='weld_contact';root.add(contact)
  const core=new Mesh(new SphereGeometry(.009,10,8),arc);core.name='weld_arc';contact.add(core)
  for(let i=0;i<14;i++){const p=new Mesh(new SphereGeometry(.0018,5,4),ember);p.name=`spark_${i}`;contact.add(p)}
  const cable=new Group();cable.name='torch_cable';root.add(cable)
  for(let i=0;i<15;i++){const link=new Mesh(new BoxGeometry(.012,.012,1),dark);link.name=`cable_${i}`;cable.add(link)}
  if(head && !head.getObjectByName('welding_face_shield')){
    const mask=new Group();mask.name='welding_face_shield';head.add(mask)
    const m=detailBuilder(mask,'weld_mask');m.box(dark,[.22,.27,.04],[0,.08,.166]);m.box(dark,[.25,.05,.07],[0,.20,.15]);
    const filter=new MeshStandardMaterial({name:'welding_filter',color:'#152e29',metalness:.2,roughness:.23})
    m.box(steel,[.16,.075,.008],[0,.10,.191]);m.box(filter,[.14,.058,.004],[0,.10,.197]);m.finish()
  }
  return root
}
// 엄지를 토치 쪽으로 뻗고 네 손가락으로 손잡이를 감싸 쥐는 손(실제 MIG 토치 잡는 법).
// Ch17 오른손 기준(+X 엄지 쪽, +Y 손가락, +Z 손바닥): 주먹 속 손잡이 중심 HANDLE_C, 손잡이 축 HANDLE_AXIS.
const HANDLE_C=new Vector3(0,.065,.032),HANDLE_AXIS=new Vector3(1,.6,0).normalize(),HANDLE_THETA=Math.atan2(HANDLE_AXIS.y,HANDLE_AXIS.x)
const TORCH_GRIP=.03
const FINGER_WRAP={Index:[.7,1.15,.9],Middle:[1.35,.8,.9],Ring:[1.6,.45,.5],Pinky:[1.6,.5,.5]}
const TORCH_IN_HAND=(()=>{ // 손 좌표계에서 토치 기준점·방향(+z 손잡이 축, +y 손가락 쪽 = 구스넥이 휘는 쪽)
 const z=HANDLE_AXIS.clone(),y=new Vector3(0,1,0).addScaledVector(z,-z.y).normalize(),x=new Vector3().crossVectors(y,z)
 const q=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z))
 const origin=HANDLE_C.clone().addScaledVector(z,-TORCH_GRIP)
 return{q,origin,tip:new Vector3(0,.018,.34).applyQuaternion(q).add(origin)}
})()
const _m=new Matrix4(),_s=new Vector3(),_hq=new Quaternion(),_pq=new Quaternion()
function alignArmBone(bone,along,across){
 const axisY=along.clone().normalize(),axisX=across.clone().addScaledVector(axisY,-across.dot(axisY)).normalize()
 const axisZ=new Vector3().crossVectors(axisX,axisY)
 const orientation=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(axisX,axisY,axisZ))
 bone.quaternion.copy(bone.parent.getWorldQuaternion(new Quaternion()).invert().multiply(orientation))
 bone.updateWorldMatrix(false,true)
}
function thumbGrip(bones,target,direction,worker){
 const hand=bones.RightHand,arm=bones.RightArm,D=direction.clone().normalize()
 arm.updateWorldMatrix(true,false)
 const shoulder=arm.getWorldPosition(new Vector3()),flatD=new Vector3(0,0,1).transformDirection(worker.matrixWorld),out=new Vector3(-1,0,0).transformDirection(worker.matrixWorld)
 const elbow=shoulder.clone().add(new Vector3(0,-.12,0)).addScaledVector(out,.08).addScaledVector(flatD,-.24)
 const sn=Math.sin(HANDLE_THETA),cs=Math.cos(HANDLE_THETA)
 hand.getWorldScale(_s)
 const X=new Vector3()
 {
  const perp=new Vector3().crossVectors(D,out).normalize()
  const Y=D.clone().multiplyScalar(sn).addScaledVector(perp,cs)
  X.copy(D).addScaledVector(Y,-sn).divideScalar(cs).normalize()
  const Z=new Vector3().crossVectors(X,Y)
  _hq.setFromRotationMatrix(_m.makeBasis(X,Y,Z))
  const wristPos=target.clone().sub(TORCH_IN_HAND.tip.clone().multiply(_s).applyQuaternion(_hq))
  reachHand(bones,'Right',wristPos,1,elbow)
 }
 const fore=bones.RightForeArm,elbowPos=fore.getWorldPosition(new Vector3()),handPos=hand.getWorldPosition(new Vector3())
 const upper=elbowPos.clone().sub(shoulder).normalize(),lower=handPos.clone().sub(elbowPos).normalize()
 const hinge=new Vector3().crossVectors(upper,lower).normalize()
 alignArmBone(arm,upper,hinge)
 alignArmBone(fore,lower,X)
 hand.parent.getWorldQuaternion(_pq).invert();hand.quaternion.copy(_pq.multiply(_hq));hand.updateWorldMatrix(false,true)
 // 손잡이가 손바닥을 비스듬히 지나가므로(검지 쪽은 높게, 새끼 쪽은 손바닥 아래로) 손가락마다 감는 각도가 다르다.
 // 각 마디가 손잡이 표면에 닿도록 맞춘 값
 for(const [f,a] of Object.entries(FINGER_WRAP))for(let i=0;i<3;i++)bones[`RightHand${f}${i+1}`]?.rotation.set(a[i],0,0)
 // 엄지는 감지 않고 손잡이 위를 따라 토치 쪽으로 뻗는다
 const thumb=bones.RightHandThumb1
 if(thumb){
  const offset=thumb.position.clone().sub(HANDLE_C),along=offset.dot(HANDLE_AXIS)
  const radial=offset.clone().addScaledVector(HANDLE_AXIS,-along),radius=.03,length=bones.RightHandThumb2.position.length()
  const advance=Math.sqrt(Math.max(0,length*length-(radial.length()-radius)**2))
  const knuckle=HANDLE_C.clone().addScaledVector(HANDLE_AXIS,along+advance).addScaledVector(radial.normalize(),radius)
  thumb.quaternion.setFromUnitVectors(bones.RightHandThumb2.position.clone().normalize(),knuckle.sub(thumb.position).normalize())
  const parentRotation=thumb.quaternion.clone()
  for(let joint=2;joint<=3;joint++){
   const bone=bones[`RightHandThumb${joint}`],next=bones[`RightHandThumb${joint+1}`]
   bone.quaternion.setFromUnitVectors(next.position.clone().normalize(),HANDLE_AXIS.clone().applyQuaternion(parentRotation.clone().invert()))
   parentRotation.multiply(bone.quaternion)
  }
 }
 hand.updateWorldMatrix(false,true)
 const origin=hand.localToWorld(TORCH_IN_HAND.origin.clone()),tip=hand.localToWorld(TORCH_IN_HAND.tip.clone())
 const axis=new Vector3(0,0,1).applyQuaternion(TORCH_IN_HAND.q).applyQuaternion(_hq)
 return{origin,quaternion:_hq.clone().multiply(TORCH_IN_HAND.q),tip,back:origin.clone().addScaledVector(axis,-.04)}
}
const target=new Vector3(),wrist=new Vector3(),end=new Vector3(),aim=new Vector3(),local=new Vector3(),previous=new Vector3(),next=new Vector3(),delta=new Vector3()
function leftTorchGrip(bones,held){
 const hand=bones.LeftHand,axis=new Vector3(-1,.6,0).normalize(),center=HANDLE_C.clone()
 const vertical=new Vector3(0,1,0).addScaledVector(axis,-axis.y).normalize()
 const across=new Vector3().crossVectors(vertical,axis)
 const localRotation=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(across,vertical,axis))
 const orientation=held.quaternion.clone().multiply(localRotation.invert())
 const size=hand.getWorldScale(new Vector3())
 const contact=new Vector3(0,0,-.065).multiply(size).applyQuaternion(held.quaternion).add(held.origin)
 const goal=contact.clone().sub(center.clone().multiply(size).applyQuaternion(orientation))
 reachHand(bones,'Left',goal)
 const fore=bones.LeftForeArm,lower=hand.getWorldPosition(new Vector3()).sub(fore.getWorldPosition(new Vector3()))
 alignArmBone(fore,lower,new Vector3(1,0,0).applyQuaternion(orientation))
 hand.quaternion.copy(hand.parent.getWorldQuaternion(new Quaternion()).invert().multiply(orientation))
 for(const [finger,angles]of Object.entries(FINGER_WRAP))for(let joint=0;joint<3;joint++)bones[`LeftHand${finger}${joint+1}`]?.rotation.set(angles[joint],0,0)
 const thumb=bones.LeftHandThumb1
 if(thumb){
  const offset=thumb.position.clone().sub(center),along=offset.dot(axis)
  const radial=offset.clone().addScaledVector(axis,-along),radius=.03,length=bones.LeftHandThumb2.position.length()
  const advance=Math.sqrt(Math.max(0,length*length-(radial.length()-radius)**2))
  const knuckle=center.clone().addScaledVector(axis,along+advance).addScaledVector(radial.normalize(),radius)
  thumb.quaternion.setFromUnitVectors(bones.LeftHandThumb2.position.clone().normalize(),knuckle.sub(thumb.position).normalize())
  const parentRotation=thumb.quaternion.clone()
  for(let joint=2;joint<=3;joint++){
   const bone=bones[`LeftHandThumb${joint}`],next=bones[`LeftHandThumb${joint+1}`]
   bone.quaternion.setFromUnitVectors(next.position.clone().normalize(),axis.clone().applyQuaternion(parentRotation.clone().invert()))
   parentRotation.multiply(bone.quaternion)
  }
 }
 hand.updateWorldMatrix(false,true)
}
const forward=new Vector3(0,0,1),rotation=new Quaternion()
export function weldingWorkAt(time){
 const phase=((time%12)+12)%12,smooth=value=>value*value*(3-2*value)
 const travel=phase<7?smooth(phase/7):phase<8?1:phase<11?1-smooth((phase-8)/3):0
 const lift=phase<7?0:phase<8?smooth(phase-7):phase<11?1:1-smooth(phase-11)
 return {target:[.06+.12*travel,.867+.04*lift,-.325],direction:[-.08,-.06,-.995],thumbGrip:true,lean:.75-.12*lift,arcOn:phase<7,supportWrist:true,lookAtSeam:true}
}
export function updateWeldingTools(root,worker,bones,time,attached=true,options={}) {
  if(bones.Spine && !options.reacting){
    root.userData.spineBase ??= bones.Spine.quaternion.clone()
    bones.Spine.quaternion.copy(root.userData.spineBase).multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),options.lean ?? .20))
  }
  worker.updateWorldMatrix(true,true)
  const source=options.source ?? (attached?worker.parent:worker)
  // Seam is fixed to the steel coupon, in the TABLE frame, not the animated hand.
  const x=(options.seamX??.05)+Math.sin(time*.35)*(options.seamTravel??.13)
  target.set(...(options.target ?? [x,options.seamY ?? .867,options.seamZ ?? -.325]));source.localToWorld(target)
  if(options.lookAtSeam&&bones.Head){
   const head=bones.Head,actorRotation=worker.getWorldQuaternion(new Quaternion())
   const gaze=target.clone().sub(head.getWorldPosition(new Vector3())).applyQuaternion(actorRotation.clone().invert())
   const pitch=Math.max(.15,Math.min(.55,Math.atan2(-gaze.y,Math.hypot(gaze.x,gaze.z))))
   const yaw=Math.max(-.25,Math.min(.25,Math.atan2(gaze.x,gaze.z)))
   const facing=actorRotation.multiply(new Quaternion().setFromEuler(new Euler(pitch,yaw,0,'YXZ')))
   head.quaternion.copy(head.parent.getWorldQuaternion(new Quaternion()).invert().multiply(facing))
   head.updateWorldMatrix(false,true)
  }
  const direction=new Vector3(...(options.direction ?? [-.20,-.48,-.854])).normalize().transformDirection(source.matrixWorld)
  const desired=target.clone().addScaledVector(direction,-.39)
  let held=null
  if(options.reacting) wrist.copy(bones.RightHand.localToWorld(PALM_GRIP.clone()))
  else if(options.thumbGrip) held=thumbGrip(bones,target,direction,worker)
  else if(options.naturalGrip){
   // 손목은 자연스러운 각도 그대로 두고, 토치 손잡이가 손바닥을 가로질러(엄지·검지 쪽으로) 빠져나가게 쥔다.
   // 그 상태에서 노즐 끝이 용접 지점에 닿도록 손 위치를 몇 번 고쳐 맞춘다.
   const goal=desired.clone(),across=new Vector3(),along=new Vector3()
   for(let k=0;k<5;k++){
    wrist.copy(gripTool(bones,'Right',goal,direction,new Vector3(0,-1,0)))
    const e=bones.RightHand.matrixWorld.elements
    across.set(-e[0],-e[1],-e[2]).normalize();along.set(e[4],e[5],e[6]).normalize()
    const tip=wrist.clone().addScaledVector(across.addScaledVector(along,.7).normalize(),.36)
    goal.add(target.clone().sub(tip))
   }
  }
  else wrist.copy(gripTool(bones,'Right',desired,direction,new Vector3(0,-1,0)))
  // Support the torch hand from its own side instead of crossing wrists.
  if(!options.reacting&&options.twoHandGrip&&held){
   leftTorchGrip(bones,held)
  }
  else if(!options.reacting&&options.supportWrist){
   const support=bones.RightHand.getWorldPosition(new Vector3()).add(new Vector3(.08,-.035,-.04).transformDirection(worker.matrixWorld).multiplyScalar(.095))
   gripTool(bones,'Left',support,new Vector3(0,0,1).transformDirection(worker.matrixWorld),new Vector3(-1,.2,0).transformDirection(worker.matrixWorld),false,1.2,'relaxed')
  }
  else if(!options.reacting&&options.leftFlat){
   // 왼손은 작업물(강판) 위에 손바닥을 펴서 얹어 눌러 잡는다
   const q=source.getWorldQuaternion(new Quaternion())
   local.set(...options.leftFlat);source.localToWorld(local)
   gripTool(bones,'Left',local,new Vector3(-1,0,0).applyQuaternion(q),new Vector3(0,0,-1).applyQuaternion(q).add(new Vector3(0,-(options.leftSlope??.05),0)),false,1.6,'flat')
  }
  else if(!options.reacting){local.set(...(options.leftTarget ?? [x-.17,1.10,.13]));source.localToWorld(local);reachHand(bones,'Left',local)}
  const torch=root.getObjectByName('welding_torch')
  torch.getObjectByName('two_hand_grip_sleeve').visible=!!options.twoHandGrip
  if(held){
   // 토치를 손에 고정: 손잡이가 주먹 속을 지나고, 노즐 끝(실제 위치)에 아크가 생긴다
   wrist.copy(options.twoHandGrip?new Vector3(0,0,-.14).multiply(bones.RightHand.getWorldScale(new Vector3())).applyQuaternion(held.quaternion).add(held.origin):held.back);root.worldToLocal(wrist)
   end.copy(held.tip);root.worldToLocal(end)
   torch.position.copy(held.origin);root.worldToLocal(torch.position)
   torch.quaternion.copy(root.getWorldQuaternion(rotation).invert().multiply(held.quaternion));torch.scale.copy(bones.RightHand.getWorldScale(new Vector3())).divide(root.getWorldScale(new Vector3()))
  } else {
   root.worldToLocal(wrist)
   end.copy(target);root.worldToLocal(end)
   torch.position.copy(wrist)
   // Orient the actual nozzle endpoint to the weld, including the bent neck.
   aim.subVectors(end,wrist);const length=aim.length()
   const nozzleZ=Math.sqrt(Math.max(.0001,length*length-.018*.018))
   rotation.setFromUnitVectors(new Vector3(0,.018,nozzleZ).normalize(),aim.normalize());torch.quaternion.copy(rotation);torch.scale.set(1,1,nozzleZ/.34)
  }
  if(options.reacting){
    root.getWorldQuaternion(rotation).invert()
    torch.quaternion.copy(rotation.multiply(bones.RightHand.getWorldQuaternion(new Quaternion())).multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-Math.PI/2)))
    torch.scale.setScalar(1)
  }
  const contact=root.getObjectByName('weld_contact');contact.position.copy(end)
  const on=!options.reacting && (options.arcOn ?? (time%6<4.5));contact.visible=on
  contact.children[0].scale.setScalar(.8+.25*Math.sin(time*45))
  for(let i=1;i<contact.children.length;i++){const p=contact.children[i],age=(time*2.1+i*.071)%1,a=i*2.399;p.position.set(Math.cos(a)*age*.16,.07*age-.16*age*age,Math.sin(a)*age*.11);p.visible=p.position.y>-.008;p.scale.setScalar(1-age*.7)}
  // A curved flexible lead runs back to the welder connector, not a rigid rod.
  local.set(...(options.connector ?? [.99,.27,-.13]));source.localToWorld(local);root.worldToLocal(local)
  previous.copy(wrist)
  const links=root.getObjectByName('torch_cable').children
  links.forEach((link,i)=>{const t=(i+1)/links.length;next.copy(wrist).lerp(local,t);next.y-=Math.sin(t*Math.PI)*.28;delta.subVectors(next,previous);link.position.copy(previous).add(next).multiplyScalar(.5);link.quaternion.setFromUnitVectors(forward,delta.clone().normalize());link.scale.z=delta.length();previous.copy(next)})
  return root
}
