import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {AnimationMixer,Group,Texture,Vector3,Raycaster,Box3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {packingCycle,packingStockPosition,createPackingTools,updatePackingWorker,configurePackingBench,PACKING_COUNT,PACKING_DURATION} from './packingMotion.js'
import {captureBonePose,restoreBonePose} from './workerPose.js'
import {PALM_GRIP} from './handGrip.js'
import {THINNER_TASKS,CABINET_BOX,thinnerTask,thinnerPoints} from './thinnerTask.js'
import {actionLocalPosition} from './actionLocations.js'
import {caseWorkTime,caseMotionAt} from './caseWorkMotion.js'
import {workerColliders,navigationField,planWorkerPath} from './workerNavigation.js'
import {STOVE_INLET,stovePourPoint,createStoveStream,updateStoveStream,setStoveHeaterState,electricHeaterCord} from './stoveDetails.js'
import {buildCaseMachine} from './caseMachines.js'

test('packing inventory transfers six real cartons without respawning',()=>{
 for(let item=0;item<PACKING_COUNT;item++){
  const start=item*PACKING_DURATION
  assert.deepEqual(packingCycle(start).carton,packingStockPosition(item))
  assert.deepEqual(packingCycle(start+30).carton,packingStockPosition(item,true))
  let previous=packingCycle(start)
  for(let offset=.02;offset<34;offset+=.02){
   const state=packingCycle(start+offset)
   for(const key of ['worker','carton','gun'])assert.ok(new Vector3(...state[key]).distanceTo(new Vector3(...previous[key]))<.04,key)
   previous=state
  }
 }
 assert.equal(packingCycle(1000).done,true)
 assert.equal(packingCycle(1000).cartonVisible,false)
 const bench=new Group();configurePackingBench(bench)
 assert.equal(bench.getObjectByName('shipping_packing_bench').userData.collisionBoxes.length,3)
})

test('packing palms follow lifted cartons and tape handle on the real skeleton',async()=>{
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(()=>({name:'test-images',loadTexture:()=>Promise.resolve(new Texture())}))
 const load=async path=>{const bytes=await readFile(new URL('../public/models/'+path,import.meta.url));return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')}
 const {scene}=await load('characters/real/ch17.glb'),idle=await load('characters/real/anim/idle.glb')
 const frame=new Group(),worker=new Group(),tools=createPackingTools();frame.rotation.y=.7;frame.position.set(4,0,-6);frame.add(worker);worker.add(scene,tools)
 const bones={};scene.traverse(node=>{if(node.isBone)bones[node.name.replace(/^mixamorig\d*/,'')]=node})
 const mixer=new AnimationMixer(scene);mixer.clipAction(idle.animations[0]).play();mixer.update(0)
 const pose=captureBonePose(bones)
 for(let time=0;time<PACKING_COUNT*PACKING_DURATION+2;time+=.5){
  restoreBonePose(pose);frame.updateMatrixWorld(true)
  const cycle=updatePackingWorker(tools,worker,bones,{phase:0},time)
  const visible=tools.children.filter(node=>node.visible&&(node.name.startsWith('packing_stock_')||node.name==='packing_carton'))
  assert.equal(visible.length,8)
  if(cycle.holding)for(const [side,sign] of [['Right',1],['Left',-1]]){
   const palm=bones[side+'Hand'].localToWorld(PALM_GRIP.clone()),target=frame.localToWorld(new Vector3(cycle.carton[0]+sign*.15,cycle.carton[1],cycle.carton[2]))
   assert.ok(palm.distanceTo(target)<.045,`${side} t=${time} gap=${palm.distanceTo(target)}`)
  }
  if(cycle.stage==='seal'){
   const gap=bones.RightHand.localToWorld(PALM_GRIP.clone()).distanceTo(tools.getObjectByName('packing_tape_gun').getWorldPosition(new Vector3()))
   assert.ok(gap<.045,`tape t=${time} gap=${gap}`)
  }
 }
})

test('thinner cans are picked up in the field and the cabinet stands outside the fire zone',()=>{
 for(const id of ['s07','s20']){
  const task=THINNER_TASKS[id],sc={id,hazard:{pos:[0,0,-4],yaw:0,fix:[{node:'fuel_removed',action:'remove'}]}}
  assert.equal(actionLocalPosition(sc,'remove'),null)
  assert.ok(thinnerTask(sc));assert.equal(task.cans.length,2)
  // 캐비닛은 열원(설비 원점)에서 4 m 이상 떨어져 있다
  assert.ok(Math.hypot(task.cabinet.pos[0],task.cabinet.pos[2])>4)
  const points=thinnerPoints(sc,{nodes:{},thinner:{taken:[0],stored:0}})
  assert.deepEqual(points.map(p=>p.id),['thinner:1','thinner:cabinet'])
  assert.deepEqual(thinnerPoints(sc,{nodes:{fuel_removed:true}}).map(p=>p.id),['thinner:cabinet'])
 }
 const angles=[]
 for(let elapsed=8;elapsed<40;elapsed+=.1){
  const state=caseMotionAt('stove',caseWorkTime('stove',elapsed));angles.push(state.toolRotation[0])
  assert.ok(Math.abs(state.position[0])<1e-6);assert.equal(state.walkWeight,0)
 }
 assert.ok(Math.max(...angles)-Math.min(...angles)>.8)
})

test('thinner cabinet blocks crossing paths and stays outside S20 patrol lane',()=>{
 const scene=new Group(),cabinet=new Group(),{cabinet:spot}=THINNER_TASKS.s20
 cabinet.position.set(...spot.pos);cabinet.rotation.y=spot.yaw;cabinet.userData.collisionBoxes=[CABINET_BOX];scene.add(cabinet);scene.updateMatrixWorld(true)
 const field=navigationField(workerColliders(scene)),start=new Vector3(3,0,1.5),goal=new Vector3(6,0,1.5)
 assert.equal(field.clear(start,goal),false)
 const path=planWorkerPath(start,goal,field);assert.ok(path.length>1)
 let previous=start
 for(const point of path){assert.ok(field.clear(previous,point));previous=point}
 assert.ok(field.clear(new Vector3(2.5,0,-11.5),new Vector3(3,0,4)))
})

test('pouring moves both arms and stream joins the spout to the physical inlet',()=>{
 const rest=caseMotionAt('stove',8),pour=caseMotionAt('stove',10.5),geometry=createStoveStream()
 for(const side of ['right','left'])assert.ok(new Vector3(...rest[side]).distanceTo(new Vector3(...pour[side]))>.10)
 assert.ok(pour.lean-rest.lean>.15)
 for(let time=9.01;time<11.2;time+=.1){
  const state=caseMotionAt('stove',time)
  assert.deepEqual(stovePourPoint(state,1).toArray(),STOVE_INLET)
  let previous=stovePourPoint(state,0)
  for(let step=1;step<=100;step++){
   const point=stovePourPoint(state,step/100);assert.ok(point.y<=previous.y)
   if(point.y<=.835)assert.ok(Math.hypot(point.x,point.z)<.14)
   previous=point
  }
  updateStoveStream(geometry,state,time)
  assert.ok(geometry.attributes.position.array.every(Number.isFinite))
 }
})

test('every view down the stove opening hits its interior before the factory floor',()=>{
 const model=buildCaseMachine('stove');model.updateMatrixWorld(true)
 for(const xpos of [-.11,-.05,0,.05,.11])for(const zpos of [-.07,0,.07]){
  const ray=new Raycaster(new Vector3(xpos,.82,zpos),new Vector3(0,-1,0))
  const hits=ray.intersectObject(model,true)
  assert.ok(hits.length>0)
  assert.ok(hits[0].point.y>.18,`${xpos},${zpos}: bottom must be enclosed`)
 }
})

test('stove lid opens away from the flue and handle mounts contact both surfaces',()=>{
 const model=buildCaseMachine('stove');model.updateMatrixWorld(true)
 const hinge=model.getObjectByName('stove_lid_hinge'),lid=hinge.getObjectByName('stove_lid'),handle=hinge.getObjectByName('stove_lid_handle')
 const bounds=new Box3().setFromObject(hinge)
 assert.ok(bounds.min.x>-.02,'lid and handle must clear flue outer edge at x=-.037')
 assert.equal(lid.parent,handle.parent)
 const mounts=hinge.children.filter(child=>child.name==='stove_handle_mount')
 assert.equal(mounts.length,2)
 for(const mount of mounts){
  assert.ok(Math.abs((mount.position.y-.03)-.009)<1e-6)
  assert.ok(mount.position.y+.03>=handle.position.y-.013)
 }
})

test('heater replacement swaps the stove and flue without removing the sanding bench',()=>{
 const model=buildCaseMachine('stove'),parts=model.userData.parts
 assert.equal(parts.stove_heater.visible,true);assert.equal(parts.safe_heater.visible,false)
 setStoveHeaterState(model,true)
 assert.equal(parts.stove_heater.visible,false);assert.equal(parts.safe_heater.visible,true)
 assert.equal(parts.body.visible,true);assert.equal(parts.bench_details.visible,true)
 assert.equal(model.getObjectByName('stove_lid_hinge').parent,parts.stove_heater)
 setStoveHeaterState(model,false)
 assert.equal(parts.stove_heater.visible,true);assert.equal(parts.safe_heater.visible,false)
})

test('replacement heater cord has no vertices below the floor',()=>{
 const positions=electricHeaterCord().attributes.position
 for(let index=0;index<positions.count;index++)assert.ok(positions.getY(index)>.010)
})

test('each machine isolator warning plate contacts its cover instead of floating',()=>{
 const previous=globalThis.document
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fillText(){},ellipse(){},fill(){}})})}
 try{
 for(const kind of ['solvent','lathe','silo','washer','co2bank','hoist']){
  const model=buildCaseMachine(kind),station=model.getObjectByName('isolator'),plate=station.getObjectByName('attached_warning_plate')
  const housing=station.getObjectByName('control_housing'),back=plate.position.z-.0025
  // 표지 뒷면이 함(또는 덮개) 앞면에 닿아 있다
  const front=station.userData.isolatorType==='estop'?.112+.009/2:housing.position.z+housing.geometry.parameters.depth/2
  // 문이 달린 함은 문 두께(최대 8mm)만큼 앞에 붙는다
  assert.ok(back>=front-.00001&&back<=front+.00801)
  assert.ok(plate.position.y-.0275>.9)
  assert.ok(housing)
 }
 }finally{
  if(previous===undefined)delete globalThis.document
  else globalThis.document=previous
 }
})
