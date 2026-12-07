import {dispatchCycle,createDispatchTools,updateDispatchWorker} from './dispatchMotion.js'
import {packingCycle,createPackingTools,updatePackingWorker} from './packingMotion.js'
import {grindingCycle,createGrindingTools,updateGrindingWorker} from './grindingMotion.js'
import { cleaningCycle, createCleaningTools, updateCleaningWorker } from './cleaningMotion.js'
import { conveyorCycle, conveyorStationCycle, addConveyorStation, createConveyorTools, updateConveyorWorker } from './conveyorMotion.js'
import { Group, Mesh, MeshStandardMaterial, BoxGeometry, CylinderGeometry, Vector3, Shape, ExtrudeGeometry } from 'three'
import { productionCycle, createProductionTools, updateProductionWorker } from './productionMotion.js'
import { reachHand } from './carryMotion.js'
import { gripTool, pointAtControl } from './handGrip.js'
import { detailBuilder } from './referenceProps.js'
const smooth=(a,b,t)=>{const f=Math.max(0,Math.min(1,(t-a)/(b-a)));return f*f*(3-2*f)}
const lerp=(a,b,f)=>a+(b-a)*f

// One clock controls both the machine and its assigned worker. Hazard actors
// retain the separate assessment state/LOTO controller.
export function workcellCycle(kind,time,phase=0,operation=null){
  if(kind==='shipping_packing')return packingCycle(time,phase)
  if(kind==='grinding')return grindingCycle(time,phase)
  if(kind==='line_dispatch')return dispatchCycle(time)
  if(kind==='cleaning')return cleaningCycle(operation.config,time)
  if(kind.startsWith('conveyor_'))return conveyorStationCycle(operation??{kind,phase},time)
  if(kind==='press'||kind==='workbench'||kind==='cnc')return productionCycle(kind,time,phase)
  const t=(time+phase)% (kind==='cnc'?22:16)
  if(kind==='maintenance')return{t,stage:t%8<5?'adjust':'inspect',worker:[.10,0,.95]}
  if(kind==='press')return{t,stage:t<3?'load':t<5?'withdraw':t<9?'cycle':t<12?'unload':'inspect',
    guard:smooth(4,5,t)*(1-smooth(9,10,t)),stroke:t>=7&&t<8.5?Math.sin((t-7)/1.5*Math.PI)**2:0,
    reach:t<3?smooth(.6,2,t):t<5?1-smooth(3,4.3,t):t<12?smooth(9.7,10.5,t)*(1-smooth(11,12,t)):0,
    worker:[0,0,.90]}
  if(kind==='cnc'){
    const door=t<6?smooth(0,1.4,t)*(1-smooth(5,6,t)):t>18?smooth(18,19.4,t):0
    const x=lerp(-.25,.83,smooth(6,7.4,t)*(1-smooth(17,18,t)))
    return{t,stage:t<1.4?'open':t<5?'load':t<6?'close':t<8.5?'control':t<17?'cut':t<19.4?'open':'inspect',door,
      spindle:t>=8.5&&t<17,reach:smooth(1.5,2.5,t)*(1-smooth(4,4.9,t)),worker:[x,0,1.10],walk:(t>=6&&t<7.4)||(t>=17&&t<18)}
  }
  return{t,stage:t<4?'parts':t<10?'fasten':t<13?'measure':'finished',worker:[-.25,0,.68]}
}
const steel=new MeshStandardMaterial({name:'operation_steel',color:'#a8b3b8',metalness:.8,roughness:.3})
const dark=new MeshStandardMaterial({name:'operation_tool_rubber',color:'#283238',roughness:.7})
const blue=new MeshStandardMaterial({name:'operation_blue_paint',color:'#315b80',roughness:.5})
const clear=new MeshStandardMaterial({name:'press_interlock_glass',color:'#a7cbd0',transparent:true,opacity:.18,depthWrite:false,roughness:.2})
export function addOperationMachine(model,kind){
  if(kind.startsWith('conveyor_')){addConveyorStation(model,kind,0);addConveyorStation(model,kind,1);return}
  if(kind!=='press'||model.getObjectByName('operation_guard'))return
  const guard=new Group();guard.name='operation_guard';model.add(guard)
  const b=detailBuilder(guard,'press_interlock');b.box(clear,[.63,.65,.012],[0,1.29,.53]);for(const x of [-.32,.32])b.box(steel,[.025,.68,.03],[x,1.29,.53]);for(const y of [.96,1.62])b.box(steel,[.66,.025,.03],[0,y,.53]);b.finish()
  const control=new Group();control.name='operation_controls';model.add(control);const c=detailBuilder(control,'two_hand_control')
  for(const x of [-.30,.30]){c.box(blue,[.16,.06,.13],[x,.94,.73]);c.cyl(dark,.026,.018,[x,.981,.74]);c.box(steel,[.16,.035,.025],[x,.99,.68]);c.box(steel,[.015,.055,.12],[x-.073,.98,.73]);c.box(steel,[.015,.055,.12],[x+.073,.98,.73])}
  c.finish()
}
export function updateOperationMachine(model,operation,time,dt){
  const c=workcellCycle(operation.kind,time,operation.phase)
  if(operation.kind==='press'){
    const guard=model.getObjectByName('operation_guard');if(guard)guard.position.y=(1-c.guard)*.68
    const slide=model.getObjectByName('slide');if(slide)slide.position.y=-.11*c.stroke
    const fly=model.getObjectByName('flywheel');if(fly)fly.rotation.x+=dt*5
  }
  if(operation.kind==='cnc'){
    for(const [name,sign]of [['cnc_door_left',-1],['cnc_door_right',1]]){const door=model.getObjectByName(name);if(door)door.position.x=sign*.48*c.door}
    const spindle=model.getObjectByName('spindle');if(spindle){
      if(c.spindle)spindle.rotation.y+=dt*18
      spindle.position.y=1.55-(c.spindle?.15+.075*c.cutProgress:0)
    }
  }
  return c
}
export function createOperationTools(kind){
  if(kind==='shipping_packing')return createPackingTools()
  if(kind==='grinding')return createGrindingTools()
  if(kind==='line_dispatch')return createDispatchTools()
  if(kind==='cleaning')return createCleaningTools()
  if(kind.startsWith('conveyor_'))return createConveyorTools()
  if(kind==='press'||kind==='workbench'||kind==='cnc')return createProductionTools(kind)
  const root=new Group();root.name='operation_tools'
  const piece=new Mesh(new BoxGeometry(kind==='press'?.20:.12,.018,.12),steel);piece.name='operation_piece';root.add(piece)
  const tool=new Group();tool.name='operation_hand_tool';root.add(tool);const b=detailBuilder(tool,'hand_tool')
  if(kind==='maintenance'){
    tool.userData.type='adjustable_wrench'
    b.box(steel,[.032,.012,.22],[0,0,.06]);b.box(dark,[.037,.019,.105],[0,0,-.02])
    b.box(steel,[.073,.016,.055],[0,0,.185])
    // Fixed and sliding jaws leave a real open mouth around the fastener.
    b.box(steel,[.018,.019,.067],[-.035,0,.225]);b.box(steel,[.020,.019,.052],[.024,0,.226])
    b.box(steel,[.030,.019,.014],[-.026,0,.252]);b.box(steel,[.025,.019,.014],[.018,0,.245])
    b.cyl(dark,.011,.041,[0,0,.179],[0,0,Math.PI/2])
    for(let i=0;i<8;i++)b.box(steel,[.0018,.023,.023],[-.018+i*.005,0,.179])
    const nut=new Mesh(new CylinderGeometry(.020,.020,.015,6),steel);nut.name='maintenance_fastener';root.add(nut)
  }else if(kind==='press'||kind==='cnc'){
    for(const x of [-.016,.016])b.box(steel,[.008,.012,kind==='cnc'?.42:.34],[x,0,kind==='cnc'?.21:.17]);b.box(dark,[.06,.026,.10],[0,0,.02]);b.cyl(steel,.013,.02,[0,0,.08]);
  }else{
    b.cyl(blue,.024,.11,[0,0,.02],[Math.PI/2,0,0]);b.cyl(steel,.005,.12,[0,0,.13],[Math.PI/2,0,0]);b.box(dark,[.07,.04,.04],[0,0,-.035])
  }
  b.finish()
  const caliper=new Group();caliper.name='operation_caliper';root.add(caliper);const cb=detailBuilder(caliper,'caliper');cb.box(steel,[.18,.009,.018],[0,0,0]);for(const x of [-.08,.04])cb.box(steel,[.008,.008,.065],[x,0,.025]);cb.box(dark,[.04,.016,.024],[.04,0,0]);cb.finish()
  return root
}
const v=new Vector3(),r=new Vector3(),l=new Vector3(),point=new Vector3(),end=new Vector3(),axis=new Vector3(0,0,1)
function place(root,obj,frame,p){v.set(...p);frame.localToWorld(v);root.worldToLocal(v);obj.position.copy(v)}
export function updateOperator(root,worker,bones,operation,time){
  if(operation.kind==='shipping_packing')return updatePackingWorker(root,worker,bones,operation,time)
  if(operation.kind==='grinding')return updateGrindingWorker(root,worker,bones,operation,time)
  if(operation.kind==='line_dispatch')return updateDispatchWorker(root,worker,bones,operation,time)
  if(operation.kind==='cleaning')return updateCleaningWorker(root,worker,bones,operation,time)
  if(operation.kind.startsWith('conveyor_'))return updateConveyorWorker(root,worker,bones,operation,time)
  if(operation.kind==='press'||operation.kind==='workbench'||operation.kind==='cnc')return updateProductionWorker(root,worker,bones,operation,time)
  const c=workcellCycle(operation.kind,time,operation.phase),frame=worker.parent
  worker.position.set(...c.worker);worker.rotation.y=Math.PI;worker.updateWorldMatrix(true,true)
  const piece=root.getObjectByName('operation_piece'),tool=root.getObjectByName('operation_hand_tool'),caliper=root.getObjectByName('operation_caliper')
  let right,left,tip,forward,length=operation.kind==='workbench'?.19:operation.kind==='cnc'?.42:.34
  if(operation.kind==='maintenance'){
    right=[.31,1.21,.69];left=[-.16,1.02,.89]
    tip=[.31,1.35,.46]
    const turn=Math.sin(c.t*1.5)*.24
    forward=new Vector3(Math.sin(turn),.94,-.33).normalize();length=.25
    tool.visible=true;piece.visible=false;caliper.visible=false
    place(root,root.getObjectByName('maintenance_fastener'),frame,tip)
    root.getObjectByName('maintenance_fastener').quaternion.copy(root.getWorldQuaternion(new (worker.quaternion.constructor)()).invert().multiply(frame.getWorldQuaternion(new (worker.quaternion.constructor)())))
  }else if(operation.kind==='press'){
    right=[.30,1.03,.80];left=[-.30,1.03,.80]
    tip=[lerp(.43,0,c.reach),lerp(1.13,.985,c.reach),lerp(.83,.24,c.reach)]
    forward=new Vector3(-.35,-.2,-.915).normalize()
    place(root,piece,frame,c.stage==='cycle'||c.stage==='withdraw'?[0,.985,.24]:tip)
    tool.visible=c.stage==='load'||c.stage==='unload';caliper.visible=c.stage==='inspect'
  }else if(operation.kind==='cnc'){
    const ctrl=c.stage==='control',inspect=c.stage==='inspect'
    right=ctrl?[.85,1.25,.87]:[c.worker[0]+.16,1.16,.87]
    // A separate left-side rest pose avoids crossing the operating arm.
    left=[c.worker[0]-.23,inspect?1.12:.96,1.04]
    tip=[-.25,lerp(1.16,1.08,c.reach),lerp(.91,.32,c.reach)]
    forward=new Vector3(-.30,-.1,-.95).normalize()
    place(root,piece,frame,c.spindle||c.stage==='close'||c.stage==='control'?[ -.25,1.08,.30]:tip)
    tool.visible=c.stage==='load';caliper.visible=inspect
  }else{
    const f=smooth(0,3,c.t),x=c.stage==='parts'?lerp(-.50,-.25,f):-.25
    right=[x+.10,1.10,.27];left=[x-.15,1.02,.20];tip=[x,.953,.10]
    forward=new Vector3(0,-.97,-.24).normalize()
    place(root,piece,frame,tip);tool.visible=c.stage==='fasten';caliper.visible=c.stage==='measure'
  }
  r.set(...right);l.set(...left);frame.localToWorld(r);frame.localToWorld(l)
  reachHand(bones,'Right',r);reachHand(bones,'Left',l)
  const facing=new Vector3(0,0,-1).transformDirection(frame.matrixWorld)
  const across=new Vector3(-1,0,0).transformDirection(frame.matrixWorld)
  if(operation.kind==='cnc'&&c.stage==='control')pointAtControl(bones,'Right',r,facing,across)
  if(operation.kind==='press'&&!tool.visible&&!caliper.visible){
    pointAtControl(bones,'Right',frame.localToWorld(new Vector3(.30,.995,.74)),new Vector3(0,-1,0),across)
    pointAtControl(bones,'Left',frame.localToWorld(new Vector3(-.30,.995,.74)),new Vector3(0,-1,0),across)
  }
  if(tool.visible){
    const desired=frame.localToWorld(new Vector3(...tip).addScaledVector(forward,-length))
    forward.transformDirection(frame.matrixWorld)
    const fingers=operation.kind==='workbench'?facing:new Vector3(0,-1,0)
    const palm=gripTool(bones,'Right',desired,forward,fingers)
    root.worldToLocal(palm);tool.position.copy(palm)
    const localForward=forward.clone().transformDirection(root.matrixWorld.clone().invert())
    tool.quaternion.setFromUnitVectors(axis,localForward);tool.scale.set(1,1,1)
  }
  if(caliper.visible){
    const desired=frame.localToWorld(new Vector3(c.worker[0]+.14,1.17,c.worker[2]-.25))
    const palm=gripTool(bones,'Right',desired,across,new Vector3(0,-1,0))
    root.worldToLocal(palm);caliper.position.copy(palm);caliper.rotation.set(0,Math.PI,0)
    caliper.position.x+=.04
  }
  return c
}
