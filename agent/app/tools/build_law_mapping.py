"""위험요소 ↔ 근거 조문 매핑 초안 생성 → data/library/law_mapping.json

조문 원문은 data/raw/law/*.json (법령 API 수집본)에서만 가져온다. 여기 적는 것은 조문 번호뿐.
status: draft = Claude 초안, 팀 검수 후 reviewed 로 바꾼다.

python -m app.tools.build_law_mapping
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
LAW = ROOT / "data" / "raw" / "law"
OUT = ROOT / "data" / "library" / "law_mapping.json"

RULE = "산업안전보건기준에_관한_규칙"
ACT = "산업안전보건법"

MAPPING = {
    "H-FALL-01": [(RULE, "43", "개구부에 덮개·울타리 등 방호 조치. 제42조는 개구부를 적용 대상에서 제외")],
    "H-FALL-02": [(RULE, "43", "작업발판·통로의 끝 방호"), (RULE, "13", "안전난간 구조·설치 요건")],
    "H-FALL-03": [(RULE, "42", "제4항 이하 이동식 사다리 기준 (아웃트리거 직접 언급 여부 검수 필요)")],
    "H-CAUGHT-01": [(RULE, "87", "회전부 덮개·울 설치"), (RULE, "93", "방호장치 해체 금지")],
    "H-CAUGHT-02": [(RULE, "92", "정비·청소 시 운전정지, 기동장치 잠금·표지판")],
    "H-CAUGHT-03": [(RULE, "192", "컨베이어 비상정지장치 설치. '가려짐'을 직접 다루지는 않음, 검수 필요")],
    "H-HIT-01": [(RULE, "172", "차량계 하역운반기계와 근로자 접촉 방지·출입 제한"), (RULE, "11", "보행자 출입구 별도 설치")],
    "H-ELEC-01": [(RULE, "301", "분전반 충전부 폐쇄형 외함 등 방호"), (RULE, "314", "습윤한 장소의 이동전선 (바닥 물 관련, 검수 필요)")],
    "H-FIRE-01": [(RULE, "241", "화재위험작업 시 불티 비산 방지 등"), (RULE, "241의2", "화재감시자"), (RULE, "236", "화재 위험 작업 장소")],
    "H-CHEM-01": [(ACT, "114", "MSDS 게시·비치 및 교육"), (ACT, "115", "용기 경고표시")],
    "H-PPE-01": [(RULE, "32", "작업 조건에 맞는 보호구 지급·착용")],
    "H-FIRE-02": [(RULE, "240", "공드럼통 화기작업 전 잔류 인화성 물질 제거 및 화재·폭발 예방조치")],
    "H-ELEC-02": [(RULE, "304", "이동형·휴대형 전기기계·기구에 감전방지용 누전차단기"), (RULE, "313", "이동전선 절연피복 손상 방지")],
    "H-CHEM-02": [(RULE, "619의2", "작업 시작 전 산소·유해가스 농도 측정"), (RULE, "620", "작업 전·중 환기"), (RULE, "622", "밀폐공간 출입금지 표지")],
    "H-COLL-01": [(RULE, "393", "3호 불안정할 정도로 높이 쌓지 말 것, 4호 하중이 한쪽으로 치우치지 않게 쌓을 것")],
}


def flat(x) -> str:
    if isinstance(x, str):
        return x
    if isinstance(x, list):
        return "\n".join(flat(i) for i in x)
    if isinstance(x, dict):
        keys = ("조문내용", "항", "항내용", "호", "호내용", "목", "목내용")
        return "\n".join(flat(x[k]) for k in keys if k in x)
    return ""


def articles(name: str) -> tuple[dict, dict]:
    raw = json.loads((LAW / f"{name}.json").read_text(encoding="utf-8"))
    data = raw["body"]["법령"]
    # 시행일은 검색 결과(현행) 기준. 본문 기본정보의 시행일은 시행 예정 조문 때문에 다를 수 있음
    info = {**data["기본정보"], "현행시행일자": raw["meta"].get("시행일자")}
    arts = {}
    for a in data["조문"]["조문단위"]:
        if a.get("조문여부") != "조문":
            continue
        no = a["조문번호"].lstrip("0") + (f"의{a['조문가지번호']}" if a.get("조문가지번호") else "")
        arts[no] = a
    return info, arts


def main():
    cache = {}
    out = {}
    for hid, refs in MAPPING.items():
        rows = []
        for law, no, why in refs:
            if law not in cache:
                cache[law] = articles(law)
            info, arts = cache[law]
            a = arts[no]
            rows.append({
                "law": info.get("법령명_한글") or law.replace("_", " "),
                "law_id": info.get("법령ID"),
                "effective": info.get("현행시행일자"),
                "article": f"제{no.replace('의', '조의')}" if "의" in no else f"제{no}조",
                "title": a.get("조문제목"),
                "key": a.get("조문키"),
                "why": why,
                "text": flat(a).strip(),
            })
        out[hid] = {"status": "draft", "refs": rows}
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(OUT, len(out))


if __name__ == "__main__":
    main()
