// 조치에 대한 현장 반응 (docs/game-design.md "조치 반응")
//  - 틀린 조치: 물체가 잠깐 빨간 고리 + 흔들림 (FLASH_MS)
//  - 정상 물체에 조치: 왜 틀렸는지 물체 종류에 맞는 메시지
//  - 작업자에게 지시: 지시받은 작업자가 멈추고 '작업 중지' 표시. 문제 물체에 딸린 사람은 위험한 자리에서 물러섬
//  - 문제 해결 후: 딸린 사람이 안전한 자세로 물러서고 '안전 확인' 표시 (높은 곳에 있던 사람은 이제 보호되므로 그 자리에서 표시만)

import {SHIPPING_SAFE_STAND} from './shippingLayout.js'
export const FLASH_MS = 800

const stem = (model) => model.split('/').pop().replace('.glb', '')
const MACHINES = new Set(['press', 'conveyor', 'cnc', 'welding_zone', 'electric_panel', 'portable_tool', 'confined_tank', 'forklift'])

/** 정상 물체(prop)에 '위험 아님' 말고 다른 조치를 했을 때 메시지 */
export function propWrongMessage(spec, actionId) {
  if (spec.model.startsWith('characters/')) return '정상적으로 일하던 작업자를 멈추게 했습니다. 위험한 상황이 아니었습니다. (-1점)'
  if (actionId === 'remove') return '제자리에 정상적으로 놓인 물건입니다. 치울 필요가 없습니다. (-1점)'
  if (MACHINES.has(stem(spec.model)) && ['power_off', 'lock', 'tag'].includes(actionId)) {
    return '정상적으로 가동 중인 설비입니다. 멈추거나 잠글 이유가 없습니다. (-1점)'
  }
  return '이 물체는 정상 상태입니다. 이 조치로 달라지는 것이 없습니다. (-1점)'
}

const GROUND = 0.3   // 이보다 높이 있는 사람(사다리·작업발판 위)은 지시하면 내려와 옆 바닥에서 대기
const STEP_BACK = 0.8 // 위험 물체에서 물러서는 거리(m, 물체 로컬 +Z = 사람이 선 정면 쪽)

/**
 * 문제 물체에 딸린 사람을 상황에 맞게 바꾼 사본.
 * mode: 'stopped'(작업자에게 지시) | 'safe'(조치 완료) | null(그대로)
 */
export function attachAfter(attach = [], mode, hazard) {
  if (!mode) return attach
  const badge = mode === 'safe' ? { text: '✓ 안전 확인', color: '#2e9365' } : { text: '작업 중지', color: '#d97706' }
  return attach.map((a) => {
    if (!a.model?.startsWith('characters/')) return a
    if (a.pos[1] > GROUND) {
      // 사다리 위 작업자: 작업을 멈추고 내려와 사다리 옆(낙하·전도 반경 밖) 바닥에 선다
      const { task, operation, ...rest } = a
      return { ...rest, model: 'characters/worker.glb', anim: 'inspect', standing: true, pos: [-1.1, 0, +(a.pos[2] + 1.2).toFixed(3)], yaw: 160, badge }
    }
    if(hazard?.model==='hazards/stack.glb'){
      const {task,operation,path,...rest}=a
      return {...rest,model:'characters/worker.glb',anim:'inspect',standing:true,pos:[2.6,0,2],badge}
    }
    if (a.path?.length) {
      if(hazard?.model==='hazards/forklift_aisle.glb'){
        const {path,task,operation,...rest}=a
        return {...rest,model:'characters/worker.glb',anim:'inspect',standing:true,retreatAroundFence:true,pos:[...SHIPPING_SAFE_STAND],badge}
      }
      // 걷던 사람: 지시하면 그 자리에 멈추고, 조치가 끝나면(통로가 분리되면) 계속 걸어감
      if (mode === 'safe') return { ...a, badge }
      const { path, task, operation, ...rest } = a
      return { ...rest, model: 'characters/worker.glb', anim: 'inspect', standing:true, badge }
    }
    const { task, operation, ...rest } = a
    return { ...rest, model: 'characters/worker.glb', anim: 'inspect', standing:true, pos: [a.pos[0], 0, +(a.pos[2] + STEP_BACK).toFixed(3)], badge }
  })
}
