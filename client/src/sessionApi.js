// 행동 API 클라이언트 (agent/app/sessions.py, Vite 가 /api 를 FastAPI 로 넘긴다).
// 한 번의 시도(attempt)마다 tracker 하나: 행동을 순서대로(seq) 보내고, 엔딩은 서버 응답만 믿는다.
// 서버가 꺼져 있으면 send() 는 { error: 'offline' } 을 돌려주고, 화면은 로컬 판정(reportRules.js)으로 이어간다.

async function post(url, body) {
  let r
  try {
    r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  } catch {
    throw { status: 'offline', message: '서버에 연결할 수 없습니다.' }
  }
  const data = await r.json().catch(() => ({}))
  // Vite 프록시는 서버가 꺼져 있으면 502·504 등을 돌려준다
  if (r.status >= 500) throw { status: 'offline', message: '서버에 연결할 수 없습니다.' }
  if (!r.ok) throw { status: r.status, message: typeof data.detail === 'string' ? data.detail : '요청을 처리하지 못했습니다.' }
  return data
}

// prev: 직전 tracker. 같은 시나리오·사례면 같은 세션에서 새 시도를 만든다(같은 맵 재도전).
export function makeTracker({ scenarioId, caseId, startedAt }, prev) {
  const prevIds = prev?.ids()
  const same = prevIds && prev.scenarioId === scenarioId && prev.caseId === caseId
  let ids = null, seq = 0
  const ready = (same
    ? post(`/api/sessions/${prevIds.sessionId}/attempts`)
    : post('/api/sessions', { scenarioId, caseId: caseId ?? null })
  ).then(r => (ids = { sessionId: r.sessionId, attemptId: r.attempt.attemptId })).catch(() => null)
  let last = ready
  const send = body => {
    const n = ++seq
    const submit = async () => {
      const got = await ready
      if (!got) throw { status: 'offline', message: '서버에 연결할 수 없습니다.' }
      return post(`/api/sessions/${got.sessionId}/actions`, { attemptId: got.attemptId, seq: n, ...body })
    }
    const p = last.then(submit)
    last = p.catch(() => null)
    const failure = e => ({ error: e?.status ?? 'offline', message: e?.message ?? '서버에 연결할 수 없습니다.' })
    const receipt = p.catch(failure)
    receipt.retry = () => submit().catch(failure)
    return receipt
  }
  return { scenarioId, caseId, startedAt, ready, send, flush: () => last.then(() => ids), ids: () => ids }
}
