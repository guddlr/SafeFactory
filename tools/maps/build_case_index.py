"""사고 유형별 사고사례 색인 만들기 → shared/accident_types.json

시작 화면에서 사고 유형(기계·추락·운반·화재폭발·전기·화학)을 고르면
그 유형의 사고사례 중 하나를 무작위로 뽑고, 사례에 연결된 맵 틀(상황 s01~s10)을 연다.

- 사례 → 틀 연결은 사례 제목(keyword)의 낱말로 한다. 위에서부터 먼저 맞는 틀 하나에만 넣는다.
- 어느 틀에도 맞지 않는 사례는 뽑지 않는다.
- 틀을 새로 만들면 TEMPLATES 와 TYPES 에 추가하고 이 스크립트를 다시 돌린다.

실행: python tools/maps/build_case_index.py
설계: docs/game-design.md "다음 방향"
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASES_PATH = ROOT / "data/raw/accident_cases/제조업.json"
OUT = ROOT / "shared/accident_types.json"

# 사고 유형 (시작 화면 버튼 순서)
TYPES = [
    {"id": "machine", "label": "기계 사고", "desc": "끼임·말림 — 프레스, 컨베이어", "scenarios": ["s01", "s02"]},
    {"id": "fall", "label": "추락 사고", "desc": "작업발판·개구부·사다리에서 떨어짐", "scenarios": ["s04", "s05", "s06"]},
    {"id": "transport", "label": "운반 사고", "desc": "지게차 부딪힘, 쌓은 짐 무너짐", "scenarios": ["s03", "s10"]},
    {"id": "fire", "label": "화재·폭발 사고", "desc": "용접 불티, 인화성 물질, 가스 용기", "scenarios": ["s07", "s11"]},
    {"id": "elec", "label": "전기 사고", "desc": "분전함·충전부, 이동식 전동공구 감전", "scenarios": ["s09", "s12"]},
    {"id": "chem", "label": "화학 사고", "desc": "유해물질 중독·누출, 밀폐공간 질식", "scenarios": ["s08", "s13"]},
]

FALL = ("추락", "떨어")
CAUGHT = ("끼임", "끼여", "끼어", "협착", "말림", "말려", "물림")
# (틀, 제목에 하나라도 있어야 하는 낱말, 함께 있어야 하는 낱말(비면 조건 없음), 있으면 안 되는 낱말)
# 위에서부터 먼저 맞는 틀에 넣는다 — 좁고 분명한 틀을 위에 둔다.
TEMPLATES = [
    ("s06", ("사다리",), (), ()),
    ("s05", ("개구부", "피트", "투입구", "추입구", "맨홀", "호퍼"), FALL, ()),
    ("s04", ("작업발판", "발판", "단부", "난간", "작업대", "계단", "점검대"), FALL, ()),
    ("s03", ("지게차",), (), ()),
    ("s01", ("프레스",), CAUGHT, ()),
    ("s02", ("컨베이어",), CAUGHT, ()),
    ("s12", ("누전", "외함", "전선", "피복", "이동형", "이동식", "전동", "공구", "용접기", "그라인더", "전등", "연장선", "드릴"), ("감전",), ()),
    ("s09", ("감전",), (), ()),
    ("s11", ("가스용기", "가스 용기", "용기", "산소", "아세틸렌", "LPG", "LNG", "봄베", "부탄", "용단", "절단"), ("화재", "폭발"), ()),
    ("s07", ("화재", "폭발", "불티"), (), ()),
    ("s13", ("질식", "산소결핍", "황화수소", "밀폐"), (), ("화재", "폭발")),
    ("s08", ("중독", "질식", "누출", "화학물질", "유해물질", "가스 흡입", "흡입"), (), ("화재", "폭발")),
    ("s10", ("무너", "붕괴", "하적단", "적재물"), (), ("크레인",)),
]


def clean_title(t):
    t = re.sub(r"\(\d{6}\)\s*$", "", (t or "").strip())  # 끝의 (200909) 같은 날짜 꼬리 제거
    return " ".join(t.split())


# 사례 내용 → 맵에 반영할 표시 (client/src/caseVariant.js 가 읽음). 원문에 있는 것만, 추측하지 않는다.
TAG_WORDS = {
    "maintenance": ("정비", "수리", "보수", "점검", "교체", "수선"),
    "cleaning": ("청소", "이물질", "세척"),
    "alone": ("혼자", "단독", "홀로"),
}


def case_hour(text):
    """'18:00경', '11시43분경', '07:30경' 에서 시각. 가린 시각(00:00)은 없음으로."""
    m = re.search(r"(\d{1,2})\s*[:시]\s*(\d{2})?\s*분?\s*경", text)
    if not m:
        return None
    h, mi = int(m.group(1)), int(m.group(2) or 0)
    if h > 23 or (h == 0 and mi == 0):
        return None
    return h


def case_tags(title, text):
    full = title + " " + text
    tags = [k for k, ws in TAG_WORDS.items() if any(w in full for w in ws)]
    h = case_hour(text)
    if h is not None and (h >= 19 or h < 6) or any(w in full for w in ("야간", "새벽", "심야")):
        tags.append("night")
    return tags, h


def clean_summary(text):
    """옛 '재해속보' 형식 정리: 머리말(제목·속보번호·다운로드 파일)과 표 테두리(┏━┃│|), '예방대책' 이후를 뗀다."""
    t = " ".join((text or "").split())
    t = re.sub(r"제목\s*:.*?다운로드\s*:\s*(?:[\w\-]+\.(?:hwp|pdf)\s*)+", " ", t)
    t = re.sub(r"^\s*제목\s*:.*?피해정도\s*:\s*\S+(?:\s*공정\s*:\s*[^)]*\))?", " ", t)  # 다운로드 줄이 없는 머리말
    t = re.split(r"예\s*방\s*대\s*책", t)[0]
    t = re.sub(r"[┏┓┗┛━┃│┌┐└┘─├┤┬┴┼|]+", " ", t)
    t = re.sub(r"-{3,}", " ", t)
    t = re.sub(r"재\s*해\s*개\s*요", " ", t)
    return " ".join(t.split()).strip(" .·")


def match(title):
    for sid, any_of, also, none_of in TEMPLATES:
        if any(w in title for w in any_of) and (not also or any(w in title for w in also)) \
                and not any(w in title for w in none_of):
            return sid
    return None


def main():
    raw = json.loads(CASES_PATH.read_text(encoding="utf-8"))
    cases = raw if isinstance(raw, list) else next(v for v in raw.values() if isinstance(v, list))
    by_sc, seen = {}, set()
    for c in cases:
        title = clean_title(c.get("keyword"))
        summary = clean_summary(c.get("contents"))
        if not title or not summary or title in seen:
            continue
        sid = match(title)
        if not sid:
            continue
        seen.add(title)
        tags, hour = case_tags(title, summary)
        by_sc.setdefault(sid, []).append({
            "tags": tags,
            "hour": hour,
            "id": c.get("boardno") or f"case{len(seen)}",
            "title": title,
            "summary": summary[:300] + ("…" if len(summary) > 300 else ""),
            "deaths": int(c.get("atcflcnt") or 0),
            "scenario": sid,
        })

    out = []
    for t in TYPES:
        pool = [c for sid in t["scenarios"] for c in by_sc.get(sid, [])]
        out.append({**t, "cases": pool})
        print(f"{t['label']:<10} 사례 {len(pool):>4}건  " +
              ", ".join(f"{sid} {len(by_sc.get(sid, []))}" for sid in t["scenarios"]))
    used = sum(len(t["cases"]) for t in out)
    print(f"연결된 사례 {used} / 전체 {len(cases)}건 (맞는 틀 없는 사례는 제외)")
    for tag in ("maintenance", "cleaning", "alone", "night"):
        print(f"  {tag}: {sum(tag in c['tags'] for t in out for c in t['cases'])}건")
    OUT.write_text(json.dumps({"types": out}, ensure_ascii=False, indent=1), encoding="utf-8")
    print("→", OUT.relative_to(ROOT))


if __name__ == "__main__":
    from build_curated_scenarios import main as build_curated
    build_curated()
