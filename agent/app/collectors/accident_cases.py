"""안전보건공단 국내재해사례 수집 → data/raw/accident_cases/<업종>.json

python -m app.collectors.accident_cases 제조업 건설업
"""
import sys

from .common import DATA_KEY, RAW, get, save_json

URL = "https://apis.data.go.kr/B552468/disaster_api02/getdisaster_api02"


def collect(business: str, rows: int = 100) -> list[dict]:
    items, page = [], 1
    while True:
        body = get(URL, {"serviceKey": DATA_KEY, "pageNo": page, "numOfRows": rows,
                         "business": business, "callApiId": 1060}).json()["body"]
        batch = (body.get("items") or {}).get("item") or []
        if isinstance(batch, dict):
            batch = [batch]
        items += batch
        if not batch or len(items) >= int(body["totalCount"]):
            return items
        page += 1


if __name__ == "__main__":
    for b in sys.argv[1:] or ["제조업"]:
        data = collect(b)
        save_json(RAW / "accident_cases" / f"{b}.json", data)
        print(b, len(data))
