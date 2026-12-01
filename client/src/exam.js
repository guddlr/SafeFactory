// 시험 규칙: 조치 판정과 채점 (docs/game-design.md)
// 상황 10개 × 10점. 잘못된 조치 1회당 -1점(상황당 최저 0점), 포기하면 0점.
// 통과: 총점 70점 이상 + 사망사고급 상황에서 0점 없음.
// 나중에 채점·튜터 에이전트(B)가 같은 규칙을 서버에서 다시 계산한다. 규칙을 바꾸면 양쪽을 같이 바꿀 것.

export const ACTIONS = [
  { id: 'install', label: '설치' },
  { id: 'remove', label: '제거' },
  { id: 'replace', label: '교체' },
  { id: 'power_off', label: '전원 차단' },
  { id: 'lock', label: '잠금' },
  { id: 'tag', label: '표지 부착' },
  { id: 'instruct_worker', label: '작업자에게 지시' },
  { id: 'not_hazard', label: '위험 아님' },
]

export const POINTS_PER_SCENARIO = 10
export const PASS_SCORE = 70

// 정답 조치 하나와 그 대안들 (fix.alt: "이것 대신 저것을 해도 정답")
const variants = (f) => [f, ...(f.alt ?? [])]
const satisfied = (f, nodes) => variants(f).some((v) => nodes[v.node] === v.to)

export function remainingFixes(hazard, nodes) {
  return hazard.fix.filter((f) => !satisfied(f, nodes))
}

// 정답 조치를 적용한 뒤의 노드 상태 (fix.also 로 함께 바뀌는 노드 포함)
export function applyFix(nodes, fix) {
  return { ...nodes, ...(fix.also ?? {}), [fix.node]: fix.to }
}

export function isFixed(hazard, nodes) {
  return remainingFixes(hazard, nodes).length === 0
}

/**
 * 교육생이 고른 조치를 판정한다.
 *  target: { kind: 'hazard' | 'prop' }
 * 반환 { result, penalty, fix? }
 *  ok        : 맞는 조치 (fix 적용)
 *  neutral   : 감점 없음 (예: 정비 중 작업자에게 '지시' — 사람은 멈췄지만 원인은 그대로)
 *  marked    : 정상 물체에 '위험 아님' (감점 없음)
 *  wrong     : 정상 물체에 조치 / 위험 물체에 틀린 조치 (-1)
 *  order     : 맞는 조치지만 순서가 틀림 (-1)
 *  dismissed : 위험 물체에 '위험 아님' (-1)
 *  already   : 이미 해결됨
 */
export function judge(target, actionId, hazard, nodes) {
  if (target.kind === 'prop') {
    return actionId === 'not_hazard' ? { result: 'marked', penalty: 0 } : { result: 'wrong', penalty: 1 }
  }
  const left = remainingFixes(hazard, nodes)
  if (left.length === 0) return { result: 'already', penalty: 0 }
  if (actionId === 'not_hazard') return { result: 'dismissed', penalty: 1 }
  if (hazard.neutral?.includes(actionId)) return { result: 'neutral', penalty: 0 }
  const match = left.find((f) => variants(f).some((v) => v.action === actionId))
  if (!match) return { result: 'wrong', penalty: 1 }
  if (hazard.ordered && match !== left[0]) return { result: 'order', penalty: 1 }
  return { result: 'ok', penalty: 0, fix: variants(match).find((v) => v.action === actionId) }
}

export function scenarioScore(penalties, solved) {
  return solved ? Math.max(0, POINTS_PER_SCENARIO - penalties) : 0
}

// results: [{ score, sif, solved }]
export function finalResult(results) {
  const total = results.reduce((s, r) => s + r.score, 0)
  const sifZero = results.filter((r) => r.sif && r.score === 0)
  return {
    total,
    max: results.length * POINTS_PER_SCENARIO,
    sifZero,
    passed: total >= PASS_SCORE && sifZero.length === 0,
  }
}
