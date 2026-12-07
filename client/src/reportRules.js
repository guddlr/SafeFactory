// 작업반장 보고의 근거 규칙. 판정은 서버(agent/app/sessions.py)가 확정하고,
// 이 파일은 서버가 꺼져 있을 때만 쓰는 임시 판정과 화면 표시용이다. 규칙을 바꾸면 양쪽을 같이 바꿀 것.
import RULES from '../../shared/report_rules.json' with { type: 'json' }
import HINTS from '../../shared/scenario_hints.json' with { type: 'json' }
import { isFixed } from './exam.js'
import { safetyTasks } from './scenarioHints.js'

export const REQUIRE_FIXES = true // sessions.py REQUIRE_FIXES 와 같게
export const EVIDENCE_NEEDED = 0 // 보고에 필요한 근거 수 (0: 근거 고르기 없이 할 일만 마치면 됨). sessions.py 와 같게

export const ENDING_TEXT = {
  prevented: { title: '예방 엔딩', line: '할 일을 모두 마치고 작업반장에게 보고해 사고를 막았습니다.', color: '#2e7d4f' },
  abandoned: { title: '포기한 구역', line: '조사와 조치를 마치지 못하고 구역을 떠났습니다.', color: '#c0392b' },
}

export function keyEvidence(sc) {
  const rule = RULES[sc.id]
  const clues = HINTS[sc.id]?.clues ?? []
  return new Set(rule?.evidence?.length ? rule.evidence : clues.filter(c => c.kind !== 'comparison').map(c => c.id))
}

// 이번 시도에서 얻은 단서(보고에 첨부할 수 있는 것)
export function acquiredClues(sc, round) {
  const seen = round.investigation?.seen ?? {}
  return (HINTS[sc.id]?.clues ?? []).filter(c => seen[c.id]).sort((a, b) => seen[a.id] - seen[b.id])
}

// 남은 필수 안전 조치 (설비 조치 + 작업 중지 등 대화 요청, 최종 확인 제외)
export function unfinishedSafety(sc, round) {
  const checks = round.investigation?.checks ?? {}
  const tasks = safetyTasks(sc).filter(t => t.id !== 'verify' && !checks[t.id] && !(t.id === 'stop' && round.instructed))
  return { fixes: !isFixed(sc.hazard, round.nodes), tasks }
}

// 서버 판정과 같은 규칙의 임시 판정 → { result, message, ending|null }
export function judgeReportLocal(sc, round, evidence) {
  const got = new Set(acquiredClues(sc, round).map(c => c.id)), key = keyEvidence(sc)
  const picked = [...new Set(evidence)]
  const accepted = picked.filter(e => got.has(e) && key.has(e))
  const left = unfinishedSafety(sc, round)
  const fixesOk = !REQUIRE_FIXES || (!left.fixes && !left.tasks.length)
  if (accepted.length >= EVIDENCE_NEEDED && fixesOk) {
    return { result: 'prevented', message: '보고를 확인했습니다. 설비를 가동하지 않고 조치 상태를 유지합니다.', ending: { kind: 'prevented', evidence: accepted } }
  }
  const parts = []
  if (accepted.length < EVIDENCE_NEEDED) parts.push(`인정된 근거 ${accepted.length}/${EVIDENCE_NEEDED}개`)
  if (picked.some(e => !got.has(e))) parts.push('직접 확인하지 않은 단서는 근거가 될 수 없습니다')
  parts.push(!fixesOk ? '아직 확인해 줄 수 없습니다. 끝나지 않은 할 일이 있으니 모두 마친 뒤 다시 보고하세요' : '현장을 더 조사해 근거를 보강하세요')
  return { result: 'investigate', message: parts.join('. ') + '.', ending: null }
}
