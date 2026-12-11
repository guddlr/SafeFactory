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
        with patch.object(coach,'ask',new=AsyncMock(return_value={'step':'detail','answer':'표시점을 관찰하세요.'})) as ask:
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

    def test_agent_can_only_recommend_available_actions(self):
        step = dict(label='작업 중지·안전구역 이탈 요청', how='작업자에게 다가가 E키로 대화한 뒤 이탈을 요청하세요.')
        with patch.object(coach,'ask',new=AsyncMock(return_value={'step':'task:stop','answer':'안내'})) as ask:
            response = self.client.post(f'/api/coach/{self.play.aid}/hints', json=dict(
                requestId=str(uuid4()), question='지금 뭐하면 좋을까', target='설비', instructions={'task:stop':step}))
            self.assertEqual(response.json()['answer'],step['how'])
            self.assertEqual(ask.await_args.args[1]['available'],{'task:stop':step['label']})
            self.play.send(type='task',target='stop')
            self.assertEqual(self.send_hint(str(uuid4())).status_code,503)
            self.assertEqual(list(ask.await_args.args[1]['available']),['fix:power_off:power_on'])
            self.assertIn('stop',ask.await_args.kwargs['lookups']['inspect_progress'][1]()['completed'])

    def test_action_reason_grading_receipts_and_final_report(self):
        play = self.play
        url = f'/api/coach/{play.aid}'
        actions = [dict(type='task',target='stop'),
                   *[dict(type='fix',target='hazard',action=a) for a in ['power_off','lock','install']],
                   dict(type='report',evidence=[])]
        with patch.object(coach,'ask',new=AsyncMock()) as generate:
            for i,action in enumerate(actions):
                result=play.send(reasonCheck=True,**action)
                path=f"{url}/reasons/{result['reasonSeq']}"
                if i==0:
                    play.send(type='report',evidence=[],expect=409)
                    duplicate=play.send(type='task',target='stop',reasonCheck=True)
                    self.assertNotIn('reasonSeq',duplicate)
                quiz=self.client.post(path).json()
                self.assertEqual(self.client.post(path).json(),quiz)
                self.assertEqual(len(set(quiz['options'])),3)
                self.assertIsNone(quiz['feedback'])
                variants=coach.REASONS[quiz['topic']]
                item=variants.get('s02') or variants['default']
                self.assertEqual(quiz['options'],item['options'])
                choice=item['correct']
                wrong_choices=[]
                if i in (0,4):
                    for offset in (1,2):
                        wrong=(choice+offset)%3
                        wrong_choices.append(wrong)
                        reply=self.client.post(path+'/choice',json={'choice':wrong}).json()
                        self.assertFalse(reply['correct'])
                        self.assertIsNone(reply['feedback'])
                        self.assertEqual(reply['wrongChoices'],wrong_choices)
                        self.assertEqual(reply['penalty'],offset)
                        self.assertEqual(self.client.post(path).json(),reply)
                        self.assertEqual(self.client.post(path+'/choice',json={'choice':wrong}).json(),reply)
                        if i==0:
                            play.send(type='report',evidence=[],expect=409)
                answer=self.client.post(path+'/choice',json={'choice':choice}).json()
                self.assertTrue(answer['correct'])
                self.assertEqual(answer['penalty'],len(wrong_choices))
                self.assertEqual(self.client.post(path+'/choice',json={'choice':choice}).json(),answer)
                replay=self.client.post(path+'/choice',json={'choice':(choice+1)%3})
                if wrong_choices:
                    self.assertEqual(replay.json(),answer)
                else:
                    self.assertEqual(replay.status_code,409)
            generate.assert_not_awaited()
        evidence=self.client.get(url+'/evidence').json()
        self.assertEqual(len(evidence['reasons']),5)
        self.assertEqual(sum(r['penalty'] for r in evidence['reasons']),4)
        self.assertEqual(evidence['reasons'][-1]['topic'],'verify')

    def test_all_scenarios_have_a_grounded_reason_and_reachable_recommendations(self):
        for index in range(1,25):
            sc=sessions.scenario(f's{index:02d}')
            nodes=sc['hazard']['state'].copy()
            checks=set()
            for _ in range(12):
                steps=coach.available_steps(sc,nodes,checks)
                key=next(iter(steps))
                if key=='task:verify':
                    break
                if key.startswith('task:'):
                    task=key.split(':')[1]
                    checks.add(task)
                    self.assertIn(task,coach.REASONS)
                    if task=='stop':
                        _,fix=sessions.judge(sc['hazard'],nodes,'instruct_worker')
                        if fix:
                            nodes=sessions.apply_fix(nodes,fix)
                else:
                    _,action,topic=key.split(':')
                    self.assertIn(topic,coach.REASONS)
                    _,fix=sessions.judge(sc['hazard'],nodes,action)
                    nodes=sessions.apply_fix(nodes,fix)
            self.assertEqual(key,'task:verify')
            self.assertFalse(sessions.remaining(sc['hazard'],nodes))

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
