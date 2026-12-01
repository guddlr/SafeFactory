"""안전보건자료 링크 서비스 수집 → data/raw/media/media.json (한국어 자료 전체)

개발계정 일 1,000건 제한: 100건씩 받으면 약 80회 호출.
"""
from .common import DATA_KEY, RAW, get, save_json

URL = "https://apis.data.go.kr/B552468/selectMediaList01/getselectMediaList01"


def collect(rows: int = 100) -> list[dict]:
    out, page = [], 1
    while True:
        body = get(URL, {"serviceKey": DATA_KEY, "ctgr04_kr": "Y", "pageNo": page,
                         "numOfRows": rows, "callApiId": 1030}).json()["body"]
        batch = (body.get("items") or {}).get("item") or []
        if isinstance(batch, dict):
            batch = [batch]
        out += batch
        if not batch or len(out) >= int(body["totalCount"]):
            return out
        page += 1


if __name__ == "__main__":
    data = collect()
    save_json(RAW / "media" / "media.json", data)
    print("media", len(data))
