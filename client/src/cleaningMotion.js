import { Group, Mesh, MeshStandardMaterial, BoxGeometry, TorusGeometry, Vector3, Quaternion } from 'three'
import { detailBuilder } from './referenceProps.js'
import { gripTool } from './handGrip.js'
import { lookAtWorkTarget } from './workerPose.js'
const yellow=new MeshStandardMaterial({name:'cleaner_yellow_polymer',color:'#deb62e',roughness:.5})
const dark=new MeshStandardMaterial({name:'cleaner_moulded_pan',color:'#252c2e',roughness:.72})
const rubber=new MeshStandardMaterial({name:'cleaner_brush_fibres',color:'#3a4141',roughness:.96})
const steel=new MeshStandardMaterial({name:'cleaner_handle',color:'#b0b6b9',metalness:.8,roughness:.35})
const smooth=(a,b,t)=>{let f=Math.max(0,Math.min(1,(t-a)/(b-a)));return f*f*(3-2*f)}
const mix=(a,b,f)=>a+(b-a)*f
const plans=new WeakMap()
export function cleaningPlan(config){
  if(plans.has(config))return plans.get(config)
  let end=0;const phases=[]
  // Start by cleaning the first patch, then walk to the next; no initial lap.
  for(let i=0;i<config.patches.length;i++){
    const p=config.patches[i];phases.push({start:end,end:end+12,patch:i,stand:p.stand,yaw:p.yaw*Math.PI/180});end+=12
    const next=(i+1)%config.patches.length,path=config.legs[next]
    for(let j=1;j<path.length;j++){
      const a=path[j-1],b=path[j],duration=Math.hypot(b[0]-a[0],b[1]-a[1])/(config.speed??.8)
      if(duration<.001)continue
      phases.push({start:end,end:end+duration,from:a,to:b,patch:next});end+=duration
    }
  }
  const plan={phases,duration:end};plans.set(config,plan);return plan
}
export function cleaningCycle(config,time){
  const plan=cleaningPlan(config),t=((time%plan.duration)+plan.duration)%plan.duration
  const phase=plan.phases.find(p=>t<p.end)??plan.phases.at(-1),local=t-phase.start
  if(phase.from){const f=local/(phase.end-phase.start);return{worker:[mix(phase.from[0],phase.to[0],f),0,mix(phase.from[1],phase.to[1],f)],yaw:Math.atan2(phase.to[0]-phase.from[0],phase.to[1]-phase.from[1]),walk:true,patch:phase.patch,sweeping:false,t:local}}
  const c={worker:[phase.stand[0],0,phase.stand[1]],yaw:phase.yaw,walk:false,patch:phase.patch,t:local,sweeping:local>=2&&local<10}
  c.poseTime=local<2?mix(.4,1.30,smooth(0,2,local)):local<10?1.30:mix(1.30,.4,smooth(10,12,local));c.poseClip='pick_up'
  return c
}
export function cleaningToolPose(c){
  const stroke=Math.max(0,c.t-2),lane=Math.min(4,Math.floor(stroke/1.6)),phase=(stroke%1.6)/1.6
  const f=phase<.62?smooth(0,.62,phase):1-smooth(.62,1,phase)
  const contact=c.sweeping&&phase<.62
  const bend=c.walk?0:c.t<2?smooth(0,2,c.t):c.t>10?1-smooth(10,12,c.t):1
  const pan=[.18,mix(.18,.012,bend),.44]
  const startX=-.25+lane*.125
  let broom=c.walk?[-.22,.32,.35]:[mix(startX,.18,smooth(.8,1,f)),contact?.018:.018+.09*Math.sin(Math.PI*(phase-.62)/.38)**2,mix(.92,.60,Math.min(1,f/.8))]
  if(!c.walk)broom=broom.map((v,i)=>mix([-.22,.32,.35][i],v,bend))
  return{pan,broom,contact,lane}
}
export function createCleaningTools(){
  const root=new Group();root.name='cleaning_tools'
  const broom=new Group();broom.name='industrial_broom';root.add(broom);const b=detailBuilder(broom,'industrial_broom')
  b.box(yellow,[.29,.05,.065],[0,.105,0]);b.cyl(yellow,.026,.10,[0,.17,0]);b.cyl(steel,.012,1.12,[0,.73,0]);b.cyl(dark,.016,.20,[0,1.17,0])
  b.add(dark,new TorusGeometry(.015,.004,6,16).translate(0,1.295,0))
  // Separate tapered tufts with fine tips, not a solid black block.
  for(let col=0;col<28;col++)for(let row=0;row<4;row++){
    const x=-.14+col*.0104,z=-.026+row*.017
    b.tube(rubber,[[x,.086,z],[x*1.05,.04,z*1.2],[x*1.12,.008,z*1.4]],.003)
  }
  for(let i=0;i<8;i++)b.box(dark,[.20,.002,.001],[0,.115+i*.004,.033]);b.finish()
  const pan=new Group();pan.name='industrial_dustpan';root.add(pan);const p=detailBuilder(pan,'industrial_dustpan')
  p.box(dark,[.41,.015,.31],[0,.015,0]);p.box(dark,[.41,.19,.015],[0,.10,-.15])
  for(const x of [-.2,.2])p.box(dark,[.015,.16,.30],[x,.09,0])
  p.box(rubber,[.42,.006,.045],[0,.003,.164]);p.box(yellow,[.10,.08,.04],[0,.18,-.15])
  p.tube(yellow,[[0,.18,-.15],[0,.66,-.23],[0,.87,-.31]],.017)
  p.tube(dark,[[-.075,.86,-.31],[-.075,.93,-.31],[.075,.93,-.31],[.075,.86,-.31]],.016)
  for(const x of [-.18,.18]){p.cyl(rubber,.035,.025,[x,.035,-.16],[0,0,Math.PI/2]);p.cyl(steel,.010,.028,[x,.035,-.16],[0,0,Math.PI/2])}
  for(const x of [-.14,-.07,0,.07,.14])p.box(dark,[.008,.011,.22],[x,.027,-.02]);p.finish()
  const collected=new Group();collected.name='collected_debris';pan.add(collected)
  for(let i=0;i<12;i++){const bit=new Mesh(new BoxGeometry(.025,.012,.035),steel);bit.position.set(-.13+(i%4)*.08,.04+Math.floor(i/8)*.015,-.09+Math.floor(i/4)*.07);collected.add(bit)}
  return root
}
export function cleaningPoint(c,p){const s=Math.sin(c.yaw),co=Math.cos(c.yaw);return new Vector3(c.worker[0]+p[0]*co+p[2]*s,p[1],c.worker[2]-p[0]*s+p[2]*co)}
export function updateCleaningWorker(root,worker,bones,operation,time){
  const c=cleaningCycle(operation.config,time),pose=cleaningToolPose(c),frame=worker.parent
  worker.position.set(...c.worker);worker.rotation.y=c.yaw;worker.updateWorldMatrix(true,true)
  const pan=root.getObjectByName('industrial_dustpan'),broom=root.getObjectByName('industrial_broom')
  const world=p=>frame.localToWorld(cleaningPoint(c,p))
  const worldQ=frame.getWorldQuaternion(new Quaternion()).multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),c.yaw))
  const inverse=root.getWorldQuaternion(new Quaternion()).invert()
  pan.position.copy(root.worldToLocal(world(pose.pan)));pan.quaternion.copy(inverse.clone().multiply(worldQ))
  broom.position.copy(root.worldToLocal(world(pose.broom)));broom.quaternion.copy(inverse.clone().multiply(worldQ).multiply(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),new Vector3(-.25,.94,-.25).normalize())))
  pan.updateWorldMatrix(true,true);broom.updateWorldMatrix(true,true)
  gripTool(bones,'Right',broom.localToWorld(new Vector3(0,.76,0)),new Vector3(0,1,0),new Vector3(0,0,1).applyQuaternion(worldQ))
  gripTool(bones,'Left',pan.localToWorld(new Vector3(0,.93,-.31)),new Vector3(1,0,0).applyQuaternion(worldQ),new Vector3(0,-1,0))
  pan.getObjectByName('collected_debris').visible=!c.walk&&c.t>4
  if(!c.walk)lookAtWorkTarget(bones,world(pose.broom))
  return c
}
