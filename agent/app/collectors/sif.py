"""사망사고 고위험요인(SIF) 아카이브 수집 → data/raw/sif/sif.json

검색어(disasterOverview)가 필수라서 위험요소 라이브러리와 관련된 키워드로 나눠 받고 중복을 제거한다.
cateSeCd: 1, 2 (전업종 / 건설업 구분, 응답의 cateSeNm으로 확인)
"""
from .common import DATA_KEY, RAW, get, save_json

URL = "https://apis.data.go.kr/B552468/sifArchive/view"
KEYWORDS = [
    "추락", "떨어짐", "개구부", "안전난간", "작업발판", "사다리", "비계",
    "끼임", "컨베이어", "프레스", "방호", "정비", "청소", "전원", "롤러",
    "지게차", "부딪힘", "충돌", "운반",
    "감전", "분전반", "전기",
    "용접", "화재", "폭발", "인화성",
    "화학물질", "누출", "중독", "질식",
    "적재", "무너짐", "깔림", "안전모", "안전대",
]


def collect(rows: int = 100) -> list[dict]:
    seen, out = set(), []
    for cate in (1, 2):
        for kw in KEYWORDS:
            page = 1
            while True:
                res = get(URL, {"serviceKey": DATA_KEY, "callApiId": 1170, "cateSeCd": cate,
                                "disasterOverview": kw, "pageNo": page, "numOfRows": rows}).json()
                body = res.get("body") or {}
                batch = (body.get("items") or {}).get("item") or []
                if isinstance(batch, dict):
                    batch = [batch]
                for it in batch:
                    key = (it.get("cateSeNm"), it.get("disasterOverview"), it.get("disasterFactor"))
                    if key not in seen:
                        seen.add(key)
                        out.append({**it, "_cateSeCd": cate, "_keyword": kw})
                total = int(body.get("totalCount") or 0)
                if not batch or page * rows >= total:
                    break
                page += 1
    return out


if __name__ == "__main__":
    data = collect()
    save_json(RAW / "sif" / "sif.json", data)
    print("sif", len(data))
