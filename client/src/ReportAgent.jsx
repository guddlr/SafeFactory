import { useEffect, useRef, useState } from 'react'
import { REPORT_FIELDS, createDemo, createDraft, generateReport, loadReport, readHandoff } from './reportAgent.js'
import './typography.css'
import './report.css'

// report.html (새 탭) — 보고서 작성 에이전트 페이지.
// 1) 게임이 넘긴 기록으로 에이전트가 초안 작성 → 2) 실제 제출용 보고서(A4 4쪽)를 한 쪽씩 넘기며 작성
// → 3) [생성] 시 에이전트가 검토 의견을 붙여 최종 보고서 완성 → 인쇄 / PDF 저장 (화면의 쪽 = PDF 의 쪽)
// 주소에 ?id= 가 붙어 있어 새로고침해도 같은 보고서를 다시 불러온다.
const PAGES = ['점검 개요 · 조치 기록', '집중 검토 사례', '작성자 의견', '검토 의견']
const DEMO = new URLSearchParams(location.search).get('demo') === '1' // 관리자 테스트 모드
const PAGE_W = 794, PAGE_H = 1123 // A4 (96dpi)

export default function ReportAgentPage() {
  const [draft, setDraft] = useState(null)
  const [final, setFinal] = useState(null)
  const [answers, setAnswers] = useState({ feeling: '', reason: '', future: '', author: '' })
  const [editing, setEditing] = useState(true)
  const [page, setPage] = useState(() => Math.max(0, Math.min(3, (Number(new URLSearchParams(location.search).get('page')) || 1) - 1)))
  const [turn, setTurn] = useState('next')
  const [status, setStatus] = useState('보고서 에이전트가 10개 현장의 기록을 정리하고 있어요…')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const scale = useFitScale()
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const id = new URLSearchParams(location.search).get('id')
    const load = id
      ? loadReport(id).then((r) => {
          setDraft(r.draft)
          if (r.answers) setAnswers((a) => ({ ...a, ...r.answers }))
          if (r.final) { setFinal(r.final); setEditing(false) }
        })
      : (() => {
          const cases = DEMO ? null : readHandoff()
          if (!DEMO && !cases?.length) return Promise.reject(new Error('게임 기록을 찾지 못했습니다. 게임의 최종 결과 화면에서 [보고서 작성]을 눌러 주세요.'))
          return (DEMO ? createDemo() : createDraft(cases)).then((d) => {
            setDraft(d)
            history.replaceState(null, '', '?id=' + d.reportId + (DEMO ? '&demo=1' : ''))
          })
        })()
    load.catch((e) => setStatus(e.message))
  }, [])

  const go = (n) => {
    const next = Math.max(0, Math.min(PAGES.length - 1, n))
    if (next === page) return
    setTurn(next > page ? 'next' : 'prev'); setPage(next)
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('textarea,input')) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') go(page + 1)
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(page - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  async function generate() {
    if (busy || !draft) return
    setBusy(true); setError('')
    try {
      const r = await generateReport(draft.reportId, answers)
      setFinal(r.final); setEditing(false); go(PAGES.length - 1)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const doc = editing || !final ? { ...draft, review: null, author: answers.author, writtenAt: today() } : final
  return (
    <div className="report-page">
      <nav className="report-toolbar no-print">
        <div><b>보고서 작성 에이전트{DEMO && <span className="report-demo">관리자 테스트 · 가상 플레이 기록</span>}</b><small>슬기로운 현장생활 · AI 기반 안전교육</small></div>
        {DEMO && <a className="report-btn" href="/report.html?demo=1">새 가상 기록으로 다시</a>}
        {draft && (editing
          ? <button className="report-btn primary" disabled={busy} onClick={generate}>{busy ? '에이전트가 검토 의견을 쓰는 중…' : '생성'}</button>
          : <>
              <button className="report-btn" onClick={() => { setEditing(true); go(2) }}>다시 수정</button>
              <button className="report-btn primary" onClick={() => window.print()}>인쇄 / PDF 저장</button>
            </>)}
      </nav>
      {error && <p className="report-error no-print" role="alert">{error}</p>}
      {!draft ? <p className="report-status" role="status">{status}</p> : <>
        <ol className="report-tabs no-print" aria-label="보고서 쪽">
          {PAGES.map((t, i) => <li key={t}><button aria-current={i === page ? 'page' : undefined} onClick={() => go(i)}>
            <span>{i + 1}</span>{t}{i === 2 && editing && <i className={REPORT_FIELDS.every((f) => answers[f.id].trim()) ? 'done' : ''} />}
          </button></li>)}
        </ol>
        <div className="report-stage">
          <button className="report-turn no-print" aria-label="이전 쪽" disabled={page === 0} onClick={() => go(page - 1)}>‹</button>
          <div className="report-frame" style={{ width: PAGE_W * scale, height: PAGE_H * scale }}>
            <ReportSheet doc={doc} editing={editing} answers={answers} busy={busy} page={page} turn={turn} scale={scale}
              onChange={(k, v) => setAnswers((a) => ({ ...a, [k]: v }))} />
          </div>
          <button className="report-turn no-print" aria-label="다음 쪽" disabled={page === PAGES.length - 1} onClick={() => go(page + 1)}>›</button>
        </div>
        <p className="report-pager no-print">{page + 1} / {PAGES.length}쪽 · ← → 키로 넘길 수 있어요</p>
      </>}
    </div>
  )
}

// 화면 높이에 맞춰 A4 한 쪽이 통째로 보이게 줄인다(너무 작아지지는 않게).
function useFitScale() {
  const calc = () => Math.max(0.55, Math.min(1, (innerHeight - 190) / PAGE_H, (innerWidth - 120) / PAGE_W))
  const [s, setS] = useState(calc)
  useEffect(() => {
    const on = () => setS(calc())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return s
}

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function dotted(date) {
  const [y, m, d] = (date ?? today()).split('-')
  return `${y}. ${Number(m)}. ${Number(d)}.`
}

// 화면과 인쇄(PDF)가 같은 양식. 화면에서는 현재 쪽만 보이고, 인쇄하면 4쪽이 모두 나온다.
function ReportSheet({ doc, editing, answers, busy, page, turn, scale, onChange }) {
  const author = (editing ? answers.author : doc.author) || ''
  const text = editing ? answers : doc.answers
  const pages = [
    <>
      <header className="sheet-head">
        <h1>현장 안전점검 결과 보고서</h1>
        <table className="sheet-approval">
          <tbody>
            <tr><th rowSpan={2}>결<br />재</th><th>작성</th><th>검토</th></tr>
            <tr><td>{author || ' '}</td><td>{doc.review ? 'AI 에이전트' : ' '}</td></tr>
          </tbody>
        </table>
      </header>
      <table className="sheet-info">
        <tbody>
          <tr><th>교육 과정</th><td>슬기로운 현장생활 · 현장 안전점검 이수 과정</td><th>작성일</th><td>{dotted(doc.writtenAt)}</td></tr>
          <tr>
            <th>작성자</th>
            <td>{editing
              ? <input className="sheet-input" maxLength={40} placeholder="이름" value={answers.author} readOnly={busy} onChange={(e) => onChange('author', e.target.value)} />
              : doc.author || '-'}</td>
            <th>점검 결과</th>
            <td><b>{doc.total} / {doc.max}점</b> · {doc.passed ? '이수' : '미이수'}</td>
          </tr>
        </tbody>
      </table>
      <section>
        <h2>Ⅰ. 점검 개요</h2>
        <p>{doc.overview}</p>
      </section>
      <section>
        <h2>Ⅱ. 현장별 조치 기록</h2>
        <table className="sheet-table">
          <thead><tr><th>번호</th><th>점검 현장</th><th>재해 유형</th><th>점수</th><th>조치 내용</th></tr></thead>
          <tbody>{doc.cases.map((c, i) => <tr key={c.scenario}>
            <td className="c">{i + 1}</td>
            <td>{c.title}{c.sif && <sup title="사망사고급 위험">※</sup>}</td>
            <td className="c">{c.type}</td>
            <td className="c">{c.solved ? c.score : '포기'}</td>
            <td>{c.summary}</td>
          </tr>)}</tbody>
        </table>
        <p className="sheet-note">※ 사망사고로 이어질 수 있는 위험 현장</p>
      </section>
    </>,
    <section>
      <h2>Ⅲ. 집중 검토 사례 <small>AI 보고서 에이전트 선정</small></h2>
      <p className="sheet-lead">점검 기록에서 실수·포기·힌트 요청이 있었던 현장을 다시 돌아볼 사례로 골랐습니다.</p>
      <ol className="sheet-focus">
        {doc.focus.map((f) => <li key={f.scenario}>
          <b>{f.title}</b>
          <p>{f.why}</p>
          <p className="sheet-sub">○ 위험 상황: {f.hazard}<br />○ 올바른 조치: {f.correct}{f.law?.length ? <><br />○ 관련 법령: {f.law.join(', ')}</> : null}</p>
        </li>)}
      </ol>
    </section>,
    <section>
      <h2>Ⅳ. 작성자 의견</h2>
      {REPORT_FIELDS.map((f, i) => <div className="sheet-opinion" key={f.id}>
        <h3>{i + 1}. {f.label}</h3>
        {editing
          ? <textarea className="sheet-textarea" maxLength={2000} aria-label={f.label} value={answers[f.id]}
              placeholder={doc.guide?.[f.id]} readOnly={busy} onChange={(e) => onChange(f.id, e.target.value)} />
          : <p className="sheet-written">{text[f.id] || '(작성하지 않음)'}</p>}
      </div>)}
    </section>,
    <>
      <section>
        <h2>Ⅴ. 검토 의견 <small>AI 보고서 에이전트</small></h2>
        {doc.review
          ? <p className="sheet-review">{doc.review}</p>
          : <p className="sheet-placeholder">[생성]을 누르면 에이전트가 점검 기록과 작성자 의견을 검토해 이곳에 의견을 씁니다.</p>}
      </section>
      <footer className="sheet-foot">
        <p>위와 같이 현장 안전점검 결과를 보고합니다.</p>
        <p>{dotted(doc.writtenAt)}</p>
        <p>작성자 <span className="sheet-sign">{author}</span> (인)</p>
      </footer>
    </>,
  ]
  return (
    <div className="report-sheets" style={{ transform: `scale(${scale})` }}>
      {pages.map((content, i) => (
        <article key={i} className={'report-sheet' + (i === page ? ' current ' + turn : '')} aria-hidden={i !== page}>
          {content}
          <div className="sheet-folio">- {i + 1} / {pages.length} -</div>
        </article>
      ))}
    </div>
  )
}
