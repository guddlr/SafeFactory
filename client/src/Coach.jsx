import { useEffect, useRef, useState } from 'react'
import { hintsFor } from './scenarioHints.js'
import REASONS from '../../shared/action_reasons.json'
import './coach.css'

async function post(path, body) {
  const res = await fetch('/api/coach/' + path, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
    signal:AbortSignal.timeout(45000),
  })
  const data = await res.json().catch(()=>null)
  if (!res.ok) throw new Error(typeof data?.detail==='string' ? data.detail : '코치 서버에 연결할 수 없습니다.')
  return data
}

export function CoachChat({sc,target,tasks,tracker,history,onDelivered,onClose}) {
  const [question,setQuestion]=useState('')
  const [waiting,setWaiting]=useState(false)
  const [error,setError]=useState('')
  const pending=useRef(null)
  const locked=useRef(false)
  const end=useRef(null)
  const dialog=useRef(null)
  useEffect(()=>{
    const el=dialog.current
    el.showModal()
    return ()=>el.close()
  },[])
  useEffect(()=>{end.current?.scrollIntoView({block:'nearest'})},[history.length,waiting])
  async function submit(e) {
    e.preventDefault()
    if(locked.current || !question.trim())return
    locked.current=true;setWaiting(true);setError('')
    try {
      const ids=await tracker?.flush()
      const text=question.trim()
      if(!pending.current || pending.current.question!==text){
        pending.current={question:text,target,requestId:crypto.randomUUID(),
          instructions:Object.fromEntries(tasks.map(({id,label,how})=>[id,{label,how}]))}
      }
      const req=pending.current
      if(!ids)throw new Error('플레이 세션에 연결되지 않아 질문을 보낼 수 없어요. 점수는 차감되지 않았어요.')
      await post(ids.attemptId+'/hints',req)
      const receipt=await post(ids.attemptId+'/hints/'+req.requestId+'/receive')
      onDelivered(receipt);pending.current=null;setQuestion('')
    } catch(err){setError(err.message)}
    finally{locked.current=false;setWaiting(false)}
  }
  // Q: 대화창 열기와 같은 키로 닫기. 입력창에 글자를 치는 중(ㅂ/q)에는 닫지 않는다.
  function closeKey(e){
    if(e.code!=='KeyQ'||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.nativeEvent.isComposing)return
    if(e.target.closest('input,textarea,select,[contenteditable="true"]'))return
    e.preventDefault();e.stopPropagation()
    if(!waiting)onClose()
  }
  return <dialog ref={dialog} className="pod-chat" aria-labelledby="pod-title" onKeyDown={closeKey} onCancel={e=>{e.preventDefault();if(!waiting)onClose()}}>
    <section className="pod-conversation"><header>
      <span className="pod-avatar" aria-hidden="true"><i/><i/></span>
      <div><h2 id="pod-title">안전 도우미 포드</h2><small>{sc.title} · 힌트 대화 · 닫기 Q / Esc</small></div>
      <button type="button" className="pod-close" aria-label="힌트 대화 닫기" title="닫기 (Q · Esc)" disabled={waiting} onClick={onClose}>✕</button>
    </header>
    <span className="pod-cost">답변 1건 −1점</span>
    <div className="pod-history" role="log" aria-label="힌트 대화 내용">
      {!history.length&&<p className="pod-bubble">어떤 점이 궁금하세요? 현장에서 살펴볼 단서를 함께 찾아봐요.</p>}
      {history.map(h=><div className="pod-exchange" key={h.request}>
        <p className="pod-bubble mine"><b>나</b>{h.question}</p>
        <p className="pod-bubble"><b>포드</b>{h.answer}<small>{h.basis.join(' · ')} · −1점</small></p>
      </div>)}
      {waiting&&<><p className="pod-bubble mine"><b>나</b>{question.trim()}</p><p className="pod-bubble">현장 기록을 확인하고 있어요…</p></>}
      <div ref={end}/></div></section>
    <form onSubmit={submit}>
      <div className="pod-suggestions">{['어디를 먼저 확인할까?', '작업자에게 뭘 물어볼까?', (sc.hazard.name || '현장')+'의 위험한 부분은?'].map(prompt=>
        <button key={prompt} type="button" disabled={waiting} onClick={()=>{setQuestion(prompt);dialog.current.querySelector('input').focus()}}>{prompt}</button>
      )}</div>
      <div className="pod-compose"><input id="pod-input" aria-label={target+'에 대한 질문'} maxLength={500} placeholder={target+'에 대해 궁금한 점을 입력하세요'} value={question} readOnly={waiting} onChange={e=>setQuestion(e.target.value)}
        onKeyDown={e=>{
          if(e.key==='Enter'&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229){
            e.preventDefault()
            e.currentTarget.form.requestSubmit()
          }
        }}/>
      <button className="pod-primary" disabled={waiting||!question.trim()}>전송</button></div>
      {error&&<p role="alert">{error}</p>}
    </form>
  </dialog>
}

const WRONG_FLASH_MS=2000

// 선택지 순서 섞기. changed=true 이면 이전 순서와 다르게 섞는다.
function shuffle(list, changed=false) {
  for(let tries=0;tries<10;tries++){
    const out=[...list]
    for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]]}
    if(!changed||out.length<2||out.some((v,k)=>v!==list[k]))return out
  }
  return [...list].reverse()
}

function localReason(sc, event) {
  const entry=REASONS[event.topic]
  const {options,correct}=entry[sc.id]??entry.default
  return {question:'이 조치를 한 이유는 무엇인가요?',options,choice:null,wrongChoices:[],penalty:0,local:true,right:options[correct]}
}

export function ActionReason({sc,event,tracker,onPenalty,onDone}) {
  const dialog=useRef(null)
  const locked=useRef(false)
  const request=useRef(null)
  const [quiz,setQuiz]=useState(null)
  const [error,setError]=useState('')
  const [saving,setSaving]=useState(false)
  const [retry,setRetry]=useState(0)
  // 오답 표시는 잠깐만(flash) 보여 주고, 지운 뒤 선택지 순서를 섞어 처음부터 다시 고르게 한다.
  const [order,setOrder]=useState(null)
  const [flash,setFlash]=useState(null)
  const flashTimer=useRef(null)
  useEffect(()=>()=>clearTimeout(flashTimer.current),[])
  useEffect(()=>{
    if(quiz&&!order)setOrder(shuffle(quiz.options.map((_,i)=>i)))
  },[quiz,order])
  useEffect(()=>{
    const el=dialog.current
    el.showModal()
    return ()=>el.close()
  },[])
  useEffect(()=>{
    let active=true
    async function load(){
      const ack=await (retry && event.ack.retry ? event.ack.retry() : event.ack)
      const ids=tracker?.ids()
      if(!ids)return localReason(sc,event)
      if(!ack.reasonSeq)throw new Error(ack.message??'조치 기록을 확인할 수 없습니다.')
      const path=ids.attemptId+'/reasons/'+ack.reasonSeq
      return {...await post(path),path}
    }
    // StrictMode remounts effects. Reuse the question request for this action.
    if(request.current?.event!==event || request.current.retry!==retry){
      request.current={event,retry,promise:load()}
    }
    request.current.promise.then(q=>{if(active)setQuiz(q)}).catch(e=>{if(active)setError(e.message)})
    return ()=>{active=false}
  },[sc,event,tracker,retry])
  useEffect(()=>{
    if(quiz)onPenalty(quiz.penalty)
  },[quiz,onPenalty])
  async function choose(i){
    if(locked.current||quiz.correct||flash!=null)return
    locked.current=true;setSaving(true);setError('')
    try{
      let reply
      if(quiz.local){
        const correct=quiz.options[i]===quiz.right
        const wrongChoices=correct||quiz.wrongChoices.includes(i)?quiz.wrongChoices:[...quiz.wrongChoices,i]
        reply={choice:i,correct,feedback:correct?quiz.right:null,wrongChoices,penalty:wrongChoices.length,at:Date.now()/1000}
      }else{
        reply=await post(quiz.path+'/choice',{choice:i})
      }
      const next={...quiz,...reply}
      setQuiz(next)
      if(!next.correct){
        setFlash(i)
        flashTimer.current=setTimeout(()=>{setFlash(null);setOrder(o=>shuffle(o,true))},WRONG_FLASH_MS)
      }
    }catch(e){
      setError(e.message)
      if(quiz.path){
        const saved=await post(quiz.path).catch(()=>null)
        if(saved?.choice!=null){setQuiz({...quiz,...saved});setError('')}
      }
    }
    finally{locked.current=false;setSaving(false)}
  }
  return <dialog ref={dialog} className="reason-dialog" aria-labelledby="reason-title" onCancel={e=>e.preventDefault()}>
    <small>{sc.title} · 조치 이유 확인</small><h2 id="reason-title">{event.label}</h2>
    <p>이 조치를 한 이유를 하나 선택하세요. 오답은 1점 감점됩니다.</p>
    {!quiz&&!error&&<p role="status">선택지를 준비하고 있어요…</p>}
    {quiz&&order?.map(i=>{
      const text=quiz.options[i]
      // 정답은 초록 테두리+O로 남기고, 오답은 잠깐 빨간 테두리+✕만 보여 준다.
      const mark=quiz.correct&&quiz.choice===i?'right':flash===i?'wrong':''
      return <button key={i} className={mark?'reason-'+mark:undefined} disabled={saving||quiz.correct||flash!=null} onClick={()=>choose(i)}>
        {mark&&<span className="reason-mark" aria-label={mark==='right'?'정답':'오답'}>{mark==='right'?'':'✕'}</span>}{text}</button>})}
    {error&&<p role="alert">{error}</p>}
    {!quiz&&error&&<button onClick={()=>{setError('');setRetry(r=>r+1)}}>다시 불러오기</button>}
    {quiz?.correct===false&&<p role="status" className={flash!=null?'reason-wrong-note':undefined}>{flash!=null
      ?<><b>오답입니다.</b> 다시 선택해주세요.</>
      :<>다시 선택해주세요.</>} 이 문항 누적 −{quiz.penalty}점</p>}
    {quiz?.correct&&<><p role="status"><b>정답입니다.</b> {quiz.feedback}</p>
      <button onClick={()=>onDone({seq:quiz.seq,label:event.label,question:quiz.question,options:quiz.options,
        choice:quiz.choice,correct:quiz.correct,wrongChoices:quiz.wrongChoices,penalty:quiz.penalty,at:quiz.at})}>계속하기</button></>}
  </dialog>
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
  return <section className="pod-review" aria-live="polite"><b>현장 안전 도우미 포드의 이해 확인 · 감점 없음</b>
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
    ...(r.reasons??[]).map(q=>({t:q.at*1000,text:q.label+' · '+q.options[q.choice]+' · '+(q.correct?'정답':'오답')+(q.penalty?' (−'+q.penalty+'점)':'')})),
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
  return <section><h3>현장 안전 도우미 포드의 종합 보고서</h3>
    {text?Object.entries({independent:'혼자 해낸 판단',correction:'실수와 수정',assisted:'도움을 받은 지점',repeated:'다시 생각해 보기'}).map(([key,label])=>
      key==='repeated'&&/^없음[.。]?$/.test(text[key].trim())?null:<p key={key}><b>{label}</b><br/>{text[key]}</p>):
      <p role="status">{error||'포드가 상황별 기록을 비교하고 있어요…'} {error&&results.every(r=>r.sessionId)&&<button onClick={()=>setRetry(n=>n+1)}>다시 요청</button>}</p>}
    {results.map(r=><CoachTimeline key={r.attemptId} r={r}/>)}
  </section>
}
