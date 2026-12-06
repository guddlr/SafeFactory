import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { attachAfter, propWrongMessage } from './reactions.js'
import {SHIPPING_SAFE_STAND,SHIPPING_FENCE_X,shippingRetreat,shippingActionPoint} from './shippingLayout.js'

const dir = new URL('../../shared/scenarios/', import.meta.url)
const scenarios = readdirSync(dir).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')))

test('shipping worker waits upright on pedestrian side and retreats around fence ends',()=>{
 const scenario=scenarios.find(sc=>sc.id==='s03')
 for(const mode of ['stopped','safe']){
  const worker=attachAfter(scenario.hazard.attach,mode,scenario.hazard)[0]
  assert.equal(worker.standing,true);assert.equal(worker.path,undefined)
  assert.deepEqual(worker.pos,SHIPPING_SAFE_STAND)
  assert.ok(worker.pos[0]+.3<SHIPPING_FENCE_X-.11)
 }
 for(const zpos of [-2.5,0,2.5]){
  for(let time=0;time<20;time+=.02){
   const {pos}=shippingRetreat([2.35,0,zpos],time)
   assert.ok(Math.abs(pos[0]-SHIPPING_FENCE_X)>.4||pos[2]>4.05)
  }
  const end=shippingRetreat([2.35,0,zpos],30)
  assert.deepEqual(end.pos,SHIPPING_SAFE_STAND);assert.equal(end.moving,false)
 }
 assert.ok(shippingActionPoint('tag')[0]<SHIPPING_FENCE_X)
 assert.equal(shippingActionPoint('install')[0],SHIPPING_FENCE_X)
})

test('틀린 조치 메시지가 물체 종류에 맞다', () => {
  assert.match(propWrongMessage({ model: 'props/press_raw.glb' }, 'remove'), /치울 필요가 없습니다/)
  assert.match(propWrongMessage({ model: 'props/cnc.glb' }, 'power_off'), /가동 중인 설비/)
  assert.match(propWrongMessage({ model: 'characters/worker_walk.glb' }, 'instruct_worker'), /작업자를 멈추게/)
})

test('지시·조치 완료 후 딸린 사람: 바닥 사람은 물러서 서 있고, 높은 곳 사람은 내려와 대기', () => {
  for (const sc of scenarios) {
    const people = (sc.hazard.attach ?? []).filter((a) => a.model.startsWith('characters/'))
    for (const mode of ['stopped', 'safe']) {
      const after = attachAfter(sc.hazard.attach, mode).filter((a) => a.model.startsWith('characters/'))
      assert.equal(after.length, people.length, sc.id)
      after.forEach((a, i) => {
        const b = people[i]
        assert.ok(a.badge, `${sc.id} ${mode}: 표시 없음`)
        if (b.pos[1] > 0.3) {
          assert.equal(a.pos[1], 0, `${sc.id}: 높은 곳 사람은 바닥으로 내려옴`)
          assert.ok(!a.task && a.standing, `${sc.id}: 작업 동작 해제`)
          assert.ok(Math.hypot(a.pos[0], a.pos[2]) > 1, `${sc.id}: 사다리에서 떨어져 대기`)
        }
        else if (b.path?.length && mode === 'safe') assert.deepEqual(a.path, b.path)
        else {
          assert.equal(a.model, 'characters/worker.glb', sc.id)
          assert.ok(!a.task && !a.path && !a.operation, `${sc.id}: 위험 자세·동작 해제`)
          if (!b.path?.length) assert.ok(a.pos[2] > b.pos[2], `${sc.id}: 물러섬`)
        }
      })
    }
    assert.equal(attachAfter(sc.hazard.attach, null), sc.hazard.attach)
  }
})
