"""행동 API와 엔딩 판정: 같은 맵(s02 컨베이어)에서 할 일 완료 보고 → 예방, 남은 일 → 거부(계속), 포기."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
from app.main import app
from app import review, sessions

FIXES = ['power_off', 'lock', 'install']           # s02 정답 조치 (순서 있음)
RECORDS = ['s02-c2', 's02-c3', 's02-c4', 's02-c5']  # 기록·점검표에서 얻는 단서
DIALOGUE = 's02-c1'                                 # 작업자 대화 단서
COMPARISON = 's02-c6'                               # 비교 단서: 근거로 인정 안 됨


class Play:
    def __init__(self, client, scenario='s02'):
        self.client = client
        r = client.post('/api/sessions', json=dict(scenarioId=scenario, caseId='case-1'))
        assert r.status_code == 200, r.text
        self.sid, self.aid, self.seq = r.json()['sessionId'], r.json()['attempt']['attemptId'], 0

    def send(self, expect=200, **body):
        self.seq += 1
        r = self.client.post(f'/api/sessions/{self.sid}/actions', json=dict(attemptId=self.aid, seq=self.seq, **body))
        assert r.status_code == expect, r.text
        return r.json()

    def clue(self, cid, target=None):
        return self.send(type='clue', clueId=cid, target=target or ('witness' if cid == DIALOGUE else 'records'))

    def prepare(self, fixes=FIXES):
        self.send(type='task', target='stop')
        for a in fixes:
            assert self.send(type='fix', target='hazard', action=a)['result'] == 'ok'

    def retry(self):
        r = self.client.post(f'/api/sessions/{self.sid}/attempts')
        self.aid, self.seq = r.json()['attempt']['attemptId'], 0
        return r.json()


class SessionActionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.patches = [patch.object(sessions, 'DB', Path(self.temp.name) / 's.sqlite3'),
                        patch.object(review, 'DB', Path(self.temp.name) / 'r.sqlite3')]
        for p in self.patches:
            p.start()
        self.client = TestClient(app)

    def tearDown(self):
        for p in self.patches:
            p.stop()
        self.temp.cleanup()

    # ---- 세 경로 ----
    def test_prevention_ending_after_all_todos_and_report(self):
        p = Play(self.client)
        p.clue(DIALOGUE)
        p.prepare()
        r = p.send(type='report', evidence=[])
        self.assertEqual(r['result'], 'prevented')
        self.assertEqual(r['ending']['kind'], 'prevented')
        self.assertEqual(r['attempt']['state'], 'ended')
        self.assertEqual(r['attempt']['clues'], [DIALOGUE])  # 단서 획득은 기록된다
        got = self.client.get(f'/api/sessions/{p.sid}').json()
        self.assertEqual(got['attempt']['ending']['kind'], 'prevented')

    def test_report_with_todos_left_asks_for_more_then_prevents(self):
        p = Play(self.client)
        p.prepare(fixes=['power_off'])
        r = p.send(type='report', evidence=[])
        self.assertEqual(r['result'], 'investigate')
        self.assertIsNone(r['ending'])
        self.assertIn('할 일', r['message'])
        self.assertEqual(r['attempt']['state'], 'playing')
        for a in ('lock', 'install'):
            p.send(type='fix', target='hazard', action=a)
        r = p.send(type='report', evidence=[])
        self.assertEqual(r['ending']['kind'], 'prevented')
        self.assertEqual([x['verdict'] for x in r['attempt']['reports']], ['investigate', 'prevented'])

    def test_stop_request_is_a_required_todo(self):
        p = Play(self.client)
        for a in FIXES:
            p.send(type='fix', target='hazard', action=a)
        self.assertEqual(p.send(type='report', evidence=[])['result'], 'investigate')
        p.send(type='task', target='stop')
        self.assertEqual(p.send(type='report', evidence=[])['result'], 'prevented')

    def test_give_up_ends_attempt(self):
        p = Play(self.client)
        r = p.send(type='give_up')
        self.assertEqual(r['ending']['kind'], 'abandoned')
        p.send(type='report', evidence=[], expect=409)  # 끝난 뒤에는 행동 불가

    def test_no_response_ending_removed(self):
        p = Play(self.client)
        p.send(type='confirm_operable', expect=422)

    def test_refusal_then_prevention_on_same_map_after_retry(self):
        p = Play(self.client)
        p.send(type='give_up')
        p.retry()
        p.send(type='task', target='stop')
        self.assertEqual(p.send(type='report', evidence=[])['result'], 'investigate')
        for a in FIXES:
            p.send(type='fix', target='hazard', action=a)
        self.assertEqual(p.send(type='report', evidence=[])['result'], 'prevented')
        self.assertEqual(self.client.get(f'/api/sessions/{p.sid}').json()['attempt']['no'], 2)

    def test_evidence_rule_can_be_switched_back_on(self):
        p = Play(self.client)
        p.prepare()
        p.clue(DIALOGUE)
        p.clue(COMPARISON)
        with patch.object(sessions, 'EVIDENCE_NEEDED', 3):
            r = p.send(type='report', evidence=[DIALOGUE, COMPARISON, 's02-c5'])
            self.assertEqual(r['result'], 'investigate')
            self.assertIn('1/3', r['message'])
            for c in ('s02-c2', 's02-c4'):
                p.clue(c)
            self.assertEqual(p.send(type='report', evidence=[DIALOGUE, 's02-c2', 's02-c4'])['result'], 'prevented')

    # ---- 검증 ----
    def test_rejects_stale_attempt_and_invalid_targets(self):
        p = Play(self.client)
        old = p.aid
        p.retry()
        r = self.client.post(f'/api/sessions/{p.sid}/actions', json=dict(attemptId=old, seq=1, type='give_up'))
        self.assertEqual(r.status_code, 409)
        self.assertEqual(self.client.post('/api/sessions/nope/actions', json=dict(attemptId=p.aid, seq=1, type='give_up')).status_code, 404)
        p.send(type='clue', clueId='s01-c1', target='records', expect=422)         # 다른 현장의 단서
        p.send(type='clue', clueId=DIALOGUE, target='records', expect=422)         # 그 지점에서 못 얻는 단서
        p.send(type='fix', target='p3', action='lock', expect=422)
        p.send(type='task', target='lower', expect=422)                             # s17 전용 요청
        p.send(type='report', evidence=['s99-c1'], expect=422)
        self.assertEqual(self.client.post('/api/sessions', json=dict(scenarioId='s99')).status_code, 404)

    def test_same_seq_is_idempotent_and_conflicting_seq_rejected(self):
        p = Play(self.client)
        body = dict(attemptId=p.aid, seq=1, type='clue', clueId=DIALOGUE, target='witness')
        a = self.client.post(f'/api/sessions/{p.sid}/actions', json=body).json()
        b = self.client.post(f'/api/sessions/{p.sid}/actions', json=body).json()
        self.assertEqual(a, b)
        self.assertEqual(len(b['attempt']['clues']), 1)
        body['clueId'] = 's02-c2'
        self.assertEqual(self.client.post(f'/api/sessions/{p.sid}/actions', json=body).status_code, 409)

    def test_all_scenarios_have_enough_reportable_evidence(self):
        hints = json.loads((sessions.ROOT / 'shared/scenario_hints.json').read_text(encoding='utf-8'))
        for sid in hints:
            key = sessions.key_evidence(sid)
            self.assertGreaterEqual(len(key), 3, sid)
            self.assertTrue(key <= set(sessions.clues(sid)), sid)

    # ---- A의 결과 화면(복기)으로 확정 엔딩 전달 ----
    def test_review_uses_confirmed_ending_not_client_value(self):
        p = Play(self.client)
        p.send(type='give_up')
        case = json.loads((review.ROOT / 'shared/scenarios/s02.json').read_text(encoding='utf-8'))['explain']['case']['id']
        payload = dict(attemptId=p.aid, sessionId=p.sid, scenarioId='s02', caseId=case, solved=True, ending='prevented', seconds=5, log=[])
        with patch.object(review, 'generate_review', AsyncMock(side_effect=TimeoutError)):
            r = self.client.post('/api/reviews', json=payload)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()['ending'], 'abandoned')

    def test_review_refuses_session_attempt_without_ending(self):
        p = Play(self.client)
        case = json.loads((review.ROOT / 'shared/scenarios/s02.json').read_text(encoding='utf-8'))['explain']['case']['id']
        r = self.client.post('/api/reviews', json=dict(attemptId=p.aid, sessionId=p.sid, scenarioId='s02', caseId=case, solved=False, seconds=5, log=[]))
        self.assertEqual(r.status_code, 409)


if __name__ == '__main__':
    unittest.main()
