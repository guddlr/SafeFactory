import { Group, Mesh, MeshStandardMaterial, SphereGeometry, Vector3, Quaternion, BoxGeometry } from 'three'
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
  b.cyl(dark,.023,.14,[0,0,.025],[Math.PI/2,0,0]);b.box(dark,[.023,.016,.065],[0,-.024,.03])
  b.tube(steel,[[0,0,.095],[0,0,.15],[0,.018,.20],[0,.018,.265]],.010)
  b.cyl(copper,.017,.067,[0,.018,.294],[Math.PI/2,0,0]);b.cyl(dark,.012,.005,[0,.018,.329],[Math.PI/2,0,0])
  b.cyl(copper,.002,.009,[0,.018,.335],[Math.PI/2,0,0]);b.finish()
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
const target=new Vector3(),wrist=new Vector3(),end=new Vector3(),aim=new Vector3(),local=new Vector3(),previous=new Vector3(),next=new Vector3(),delta=new Vector3()
const forward=new Vector3(0,0,1),rotation=new Quaternion()
export function updateWeldingTools(root,worker,bones,time,attached=true,options={}) {
  if(bones.Spine && !options.reacting){
    root.userData.spineBase ??= bones.Spine.quaternion.clone()
    bones.Spine.quaternion.copy(root.userData.spineBase).multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),.20))
  }
  worker.updateWorldMatrix(true,true)
  const source=options.source ?? (attached?worker.parent:worker)
  // Seam is fixed to the steel coupon, in the TABLE frame, not the animated hand.
  const x=.05+Math.sin(time*.35)*.13
  target.set(...(options.target ?? [x,.867,-.325]));source.localToWorld(target)
  const direction=new Vector3(...(options.direction ?? [-.20,-.48,-.854])).normalize().transformDirection(source.matrixWorld)
  const desired=target.clone().addScaledVector(direction,-.39)
  if(options.reacting) wrist.copy(bones.RightHand.localToWorld(PALM_GRIP.clone()))
  else wrist.copy(gripTool(bones,'Right',desired,direction,new Vector3(0,-1,0)))
  // Support the torch hand from its own side instead of crossing wrists.
  if(!options.reacting){local.set(...(options.leftTarget ?? [x-.17,1.10,.13]));source.localToWorld(local);reachHand(bones,'Left',local)}
  root.worldToLocal(wrist)
  end.copy(target);root.worldToLocal(end)
  const torch=root.getObjectByName('welding_torch');torch.position.copy(wrist)
  // Orient the actual nozzle endpoint to the weld, including the bent neck.
  aim.subVectors(end,wrist);const length=aim.length()
  const nozzleZ=Math.sqrt(Math.max(.0001,length*length-.018*.018))
  rotation.setFromUnitVectors(new Vector3(0,.018,nozzleZ).normalize(),aim.normalize());torch.quaternion.copy(rotation);torch.scale.set(1,1,nozzleZ/.34)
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
