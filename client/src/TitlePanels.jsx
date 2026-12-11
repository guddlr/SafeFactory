import { useState } from 'react'

// 메인화면 오른쪽에 뜨는 패널. 배경 영상과 왼쪽 메뉴는 그대로 둔다.
function Panel({ tag, title, lead, onClose, children }) {
  return <aside className="title-panel" aria-label={title}>
    <button className="title-panel-close" onClick={onClose} aria-label="닫기">✕</button>
    <span className="title-panel-tag">{tag}</span>
    <h2>{title}</h2>
    <p className="title-panel-lead">{lead}</p>
    {children}
  </aside>
}

// 사고 유형별 연습: 유형을 누르면 그 자리에서 실제 사례가 펼쳐진다.
export function PracticePanel({ types, scenarios, onCase, onExam, onClose }) {
  const [open, setOpen] = useState(types[0]?.id)
  const byId = Object.fromEntries(scenarios.map(s => [s.id, s]))
  return <Panel tag="PRACTICE" title="사고 유형별 연습" lead="유형을 고르면 실제 사고사례가 아래로 펼쳐집니다." onClose={onClose}>
    <div className="title-panel-list">
      {types.map((t, i) => {
        const isOpen = open === t.id
        return <section key={t.id} className={`practice-type${isOpen ? ' open' : ''}`}>
          <button className="practice-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : t.id)} disabled={!t.cases.length}>
            <span className="practice-no">{String(i + 1).padStart(2, '0')}</span>
            <span className="practice-name"><b>{t.label}</b><small>{t.desc}</small></span>
            <span className="practice-count">사례 {t.cases.length}건 {isOpen ? '⌃' : '⌄'}</span>
          </button>
          {isOpen && <div className="practice-cases">
            {t.cases.map(c => <button key={c.id ?? c.scenario} onClick={() => onCase(t, c)}>
              <span>{c.title}<small>{byId[c.scenario]?.title}</small></span><span className="go">시작 →</span>
            </button>)}
          </div>}
        </section>
      })}
    </div>
    <button className="title-panel-exam" onClick={onExam}><span>전체 이수 시험 · 10개 구역</span><span>시작 →</span></button>
  </Panel>
}

// 관리자 화면: 24개 사례를 검색하고 영상이나 현장으로 바로 들어간다.
export function AdminPanel({ types, scenarios, onOpen, onClose }) {
  const [query, setQuery] = useState(''), [filter, setFilter] = useState('all')
  const byId = Object.fromEntries(scenarios.map(s => [s.id, s]))
  const q = query.trim().toLowerCase()
  const rows = types.filter(t => filter === 'all' || filter === t.id)
    .flatMap(t => t.cases.map(c => ({ t, c, s: byId[c.scenario] })))
    .filter(({ c, s }) => `${c.scenario} ${c.title} ${s?.title}`.toLowerCase().includes(q))
  const total = types.reduce((n, t) => n + t.cases.length, 0)
  return <Panel tag="ADMIN" title="시나리오 직접 선택" lead={`${types.length}개 유형 · ${total}개 사례의 영상과 현장을 확인합니다.`} onClose={onClose}>
    <input className="admin-search" aria-label="시나리오 검색" placeholder="장면 번호·작업·사례 검색" value={query} onChange={e => setQuery(e.target.value)} />
    <div className="admin-chips" role="group" aria-label="사고 유형 필터">
      {[{ id: 'all', label: '전체' }, ...types].map(t =>
        <button key={t.id} className={filter === t.id ? 'on' : ''} aria-pressed={filter === t.id} onClick={() => setFilter(t.id)}>{t.label}</button>)}
    </div>
    <div className="title-panel-list admin-list">
      {rows.map(({ t, c, s }) => <div key={c.scenario} className="admin-row">
        <span className="admin-row-id">{c.scenario.toUpperCase()}</span>
        <span className="admin-row-name">{s?.title}<small>{c.title}</small></span>
        <button onClick={() => onOpen(t, c, 'video')}>▶ 영상</button>
        <button className="primary" onClick={() => onOpen(t, c, 'field')}>현장 →</button>
      </div>)}
      {!rows.length && <p className="title-panel-lead">검색 결과가 없습니다.</p>}
    </div>
  </Panel>
}
