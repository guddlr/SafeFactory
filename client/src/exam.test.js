import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { OBJECT_ACTIONS, actionsFor, equipmentActionsFor, isInteractive, judge, applyFix, isFixed } from './exam.js'

const dir = new URL('../../shared/scenarios/', import.meta.url)
const scenarios = readdirSync(dir).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')))
const ids = (spec) => actionsFor(spec).map((a) => a.id)

test('equipment-only choices solve all 24 cases after dialogue without distractors or repeated work',()=>{
  for(const sc of scenarios){
    const h=sc.hazard
    let nodes={...h.state}
    const stop=judge({kind:'hazard'},'instruct_worker',h,nodes)
    if(stop.fix)nodes=applyFix(nodes,stop.fix)
    for(const f of h.fix.filter(f=>f.action!=='instruct_worker')){
      const choices=equipmentActionsFor(h,nodes).map(a=>a.id)
      assert.ok(choices.includes(f.action),`${sc.id}: required repair is reachable`)
      assert.ok(!choices.includes('instruct_worker')&&!choices.includes('not_hazard'))
      assert.ok(choices.every(id=>h.fix.some(f=>f.action===id)),`${sc.id}: no distractors`)
      if(h.ordered){
        const later=choices.find(id=>id!==f.action)
        if(later)assert.equal(judge({kind:'hazard'},later,h,nodes).result,'order')
      }
      const v=judge({kind:'hazard'},f.action,h,nodes)
      assert.equal(v.result,'ok',sc.id);nodes=applyFix(nodes,v.fix)
    }
    assert.ok(isFixed(h,nodes),sc.id)
    assert.deepEqual(equipmentActionsFor(h,nodes),[],`${sc.id}: completed repairs disappear`)
  }
})

test('action buttons name the object and instruction, including successive installations',()=>{
  const fence=scenarios.find(s=>s.hazard.id==='H-HIT-01').hazard
  assert.equal(actionsFor(fence).find(a=>a.id==='install').label,'보행자 안전펜스 설치')
  const tank={model:'hazards/confined_tank.glb'}
  assert.equal(actionsFor(tank,{gas_monitor:false,blower:false}).find(a=>a.id==='install').label,'산소·유해가스 측정기 설치')
  assert.equal(actionsFor(tank,{gas_monitor:true,blower:false}).find(a=>a.id==='install').label,'환기 송풍기 설치')
  for(const sc of scenarios)for(const spec of [sc.hazard,...sc.props])for(const action of actionsFor(spec)){
    assert.ok(!['설치','제거','교체','전원 차단','잠금','표지 부착','작업자에게 지시'].includes(action.label),`${sc.id} ${spec.model} vague action`)
    if(action.id==='instruct_worker')assert.match(action.label,/중지|착용/)
  }
})

test('s11 CO2 drum requires stopping hot work, removing residue and verifying gas safety in order',()=>{
  const sc=scenarios.find(s=>s.id==='s11'),h=sc.hazard
  assert.equal(h.model,'hazards/co2_drum.glb')
  assert.equal(h.ordered,true)
  let nodes={...h.state}
  assert.equal(judge({kind:'hazard'},'install',h,nodes).result,'wrong','chain/cap installation is no longer the answer')
  assert.equal(judge({kind:'hazard'},'clean_purge',h,nodes).result,'order')
  assert.equal(judge({kind:'hazard'},'gas_check',h,nodes).result,'order')
  for(const [i,action]of ['power_off','clean_purge','gas_check'].entries()){
    const result=judge({kind:'hazard'},action,h,nodes)
    assert.equal(result.result,'ok');nodes=applyFix(nodes,result.fix)
    assert.equal(isFixed(h,nodes),i===2)
  }
  assert.equal(nodes.power_on,false,'safe completion must not restart hot work')
  assert.equal(sc.explain.law[0].article,'제240조')
})

test('맵의 모든 물체 종류에 조치 목록이 정해져 있다', () => {
  for (const sc of scenarios) for (const p of [sc.hazard, ...sc.props]) {
    const stem = p.model.split('/').pop().replace('.glb', '')
    assert.ok(p.model.startsWith('characters/') || stem in OBJECT_ACTIONS || p.actions?.length, `${sc.id}: ${p.model}`)
  }
})

test('위험 물체의 정답·대안·감점 없는 조치가 모두 버튼에 있다', () => {
  for (const sc of scenarios) {
    const shown = ids(sc.hazard)
    for (const f of sc.hazard.fix) for (const v of [f, ...(f.alt ?? [])]) assert.ok(shown.includes(v.action), `${sc.id}: ${v.action}`)
    for (const n of sc.hazard.neutral ?? []) assert.ok(shown.includes(n), `${sc.id}: ${n}`)
  }
})

test('같은 모델의 정상 물체도 위험 물체와 같은 버튼 (버튼으로 문제를 알 수 없음)', () => {
  for (const sc of scenarios) for (const p of sc.props.filter((q) => q.model === sc.hazard.model)) {
    const a = ids(sc.hazard).filter((x) => x !== 'instruct_worker'), b = ids(p).filter((x) => x !== 'instruct_worker')
    assert.deepEqual(a, b, sc.id)
  }
})

test('작업대엔 전원 차단이 없고, 조치가 없는 물체는 클릭 불가, 위험 물체는 항상 클릭 가능', () => {
  assert.ok(!ids({ model: 'props/workbench.glb' }).includes('power_off'))
  assert.equal(isInteractive({ model: 'props/pallet_rack.glb' }), false)
  assert.equal(isInteractive({ model: 'props/workbench.glb', attach: [{ model: 'characters/worker.glb' }] }), true)
  for (const sc of scenarios) assert.ok(isInteractive(sc.hazard), sc.id)
  assert.deepEqual(ids({ model: 'characters/worker.glb' }), ['instruct_worker', 'not_hazard'])
  for (const sc of scenarios) for (const p of [sc.hazard, ...sc.props]) assert.ok(ids(p).includes('not_hazard'))
})
