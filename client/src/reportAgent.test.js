import test from 'node:test'
import assert from 'node:assert/strict'
import { HANDOFF_KEY, buildCases, openReportPage, readHandoff } from './reportAgent.js'

test('결과 화면 기록을 보고서 에이전트 입력으로 바꾼다', () => {
  const [c] = buildCases([{
    id: 's01', attemptId: 'a1', sessionId: 's1', score: 8, solved: true, penalties: 2, seconds: 90,
    investigation: { seen: { c1: 1, c2: 2 } },
    log: [{ target: 'hazard', label: '잠금', result: 'order' }, { target: 'witness', label: '대화', result: 'ok' }],
    hints: [{ question: '뭐부터?', answer: '전원', at: 1 }],
    coachCheck: { question: 'Q', options: ['A', 'B'], choice: 1, correct: false },
  }])
  assert.equal(c.attemptId, 'a1')
  assert.equal(c.clues, 2)
  assert.deepEqual(c.steps, [{ label: '잠금', result: 'order' }])
  assert.deepEqual(c.hints, [{ question: '뭐부터?', answer: '전원' }])
  assert.deepEqual(c.check, { question: 'Q', chosen: 'B', correct: false })
})

test('서버 기록이 없는 시도는 attemptId를 보내지 않는다', () => {
  assert.equal(buildCases([{ id: 's02', attemptId: 'x', sessionId: null, score: 0, solved: false }])[0].attemptId, null)
})

test('기록을 넘기고 보고서 페이지를 새 탭으로 연다', () => {
  const store = new Map()
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => store.get(k) ?? null }
  const opened = []
  openReportPage([{ id: 's03', score: 10, solved: true }], storage, (...a) => opened.push(a))
  assert.deepEqual(opened, [['/report.html', '_blank']])
  assert.ok(store.has(HANDOFF_KEY))
  assert.equal(readHandoff(storage)[0].scenario, 's03')
  assert.equal(readHandoff({ getItem: () => 'not json' }), null)
})
