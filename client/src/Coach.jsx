import { useEffect, useRef, useState } from 'react'
import { hintsFor } from './scenarioHints.js'
import './coach.css'

async function post(path, body) {
  const res = await fetch('/api/coach/' + path, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
    signal:AbortSignal.timeout(30000),
  })
  const data = await res.json().catch(()=>null)
  if (!res.ok) throw new Error(typeof data?.detail==='string' ? data.detail : '코치 서버에 연결할 수 없습니다.')
  return data
}

export function CoachChat({sc,target,tracker,history,onDelivered,onClose}) {
  const [question,setQuestion]=useState('')
  const [waiting,setWaiting]=useState(false)
  const [error,setError]=useState('')
  const pending=useRef(null)
  const locked=useRef(false)
  const end=useRef(null)
  useEffect(()=>{end.current?.scrollIntoView({block:'nearest'})},[history.length,waiting])
  async function submit(e) {
    e.preventDefault()
    if(locked.current || !question.trim())return
    locked.current=true;setWaiting(true);setError('')
    try {
      const ids=await tracker?.flush()
      if(!ids)throw new Error('플레이 세션에 연결되지 않았습니다. 감점은 없습니다.')
      const text=question.trim()
      if(!pending.current || pending.current.question!==text){
        pending.current={question:text,target,requestId:crypto.randomUUID()}
      }
      const req=pending.current
      await post(ids.attemptId+'/hints',req)
      const receipt=await post(ids.attemptId+'/hints/'+req.requestId+'/receive')
      onDelivered(receipt);pending.current=null;setQuestion('')
    } catch(err){setError(err.message)}
    finally{locked.current=false;setWaiting(false)}
  }
  return <div className="pod-backdrop"><section role="dialog" aria-modal="true" aria-label="포드에게 질문" className="pod-chat" onKeyDown={e=>{
    if(e.key==='Escape'&&!waiting){e.stopPropagation();onClose()}
  }}>
    <header><div><small>{sc.title}</small><h2>포드에게 질문</h2></div><button disabled={waiting} onClick={onClose}>닫기</button></header>
    <div className="pod-history" aria-live="polite">{history.map(h=><section key={h.request}>
      <p><b>나</b> {h.question}</p><p><b>포드</b> {h.answer}</p><small>{h.basis.join(' · ')} · 힌트 −1점</small>
    </section>)}{waiting&&<p>포드가 현장 기록을 확인하고 있어요…</p>}<div ref={end}/></div>
    <form onSubmit={submit}><label htmlFor="pod-input">질문 대상 · {target}</label>
      <input id="pod-input" autoFocus maxLength={500} placeholder="지금 궁금한 점을 적으세요" value={question} disabled={waiting} onChange={e=>setQuestion(e.target.value)}/>
      <div><button type="button" disabled={waiting} onClick={()=>setQuestion('어디를 먼저 확인할까?')}>어디를 먼저 확인할까?</button>
      <button className="pod-primary" disabled={waiting||!question.trim()}>힌트 요청 (−1점)</button></div>
      {error&&<p role="alert">{error}</p>}
    </form>
  </section></div>
}

function localCheck(sc,result) {
  if(result.solved && !result.penalties && Object.keys(result.investigation?.seen??{}).length)return null
  const guide=hintsFor(sc)
  return {question:'이 현장에서 중요했던 판단은 무엇인가요?',options:[guide.deduction,'작업이 멈춰 보이면 현장 확인을 마쳐도 된다.'],local:true,choice:null}
}

export function CoachCheck({sc,result,onChecked}) {
  const [quiz,setQuiz]=useState(undefined)
  const [err,setErr]=useState('')
  const [busy,setBusy]=useState(false)
  const id=result.attemptId
  useEffect(()=>{
    let alive=true
    async function load(){
      let q
      try{q=result.sessionId?await post(id+'/check'):localCheck(sc,result)}
      catch{q=localCheck(sc,result)}
      if(alive){setQuiz(q);if(!q || q.choice!=null)onChecked(id,q)}
    }
    load()
    return ()=>{alive=false}
  },[id])
  async function choose(i){
    if(busy)return
    setBusy(true);setErr('')
    try{
      const q=quiz.local?{...quiz,choice:i,correct:i===0,feedback:hintsFor(sc).deduction}:await post(id+'/choice',{choice:i})
      setQuiz(q);onChecked(id,q)
    }catch(e){setErr(e.message)}finally{setBusy(false)}
  }
  if(quiz===null)return null
  return <section className="pod-review" aria-live="polite"><b>포드의 이해 확인 · 감점 없음</b>
    {quiz===undefined?<p>이번 상황의 기록을 확인 중입니다…</p>:<><p>{quiz.question}</p>
    {quiz.options.map((s,i)=><button key={i} disabled={busy||quiz.choice!=null} onClick={()=>choose(i)}>{quiz.choice===i?'✓ ':''}{s}</button>)}
    {quiz.choice!=null&&<p>{quiz.correct?'맞았어요. ':'다시 짚어볼게요. '}{quiz.feedback}</p>}</>}
    {err&&<p role="alert">{err}</p>}</section>
}

const verdict={ok:'조치 완료',order:'순서 오류',wrong:'잘못된 조치',dismissed:'위험 판단 오류',already:'이미 완료',neutral:'확인'}
export function CoachTimeline({r}){
  const entries=[
    ...Object.entries(r.investigation?.seen??{}).map(([id,t])=>({t,text:'단서 확인 · '+(r.clueLabels?.[id]??id)})),
    ...Object.entries(r.investigation?.checks??{}).map(([id,t])=>({t,text:'작업 요청 · '+({stop:'작업 중지',isolate:'격리',verify:'최종 확인'}[id]??id)})),
    ...r.log.map(e=>({t:e.t,text:(verdict[e.result]??e.result)+' · '+e.label+(e.penalty?' (−'+e.penalty+'점)':'')})),
    ...(r.hints??[]).map(h=>({t:h.at*1000,text:'힌트 −1점 · '+h.question+' → '+h.answer})),
  ].sort((a,b)=>a.t-b.t)
  return <details className="pod-review"><summary>{r.title} · {r.score}점 · 행동 기록</summary>
    <p>오조작 {r.log.filter(e=>e.penalty>0).length}회 · 힌트 {r.hints?.length??0}회{!r.solved?' · 포기로 0점':''}</p>
    <ol>{entries.map((e,i)=><li key={i}><small>{Math.max(0,Math.round((e.t-r.startedAt)/1000))}초</small> {e.text}</li>)}</ol>
    {r.coachCheck&&<p>이해 확인 · {r.coachCheck.question} → {r.coachCheck.options[r.coachCheck.choice]} · {r.coachCheck.correct?'정답':'다시 확인'}</p>}
  </details>
}

export function CoachReport({results}){
  const [text,setText]=useState(null),[error,setError]=useState(''),[retry,setRetry]=useState(0)
  useEffect(()=>{
    let alive=true
    if(results.some(r=>!r.sessionId)){setError('임시 판정된 상황이 있어 아래의 플레이 기록으로 복기합니다.');return}
    setError('')
    post('report',{attempts:results.map(r=>r.attemptId)}).then(data=>{if(alive)setText(data)})
      .catch(e=>{if(alive)setError(e.message)})
    return ()=>{alive=false}
  },[results,retry])
  return <section><h3>포드의 종합 보고서</h3>
    {text?Object.entries({independent:'혼자 해낸 판단',correction:'실수와 수정',assisted:'도움을 받은 지점',repeated:'다시 생각해 보기'}).map(([key,label])=>
      key==='repeated'&&/^없음[.。]?$/.test(text[key].trim())?null:<p key={key}><b>{label}</b><br/>{text[key]}</p>):
      <p role="status">{error||'포드가 상황별 기록을 비교하고 있어요…'} {error&&results.every(r=>r.sessionId)&&<button onClick={()=>setRetry(n=>n+1)}>다시 요청</button>}</p>}
    {results.map(r=><CoachTimeline key={r.attemptId} r={r}/>)}
  </section>
}
