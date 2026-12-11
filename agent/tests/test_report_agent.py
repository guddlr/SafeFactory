"""보고서 작성 에이전트: 초안 → 자유 작성 → 에이전트 검토 의견이 붙은 최종 보고서, AI 실패 시 규칙 기반 대체."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

from test_sessions import Play, TestClient, app, sessions
from app import coach, report_agent


def cases(n=10):
    out = []
    for i in range(1, n + 1):
        c = dict(scenario=f's{i:02d}', score=10, solved=True, penalties=0, seconds=60, clues=3,
                 steps=[dict(label='전원 차단', result='ok')], hints=[])
        if i == 1:
            c.update(score=7, penalties=2, steps=[dict(label='잠금', result='order'), dict(label='전원 차단', result='ok'), dict(label='잠금', result='ok')],
                     hints=[dict(question='무엇부터?', answer='전원부터 확인해요.')])
        if i == 4:
            c.update(score=0, solved=False, steps=[])
        out.append(c)
    return out


GOOD = dict(
    feeling='프레스 작업장에서 잠금을 먼저 하려다 순서 오류가 났고, 포드 힌트를 받고 나서야 전원 차단이 먼저라는 걸 알았습니다. 정지 버튼만으로 안전하다고 생각했던 게 위험한 착각이었습니다.',
    reason='프레스는 정지 버튼을 눌러도 전원이 살아 있으면 누군가 실수로 다시 작동시킬 수 있습니다. 전원 차단과 잠금을 하지 않으면 스크랩을 빼는 작업자의 손이나 머리가 금형 사이에 끼이는 사망사고로 이어집니다.',
    future='정비나 청소 전에는 먼저 작업자를 물러나게 하고 전원을 차단한 뒤 자물쇠로 잠금하고 표지를 붙이겠습니다. 마지막으로 재기동이 안 되는지 확인하고 나서 작업을 허용하겠습니다.',
)


class ReportAgentTests(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        p = patch.object(sessions, 'DB', Path(d.name) / 'r.sqlite3')
        p.start()
        self.addCleanup(p.stop)
        self.client = TestClient(app)

    def draft(self, ask):
        with patch.object(coach, 'ask', new=ask):
            r = self.client.post('/api/report/draft', json=dict(cases=cases()))
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def test_rule_fallback_draft_picks_weak_cases(self):
        d = self.draft(AsyncMock(side_effect=ValueError()))
        self.assertEqual(d['source'], 'rule')
        self.assertEqual(len(d['cases']), 10)
        self.assertEqual(d['total'], 87)
        focus = [f['scenario'] for f in d['focus']]
        self.assertEqual(focus[:2], ['s04', 's01'])
        self.assertIn('포기', d['focus'][0]['why'])
        self.assertIn('순서 오류', d['cases'][0]['summary'])

    def test_ai_draft_used_and_missing_lines_filled(self):
        ask = AsyncMock(return_value=dict(overview='요약입니다.', cases='s01: 프레스에서 순서를 틀렸다가 고쳤습니다.\n- s02: 컨베이어 조치.',
                                          focus='s04: 포기했습니다.'))
        d = self.draft(ask)
        self.assertEqual(d['source'], 'ai')
        self.assertEqual(d['overview'], '요약입니다.')
        self.assertEqual(d['cases'][1]['summary'], '컨베이어 조치.')
        self.assertTrue(d['cases'][5]['summary'])  # 빠진 줄은 규칙 문장으로 채움
        self.assertEqual(ask.await_args.args[1]['focusIds'][0], 's04')

    def test_any_answer_accepted_and_agent_writes_opinion(self):
        d = self.draft(AsyncMock(side_effect=ValueError()))
        self.assertFalse(d['passed'])  # s04 사망사고급 0점 → 과락
        rid = d['reportId']
        with patch.object(coach, 'ask', new=AsyncMock(return_value=dict(opinion='종합 의견입니다.'))) as ask:
            r = self.client.post(f'/api/report/{rid}/review', json=dict(feeling='재밌었다', reason='', future='', author='홍길동')).json()
            self.assertEqual(ask.await_args.args[1]['answers']['feeling'], '재밌었다')
        self.assertTrue(r['accepted'])
        self.assertEqual(r['final']['review'], '종합 의견입니다.')
        self.assertEqual(r['final']['author'], '홍길동')
        with patch.object(coach, 'ask', new=AsyncMock(return_value=dict(opinion='두 번째 의견.'))):
            r = self.client.post(f'/api/report/{rid}/review', json=GOOD).json()
        self.assertEqual(r['attempt'], 2)
        self.assertEqual(r['final']['answers']['future'], GOOD['future'])
        saved = self.client.get(f'/api/report/{rid}').json()
        self.assertEqual(saved['final']['review'], '두 번째 의견.')
        self.assertEqual(saved['answers']['reason'], GOOD['reason'])
        self.assertEqual(saved['final']['total'], 87)

    def test_ai_failure_on_review_falls_back_to_rules(self):
        rid = self.draft(AsyncMock(side_effect=ValueError()))['reportId']
        with patch.object(coach, 'ask', new=AsyncMock(side_effect=ValueError())):
            r = self.client.post(f'/api/report/{rid}/review', json=GOOD).json()
        self.assertTrue(r['accepted'])
        self.assertEqual(r['source'], 'rule')
        self.assertIn('87/100', r['final']['review'])

    def test_server_record_overrides_client_steps(self):
        p = Play(self.client, scenario='s02')
        p.send(type='give_up')
        body = cases(2)
        body[1]['attemptId'] = p.aid
        body[1]['steps'] = [dict(label='가짜', result='ok')]
        with patch.object(coach, 'ask', new=AsyncMock(side_effect=ValueError())):
            d = self.client.post('/api/report/draft', json=dict(cases=body)).json()
        self.assertNotIn('가짜', d['cases'][1]['summary'])

    def test_admin_demo_makes_ten_case_draft(self):
        with patch.object(coach, 'ask', new=AsyncMock(side_effect=ValueError())):
            d = self.client.post('/api/report/demo').json()
        self.assertEqual(len(d['cases']), 10)
        self.assertEqual(sum(not c['solved'] for c in d['cases']), 1)
        self.assertGreaterEqual(len(d['focus']), 2)
        self.assertEqual(self.client.get(f"/api/report/{d['reportId']}").status_code, 200)

    def test_duplicates_and_unknown_report(self):
        body = cases(2)
        body[1]['scenario'] = 's01'
        self.assertEqual(self.client.post('/api/report/draft', json=dict(cases=body)).status_code, 422)
        self.assertEqual(self.client.get('/api/report/nope').status_code, 404)


if __name__ == '__main__':
    unittest.main()
