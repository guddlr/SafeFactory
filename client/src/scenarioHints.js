import HINTS from '../../shared/scenario_hints.json' with { type: 'json' }
import { isFixed } from './exam.js'
import { INSPECTION_FINDINGS } from './inspectionFindings.js'
import { toWorld } from './cutscene.js'
import { GRATING_SAFE_STAND } from './gratingLayout.js'
import { ROOF_SAFE_STAND } from './roofSafety.js'
import { SHIPPING_SAFE_STAND } from './shippingLayout.js'
import { thinnerTask, cabinetWorld } from './thinnerTask.js'

export const hintsFor = sc => HINTS[sc.id]
export const freshInvestigation = () => ({ seen: {}, activeClue: null, helpLevel: 0, checks: {}, focus: null })

// The physical workplace remains the only scored repair target. These are explicit
// author-defined observation targets, never inferred from the model's action list.
export function clueTarget(clue) {
  if (clue.kind === 'dialogue') return 'witness'
  return 'records'
}
export function cluesForTarget(sc, key) {
  return hintsFor(sc)?.clues.filter(c => clueTarget(c) === key) ?? []
}
export function canSelectTarget(sc, key) {
  return key === 'hazard' || key === 'foreman' || ['witness', 'records'].includes(key) && cluesForTarget(sc, key).length > 0
}
export function foremanFor(sc){
  if(sc.hazard.program==='roof')return {model:'characters/worker.glb',pos:[6,0,2],yaw:180,nodes:{helmet:true,hair:false},name:'작업반장',anim:'inspect',foreman:true}
  return sc.props.find(p=>p.foreman)??{model:'characters/worker_reach.glb',pos:[6,0,2],yaw:180,nodes:{helmet:true,hair:false},name:'작업반장',anim:'work',foreman:true}
}
export const foremanLocation=sc=>sc.hazard.program==='roof'?'지붕 작업 현장 옆에 서 있는 작업반장':'컴퓨터 앞의 작업반장'
export function recordChecklist(sc,round){
  return (INSPECTION_FINDINGS[sc.id]??[]).map((finding,index)=>{
    const done=finding.kind==='worker'?!!round.instructed:finding.nodes.every(node=>{
      const fix=sc.hazard.fix.find(f=>f.node===node)
      return !!fix&&[fix,...(fix.alt??[])].some(v=>round.nodes[v.node]===v.to)
    })
    return {...finding,id:`${sc.id}-finding-${index}`,done,status:done?(finding.kind==='worker'?'작업 중지':'조치됨'):'미조치'}
  })
}
export function observation(sc, clue, round) {
  if (round.completedAt) return hintsFor(sc).outcome
  if (clue.kind === 'dialogue' && round.instructed) return '작업을 중지하고 안전한 위치로 물러났습니다. 설비와 작업 조건을 확인해 주세요.'
  if (isFixed(sc.hazard, round.nodes)) return `설비 조치를 적용했습니다. ${foremanLocation(sc)}에게 E키로 대화하여 최종 확인을 요청하세요.`
  if (round.log?.some(e=>e.result==='ok') && !['document','comparison','dialogue'].includes(clue.kind)) return `처음 관찰한 상태: ${clue.text}\n\n현재는 조치를 진행하고 있습니다. 완료한 조치와 현장의 변화를 함께 확인하세요.`
  return clue.text
}

const VERIFY = {
  s01:'잔류 에너지 처리·격리 확인', s02:'잔류 운동 정지·덮개 복구 확인',
  s03:'보행·차량 경로 분리와 비상구 확인', s04:'임시 발판 지지·독립 지지점 확인',
  s05:'덮개 고정·지지 능력과 우회 동선 확인', s06:'적합 작업발판·전도 방지·조명 회로 확인',
  s07:'잔류 용제·오염물 격리와 동시 작업 해소 확인', s08:'공급 격리·잔압 처리·누설 시험 확인',
  s09:'누수 원인 조치·바닥 건조·출입 관리 확인', s10:'장비 재적재·받침 안정성 확인',
  s11:'용기 이력·세정·측정·화기 작업허가 확인', s12:'절연·접지·보호장치와 손상 경로 개선 확인',
  s13:'유효한 대기 측정·감시인·구조계획 확인', s14:'정지·격리와 전용 공구·방호 확인',
  s15:'잔류 운동 정지·물림점 방호 확인', s16:'지지 통로·취약부 방호·연결점 확인',
  s17:'줄걸이 적합성·하중·하부 출입통제 확인', s18:'코일 지지·실제 출입통제 확인',
  s19:'분진에 적합한 집진장비·위험성 평가·작업허가 확인', s20:'인화물 격리·작업환경에 적합한 난방 확인',
  s21:'전기 담당자의 무전압 검전 확인', s22:'절연·접지·누전차단기 동작 확인',
  s23:'잔압 해소·안전 작업 온도·분해 허가 확인', s24:'산소·CO₂ 측정·감시·비상대응·복구 인계계획 확인',
}
export function safetyTasks(sc) {
  const tasks = [{id:'stop', label:'작업 중지·안전구역 이탈 요청', stage:'before', message:'작업자가 작업을 멈추고 안전 위치에서 대기합니다. 위험 원인은 아직 남아 있습니다.'}]
  if (sc.id === 's09') tasks.push({id:'isolate',label:'전기 담당자에게 격리·재투입 방지·검전 요청',stage:'before',message:'전기 담당자가 격리·재투입 방지·검전을 확인했습니다. 이제 누수·물기와 출입 관리를 처리하세요.'})
  if (sc.id === 's17') tasks.push({id:'lower',label:'담당자에게 인양물 안전하게 내림·안정화 요청',stage:'before',message:'사람을 이격한 뒤 인양물을 받침에 내렸습니다. 줄걸이 교체를 진행할 수 있습니다.'})
  if (sc.id === 's08') tasks.push({id:'isolate',label:'담당자에게 공급 격리·잔압 처리 요청',stage:'afterPower',message:'공급과 잔압을 안전하게 처리했습니다. 차폐와 연결부 점검을 진행하세요.'})
  tasks.push({id:'verify',label:`작업반장 최종 확인 요청: ${VERIFY[sc.id]}`,stage:'after',message:VERIFY[sc.id]+'을 완료했습니다. 자동 재가동 없이 안전 상태를 유지합니다.'})
  return tasks
}
export function taskBlock(sc, round, task) {
  const checks=round.investigation?.checks ?? {}
  if (checks[task.id]) return '이미 확인했습니다.'
  if (task.id !== 'stop' && !checks.stop && !round.instructed) return '작업 중지와 안전구역 이탈부터 요청하세요.'
  if (task.stage === 'after' && !isFixed(sc.hazard, round.nodes)) return '설비 조치를 먼저 완료하세요.'
  if (task.stage === 'afterPower' && round.nodes.power_on !== false) return '충전 설비를 먼저 정지하세요.'
  return null
}
export function actionBlock(sc, round, action) {
  if (action === 'instruct_worker' || action === 'not_hazard') return null
  const checks=round.investigation?.checks ?? {}
  if (!checks.stop && !round.instructed) return '먼저 작업 중지·안전구역 이탈을 요청하세요.'
  if (sc.id === 's09' && !checks.isolate) return '전기 담당자의 격리·재투입 방지·검전 확인이 먼저 필요합니다.'
  if (sc.id === 's17' && action !== 'instruct_worker' && !checks.lower) return '매달린 상태에서는 교체하지 않습니다. 인양물을 안전하게 내려 안정화하세요.'
  if (sc.id === 's08' && ['install','replace'].includes(action) && !checks.isolate) return '공급 격리·잔압 처리 확인을 먼저 요청하세요.'
  return null
}
export function investigationComplete(sc, round) {
  return isFixed(sc.hazard,round.nodes) && safetyTasks(sc).every(t => round.investigation?.checks[t.id] || t.id === 'stop' && round.instructed)
}

// Existing actors and work surfaces are reused. Every anchor follows the actual
// variant transform; no hardcoded world coordinates or extra actor in the roof void.
export function investigationTargets(sc, round) {
  const h=sc.hazard
  const actor=h.attach?.[0]?.pos ?? [0,0,1]
  const elevated=['roof','grating'].includes(h.program)
  let witness=toWorld(h,[actor[0],(h.program==='grating'?2.1:h.program==='roof'?2.4-.14*actor[2]:elevated?3:actor[1])+1.8,actor[2]])
  if(round?.instructed){
    const p=h.program==='roof'?[ROOF_SAFE_STAND[0],ROOF_SAFE_STAND[1]+1.8,ROOF_SAFE_STAND[2]]:h.program==='grating'?[GRATING_SAFE_STAND[0],GRATING_SAFE_STAND[1]+1.8,GRATING_SAFE_STAND[2]]:h.program?[-2.5,1.8,2]:sc.id==='s02'?[2.2,1.8,1.8]:sc.id==='s05'?[-2.7,1.8,2]:['s11','s12'].includes(sc.id)?[-1.8,1.8,2]:sc.id==='s06'&&round.nodes.outrigger?[-1.25,1.8,1]:sc.id==='s06'?[-1.1,1.8,1.37]:[actor[0],actor[1]+1.8,actor[2]+.7]
    witness=toWorld(h,p)
    if(h.model==='hazards/forklift_aisle.glb')witness=toWorld(h,[SHIPPING_SAFE_STAND[0],1.8,SHIPPING_SAFE_STAND[2]])
    if(h.model==='hazards/stack.glb')witness=toWorld(h,[2.6,1.8,2])
    if(sc.id==='s09')witness=toWorld(h,[actor[0],actor[1]+1.8,actor[2]+.8])
  }
  const hazard=toWorld(h,[0,elevated?3.4:1.25,.6])
  // A compact record board on the approach side, outside machine envelope.
  const dx=sc.camera.pos[0]-h.pos[0], dz=sc.camera.pos[2]-h.pos[2], len=Math.hypot(dx,dz)||1
  const dist=['s03','s05','s16'].includes(sc.id)?4.8:3.2
  let records=[h.pos[0]+dx/len*dist,0,h.pos[2]+dz/len*dist]
  // Pick a free approach point that avoids furniture and active walking routes.
  const distanceSegment=(x,z,a,b)=>{const vx=b[0]-a[0],vz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*vx+(z-a[1])*vz)/(vx*vx+vz*vz||1)));return Math.hypot(x-a[0]-t*vx,z-a[1]-t*vz)}
  const free=p=>Math.abs(p[0])<10.5&&Math.abs(p[2])<18&&sc.props.every(o=>{
    if(o.overhead)return true
    if(Math.hypot(p[0]-o.pos[0],p[2]-o.pos[2])<1.35)return false
    const path=o.path??o.route??[]
    return !path.some((a,i)=>distanceSegment(p[0],p[2],a,path[(i+1)%path.length])<1.05)
  })
  for(const angle of [0,.4,-.4,.8,-.8,1.2,-1.2]){
    const a=Math.atan2(dx,dz)+angle, p=[h.pos[0]+Math.sin(a)*dist,0,h.pos[2]+Math.cos(a)*dist]
    if(free(p)){records=p;break}
  }
  if(h.program==='roof')records=[h.pos[0]+2.6,0,h.pos[2]+4.7]
  const foreman=foremanFor(sc)
  return [{id:'hazard',label:'설비 조작',pos:hazard},{id:'witness',label:'작업자에게 묻기',pos:witness},{id:'foreman',label:'작업반장과 대화',pos:[foreman.pos[0],foreman.pos[1]+(foreman.anim==='work'?1.25:1.65),foreman.pos[2]]},{id:'records',label:'기록·점검표',pos:[records[0],1.48,records[2]],base:records,yaw:Math.atan2(sc.camera.pos[0]-records[0],sc.camera.pos[2]-records[2])}].filter(t=>canSelectTarget(sc,t.id))
}

// 안전용품 보관함이 피해야 할 자리: 점검표·작업반장, 그리고 작업 중지 지시 후 작업자가 물러나 서는 자리
export function supplyAvoid(sc){
 const base=investigationTargets(sc).filter(t=>['records','foreman'].includes(t.id)).map(t=>t.pos)
 const evacuated=investigationTargets(sc,{instructed:true,nodes:{...sc.hazard.state}}).find(t=>t.id==='witness')
 const out=evacuated?[...base,evacuated.pos]:base
 // 신너 격리 캐비닛 자리도 피한다
 return thinnerTask(sc)?[...out,cabinetWorld(sc).pos]:out
}
