import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
from app.main import app
from app import review


class ReviewTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.patch = patch.object(review, 'DB', Path(self.temp.name) / 'attempts.sqlite3')
        self.patch.start()
        self.client = TestClient(app)
        self.case = json.loads((review.ROOT / 'shared/scenarios/s02.json').read_text(encoding='utf-8'))['explain']['case']['id']

    def tearDown(self):
        self.patch.stop()
        self.temp.cleanup()

    def payload(self, actions=(), solved=False):
        return dict(attemptId=str(uuid4()), scenarioId='s02', caseId=self.case, solved=solved, seconds=12, log=[dict(target='hazard', action=a) for a in actions])

    def test_provider_failure_keeps_ending_and_persists_actions(self):
        payload = self.payload(['install', 'power_off', 'lock', 'install'], True)
        with patch.object(review, 'generate_review', AsyncMock(side_effect=TimeoutError)):
            r = self.client.post('/api/reviews', json=payload)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()['mode'], 'fallback')
        self.assertIn('선행 조치', r.json()['improvement'])
        with review.database() as conn:
            row = conn.execute('SELECT payload FROM attempts').fetchone()
        self.assertTrue(json.loads(row[0])['solved'])
        self.assertEqual(len(json.loads(row[0])['log']), 4)

    def test_no_action_and_success_have_different_review(self):
        sc = review.read_scenario(review.Attempt(**self.payload()))
        empty, _ = review.evidence(sc, review.Attempt(**self.payload()))
        done, _ = review.evidence(sc, review.Attempt(**self.payload(['power_off', 'lock', 'install'], True)))
        self.assertIn('기록되지', empty['confirmed'])
        self.assertNotEqual(empty, done)

    def test_ai_response_cached_and_reused(self):
        payload = self.payload()
        fake = AsyncMock(return_value={'confirmed': '완료한 안전 조치가 기록되지 않았습니다.', 'improvement': '다음에는 컨베이어 정지부터 확인하세요.'})
        with patch.object(review, 'generate_review', fake):
            first = self.client.post('/api/reviews', json=payload)
            second = self.client.post('/api/reviews', json=payload)
        self.assertEqual(first.json()['mode'], 'ai')
        self.assertEqual(first.json(), second.json())
        self.assertEqual(fake.await_count, 1)

    def test_conflicting_attempt_rejected(self):
        payload = self.payload()
        with patch.object(review, 'generate_review', AsyncMock(side_effect=ValueError)):
            self.client.post('/api/reviews', json=payload)
            payload['seconds'] = 20
            self.assertEqual(self.client.post('/api/reviews', json=payload).status_code, 409)

    def test_false_success_and_unknown_case_rejected(self):
        self.assertEqual(self.client.post('/api/reviews', json=self.payload(solved=True)).status_code, 422)
        payload = self.payload()
        payload['caseId'] = 'unknown'
        self.assertEqual(self.client.post('/api/reviews', json=payload).status_code, 422)

    def test_storage_failure_still_returns_review(self):
        with patch.object(review, 'save_attempt', side_effect=OSError), patch.object(review, 'generate_review', AsyncMock(side_effect=ValueError)):
            r = self.client.post('/api/reviews', json=self.payload())
        self.assertEqual(r.status_code, 200)
        self.assertFalse(r.json()['saved'])

    def test_invalid_model_output_rejected(self):
        with self.assertRaises(ValueError):
            review.ReviewText.model_validate_json('{"confirmed":"", "improvement":""}')

    def test_existing_endpoints_use_project_root(self):
        self.assertEqual(self.client.get('/scene').status_code, 200)
        self.assertEqual(self.client.get('/library').status_code, 200)

    def test_all_24_scenarios_accept_complete_action_sequences(self):
        for path in sorted((review.ROOT / 'shared/scenarios').glob('s*.json')):
            sc = json.loads(path.read_text(encoding='utf-8'))
            case = sc['explain']['case']
            attempt = review.Attempt(attemptId=uuid4(), scenarioId=sc['id'], caseId=case['id'], solved=True, seconds=30,
                                     log=[{'target': 'hazard', 'action': f['action']} for f in sc['hazard']['fix']])
            with self.subTest(scenario=sc['id']):
                facts, _ = review.evidence(sc, attempt)
                self.assertIn('모두 완료', facts['improvement'])

    def test_reviewed_source_catalog_matches_all_scenario_ids(self):
        catalog = json.loads((review.ROOT / 'shared/reviewed_cases.json').read_text(encoding='utf-8'))
        self.assertEqual(len(catalog['cases']), 24)
        for case in catalog['cases']:
            self.assertEqual(case['reviewMethod'], 'collector-original-exact-match')
            self.assertTrue(case['sourceUrl'].startswith('https://www.data.go.kr/'))


if __name__ == '__main__':
    unittest.main()
