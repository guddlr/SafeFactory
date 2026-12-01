import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { applyCaseVariant, radius } from './caseVariant.js'
import { ACTIONS, applyFix, isFixed, judge } from './exam.js'

const root = new URL('../../shared/', import.meta.url)
const scenarios = Object.fromEntries(readdirSync(new URL('scenarios/', root))
  .map((f) => JSON.parse(readFileSync(new URL(`scenarios/${f}`, root), 'utf8'))).map((s) => [s.id, s]))
const { types } = JSON.parse(readFileSync(new URL('accident_types.json', root), 'utf8'))
const allCases = types.flatMap((t) => t.cases)
const workers = (props) => props.filter((p) => p.model.startsWith('characters/')).length

test('모든 사고 유형에 사례가 있고, 사례마다 있는 맵 틀에 연결된다', () => {
  for (const t of types) {
    assert.ok(t.cases.length > 0, t.label)
    for (const c of t.cases) assert.ok(scenarios[c.scenario] && t.scenarios.includes(c.scenario), c.title)
  }
})

test('화재·전기·화학은 틀이 2개 이상이고 틀마다 사례가 있다', () => {
  for (const id of ['fire', 'elec', 'chem']) {
    const t = types.find((x) => x.id === id)
    assert.ok(t.scenarios.length >= 2, id)
    for (const sid of t.scenarios) assert.ok(t.cases.some((c) => c.scenario === sid), `${id} ${sid}`)
  }
})

test('같은 사례는 항상 같은 변형, 위험 설비 자리는 원래 설비 자리 중 하나', () => {
  for (const c of allCases) {
    const base = scenarios[c.scenario]
    const a = applyCaseVariant(base, c)
    assert.deepEqual(a, applyCaseVariant(base, c))
    const spots = [base.hazard, ...base.props].filter((p) => p.model === base.hazard.model).map((p) => p.pos.join())
    assert.ok(spots.includes(a.hazard.pos.join()), c.title)
    if (!c.tags.includes('alone')) assert.ok(workers(a.props) >= Math.min(2, workers(base.props)), c.title)
  }
})

test('사례 내용 반영: 야간 → night, 혼자 → 작업자 감소, 정비·청소 → 위험 설비 근처 빈자리에 소품', () => {
  for (const c of allCases) {
    const base = scenarios[c.scenario]
    const v = applyCaseVariant(base, c)
    assert.equal(v.night, c.tags.includes('night'), c.title)
    if (c.tags.includes('alone')&&!base.curatedCase) assert.ok(workers(v.props) < workers(base.props), c.title)
    for (const p of v.props.filter((q) => q.caseProp)) {
      const d = Math.hypot(p.pos[0] - v.hazard.pos[0], p.pos[2] - v.hazard.pos[2])
      assert.ok(d >= 2.0 && d <= 4.2, `${c.title}: ${d}`)
      for (const q of [v.hazard, ...v.props.filter((o) => o !== p && !o.path && !o.route && !o.overhead && o.pos[1] <= 2.5)]) {
        assert.ok(Math.hypot(p.pos[0] - q.pos[0], p.pos[2] - q.pos[2]) >= Math.max(radius(p), radius(q)) + 0.59, `${c.title}: ${p.name} ↔ ${q.name}`)
      }
    }
  }
  const tagged = allCases.filter((c) => !scenarios[c.scenario].curatedCase && c.tags.some((t) => t === 'maintenance' || t === 'cleaning'))
  const placed = tagged.filter((c) => applyCaseVariant(scenarios[c.scenario], c).props.some((p) => p.caseProp))
  if(tagged.length)assert.ok(placed.length / tagged.length > 0.7, `정비·청소 사례 중 소품을 놓은 비율 ${placed.length}/${tagged.length}`)
})

test('변형된 맵도 정답 조치로 해결된다', () => {
  for (const t of types) for (const c of t.cases.slice(0, 15)) {
    const sc = applyCaseVariant(scenarios[c.scenario], c)
    let nodes = { ...sc.hazard.state }
    for (let guard = 0; guard < 10 && !isFixed(sc.hazard, nodes); guard++) {
      const a = ACTIONS.find((x) => judge({ kind: 'hazard' }, x.id, sc.hazard, nodes).result === 'ok')
      assert.ok(a, `${c.title}: 맞는 조치 없음`)
      nodes = applyFix(nodes, judge({ kind: 'hazard' }, a.id, sc.hazard, nodes).fix)
    }
    assert.ok(isFixed(sc.hazard, nodes), c.title)
  }
})

test('24 scenes bind four unique API cases per type without changing the authored worksite', () => {
  assert.equal(Object.keys(scenarios).length,24)
  assert.equal(new Set(allCases.map(c=>c.id)).size,24)
  for(const type of types){assert.equal(type.scenarios.length,4);assert.equal(type.cases.length,4)}
  for(const c of allCases){
    const base=scenarios[c.scenario],v=applyCaseVariant(base,c)
    assert.equal(base.explain.case.boardno,c.id)
    assert.deepEqual(v.hazard,base.hazard);assert.deepEqual(v.props,base.props)
    assert.ok(base.workSequence.length>=2)
  }
})
