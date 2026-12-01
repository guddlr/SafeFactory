"""국가법령정보 공동활용 수집 → data/raw/law/<법령명>.json

신청 시 등록한 IP에서만 호출된다.
"""
from .common import LAW_OC, RAW, get, save_json

SEARCH = "https://www.law.go.kr/DRF/lawSearch.do"
SERVICE = "https://www.law.go.kr/DRF/lawService.do"

TARGETS = [
    ("law", "산업안전보건법"),
    ("law", "산업안전보건법 시행령"),
    ("law", "산업안전보건법 시행규칙"),
    ("law", "산업안전보건기준에 관한 규칙"),
    ("admrul", "안전보건교육규정"),
]


def find(target: str, name: str) -> dict:
    res = get(SEARCH, {"OC": LAW_OC, "target": target, "type": "JSON", "query": name}).json()
    root = res.get("LawSearch") or res.get("AdmRulSearch") or {}
    items = root.get("law") or root.get("admrul") or []
    if isinstance(items, dict):
        items = [items]
    name_key = "법령명한글" if target == "law" else "행정규칙명"
    for it in items:
        if it.get(name_key, "").replace(" ", "") == name.replace(" ", ""):
            return it
    raise LookupError(f"{name} not found: {[i.get(name_key) for i in items]}")


def fetch(target: str, meta: dict) -> dict:
    if target == "law":
        params = {"MST": meta["법령일련번호"]}
    else:
        params = {"ID": meta["행정규칙일련번호"]}
    return get(SERVICE, {"OC": LAW_OC, "target": target, "type": "JSON", **params}).json()


if __name__ == "__main__":
    for target, name in TARGETS:
        meta = find(target, name)
        body = fetch(target, meta)
        save_json(RAW / "law" / f"{name.replace(' ', '_')}.json", {"meta": meta, "body": body})
        print(name, "ok")
