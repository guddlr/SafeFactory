"""Refresh with the existing collector, then compare published cards to raw records.

Run: .venv/Scripts/python -m app.tools.review_cases --refresh (from agent).
No API secrets or authenticated URLs are printed on failures.
"""
import json
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'tools/maps'))
from build_case_index import clean_summary
from app.collectors.accident_cases import collect
from app.collectors.common import RAW, save_json


def main():
    if '--refresh' in sys.argv:
        for business in ('제조업', '건설업'):
            rows = collect(business)
            save_json(RAW / 'accident_cases' / f'{business}.json', rows)
            print(f'Collected {len(rows)} records')
    records = {}
    for path in (RAW / 'accident_cases').glob('*.json'):
        records.update({str(r['boardno']): r for r in json.loads(path.read_text(encoding='utf-8'))})
    catalog = json.loads((ROOT / 'shared/accident_types.json').read_text(encoding='utf-8'))
    checked, rejected = [], []
    for kind in catalog['types']:
        for case in kind['cases']:
            raw = records.get(case['id'])
            sc = json.loads((ROOT / 'shared/scenarios' / f"{case['scenario']}.json").read_text(encoding='utf-8'))
            source = sc['explain']['case']
            valid = (raw and case['title'] == raw.get('keyword') and case['summary'] == clean_summary(raw.get('contents'))
                     and case['deaths'] == int(raw.get('atcflcnt') or 0)
                     and source.get('id') == case['id'] and source.get('summary') == case['summary']
                     and case['sourceUrl'] == 'https://www.data.go.kr/data/15163146/fileData.do')
            if valid:
                checked.append({**case, 'type': kind['id'], 'reviewedAt': date.today().isoformat(), 'reviewMethod': 'collector-original-exact-match'})
            else:
                rejected.append(case['scenario'])
    save_json(ROOT / 'shared/reviewed_cases.json', {'cases': checked, 'reviewMethod': '게시번호·제목·사고 경위·사망자 수·장면 연결·출처 URL 대조'})
    print(f'Reviewed {len(checked)} cards; rejected {len(rejected)}: {", ".join(rejected)}')
    return 1 if rejected else 0


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f'Case verification failed: {type(exc).__name__}', file=sys.stderr)
        raise SystemExit(1)
