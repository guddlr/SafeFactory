import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {AnimationMixer,Group,Texture,Vector3,Box3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {grindingCycle,configureGrindingBench,createGrindingTools,updateGrindingWorker,GRINDER_HAND_CENTER} from './grindingMotion.js'
import {captureBonePose,restoreBonePose} from './workerPose.js'
import {workcellCycle,createOperationTools} from './workcellMotion.js'

const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(()=>({name:'test-images',loadTexture:()=>Promise.resolve(new Texture())}))
async function load(path){const bytes=await readFile(new URL('../public/models/'+path,import.meta.url));return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')}

test('grinding cycle alternates contact and inspection without a loop jump',()=>{
  assert.equal(grindingCycle(4).contact,true)
  assert.equal(grindingCycle(11).contact,false)
  assert.ok(grindingCycle(11).tool[1]>grindingCycle(4).tool[1]+.1)
  assert.deepEqual(workcellCycle('grinding',4),grindingCycle(4))
  assert.ok(new Vector3(...grindingCycle(12-1e-6).tool).distanceTo(new Vector3(...grindingCycle(0).tool))<1e-5)
  assert.ok(createOperationTools('grinding').getObjectByName('grinding_tool'))
})

test('bench replacement preserves electrical safety nodes and footprint',async()=>{
  const {scene}=await load('hazards/portable_tool.glb')
  const safety=['cable_ok','cable_damaged','elcb'].map(name=>scene.getObjectByName(name))
  configureGrindingBench(scene);configureGrindingBench(scene)
  assert.equal(scene.getObjectByName('body').visible,false)
  assert.equal(scene.children.filter(child=>child.name==='grinding_bench').length,1)
  for(const node of safety)assert.equal(scene.getObjectByName(node.name),node)
  const bounds=new Box3().setFromObject(scene.getObjectByName('grinding_bench'))
  assert.ok(bounds.min.x>=-.51&&bounds.max.x<=.51&&bounds.min.z>=-.30&&bounds.max.z<=.29)
  assert.ok(bounds.max.y<1.2)
})

test('both hands follow grinder grips across scales and rotated workplaces',async()=>{
  const idle=await load('characters/real/anim/idle.glb')
  for(const scale of [.96,1.04]){
    const {scene}=await load('characters/real/ch17.glb'),frame=new Group(),worker=new Group(),tools=createGrindingTools()
    frame.position.set(3,0,-4);frame.rotation.y=.8;frame.add(worker);worker.add(scene,tools);scene.scale.setScalar(scale)
    const bones={};scene.traverse(node=>{if(node.isBone)bones[node.name.replace(/^mixamorig\d*/,'')]=node})
    const mixer=new AnimationMixer(scene);mixer.clipAction(idle.animations[0]).play();mixer.update(0)
    const pose=captureBonePose(bones)
    for(let time=0;time<24;time+=.5){
      restoreBonePose(pose);frame.updateMatrixWorld(true)
      const cycle=updateGrindingWorker(tools,worker,bones,{phase:0},time),tool=tools.getObjectByName('grinding_tool')
      for(const [side,local]of [['Right',[0,0,0]],['Left',[.12,0,.185]]]){
        const palm=bones[`${side}Hand`].localToWorld(GRINDER_HAND_CENTER.clone()),target=tool.localToWorld(new Vector3(...local))
        assert.ok(palm.distanceTo(target)<.035,`${side} scale=${scale} t=${time}: gap=${palm.distanceTo(target)}`)
        const elbow=worker.worldToLocal(bones[`${side}ForeArm`].getWorldPosition(new Vector3()))
        assert.ok(elbow.x*(side==='Right'?-1:1)>.08*scale,`${side} elbow crosses body: ${elbow.toArray()}`)
        const chest=bones.Spine1.getWorldPosition(new Vector3()),upper=bones.Spine2.getWorldPosition(new Vector3())
        const axis=upper.clone().sub(chest),start=bones[`${side}ForeArm`].getWorldPosition(new Vector3()),end=bones[`${side}Hand`].getWorldPosition(new Vector3())
        for(let sample=0;sample<=10;sample++){
          const point=start.clone().lerp(end,sample/10)
          const blend=Math.max(0,Math.min(1,point.clone().sub(chest).dot(axis)/axis.lengthSq()))
          assert.ok(point.distanceTo(chest.clone().addScaledVector(axis,blend))>.16*scale,`${side} forearm enters torso at ${time}`)
        }
      }
      const disc=frame.worldToLocal(tool.localToWorld(new Vector3(0,-.068,.23)))
      if(cycle.contact)assert.ok(Math.abs(disc.y-.967)<.025,`disc must contact clamped stock: ${disc.y}`)
      assert.equal(tools.getObjectByName('grinding_sparks').visible,cycle.contact)
      if(cycle.contact){
        const sparks=tools.getObjectByName('grinding_sparks'),positions=sparks.geometry.attributes.position
        let highest=0
        for(let index=0;index<positions.count;index++){
          const point=frame.worldToLocal(sparks.localToWorld(new Vector3().fromBufferAttribute(positions,index)))
          assert.ok(point.y>.95);highest=Math.max(highest,point.y)
        }
        assert.ok(highest>1.20)
      }
      for(const name of ['grinding_cord','grinding_sparks'])assert.ok(tools.getObjectByName(name).geometry.attributes.position.array.every(Number.isFinite))
    }
    restoreBonePose(pose)
    updateGrindingWorker(tools,worker,bones,{phase:0,running:false},4)
    assert.equal(tools.getObjectByName('grinding_sparks').visible,false)
    assert.equal(tools.getObjectByName('grinding_disc').rotation.y,0)
  }
})
