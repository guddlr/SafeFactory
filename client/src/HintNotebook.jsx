import {useEffect,useRef} from 'react'
import {hintsFor,recordChecklist} from './scenarioHints.js'

// 힌트 보기: 작업자와 나눈 대화 + 해야 할 조치를 게임에서 어떻게 조작하는지 (todoList.js)
export default function HintNotebook({sc,round,todo=[],onClose,onHelp}){
  const ref=useRef(),data=hintsFor(sc),inv=round.investigation??{}
  const seen=data.clues.filter(c=>inv.seen?.[c.id])
  const dialogue=seen.filter(c=>c.kind==='dialogue'),hasRecord=seen.some(c=>c.kind!=='dialogue')
  useEffect(()=>{
    const before=document.activeElement
    ref.current?.focus()
    return()=>{if(before?.isConnected)before.focus()}
  },[])
  return <div className="notebook-backdrop" onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
    <section className="hint-notebook" role="dialog" aria-modal="true" aria-labelledby="notebook-title" ref={ref} tabIndex={-1} onKeyDown={e=>{
      if(e.key==='Tab'){
        const items=[...ref.current.querySelectorAll('button:not(:disabled),[tabindex="0"]')],first=items[0],last=items.at(-1)
        if(e.shiftKey&&(document.activeElement===first||document.activeElement===ref.current)){e.preventDefault();last?.focus()}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}
      }
    }}>
      <header><div><small>{sc.title}</small><h2 id="notebook-title">힌트 보기 <span>대화 {dialogue.length}건 · 점검표 {hasRecord?1:0}건</span></h2></div><button onClick={onClose}>닫기 · H / Esc</button></header>
      <div className="notebook-content">
        <section className="notebook-howto"><h3>조치 방법 · 이렇게 조작하세요</h3><ol>{todo.map(t=><li key={t.id} className={t.done?'done':''}><b>{t.done?'✓ ':''}{t.label}</b><br/>{t.how}</li>)}</ol></section>
        <h3>작업자와의 대화</h3>
        {!dialogue.length&&<p className="notebook-empty">아직 작업자와 대화하지 않았습니다. 작업자에게 다가가 E키를 누르면 대화 내용이 여기에 모입니다.</p>}
        {dialogue.map(c=><article key={c.id}><small>작업자 대화</small><h3>{c.title}</h3><p>{c.text}</p></article>)}
        {hasRecord&&<section className="notebook-findings"><h3>점검표에서 확인한 이상 사항</h3>{recordChecklist(sc,round).map(row=><article key={row.id}><small>{row.part} · {row.status}</small><p>{row.label}</p></article>)}</section>}
        <section className="notebook-help"><h3>순서와 해결 도움말</h3><button onClick={onHelp} disabled={(inv.helpLevel??0)>=3}>도움말 {Math.min(3,(inv.helpLevel??0)+1)}단계 보기</button>{data.help.slice(0,inv.helpLevel??0).map((h,i)=><p key={i}>{i+1}. {h}</p>)}</section>
      </div>
    </section>
  </div>
}
