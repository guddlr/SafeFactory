import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { reviewFacts, retryState } from './endingReview.js'
const sc = JSON.parse(readFileSync(new URL('../../shared/scenarios/s02.json', import.meta.url)))
const actions = ids => ids.map(action => ({ target: 'hazard', action }))

test('same conveyor case yields different reviews for different action histories', () => {
  const clean = reviewFacts(sc, { log: actions(['power_off', 'lock', 'install']) })
  const wrongOrder = reviewFacts(sc, { log: actions(['install', 'power_off', 'lock', 'install']) })
  assert.notEqual(clean.improvement, wrongOrder.improvement)
  assert.match(wrongOrder.improvement, /선행 조치/)
  assert.match(clean.improvement, /모두 완료/)
})
test('no action is never represented as a discovered clue', () => {
  const result = reviewFacts(sc, { log: [] })
  assert.match(result.confirmed, /기록되지/)
  assert.match(result.improvement, /컨베이어 정지/)
})
test('retry resets state without modifying the original scenario', () => {
  const before = JSON.stringify(sc)
  const round = retryState(sc)
  round.nodes.power_on = false
  round.log.push({ action: 'power_off' })
  assert.equal(JSON.stringify(sc), before)
  assert.equal(retryState(sc).log.length, 0)
  assert.equal(retryState(sc).penalties, 0)
})
