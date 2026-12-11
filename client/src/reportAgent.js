// 보고서 작성 에이전트(agent/app/report_agent.py)와 주고받는 데이터.
// 게임 화면에서 [보고서 작성]을 누르면 기록을 localStorage 에 넘기고 report.html 을 새 탭으로 연다.
// 서버에 기록된 시도(attemptId)가 있으면 서버가 그 기록을 우선 사용하고, 없으면 여기서 보낸 값을 쓴다.

export const REPORT_FIELDS = [
  { id: 'feeling', label: '느낀점' },
  { id: 'reason', label: '조치가 필요했던 이유' },
  { id: 'future', label: '향후 조치' },
]
export const HANDOFF_KEY = 'safefactory:report-cases'

export function buildCases(results) {
  return results.map((r) => ({
    attemptId: r.sessionId ? r.attemptId : null,
    scenario: r.id,
    score: r.score,
    solved: !!r.solved,
    penalties: r.penalties ?? 0,
    seconds: r.seconds ?? 0,
    clues: Object.keys(r.investigation?.seen ?? {}).length,
    steps: (r.log ?? []).filter((e) => e.target === 'hazard').map((e) => ({ label: e.label ?? e.action ?? '', result: e.result ?? '' })),
    hints: (r.hints ?? []).map((h) => ({ question: h.question ?? '', answer: h.answer ?? '' })),
    check: r.coachCheck && r.coachCheck.choice != null
      ? { question: r.coachCheck.question, chosen: r.coachCheck.options?.[r.coachCheck.choice] ?? '', correct: r.coachCheck.correct ?? null }
      : null,
  }))
}

/** 게임 탭: 기록을 넘기고 보고서 에이전트 페이지를 새 탭으로 연다 */
export function openReportPage(results, storage = globalThis.localStorage, open = globalThis.open) {
  storage.setItem(HANDOFF_KEY, JSON.stringify({ at: Date.now(), cases: buildCases(results) }))
  return open('/report.html', '_blank')
}

/** 보고서 탭: 게임이 넘긴 기록을 읽는다 */
export function readHandoff(storage = globalThis.localStorage) {
  try { return JSON.parse(storage.getItem(HANDOFF_KEY))?.cases ?? null } catch { return null }
}

async function call(path, body) {
  const res = await fetch('/api/report' + path, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(45000),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(typeof data?.detail === 'string' ? data.detail : '보고서 에이전트 서버에 연결할 수 없습니다.')
  return data
}

export const createDraft = (cases) => call('/draft', { cases })
// 관리자 테스트: 게임 없이 가상 10판 기록으로 초안 (report.html?demo=1)
export const createDemo = () => call('/demo', {})
export const loadReport = (reportId) => call('/' + encodeURIComponent(reportId))
export const generateReport = (reportId, answers) => call(`/${reportId}/review`, answers)
