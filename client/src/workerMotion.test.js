import {buildCaseMachine} from './caseMachines.js'
import {co2CutAt,co2WorkAt,CO2_GRIP,CO2} from './co2Cutting.js'
import {applyCaughtWork,caughtHands} from './caughtMotion.js'
import {victimAt} from './cutscene.js'
import {CASE_KINDS,caseMotionAt,caseWorkTime,updateCaseMachine,applyCaseWorker} from './caseWorkMotion.js'
import {pipelineFallAt,applyPipelineWork,PIPE_FALL} from './pipelineFall.js'
import {granulatorAt,applyGranulatorPose,GRANULATOR_CONTACT} from './granulatorMotion.js'
import {STACK,STACK_BOXES,stackBoxAt,stackVictimAt,applyStackVictimPose,stackBodyCapsules,separateStackBox,clearStackWorker} from './stackCollapse.js'
import {applyElectricContact,electricContactAt,ELECTRIC,LIVE_TERMINAL} from './electricContact.js'
import {SLIP} from './footSlip.js'
import {CHEMICAL,chemicalSpillAt,gripChemicalContainer} from './chemicalSpill.js'
import {Euler} from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Group,Texture,AnimationMixer,Vector3,Box3,Raycaster,Quaternion} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {createOperationTools,updateOperator,workcellCycle} from './workcellMotion.js'
import {PALM_GRIP} from './handGrip.js'
import {captureBonePose,restoreBonePose,restoreDialoguePose,lookAtWorkTarget} from './workerPose.js'
import {gripCarton} from './carryMotion.js'
import {createDebris,advanceDebris} from './productionDebris.js'
import {createCncPart} from './cncWorkpiece.js'
import {addStockLift,productionCycle} from './productionMotion.js'
import {createModelInstance} from './modelAppearance.js'
import {dispatchCycle} from './dispatchMotion.js'
import {createShippingCarton} from './shippingCarton.js'
import {inspectionProgram, createInspectionTools, updateInspection} from './inspectionMotion.js'
import {ladderFallAt, applyLadderFallPose, groundLadderVictim} from './ladderFall.js'
import {forkliftCollisionAt, FORKLIFT_HIT} from './forkliftCollision.js'
import {createWeldingTools, updateWeldingTools, weldingWorkAt} from './weldingMotion.js'
import {conveyorCycle,conveyorStationCycle,conveyorLineItems} from './conveyorMotion.js'
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(()=>({name:'test-images',loadTexture:()=>Promise.resolve(new Texture())}))
async function load(p){const b=await readFile(new URL('../public/models/'+p,import.meta.url));return loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')}
const config=JSON.parse(await readFile(new URL('../../shared/scenarios/s01.json',import.meta.url),'utf8')).housekeeping
const clips={}
for(const name of ['idle','pick_up','put_down','walk','carry_walk']){
  const g=await load('characters/real/anim/'+name+'.glb'),clip=g.animations[0]
  for(const tr of clip.tracks){if(!tr.name.endsWith('Hips.position'))continue;const v=tr.values,n=tr.times.length,x=v[0],z=v[2],dx=v[(n-1)*3]-x,dz=v[(n-1)*3+2]-z,T=tr.times[n-1];for(let k=0;k<n;k++){v[k*3]-=x+dx*tr.times[k]/T;v[k*3+2]-=z+dz*tr.times[k]/T}}
  clips[name]=clip
}

test('dialogue preserves loaded hands and tools without accumulating head turns',async()=>{
 const gltf=await load('characters/real/ch17.glb'),worker=new Group()
 worker.add(gltf.scene);worker.rotation.y=.7
 const bones={};gltf.scene.traverse(object=>{if(object.isBone)bones[object.name.replace(/^mixamorig\d*/,'')]=object})
 const mixer=new AnimationMixer(gltf.scene)
 mixer.clipAction(clips.idle).play();mixer.update(0)
 const neutral=captureBonePose(bones)
 gripCarton(worker,bones,new Vector3(0,1.15,.30))
 const carrying=captureBonePose(bones)
 const hands=['LeftHand','RightHand'].map(name=>bones[name].getWorldPosition(new Vector3()))
 for(let frame=0;frame<120;frame++){
  restoreDialoguePose(carrying,neutral,true)
  lookAtWorkTarget(bones,new Vector3(2,1.7,3))
  for(const [index,name]of ['LeftHand','RightHand'].entries()){
   assert.ok(bones[name].getWorldPosition(new Vector3()).distanceTo(hands[index])<1e-6)
  }
 }
 restoreDialoguePose(carrying,neutral,false)
 for(const saved of neutral)assert.deepEqual(saved.bone.quaternion.toArray(),saved.quaternion.toArray())
 restoreBonePose(carrying)
 for(const [index,name]of ['LeftHand','RightHand'].entries())assert.ok(bones[name].getWorldPosition(new Vector3()).distanceTo(hands[index])<1e-6)
})

test('caught workers keep palms on machinery while pelvis stays outside',async()=>{
 for(const [id,pos] of [['H-CAUGHT-01',[1.2,0,.72]],['H-CAUGHT-02',[.22,0,.98]]])for(const scale of [.96,1.04]){
  const gltf=await load('characters/real/ch17.glb'),frame=new Group(),anchor=new Group(),root=new Group()
  frame.rotation.y=.7;frame.add(anchor);anchor.position.set(...pos);anchor.rotation.y=Math.PI;anchor.add(root);root.add(gltf.scene);gltf.scene.scale.setScalar(scale)
  const bones={};gltf.scene.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig\d*/,'')]=o})
  const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(clips.idle).play();mixer.update(0);const pose=captureBonePose(bones)
  for(let t=0;t<14.5;t+=.15){
   restoreBonePose(pose);const v=victimAt('run',id,t);root.position.set(v.x,v.y,v.z);root.rotation.set(v.rx,0,v.rz);frame.updateMatrixWorld(true)
   applyCaughtWork(bones,frame,root,id,t)
   const targets=caughtHands(id,t)
   for(const [side,target] of [['Right',targets.right],['Left',targets.left]]){
    const palm=frame.worldToLocal(bones[`${side}Hand`].localToWorld(PALM_GRIP.clone()))
    assert.ok(palm.distanceTo(new Vector3(...target))<.045,`${id} ${scale} ${side} t=${t}: gap=${palm.distanceTo(new Vector3(...target))}`)
    const shoulder=bones[`${side}Arm`].getWorldPosition(new Vector3()),elbow=bones[`${side}ForeArm`].getWorldPosition(new Vector3()),hand=bones[`${side}Hand`].getWorldPosition(new Vector3())
    const angle=shoulder.sub(elbow).angleTo(hand.sub(elbow))*180/Math.PI
    assert.ok(angle>20&&angle<179.5,`${id} elbow ${angle}`)
   }
   for(const name of ['Hips','Spine','Spine1'])assert.ok(frame.worldToLocal(bones[name].getWorldPosition(new Vector3())).z>(id==='H-CAUGHT-01'?.50:.65),`${id} ${name} enters machine`)
  }
 }
})

test('pipeline work grips the flange tool, walks to the gap and drops vertically',async()=>{
 const gltf=await load('characters/real/ch17.glb'),frame=new Group(),root=new Group()
 frame.rotation.y=.7;frame.add(root);root.add(gltf.scene)
 const bones={};gltf.scene.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig\d*/,'')]=o})
 const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(clips.idle).play();mixer.update(0);const pose=captureBonePose(bones)
 for(const t of [0,.4,1.2,3,5,7]){
  restoreBonePose(pose);const s=pipelineFallAt(t);root.position.set(...s.position);root.rotation.y=s.yaw;frame.updateMatrixWorld(true)
  applyPipelineWork(bones,frame,t)
  for(const [side,target]of [['Right',s.right],['Left',s.left]]){
   const palm=frame.worldToLocal(bones[`${side}Hand`].localToWorld(PALM_GRIP.clone()))
   assert.ok(palm.distanceTo(new Vector3(...target))<.018,`${side} misses pipe tool at ${t}: ${palm.distanceTo(new Vector3(...target))}`)
  }
 }
 for(let t=PIPE_FALL.walkStart;t<PIPE_FALL.drop;t+=.02)assert.equal(pipelineFallAt(t).position[1],PIPE_FALL.height)
 // 가장자리 앞 발판에 멈춰 선 뒤, 오른발이 먼저 구멍에 빠지고 왼발은 발판에 붙어 있다가 미끄러진다
 const edge=pipelineFallAt(PIPE_FALL.drop),sink=pipelineFallAt(PIPE_FALL.drop+SLIP.sink-.05),fall=pipelineFallAt(PIPE_FALL.drop+SLIP.sink+.6)
 assert.ok(edge.position[0]<-.7,'stops on the deck before the opening')
 assert.ok(edge.position[1]-fall.position[1]>1.1&&fall.position[1]>=0,'drops to the floor below, not through it')
 assert.ok(Math.abs(fall.position[0]-edge.position[0])<.45,'no sideways flight')
 assert.ok(sink.rx<.4,'does not lie down before the rear foot slips')
 assert.ok(pipelineFallAt(PIPE_FALL.drop-1e-6).position.every((v,i)=>Math.abs(v-edge.position[i])<.00001),'no position teleport at the edge')
 for(const u of [.3,.5,.7]){
  restoreBonePose(pose);const t=PIPE_FALL.drop+u,s=pipelineFallAt(t);root.position.set(...s.position);root.rotation.set(...s.rotation);frame.updateMatrixWorld(true)
  applyPipelineWork(bones,frame,t);frame.updateMatrixWorld(true)
  const left=frame.worldToLocal(bones.LeftFoot.getWorldPosition(new Vector3())),right=frame.worldToLocal(bones.RightFoot.getWorldPosition(new Vector3()))
  const knee=frame.worldToLocal(bones.LeftLeg.getWorldPosition(new Vector3()))
  assert.ok(Math.abs(left.y-PIPE_FALL.height-.09)<.03&&left.x<-.7,`rear foot stays on the deck at u=${u}: ${left.x.toFixed(2)},${left.y.toFixed(2)}`)
  assert.ok(knee.y>PIPE_FALL.height-.02||knee.x>-.7,`rear knee must not sink into the deck at u=${u}: ${knee.x.toFixed(2)},${knee.y.toFixed(2)}`)
  if(u>=.5)assert.ok(right.y<PIPE_FALL.height-.2&&right.x>-.7,`front foot is down in the opening at u=${u}: ${right.x.toFixed(2)},${right.y.toFixed(2)}`)
 }
})

test('granulator feed keeps both palms on stock and contacts housing before shock',async()=>{
 for(const scale of [.96,1.04]){
  const gltf=await load('characters/real/ch17.glb'),frame=new Group(),anchor=new Group(),root=new Group()
  frame.rotation.y=.8;frame.position.set(2,0,-3);frame.add(anchor);anchor.position.set(0,0,1.24);anchor.rotation.y=Math.PI;anchor.add(root);root.add(gltf.scene);gltf.scene.scale.setScalar(scale)
  const bones={};gltf.scene.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig\d*/,'')]=o})
  const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(clips.idle).play();mixer.update(0);const neutral=captureBonePose(bones)
  for(let t=0;t<=11.21;t+=.1){
   restoreBonePose(neutral);const s=applyGranulatorPose(bones,frame,root,t);frame.updateMatrixWorld(true)
   if(s.held)for(const [side,sign]of [['Right',1],['Left',-1]]){
    const palm=frame.worldToLocal(bones[`${side}Hand`].localToWorld(PALM_GRIP.clone())),target=new Vector3(sign*.23,s.board[1],s.board[2])
    assert.ok(palm.distanceTo(target)<.012,`feed ${side} misses stock at ${t.toFixed(2)}: ${palm.distanceTo(target)}`)
    assert.ok(palm.z>.65,'hand stays outside feed opening')
   }
   if(t>11.19){const palm=frame.worldToLocal(bones.RightHand.localToWorld(PALM_GRIP.clone()));assert.ok(palm.distanceTo(new Vector3(...GRANULATOR_CONTACT))<.012,`contact precedes shock: ${palm.toArray()} gap=${palm.distanceTo(new Vector3(...GRANULATOR_CONTACT))}`)}
  }
 }
 assert.equal(granulatorAt(11.2).running,false)
 assert.equal(granulatorAt(9).visible,false)
})
test('s07 welding keeps elbows behind the wrists without wrist reversal',async()=>{
 const source=await readFile(new URL('./CaseWorkplace.jsx',import.meta.url),'utf8')
 const spec=Function(`return (${source.match(/const WELDER=(.*)/)[1]})`)()
 for(const scale of [.96,1.04]){
  const gltf=await load('characters/real/ch17.glb'),panel=await load('characters/real/anim/panel.glb'),frame=new Group(),worker=new Group()
  frame.position.set(3,0,-6);frame.rotation.y=.7;frame.add(worker);worker.position.set(...spec.pos);worker.rotation.y=Math.PI;worker.add(gltf.scene);gltf.scene.scale.setScalar(scale)
  const bones={};gltf.scene.traverse(node=>{if(node.isBone)bones[node.name.replace(/^mixamorig\d*/,'')]=node})
  const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(panel.animations[0]).play();mixer.setTime(1.2);bones.Hips.position.x=0;bones.Hips.position.z=0
  frame.updateMatrixWorld(true)
  const feet=Math.min(...['LeftToeBase','RightToeBase'].map(name=>frame.worldToLocal(bones[name].getWorldPosition(new Vector3())).y))
  gltf.scene.position.y=.03*scale-feet
  const tools=createWeldingTools(bones.Head);worker.add(tools)
  for(let time=0;time<36;time+=.2){
   updateWeldingTools(tools,worker,bones,time,true,spec.weld);frame.updateMatrixWorld(true)
   const shoulder=frame.worldToLocal(bones.RightArm.getWorldPosition(new Vector3())),elbow=frame.worldToLocal(bones.RightForeArm.getWorldPosition(new Vector3())),wrist=frame.worldToLocal(bones.RightHand.getWorldPosition(new Vector3()))
   const angle=shoulder.clone().sub(elbow).angleTo(wrist.clone().sub(elbow))
   assert.ok(elbow.z>wrist.z+.04,`elbow must stay behind wrist: ${time}`)
   assert.ok(angle>Math.PI/4&&angle<2.8,`natural elbow bend: ${angle}`)
   const wristAngle=bones.RightHand.quaternion.angleTo(new Quaternion())
   assert.ok(wristAngle<.7,`wrist reversal: ${wristAngle} at ${time}`)
   const torch=tools.getObjectByName('welding_torch'),axis=new Vector3(0,0,1).transformDirection(torch.matrixWorld)
   const outside=new Vector3(-1,0,0).transformDirection(worker.matrixWorld),back=new Vector3(0,0,-1).transformDirection(bones.RightHand.matrixWorld)
   assert.ok(back.dot(outside)>.95,'back of hand faces outside')
   const thumbBase=bones.RightHandThumb2.getWorldPosition(new Vector3()),thumbTip=bones.RightHandThumb4.getWorldPosition(new Vector3())
   assert.ok(thumbTip.clone().sub(thumbBase).normalize().dot(axis)>.99,'thumb follows handle length')
   const thumbLocal=torch.worldToLocal(thumbBase.clone())
   assert.ok(Math.abs(Math.hypot(thumbLocal.x,thumbLocal.y)-.03)<.002,'thumb rests on handle surface')
   const handleCenter=torch.getWorldPosition(new Vector3()),thumbRadial=thumbBase.clone().sub(handleCenter)
   thumbRadial.addScaledVector(axis,-thumbRadial.dot(axis))
   assert.ok(thumbRadial.y>0,'thumb rests above handle')
   for(const finger of ['Index','Middle','Ring','Pinky']){
    const fingertip=torch.worldToLocal(bones[`RightHand${finger}4`].getWorldPosition(new Vector3()))
    assert.ok(Math.hypot(fingertip.x,fingertip.y)<.045,`${finger} wraps handle`)
   }
   const tip=frame.worldToLocal(tools.getObjectByName('torch_tip').getWorldPosition(new Vector3()))
   assert.ok(tip.distanceTo(new Vector3(spec.weld.seamX+Math.sin(time*.35)*spec.weld.seamTravel,.91,-.2))<.012,`torch misses seam: ${time}`)
   const left=frame.worldToLocal(bones.LeftHand.localToWorld(PALM_GRIP.clone()))
   assert.ok(left.distanceTo(new Vector3(...spec.weld.leftFlat))<.012,`support palm stays on plate: ${scale} ${time} ${left.toArray()}`)
  }
 }
})

test('workshop welder traces the joint and lifts the torch before returning',async()=>{
 for(const scale of [.96,1.04]){
  const gltf=await load('characters/real/ch17.glb'),frame=new Group(),worker=new Group()
  frame.position.set(2,0,3);frame.rotation.y=.6;frame.add(worker);worker.position.set(.1,0,.24);worker.rotation.y=Math.PI;worker.add(gltf.scene);gltf.scene.scale.setScalar(scale)
  const bones={};gltf.scene.traverse(node=>{if(node.isBone)bones[node.name.replace(/^mixamorig\d*/,'')]=node})
  const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(clips.idle).play();mixer.update(0)
  const pose=captureBonePose(bones),tools=createWeldingTools(bones.Head);worker.add(tools)
  for(let time=0;time<24;time+=.2){
   restoreBonePose(pose);const work=weldingWorkAt(time)
   updateWeldingTools(tools,worker,bones,time,true,work);frame.updateMatrixWorld(true)
   const tip=frame.worldToLocal(tools.getObjectByName('torch_tip').getWorldPosition(new Vector3()))
   assert.ok(tip.distanceTo(new Vector3(...work.target))<.012,`workshop contact ${time}: ${tip.toArray()}`)
   assert.equal(tools.getObjectByName('weld_contact').visible,work.arcOn)
   assert.ok(bones.RightHand.quaternion.angleTo(new Quaternion())<.9,`workshop wrist ${time}`)
   const support=bones.RightHand.getWorldPosition(new Vector3()).add(new Vector3(.08,-.035,-.04).transformDirection(worker.matrixWorld).multiplyScalar(.095))
   assert.ok(bones.LeftHand.localToWorld(PALM_GRIP.clone()).distanceTo(support)<.015,`support hand ${time}`)
   const facing=new Vector3(0,0,1).transformDirection(bones.Head.matrixWorld)
   const forward=new Vector3(0,0,1).transformDirection(worker.matrixWorld)
   assert.ok(facing.dot(forward)>.8&&facing.y>-.53,`head and shield must face forward, not fold into chest: ${time}`)
   const shield=bones.Head.getObjectByName('welding_face_shield')
   assert.equal(shield.parent,bones.Head)
   assert.ok(new Vector3(0,1,0).transformDirection(shield.matrixWorld).y>.8,'shield stays upright in front of face')
  }
 }
 assert.equal(weldingWorkAt(9).arcOn,false)
 assert.ok(weldingWorkAt(9).target[1]>.90)
 assert.deepEqual(weldingWorkAt(0),weldingWorkAt(12))
})

test('cutscene welding torch stays in palm through nested actor frames and retreat', async()=>{
  const gltf=await load('characters/real/ch17.glb'), table=new Group(), anchor=new Group(), stunt=new Group(), worker=new Group()
  table.position.set(3,0,-6);table.rotation.y=.7;table.add(anchor);anchor.position.set(.1,0,.46);anchor.rotation.y=Math.PI;anchor.add(stunt);stunt.add(worker);worker.add(gltf.scene)
  const bones={};gltf.scene.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig\d*/,'')]=o})
  const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(clips.idle).play();mixer.update(0)
  const pose=captureBonePose(bones), tools=createWeldingTools(bones.Head);worker.add(tools)
  for(const time of [0,5,11,11.6,12.5,14.2]){
    restoreBonePose(pose);stunt.position.z=time<11.6?0:-.6;table.updateMatrixWorld(true)
    updateWeldingTools(tools,worker,bones,time,true,{source:table,reacting:time>=11.6});table.updateMatrixWorld(true)
    const torch=tools.getObjectByName('welding_torch')
    assert.ok(torch.getWorldPosition(new Vector3()).distanceTo(bones.RightHand.localToWorld(PALM_GRIP.clone()))<.002)
    if(time>=11.6){assert.equal(tools.getObjectByName('weld_contact').visible,false);assert.equal(torch.scale.z,1)}
  }
})
test('ladder landing keeps the real skeleton above the floor and ends prone', async () => {
  for(const scale of [.96,1.04]) {
    const gltf=await load('characters/real/ch17.glb'), world=new Group(), root=new Group()
    world.position.set(2,0,-4); world.rotation.y=.7; world.add(root); root.add(gltf.scene); gltf.scene.scale.setScalar(scale)
    const bones={}; gltf.scene.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig\d*/,'')]=o})
    const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(clips.idle).play();mixer.update(0)
    const pose=captureBonePose(bones)
    for(let t=12.75;t<=14.5;t+=.025){
      restoreBonePose(pose);const p=ladderFallAt(t,1.213)
      root.position.set(p.x,1.213+p.y,p.z);root.rotation.set(p.rx,0,p.rz)
      applyLadderFallPose(bones,pose,pose,t);groundLadderVictim(bones,root)
      for(const n of ['Head','Hips','LeftHand','RightHand','LeftFoot','RightFoot'])assert.ok(bones[n].getWorldPosition(new Vector3()).y>=.045,n)
      if(t>14)assert.ok(Math.abs(bones.Head.getWorldPosition(new Vector3()).y-bones.Hips.getWorldPosition(new Vector3()).y)<.3,'body rests horizontally')
    }
  }
})
test('forklift and pedestrian meet at fork contact, then brake and fall',()=>{
  const before=forkliftCollisionAt(9), hit=forkliftCollisionAt(FORKLIFT_HIT), end=forkliftCollisionAt(14.4)
  assert.ok(before.vehicle[2]>hit.vehicle[2] && before.person[0]>hit.person[0])
  assert.equal(hit.vehicle[0],hit.person[0]);assert.ok(Math.abs(hit.vehicle[2]-2.3-hit.person[2])<.01)
  assert.ok(end.vehicle[2]>=hit.vehicle[2]-.23)
  assert.equal(end.walking,false);assert.ok(Math.abs(end.rotation[2])>1.5)
})
test('shipping inspectors keep notebook and pen in their hands while checking both rack positions', async t => {
  let worst = 0
  for (const scale of [.96, 1.04]) {
    const g = await load('characters/real/ch17.glb'), worker = new Group()
    worker.position.set(-2.8, 0, -13); worker.rotation.y = -Math.PI / 2
    worker.add(g.scene); g.scene.scale.setScalar(scale)
    const bones = {}; g.scene.traverse(o => { if(o.isBone) bones[o.name.replace(/^mixamorig\d*/, '')] = o })
    const mixer = new AnimationMixer(g.scene); mixer.clipAction(clips.idle).play()
    const root = createInspectionTools(); worker.add(root)
    const steps = inspectionProgram({pos:[-.8,0,-13]})
    assert.equal(steps.filter(s => s.inspection === 'write').length, 2)
    assert.equal(steps.filter(s => s.inspection === 'point').length, 2)
    let pose
    for (const step of steps.filter(s => s.inspection)) for(let time = 0; time < step.dur; time += .25) {
      restoreBonePose(pose); mixer.setTime(time); worker.updateMatrixWorld(true); pose = captureBonePose(bones)
      const {leftTarget, grip} = updateInspection(root, worker, bones, step, time, scale)
      worker.updateMatrixWorld(true)
      worst = Math.max(worst, bones.LeftHand.localToWorld(PALM_GRIP.clone()).distanceTo(leftTarget))
      assert.ok(root.getObjectByName('inspection_pen').getWorldPosition(new Vector3()).distanceTo(grip) < .00001)
      if(step.inspection === 'write' && time > .65 && time < step.dur - .65) {
        const tip = root.getObjectByName('inspection_pen').localToWorld(new Vector3(0,-.07,0))
        const onPaper = root.getObjectByName('inspection_notebook').worldToLocal(tip)
        assert.ok(Math.abs(onPaper.y - .02) < .025, `pen off paper: ${onPaper.y}`)
        assert.ok(Math.abs(onPaper.x) < .1125 && Math.abs(onPaper.z) < .1425)
      }
      assert.ok(Object.values(bones).every(b => b.quaternion.toArray().every(Number.isFinite)))
    }
  }
  t.diagnostic(`notebook palm gap ${(worst * 1000).toFixed(1)} mm`)
  assert.ok(worst < .035)
})
for(const kind of ['maintenance','press','cnc','workbench','conveyor_feed','conveyor_inspect','conveyor_pack','line_dispatch','cleaning'])test(`${kind}: actual scaled skeleton keeps palms on the handled objects`,async t=>{
  let worst=0,where='',fileError=0
  for(const lane of (kind.startsWith('conveyor_')?[0,1]:[0]))for(const scale of [.96,1.04]){
    const g=await load('characters/real/ch17.glb'),frame=new Group(),worker=new Group();frame.rotation.y=.65;frame.position.set(3,0,-5);frame.add(worker);worker.add(g.scene);g.scene.scale.setScalar(scale)
    const bones={};g.scene.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig\d*/,'')]=o})
    const mixer=new AnimationMixer(g.scene),root=createOperationTools(kind);worker.add(root);let pose=null,feet=null
    const op={kind,phase:0,config,lane},duration=kind==='workbench'?42:kind==='cnc'?46:kind==='cleaning'?20:(kind.startsWith('conveyor_')||kind==='line_dispatch')?100:36
    const check=(side,target,time,stage)=>{
      const err=bones[side+'Hand'].localToWorld(PALM_GRIP.clone()).distanceTo(target)
      if(err>worst){worst=err;where=`lane ${lane} ${scale} ${time.toFixed(2)} ${stage} ${side}`}

      assert.ok(2*Math.acos(Math.min(1,Math.abs(bones[side+'Hand'].quaternion.w)))<.601,'wrist flexion limit')
    }
    for(let time=0;time<duration;time+=.2){
      restoreBonePose(pose);mixer.stopAllAction();const c0=workcellCycle(kind,time,0,op),id=c0.poseTime!=null?(c0.poseClip??'pick_up'):c0.walk?(c0.holding?'carry_walk':'walk'):'idle'
      mixer.clipAction(clips[id]).reset().play();mixer.setTime(c0.poseTime??time);frame.updateMatrixWorld(true);pose=captureBonePose(bones)
      const c=updateOperator(root,worker,bones,op,time);frame.updateMatrixWorld(true)
      if(kind.startsWith('conveyor_')){const now=['LeftFoot','RightFoot'].map(n=>bones[n].getWorldPosition(new Vector3()));feet??=now;now.forEach((v,i)=>assert.ok(v.distanceTo(feet[i])<.00001,'feet remain planted'))}
      if(kind==='cleaning'){
        check('Right',root.getObjectByName('industrial_broom').localToWorld(new Vector3(0,.76,0)),time,c.walk?'walk':'sweep')
        check('Left',root.getObjectByName('industrial_dustpan').localToWorld(new Vector3(0,.93,-.31)),time,'dustpan')
      }else if((kind.startsWith('conveyor_')||kind==='line_dispatch')&&c.holding){
        const carton=c.holdingCarton,target=root.getObjectByName(carton?'packing_carton':'conveyor_product')
        check('Right',target.localToWorld(new Vector3(carton?.15:.075,0,0)),time,c.stage)
        if(carton||(kind==='conveyor_inspect'&&c.part[1]>1.25))check('Left',target.localToWorld(new Vector3(carton?-.15:-.075,0,0)),time,c.stage)
      }else if(c.holding&&!(kind==='press'&&time<5.4)){
        const right=new Vector3(-1,0,0).transformDirection(worker.matrixWorld),center=frame.localToWorld(new Vector3(...c.part)),spread=kind==='press'?.115:kind==='cnc'?.090:.078
        for(const[side,sign]of(c.oneHand?[['Right',1]]:[['Right',1],['Left',-1]]))check(side,center.clone().addScaledVector(right,sign*spread),time,c.stage)
      }
      const tool=root.getObjectByName('operation_hand_tool')??root.getObjectByName('production_'+c.tool)
      if(tool?.visible){check('Right',tool.getWorldPosition(new Vector3()),time,c.stage);if(c.tool==='file'){const target=tool.localToWorld(new Vector3(0,.006,.33));fileError=Math.max(fileError,bones.LeftHand.localToWorld(PALM_GRIP.clone()).distanceTo(target));check('Left',target,time,c.stage)}}
    }
  }
  t.diagnostic(`worst grip gap ${(worst*1000).toFixed(1)} mm at ${where}; file support ${(fileError*1000).toFixed(1)} mm`)
  assert.ok(worst<.035,`palm detached by ${worst.toFixed(3)} m at ${where}`)
  assert.ok(fileError<.003)
})
test('sweeping removes contacted debris, leaves other patches and keeps cleared floor empty',()=>{
  const root=createDebris(config)
  advanceDebris(root,config,0);assert.equal(root.userData.particles.filter(p=>p.hidden).length,0)
  for(let time=0;time<12;time+=1/60)advanceDebris(root,config,time)
  assert.equal(root.userData.particles.filter(p=>p.patch===0&&p.hidden).length,40)
  assert.equal(root.userData.particles.filter(p=>p.patch!==0&&p.hidden).length,0)
  advanceDebris(root,config,13);assert.equal(root.userData.particles.filter(p=>p.patch===0&&p.hidden).length,40)
})
test('CNC stock, carried blank and finished flange use distinct consistent geometry',async()=>{
  const raw=createCncPart(false),finished=createCncPart(true);raw.updateMatrixWorld(true);finished.updateMatrixWorld(true)
  const ray=new Raycaster(new Vector3(0,1,0),new Vector3(0,-1,0))
  assert.ok(ray.intersectObject(raw,true).length>0,'blank is solid')
  assert.equal(ray.intersectObject(finished,true).length,0,'finished bore is genuinely open')
  const stock=createModelInstance((await load('props/cnc_raw.glb')).scene,'cnc_raw');addStockLift(stock,0,'cnc_raw')
  const hand=createOperationTools('cnc').getObjectByName('raw_blank')
  assert.deepEqual(new Box3().setFromObject(stock.getObjectByName('stock_pick_blank')).getSize(new Vector3()).toArray().map(v=>+v.toFixed(5)),new Box3().setFromObject(hand).getSize(new Vector3()).toArray().map(v=>+v.toFixed(5)))
  for(let t=0;t<46;t+=.1){const c=productionCycle('cnc',t);if(c.spindle){assert.equal(c.door,0);assert.equal(c.holding,false);assert.equal(c.tool,null)}}
})
test('finished totes vary contents while reserving the actual deposit spot',async()=>{
  const source=(await load('props/assy_raw.glb')).scene,counts=new Set()
  for(const seed of [1,2,3,4,5,6]){const model=createModelInstance(source,'assy_raw');addStockLift(model,0,'bench',seed);addStockLift(model,0,'bench',seed)
    let samples=0;model.traverse(o=>{if(o.name==='tote_loose_parts')assert.equal(o.visible,false);if(o.name==='bench_finished_sample')samples++});assert.equal(samples,1)
    const parts=model.getObjectByName('bench_finished_inventory').children;counts.add(parts.length)
    for(const part of parts)assert.ok(Math.hypot(part.position.x,part.position.z-.12)>.14)
  }
  assert.ok(counts.size>1)
})
test('conveyor operators stay planted and the same product passes between sections',()=>{
  for(const kind of ['conveyor_feed','conveyor_inspect','conveyor_pack'])for(let t=0;t<100;t+=.1){
    const c=conveyorCycle(kind,t);assert.deepEqual(c.worker,[.18,0,.64]);assert.equal(c.yaw,Math.PI);assert.equal(c.walk,false)
  }
  const inspect=conveyorCycle('conveyor_inspect',17.4);assert.equal(inspect.stage,'inspect');assert.ok(inspect.part[1]>1.45)
  assert.equal(conveyorCycle('conveyor_inspect',15.8+60+3).stage,'reject')
  for(const [from,to,end]of [['feed','inspect',15.8],['inspect','pack',31.7]]){
    const before=conveyorCycle('conveyor_'+from,end-.00001),after=conveyorCycle('conveyor_'+to,end+.00001)
    assert.equal(before.item,after.item);assert.ok(Math.abs(before.part[0]-(to==='pack'?5.95:6.4)-after.part[0])<.0001)
    assert.ok(Math.abs(before.part[1]-after.part[1])<.0001)
  }
  assert.equal(conveyorCycle('conveyor_pack',33.7).stage,'fold')
  assert.equal(conveyorCycle('conveyor_pack',34.4).stage,'seal')
  assert.equal(conveyorCycle('conveyor_pack',36.2).stage,'place_carton')
  assert.equal(conveyorCycle('conveyor_pack',31.7+60+2).visible,false,'rejected item never reaches packer')
})

test('two staggered crews process only fed items and share continuous handoffs',()=>{
  assert.ok(conveyorLineItems(0).every(c=>c.role==='feed'&&c.item===0))
  assert.equal(dispatchCycle(0).cartonVisible,false)
  for(const lane of [0,1]){
    const primary=conveyorStationCycle({kind:'conveyor_feed',lane:0},25),secondary=conveyorStationCycle({kind:'conveyor_feed',lane:1},25)
    assert.ok(Math.abs(primary.worker[0]-secondary.worker[0])>=1.4,'same-role workers are separated along the belt')
    assert.ok(primary.worker[2]*secondary.worker[2]<0)
    for(const [from,to,at,delta]of [['feed','inspect',15.8,6.4],['inspect','pack',31.7,6.4]]){
      const before=conveyorStationCycle({kind:'conveyor_'+from,lane},at+lane*10-.00001)
      const after=conveyorStationCycle({kind:'conveyor_'+to,lane},at+lane*10+.00001)
      assert.equal(before.item,after.item)
      const a=new Vector3(...before.part),b=new Vector3(...after.part);b.x+=delta
      assert.ok(a.distanceTo(b)<.0001,'no position jump between sections')
    }
  }
  for(let t=0;t<140;t+=.1){
    const items=conveyorLineItems(t),d=dispatchCycle(t);if(d.cartonVisible)items.push(d)
    const ids=items.map(c=>c.item);assert.equal(new Set(ids).size,ids.length,'one visible mesh per item')
    assert.ok(ids.every(id=>id>=0&&id*10<=t),'no product appears before feeding')
  }
  const stock=createShippingCarton(),moving=createOperationTools('conveyor_pack').getObjectByName('packing_carton')
  for(const sign of [-1,1])moving.getObjectByName('carton_flap_'+sign).rotation.z=sign*Math.PI
  const a=new Box3().setFromObject(stock).getSize(new Vector3()),b=new Box3().setFromObject(moving).getSize(new Vector3())
  for(const axis of ['x','y','z'])assert.ok(Math.abs(a[axis]-b[axis])<.008,'shipping and packed carton dimensions match')
})

test('chemical transport holds the container, releases during the fall, and settles above floor',async()=>{
  const gltf=await load('characters/real/ch17.glb'),frame=new Group(),root=new Group()
  frame.position.set(3,0,-5);frame.rotation.y=.7;frame.add(root);root.add(gltf.scene)
  const bones={};gltf.scene.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig\d*/,'')]=o})
  const mixer=new AnimationMixer(gltf.scene);const walk=mixer.clipAction(clips.walk).play();mixer.update(0)
  const neutral=captureBonePose(bones)
  for(const t of [0,4,8,10.4,10.8,11.04,11.06,11.5,12.5,14.2]){
    const state=chemicalSpillAt(t);root.position.set(...state.person);root.rotation.set(...state.rotation)
    walk.time=(state.distance/.9)%clips.walk.duration;mixer.update(0)
    if(t>=10.4){const sample=captureBonePose(bones);applyLadderFallPose(bones,sample,neutral,12.35+(t-10.4)*1.15);groundLadderVictim(bones,root)}
    frame.updateMatrixWorld(true)
    if(!state.released){
      gripChemicalContainer(bones,frame,t)
      for(const [side,x] of [['Left',.19],['Right',-.19]]){
        const target=frame.localToWorld(new Vector3(x,.02,0).applyEuler(new Euler(...state.containerRotation)).add(new Vector3(...state.container)))
        const error=bones[side+'Hand'].localToWorld(PALM_GRIP.clone()).distanceTo(target)
        assert.ok(error<.035,`t=${t} ${side} grip error ${error}`)
      }
    }
    assert.ok(state.container[1]>=.23)
    if(t>=11.9) {
      root.updateWorldMatrix(true,true)
      const can=frame.localToWorld(new Vector3(...state.container))
      for(const name of ['Head','Spine2','Hips','LeftHand','RightHand']) {
        assert.ok(can.distanceTo(bones[name].getWorldPosition(new Vector3()))>.38,`container intersects ${name}`)
      }
    }

    if(t>=12.5){assert.ok(state.rotation[0]>1.5);assert.ok(state.puddle>0);assert.equal(state.released,true)}
  }
  assert.equal(chemicalSpillAt(10).spilling,false)
  assert.equal(chemicalSpillAt(10.9).spilling,true)
  const a=chemicalSpillAt(CHEMICAL.release-1e-6),b=chemicalSpillAt(CHEMICAL.release)
  assert.ok(new Vector3(...a.container).distanceTo(new Vector3(...b.container))<.001)
})

test('chemical container clears the body throughout the fall at 100 Hz',async()=>{
 for(const scale of [.96,1.04]) {
  const gltf=await load('characters/real/ch17.glb'),frame=new Group(),root=new Group()
  frame.rotation.y=.7;frame.position.set(2,0,-3);frame.add(root);root.add(gltf.scene);gltf.scene.scale.setScalar(scale)
  const bones={};gltf.scene.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig\d*/,'')]=o})
  const mixer=new AnimationMixer(gltf.scene),walk=mixer.clipAction(clips.walk).play();mixer.update(0)
  const neutral=captureBonePose(bones)
  for(let t=10.4;t<=12.5;t+=.01) {
   const state=chemicalSpillAt(t);root.position.set(...state.person);root.rotation.set(...state.rotation)
   walk.time=(state.distance/.9/scale)%clips.walk.duration;mixer.update(0)
   applyLadderFallPose(bones,captureBonePose(bones),neutral,12.35+(t-10.4)*1.15);groundLadderVictim(bones,root)
   if(!state.released)gripChemicalContainer(bones,frame,t)
   root.updateWorldMatrix(true,true)
   const inv=new (await import('three')).Quaternion().setFromEuler(new Euler(...state.containerRotation)).invert()
   // Conservative oriented bounds include the molded handle and neck.
   for(const [from,to,radius] of [['Hips','Spine2',.19],['Spine2','Neck',.16],['Neck','Head',.15],['LeftUpLeg','LeftLeg',.11],['RightUpLeg','RightLeg',.11],['LeftLeg','LeftFoot',.09],['RightLeg','RightFoot',.09]]) {
    const a=frame.worldToLocal(bones[from].getWorldPosition(new Vector3())),b=frame.worldToLocal(bones[to].getWorldPosition(new Vector3()))
    for(let k=0;k<=10;k++) {
     const q=a.clone().lerp(b,k/10).sub(new Vector3(...state.container)).applyQuaternion(inv)
     const dx=Math.max(0,Math.abs(q.x)-.18),dy=Math.max(0,-.195-q.y,q.y-.31),dz=Math.max(0,Math.abs(q.z)-.14)
     assert.ok(Math.hypot(dx,dy,dz)>radius*scale+.025,`t=${t.toFixed(2)} scale=${scale} collision ${from}-${to} gap=${Math.hypot(dx,dy,dz)}`)
    }
   }
  }
 }
})

test('filling sidestep keeps the planted foot stationary on the actual skeleton',async()=>{
 const gltf=await load('characters/real/ch17.glb'),frame=new Group(),root=new Group();frame.add(root);root.add(gltf.scene)
 frame.rotation.y=.7;frame.position.set(2,0,-3)
 const bones={};gltf.scene.traverse(object=>{if(object.isBone)bones[object.name.replace(/^mixamorig\d*/,'')]=object})
 const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(clips.idle).play();mixer.update(0)
 const neutral=captureBonePose(bones)
 for(const scale of [.96,1,1.04]){
  gltf.scene.scale.setScalar(scale)
  const planted={}
  for(let time=0;time<=2;time+=.025){
   restoreBonePose(neutral)
   const state=caseMotionAt('filling',time);root.position.set(...state.position);root.rotation.set(...state.rotation);frame.updateMatrixWorld(true)
   applyCaseWorker(bones,frame,root,'filling',time)
   const side=time<1?'Left':'Right',point=bones[side+'Foot'].getWorldPosition(new Vector3())
   if(!planted[side])planted[side]=point.clone()
   assert.ok(point.distanceTo(planted[side])<.003,`${scale} ${time} ${side} drift ${point.distanceTo(planted[side])}`)
  }
 }
})

test('curated case workers keep both palms on the moving tools before the accident',async()=>{
 const gltf=await load('characters/real/ch17.glb'),frame=new Group(),root=new Group();frame.add(root);root.add(gltf.scene)
 frame.rotation.y=.7;frame.position.set(2,0,-3)
 const bones={};gltf.scene.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig\d*/,'')]=o})
 const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(clips.idle).play();mixer.update(0);const neutral=captureBonePose(bones),failures=[]
 for(const scale of [.96,1,1.04])for(const kind of CASE_KINDS)for(const t of [0,1,3,5,7,9,10.5,11.19]){
  gltf.scene.scale.setScalar(scale)
  restoreBonePose(neutral);const s=caseMotionAt(kind,t);root.position.set(...s.position);root.rotation.set(...s.rotation);frame.updateMatrixWorld(true)
  applyCaseWorker(bones,frame,root,kind,t)
  if(kind==='co2bank')for(const [name,bone]of Object.entries(bones)){
   if(!/^(Left|Right)(Hand|ForeArm)/.test(name))continue
   const point=frame.worldToLocal(bone.getWorldPosition(new Vector3()))
   assert.ok(point.z>.03,`${name} must stay in front of CO2 cylinders: ${point.z}`)
  }
  if(kind==='filling'&&s.relaxed>.99){
   for(const name of ['LeftArm','RightArm','LeftForeArm','RightForeArm','LeftHand','RightHand']){
    const original=neutral.find(saved=>saved.bone===bones[name])
    assert.ok(bones[name].quaternion.clone().normalize().angleTo(original.quaternion.clone().normalize())<.001,`filling idle arm: ${name}`)
   }
   continue
  }
  for(const [side,target]of [['Right',s.right],['Left',s.left]]){
   const error=bones[`${side}Hand`].localToWorld(PALM_GRIP.clone()).distanceTo(frame.localToWorld(new Vector3(...target)))
   if(!Number.isFinite(error)||error>.045)failures.push(`${kind} scale=${scale} ${t} ${side}: ${error.toFixed(3)}m`)
  }
 }
 assert.deepEqual(failures,[])
})

test('platform carrying never crosses hands and filling lowers arms after the control press',()=>{
 for(const kind of ['roof','grating'])for(let t=0;t<11.2;t+=.1){
  const s=caseMotionAt(kind,t)
  assert.ok(s.right[2]>s.left[2],`${kind}: hands crossed in the walking direction`)
  assert.ok(s.tool[0]-.25>s.position[0]+.15,`${kind}: panel intersects torso`)
 }
 const placed=caseMotionAt('filling',2),press=caseMotionAt('filling',3),monitor=caseMotionAt('filling',6)
 assert.ok(Math.abs(placed.container[0])<.00001);assert.ok(press.controlPress>.9)
 assert.ok(monitor.right[1]<1&&monitor.left[1]<1,'both hands rest below the waist after pressing')
 assert.equal(caseWorkTime('filling',70),8,'interactive filling does not teleport the container each cycle')
 for(const t of [6,12,18])assert.ok(Math.abs(caseWorkTime('grating',t-.001)-caseWorkTime('grating',t+.001))<.003,'no loop pose jump')
})

test('electric contact reaches the live terminal before a single synchronized reaction',async()=>{
 for(const scale of [.96,1.04]) {
  const gltf=await load('characters/real/ch17.glb'),frame=new Group(),anchor=new Group(),root=new Group()
  frame.rotation.y=.6;frame.position.set(2,0,-4);frame.add(anchor);anchor.position.z=.60;anchor.rotation.y=Math.PI;anchor.add(root);root.add(gltf.scene);gltf.scene.scale.setScalar(scale)
  const bones={};gltf.scene.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig\d*/,'')]=o})
  const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(clips.idle).play();mixer.update(0);const neutral=captureBonePose(bones)
  for(const t of [0,4,8,9,10,11,11.19,11.2,11.3,11.42,11.8,12.5,14,...Array.from({length:221},(_,i)=>9+i*.01),...Array.from({length:171},(_,i)=>11.2+i*.01)]) {
   restoreBonePose(neutral);const state=electricContactAt(t);root.position.set(state.x,state.y,state.z);root.rotation.set(state.rx,0,state.rz)
   applyElectricContact(bones,frame,t,root);if(t>=12)groundLadderVictim(bones,root);root.updateWorldMatrix(true,true)
   const distance=bones.RightHandIndex4.getWorldPosition(new Vector3()).distanceTo(frame.localToWorld(new Vector3(...LIVE_TERMINAL)))
   if(t>=ELECTRIC.contact && t<=ELECTRIC.release) {
     assert.ok(distance<.006,`scale=${scale} t=${t} fingertip distance=${distance}`)
     const finger=bones.RightHandIndex4.getWorldPosition(new Vector3()).sub(bones.RightHandIndex1.getWorldPosition(new Vector3())).normalize()
     const forward=new Vector3(0,0,-1).transformDirection(frame.matrixWorld)
     assert.ok(finger.dot(forward)>.65,`fingers must point toward panel, dot=${finger.dot(forward)}`)
     const elbow=frame.worldToLocal(bones.RightForeArm.getWorldPosition(new Vector3()))
     assert.ok(elbow.z<.85,'elbow must stay in front of torso')
   }
   const shoulder=root.worldToLocal(bones.RightArm.getWorldPosition(new Vector3()))
   const elbow=root.worldToLocal(bones.RightForeArm.getWorldPosition(new Vector3()))
   const wrist=root.worldToLocal(bones.RightHand.getWorldPosition(new Vector3()))
   if(t>=9 && t<=ELECTRIC.contact){
     assert.ok(wrist.z>elbow.z+.04,`hand must lead elbow toward panel at ${t}`)
     assert.ok(Math.abs(elbow.x-shoulder.x)<.12,`elbow flares sideways while raising arm at ${t}`)
   }
   {
     assert.ok(elbow.z>shoulder.z-.06,`t=${t} elbow folds behind torso`)
     assert.ok(wrist.z>shoulder.z-.06,`t=${t} wrist folds behind torso`)
   }
   if(t<ELECTRIC.contact){assert.equal(state.spark,0);assert.equal(state.recoil,0)}
   if(t===9){
     assert.ok(distance>.15)
     for(const finger of ['Index','Middle','Ring','Pinky'])for(let i=1;i<=3;i++)assert.ok(Math.abs(bones[`RightHand${finger}${i}`].rotation.x)<.001,'fingers start open')
   }
   if(t===10)assert.ok(bones.RightHandMiddle2.rotation.x>.1&&bones.RightHandMiddle2.rotation.x<1.2,'hand closes progressively while reaching')
   if(t>=12.5)assert.ok(distance>.3)
   if(t>=12.1)for(const side of ['Right','Left']){
     const upper=root.worldToLocal(bones[`${side}Arm`].getWorldPosition(new Vector3()))
     const bend=root.worldToLocal(bones[`${side}ForeArm`].getWorldPosition(new Vector3()))
     const palm=root.worldToLocal(bones[`${side}Hand`].getWorldPosition(new Vector3()))
     assert.ok(bend.z>upper.z-.02,`${side} elbow behind torso during fall at ${t}`)
     assert.ok(palm.z>bend.z+.08,`${side} forearm bends backwards during fall at ${t}`)
     assert.ok(palm.y>bend.y+.05,`${side} wrist must stay above elbow at ${t}: wrist=${palm.toArray()} elbow=${bend.toArray()}`)
     assert.ok(bones[`${side}Hand`].quaternion.angleTo(new Quaternion())<.01,`${side} wrist twisted during fall`)
   }
  }
 }
 assert.ok(electricContactAt(11.7).fall===0)
 assert.ok(electricContactAt(13.4).rx < -1.5)
 assert.equal(electricContactAt(13.4).shiver,0)
 assert.equal(electricContactAt(ELECTRIC.contact).spark,1)
 assert.equal(electricContactAt(ELECTRIC.contact+.23).spark,0)
})

test('collapsing cargo stays rigid until landing and clears the falling worker',async()=>{
 const gltf=await load('characters/real/ch17.glb'),frame=new Group(),anchor=new Group(),root=new Group()
 // s10 맵과 같은 배치: 작업자는 적재물의 +x 쪽(1.3, 0.7)에서 적재물(-x)을 보고 서 있다
 frame.add(anchor);anchor.position.set(1.3,0,.7);anchor.rotation.y=-Math.PI/2;anchor.add(root);root.add(gltf.scene)
 const bones={};gltf.scene.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig\d*/,'')]=o})
 const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(clips.idle).play();mixer.update(0);const neutral=captureBonePose(bones)
 let minGap=Infinity
 for(let t=10.4;t<14.5;t+=.02){
  const state=stackVictimAt(t);root.position.set(state.x,state.y,state.z);root.rotation.set(state.rx,0,state.rz)
  restoreBonePose(neutral);applyStackVictimPose(bones,root,t)
  if(t>=STACK.contact)groundLadderVictim(bones,root)
  clearStackWorker(root,bones,frame,t)
  root.updateWorldMatrix(true,true)
  const capsules=[['Hips','Spine2',.18],['Neck','Head',.15],['LeftArm','LeftForeArm',.07],['RightArm','RightForeArm',.07],['LeftForeArm','LeftHand',.055],['RightForeArm','RightHand',.055],['LeftUpLeg','LeftLeg',.10],['RightUpLeg','RightLeg',.10],['LeftLeg','LeftFoot',.08],['RightLeg','RightFoot',.08]].map(([a,b,r])=>[bones[a].getWorldPosition(new Vector3()),bones[b].getWorldPosition(new Vector3()),r])
  for(const box of STACK_BOXES){
   const b=separateStackBox(stackBoxAt(box,t),stackBodyCapsules(bones),frame),inv=b.quaternion.clone().invert()
   if(t<STACK.land)assert.equal(b.scatter,0)
   for(const [a,c,r] of capsules)for(let k=0;k<=4;k++){
    const p=a.clone().lerp(c,k/4).sub(b.position).applyQuaternion(inv)
    const gap=Math.hypot(Math.max(0,Math.abs(p.x)-.175),Math.max(0,Math.abs(p.y)-.16),Math.max(0,Math.abs(p.z)-.175))-r
    minGap=Math.min(minGap,gap)
    assert.ok(gap>=-.003,`t=${t.toFixed(2)} box=${box.i} body collision gap=${gap}`)
   }
  }
 }
 for(const box of STACK_BOXES.filter(b=>b.level===0))assert.deepEqual(stackBoxAt(box,14.4).position.toArray(),box.pos)
 assert.ok(minGap<.10,`worker must actually contact the stack, closest gap=${minGap}`)
 assert.equal(stackVictimAt(STACK.contact-.001).rz,0)
 assert.ok(stackVictimAt(STACK.land+.2).rx < -1.5)
 const a=stackBoxAt(STACK_BOXES[0],STACK.land-1e-6),b=stackBoxAt(STACK_BOXES[0],STACK.land+1e-6)
 assert.ok(a.position.distanceTo(b.position)<.0001)
})

test('CO2 torch traces the drum aperture while the grip and lead remain attached',async()=>{
 const gltf=await load('characters/real/ch17.glb'),frame=new Group(),anchor=new Group(),root=new Group(),worker=new Group()
 frame.position.set(-5,0,3);frame.rotation.y=Math.PI/2;frame.add(anchor);anchor.position.set(1.3,0,1.93);anchor.rotation.y=Math.PI;anchor.add(root);root.add(worker);worker.add(gltf.scene)
 const bones={};gltf.scene.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig\d*/,'')]=o})
 const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(clips.idle).play();mixer.update(0);const neutral=captureBonePose(bones)
 const tools=createWeldingTools(bones.Head);worker.add(tools)
 for(const t of [0,1,2.5,4,6.5,8,9.4,9.5,11.1,12.5]){
  restoreBonePose(neutral);root.position.z=t>=11.1?-.4:0
  const state=co2CutAt(t)
  updateWeldingTools(tools,worker,bones,t,true,{...CO2_GRIP,source:frame,target:state.target,arcOn:state.on,reacting:state.reacting})
  frame.updateMatrixWorld(true)
  const torch=tools.getObjectByName('welding_torch')
  if(state.reacting)assert.ok(torch.getWorldPosition(new Vector3()).distanceTo(bones.RightHand.localToWorld(PALM_GRIP.clone()))<.002)
  if(!state.reacting){
   const axis=new Vector3(0,0,1).transformDirection(torch.matrixWorld)
   const thumbBase=bones.RightHandThumb2.getWorldPosition(new Vector3()),thumbTip=bones.RightHandThumb4.getWorldPosition(new Vector3())
   assert.ok(thumbTip.clone().sub(thumbBase).normalize().dot(axis)>.99)
   const radial=thumbBase.clone().sub(torch.getWorldPosition(new Vector3()));radial.addScaledVector(axis,-radial.dot(axis))
   assert.ok(radial.y>0,'thumb stays above handle')
   const leftBase=bones.LeftHandThumb2.getWorldPosition(new Vector3()),leftTip=bones.LeftHandThumb4.getWorldPosition(new Vector3())
   assert.ok(leftTip.clone().sub(leftBase).normalize().dot(axis)>.99,'left thumb follows tool direction')
   const leftRadial=leftBase.clone().sub(torch.getWorldPosition(new Vector3()));leftRadial.addScaledVector(axis,-leftRadial.dot(axis))
   assert.ok(leftRadial.y>0,'left thumb above handle')
   const leftThumbLocal=torch.worldToLocal(leftTip.clone())
   assert.ok(leftThumbLocal.z>-.14&&leftThumbLocal.z<.145,'left thumb stays on rubber grip rather than nozzle')
   assert.ok(new Vector3(0,0,-1).transformDirection(bones.LeftHand.matrixWorld).dot(new Vector3(1,0,0).transformDirection(worker.matrixWorld))>.95,'left hand back faces outward')
   for(const finger of ['Index','Middle','Ring','Pinky']){
    const leftFinger=torch.worldToLocal(bones[`LeftHand${finger}4`].getWorldPosition(new Vector3()))
    assert.ok(Math.hypot(leftFinger.x,leftFinger.y)<.045,`left ${finger} wraps handle: ${leftFinger.toArray()}`)
    assert.ok(leftFinger.z>-.14&&leftFinger.z<.145,`left ${finger} stays on rubber grip`)
   }
   assert.ok(new Vector3(0,0,-1).transformDirection(bones.RightHand.matrixWorld).dot(new Vector3(-1,0,0).transformDirection(worker.matrixWorld))>.95)
   for(const finger of ['Index','Middle','Ring','Pinky']){
    const tip=torch.worldToLocal(bones[`RightHand${finger}4`].getWorldPosition(new Vector3()))
    assert.ok(Math.hypot(tip.x,tip.y)<.045,`${finger} wraps handle`)
   }
   const tip=tools.getObjectByName('torch_tip').getWorldPosition(new Vector3()),target=frame.localToWorld(new Vector3(...state.target))
   assert.ok(tip.distanceTo(target)<.002,`torch misses drum at ${t}: ${tip.distanceTo(target)}`)
  }
  assert.equal(tools.getObjectByName('weld_contact').visible,state.on&&!state.reacting)
  assert.ok(Math.abs(Math.hypot(state.target[0]-1.3,state.target[1]-.79)-CO2.radius)<.00001)
 }
})
test('CO2 live work cycles along the cut and lifts away with the arc off',()=>{
 assert.ok(new Vector3(...co2WorkAt(2).target).distanceTo(new Vector3(...co2WorkAt(5).target))>.1)
 for(let time=9.5;time<14;time+=.05){assert.equal(co2WorkAt(time).on,false);assert.equal(co2WorkAt(time).reacting,false)}
 assert.deepEqual(co2WorkAt(14),co2WorkAt(0))
 assert.ok(new Vector3(...co2WorkAt(13.999).target).distanceTo(new Vector3(...co2WorkAt(0).target))<.001)
})
test('curated reactions preserve elbow flexion, continuous arms and a grounded landing',async()=>{
 const gltf=await load('characters/real/ch17.glb'),frame=new Group(),root=new Group();frame.add(root);root.add(gltf.scene)
 const bones={};gltf.scene.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig\d*/,'')]=o})
 const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(clips.idle).play();mixer.update(0);const neutral=captureBonePose(bones),failures=[]
 for(const kind of CASE_KINDS){let prior=null
  for(let t=10.8;t<=14.41;t+=.04){
   restoreBonePose(neutral);const state=caseMotionAt(kind,t);root.position.set(...state.position);root.rotation.set(...state.rotation)
   applyCaseWorker(bones,frame,root,kind,t)
   if(t>=11.9&&!['lathe','roller'].includes(kind))groundLadderVictim(bones,root,0)
   root.updateWorldMatrix(true,true)
   const pose=[]
   for(const side of ['Left','Right']){
    const a=bones[side+'Arm'].getWorldPosition(new Vector3()),e=bones[side+'ForeArm'].getWorldPosition(new Vector3()),h=bones[side+'Hand'].getWorldPosition(new Vector3())
    const angle=a.sub(e).angleTo(h.sub(e))*180/Math.PI
    if(!Number.isFinite(angle)||angle<20||angle>179.5)failures.push(`${kind} ${t.toFixed(2)} ${side}: elbow ${angle.toFixed(1)}`)
    for(const n of ['Arm','ForeArm','Hand'])pose.push(bones[side+n].quaternion.clone())
   }
   if(prior&&pose.some((q,i)=>q.angleTo(prior[i])>.65))failures.push(`${kind} ${t.toFixed(2)} abrupt arm rotation`)
   if(t>13.3&&!['lathe','roller'].includes(kind))for(const n of ['Head','Hips','Spine2','LeftHand','RightHand','LeftFoot','RightFoot'])if(bones[n].getWorldPosition(new Vector3()).y<-.01)failures.push(`${kind} ${n} below floor`)
   prior=pose
  }
 }
 assert.deepEqual([...new Set(failures)].slice(0,30),[])
})


test('dropped roof rails and grating settle flat without penetrating the floor',()=>{
 for(const kind of ['roof','grating']){
  const model=buildCaseMachine(kind),tool=model.userData.parts.tool
  for(let t=11.3;t<14.5;t+=.05){
   updateCaseMachine(model,kind,t);model.updateMatrixWorld(true)
   assert.ok(new Box3().setFromObject(tool).min.y>=-.002,`${kind} tool penetrates floor at ${t}`)
   if(t>=12.6){assert.ok(Math.abs(tool.rotation.x)<.001);assert.ok(Math.abs(tool.rotation.z)<.001);if(kind==='roof')assert.ok(new Box3().setFromObject(model.userData.parts.panel,true).min.y>=-.002)}
  }
 }
})


test('washer and welder cables remain connected above the floor through tool release',()=>{
 for(const kind of ['washer','welder']){
  const model=buildCaseMachine(kind),parts=model.userData.parts
  for(const t of [0,5,11.2,11.8,12.3,13.4,14.4]){
   updateCaseMachine(model,kind,t)
   const hose=parts.service_hose,positions=hose.geometry.attributes.position
   for(let i=0;i<positions.count;i++)assert.ok(positions.getY(i)>=.003,`${kind} buried cable at ${t}`)
   const curve=hose.geometry.parameters.path
   const end=new Vector3(0,kind==='washer'?-.08:-.055,kind==='washer'?.06:0).applyMatrix4(parts.tool.matrix)
   assert.ok(curve.getPoint(1).distanceTo(end)<.001,`${kind} disconnected tool at ${t}`)
  }
 }
})
test('silo and stove victims back away before falling and finish lying down',()=>{
 for(const kind of ['silo','stove']){
  const up=new Vector3(0,1,0).applyEuler(new Euler(...caseMotionAt(kind,14.2).rotation))
  assert.ok(Math.abs(up.y)<.2,`${kind} must finish lying`)
  assert.ok(caseMotionAt(kind,12.3).walkDistance>.4&&caseMotionAt(kind,12.3).backward,`${kind} must step back first`)
 }
})
test('grating victims finish face down with separate limb recovery',()=>{
 for(const kind of ['grating']){
  const pose=caseMotionAt(kind,13.6),forward=new Vector3(0,0,1).applyEuler(new Euler(...pose.rotation))
  assert.ok(forward.y<-.99,`${kind} must finish prone`)
  assert.notDeepEqual(caseMotionAt(kind,11.7).rotation,caseMotionAt(kind,12.4).rotation)
 }
})

test('roller forearms clear the rotating front surface while the palm reaches the nip',async()=>{
 const gltf=await load('characters/real/ch17.glb'),frame=new Group(),root=new Group();frame.add(root);root.add(gltf.scene)
 const bones={};gltf.scene.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig\d*/,'')]=o})
 const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(clips.idle).play();mixer.update(0);const neutral=captureBonePose(bones)
 for(let t=0;t<14.5;t+=.1){
  restoreBonePose(neutral);const s=caseMotionAt('roller',t);root.position.set(...s.position);root.rotation.set(...s.rotation);applyCaseWorker(bones,frame,root,'roller',t)
  for(const side of ['Left','Right']){
   const elbow=bones[side+'ForeArm'].getWorldPosition(new Vector3()),wrist=bones[side+'Hand'].getWorldPosition(new Vector3())
   for(let i=0;i<=10;i++){const p=elbow.clone().lerp(wrist,i/10);if(Math.abs(p.x)<.725)assert.ok(Math.hypot(p.y-1.12,p.z-.12)>.225,`${side} forearm enters roller at ${t.toFixed(1)}`)}
  }
 }
})

test('hoist impact recoils before collapse and settles away from the dropped platform',()=>{
 const before=caseMotionAt('hoist',11.2),recoil=caseMotionAt('hoist',11.5),collapse=caseMotionAt('hoist',12.2),landed=caseMotionAt('hoist',13.4)
 assert.ok(new Vector3(...before.position).distanceTo(new Vector3(.75,0,1))<1e-9)
 assert.ok(recoil.position[2]>before.position[2]&&Math.abs(recoil.pitch)<.03,'recovery step precedes body fall')
 assert.ok(collapse.pitch<-.5&&collapse.pitch>landed.pitch,'hip collapse precedes settling')
 assert.ok(landed.position[2]-landed.load[2]>.9,'landing stays outside the load')
 assert.deepEqual(landed.position,caseMotionAt('hoist',14.4).position,'body must stop sliding after landing')
})

test('solvent fire retreats facing the machine before falling backwards',()=>{
 for(let t=11.45;t<12.35;t+=.05){const s=caseMotionAt('solvent',t);assert.equal(s.yaw,Math.PI);assert.ok(Math.abs(s.pitch)<.001);assert.ok(s.backward);assert.ok(s.backStepWeight>=0)}
 const walking=caseMotionAt('solvent',12.3),falling=caseMotionAt('solvent',12.9),landed=caseMotionAt('solvent',13.8)
 assert.ok(walking.walkDistance>.7);assert.ok(falling.pitch<-.5);assert.equal(landed.backStepWeight,0)
 assert.ok(new Vector3(0,0,1).applyEuler(new Euler(...landed.rotation)).y>.99,'finishes on back, without turning face down')
})
