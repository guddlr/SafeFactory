import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3,Raycaster} from 'three'
import {actionLocalPosition} from './actionLocations.js'
import {caseWorkTime,caseMotionAt,updateCaseMachine} from './caseWorkMotion.js'
import {buildCaseMachine} from './caseMachines.js'
import {granulatorAt} from './granulatorMotion.js'
import {inspectionProgram} from './inspectionMotion.js'
import {investigationTargets} from './scenarioHints.js'
import {attachAfter} from './reactions.js'
import {toWorld} from './cutscene.js'

test('carbon tower inlet marker is attached to a physical valve on connected piping',()=>{
 const model=buildCaseMachine('condensate'),valve=model.getObjectByName('inlet_valve')
 assert.ok(valve)
 model.updateMatrixWorld(true)
 const point=new Vector3(...actionLocalPosition({id:'s23'},'lock'))
 const hits=new Raycaster(point.clone().add(new Vector3(0,0,.3)),new Vector3(0,0,-1)).intersectObject(valve,true)
 assert.ok(hits.some(hit=>hit.point.distanceTo(point)<.025))
})

test('filling transfer advances two lateral steps and settles before operating controls',()=>{
 let previous=caseMotionAt('filling',0)
 for(let time=.01;time<=2;time+=.01){
  const state=caseMotionAt('filling',time)
  assert.ok(state.sideStep>previous.sideStep)
  assert.ok(Math.abs(state.position[0]-previous.position[0])<.005)
  assert.ok(Math.abs(state.position[0]-(-.32+.32*state.sideStep))<1e-8)
  previous=state
 }
 for(const time of [2,3,8])assert.equal(caseMotionAt('filling',time).sideStep,1)
})

test('stove delivery and pipe entry never rewind after arrival',()=>{
 for(const kind of ['stove','argon']){
  let previous=null
  for(let elapsed=5;elapsed<120;elapsed+=.025){
   const time=caseWorkTime(kind,elapsed),state=caseMotionAt(kind,time)
   assert.ok(time<11.2)
   if(previous)assert.ok(new Vector3(...state.position).distanceTo(new Vector3(...previous.position))<.03)
   if(elapsed>9){
    assert.equal(state.walkWeight,0)
    assert.ok(Math.abs(state.position[kind==='stove'?0:2]-(kind==='stove'?0:-.15))<1e-6)
   }
   previous=state
  }
 }
})

test('PP sheet stays above the feed tray and is consumed behind the curtain',()=>{
 for(let time=0;time<8.1;time+=.01){
  const state=granulatorAt(time)
  assert.ok(state.depthScale>=0&&state.depthScale<=1.000001)
  if(!state.visible)continue
  const leading=state.board[2]-.24*state.depthScale
  assert.ok(leading>=.415-1e-6)
  if(leading<.65)assert.ok(state.board[1]-.011>=1.211,'sheet must clear tray surface')
  if(time>=6.8)assert.equal(state.held,false)
 }
 assert.equal(granulatorAt(7.9).visible,false)
})

test('electrical aisle dialogue follows the assigned working and evacuated inspector',()=>{
 const original=JSON.parse(readFileSync(new URL('../../shared/scenarios/s09.json',import.meta.url),'utf8'))
 assert.equal(original.hazard.attach[0].task,'panel_inspection')
 const steps=inspectionProgram(original.hazard.attach[0])
 assert.ok(steps.some(step=>step.inspection==='point'));assert.ok(steps.some(step=>step.inspection==='write'))
 for(const yaw of [0,90,215])for(const instructed of [false,true]){
  const hazard={...original.hazard,yaw},scenario={...original,hazard}
  const actor=attachAfter(hazard.attach,instructed?'stopped':null,hazard)[0]
  const target=investigationTargets(scenario,{instructed,nodes:hazard.state}).find(item=>item.id==='witness')
  assert.deepEqual(target.pos,toWorld(hazard,[actor.pos[0],actor.pos[1]+1.8,actor.pos[2]]))
  if(instructed){assert.equal(actor.task,undefined);assert.equal(actor.standing,true)}
 }
})

test('CO2 hose wrench jaw stays on coupling and grip lies on actual handle',()=>{
 const machine=buildCaseMachine('co2bank'),tool=machine.userData.parts.tool
 for(let time=0;time<11.2;time+=.03){
  const state=updateCaseMachine(machine,'co2bank',time);machine.updateMatrixWorld(true)
  const jaw=tool.localToWorld(new Vector3(0,.12,0))
  assert.ok(jaw.distanceTo(new Vector3(0,1.5,.22))<1e-6)
  const grip=tool.worldToLocal(new Vector3(...state.right))
  assert.ok(Math.abs(grip.x)<.001&&Math.abs(grip.y+.065)<.001&&Math.abs(grip.z-.025)<.001)
 }
})
