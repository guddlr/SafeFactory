import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3,Raycaster} from 'three'
import {createGratingDeck,createGratingLifeline,updateGratingLifeline,GRATING_DECK} from './gratingSafety.js'
import {climbFor} from './climb.js'
import {supplySpot} from './interactions.js'

test('temporary deck has open perforations and matching installed walking height',()=>{
 const deck=createGratingDeck();deck.updateMatrixWorld(true)
 const ray=new Raycaster(new Vector3(-.48,3,0),new Vector3(0,-1,0))
 const solid=ray.intersectObject(deck,true)[0];assert.ok(Math.abs(solid.point.y-GRATING_DECK.top)<1e-6)
 ray.ray.origin.set(-.48,3,.05);assert.equal(ray.intersectObject(deck,true).length,0)
 for(const yaw of [0,90,215]){
  const hazard={program:'grating',pos:[2,0,-3],yaw},frame=new Group();frame.position.set(...hazard.pos);frame.rotation.y=yaw*Math.PI/180;frame.updateMatrixWorld(true)
  const point=frame.localToWorld(new Vector3(0,0,0))
  assert.equal(climbFor({hazard},{walkway:true}).floorAt(point.x,point.z,2.1),GRATING_DECK.top)
  assert.equal(climbFor({hazard},{}).floorAt(point.x,point.z,2.1),2.1)
  assert.equal(climbFor({hazard},{walkway:true}).floorAt(point.x,point.z,0),0)
 }
})

test('grating fall-arrest cable ends at the moving worker attachment',()=>{
 const frame=new Group(),line=createGratingLifeline(),worker=new Group(),ring=new Group()
 frame.position.set(4,0,-2);frame.rotation.y=.7;frame.add(line,worker);worker.add(ring);ring.position.set(0,1.4,-.14)
 for(const yaw of [0,1,2]){
  worker.position.set(-1.15,2.12,-.65);worker.rotation.y=yaw;frame.updateMatrixWorld(true)
  updateGratingLifeline(line,ring);frame.updateMatrixWorld(true)
  const endpoint=line.getObjectByName('grating_safety_cable').children.at(-1).localToWorld(new Vector3(0,.5,0))
  assert.ok(endpoint.distanceTo(ring.getWorldPosition(new Vector3()))<1e-7)
 }
 updateGratingLifeline(line,null);assert.equal(line.visible,false)
})

test('solar supply cart sits on ground outside the eave and ladder approach',()=>{
 for(const yaw of [0,90,215]){
  const hazard={program:'roof',pos:[0,0,-4],yaw},spot=supplySpot({hazard})
  const frame=new Group();frame.position.set(...hazard.pos);frame.rotation.y=yaw*Math.PI/180;frame.updateMatrixWorld(true)
  const local=frame.worldToLocal(new Vector3(...spot.pos))
  assert.equal(spot.pos[1],0);assert.ok(local.z-.8>4)
  assert.ok(Math.abs(local.x-3.8)>1.5)
 }
})
