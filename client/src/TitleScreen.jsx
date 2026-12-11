import { useEffect, useState } from 'react'
import { useQuality, setQuality } from './quality.js'
import TitleBackdrop from './TitleBackdrop.jsx'
import { AdminPanel, PracticePanel } from './TitlePanels.jsx'
import './titleScreen.css'

const historyKey = 'sf-inspection-history'
function readHistory() {
  try {
    const records = JSON.parse(localStorage.getItem(historyKey))
    return Array.isArray(records) ? records : []
  } catch { return [] }
}

export function rememberInspection({ attemptId, title, score }) {
  const records = readHistory().filter(record => record.attemptId !== attemptId)
  try { localStorage.setItem(historyKey, JSON.stringify([{ attemptId, title, score }, ...records])) } catch { /* Storage may be unavailable. */ }
}

export default function TitleScreen({ onStart, sound, onSound, panel, onPanel, types, scenarios, onCase, onAdminCase }) {
  // 연습·관리자 패널은 설정 메뉴에서 연다. 패널이 열린 채로 돌아오면 설정 메뉴를 보여 준다.
  const [page, setPage] = useState(panel ? 'settings' : 'main')
  useEffect(() => {
    if (!panel) return
    const onKey = e => { if (e.key === 'Escape') onPanel(null) }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [panel, onPanel])
  const quality = useQuality()
  const entries = readHistory()
  return <main className="factory-title">
    <TitleBackdrop />
    <section className="title-content">
      {page === 'main' ? <>
        <h1>슬기로운<br/>현장생활</h1>
        <nav aria-label="시작 메뉴">
          <button onClick={onStart}>점검 시작하기</button>
          <button onClick={() => setPage('history')}>내 점검 기록</button>
          <button onClick={() => setPage('settings')}>설정</button>
        </nav>
        <p className="title-fullscreen-hint">Alt + Enter로 전체화면 / 창 모드 전환</p>
      </> : <>
        <h2>{page === 'settings' ? '설정' : '내 점검 기록'}</h2>
        {page === 'settings' ? <div className="title-options">
          <button onClick={onSound} aria-pressed={sound}>현장 소리 · {sound ? '켜짐' : '꺼짐'}</button>
          <button onClick={() => setQuality(quality === 'high' ? 'low' : 'high')}>그래픽 · {quality === 'high' ? '고품질' : '저사양'}</button>
          <button className={panel === 'practice' ? 'on' : ''} aria-expanded={panel === 'practice'} onClick={() => onPanel(panel === 'practice' ? null : 'practice')}>사고 유형별 연습</button>
          <button className={panel === 'admin' ? 'on' : ''} aria-expanded={panel === 'admin'} onClick={() => onPanel(panel === 'admin' ? null : 'admin')}>관리자 화면</button>
        </div> : entries.length ? <ol>{entries.map(r => <li key={r.attemptId}>{r.title} · {r.score}점</li>)}</ol> : <p>점검을 마치면 이곳에 기록됩니다.</p>}
        <button className="title-back" onClick={() => { onPanel(null); setPage('main') }}>← 시작 화면</button>
      </>}
    </section>
    {panel === 'practice' && <PracticePanel types={types} scenarios={scenarios} onCase={onCase} onExam={onStart} onClose={() => onPanel(null)} />}
    {panel === 'admin' && <AdminPanel types={types} scenarios={scenarios} onOpen={onAdminCase} onClose={() => onPanel(null)} />}
  </main>
}
