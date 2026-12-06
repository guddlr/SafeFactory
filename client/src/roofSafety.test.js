import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Group,Vector3,Texture,AnimationMixer} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {createRoofWalkway,createRoofLifeline,createWorkerHarness,updateRoofLifeline,roofWalkwayHeight,roofHeight,ROOF_SAFE_STAND,WALKWAY} from './roofSafety.js'
import {climbFor} from './climb.js'
import {investigationTargets} from './scenarioHints.js'
import {roofActionPoint,ROOF_ANCHOR} from './roofSafety.js'

test('roof action markers sit on the rooflight and physical anchor',()=>{
 const walkway=roofActionPoint('install'),anchor=roofActionPoint('lock')
 assert.deepEqual(walkway,[0,roofHeight(0)+.06,0])
 assert.deepEqual(anchor,ROOF_ANCHOR)
 const line=createRoofLifeline()
 assert.deepEqual(line.getObjectByName('roof_independent_anchor').position.toArray(),anchor)
 assert.equal(roofActionPoint('power_off'),null)
})

test('walkway follows roof slope with constant clearance and matching foot height',()=>{
 const deck=createRoofWalkway();deck.updateMatrixWorld(true)
 const hazard={program:'roof',pos:[2,0,-3],yaw:90},frame=new Group();frame.position.set(...hazard.pos);frame.rotation.y=Math.PI/2;frame.updateMatrixWorld(true)
 const climb=climbFor({hazard},{walkway:true})
 const gaps=[]
 for(const localZ of [-1.45,0,1.45]){
  const point=deck.localToWorld(new Vector3(0,WALKWAY.top,localZ))
  gaps.push(point.y-roofHeight(point.z))
  assert.ok(Math.abs(point.y-roofWalkwayHeight(point.x,point.z))<1e-8)
  const world=frame.localToWorld(point.clone())
  assert.ok(Math.abs(climb.floorAt(world.x,world.z,2)-point.y)<1e-8)
 }
 assert.ok(Math.max(...gaps)-Math.min(...gaps)<1e-8)
 assert.equal(roofWalkwayHeight(2,0),null)
})

test('stopped roof worker clears stock rails, panels and fragile rooflight',async()=>{
 const scenario=JSON.parse(await readFile(new URL('../../shared/scenarios/s16.json',import.meta.url),'utf8'))
 assert.ok(ROOF_SAFE_STAND[0]+.35<-.6)
 assert.ok(ROOF_SAFE_STAND[2]+.35<1.875)
 assert.ok(Math.abs(ROOF_SAFE_STAND[0]-2.5)>1)
 assert.ok(Math.abs(ROOF_SAFE_STAND[1]-roofHeight(ROOF_SAFE_STAND[2]))<.03)
 const witness=investigationTargets(scenario,{instructed:true,nodes:{}}).find(target=>target.id==='witness')
 const frame=new Group();frame.position.set(...scenario.hazard.pos);frame.rotation.y=scenario.hazard.yaw*Math.PI/180;frame.updateMatrixWorld(true)
 const expected=frame.localToWorld(new Vector3(...ROOF_SAFE_STAND).add(new Vector3(0,1.8,0)))
 assert.ok(expected.distanceTo(new Vector3(...witness.pos))<1e-8)
 for(const start of [-4,-1.35])for(let index=0;index<=20;index++){
  const point=new Vector3(start,2.42,0).lerp(new Vector3(...ROOF_SAFE_STAND),index/20)
  assert.ok(point.x+.3<-.6&&point.z+.3<1.875)
 }
})

test('lifeline follows actual dorsal ring under worker and workplace transforms',async()=>{
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(()=>({name:'test-images',loadTexture:()=>Promise.resolve(new Texture())}))
 const load=async path=>{const bytes=await readFile(new URL('../public/models/'+path,import.meta.url));return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')}
 const idle=await load('characters/real/anim/idle.glb')
 for(const scale of [.96,1.04]){
  const {scene}=await load('characters/real/ch17.glb'),frame=new Group(),worker=new Group(),line=createRoofLifeline()
  frame.position.set(3,0,-4);frame.rotation.y=.8;frame.add(worker,line);worker.add(scene);scene.scale.setScalar(scale)
  const bones={};scene.traverse(node=>{if(node.isBone)bones[node.name.replace(/^mixamorig\d*/,'')]=node})
  const mixer=new AnimationMixer(scene);mixer.clipAction(idle.animations[0]).play();mixer.update(0)
  const harness=createWorkerHarness(bones)
  for(const yaw of [0,Math.PI/2,Math.PI]){
   worker.position.set(...ROOF_SAFE_STAND);worker.rotation.y=yaw;bones.Spine2.rotation.x=.12*yaw
   frame.updateMatrixWorld(true);updateRoofLifeline(line,harness.ring);frame.updateMatrixWorld(true)
   const ring=harness.ring.getWorldPosition(new Vector3()),last=line.getObjectByName('worker_lanyard').children.at(-1)
   assert.ok(last.localToWorld(new Vector3(0,.5,0)).distanceTo(ring)<1e-6)
   assert.ok(ring.y-worker.position.y>1&&ring.y-worker.position.y<1.8)
  }
  harness.dispose();updateRoofLifeline(line,null)
  assert.equal(line.getObjectByName('worker_lanyard').visible,false)
 }
})
