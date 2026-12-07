import { useEffect, useMemo, useRef, useState } from 'react'
import { player } from './playerState.js'
import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import { hintsFor, cluesForTarget, investigationTargets, observation, safetyTasks, taskBlock } from './scenarioHints.js'
import { buildRecordStation, buildWorkPlatform, buildDamagedCable, buildSlingTag, buildSafetyLock, disposeHintObject } from './hintProps.js'
import RealWorker from './RealWorker.jsx'
import './investigation.css'

const TYPE={dialogue:'대화',document:'기록',comparison:'비교',sound:'소리',status:'상태',physical:'관찰'}

function RecordStation({sc,target,complete,onSelect}){
  const model=useMemo(()=>buildRecordStation(sc,complete),[sc.id,complete])
  useEffect(()=>()=>disposeHintObject(model),[model])
  return <group position={target.base} rotation-y={target.yaw} ><primitive object={model}/></group>
}
export function InvestigationScene({sc,round,onSelect,enabled}){
  const targets=useMemo(()=>investigationTargets(sc,round),[sc,round.instructed,round.nodes.outrigger])
  if(!enabled)return null
  return <group name="scenario_investigation">
    <EvidenceHardware sc={sc} round={round} onSelect={onSelect}/>
    {targets.map(t=><group key={t.id}>
      {t.id==='records'&&<RecordStation sc={sc} target={t} complete={!!round.completedAt} onSelect={onSelect}/>}

    </group>)}
  </group>
}

function EvidenceHardware({sc,round,onSelect}){
  const repaired=!!(round.nodes.repaired||round.nodes.cable_ok),safeSling=!!round.nodes.sling_safe
  const cable=useMemo(()=>sc.id==='s22'?buildDamagedCable(repaired):null,[sc.id,repaired])
  const tag=useMemo(()=>sc.id==='s17'?buildSlingTag(safeSling):null,[sc.id,safeSling])
  const locked=!!(round.nodes.locked||round.nodes.isolated)
  const lock=useMemo(()=>sc.hazard.program&&locked?buildSafetyLock(true):null,[sc.hazard.program,locked])
  useEffect(()=>()=>{[cable,tag,lock].filter(Boolean).forEach(disposeHintObject)},[cable,tag,lock])
  return <group position={sc.hazard.pos} rotation-y={sc.hazard.yaw*Math.PI/180} >
    {cable&&<group position={[1.8,.025,.9]}><primitive object={cable}/></group>}
    {tag&&<group position={round.investigation?.checks?.lower?[.6,.66,.45]:[.1,2.6,.05]}><primitive object={tag}/></group>}
    {lock&&<group position={[1.85,.91,-.39]}><primitive object={lock}/></group>}
  </group>
}
export function PlatformReplacement({spec,onSelect,onWitness,detailed}){
  const model=useMemo(()=>buildWorkPlatform(),[])
  useEffect(()=>()=>disposeHintObject(model),[model])
  return <group position={spec.pos} rotation-y={spec.yaw*Math.PI/180}>
    <group onClick={onSelect?e=>{e.stopPropagation();onSelect()}:undefined}><primitive object={model}/></group>
    <group position={[-1.25,0,1]} onClick={onWitness?e=>{e.stopPropagation();onWitness()}:undefined}><RealWorker spec={{model:'characters/worker.glb',pos:[0,0,0],yaw:0,nodes:{helmet:true,hair:false}}} frozen detailed={detailed}/></group>
  </group>
}

export function InspectionFocus({sc,round,focus}){
  const {camera,controls}=useThree()
  useEffect(()=>{
    if(!focus||!controls)return
    const t=investigationTargets(sc,round).find(x=>x.id===focus.target)
    if(!t)return
    const target=new Vector3(...t.pos)
    const dir=new Vector3(...sc.camera.pos).sub(target).normalize()
    const distance=focus.target==='records'?1.6:focus.target==='witness'?3:5
    camera.position.copy(target).addScaledVector(dir,distance)
    camera.position.y=Math.max(.5,camera.position.y)
    controls.target.copy(target);controls.update()
  },[focus,sc,camera,controls])
  return null
}

export {default as HintPanel} from './RecordSheet.jsx'

// Input rule: people (worker, foreman) are talked to with E; things (records,
// equipment) are used with a mouse click. So E never has two meanings.
export const TALK_TARGETS=['witness','foreman']
const TALK_REACH=2.6, USE_REACH=3.2
// Reports {talk, use, reach}: closest person, closest thing, things within click reach.
// extra: in-world control points [{id,pos}] that replace the generic 'hazard' target.
export function ProximityInteraction({sc,round,enabled,onNearby,onInteract,extra=[]}){
  const {camera}=useThree(), nearest=useRef(null), last=useRef('')
  useFrame(()=>{
    let talk=null,use=null,tBest=TALK_REACH**2,uBest=Infinity
    const reach=[]
    // 3인칭이면 카메라는 몸 뒤에 있으므로 거리는 플레이어 눈 위치에서 잰다
    const from=player.active&&player.eye?new Vector3(...player.eye):camera.position
    if(enabled)for(const t of [...investigationTargets(sc,round).filter(t=>t.id!=='hazard'),...extra]){
      const d=from.distanceToSquared(new Vector3(...t.pos))
      if(TALK_TARGETS.includes(t.id)){if(d<tBest){tBest=d;talk=t.id}continue}
      // Things: reach is measured along the floor so a low switch or a high tag is not missed.
      const h=(from.x-t.pos[0])**2+(from.z-t.pos[2])**2
      if(h<USE_REACH**2&&Math.abs(from.y-t.pos[1])<2.5){reach.push(t.id);if(d<uBest){uBest=d;use=t.id}} // 가장 가까운 것(높이 포함)을 고른다
    }
    const key=`${talk}|${use}|${reach.join()}`
    if(last.current!==key){last.current=key;nearest.current=talk;onNearby(talk||use?{talk,use,reach}:null)}
  })
  useEffect(()=>{
    const down=e=>{
      if(!enabled||e.repeat||e.code!=='KeyE'||e.target?.closest?.('input,textarea,select,button'))return
      if(nearest.current){e.preventDefault();onInteract(nearest.current)}
    }
    window.addEventListener('keydown',down)
    return()=>window.removeEventListener('keydown',down)
  },[enabled,onInteract])
  return null
}
export function DialogueCamera({sc,round,active,targetId='witness'}){
  const {camera,controls,scene}=useThree()
  useEffect(()=>{
    if(!active||!controls)return
    const position=camera.position.clone(),target=controls.target.clone(),quaternion=camera.quaternion.clone()
    const person=new Vector3(...investigationTargets(sc,round).find(t=>t.id===targetId).pos)
    let worker=null,best=Infinity
    scene.updateMatrixWorld(true)
    scene.traverse(o=>{if(o.userData.dialogueWorker){const head=o.localToWorld(new Vector3(0,1.6,0)),d=head.distanceToSquared(person);if(d<best){best=d;worker=o}}})
    // 방향은 오일러 각 그대로 저장·복원한다: 쿼터니언으로 되돌리면 y=π 회전이 (x=-π, y=π, z=-π) 같은 다른 표기로 바뀌어,
    // 매 프레임 rotation.y 만 다시 쓰는 작업 동작이 몸을 반대로 돌려 팔이 등 뒤로 꺾인다
    const facing=worker?.rotation.clone()
    // Frame the worker's real head: some workers (e.g. S16 roof carrier) move away from the authored anchor.
    if(worker)person.copy(worker.localToWorld(new Vector3(0,1.6,0)))
    if(worker)worker.userData.talking=true
    const direction=position.clone().sub(person);direction.y=0
    if(direction.lengthSq()<.01)direction.set(0,0,1)
    direction.normalize()
    camera.position.copy(person).addScaledVector(direction,1.9)
    camera.position.y=person.y-.12
    controls.target.copy(person).add(new Vector3(0,-.18,0));camera.lookAt(controls.target)
    return()=>{if(worker){worker.userData.talking=false;worker.rotation.copy(facing)}camera.position.copy(position);controls.target.copy(target);camera.quaternion.copy(quaternion)}
  },[active,sc,controls,camera,scene,round.instructed,targetId])
  return null
}
export function Dialogue({sc,round,onRead,onTask,onClose}){
  const clues=cluesForTarget(sc,'witness'),[index,setIndex]=useState(0)
  const clue=clues[index]
  useEffect(()=>{if(clue)onRead(clue.id)},[clue?.id])
  const raw=clue?observation(sc,clue,round):'안전 상태를 함께 확인해 주세요.'
  const quotes=[...raw.matchAll(/[“「]([^”」]+)[”」]/g)].map(m=>m[1])
  const line=quotes.length?quotes.join('\n'):raw
  const next=()=>{if(index<clues.length-1)setIndex(index+1);else onClose()}
  useEffect(()=>{
    const down=e=>{if(e.repeat||e.target?.closest?.('button'))return;if((e.code==='KeyE'||e.code==='Space')&&index<clues.length-1){e.preventDefault();next()}else if(e.code==='Escape')onClose()}
    window.addEventListener('keydown',down);return()=>window.removeEventListener('keydown',down)
  },[index,onClose])
  return <section className="dialogue-screen" aria-label="작업자와 대화">
    <div className="dialogue-top">작업자와 대화 중 <button onClick={onClose}>대화 종료 · Esc</button></div>
    <div className="dialogue-subtitles"><small>현장 작업자</small><p aria-live="polite">{line}</p>
    <div className="dialogue-actions">{safetyTasks(sc).filter(t=>t.stage!=='after').map(t=>{
      const done=round.investigation?.checks?.[t.id]||t.id==='stop'&&round.instructed,reason=taskBlock(sc,round,t)
      return <div key={t.id}><button data-task={t.id} disabled={!!done||!!round.pending||!!reason} onClick={()=>onTask(t.id)}>{done?'✓ ':''}{t.label}</button>{!done&&reason&&<small className="dialogue-task-reason">{reason}</small>}</div>
    })}<button onClick={next}>{index<clues.length-1?<><kbd>E</kbd> 다음 대사</>:'대화 마치기'}</button></div></div>
  </section>
}

// 작업반장 최종 확인 = 행동 API 보고(report). 할 일을 모두 마쳤으면 예방 엔딩으로 끝나고,
// 남은 일이 있으면 작업반장이 거부한다(feedback). 거부돼도 플레이는 계속된다 (App.jsx report).
export function ForemanDialogue({sc,round,busy,feedback,onReport,onClose}){
  useEffect(()=>{
    const down=e=>{if(e.code==='Escape'){e.preventDefault();onClose()}}
    window.addEventListener('keydown',down)
    return()=>window.removeEventListener('keydown',down)
  },[onClose])
  return <section className="dialogue-screen" aria-label="작업반장과 대화">
    <div className="dialogue-top">작업반장 · 최종 확인<button onClick={onClose}>대화 종료 · Esc</button></div>
    <div className="dialogue-subtitles"><small>작업반장</small>
      <p role="status" aria-live="polite" className={feedback?'foreman-refusal':undefined}>{feedback??'현장 작업과 설비 조치를 모두 마쳤으면 최종 확인을 요청하게. 하나라도 남아 있으면 확인해 줄 수 없네.'}</p>
      <div className="dialogue-actions"><button data-task="verify" disabled={!!round.pending||busy} onClick={onReport}>최종 확인 요청 · 체험 완료</button></div>
    </div>
  </section>
}
