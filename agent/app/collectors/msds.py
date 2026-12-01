"""MSDS 조회 → data/raw/msds/<물질명>.json

공장 시나리오(H-CHEM-01, H-FIRE-01)에 쓸 물질. 응답은 XML.
"""
import xml.etree.ElementTree as ET

from .common import DATA_KEY, RAW, get, save_json

B = "https://apis.data.go.kr/B552468/msdschem1"
CHEMICALS = ["톨루엔", "아세톤", "황산"]
SECTIONS = {f"{n:02d}": f"/getChemDetail{n:02d}1" for n in range(1, 17)}


def items(xml_text: str) -> list[dict]:
    root = ET.fromstring(xml_text)
    return [{c.tag: (c.text or "") for c in it} for it in root.iter("item")]


def find_chem(name: str) -> dict:
    rows = items(get(B + "/getChemList001", {"serviceKey": DATA_KEY, "searchWrd": name,
                                             "searchCnd": 0, "numOfRows": 20, "pageNo": 1}).text)
    exact = [r for r in rows if r.get("chemNameKor") == name]
    if not exact:
        raise LookupError(f"{name}: {[r.get('chemNameKor') for r in rows]}")
    return exact[0]


if __name__ == "__main__":
    for name in CHEMICALS:
        meta = find_chem(name)
        detail = {}
        for no, path in SECTIONS.items():
            detail[no] = items(get(B + path, {"serviceKey": DATA_KEY, "chemId": meta["chemId"]}).text)
        save_json(RAW / "msds" / f"{name}.json", {"meta": meta, "sections": detail})
        print(name, meta["chemId"], "ok")
