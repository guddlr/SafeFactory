import { actionLabel } from './actionLabels.js'
import { applyFix, judge, remainingFixes } from './exam.js'

// Reconstruct facts from actions; never treat a click as reading a clue.
export function reviewFacts(sc, result) {
  let nodes = { ...sc.hazard.state }
  const events = []
  for (const entry of result.log) {
    const spec = entry.target === 'hazard' ? sc.hazard : sc.props[Number(entry.target.slice(1))]
    if (!spec) continue
    const verdict = judge({ kind: entry.target === 'hazard' ? 'hazard' : 'prop' }, entry.action, sc.hazard, nodes)
    events.push({ ...entry, result: verdict.result, label: actionLabel(spec, entry.action, nodes) })
    if (verdict.fix) nodes = applyFix(nodes, verdict.fix)
  }
  const good = events.find(e => e.result === 'ok' && e.target === 'hazard')
  const mistake = events.find(e => ['order', 'wrong', 'dismissed'].includes(e.result))
  const left = remainingFixes(sc.hazard, nodes)
  const nextLabel = left.length ? actionLabel(sc.hazard, left[0].action, nodes) : null
  return {
    confirmed: good ? `행동 기록에서 ‘${good.label}’ 조치를 완료한 것이 확인됩니다.` : '완료한 안전 조치가 기록되지 않았습니다. 확인한 단서를 단정할 수 없습니다.',
    improvement: mistake?.result === 'order' ? `‘${mistake.label}’을 선행 조치보다 먼저 시도했습니다. 다음에는 ${sc.explain.fix} 순서를 확인하세요.`
      : mistake?.result === 'dismissed' ? '위험 설비를 ‘위험 아님’으로 판단한 기록이 있습니다. 다음에는 설비 상태를 확인한 뒤 판단하세요.'
        : mistake ? `‘${mistake.label}’은 해당 상태에 맞지 않는 조치였습니다. 다음에는 위험 설비와 필요한 조치를 먼저 확인하세요.`
          : nextLabel ? `아직 ‘${nextLabel}’ 조치가 남아 있습니다. 다음 시도에서 이 조치부터 확인하세요.`
            : '필요한 조치를 모두 완료했습니다. 다음에도 조치 후 설비 상태가 안전하게 바뀌었는지 확인하세요.',
  }
}

export function retryState(sc) {
  return { nodes: { ...sc.hazard.state }, penalties: 0, log: [], message: '', marked: {}, stopped: {}, instructed: false, flash: null, selected: null, pending: null, completedAt: null, startedAt: Date.now() }
}
