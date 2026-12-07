import { Group, Mesh, MeshStandardMaterial, CylinderGeometry, Quaternion, Matrix4, Vector3, BufferGeometry, Float32BufferAttribute, LineSegments, LineBasicMaterial } from 'three'
import { detailBuilder } from './referenceProps.js'
import { reachHand } from './carryMotion.js'
import { surfaceMaps } from './visualMaterials.js'

const steel=new MeshStandardMaterial({name:'grinding_brushed_steel',color:'#858b8b',metalness:.82,roughness:.48,...surfaceMaps('metal'),bumpScale:.0007})
const paint=new MeshStandardMaterial({name:'grinding_frame',color:'#365956',metalness:.35,roughness:.63,...surfaceMaps('paint'),bumpScale:.0005})
const rubber=new MeshStandardMaterial({name:'grinding_rubber',color:'#242729',roughness:.88})
const teal=new MeshStandardMaterial({name:'grinding_motor',color:'#286e72',metalness:.15,roughness:.48})
const abrasive=new MeshStandardMaterial({name:'grinding_abrasive',color:'#403e38',roughness:.95})
const red=new MeshStandardMaterial({name:'grinding_reel',color:'#a43c32',metalness:.25,roughness:.6})
const smooth=value=>{const blend=Math.max(0,Math.min(1,value));return blend*blend*(3-2*blend)}

export function grindingCycle(time,phase=0){
  const elapsed=((time+phase)%12+12)%12
  const contact=smooth(elapsed/2)*(1-smooth((elapsed-8)/2))
  const travel=.105*Math.sin(Math.PI*(elapsed-2)/3)
  return {t:elapsed,stage:elapsed<2?'lower':elapsed<8?'grind':elapsed<10?'lift':'inspect',worker:[0,0,.62],
    tool:[.05+travel*contact,1.034+.16*(1-contact),.28-.04*(1-contact)],tilt:.10*contact,contact:elapsed>=2&&elapsed<8}
}

export const GRINDER_HAND_CENTER=new Vector3(0,.065,.032)
function holdGrindingGrip(bones,side,worker,contact,direction,back){
  const hand=bones[`${side}Hand`],arm=bones[`${side}Arm`],fore=bones[`${side}ForeArm`]
  const axis=new Vector3(side==='Right'?1:-1,.6,0).normalize()
  const along=direction.clone().normalize(),normal=back.clone().addScaledVector(along,-back.dot(along)).normalize().negate()
  const perpendicular=new Vector3().crossVectors(normal,along)
  const across=along.clone().multiplyScalar(axis.x).addScaledVector(perpendicular,-axis.y)
  const fingers=along.clone().multiplyScalar(axis.y).addScaledVector(perpendicular,axis.x)
  const orientation=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(across,fingers,normal))
  const goal=contact.clone().sub(GRINDER_HAND_CENTER.clone().multiply(hand.getWorldScale(new Vector3())).applyQuaternion(orientation))
  const shoulder=worker.worldToLocal(arm.getWorldPosition(new Vector3()))
  const pole=worker.localToWorld(new Vector3(side==='Right'?-.34:.34,shoulder.y-.28,.22))
  reachHand(bones,side,goal,1,pole)
  const lower=hand.getWorldPosition(new Vector3()).sub(fore.getWorldPosition(new Vector3())).normalize()
  const lateral=across.clone().addScaledVector(lower,-across.dot(lower)).normalize()
  const foreRotation=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(lateral,lower,new Vector3().crossVectors(lateral,lower)))
  fore.quaternion.copy(fore.parent.getWorldQuaternion(new Quaternion()).invert().multiply(foreRotation));fore.updateWorldMatrix(false,true)
  hand.quaternion.copy(hand.parent.getWorldQuaternion(new Quaternion()).invert().multiply(orientation))
  for(const [finger,angles]of Object.entries({Index:[.7,1.15,.9],Middle:[1.35,.8,.9],Ring:[1.6,.45,.5],Pinky:[1.6,.5,.5]})){
    for(let joint=0;joint<3;joint++)bones[`${side}Hand${finger}${joint+1}`]?.rotation.set(angles[joint],0,0)
  }
  const thumb=bones[`${side}HandThumb1`]
  if(thumb){
    const offset=thumb.position.clone().sub(GRINDER_HAND_CENTER),distance=offset.dot(axis)
    const radial=offset.clone().addScaledVector(axis,-distance),radius=side==='Right'?.036:.027
    const length=bones[`${side}HandThumb2`].position.length(),advance=Math.sqrt(Math.max(0,length*length-(radial.length()-radius)**2))
    const knuckle=GRINDER_HAND_CENTER.clone().addScaledVector(axis,distance+advance).addScaledVector(radial.normalize(),radius)
    thumb.quaternion.setFromUnitVectors(bones[`${side}HandThumb2`].position.clone().normalize(),knuckle.sub(thumb.position).normalize())
    const parent=thumb.quaternion.clone()
    for(let joint=2;joint<=3;joint++){
      const bone=bones[`${side}HandThumb${joint}`],next=bones[`${side}HandThumb${joint+1}`]
      bone.quaternion.setFromUnitVectors(next.position.clone().normalize(),axis.clone().applyQuaternion(parent.clone().invert()));parent.multiply(bone.quaternion)
    }
  }
  hand.updateWorldMatrix(false,true)
}

export function configureGrindingBench(model){
  if(model.getObjectByName('grinding_bench'))return
  const body=model.getObjectByName('body')
  if(!body)return
  body.visible=false
  const bench=new Group();bench.name='grinding_bench';model.add(bench)
  const build=detailBuilder(bench,'grinding_bench')
  for(const xpos of [-.44,.44])for(const zpos of [-.23,.23]){
    build.box(paint,[.05,.80,.05],[xpos,.42,zpos])
    build.box(rubber,[.08,.025,.08],[xpos,.0125,zpos])
    build.cyl(steel,.012,.012,[xpos,.828,zpos])
  }
  build.box(steel,[1,.025,.55],[0,.82,0])
  build.box(paint,[.88,.035,.46],[0,.25,0])
  for(const zpos of [-.24,.24])build.box(paint,[.93,.09,.035],[0,.75,zpos])
  build.box(paint,[1,.34,.018],[0,1,-.28])
  for(const xpos of [-.49,.49])build.box(paint,[.018,.26,.42],[xpos,.96,-.06])
  build.box(rubber,[.86,.22,.004],[0,1.02,-.267])
  build.box(paint,[.23,.035,.22],[0,.852,-.015])
  build.cyl(steel,.075,.03,[0,.88,-.015])
  build.box(paint,[.30,.065,.16],[0,.919,-.01])
  for(const zpos of [-.08,.07])build.box(steel,[.30,.065,.025],[0,.946,zpos])
  build.box(steel,[.37,.018,.12],[0,.961,-.005])
  build.cyl(steel,.012,.19,[0,.916,.15],[Math.PI/2,0,0])
  build.cyl(steel,.009,.20,[0,.916,.245],[0,0,Math.PI/2])
  for(const xpos of [-.1,.1])build.cyl(rubber,.016,.015,[xpos,.916,.245],[0,0,Math.PI/2])
  for(let index=0;index<22;index++){
    const xpos=-.43+((index*37)%83)/100,zpos=-.2+((index*19)%39)/100
    build.box(steel,[.025+(index%4)*.012,.0006,.0008],[xpos,.833,zpos])
  }
  for(let index=0;index<3;index++)build.cyl(abrasive,.055,.008,[.28,.278+index*.01,.02])
  build.box(rubber,[.15,.025,.11],[-.27,.283,.03])
  build.finish()
  const reel=new Group();reel.name='grinding_cable_reel';model.add(reel)
  const spool=detailBuilder(reel,'grinding_reel')
  for(const zpos of [-.44,-.16])spool.cyl(red,.20,.02,[-1.1,.22,zpos],[Math.PI/2,0,0])
  spool.cyl(rubber,.14,.26,[-1.1,.22,-.3],[Math.PI/2,0,0])
  spool.tube(steel,[[-1.29,.02,-.12],[-1.29,.46,-.3],[-.91,.46,-.3],[-.91,.02,-.12]],.015)
  spool.box(rubber,[.22,.035,.035],[-1.1,.46,-.3])
  spool.box(steel,[.10,.12,.08],[-.91,.34,-.3])
  spool.finish()
}

export function createGrindingTools(){
  const root=new Group(),tool=new Group();tool.name='grinding_tool';root.add(tool)
  const build=detailBuilder(tool,'grinder')
  build.cyl(rubber,.029,.13,[0,0,0],[Math.PI/2,0,0])
  build.cyl(teal,.036,.13,[0,0,.12],[Math.PI/2,0,0])
  build.box(steel,[.075,.055,.075],[0,-.005,.21])
  build.cyl(steel,.022,.035,[0,-.04,.23])
  build.add(rubber,new CylinderGeometry(.062,.062,.018,24,1,true,Math.PI/2,Math.PI).translate(0,-.052,.23))
  build.cyl(rubber,.016,.13,[.095,0,.185],[0,0,Math.PI/2])
  build.cyl(steel,.023,.008,[.035,0,.185],[0,0,Math.PI/2])
  build.box(rubber,[.02,.008,.034],[0,.036,.115])
  for(let index=0;index<6;index++)build.box(rubber,[.004,.002,.026],[-.022+index*.009,.035,.08])
  build.finish()
  const disc=new Mesh(new CylinderGeometry(.057,.057,.007,32),abrasive);disc.name='grinding_disc';disc.position.set(0,-.064,.23);tool.add(disc)
  const hub=new Mesh(new CylinderGeometry(.012,.012,.009,12),steel);hub.position.y=-.004;disc.add(hub)
  const cable=new LineSegments(new BufferGeometry().setAttribute('position',new Float32BufferAttribute(new Float32Array(24*6),3)),new LineBasicMaterial({color:'#181b1c'}));cable.name='grinding_cord';cable.frustumCulled=false;root.add(cable)
  const sparks=new LineSegments(new BufferGeometry().setAttribute('position',new Float32BufferAttribute(new Float32Array(24*6),3)),new LineBasicMaterial({color:'#ffbd48',transparent:true,opacity:.95,toneMapped:false,depthWrite:false}));sparks.name='grinding_sparks';sparks.frustumCulled=false;root.add(sparks)
  return root
}

export function updateGrindingWorker(root,worker,bones,operation,time){
  const cycle=grindingCycle(time,operation.phase),frame=worker.parent,tool=root.getObjectByName('grinding_tool')
  if(operation.running===false)cycle.contact=false
  worker.position.set(...cycle.worker);worker.rotation.y=Math.PI
  bones.Spine?.rotateX(.55)
  worker.updateWorldMatrix(true,true)
  const orientation=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.PI).multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),cycle.tilt))
  const desired=frame.localToWorld(new Vector3(...cycle.tool)),forward=new Vector3(0,0,1).applyQuaternion(orientation).transformDirection(frame.matrixWorld)
  tool.position.copy(root.worldToLocal(desired))
  tool.quaternion.copy(root.getWorldQuaternion(new Quaternion()).invert().multiply(frame.getWorldQuaternion(new Quaternion())).multiply(orientation))
  tool.updateWorldMatrix(true,true)
  holdGrindingGrip(bones,'Right',worker,tool.localToWorld(new Vector3()),forward,new Vector3(-1,0,0).transformDirection(worker.matrixWorld))
  holdGrindingGrip(bones,'Left',worker,tool.localToWorld(new Vector3(.12,0,.185)),new Vector3(-1,0,0).transformDirection(tool.matrixWorld),new Vector3(0,1,0))
  root.getObjectByName('grinding_disc').rotation.y=cycle.contact?time*45:0
  const end=root.worldToLocal(tool.localToWorld(new Vector3(0,0,-.075))),start=root.worldToLocal(frame.localToWorld(new Vector3(.15,.9,.05)))
  const cord=root.getObjectByName('grinding_cord').geometry.attributes.position
  for(let index=0;index<25;index++){
    const blend=index/24,point=start.clone().lerp(end,blend);point.y-=Math.sin(blend*Math.PI)*.15
    if(index<24)cord.setXYZ(index*2,point.x,point.y,point.z)
    if(index>0)cord.setXYZ(index*2-1,point.x,point.y,point.z)
  }
  cord.needsUpdate=true
  const sparks=root.getObjectByName('grinding_sparks');sparks.visible=cycle.contact
  const origin=frame.worldToLocal(tool.localToWorld(new Vector3(.048,-.068,.23)))
  const positions=sparks.geometry.attributes.position
  for(let index=0;index<24;index++){
    const age=(time*2.4+index/24)%1,spread=.12+Math.sin(index*12.3)*.12
    for(let tip=0;tip<2;tip++){
      const progress=Math.max(0,age-tip*.13),point=root.worldToLocal(frame.localToWorld(new Vector3(origin.x-spread*progress,origin.y+.52*progress-.22*progress*progress,origin.z+(.12+.14*Math.sin(index*3.7))*progress)))
      positions.setXYZ(index*2+tip,point.x,point.y,point.z)
    }
  }
  positions.needsUpdate=true
  return cycle
}
