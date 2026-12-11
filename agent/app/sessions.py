"""플레이 세션·시도·행동 기록과 엔딩 판정 (B 담당: 행동 API와 엔딩 판정).

흐름
  POST /api/sessions                      시나리오·사례로 세션과 첫 시도를 만든다
  POST /api/sessions/{id}/attempts        같은 맵 재도전: 새 시도를 만들고 현재 시도로 바꾼다
  POST /api/sessions/{id}/actions         행동 하나를 검증·기록하고 판정 결과를 돌려준다
  GET  /api/sessions/{id}                 세션과 현재 시도 상태 (A의 결과 화면·복기가 확정 엔딩을 읽는 곳)

엔딩은 서버만 확정한다. 클라이언트가 보낸 성공 여부는 믿지 않는다.
  - report(작업반장 최종 확인 보고): 필수 할 일(설비 조치·작업 중지 등) 완료 (+ EVIDENCE_NEEDED 개 근거) → 예방 엔딩
                            아직 남았으면 작업반장이 거부하고 엔딩 없이 계속 ('추가 조사')
  - give_up(포기)                                                                            → 포기 엔딩
"""
import json
import sqlite3
import time
from contextlib import contextmanager
from functools import lru_cache
from pathlib import Path
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

ROOT = Path(__file__).resolve().parents[2]
DB = ROOT / 'data/reviews/sessions.sqlite3'  # data/reviews/ 는 Git 에서 제외됨
router = APIRouter(prefix='/api/sessions')

# 예방 엔딩 조건. True: 근거 3개 + 필수 조치(설비 조치·작업 중지 등) 완료 / False: 근거 3개만.
REQUIRE_FIXES = True
EVIDENCE_NEEDED = 0  # 보고에 필요한 근거 수. 0: 근거 고르기 없이 할 일만 마치고 보고하면 예방 엔딩

ENDINGS = {
    'prevented': '예방 엔딩',
    'abandoned': '포기',
}
FIX_ACTIONS = ('install', 'remove', 'replace', 'power_off', 'lock', 'tag', 'instruct_worker', 'gas_check', 'clean_purge', 'not_hazard')

# client/src/scenarioHints.js safetyTasks 와 같은 목록 (verify 는 이제 '보고'로 대신한다)
EXTRA_TASKS = {'s08': ['isolate'], 's09': ['isolate'], 's17': ['lower']}


# ---------------------------------------------------------------- 시나리오 데이터

@lru_cache(maxsize=64)
def scenario(sid):
    path = ROOT / 'shared/scenarios' / f'{sid}.json'
    if not path.is_file():
        raise HTTPException(404, '알 수 없는 시나리오입니다.')
    return json.loads(path.read_text(encoding='utf-8'))


@lru_cache(maxsize=1)
def hints():
    return json.loads((ROOT / 'shared/scenario_hints.json').read_text(encoding='utf-8'))


@lru_cache(maxsize=1)
def report_rules():
    path = ROOT / 'shared/report_rules.json'
    return json.loads(path.read_text(encoding='utf-8')) if path.is_file() else {}


def clues(sid):
    return {c['id']: c for c in hints().get(sid, {}).get('clues', [])}


def clue_target(clue):
    """단서를 얻는 조사 지점. client/src/scenarioHints.js clueTarget 과 같다 (지점이 따로 정해져 있으면 그것)."""
    if clue.get('target'):
        return clue['target']
    return 'witness' if clue['kind'] == 'dialogue' else 'records'


def key_evidence(sid):
    """보고 근거로 인정되는 단서. shared/report_rules.json 에 없으면 '비교'(정상 설비 예시)를 뺀 단서 전부."""
    rule = report_rules().get(sid)
    if rule and rule.get('evidence'):
        return set(rule['evidence'])
    return {cid for cid, c in clues(sid).items() if c['kind'] != 'comparison'}


def tasks(sid):
    return ['stop', *EXTRA_TASKS.get(sid, [])]


# ---------------------------------------------------------------- 조치 재생 (client/src/exam.js judge 와 같은 규칙)

def _variants(f):
    return [f, *f.get('alt', [])]


def remaining(hazard, nodes):
    return [f for f in hazard['fix'] if not any(nodes.get(v['node']) == v['to'] for v in _variants(f))]


def judge(hazard, nodes, action):
    left = remaining(hazard, nodes)
    if not left:
        return 'already', None
    if action == 'not_hazard':
        return 'dismissed', None
    if action in hazard.get('neutral', []):
        return 'neutral', None
    match = next((f for f in left if any(v['action'] == action for v in _variants(f))), None)
    if not match:
        return 'wrong', None
    if hazard.get('ordered') and match is not left[0]:
        return 'order', None
    return 'ok', next(v for v in _variants(match) if v['action'] == action)


def apply_fix(nodes, fix):
    return {**nodes, **fix.get('also', {}), fix['node']: fix['to']}


# ---------------------------------------------------------------- 저장소

@contextmanager
def database():
    DB.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB, timeout=3)
    conn.row_factory = sqlite3.Row
    try:
        with conn:
            conn.executescript('''
            CREATE TABLE IF NOT EXISTS sessions (
              id TEXT PRIMARY KEY, scenario_id TEXT NOT NULL, case_id TEXT, current_attempt TEXT, created_at REAL NOT NULL);
            CREATE TABLE IF NOT EXISTS attempts (
              id TEXT PRIMARY KEY, session_id TEXT NOT NULL, no INTEGER NOT NULL, state TEXT NOT NULL,
              nodes TEXT NOT NULL, ending TEXT, ending_detail TEXT, started_at REAL NOT NULL, ended_at REAL);
            CREATE TABLE IF NOT EXISTS actions (
              attempt_id TEXT NOT NULL, seq INTEGER NOT NULL, type TEXT NOT NULL, payload TEXT NOT NULL,
              result TEXT NOT NULL, response TEXT NOT NULL, at REAL NOT NULL, PRIMARY KEY (attempt_id, seq));
            CREATE TABLE IF NOT EXISTS clues (
              attempt_id TEXT NOT NULL, clue_id TEXT NOT NULL, target TEXT NOT NULL, at REAL NOT NULL,
              PRIMARY KEY (attempt_id, clue_id));
            CREATE TABLE IF NOT EXISTS checks (
              attempt_id TEXT NOT NULL, task TEXT NOT NULL, at REAL NOT NULL, PRIMARY KEY (attempt_id, task));
            CREATE TABLE IF NOT EXISTS reports (
              attempt_id TEXT NOT NULL, seq INTEGER NOT NULL, evidence TEXT NOT NULL, accepted TEXT NOT NULL,
              verdict TEXT NOT NULL, at REAL NOT NULL, PRIMARY KEY (attempt_id, seq));
            CREATE TABLE IF NOT EXISTS coach_hints (
              attempt TEXT, request TEXT, question TEXT, target TEXT, answer TEXT, basis TEXT,
              created REAL, delivered REAL, PRIMARY KEY(attempt,request));
            CREATE TABLE IF NOT EXISTS coach_checks (
              attempt TEXT PRIMARY KEY, quiz TEXT NOT NULL, choice INTEGER, answered REAL);
            CREATE TABLE IF NOT EXISTS action_reasons (
              attempt TEXT NOT NULL, seq INTEGER NOT NULL, topic TEXT NOT NULL,
              quiz TEXT, choice INTEGER, penalty INTEGER NOT NULL DEFAULT 0, answered REAL,
              PRIMARY KEY(attempt,seq));
            CREATE TABLE IF NOT EXISTS coach_reports (
              signature TEXT PRIMARY KEY, feedback TEXT NOT NULL);
            ''')
            yield conn
    finally:
        conn.close()


def _session(conn, sid):
    row = conn.execute('SELECT * FROM sessions WHERE id=?', (sid,)).fetchone()
    if not row:
        raise HTTPException(404, '세션을 찾을 수 없습니다.')
    return row


def _new_attempt(conn, session_row):
    no = conn.execute('SELECT COUNT(*) FROM attempts WHERE session_id=?', (session_row['id'],)).fetchone()[0] + 1
    aid = str(uuid4())
    nodes = scenario(session_row['scenario_id'])['hazard'].get('state', {})
    conn.execute('INSERT INTO attempts(id,session_id,no,state,nodes,started_at) VALUES (?,?,?,?,?,?)',
                 (aid, session_row['id'], no, 'playing', json.dumps(nodes), time.time()))
    conn.execute('UPDATE sessions SET current_attempt=? WHERE id=?', (aid, session_row['id']))
    return aid


def attempt_view(conn, aid):
    a = conn.execute('SELECT * FROM attempts WHERE id=?', (aid,)).fetchone()
    if not a:
        return None
    got = [r['clue_id'] for r in conn.execute('SELECT clue_id FROM clues WHERE attempt_id=? ORDER BY at', (aid,))]
    checks = [r['task'] for r in conn.execute('SELECT task FROM checks WHERE attempt_id=?', (aid,))]
    reports = [dict(seq=r['seq'], evidence=json.loads(r['evidence']), accepted=json.loads(r['accepted']), verdict=r['verdict'])
               for r in conn.execute('SELECT * FROM reports WHERE attempt_id=? ORDER BY seq', (aid,))]
    ending = None
    if a['ending']:
        ending = dict(kind=a['ending'], label=ENDINGS[a['ending']], at=a['ended_at'], **json.loads(a['ending_detail'] or '{}'))
    return dict(attemptId=aid, no=a['no'], state=a['state'], clues=got, checks=checks, reports=reports, ending=ending)


# ---------------------------------------------------------------- API 모델

class SessionIn(BaseModel):
    model_config = ConfigDict(extra='forbid')
    scenarioId: str = Field(pattern=r'^s\d{2}$')
    caseId: str | None = Field(default=None, max_length=80)


class ActionIn(BaseModel):
    model_config = ConfigDict(extra='forbid')
    attemptId: str = Field(min_length=1, max_length=64)
    seq: int = Field(ge=1, le=100000)
    type: Literal['clue', 'fix', 'task', 'report', 'give_up']
    target: str | None = Field(default=None, max_length=40)   # clue: 조사 지점(witness·records…) / fix: hazard / task: 작업 id
    clueId: str | None = Field(default=None, max_length=40)
    action: str | None = Field(default=None, max_length=40)
    evidence: list[str] = Field(default_factory=list, max_length=12)
    reasonCheck: bool = False


@router.post('')
def create_session(body: SessionIn):
    scenario(body.scenarioId)  # 없는 시나리오면 404
    sid = str(uuid4())
    with database() as conn:
        conn.execute('INSERT INTO sessions(id,scenario_id,case_id,created_at) VALUES (?,?,?,?)',
                     (sid, body.scenarioId, body.caseId, time.time()))
        aid = _new_attempt(conn, _session(conn, sid))
        return dict(sessionId=sid, scenarioId=body.scenarioId, caseId=body.caseId, attempt=attempt_view(conn, aid))


@router.post('/{session_id}/attempts')
def new_attempt(session_id: str):
    with database() as conn:
        s = _session(conn, session_id)
        aid = _new_attempt(conn, s)
        return dict(sessionId=session_id, attempt=attempt_view(conn, aid))


@router.get('/{session_id}')
def get_session(session_id: str):
    with database() as conn:
        s = _session(conn, session_id)
        return dict(sessionId=s['id'], scenarioId=s['scenario_id'], caseId=s['case_id'],
                    attempt=attempt_view(conn, s['current_attempt']))


def confirmed_ending(session_id, attempt_id):
    """A의 복기(review.py)가 클라이언트 값 대신 읽는 확정 엔딩. 없으면 None."""
    try:
        with database() as conn:
            row = conn.execute('SELECT ending FROM attempts WHERE id=? AND session_id=?', (attempt_id, session_id)).fetchone()
            return row['ending'] if row else None
    except (OSError, sqlite3.Error):
        return None


@router.post('/{session_id}/actions')
def post_action(session_id: str, body: ActionIn):
    payload = body.model_dump_json(exclude={'reasonCheck'} if not body.reasonCheck else set())
    with database() as conn:
        conn.execute('BEGIN IMMEDIATE')
        s = _session(conn, session_id)
        if body.attemptId != s['current_attempt']:
            raise HTTPException(409, '현재 시도가 아닙니다. 재도전으로 새 시도가 시작됐을 수 있습니다.')
        # 같은 순번을 다시 보내면(네트워크 재시도) 저장된 응답을 그대로 돌려준다
        prev = conn.execute('SELECT payload,response FROM actions WHERE attempt_id=? AND seq=?', (body.attemptId, body.seq)).fetchone()
        if prev:
            if prev['payload'] != payload:
                raise HTTPException(409, '같은 순번에 다른 행동이 이미 기록됐습니다.')
            return json.loads(prev['response'])
        last = conn.execute('SELECT MAX(seq) FROM actions WHERE attempt_id=?', (body.attemptId,)).fetchone()[0] or 0
        if body.seq <= last:
            raise HTTPException(409, '이전 순번의 행동입니다.')
        a = conn.execute('SELECT * FROM attempts WHERE id=?', (body.attemptId,)).fetchone()
        if a['state'] != 'playing':
            raise HTTPException(409, '이미 엔딩이 확정된 시도입니다.')
        if body.type == 'report' and conn.execute(
            """SELECT 1 FROM action_reasons WHERE attempt=?
            AND (choice IS NULL OR choice != json_extract(quiz,'$.correct'))""",(a['id'],)).fetchone():
            raise HTTPException(409, '조치 이유를 먼저 선택하세요.')
        result, message, ending = apply_action(conn, s, a, body)
        response = dict(result=result, message=message, ending=None, attempt=None)
        if body.reasonCheck and (result == 'prevented' or result == 'ok' and body.type in ('task','fix')):
            topic = 'verify' if result == 'prevented' else body.target
            if body.type == 'fix':
                _, fix = judge(scenario(s['scenario_id'])['hazard'], json.loads(a['nodes']), body.action)
                topic = 'stop' if body.action == 'instruct_worker' else fix['node']
            conn.execute('INSERT INTO action_reasons(attempt,seq,topic) VALUES(?,?,?)',(a['id'],body.seq,topic))
            response['reasonSeq'] = body.seq
        if ending:
            kind, detail = ending
            conn.execute('UPDATE attempts SET state=?,ending=?,ending_detail=?,ended_at=? WHERE id=?',
                         ('ended', kind, json.dumps(detail, ensure_ascii=False), time.time(), a['id']))
        view = attempt_view(conn, a['id'])
        response.update(attempt=view, ending=view['ending'])
        conn.execute('INSERT INTO actions(attempt_id,seq,type,payload,result,response,at) VALUES (?,?,?,?,?,?,?)',
                     (a['id'], body.seq, body.type, payload, result, json.dumps(response, ensure_ascii=False), time.time()))
        return response


def apply_action(conn, s, a, body):
    """검증하고 기록한다. 반환 (result, message, ending|None). 잘못된 대상은 422."""
    sid, aid, now = s['scenario_id'], a['id'], time.time()
    sc, all_clues = scenario(sid), clues(sid)
    hazard = sc['hazard']
    nodes = json.loads(a['nodes'])

    if body.type == 'clue':
        clue = all_clues.get(body.clueId or '')
        if not clue:
            raise HTTPException(422, '이 현장에 없는 단서입니다.')
        if body.target != clue_target(clue):
            raise HTTPException(422, '그 조사 지점에서는 이 단서를 얻을 수 없습니다.')
        new = conn.execute('INSERT OR IGNORE INTO clues(attempt_id,clue_id,target,at) VALUES (?,?,?,?)',
                           (aid, clue['id'], body.target, now)).rowcount
        return ('acquired' if new else 'known'), f"단서 '{clue['title']}'을(를) 증거노트에 기록했습니다." if new else '이미 기록한 단서입니다.', None

    if body.type == 'fix':
        if body.target != 'hazard' or body.action not in FIX_ACTIONS:
            raise HTTPException(422, '존재하지 않는 조치 대상입니다.')
        result, fix = judge(hazard, nodes, body.action)
        if fix:
            nodes = apply_fix(nodes, fix)
            conn.execute('UPDATE attempts SET nodes=? WHERE id=?', (json.dumps(nodes), aid))
        if body.action == 'instruct_worker':
            conn.execute('INSERT OR IGNORE INTO checks(attempt_id,task,at) VALUES (?,?,?)', (aid, 'stop', now))
        return result, {'ok': '조치를 기록했습니다.', 'already': '이미 안전한 상태입니다.'}.get(result, '이 조치는 지금 상태에 맞지 않습니다.'), None

    if body.type == 'task':
        if body.target not in tasks(sid):
            raise HTTPException(422, '이 현장에서 요청할 수 없는 작업입니다.')
        if body.target == 'stop':
            # 작업 중지가 정답 조치에 들어 있는 시나리오는 조치로도 반영한다 (클라이언트 requestTask 와 같다)
            result, fix = judge(hazard, nodes, 'instruct_worker')
            if fix:
                conn.execute('UPDATE attempts SET nodes=? WHERE id=?', (json.dumps(apply_fix(nodes, fix)), aid))
        inserted = conn.execute('INSERT OR IGNORE INTO checks(attempt_id,task,at) VALUES (?,?,?)', (aid, body.target, now)).rowcount
        if not inserted:
            return 'already', '이미 완료한 요청입니다.', None
        return 'ok', '요청을 기록했습니다.', None

    if body.type == 'report':
        unknown = [e for e in body.evidence if e not in all_clues]
        if unknown:
            raise HTTPException(422, '보고에 첨부한 근거가 이 현장의 단서가 아닙니다.')
        got = {r['clue_id'] for r in conn.execute('SELECT clue_id FROM clues WHERE attempt_id=?', (aid,))}
        evidence = list(dict.fromkeys(body.evidence))
        accepted = [e for e in evidence if e in got and e in key_evidence(sid)]
        unseen = [e for e in evidence if e not in got]
        checks = {r['task'] for r in conn.execute('SELECT task FROM checks WHERE attempt_id=?', (aid,))}
        left_fixes = remaining(hazard, nodes)
        left_tasks = [t for t in tasks(sid) if t not in checks and not (t == 'stop' and nodes.get('stopped'))]
        fixes_ok = not REQUIRE_FIXES or (not left_fixes and not left_tasks)
        verdict = 'prevented' if len(accepted) >= EVIDENCE_NEEDED and fixes_ok else 'investigate'
        conn.execute('INSERT INTO reports(attempt_id,seq,evidence,accepted,verdict,at) VALUES (?,?,?,?,?,?)',
                     (aid, body.seq, json.dumps(evidence), json.dumps(accepted), verdict, now))
        if verdict == 'prevented':
            conn.execute('INSERT OR IGNORE INTO checks(attempt_id,task,at) VALUES (?,?,?)', (aid, 'verify', now))
            return 'prevented', '보고를 확인했습니다. 설비를 가동하지 않고 조치 상태를 유지합니다.', ('prevented', dict(evidence=accepted))
        parts = []
        if len(accepted) < EVIDENCE_NEEDED:
            parts.append(f'인정된 근거 {len(accepted)}/{EVIDENCE_NEEDED}개')
        if unseen:
            parts.append('직접 확인하지 않은 단서는 근거가 될 수 없습니다')
        parts.append('아직 확인해 줄 수 없습니다. 끝나지 않은 할 일이 있으니 모두 마친 뒤 다시 보고하세요' if not fixes_ok else '현장을 더 조사해 근거를 보강하세요')
        return 'investigate', '. '.join(parts) + '.', None

    if body.type == 'give_up':
        return 'abandoned', '이 구역을 포기했습니다.', ('abandoned', {})

    raise HTTPException(422, '알 수 없는 행동입니다.')
