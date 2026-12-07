import {Group,Mesh,MeshStandardMaterial,TorusGeometry,CylinderGeometry,BoxGeometry,TubeGeometry,CatmullRomCurve3,Vector3,Quaternion} from 'three'
import {detailBuilder} from './referenceProps.js'

export const ROOF_PITCH=Math.atan(.14)
export const roofHeight=z=>z>=-4?2.4-.14*z:2.68+.14*(z+6)
export const ROOF_SAFE_STAND=[-2.8,roofHeight(.8)+.02,.8]
export const WALKWAY={width:1.5,length:3.1,base:2.55,top:.025}
export const ROOF_ANCHOR=[-4.6,roofHeight(-1.1)+.32,-1.1]
export function roofActionPoint(action){
  if(action==='install')return [0,roofHeight(0)+.06,0]
  if(action==='lock')return [...ROOF_ANCHOR]
  return null
}
export function roofWalkwayHeight(xpos,zpos){
  const localZ=(zpos+Math.sin(ROOF_PITCH)*WALKWAY.top)/Math.cos(ROOF_PITCH)
  if(Math.abs(xpos)>WALKWAY.width/2||Math.abs(localZ)>WALKWAY.length/2)return null
  return WALKWAY.base+WALKWAY.top/Math.cos(ROOF_PITCH)-.14*zpos
}
const metal=new MeshStandardMaterial({name:'roof_walkway_galvanized',color:'#a3acb0',metalness:.8,roughness:.48})
const dark=new MeshStandardMaterial({name:'roof_safety_bracket',color:'#35434b',metalness:.65,roughness:.5})
const webbing=new MeshStandardMaterial({name:'harness_webbing',color:'#d4b936',roughness:.86})
const ropeMaterial=new MeshStandardMaterial({name:'safety_lanyard',color:'#d6ab35',roughness:.8})

export function createRoofWalkway(){
  const root=new Group();root.name='roof_load_walkway';root.userData.noCollide=true
  root.position.y=WALKWAY.base;root.rotation.x=ROOF_PITCH
  const build=detailBuilder(root,'roof_walkway')
  for(const xpos of [-.73,.73])build.box(dark,[.04,.065,3.1],[xpos,-.0075,0])
  for(let zpos=-1.52;zpos<1.54;zpos+=.075)build.box(metal,[1.46,.045,.012],[0,.0025,zpos])
  for(const xpos of [-.48,-.24,0,.24,.48])build.box(metal,[.008,.012,3.06],[xpos,.016,0])
  for(const zpos of [-1.10,1.10]){
    build.box(dark,[1.7,.045,.075],[0,-.05,zpos])
    for(const xpos of [-.78,.78]){
      build.box(metal,[.15,.022,.20],[xpos,-.088,zpos])
      build.box(dark,[.045,.065,.10],[xpos,-.058,zpos])
      for(const offset of [-.055,.055])build.cyl(metal,.012,.018,[xpos,-.071,zpos+offset])
    }
  }
  build.finish();return root
}

export function createWorkerHarness(bones){
  const ringCurve=new CatmullRomCurve3([[-.025,-.022,0],[.025,-.022,0],[.030,.008,0],[0,.038,0],[-.030,.008,0]].map(point=>new Vector3(...point)),true,'centripetal')
  const attachments=[],torso=new Group(),ring=new Mesh(new TubeGeometry(ringCurve,32,.005,8,true),metal)
  torso.name='fall_arrest_harness';ring.name='harness_dorsal_ring';ring.position.set(0,.025,-.145);torso.add(ring)
  const straps=detailBuilder(torso,'harness_straps')
  straps.box(dark,[.21,.19,.018],[0,.015,-.125])
  straps.box(webbing,[.16,.12,.008],[0,.035,-.139])
  const ribbon=points=>{
    for(let index=1;index<points.length;index++){
      const start=new Vector3(...points[index-1]),end=new Vector3(...points[index]),delta=end.clone().sub(start),center=start.add(end).multiplyScalar(.5)
      const rotation=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),delta.clone().normalize())
      straps.add(webbing,new BoxGeometry(.035,delta.length()+.008,.006).applyQuaternion(rotation).translate(...center.toArray()))
    }
  }
  for(const side of [-1,1]){
    ribbon([[side*.14,-.28,.12],[side*.16,.10,.12],[side*.12,.17,0],[side*.10,.09,-.13],[0,.025,-.14],[-side*.13,-.28,-.12]])
    straps.box(dark,[.05,.055,.018],[side*.145,-.12,.135])
  }
  ribbon([[-.16,-.10,.13],[0,-.10,.15],[.16,-.10,.13]])
  straps.box(metal,[.045,.032,.012],[0,-.10,.16])
  straps.finish()
  const attach=(bone,object)=>{if(bone){bone.add(object);attachments.push(object)}}
  attach(bones.Spine2,torso)
  const belt=new Group(),build=detailBuilder(belt,'harness_belt')
  build.tube(webbing,Array.from({length:17},(_,index)=>{const angle=index*Math.PI/8;return [Math.cos(angle)*.18,.045,Math.sin(angle)*.13]}),.018)
  build.box(metal,[.06,.045,.015],[0,.045,.143]);build.finish();attach(bones.Hips,belt)
  for(const side of ['Left','Right']){
    const loop=new Mesh(new TorusGeometry(.10,.014,8,24),webbing);loop.rotation.x=Math.PI/2;loop.position.y=-.15;attach(bones[`${side}UpLeg`],loop)
  }
  return {ring,dispose(){for(const object of attachments){object.removeFromParent();object.traverse(child=>child.geometry?.dispose())}}}
}

export function createRoofLifeline(){
  const root=new Group();root.name='roof_lifeline';root.userData.noCollide=true
  const build=detailBuilder(root,'roof_lifeline')
  const lineY=roofHeight(-1.1)+.32
  for(const xpos of [-4.6,4.6]){
    build.box(metal,[.34,.025,.24],[xpos,roofHeight(-1.1)+.045,-1.1])
    build.cyl(dark,.028,.27,[xpos,lineY-.135,-1.1])
    for(const offset of [-.12,.12])build.cyl(metal,.012,.02,[xpos+offset,roofHeight(-1.1)+.07,-1.1])
  }
  build.tube(metal,[[-4.6,lineY,-1.1],[0,lineY-.025,-1.1],[4.6,lineY,-1.1]],.005)
  build.finish()
  const anchor=new Mesh(new TorusGeometry(.045,.009,8,20),metal);anchor.name='roof_independent_anchor';anchor.position.set(...ROOF_ANCHOR);root.add(anchor)
  const slider=new Mesh(new TorusGeometry(.025,.007,8,16),metal);slider.name='lifeline_slider';root.add(slider)
  const tether=new Group();tether.name='worker_lanyard';root.add(tether)
  const geometry=new CylinderGeometry(.009,.009,1,8)
  for(let index=0;index<16;index++)tether.add(new Mesh(geometry,ropeMaterial))
  return root
}

export function updateRoofLifeline(root,ring){
  const tether=root.getObjectByName('worker_lanyard'),slider=root.getObjectByName('lifeline_slider')
  tether.visible=!!ring;slider.visible=!!ring
  if(!ring)return
  const end=root.worldToLocal(ring.getWorldPosition(new Vector3()))
  const start=new Vector3(Math.max(-4.55,Math.min(4.55,end.x)),roofHeight(-1.1)+.30,-1.1)
  slider.position.copy(start)
  const axis=new Vector3(0,1,0)
  const point=blend=>start.clone().lerp(end,blend).add(new Vector3(0,-.10*Math.sin(blend*Math.PI),0))
  tether.children.forEach((segment,index)=>{
    const first=point(index/16),last=point((index+1)/16),delta=last.clone().sub(first)
    segment.position.copy(first.add(last).multiplyScalar(.5));segment.scale.y=delta.length()
    segment.quaternion.copy(new Quaternion().setFromUnitVectors(axis,delta.normalize()))
  })
  root.userData.tetherEnd=end
}
