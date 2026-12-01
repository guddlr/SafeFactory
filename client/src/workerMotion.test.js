import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Group,Texture,AnimationMixer,Vector3,Box3,Raycaster} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {createOperationTools,updateOperator,workcellCycle} from './workcellMotion.js'
import {PALM_GRIP} from './handGrip.js'
import {captureBonePose,restoreBonePose,lookAtWorkTarget} from './workerPose.js'
import {createDebris,advanceDebris} from './productionDebris.js'
import {createCncPart} from './cncWorkpiece.js'
import {addStockLift,productionCycle} from './productionMotion.js'
import {createModelInstance} from './modelAppearance.js'
import {dispatchCycle} from './dispatchMotion.js'
import {createShippingCarton} from './shippingCarton.js'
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
