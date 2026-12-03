// 시험 규칙: 조치 판정과 채점 (docs/game-design.md)
// 상황 10개 × 10점. 잘못된 조치 1회당 -1점(상황당 최저 0점), 포기하면 0점.
// 통과: 총점 70점 이상 + 사망사고급 상황에서 0점 없음.
// 나중에 채점·튜터 에이전트(B)가 같은 규칙을 서버에서 다시 계산한다. 규칙을 바꾸면 양쪽을 같이 바꿀 것.

import { actionLabel } from './actionLabels.js'
export const ACTIONS = [
  { id: 'install', label: '설치' },
  { id: 'remove', label: '제거' },
  { id: 'replace', label: '교체' },
  { id: 'power_off', label: '전원 차단' },
  { id: 'clean_purge', label: '잔류물 세척·유증기 제거' },
  { id: 'gas_check', label: '가스 측정·안전 확인' },
  { id: 'lock', label: '잠금' },
  { id: 'tag', label: '표지 부착' },
  { id: 'instruct_worker', label: '작업자에게 지시' },
  { id: 'not_hazard', label: '위험 아님' },
]

// 물체 종류마다 실제로 할 수 있는 조치만 보여 준다 (작업대에 '전원 차단' 같은 건 안 뜸).
// 위험 물체와 같은 모델의 정상 물체는 같은 목록을 쓰므로 버튼만 보고 문제 물체를 알 수 없다.
// 위험 물체의 정답 조치·대안(alt)·감점 없는 조치(neutral)는 반드시 그 모델 목록에 있어야 함 (exam.test.js 가 검사).
// '위험 아님'은 모든 물체에 붙는다.
const MACHINE = ['power_off', 'lock', 'tag']
export const OBJECT_ACTIONS = {
  // 위험요소 모델 (정상 상태로 배경에도 쓰임)
  press: ['install', ...MACHINE, 'instruct_worker'],
  conveyor: ['install', 'remove', ...MACHINE, 'instruct_worker'],
  forklift_aisle: ['install', 'tag', 'instruct_worker'],
  platform_edge: ['install', 'tag', 'instruct_worker'],
  floor_opening: ['install', 'tag'],
  pipeline_opening: ['install', 'tag', 'instruct_worker'],
  ladder: ['install', 'replace', 'instruct_worker'],
  welding_zone: ['install', 'remove', 'power_off', 'tag', 'instruct_worker'],
  chem_shelf: ['install', 'remove', 'tag'],
  electric_panel: ['remove', ...MACHINE],
  stack: ['remove', 'tag'],
  gas_cylinders: ['install', 'remove', 'tag'],
  co2_drum: ['power_off', 'clean_purge', 'gas_check', 'tag', 'instruct_worker'],
  portable_tool: ['install', 'replace', 'power_off', 'instruct_worker'],
  confined_tank: ['install', 'lock', 'tag', 'instruct_worker'],
  // 배경 설비·자재
  cnc: MACHINE,
  forklift: ['instruct_worker'],
  hand_cart: ['remove'], trash_bins: ['remove'], parts_bins: ['remove'], drums_pallet: ['remove', 'tag'], pallet_jack: ['remove'],
  press_raw: ['remove'], press_done: ['remove'], cnc_raw: ['remove'], cnc_done: ['remove'],
  weld_raw: ['remove'], weld_done: ['remove'], assy_raw: ['remove'], assy_done: ['remove'], lamp_box: ['remove'],
  workbench: [], tool_cabinet: [], pallet_rack: [], die_rack: [], partition: [], weld_screen: [], guard_fence: [],
  crane_runway: [], crane_bridge: [], bollard: [], fire_ext: [], hydrant: [], sign_stand: [], wall_sign: [], safety_board: [], exit_sign: [], exit_sign_l: [],
}
const CHARACTER = ['instruct_worker']

/** 이 물체를 골랐을 때 보여 줄 조치 id 목록 (ACTIONS 순서, '위험 아님' 포함) */
export function actionsFor(spec,nodes=spec.state??spec.nodes??{}) {
  const stem = spec.model.split('/').pop().replace('.glb', '')
  let ids = spec.actions ?? (spec.model.startsWith('characters/') ? CHARACTER : OBJECT_ACTIONS[stem] ?? [])
  if (spec.attach?.some((a) => a.model?.startsWith('characters/'))) ids = [...ids, 'instruct_worker'] // 딸린 사람이 있으면 지시 가능
  const set = new Set([...ids, 'not_hazard'])
  return ACTIONS.filter((a) => set.has(a.id)).map(a=>({...a,label:actionLabel(spec,a.id,nodes)}))
}

/** '위험 아님' 말고 할 수 있는 조치가 있는 물체만 클릭할 수 있다 */
export function isInteractive(spec) {
  return actionsFor(spec).some((a) => a.id !== 'not_hazard')
}

export const POINTS_PER_SCENARIO = 10
export const PASS_SCORE = 70

// 정답 조치 하나와 그 대안들 (fix.alt: "이것 대신 저것을 해도 정답")
const variants = (f) => [f, ...(f.alt ?? [])]
const satisfied = (f, nodes) => variants(f).some((v) => nodes[v.node] === v.to)

export function remainingFixes(hazard, nodes) {
  return hazard.fix.filter((f) => !satisfied(f, nodes))
}

// Equipment practice presents only outstanding required repairs. Personnel
// instructions are performed through dialogue; alternatives are not extra steps.
export function equipmentActionsFor(hazard, nodes=hazard.state??{}) {
  const required=new Set(remainingFixes(hazard,nodes).map(f=>f.action))
  return ACTIONS.filter(a=>required.has(a.id)&&!['instruct_worker','not_hazard'].includes(a.id))
    .map(a=>({...a,label:actionLabel(hazard,a.id,nodes)}))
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
