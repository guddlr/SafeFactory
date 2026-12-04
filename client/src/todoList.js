// 왼쪽 안내의 "해야 할 조치" 체크리스트와 힌트의 "조작 방법"을 같은 목록에서 만든다.
// 24개 시나리오 공통: 대화로 하는 요청(safetyTasks) + 설비에서 직접 하는 조치(hazard.fix) + 최종 확인.
import { safetyTasks } from './scenarioHints.js'
import { actionLabel } from './actionLabels.js'
import { remainingFixes } from './exam.js'
import { interactionFor, fixGuide } from './interactions.js'

const fixDone = (f, nodes) => [f, ...(f.alt ?? [])].some(v => nodes[v.node] === v.to)

export function todoList(sc, round) {
  const checks = round.investigation?.checks ?? {}, h = sc.hazard, base = h.state ?? {}
  const tasks = safetyTasks(sc)
  const talk = t => ({
    id: `task:${t.id}`, kind: t.id === 'verify' ? 'foreman' : 'talk',
    label: t.id === 'verify' ? '작업반장에게 최종 확인 요청' : t.label,
    done: !!checks[t.id] || (t.id === 'stop' && !!round.instructed),
    how: t.id === 'verify'
      ? '작업반장(노란 안전모)에게 다가가 E키로 대화한 뒤 "최종 확인 요청"을 누르세요.'
      : `작업자에게 다가가 E키로 대화한 뒤 "${t.label}" 버튼을 누르세요.`,
  })
  const items = tasks.filter(t => t.stage === 'before').map(talk)
  h.fix.filter(f => f.action !== 'instruct_worker').forEach((f, i) => {
    const label = actionLabel(h, f.action, base)
    items.push({
      id: `fix:${f.action}:${f.node}`, kind: 'fix', action: f.action, label,
      done: fixDone(f, round.nodes),
      ...fixGuide(sc, f.action),
      how: fixGuide(sc, f.action).steps.join(' '),
    })
    if (i === 0) tasks.filter(t => t.stage === 'afterPower').forEach(t => items.push(talk(t)))
  })
  tasks.filter(t => t.stage === 'after').forEach(t => items.push(talk(t)))
  return items
}

// 지금 설비에서 직접 할 수 있는 조치(남은 것). 작업자 지시는 대화로 하므로 뺀다.
export function pendingFixes(sc, round) {
  return remainingFixes(sc.hazard, round.nodes)
    .filter(f => f.action !== 'instruct_worker')
    .map(f => ({ id: `act:${f.action}`, action: f.action, node: f.node, label: actionLabel(sc.hazard, f.action, round.nodes), target: interactionFor(sc, f.action).target }))
}
