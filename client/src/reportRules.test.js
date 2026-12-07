// 서버가 꺼져 있을 때 쓰는 임시 보고 판정이 서버(sessions.py)와 같은 세 경로를 내는지 확인
import test from 'node:test'
import assert from 'node:assert/strict'
import S02 from '../../shared/scenarios/s02.json' with { type: 'json' }
import { judgeReportLocal, keyEvidence, acquiredClues } from './reportRules.js'
import { applyFix } from './exam.js'

const round = (seen = [], fixed = true) => {
  let nodes = { ...S02.hazard.state }
  if (fixed) for (const f of S02.hazard.fix) nodes = applyFix(nodes, f)
  return { nodes, instructed: true, investigation: { seen: Object.fromEntries(seen.map((id, i) => [id, i + 1])), checks: { stop: 1 } } }
}

test('할 일을 모두 마치고 보고 → 예방 (근거 고르기 없음)', () => {
  assert.equal(judgeReportLocal(S02, round(), []).ending.kind, 'prevented')
})

test('할 일이 남았으면 추가 조사', () => {
  const r = judgeReportLocal(S02, round([], false), [])
  assert.equal(r.ending, null)
  assert.match(r.message, /할 일/)
})

test('얻은 단서는 얻은 순서대로, 핵심 근거에서 비교 단서 제외', () => {
  assert.deepEqual(acquiredClues(S02, round(['s02-c4', 's02-c1'])).map(c => c.id), ['s02-c4', 's02-c1'])
  assert.ok(!keyEvidence(S02).has('s02-c6'))
})
