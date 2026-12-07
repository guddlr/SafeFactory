import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {hintsFor,cluesForTarget,clueTarget,canSelectTarget,freshInvestigation,safetyTasks,taskBlock,actionBlock,investigationComplete,investigationTargets,observation,foremanFor,recordChecklist} from './scenarioHints.js'
import {applyFix,judge,isFixed} from './exam.js'
import {GRATING_SAFE_STAND,GRATING_ANCHOR,gratingActionPoint} from './gratingLayout.js'
import {toWorld} from './cutscene.js'
import {buildCaseMachine} from './caseMachines.js'
import {Box3,Vector3} from 'three'
const scenarios=Array.from({length:24},(_,i)=>JSON.parse(readFileSync(new URL(`../../shared/scenarios/s${String(i+1).padStart(2,'0')}.json`,import.meta.url))))
const start=sc=>({nodes:{...sc.hazard.state},instructed:false,investigation:freshInvestigation(),log:[]})

test('S04 stopped worker stays on the same solid strip and action points match real hardware',()=>{
  const original=scenarios.find(sc=>sc.id==='s04')
  for(const yaw of [0,90,215]){
    const sc={...original,hazard:{...original.hazard,pos:[2,0,-3],yaw}},round={...start(original),instructed:true}
    const witness=investigationTargets(sc,round).find(target=>target.id==='witness')
    const expected=toWorld(sc.hazard,[GRATING_SAFE_STAND[0],GRATING_SAFE_STAND[1]+1.8,GRATING_SAFE_STAND[2]])
    assert.deepEqual(witness.pos,expected)
  }
  for(let step=0;step<=20;step++){
    const blend=step/20,xpos=-1.05+(GRATING_SAFE_STAND[0]+1.05)*blend,zpos=.3+(GRATING_SAFE_STAND[2]-.3)*blend
    assert.ok(xpos<-.9&&xpos>-1.4&&Math.abs(zpos)<1.1,'retreat stays on the solid left strip, not across the opening')
  }
  assert.deepEqual(gratingActionPoint('install'),[0,2.16,0])
  assert.deepEqual(gratingActionPoint('lock'),GRATING_ANCHOR)
  const model=buildCaseMachine('grating'),eye=model.getObjectByName('independent_anchor')
  assert.ok(new Box3().setFromObject(eye).getCenter(new Vector3()).distanceTo(new Vector3(...GRATING_ANCHOR))<.001)
  assert.ok(model.getObjectByName('independent_support'))
})

test('all 144 clues are on the records or witness; equipment has no observation clues',()=>{
  const ids=new Set()
  for(const sc of scenarios){
    const data=hintsFor(sc)
    assert.deepEqual(cluesForTarget(sc,'hazard'),[])
    assert.ok(cluesForTarget(sc,'records').every(c=>c.kind!=='dialogue'))
    assert.equal(data.clues.length,6);assert.equal(data.help.length,3)
    for(const c of data.clues){assert.ok(c.text.length>10);assert.ok(!ids.has(c.id));ids.add(c.id);assert.ok(canSelectTarget(sc,clueTarget(c)));assert.ok(cluesForTarget(sc,clueTarget(c)).includes(c))}
    for(let i=0;i<sc.props.length;i++)assert.equal(canSelectTarget(sc,`p${i}`),false)
    assert.equal(canSelectTarget(sc,'made-up'),false)
    for(const t of investigationTargets(sc))assert.ok(t.pos.every(Number.isFinite))
  }
  assert.equal(ids.size,144)
})

test('every scenario has a reachable foreman; the roof foreman stands without a computer',()=>{
  for(const sc of scenarios){
    const worker=foremanFor(sc),target=investigationTargets(sc,start(sc)).find(t=>t.id==='foreman')
    assert.ok(canSelectTarget(sc,'foreman'));assert.ok(worker.foreman&&worker.nodes.helmet)
    assert.equal(target.pos[0],worker.pos[0]);assert.equal(target.pos[2],worker.pos[2])
    assert.ok(target.pos.every(Number.isFinite))
    if(sc.hazard.program==='roof')assert.equal(worker.anim,'inspect')
    else assert.equal(worker.anim,'work')
    const r=start(sc),rows=recordChecklist(sc,r)
    assert.equal(rows[0].done,false)
    r.instructed=true
    for(const f of sc.hazard.fix)r.nodes=applyFix(r.nodes,f)
    assert.ok(recordChecklist(sc,r).every(row=>row.done))
    assert.equal(investigationComplete(sc,r),false,'repairs cannot bypass foreman confirmation')
  }
})

test('inspection reports list equipment and worker findings, all initially unresolved',()=>{
  for(const sc of scenarios){
    const r=start(sc),rows=recordChecklist(sc,r)
    assert.ok(rows.some(row=>row.kind==='worker'),sc.id)
    assert.ok(rows.some(row=>row.kind==='equipment'),sc.id)
    assert.ok(rows.every(row=>!row.done&&row.status==='미조치'),sc.id)
    assert.ok(rows.every(row=>row.part&&row.label.length>10),sc.id)
    r.instructed=true
    const stopped=recordChecklist(sc,r)
    assert.ok(stopped.filter(row=>row.kind==='worker').every(row=>row.status==='작업 중지'))
    assert.ok(stopped.filter(row=>row.kind==='equipment').every(row=>!row.done),'stopping a worker does not repair equipment')
    for(const f of sc.hazard.fix)r.nodes=applyFix(r.nodes,f)
    const done=recordChecklist(sc,r)
    assert.ok(done.every(row=>row.done),sc.id)
    assert.deepEqual(done.map(row=>row.label),rows.map(row=>row.label),'the original findings remain unchanged')
  }
  const sc=scenarios.find(s=>s.id==='s02'),r=start(sc)
  r.nodes=applyFix(r.nodes,sc.hazard.fix.find(f=>f.node==='power_on'))
  const rows=recordChecklist(sc,r)
  assert.equal(rows.find(row=>row.part==='벨트·풀리').status,'조치됨')
  assert.equal(rows.find(row=>row.part==='풀리 덮개').status,'미조치')
})
test('24 scenarios can be solved without collecting clues; repairs alone do not complete safety confirmation',()=>{
  for(const sc of scenarios){
    const r=start(sc)
    assert.ok(actionBlock(sc,r,'install'))
    const tasks=safetyTasks(sc)
    const run=t=>{assert.equal(taskBlock(sc,r,t),null,`${sc.id} ${t.id}`);r.investigation.checks[t.id]=1;if(t.id==='stop')r.instructed=true}
    for(const t of tasks.filter(t=>t.stage==='before'))run(t)
    for(const f of sc.hazard.fix){
      if(f.action!=='power_off')for(const t of tasks.filter(t=>t.stage==='afterPower'&&!r.investigation.checks[t.id]))run(t)
      assert.equal(actionBlock(sc,r,f.action),null,sc.id)
      const v=judge({kind:'hazard'},f.action,sc.hazard,r.nodes)
      assert.equal(v.result,'ok',sc.id);r.nodes=applyFix(r.nodes,v.fix)
    }
    assert.ok(isFixed(sc.hazard,r.nodes));assert.equal(investigationComplete(sc,r),false)
    run(tasks.find(t=>t.id==='verify'));assert.equal(investigationComplete(sc,r),true)
    assert.equal(Object.keys(r.investigation.seen).length,0)
  }
})
test('electrical isolation, supported crane load and filling isolation cannot be bypassed',()=>{
  for(const [id,action,taskId] of [['s09','remove','isolate'],['s17','replace','lower'],['s08','replace','isolate']]){
    const sc=scenarios.find(s=>s.id===id),r=start(sc);r.instructed=true
    assert.ok(actionBlock(sc,r,action));r.investigation.checks[taskId]=1;assert.equal(actionBlock(sc,r,action),null)
  }
})
test('retry state is independent and stopped/solved observations do not repeat unsafe current-state claims',()=>{
  const a=freshInvestigation(),b=freshInvestigation();a.seen.x=1;a.checks.stop=1
  assert.deepEqual(b.seen,{});assert.deepEqual(b.checks,{})
  for(const sc of scenarios){const r=start(sc);r.instructed=true;assert.match(observation(sc,hintsFor(sc).clues[0],r),/중지/);r.completedAt=1;assert.equal(observation(sc,hintsFor(sc).clues[0],r),hintsFor(sc).outcome)}
})
