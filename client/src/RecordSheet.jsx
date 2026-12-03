import {useEffect,useRef} from 'react'
import {recordChecklist,foremanLocation} from './scenarioHints.js'

export default function RecordSheet({sc,round,onClose}){
  const panel=useRef(null),inv=round.investigation??{},rows=recordChecklist(sc,round)
  useEffect(()=>{panel.current?.focus()},[])
  return <aside className="hint-panel record-sheet" aria-label="안전 점검표" tabIndex={-1} ref={panel} onKeyDown={e=>{if(e.key==='Escape'){onClose();e.stopPropagation()}}}>
    <header><div><small>현장 점검 기록 · {sc.id.toUpperCase()}</small><h2>안전 점검표</h2></div><button className="hint-close" onClick={onClose} aria-label="점검표 닫기">×</button></header>
    <section className="inspection-form" aria-label="발견된 이상 사항">
      <div className="inspection-form-title"><b>설비·작업자 이상 사항</b><span>문서번호 {sc.id.toUpperCase()}</span></div>
      <dl className="inspection-form-meta"><dt>점검 대상</dt><dd>{sc.hazard.name}</dd><dt>확인자</dt><dd>작업반장</dd></dl>
      <table><thead><tr><th scope="col">발견 위치</th><th scope="col">이상 사항·불안전한 작업</th><th scope="col">처리 상태</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td className="finding-part">{row.part}</td><th scope="row">{row.label}</th><td><span className={`finding-status ${row.done?'resolved':'unresolved'}`}>{row.status}</span></td></tr>)}</tbody></table>
      <p className="inspection-form-note">점검 당시 발견한 설비 이상과 불안전한 작업을 기록했습니다. 최초 상태는 미조치이며, 관련 조치 후 처리 상태가 갱신됩니다. 작업 중지는 설비 이상 해소와 별도로 표시합니다.</p>
      <div className="inspection-signature">작업반장 최종 확인　{inv.checks?.verify?'확인 완료':'________________ (미확인)'}</div>
    </section>
    <p className="record-footer">{foremanLocation(sc)}에게 최종 확인을 요청하세요. 확인한 내용은 H키로 다시 볼 수 있습니다.</p>
  </aside>
}
