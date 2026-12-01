import { createCncPart } from './cncWorkpiece.js'
import { Group, Mesh, MeshStandardMaterial, BoxGeometry, CylinderGeometry, Vector3, Quaternion } from 'three'
import { detailBuilder } from './referenceProps.js'
import { gripTool, pointAtControl } from './handGrip.js'

const mix=(a,b,f)=>a+(b-a)*f
const ease=(a,b,t)=>{const f=Math.max(0,Math.min(1,(t-a)/(b-a)));return f*f*(3-2*f)}
const blend=(a,b,f)=>a.map((v,i)=>mix(v,b[i],f))
const PI=Math.PI
const steel=new MeshStandardMaterial({name:'production_steel',color:'#abb5ba',metalness:.8,roughness:.36})
const rubber=new MeshStandardMaterial({name:'production_grip',color:'#24465a',roughness:.72})
const wood=new MeshStandardMaterial({name:'wood_file_handle',color:'#936534',roughness:.75})
const paint=new MeshStandardMaterial({name:'production_blue_paint',color:'#385c73',metalness:.35,roughness:.5})

function travel(t,start,end,from,to,yawFrom,yawTo){
  const f=ease(start+.5,end-.5,t),yaw=t<start+.5?mix(yawFrom,yawTo,ease(start,start+.5,t)):yawTo
  return{worker:blend(from,to,f),yaw,walk:t>=start+.5&&t<end-.5}
}
function carrying(c){
  return [c.worker[0]+Math.sin(c.yaw)*.30,1.14,c.worker[2]+Math.cos(c.yaw)*.30]
}

// CNC uses the same stock handoffs as the press, with a closed-door cutting phase.
export function cncProductionCycle(time,phase=0){
  const t=((time+phase)%46+46)%46,center=[-.25,0,1.10],raw=[-2.45,0,1.18],done=[2.45,0,1.18],control=[.83,0,1.10]
  const c={t,worker:center,yaw:PI,walk:false,holding:false,tool:null,guard:0,stroke:0,door:1,spindle:false,stage:'fetch',processed:t>=30,cutProgress:ease(21,30,t)}
  if(t<4)Object.assign(c,travel(t,0,4,center,raw,PI,PI*1.5))
  else if(t<5){c.worker=raw;c.yaw=mix(PI*1.5,PI,ease(4,5,t));c.stage='pick'}
  else if(t<7){c.worker=raw;c.stage='pick';c.holding=t>=5.4;c.oneHand=true}
  else if(t<11){Object.assign(c,travel(t,7,11,raw,center,PI,PI*.5));c.holding=true;c.stage='carry_raw'}
  else if(t<12){c.yaw=mix(PI*.5,PI,ease(11,12,t));c.holding=true;c.stage='load'}
  else if(t<15){c.stage='load';c.tool='tongs'}
  else if(t<17){c.stage='close';c.door=1-ease(15,17,t)}
  else if(t<19){Object.assign(c,travel(t,17,19,center,control,PI,PI*.5));c.stage='to_control';c.door=0}
  else if(t<21){c.worker=control;c.yaw=mix(PI*.5,PI,ease(19,19.5,t));c.stage='control';c.door=0}
  else if(t<30){c.worker=control;c.stage='cut';c.door=0;c.spindle=true}
  else if(t<32){Object.assign(c,travel(t,30,32,control,center,PI,PI*1.5));c.yaw=t>31.5?mix(PI*1.5,PI,ease(31.5,32,t)):c.yaw;c.stage='open';c.door=ease(30,32,t)}
  else if(t<35){c.stage='unload';c.tool='tongs'}
  else if(t<39){Object.assign(c,travel(t,35,39,center,done,PI,PI*.5));c.holding=true;c.stage='carry_done'}
  else if(t<40){c.worker=done;c.yaw=mix(PI*.5,PI,ease(39,40,t));c.holding=true;c.stage='deposit'}
  else if(t<42){c.worker=done;c.stage='deposit';c.holding=t<41}
  else{Object.assign(c,travel(t,42,46,done,center,PI,PI*1.5));c.yaw=t>45.5?mix(PI*1.5,PI,ease(45.5,46,t)):c.yaw;c.stage='return'}
  if(t>=4.5&&t<7)c.poseTime=t<5.4?mix(.4,1.20,ease(4.5,5.4,t)):mix(1.20,.4,ease(5.4,7,t))
  const source=[-2.45,.70,.60],fixture=[-.25,1.054-.0375*ease(21,30,t),.30],held=carrying(c),sink=[2.45,.6885,.62]
  if(t<5.4)c.part=source
  else if(t<7)c.part=blend(source,held,ease(5.4,6.8,t))
  else if(t<12)c.part=held
  else if(t<14)c.part=blend([-.25,1.14,.80],fixture,ease(12,14,t))
  else if(t<33)c.part=fixture
  else if(t<35)c.part=blend(fixture,[-.25,1.14,.80],ease(33,35,t))
  else if(t<40)c.part=held
  else if(t<41)c.part=blend(held,[2.45,1.06,.75],ease(40,41,t))
  else c.part=blend([2.45,1.06,.75],sink,ease(41,41.4,t))
  c.visible=t>=5.4&&t<41.4
  return c
}

// Coordinates are in the parent machine's frame, including its stock stations.
// Each handoff shares exact endpoints; the piece is never respawned at a hand.
export function productionCycle(kind,time,phase=0){
  if(kind==='cnc')return cncProductionCycle(time,phase)
  const duration=kind==='workbench'?42:36
  const t=((time+phase)%duration+duration)%duration
  if(kind==='press'){
    const center=[0,0,.90],raw=[-2.45,0,1.18],done=[2.45,0,1.18]
    let c={t,stage:'fetch',worker:center,yaw:PI,walk:false,holding:false,tool:null,guard:0,stroke:0,processed:t>=18.5}
    if(t<4)Object.assign(c,travel(t,0,4,center,raw,PI,PI*1.5))
    else if(t<5){c.worker=raw;c.yaw=mix(PI*1.5,PI,ease(4,5,t));c.stage='pick'}
    else if(t<7){c.worker=raw;c.stage='pick';c.holding=t>=5.4}
    
    else if(t<11){Object.assign(c,travel(t,7,11,raw,center,PI,PI*.5));c.holding=true;c.stage='carry_raw'}
    else if(t<12){c.yaw=mix(PI*.5,PI,ease(11,12,t));c.holding=true;c.stage='load'}
    else if(t<15){c.stage='load';c.tool='tongs'}
    else if(t<21){c.stage='cycle';c.guard=ease(15,16,t)*(1-ease(20,21,t));c.stroke=t>=17&&t<18.5?Math.sin((t-17)/1.5*PI)**2:0}
    else if(t<24){c.stage='unload';c.tool='tongs'}
    else if(t<28){Object.assign(c,travel(t,24,28,center,done,PI,PI*.5));c.holding=true;c.stage='carry_done'}
    else if(t<29){c.worker=done;c.yaw=mix(PI*.5,PI,ease(28,29,t));c.holding=true;c.stage='deposit'}
    else if(t<31){c.worker=done;c.stage='deposit';c.holding=t<30}
    else if(t<35){Object.assign(c,travel(t,31,35,done,center,PI,PI*1.5));c.stage='return'}
    else{c.yaw=mix(PI*1.5,PI,ease(35,36,t));c.stage='ready'}
    // Use only the shallow entry of the pickup clip, then reverse it to stand.
    // Sampling through the middle would reintroduce its deep floor-level crouch.
    if(t>=4.5&&t<7)c.poseTime=t<5.4?mix(.4,1.45,ease(4.5,5.4,t)):mix(1.45,.4,ease(5.4,7,t))
    const held=carrying(c),source=[-2.45,.408,.78],die=[0,.985,.24],sink=[2.45,.91,.72]
    if(t<5.4)c.part=source
    else if(t<7)c.part=blend(source,held,ease(5.4,6.8,t))
    else if(t<12)c.part=held
    else if(t<14)c.part=blend([0,1.14,.60],die,ease(12,14,t))
    else if(t<22)c.part=die
    else if(t<24)c.part=blend(die,[0,1.14,.60],ease(22,24,t))
    else if(t<29)c.part=held
    else if(t<30)c.part=blend(held,[2.45,1.14,.78],ease(29,30,t))
    else if(t<30.4)c.part=blend([2.45,1.14,.78],sink,ease(30,30.4,t))
    else c.part=sink
    c.visible=t>=5.4&&t<30.4;c.holding ||= t>=5&&t<5.4
    if(t>=4.5&&t<7)c.oneHand=true
    return c
  }
  const center=[-.25,0,.60],vice=[.60,0,.62],box=[-1.65,0,1.06]
  let c={t,stage:'position',worker:center,yaw:PI,walk:false,holding:false,tool:null,processed:false}
  const mat=[-.25,.938,.12],clamped=[.63,1.095,.195],packed=[-1.65,.04,.62]
  if(t<2){c.part=mat;c.holding=false}
  else if(t<8){c.stage='drill';c.tool='driver';c.part=mat}
  else if(t<10){c.stage='lift';c.holding=true;c.part=blend(mat,carrying(c),ease(8,10,t))}
  else if(t<12){Object.assign(c,travel(t,10,12,center,vice,PI,PI*.5));c.stage='to_vise';c.holding=true;c.part=carrying(c)}
  else if(t<13){c.worker=vice;c.yaw=mix(PI*.5,PI,ease(12,13,t));c.stage='clamp';c.holding=true;c.part=carrying(c)}
  else if(t<15){c.worker=vice;c.stage='clamp';c.holding=t<14;c.part=blend([.6,1.14,.32],clamped,ease(13,14,t))}
  else if(t<23){c.worker=vice;c.stage='file';c.tool='file';c.part=clamped;c.processed=true}
  else if(t<25){c.worker=vice;c.stage='unclamp';c.holding=t>=24;c.part=blend(clamped,carrying(c),ease(24,25,t));c.processed=true}
  else if(t<29){Object.assign(c,travel(t,25,29,vice,box,PI,PI*1.5));c.stage='to_box';c.holding=true;c.part=carrying(c);c.processed=true}
  else if(t<30){c.worker=box;c.yaw=mix(PI*1.5,PI,ease(29,30,t));c.stage='pack';c.holding=true;c.part=carrying(c);c.processed=true}
  else if(t<34){
    c.worker=box;c.stage='pack';c.holding=t<32.2;c.oneHand=true;c.processed=true
    c.poseClip='put_down';c.poseTime=t<32.2?mix(3.0,5.6,ease(30,32.2,t)):mix(5.6,8.3,ease(32.2,34,t))
    c.part=t<32.2?blend([-1.65,1.14,.76],[-1.65,.28,.62],ease(30,32.2,t)):blend([-1.65,.28,.62],packed,ease(32.2,32.6,t))
  }
  else if(t<39){Object.assign(c,travel(t,34,39,box,center,PI,PI*.5));c.stage='return';c.part=packed;c.processed=true}
  else{c.stage='ready';c.yaw=mix(PI*.5,PI,ease(39,40,t));c.part=packed;c.processed=true}
  c.visible=t<32.6

  return c
}

export function addStockLift(model,height,role,seed=0){
  if(model.getObjectByName('stock_lift')||model.getObjectByName('bench_finished_sample'))return
  if(role==='cnc_raw'||role==='cnc_done'){
    const group=new Group();group.name='stock_lift';model.add(group)
    const raw=role==='cnc_raw',sample=createCncPart(!raw)
    sample.name=raw?'stock_pick_blank':'stock_finished_sample';sample.position.set(0,raw?.70:.6885,raw?.10:.12);sample.visible=raw;group.add(sample)
    return
  }
  if(role==='bench'){
    model.traverse(o=>{if(o.name==='tote_loose_parts')o.visible=false})
    const inventory=new Group();inventory.name='bench_finished_inventory';model.add(inventory)
    let state=(Math.floor(seed*1009)+7919)>>>0
    const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
    const slots=[[-.18,-.09],[0,-.09],[.18,-.09],[-.18,.10],[.18,.10]]
    for(let i=slots.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[slots[i],slots[j]]=[slots[j],slots[i]]}
    const count=1+Math.floor(random()*8)
    for(let i=0;i<count;i++){
      const [x,z]=slots[i%slots.length],part=new Mesh(new BoxGeometry(.12,.06,.12),steel)
      part.position.set(x+(random()-.5)*.012,.04+Math.floor(i/slots.length)*.062,z+(random()-.5)*.012)
      part.rotation.y=(random()-.5)*.20;inventory.add(part)
    }
    const sample=new Mesh(new BoxGeometry(.12,.06,.12),steel);sample.name='bench_finished_sample';sample.position.set(0,.04,.12);sample.visible=false;model.add(sample);return
  }
  for(const child of model.children)child.position.y+=height
  const lift=new Group();lift.name='stock_lift';model.add(lift);const b=detailBuilder(lift,'stock_lift')
  const w=role==='raw'?1.12:.86,d=role==='raw'?.88:.66
  if(height>.06){
    b.box(paint,[w,.035,d],[0,height-.0175,0]);b.box(paint,[w,.035,d],[0,.03,0])
    for(const x of [-w*.43,w*.43])for(const z of [-d*.4,d*.4])b.box(paint,[.05,height-.06,.05],[x,height/2,z])
  }
  if(role==='raw'){
    for(let i=0;i<4;i++)b.box(steel,[.20,.006,.12],[0,.383+height+i*.006,.28])
    const blank=new Mesh(new BoxGeometry(.20,.012,.12),steel);blank.name='stock_pick_blank';blank.position.set(0,.408+height,.28);lift.add(blank)
  }else{
    const formed=new Group();formed.name='stock_finished_sample';formed.position.set(0,.91,.22);formed.visible=false;lift.add(formed)
    const f=detailBuilder(formed,'finished_bracket');f.box(steel,[.20,.012,.12],[0,0,0]);for(const x of [-.094,.094])f.box(steel,[.012,.065,.12],[x,.032,0]);f.finish()
  }
  b.finish()
}

export function updateStockProcess(model,process,time){
  const sample=model.getObjectByName('bench_finished_sample');if(sample)sample.visible=time+process.phase>=32.6
  const cnc=process.role?.startsWith('cnc_'),duration=cnc?46:36
  const t=((time+process.phase)%duration+duration)%duration
  const blank=model.getObjectByName('stock_pick_blank'),finished=model.getObjectByName('stock_finished_sample')
  if(blank)blank.visible=t<5.4||t>=(cnc?42:31)
  if(finished)finished.visible=time+process.phase>=(cnc?41.4:30.4)
}

export function createProductionTools(kind){
  const root=new Group();root.name='production_tools'
  const piece=new Group();piece.name='production_piece';root.add(piece)
  const raw=kind==='cnc'?createCncPart(false):new Mesh(new BoxGeometry(kind==='press'?.20:.12,kind==='press'?.012:.06,.12),steel);raw.name='raw_blank';piece.add(raw)
  if(kind==='press'){
    const formed=new Group();formed.name='formed_bracket';piece.add(formed);const b=detailBuilder(formed,'bracket')
    b.box(steel,[.20,.012,.12],[0,0,0]);for(const x of [-.094,.094])b.box(steel,[.012,.065,.12],[x,.032,0]);b.finish()
  }
  if(kind==='cnc'){
    const formed=createCncPart(true);formed.name='formed_bracket';piece.add(formed)
  }
  for(const name of ['tongs','driver','file']){
    const tool=new Group();tool.name=`production_${name}`;root.add(tool);const b=detailBuilder(tool,name)
    if(name==='tongs'){
      for(const x of [-.014,.014])b.box(steel,[.008,.012,.34],[x,0,.17]);b.box(rubber,[.05,.026,.09],[0,0,0]);b.cyl(steel,.012,.018,[0,0,.07])
    }else if(name==='driver'){
      b.cyl(rubber,.024,.12,[0,0,.015],[PI/2,0,0]);b.cyl(steel,.005,.115,[0,0,.135],[PI/2,0,0])
    }else{
      b.cyl(wood,.022,.12,[0,0,0],[PI/2,0,0]);b.cyl(steel,.024,.014,[0,0,.06],[PI/2,0,0]);b.box(steel,[.026,.006,.27],[0,-.018,.205])
      for(let i=0;i<35;i++)b.box(rubber,[.023,.0007,.001],[0,-.0145,.08+i*.007])
    }
    b.finish()
  }
  return root
}

function framePoint(frame,p){return frame.localToWorld(new Vector3(...p))}
function frameDirection(frame,p){return new Vector3(...p).transformDirection(frame.matrixWorld)}
function place(root,obj,frame,p){obj.position.copy(root.worldToLocal(framePoint(frame,p)));obj.quaternion.copy(root.getWorldQuaternion(new Quaternion()).invert().multiply(frame.getWorldQuaternion(new Quaternion())))}

export function updateProductionWorker(root,worker,bones,operation,time){
  const c=productionCycle(operation.kind,time,operation.phase),frame=worker.parent
  worker.position.set(...c.worker);worker.rotation.y=c.yaw;
  if(bones.Spine && c.poseTime==null && (c.tool || c.holding&&!c.walk))bones.Spine.rotateX(c.holding?(operation.kind==='workbench'?.52:.30):c.tool==='file'?.20:.12)
  worker.updateWorldMatrix(true,true)
  const piece=root.getObjectByName('production_piece');piece.visible=c.visible;place(root,piece,frame,c.part)
  const raw=piece.getObjectByName('raw_blank'),formed=piece.getObjectByName('formed_bracket')
  if(formed){raw.visible=!c.processed;formed.visible=c.processed}
  if(operation.kind==='cnc')raw.scale.y=1-.625*c.cutProgress
  for(const name of ['tongs','driver','file'])root.getObjectByName(`production_${name}`).visible=c.tool===name
  const face=new Vector3(0,0,1).transformDirection(worker.matrixWorld),down=new Vector3(0,-1,0)
  if(c.holding){
    const center=framePoint(frame,c.part),right=new Vector3(-1,0,0).transformDirection(worker.matrixWorld)
    const spread=operation.kind==='press'?.115:operation.kind==='cnc'?.090:.078
    for(const [side,sign]of (c.oneHand?[['Right',1]]:[['Right',1],['Left',-1]]))gripTool(bones,side,center.clone().addScaledVector(right,sign*spread),down,face)
  }
  if(c.tool){
    let tip,length,direction,fingers
    if(c.tool==='tongs'){tip=c.part;length=.34;direction=new Vector3(-.2,-.15,-.968).normalize();fingers=new Vector3(0,-1,0)}
    else if(c.tool==='driver'){tip=[-.25,.970,.12];length=.19;direction=new Vector3(0,-.97,-.24).normalize();fingers=face}
    else{
      const stroke=Math.sin((c.t-15)*Math.PI*2*.8)*.065
      tip=[.48+stroke*.857,1.148,.12+stroke*.514];length=.35;direction=new Vector3(-.857,0,-.514).normalize();fingers=new Vector3(0,-1,0)
    }
    const desired=framePoint(frame,tip).addScaledVector(frameDirection(frame,direction.toArray()),-length)
    const worldDirection=frameDirection(frame,direction.toArray())
    const palm=gripTool(bones,'Right',desired,worldDirection,fingers)
    const tool=root.getObjectByName(`production_${c.tool}`);tool.position.copy(root.worldToLocal(palm))
    tool.quaternion.setFromUnitVectors(new Vector3(0,0,1),worldDirection.clone().transformDirection(root.matrixWorld.clone().invert()))
    if(c.tool==='file'){
      // Left palm bears lightly on the blunt nose; right hand drives the handle.
      tool.updateWorldMatrix(true,true)
      const support=tool.localToWorld(new Vector3(0,.006,.33))
      gripTool(bones,'Left',support,worldDirection,face)
    }
  }
  if(operation.kind==='cnc'&&c.stage==='control')pointAtControl(bones,'Right',framePoint(frame,[.85,1.25,.87]),frameDirection(frame,[0,0,-1]),frameDirection(frame,[-1,0,0]))
  if(operation.kind==='press'&&c.stage==='cycle')for(const [side,x]of [['Right',.30],['Left',-.30]])pointAtControl(bones,side,framePoint(frame,[x,.995,.74]),down,frameDirection(frame,[-1,0,0]))
  if(operation.kind==='workbench'&&((c.t>=14&&c.t<15)||(c.t>=23&&c.t<24))){
    const a=c.t*Math.PI*2,p=[.63+Math.cos(a)*.075,.97+Math.sin(a)*.075,.435]
    gripTool(bones,'Right',framePoint(frame,p),frameDirection(frame,[1,0,0]),face)
  }
  return c
}
