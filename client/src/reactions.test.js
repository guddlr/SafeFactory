import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { attachAfter, propWrongMessage } from './reactions.js'

const dir = new URL('../../shared/scenarios/', import.meta.url)
const scenarios = readdirSync(dir).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')))

test('틀린 조치 메시지가 물체 종류에 맞다', () => {
  assert.match(propWrongMessage({ model: 'props/press_raw.glb' }, 'remove'), /치울 필요가 없습니다/)
  assert.match(propWrongMessage({ model: 'props/cnc.glb' }, 'power_off'), /가동 중인 설비/)
  assert.match(propWrongMessage({ model: 'characters/worker_walk.glb' }, 'instruct_worker'), /작업자를 멈추게/)
})

test('지시·조치 완료 후 딸린 사람: 바닥 사람은 물러서 서 있고, 높은 곳 사람은 표시만', () => {
  for (const sc of scenarios) {
    const people = (sc.hazard.attach ?? []).filter((a) => a.model.startsWith('characters/'))
    for (const mode of ['stopped', 'safe']) {
      const after = attachAfter(sc.hazard.attach, mode).filter((a) => a.model.startsWith('characters/'))
      assert.equal(after.length, people.length, sc.id)
      after.forEach((a, i) => {
        const b = people[i]
        assert.ok(a.badge, `${sc.id} ${mode}: 표시 없음`)
        if (b.pos[1] > 0.3) assert.deepEqual(a.pos, b.pos, `${sc.id}: 높은 곳 사람은 그대로`)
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
