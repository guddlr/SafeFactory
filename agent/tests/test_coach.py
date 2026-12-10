"""Exercise receipts, free checkpoints and the ten-scene report through HTTP."""
import tempfile
import unittest
from pathlib import Path
from uuid import uuid4
from unittest.mock import AsyncMock, patch

from test_sessions import Play, TestClient, app, sessions
from app import coach


class CoachTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        db = patch.object(sessions, 'DB', Path(directory.name) / 'coach.sqlite3')
        db.start()
        self.addCleanup(db.stop)
        self.client = TestClient(app)
        self.play = Play(self.client)

    def send_hint(self, rid):
        return self.client.post(f'/api/coach/{self.play.aid}/hints',
                                json=dict(requestId=rid,question='무엇을 확인할까요?',target='컨베이어'))

    def test_delivery_retry_failure_and_followup_observations(self):
        aid = self.play.aid
        rid = str(uuid4())
        with patch.object(coach,'ask',new=AsyncMock(side_effect=ValueError())):
            fallback = self.send_hint(rid)
            self.assertEqual(fallback.status_code,503)
            with sessions.database() as conn:
                self.assertEqual(coach.snapshot(conn,aid)[-1],[])
        rid = str(uuid4())
        with patch.object(coach,'ask',new=AsyncMock(return_value={'answer':'표시점을 관찰하세요.'})) as ask:
            self.assertEqual(self.send_hint(rid).status_code,200)
            self.assertEqual(self.send_hint(rid).status_code,200)
            self.assertEqual(ask.await_count,1)
            with sessions.database() as conn:
                self.assertEqual(coach.snapshot(conn,aid)[-1],[])
            for _ in range(2):
                receipt = self.client.post(f'/api/coach/{aid}/hints/{rid}/receive').json()
                self.assertEqual(receipt['penalty'],1)
            self.play.clue('s02-c2')
            self.assertEqual(self.send_hint(str(uuid4())).status_code,200)
            facts = ask.await_args.args[1]
            self.assertEqual(facts['history'][0]['answer'],'표시점을 관찰하세요.')
            self.assertEqual(facts['actions'][-1]['action'],'s02-c2')
        self.play.send(type='give_up')
        self.assertEqual(self.send_hint(str(uuid4())).status_code,409)

    def test_clean_play_skips_question(self):
        self.play.clue('s02-c2')
        self.play.prepare()
        self.play.send(type='report',evidence=[])
        with patch.object(coach,'ask',new=AsyncMock()) as ask:
            self.assertIsNone(self.client.post(f'/api/coach/{self.play.aid}/check').json())
            ask.assert_not_awaited()

    def test_ten_scenes_one_question_per_attempt_and_report_cache(self):
        attempts = []
        for index in range(1,11):
            p = Play(self.client,scenario=f's{index:02d}')
            p.send(type='give_up')
            attempts.append(p.aid)
        aid = attempts[0]
        with patch.object(coach,'ask',new=AsyncMock(side_effect=ValueError())) as ask:
            for _ in range(2):
                q = self.client.post(f'/api/coach/{aid}/check').json()
                self.assertEqual(len(q['options']),2)
            self.assertEqual(ask.await_count,1)
        for i in [0,0,1]:
            self.assertEqual(self.client.post(f'/api/coach/{aid}/choice',json={'choice':i}).status_code,409 if i else 200)
        picks = dict(independent='-1',assisted='-1',correction='-1',repeated='-1')
        with patch.object(coach,'ask',new=AsyncMock(return_value=picks)) as ask:
            for _ in range(2):
                report = self.client.post('/api/coach/report',json={'attempts':attempts}).json()
                self.assertEqual(report['assisted'],'요청해서 받은 힌트가 없습니다.')
                self.assertEqual(report['repeated'],'없음')
            self.assertEqual(ask.await_count,1)
            scenarios = ask.await_args.args[1]['scenarios']
            self.assertEqual(len(scenarios),10)
            self.assertEqual(scenarios[0]['check']['choice'],0)
            self.assertFalse(scenarios[0]['hints'])
