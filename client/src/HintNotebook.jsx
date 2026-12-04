import {useEffect,useRef,useState} from 'react'
import {hintsFor,recordChecklist} from './scenarioHints.js'
import {ITEMS,SUPPLY_NAME} from './interactions.js'
import {ItemPic} from './CloseUp.jsx'

// 힌트 보기 = 작업 수첩. 왼쪽 쪽에는 해야 할 조치마다 탭, 오른쪽 쪽에는 고른 조치를
// 어디서 · 어떤 물건으로 · 어떻게 하는지 메모지로 보여 준다 (todoList.js + interactions.js).
export default function HintNotebook({sc,round,todo=[],onClose,onHelp}){
  const ref=useRef(),data=hintsFor(sc),inv=round.investigation??{}
  const seen=data.clues.filter(c=>inv.seen?.[c.id])
  const dialogue=seen.filter(c=>c.kind==='dialogue'),hasRecord=seen.some(c=>c.kind!=='dialogue')
  const next=todo.find(t=>!t.done)
  const tabs=[...todo.map(t=>({id:t.id,label:t.label,todo:t,alert:t===next,done:t.done})),
    {id:'talk',label:'작업자와의 대화'},
    ...(hasRecord?[{id:'record',label:'점검표 이상 사항'}]:[]),
    {id:'help',label:'순서·해결 도움말'}]
  const [tab,setTab]=useState(next?.id??tabs[0].id)
  const i=Math.max(0,tabs.findIndex(t=>t.id===tab)),cur=tabs[i]
  const go=d=>setTab(tabs[(i+d+tabs.length)%tabs.length].id)
  useEffect(()=>{
    const before=document.activeElement
    ref.current?.focus()
    return()=>{if(before?.isConnected)before.focus()}
  },[])
  const held=round.held??[],taken=round.taken??[]
  const itemState=n=>held.includes(n)?'손에 들고 있음':taken.includes(n)?'이미 사용함':`${SUPPLY_NAME}에 있음`
  let body,caption
  if(cur.todo){
    const t=cur.todo
    if(t.kind==='fix'){
      body=<>
        <h3>{t.done?'✓ ':''}{t.label}</h3>
        <dl className="note-facts">
          <dt>어디서</dt><dd>{sc.hazard.name} · 주황색 점 <b>'{t.target}'</b></dd>
          <dt>필요한 물건</dt><dd>{t.item?<><b><ItemPic name={t.item} size={20} /> {t.item}</b> <i>({itemState(t.item)})</i></>:'없음 (맨손으로 조작)'}</dd>
        </dl>
        <ol className="note-steps">{t.steps.map((s,k)=><li key={k}>{s}</li>)}</ol>
      </>
      caption=t.item?`${t.item}: ${t.itemUse} 노란색 '${SUPPLY_NAME}'는 위험 설비에서 몇 걸음 떨어진 바닥에 있습니다.`:`'${t.target}'를 직접 조작합니다. 순서가 틀리면 감점됩니다.`
    }else{
      body=<>
        <h3>{t.done?'✓ ':''}{t.label}</h3>
        <dl className="note-facts"><dt>누구에게</dt><dd>{t.kind==='foreman'?'작업반장 (노란 안전모)':'위험 설비 앞의 작업자'}</dd><dt>필요한 물건</dt><dd>없음</dd></dl>
        <ol className="note-steps"><li>{t.kind==='foreman'?'작업반장':'작업자'}에게 가까이 다가가세요.</li><li>E 키를 눌러 대화를 여세요.</li><li>대화 창에서 "{t.kind==='foreman'?'최종 확인 요청':t.label}" 버튼을 누르세요.</li></ol>
      </>
      caption=t.kind==='foreman'?'설비 조치를 모두 마친 뒤 마지막으로 요청합니다.':'말로 요청하는 조치입니다. 설비를 만지기 전에 먼저 해야 합니다.'
    }
  }else if(cur.id==='talk'){
    body=<><h3>작업자와의 대화</h3>{dialogue.length?dialogue.map(c=><div key={c.id} className="note-quote"><b>{c.title}</b><p>{c.text}</p></div>):<p className="note-empty">아직 대화하지 않았습니다. 작업자에게 다가가 E 키를 누르면 대화 내용이 여기에 적힙니다.</p>}</>
    caption=`대화 ${dialogue.length}건 기록`
  }else if(cur.id==='record'){
    body=<><h3>점검표에서 확인한 이상 사항</h3>{recordChecklist(sc,round).map(row=><div key={row.id} className="note-quote"><small>{row.part} · {row.status}</small><p>{row.label}</p></div>)}</>
    caption='현장의 점검표(기록)를 클릭해 확인한 내용입니다.'
  }else{
    body=<><h3>순서와 해결 도움말</h3>{data.help.slice(0,inv.helpLevel??0).map((h,k)=><p key={k}>{k+1}. {h}</p>)}
      <button className="note-help" onClick={onHelp} disabled={(inv.helpLevel??0)>=3}>도움말 {Math.min(3,(inv.helpLevel??0)+1)}단계 보기</button></>
    caption='도움말을 열어도 감점되지 않지만 기록에 남습니다.'
  }
  return <div className="notebook-backdrop" onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
    <section className="work-notebook" role="dialog" aria-modal="true" aria-labelledby="notebook-title" ref={ref} tabIndex={-1} onKeyDown={e=>{
      if(e.key==='ArrowLeft'){e.preventDefault();go(-1)}else if(e.key==='ArrowRight'){e.preventDefault();go(1)}
      else if(e.key==='Tab'){
        const items=[...ref.current.querySelectorAll('button:not(:disabled)')],first=items[0],last=items.at(-1)
        if(e.shiftKey&&(document.activeElement===first||document.activeElement===ref.current)){e.preventDefault();last?.focus()}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}
      }
    }}>
      <button className="book-esc" onClick={onClose} aria-label="닫기">X<small>ESC</small></button>
      <button className="book-arrow prev" onClick={()=>go(-1)} aria-label="이전 쪽">‹</button>
      <button className="book-arrow next" onClick={()=>go(1)} aria-label="다음 쪽">›</button>
      <div className="book-page book-left">
        <h2 id="notebook-title">작업 수첩<small>{sc.title}</small></h2>
        <nav className="book-tabs">{tabs.map(t=><button key={t.id} className={`${t.id===cur.id?'on':''}${t.done?' done':''}`} aria-current={t.id===cur.id} onClick={()=>setTab(t.id)}>
          {t.done?'✓ ':''}{t.label}{t.alert&&<span className="book-badge" title="지금 할 일">!</span>}
        </button>)}</nav>
      </div>
      <div className="book-page book-right">
        <div className="note-paper">{body}</div>
        <div className="note-caption"><span>조치 설명</span><p>{caption}</p></div>
      </div>
    </section>
  </div>
}
