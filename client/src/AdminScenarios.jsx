import {useState} from 'react'
export default function AdminScenarios({types,scenarios,onOpen,onClose}){
 const [query,setQuery]=useState(''),[filter,setFilter]=useState('all')
 const byId=Object.fromEntries(scenarios.map(s=>[s.id,s]))
 const groups=types.filter(t=>filter==='all'||filter===t.id).map(t=>({...t,cases:t.cases.filter(c=>`${c.scenario} ${c.title} ${byId[c.scenario].title}`.toLowerCase().includes(query.trim().toLowerCase()))}))
 return <div className="admin-overlay"><main className="admin-panel" aria-label="관리자 시나리오 선택">
  <header className="admin-header"><div><span className="eyebrow">슬기로운 현장생활 · 관리자 체험</span><h1>시나리오 직접 선택</h1><p>6개 유형 · 24개 사례의 영상과 현장을 확인하세요.</p></div><div style={{display:'flex',gap:8}}><button className="primary-button" onClick={()=>window.open('/report.html?demo=1','_blank')}>보고서 에이전트 바로 확인</button><button className="secondary-button" onClick={onClose}>일반 체험으로</button></div></header>
  <div className="admin-filters"><input aria-label="시나리오 검색" placeholder="장면 번호·작업·사례 검색" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="사고 유형 필터" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">전체 유형</option>{types.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select><a className="secondary-button" href="./palette-preview.html" target="_blank" rel="noopener">게임 색상·글꼴 미리보기 ↗</a></div>
  {groups.map(t=>t.cases.length>0&&<section key={t.id} className="admin-category"><h2>{t.label}<small>{t.cases.length}개</small></h2><div className="admin-grid">{t.cases.map(c=><article key={c.scenario} className="admin-scenario" data-scenario={c.scenario}><span className="admin-id">{c.scenario.toUpperCase()}</span><h3>{byId[c.scenario].title}</h3><p>{c.title}</p><div><button className="secondary-button" onClick={()=>onOpen(t,c,'video')}>▶ 사고 영상</button><button className="primary-button" onClick={()=>onOpen(t,c,'field')}>현장 체험 →</button></div></article>)}</div></section>)}
  {!groups.some(t=>t.cases.length)&&<p className="admin-empty">검색 결과가 없습니다.</p>}
 </main></div>
}
