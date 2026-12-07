import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import { buildColliders, collide } from './playerCollision.js'
import {PIPELINE_COLLIDERS} from './pipelineAccess.js'
import { navigationField, planWorkerPath, workerWaypoint, resolveWorkerGoal, workerColliders } from './workerNavigation.js'
import { haulStations } from './carryMotion.js'
import { createTransferStand } from './transferStand.js'
import { readFile, readdir } from 'node:fs/promises'
import { supplySpot } from './interactions.js'
import { investigationTargets, supplyAvoid } from './scenarioHints.js'
import { buildCaseMachine } from './caseMachines.js'
import { climbFor } from './climb.js'

function auditMachine(kind){
 const previous=globalThis.document
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fillText(){},ellipse(){},fill(){}})})}
 try{return buildCaseMachine(kind)}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}
}

test('S05 player climbs existing steps to the deck and back without a merged-model wall',()=>{
 for(const yaw of [0,90,215]){
  const hazard={model:'hazards/pipeline_opening.glb',pos:[2,0,-3],yaw},scene=new Group(),model=new Group()
  model.position.set(...hazard.pos);model.rotation.y=yaw*Math.PI/180;model.userData.collisionBoxes=PIPELINE_COLLIDERS;scene.add(model);scene.updateMatrixWorld(true)
  const climb=climbFor({hazard}),colliders=buildColliders(scene)
  assert.equal(climb.kind,'embedded')
  let feet=0
  for(const reverse of [false,true])for(let index=0;index<=100;index++){
   const localZ=reverse?1.4+1.4*index/100:2.8-1.4*index/100
   const position=model.localToWorld(new Vector3(-1.2,0,localZ)),before=position.clone()
   feet+=(climb.floorAt(position.x,position.z,feet)-feet)*.2
   collide(position,feet,colliders)
   assert.ok(position.distanceTo(before)<.001,`stairs blocked yaw=${yaw} z=${localZ} feet=${feet}`)
   if(!reverse&&index===100)assert.ok(feet>1.19)
  }
  const opening=model.localToWorld(new Vector3(0,0,.3))
  assert.equal(climb.floorAt(opening.x,opening.z,1.2),0)
  assert.equal(climbFor({hazard},{cover:true}).floorAt(opening.x,opening.z,1.2),1.2)
  const underside=model.localToWorld(new Vector3(-1.2,0,.3))
  assert.equal(climb.floorAt(underside.x,underside.z,0),0)
 }
})

test('haulers can leave and approach their real transfer stands after picking up a box',()=>{
 for(const scale of [.96,1,1.04])for(const route of [[[-.5,8.5],[-.5,-10.5]],[[-3,0],[3,0]],[[-3,-3],[3,3]]]){
  const scene=new Group(),worker=new Group(),spec={route,stationSide:-1}
  worker.userData.dialogueWorker=true;scene.add(worker)
  const stations=haulStations(spec,scale)
  for(const station of [stations.supply,stations.drop]){
   const stand=createTransferStand(station.top,station.depth,false)
   stand.position.set(station.pos.x,0,station.pos.z);stand.rotation.y=station.yaw;scene.add(stand)
  }
  for(const reverse of [false,true]){
   const from=route[reverse?1:0],to=route[reverse?0:1]
   worker.position.set(from[0],0,from[1]);scene.updateMatrixWorld(true)
   const state={};let arrived=false
   const docks=route.map(point=>new Vector3(point[0],0,point[1])),field=navigationField(buildColliders(scene).boxes,0,reverse?.36:.48,docks)
   for(let tick=0;tick<1000;tick++){
    const next=workerWaypoint(scene,worker,to,state,tick*.1,!reverse,route)
    if(next.arrived){arrived=true;break}
    assert.equal(next.blocked,false,`stand blocks ${scale} ${JSON.stringify(route)} carrying=${!reverse}`)
    const previous=worker.position.clone(),delta=next.target.clone().sub(previous)
    worker.position.add(delta.clone().normalize().multiplyScalar(Math.min(.08,delta.length())))
    scene.updateMatrixWorld(true)
    assert.ok(field.clear(previous,worker.position),`pickup/drop clearance: scale=${scale} reverse=${reverse} route=${JSON.stringify(route)} tick=${tick} ${previous.toArray()} -> ${worker.position.toArray()}`)
   }
   assert.ok(arrived,`hauler must finish ${JSON.stringify(route)}`)
  }
 }
})

function cabinet(scene,x,z,yaw=0){
 const mesh=new Mesh(new BoxGeometry(1.2,1.6,.7),new MeshBasicMaterial())
 mesh.position.set(x,.8,z);mesh.rotation.y=yaw;scene.add(mesh);scene.updateMatrixWorld(true);return mesh
}

test('workers detour around climb stairs while player climbing remains unobstructed',()=>{
 for(const name of ['climb_stairs','climb_ladder'])for(const yaw of [0,.7]){
  const scene=new Group(),stairs=new Group(),worker=new Group()
  stairs.name=name;stairs.rotation.y=yaw;scene.add(stairs,worker);worker.userData.dialogueWorker=true
  const mesh=new Mesh(new BoxGeometry(2.4,2.1,.9),new MeshBasicMaterial());mesh.position.y=1.05;stairs.add(mesh)
  worker.position.set(-3,0,0);scene.updateMatrixWorld(true)
  assert.equal(buildColliders(scene).boxes.length,0)
  const field=navigationField(workerColliders(scene)),goal=new Vector3(3,0,0),state={}
  assert.equal(field.clear(worker.position,goal),false)
  let arrived=false
  for(let tick=0;tick<400;tick++){
   const next=workerWaypoint(scene,worker,[3,0],state,tick*.1)
   if(next.arrived){arrived=true;break}
   assert.equal(next.blocked,false)
   const previous=worker.position.clone(),delta=next.target.clone().sub(previous)
   worker.position.add(delta.normalize().multiplyScalar(Math.min(.08,previous.distanceTo(next.target))))
   scene.updateMatrixWorld(true);assert.ok(field.clear(previous,worker.position),`${name} yaw=${yaw} tick=${tick}: ${previous.toArray()} -> ${worker.position.toArray()}`)
  }
  assert.ok(arrived)
 }
})

test('walking route clears the real rotated safety cabinet and adjacent equipment',()=>{
 const scene=new Group();cabinet(scene,0,0,.6);cabinet(scene,1,1)
 const field=navigationField(buildColliders(scene).boxes),start=new Vector3(-3,0,0),goal=new Vector3(3,0,0)
 assert.equal(field.clear(start,goal),false)
 const path=planWorkerPath(start,goal,field)
 assert.ok(path.length>1);assert.ok(path.at(-1).distanceTo(goal)<.001)
 let previous=start
 for(const point of path){assert.ok(field.clear(previous,point));previous=point}
})

test('navigation never cuts diagonal corners or walks through an unreachable goal',()=>{
 const corner=navigationField([{cx:0,cz:0,ax:1,az:0,ha:1.2,hb:.45,y0:0,y1:2.1}])
 assert.equal(corner.clear(new Vector3(1.4888,0,-.8157),new Vector3(1.5592,0,-.7777)),false)
 const scene=new Group();cabinet(scene,0,0);cabinet(scene,1.2,.7)
 const field=navigationField(buildColliders(scene).boxes)
 assert.deepEqual(planWorkerPath(new Vector3(-3,0,0),new Vector3(0,0,0),field),[])
 const path=planWorkerPath(new Vector3(-3,0,-2),new Vector3(3,0,2),field)
 assert.ok(path.length)
 let previous=new Vector3(-3,0,-2)
 for(const point of path){assert.ok(field.clear(previous,point));previous=point}
})

test('workers follow detours in nested frames and finish the original route step',()=>{
 const scene=new Group(),frame=new Group(),worker=new Group();frame.rotation.y=.7;scene.add(frame);frame.add(worker);worker.position.set(-3,0,0);worker.userData.dialogueWorker=true
 cabinet(scene,0,0,.2);const state={}
 let arrived=false
 for(let step=0;step<800;step++){
  scene.updateMatrixWorld(true)
  const next=workerWaypoint(scene,worker,[3,0],state,step*.05)
  if(next.arrived){arrived=true;break}
  assert.equal(next.blocked,false)
  const from=worker.getWorldPosition(new Vector3()),delta=next.target.clone().sub(worker.position)
  worker.position.add(delta.normalize().multiplyScalar(Math.min(.06,worker.position.distanceTo(next.target))))
  scene.updateMatrixWorld(true)
  assert.ok(navigationField(buildColliders(scene).boxes).clear(from,worker.getWorldPosition(new Vector3())))
 }
 assert.ok(arrived)
})

test('new equipment invalidates the next segment without tunnelling',()=>{
 const scene=new Group(),worker=new Group();scene.add(worker);worker.position.x=-3;worker.userData.dialogueWorker=true
 const state={};scene.updateMatrixWorld(true)
 assert.equal(workerWaypoint(scene,worker,[3,0],state,0).target.z,0)
 cabinet(scene,0,0)
 const next=workerWaypoint(scene,worker,[3,0],state,1.1)
 assert.equal(next.blocked,false)
 assert.ok(navigationField(buildColliders(scene).boxes).clear(worker.position,next.target))
 assert.notEqual(next.target.z,0)
})

test('an obstructed intermediate waypoint completes at a stable nearby free point',()=>{
 const scene=new Group(),worker=new Group();scene.add(worker);worker.position.x=-3;worker.userData.dialogueWorker=true;cabinet(scene,0,0)
 const state={};let arrived=false
 for(let tick=0;tick<100;tick++){
  const next=workerWaypoint(scene,worker,[-.7,0],state,tick*.1)
  if(next.arrived){arrived=true;break}
  assert.equal(next.blocked,false)
  const delta=next.target.clone().sub(worker.position);worker.position.add(delta.clone().normalize().multiplyScalar(Math.min(.08,delta.length())));scene.updateMatrixWorld(true)
 }
 assert.ok(arrived)
 assert.ok(worker.position.distanceTo(new Vector3(-.7,0,0))<.8)
 const field=navigationField(buildColliders(scene).boxes),dock=new Vector3(-.7,0,0)
 assert.deepEqual(resolveWorkerGoal(dock,worker.position,field,[dock]),dock,'pickup position must not move away from its stand')
})

test('supply storage placement reads two-dimensional worker routes correctly',()=>{
 const candidate=[Math.sin(.9)*3.6,Math.cos(.9)*3.6]
 const scenario={hazard:{pos:[0,0,0],yaw:0},camera:{pos:[0,2,10]},props:[{pos:[-8,0,-8],path:[[candidate[0]-4,candidate[1]],[candidate[0]+4,candidate[1]]]}]}
 const spot=supplySpot(scenario)
 const nearestX=Math.max(candidate[0]-4,Math.min(candidate[0]+4,spot.pos[0]))
 assert.ok(Math.hypot(spot.pos[0]-nearestX,spot.pos[2]-candidate[1])>=1.1,'storage must not be placed on the walking route')
})

test('S04 supply cart leaves a passage beside CNC machines and does not obstruct stairs',async()=>{
 const scenario=JSON.parse(await readFile(new URL('../../shared/scenarios/s04.json',import.meta.url),'utf8'))
 const spot=supplySpot(scenario,supplyAvoid(scenario))
 const bounds=JSON.parse(await readFile(new URL('../../tools/maps/model_bounds.json',import.meta.url),'utf8')).cnc
 for(const machine of scenario.props.filter(spec=>spec.model==='props/cnc.glb')){
  const angle=machine.yaw*Math.PI/180,offsetX=spot.pos[0]-machine.pos[0],offsetZ=spot.pos[2]-machine.pos[2]
  const localX=offsetX*Math.cos(angle)-offsetZ*Math.sin(angle),localZ=offsetX*Math.sin(angle)+offsetZ*Math.cos(angle)
  const gap=Math.hypot(Math.max(bounds[0]-localX,0,localX-bounds[1]),Math.max(bounds[2]-localZ,0,localZ-bounds[3]))
  assert.ok(gap>.78+.65,`cart plus passage must clear CNC footprint: ${gap}`)
 }
 const {stair}=climbFor(scenario),localX=spot.pos[0]-scenario.hazard.pos[0],localZ=spot.pos[2]-scenario.hazard.pos[2]
 assert.ok(localX<stair.x0-1||localX>stair.x0+stair.run+1||localZ<stair.z0-1||localZ>stair.z1+1)
})

test('all scenario walkers and haulers have routes past storage and transfer stands',async()=>{
 const root=new URL('../../shared/scenarios/',import.meta.url)
 const bounds=JSON.parse(await readFile(new URL('../../tools/maps/model_bounds.json',import.meta.url),'utf8'))
 const failures=[];let checked=0,maps=0
 for(const file of (await readdir(root)).filter(name=>/^s\d+\.json$/.test(name))){
  const scenario=JSON.parse(await readFile(new URL(file,root),'utf8')),scene=new Group()
  const climb=climbFor(scenario)
  if(climb&&climb.kind!=='embedded'){
   const access=new Group();access.name=climb.kind==='stairs'?'climb_stairs':'climb_ladder'
   access.position.set(...scenario.hazard.pos);access.rotation.y=scenario.hazard.yaw*Math.PI/180
   const {stair,ladder}=climb
   const size=stair?[stair.run+.14,climb.deck+1,stair.z1-stair.z0+.11]:[.49,ladder.top+1,ladder.z1-ladder.z0+.5]
   const mesh=new Mesh(new BoxGeometry(...size),new MeshBasicMaterial())
   mesh.position.set(stair?stair.x0+stair.run/2:ladder.x,size[1]/2,stair?(stair.z0+stair.z1)/2:(ladder.z0+ladder.z1)/2)
   access.add(mesh);scene.add(access)
  }
  for(const spec of [scenario.hazard,...scenario.props]){
   if(spec.path||spec.route||spec.overhead||spec.pos[1]>2.2||spec.model.startsWith('characters/'))continue
   const name=spec.model.split('/').at(-1).replace('.glb','')
   let model
   if(spec.program)model=auditMachine(spec.program)
   else if(bounds[name]){
    const [left,right,back,front]=bounds[name]
    model=new Group();const mesh=new Mesh(new BoxGeometry(right-left,1,front-back),new MeshBasicMaterial());mesh.position.set((left+right)/2,.5,(front+back)/2);model.add(mesh)
   }else continue
   model.position.set(...spec.pos);model.rotation.y=spec.yaw*Math.PI/180;scene.add(model)
  }
  const spot=supplySpot(scenario,supplyAvoid(scenario))
  const supply=new Mesh(new BoxGeometry(1.4,1,.65),new MeshBasicMaterial());supply.position.set(spot.pos[0],spot.pos[1]+.5,spot.pos[2]);supply.rotation.y=spot.yaw;scene.add(supply)
  const walkers=scenario.props.filter(spec=>spec.model.startsWith('characters/')&&(spec.path?.length||spec.route?.length))
  for(const spec of walkers.filter(spec=>spec.anim==='haul'))for(const station of Object.values(haulStations(spec,.96))){
   const stand=createTransferStand(station.top,station.depth,false);stand.position.set(station.pos.x,0,station.pos.z);stand.rotation.y=station.yaw;scene.add(stand)
  }
  scene.updateMatrixWorld(true);const boxes=workerColliders(scene);maps++
  for(const spec of walkers){
   const points=spec.route??spec.path,carrying=spec.anim==='haul'||!!spec.carry
   const docks=spec.anim==='haul'?[points[0],points.at(-1)].map(point=>new Vector3(point[0],spec.pos[1],point[1])):[]
   const field=navigationField(boxes,spec.pos[1],carrying?.48:.36,docks)
   const route=spec.route?[...points,...points.slice(0,-1).reverse()]:[...points,points[0]]
   let start=new Vector3(route[0][0],spec.pos[1],route[0][1])
   for(let index=1;index<route.length;index++){
    const requested=new Vector3(route[index][0],spec.pos[1],route[index][1]),goal=resolveWorkerGoal(requested,start,field,docks)
    checked++
    if(!planWorkerPath(start,goal,field).length)failures.push(`${scenario.id} ${spec.anim} ${index}: ${route[index-1]} -> ${route[index]} (start=${field.free(start.x,start.z)}, goal=${field.free(goal.x,goal.z)})`)
    start=goal
   }
  }
 }
 assert.deepEqual(failures,[])
 console.log(`navigation audit: ${maps} maps, ${checked} route legs`)
})
