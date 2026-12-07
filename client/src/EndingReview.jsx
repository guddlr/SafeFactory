import { useEffect, useState } from 'react'
import { reviewFacts } from './endingReview.js'
import reviewed from '../../shared/reviewed_cases.json'

export default function EndingReview({ sc, result }) {
  const fallback = reviewFacts(sc, result)
  const [response, setResponse] = useState(null)
  const [status, setStatus] = useState('loading')
  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 18000)
    fetch('/api/reviews', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({ attemptId: result.attemptId, scenarioId: sc.id, caseId: result.caseId, solved: result.solved, seconds: result.seconds, log: result.log.map(({ target, action }) => ({ target, action })),
        // 행동 API로 확정된 시도면 서버가 이 세션의 확정 엔딩을 읽는다 (sessions.py)
        ...(result.sessionId ? { sessionId: result.sessionId, ending: result.ending?.kind } : {}) }),
    }).then(async r => {
      if (!r.ok) throw new Error('review unavailable')
      const data = await r.json()
      if (typeof data.confirmed !== 'string' || typeof data.improvement !== 'string' || !['ai', 'fallback'].includes(data.mode)) throw new Error('invalid review')
      if (active) { setResponse(data); setStatus(data.mode) }
    }).catch(() => { if (active) setStatus('fallback') }).finally(() => clearTimeout(timer))
    return () => { active = false; clearTimeout(timer); controller.abort() }
  }, [result.attemptId])
  const content = response ?? fallback
  const current = reviewed.cases.find(c => c.id === result.caseId && c.scenario === sc.id)
  const similar = current && reviewed.cases.find(c => c.type === current.type && c.id !== current.id)
  return <section className="ending-review" aria-label="이번 시도 복기">
    <div className="review-heading"><h2>이번 시도 복기</h2><span role="status">{status === 'loading' ? 'AI 복기 준비 중 · 기본 복기 표시' : status === 'ai' ? 'AI 복기' : '기본 복기 · AI 연결 불가'}</span></div>
    <h3>행동으로 확인한 점</h3><p>{content.confirmed}</p>
    <h3>다음에 개선할 행동</h3><p>{content.improvement}</p>
    {response?.saved === false && <p className="review-note">기록을 서버에 저장하지 못했습니다. 현재 결과와 재도전은 사용할 수 있습니다.</p>}
    {status === 'fallback' && !response && <p className="review-note">서버 기록 저장 여부를 확인하지 못했습니다. 기본 복기로 계속 진행할 수 있습니다.</p>}
    <details className="review-sources"><summary>사례와 출처 확인</summary>
      {current ? <SourceCard item={current} label="이번 체험의 실제 사례" /> : <p>검수된 출처 카드가 아직 없습니다.</p>}
      {similar && <SourceCard item={similar} label="같은 사고 유형의 유사 사례" />}
      <p className="review-note">유사 사례는 같은 사고 유형 기준이며, 설비와 원인이 다를 수 있습니다. 장면은 교육용 재구성입니다.</p>
    </details>
  </section>
}

function SourceCard({ item, label }) {
  return <article className="review-source-card"><small>{label}</small><h3>{item.title}</h3><p>{item.summary}</p>
    <p className="review-note">안전보건공단 국내재해사례 · 게시번호 {item.id}<br />수집 {item.retrievedAt} · 원문 대조 {item.reviewedAt}</p>
    <a href={item.sourceUrl} target="_blank" rel="noreferrer">공공데이터 출처 보기 ↗</a>
    <p className="review-note">위 링크는 개별 게시물이 아닌 데이터 제공 페이지입니다.</p>
  </article>
}
