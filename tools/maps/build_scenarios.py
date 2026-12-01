"""상황 맵 생성 → shared/scenarios/s01.json ~ s13.json (11~13: 2026-12-01 화재·전기·화학 틀 추가)

각 상황 = 공장 내부 배치(맵) 1개 + 숨은 문제 1개. 배경은 실제 공장처럼 정상 설비·자재로 채운다.
위험요소 정답·상태는 data/library/hazards.json, 근거 조문은 data/library/law_mapping.json,
사고사례는 data/raw/accident_cases/제조업.json(수집본)에서 키워드로 1건 골라 해설에 넣는다.

좌표: 공장 바닥 중심 원점, x ±11.8(옆벽 안쪽), z ±19.8(앞·뒤벽 안쪽). 모델 정면 = +Z,
yaw(도) 만큼 Y축 회전 → yaw 90 이면 정면이 +X.  기둥: 옆벽 z = 0, ±6, ±12, ±18 / 뒷벽 x = 0, ±6.
창문(옆벽): z = ±3, ±9, ±15 (높이 1.2~2.6 m).  뒷벽 출입구: x = 1~5.

python tools/maps/build_scenarios.py
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "shared" / "scenarios"
LIB = {h["id"]: h for h in json.loads((ROOT / "data/library/hazards.json").read_text(encoding="utf-8"))}
LAW = json.loads((ROOT / "data/library/law_mapping.json").read_text(encoding="utf-8"))
CASES_PATH = ROOT / "data/raw/accident_cases/제조업.json"
CASES = json.loads(CASES_PATH.read_text(encoding="utf-8")) if CASES_PATH.exists() else []

WALL_X, WALL_Z = 11.8, 19.8

# 모델별 화면 이름 (위험 여부를 드러내지 않는 중립 이름)
NAMES = {
    "hazards/press.glb": "프레스", "hazards/conveyor.glb": "컨베이어", "hazards/forklift_aisle.glb": "지게차 통로",
    "hazards/platform_edge.glb": "작업발판", "hazards/floor_opening.glb": "바닥", "hazards/ladder.glb": "이동식 사다리",
    "hazards/welding_zone.glb": "용접 작업대", "hazards/chem_shelf.glb": "약품 선반", "hazards/electric_panel.glb": "분전함",
    "hazards/stack.glb": "적재물", "hazards/gas_cylinders.glb": "가스 용기 보관대",
    "hazards/co2_drum.glb": "CO₂ 용접기·공드럼통 작업 자리",
    "hazards/pipeline_opening.glb": "배관 사이 개구부",
    "hazards/portable_tool.glb": "연마 작업 자리", "hazards/confined_tank.glb": "저장탱크", "props/workbench.glb": "작업대", "props/tool_cabinet.glb": "공구함",
    "props/pallet_rack.glb": "팔레트 랙", "props/parts_bins.glb": "부품 상자", "props/hand_cart.glb": "대차",
    "props/fire_ext.glb": "소화기", "props/trash_bins.glb": "분리수거함", "props/drums_pallet.glb": "드럼",
    "props/cnc.glb": "가공기", "props/die_rack.glb": "금형 랙", "props/partition.glb": "칸막이",
    "props/weld_screen.glb": "차광막", "props/sign_stand.glb": "입간판", "props/wall_sign.glb": "표지판",
    "props/lamp_box.glb": "조명 박스", "props/forklift.glb": "지게차",
    "props/crane_runway.glb": "크레인 레일", "props/crane_bridge.glb": "천장크레인", "props/hydrant.glb": "옥내소화전",
    "props/exit_sign.glb": "비상구 유도등", "props/exit_sign_l.glb": "비상구 유도등", "props/safety_board.glb": "안전보건 게시판",
    "props/press_raw.glb": "철판 블랭크(원자재)", "props/press_done.glb": "성형 브라켓(가공품)",
    "props/cnc_raw.glb": "환봉(원자재)", "props/cnc_done.glb": "가공 플랜지(가공품)",
    "props/weld_raw.glb": "철판·각관(원자재)", "props/weld_done.glb": "용접 프레임(가공품)",
    "props/assy_raw.glb": "부품 상자", "props/assy_done.glb": "완제품 박스",
    "props/bollard.glb": "볼라드", "props/guard_fence.glb": "안전펜스", "props/pallet_jack.glb": "핸드 파레트 트럭",
    "characters/worker.glb": "작업자", "characters/worker_reach.glb": "작업자", "characters/worker_walk.glb": "작업자",
    "characters/worker_overhead.glb": "작업자", "characters/worker_weld.glb": "용접공",
}
SAFE_WORKER = {"hair": False, "helmet": True, "harness": False}


# 쌓인 양이 물건마다 다르게: 모델 → (층 수, 최소 층). 층은 fill_1(맨 아래)부터. 금형 랙은 slot_1~9 칸마다 따로.
FILL = {"press_raw": (5, 1), "press_done": (4, 0), "cnc_raw": (4, 1), "cnc_done": (4, 0), "weld_raw": (4, 1),
        "weld_done": (4, 1), "assy_raw": (4, 1), "assy_done": (8, 1)}


def _fill_nodes(model, x, z):
    """자리(x, z)로 정해지는 난수 → 같은 맵은 항상 같은 모습, 물건마다 양은 제각각."""
    import zlib
    stem = model.split("/")[-1].removesuffix(".glb")
    h = zlib.crc32(f"{stem}:{x:.2f}:{z:.2f}".encode())
    if stem in FILL:
        n, lo = FILL[stem]
        k = lo + h % (n - lo + 1)
        return {f"fill_{i}": i <= k for i in range(1, n + 1)}
    if stem == "die_rack":
        keep = 0.25 + (h % 100) / 100 * 0.75          # 랙마다 25~100 % 채움
        return {f"slot_{i}": ((h >> (i * 3)) % 100) / 100 < keep for i in range(1, 10)}
    return {}


SQUARE = {"props/hand_cart.glb", "props/tool_cabinet.glb", "props/parts_bins.glb", "props/trash_bins.glb"}


def prop(model, x, z, yaw=0, y=0.0, nodes=None, name=None):
    """정상 설비·자재. 위험요소 모델을 배경으로 쓰면 라이브러리의 안전 상태로 둔다."""
    if nodes is None:
        lib = next((h for h in LIB.values() if h["model"] == model and h.get("safe_state")), None)
        nodes = dict(lib["safe_state"]) if lib else ({} if not model.startswith("characters/") else dict(SAFE_WORKER))
    if model in SQUARE:  # 실제 공장처럼 벽·통로와 나란히 (비스듬히 세워 두지 않음)
        yaw = round(yaw / 90) * 90
    nodes = dict(nodes)
    nodes.update(_fill_nodes(model, x, z))
    return {"model": model, "pos": [round(x, 3), round(y, 3), round(z, 3)], "yaw": yaw, "nodes": nodes,
            "name": name or NAMES.get(model, "물체")}


POSE_ANIM = {"stand": "inspect", "reach": "work", "walk": "walk", "weld": "weld", "overhead": "work"}


def worker(pose, x, z, yaw=0, y=0.0, path=None):
    """정상 작업자 (문제 상황 아님) — 자세에 맞는 동작으로 움직인다. path 가 있으면 그 경로를 따라 걷는다(순환)."""
    p = prop(f"characters/{'worker' if pose == 'stand' else 'worker_' + pose}.glb", x, z, yaw, y, dict(SAFE_WORKER))
    p["anim"] = POSE_ANIM[pose]
    if path:
        p["path"] = [list(pt) for pt in path]
    return p


def walker(path, carry=False):
    """통로를 따라 오가는 작업자. path 는 [(x, z), ...] — 다른 물체와 겹치지 않는 빈 통로로 잡을 것.
    carry=True 면 박스를 들고 걷는다(박스 들고 걷기 동작 + 손에 박스)."""
    p = worker("walk", path[0][0], path[0][1], path=path)
    if carry:
        p["carry"] = True
    return p


def seated(x, z, yaw):
    """컴퓨터 앞 작업반장 (맵마다 1명, 노란 안전모) — 의자·책상·컴퓨터를 가져옴. 정면(yaw 방향)으로 약 1 m 비워 둘 것."""
    p = worker("reach", x, z, yaw)
    p["foreman"] = True
    p["name"] = "작업반장"
    return p


def standing(x, z, yaw):
    """서서 점검·대기하는 작업자 (둘러보기·가리키기)."""
    return worker("stand", x, z, yaw)


def hauler(route, pick_face):
    """자재 운반 작업자: route[0]에서 pick_face 쪽을 보고 박스를 집어(손에 부착) → route 를 따라 들고 가서
    마지막 점에서 내려놓고(바닥으로 낙하) → 되돌아옴. 경로는 빈 통로로 잡을 것."""
    p = worker("walk", route[0][0], route[0][1])
    p["anim"] = "haul"
    p["route"] = [list(pt) for pt in route]
    p["pickFace"] = list(pick_face)
    return p


def moving(p, path, speed):
    """경로를 따라 움직이는 차량 (지게차 등)."""
    p["path"] = [list(pt) for pt in path]
    p["speed"] = speed
    return p


def zone(x0, z0, x1, z1, color="#f5c518"):
    return {"x": round((x0 + x1) / 2, 2), "z": round((z0 + z1) / 2, 2), "w": round(abs(x1 - x0), 2),
            "d": round(abs(z1 - z0), 2), "color": color}


def law_refs(hid):
    refs = LAW.get(hid, {}).get("refs", [])
    return [{"law": r["law"], "article": r["article"], "title": r["title"],
             "excerpt": " ".join(r["text"].split())[:170] + "…"} for r in refs[:2]]


def find_case(keywords, must=()):
    """제목(keyword)에 keywords 중 하나가 있고, 제목+본문에 must 중 하나가 있는 사례 (must 비면 조건 없음)."""
    def ok(c):
        text = (c.get("keyword") or "") + " " + (c.get("contents") or "")
        return not must or any(m in text for m in must)
    for field in ("keyword", "contents"):
        for kw in keywords:
            for c in CASES:
                if kw in (c.get(field) or "") and ok(c):
                    return {"title": (c.get("keyword") or "").strip(),
                            "summary": " ".join((c.get("contents") or "").split())[:220]}
    return None


def hazard(hid, x, z, yaw=0, attach=(), neutral=None):
    h = LIB[hid]
    e = {"id": hid, "model": h["model"], "name": NAMES[h["model"]], "pos": [x, 0, z], "yaw": yaw,
         "state": dict(h["unsafe_state"]), "fix": h["fixes"], "sif": h["sif"], "attach": list(attach)}
    if h.get("ordered"):
        e["ordered"] = True
    if neutral:
        e["neutral"] = neutral
    return e


def attach(pose, x, y, z, yaw=0, nodes=None, task=None):
    """위험 물체에 딸린 사람 (위험 물체 기준 로컬 좌표). 클릭하면 위험 물체가 선택된다."""
    m = f"characters/{'worker' if pose == 'stand' else 'worker_' + pose}.glb"
    out = {"model": m, "pos": [x, y, z], "yaw": yaw, "nodes": nodes or dict(SAFE_WORKER)}
    if task:
        out["task"] = task
    return out


PERSON_NEUTRAL = ["instruct_worker"]


def scenario(n, title, area, briefing, hz, props, zones, camera, case_kw, case_must=()):
    h = LIB[hz["id"]]
    return {
        "id": f"s{n:02d}", "order": n, "title": title, "area": area, "briefing": briefing,
        "camera": camera, "hazard": hz, "props": props, "zones": zones,
        "explain": {"unsafe": h["unsafe"], "fix": h["fix"], "type": h["type"], "sif": h["sif"],
                    "law": law_refs(hz["id"]), "case": find_case(case_kw, case_must)},
    }


S = []

# ------------------------------------------------------------------ 1 프레스 작업장
props = [prop("hazards/press.glb", -6, z, 90) for z in (-10, 2, 8)]
props += [prop("props/die_rack.glb", 5.5, -13, -90), prop("props/die_rack.glb", 5.5, -10.5, -90),
          prop("props/parts_bins.glb", 2.5, -6, 0), prop("props/parts_bins.glb", 2.5, 0.5, 0),
          prop("props/workbench.glb", 11.2, -1.5, -90), prop("props/tool_cabinet.glb", 11.1, 1.2, -90),
          prop("hazards/stack.glb", 8, 6), prop("hazards/stack.glb", 8, 7.6), prop("props/hand_cart.glb", 3, 5, 30),
          prop("props/fire_ext.glb", -11.1, 4.5, 90), prop("props/sign_stand.glb", 1.5, 12, 0),
          prop("props/wall_sign.glb", -11.78, 10.5, 90), prop("props/trash_bins.glb", 11.0, 13, -90),
          worker("stand", 3.2, -2.5, -110), walker([(-1, -14), (-1, 10), (1, 10), (1, -14)], carry=True)]
props += [prop("hazards/press.glb", 7.5, z, -90) for z in (-4, 2)]
props += [standing(6.0, -4, 90), standing(6.0, 2, 90), seated(10.4, -8, 0), standing(-3.2, 4.5, -90),
          walker([(9.2, 12), (9.2, -14)], carry=True), prop("props/parts_bins.glb", 10.9, 5, -90)]
zones = [zone(-7.3, z - 1.6, -4.0, z + 1.6) for z in (-10, -4, 2, 8)] + [zone(6.6, z - 1.6, 8.6, z + 1.2) for z in (-4, 2)]
S.append(scenario(1, "프레스 작업장", "프레스 라인", "프레스 4대가 돌아가는 작업장입니다. 위험한 곳 1곳을 찾아 고치세요.",
                  hazard("H-CAUGHT-02", -6, -4, 90, [attach("reach", 0.25, 0, 0.8, 180)], PERSON_NEUTRAL),
                  props, zones, {"pos": [4, 2.4, 14], "target": [-3, 1.0, -2]}, ["프레스"], ["정비", "청소", "금형", "전원"]))

# ------------------------------------------------------------------ 2 포장 라인
props = [prop("hazards/conveyor.glb", -2, z, 90) for z in (-12, -9, -3, 0)]
# 앉아서 일하는 작업자(z -11, 1.5)는 자기 작업 책상·의자를 가져오므로 서서 쓰는 포장대는 가운데 하나만
props += [prop("props/workbench.glb", 1.6, z, -90) for z in (-4.5,)]
props += [standing(0.75, -11, -90), standing(0.75, 1.5, -90),
          prop("hazards/stack.glb", -2, 4.5), prop("hazards/stack.glb", -0.4, 4.5), prop("props/hand_cart.glb", 3.5, -7, 10),
          prop("props/pallet_rack.glb", -10.6, -14.5, 90), prop("props/pallet_rack.glb", -10.6, -10.5, 90),
          prop("props/pallet_rack.glb", -10.6, -6.5, 90), prop("props/parts_bins.glb", 4, 3, -90),
          prop("props/fire_ext.glb", 11.1, -3.5, -90), prop("props/trash_bins.glb", 8, 10, 0),
          prop("props/sign_stand.glb", 5, 12, 0), prop("props/wall_sign.glb", 11.78, 4.5, -90),
          walker([(6, -14), (6, 8), (8, 8), (8, -14)]),
          hauler([(2.45, -4.5), (2.45, 3.4), (0.7, 3.4)], (4, -4.5))]
props += [seated(9.3, -12, 90), prop("hazards/stack.glb", 10.5, 4), prop("hazards/stack.glb", 10.5, 5.6),
          standing(4.5, -1, -90), prop("props/tool_cabinet.glb", 11.1, -9, -90)]
zones = [zone(-2.8, -13.6, -1.2, 1.6), zone(-3.0, 3.6, 0.6, 5.4)]
S.append(scenario(2, "포장 라인", "컨베이어 포장 라인", "제품을 박스에 담아 옮기는 포장 라인입니다. 위험한 곳 1곳을 찾아 고치세요.",
                  hazard("H-CAUGHT-01", -2, -6, 90, [attach("reach", -0.6, 0, 0.75, 180)], PERSON_NEUTRAL),
                  props, zones, {"pos": [6, 2.4, 10], "target": [-1, 1.0, -4]}, ["컨베이어"]))

# ------------------------------------------------------------------ 3 출하장
props = []
for s, x in ((1, -10.6), (-1, 10.6)):
    props += [prop("props/pallet_rack.glb", x, z, 90 * s) for z in (-15.5, -12.5, -9.5, -6.5, 6.5, 9.5)]
props += [prop("hazards/stack.glb", x, z) for x, z in ((-0.5, -15.5), (1.2, -15.5), (6.2, -15.5), (6.2, -13.8), (-0.5, -13.8))]
props += [moving(prop("props/forklift.glb", 6.5, 6, 180), [(6.5, 6), (6.5, -10), (8, -10), (8, 6)], 1.6),
          prop("props/hand_cart.glb", -5, 4, 15), prop("props/hand_cart.glb", -6, 7, -10),
          prop("props/fire_ext.glb", 8.6, 12.5, -90), prop("props/sign_stand.glb", -3, 12, 0), prop("props/trash_bins.glb", 8.6, 15, -90),
          worker("stand", -5, -14, 60), walker([(-8.5, -15), (-8.5, 10)])]
props += [walker([(-4, -10), (-4, 2)], carry=True), standing(2.6, -11, 180),
          prop("hazards/stack.glb", -3, 9.5), prop("hazards/stack.glb", -1.4, 9.5),
          hauler([(4.5, -12), (4.5, -8.5)], (4.5, -14)), seated(-7, -3, 90)]
zones = [zone(-1.4, -16.4, 7.2, -12.9)]
S.append(scenario(3, "출하장", "물류 출하장", "지게차가 짐을 나르는 출하장입니다. 위험한 곳 1곳을 찾아 고치세요.",
                  hazard("H-HIT-01", 0, -3, 0, [attach("walk", 2.1, 0, -1.2, 0)], PERSON_NEUTRAL),
                  props, zones, {"pos": [-3, 2.6, 12], "target": [1, 1.0, -3]}, ["지게차"]))

# ------------------------------------------------------------------ 4 2층 작업대
props = [prop("props/cnc.glb", 6.5, z, -90) for z in (-12, -8, -4, 0)]
props += [prop("props/tool_cabinet.glb", 3.5, -10, 90), prop("props/workbench.glb", -4, 3, 0),
          prop("props/parts_bins.glb", -0.5, -1, 0), prop("hazards/stack.glb", -9.5, 4), prop("hazards/stack.glb", -9.5, 5.6),
          prop("hazards/ladder.glb", -0.8, -8.5, -20), prop("hazards/platform_edge.glb", -6, 10, 180),
          prop("props/fire_ext.glb", -11.1, -2, 90), prop("props/wall_sign.glb", 11.78, 4.5, -90),
          prop("props/sign_stand.glb", 2, 12, 0), worker("stand", 4.4, -6, 90), walker([(2, -14), (2, 8)])]
props += [standing(5.1, -12, 90), standing(5.1, 0, 90), seated(-8.5, -1, 90)]
zones = [zone(-5.6, -7.2, -1.8, -4.4), zone(4.9, -13.3, 8.1, 1.3)]
S.append(scenario(4, "2층 작업대", "가공 라인 옆 작업대", "가공기 옆 높은 작업대에서 작업 중입니다. 위험한 곳 1곳을 찾아 고치세요.",
                  hazard("H-FALL-02", -4, -6, 0, [attach("stand", 0.5, 2.0, 0.5, 0)], PERSON_NEUTRAL),
                  props, zones, {"pos": [3, 2.4, 8], "target": [-3.5, 1.6, -5]}, ["작업발판", "난간", "추락"]))

# ------------------------------------------------------------------ 5 설비 보수 구역
props = [prop("props/cnc.glb", -6.5, z, 90) for z in (-12, -8, -4, 0, 4)]
props += [prop("props/partition.glb", 5.6, z, 90) for z in (-7, -5, -3)]
props += [prop("props/workbench.glb", 11.2, -4.5, -90), prop("props/tool_cabinet.glb", 11.1, -1.8, -90),
          prop("props/parts_bins.glb", 4, 2.5, 0), prop("props/drums_pallet.glb", 9, 8), prop("props/hand_cart.glb", 0, 6, 20),
          prop("props/sign_stand.glb", 2, 10, 0), prop("props/fire_ext.glb", 11.1, -8, -90), prop("props/trash_bins.glb", -10.9, 9, 90),
          worker("stand", 3.6, -1.2, -140), prop("hazards/floor_opening.glb", -2.5, 9),
          walker([(-3.5, -14), (-3.5, 7)])]
props += [prop("props/cnc.glb", 8.5, z, -90) for z in (-14.2, -10.2)]
props += [standing(7.3, -14.2, 90), standing(7.3, -10.2, 90), standing(-5.1, -12, -90), standing(-5.1, 0, -90),
          walker([(6.5, -17), (6.5, -1)], carry=True), seated(9.5, 2.5, 180)]
zones = [zone(-0.5, -8, 6.6, 0), zone(-7.6, -13.3, -5.4, 5.3)]
S.append(scenario(5, "배관 라인 변경 작업", "배관 연결부 정비 구역", "배관 연결부를 분리하고 라인을 변경하는 작업 구역입니다. 위험한 곳 1곳을 찾아 이동 중 추락을 예방하세요.",
                  hazard("H-FALL-01", 7, -4, 0, neutral=['instruct_worker']), props, zones, {"pos": [3.7, 3.7, 1], "target": [6.5, 1.6, -3.7]}, ["배관 밟고", "배관 라인 변경"]))

# ------------------------------------------------------------------ 6 조명 교체 작업
props = [prop("props/workbench.glb", 3.5, z, 0) for z in (-12, -8, -4, 0)]
props += [prop("props/parts_bins.glb", 6.2, z, -90) for z in (-12, -8, -4)]
props += [prop("props/lamp_box.glb", -2.2, -4.5, 20), prop("props/tool_cabinet.glb", -1, -8.5, 30),
          prop("hazards/stack.glb", -9.5, 2), prop("hazards/stack.glb", -9.5, 3.6), prop("hazards/ladder.glb", -8, -14, 90),
          prop("props/fire_ext.glb", 11.1, 2, -90), prop("props/sign_stand.glb", 0, 10, 0), prop("props/wall_sign.glb", -11.78, -4.5, 90),
          prop("props/trash_bins.glb", 10.9, 10, -90), walker([(0.8, -14), (0.8, 6)])]
props += [seated(8.7, -7.25, 180)]
props += [standing(3.5, z + 0.9, 180) for z in (-12, -8, -4, 0)] + [walker([(-5, -14), (-5, 6)], carry=True)]
zones = [zone(1.9, -13.2, 7.0, 1.0), zone(7.9, -8.6, 9.5, -6.6)]
S.append(scenario(6, "조명 교체 작업", "조립 작업장", "조립 작업장에서 천장 조명을 교체하고 있습니다. 위험한 곳 1곳을 찾아 고치세요.",
                  hazard("H-FALL-03", -3, -6, 0, [attach("overhead", 0, 1.2, 0.25, 180, task="ceiling_light")], PERSON_NEUTRAL),
                  props, zones, {"pos": [2, 2.4, 8], "target": [-2.5, 2.0, -6]}, ["사다리"]))

# ------------------------------------------------------------------ 7 용접 작업장
props = [prop("hazards/welding_zone.glb", -5, z, 0) for z in (-1, 6)]
props += [worker("weld", -4.9, z + 0.55, 180) for z in (-1, 6)]
props += [prop("props/weld_screen.glb", x, z, 0) for z in (-4.5, 2.5) for x in (-6.2, -4.1)]
props += [prop("props/drums_pallet.glb", 8.5, 12), prop("props/fire_ext.glb", -1.6, -8, -90), prop("props/fire_ext.glb", -1.6, 3, -90),
          prop("props/workbench.glb", 11.2, -8, -90), prop("props/tool_cabinet.glb", 11.1, -5.2, -90), prop("hazards/stack.glb", 8, 3),
          prop("props/sign_stand.glb", 3, 12, 0), prop("props/trash_bins.glb", 10.9, 8, -90), prop("props/hand_cart.glb", 3, -3, -15),
          walker([(1, -12), (1, 10)])]
props += [seated(8.5, -12, 90), standing(4, 6, -90), walker([(5, -14), (5, 10)], carry=True),
          prop("props/parts_bins.glb", 9.8, 0.5, -90)]
zones = [zone(-7.3, -10, -2.6, 8.6, "#e87722")]
S.append(scenario(7, "용접 작업장", "용접 부스", "용접 부스 3곳이 있는 작업장입니다. 위험한 곳 1곳을 찾아 고치세요.",
                  hazard("H-FIRE-01", -5, -8, 0, [attach("weld", 0.1, 0, 0.55, 180)], PERSON_NEUTRAL),
                  props, zones, {"pos": [4, 2.4, 6], "target": [-4.5, 1.0, -6]}, ["화재", "폭발", "용접"], ["불티", "화재", "폭발"]))

# ------------------------------------------------------------------ 8 약품 보관실
props = [prop("hazards/chem_shelf.glb", -11.2, z, 90) for z in (-16.9, -13.5)]
props += [prop("props/partition.glb", -6, z, 90) for z in (-18.8, -16.8, -14.8)]
props += [prop("props/partition.glb", x, -12.1, 0) for x in (-10.8, -8.8)]
props += [prop("props/drums_pallet.glb", -8.4, -18.6), prop("props/fire_ext.glb", -6.6, -12.8, 180),
          prop("props/cnc.glb", 6.5, -12, -90), prop("props/cnc.glb", 6.5, -8, -90), prop("props/workbench.glb", 1, -6, 0),
          prop("props/parts_bins.glb", 2, -10, 90), prop("props/sign_stand.glb", -3, -4, 0), prop("hazards/stack.glb", 8, 6),
          walker([(-1.5, -11), (-1.5, 8)])]
props += [standing(5.1, -12, 90), standing(5.1, -8, 90), seated(-8.6, -6, 90),
          prop("props/workbench.glb", -6, 2, 0), standing(-6, 2.9, 180), prop("props/workbench.glb", -6, 6, 0), standing(-6, 6.9, 180),
          prop("props/pallet_rack.glb", 10.6, 0.5, -90), prop("props/pallet_rack.glb", 10.6, 10, -90),
          walker([(4, -17), (4, 10)], carry=True)]
zones = [zone(-11.8, -19.8, -6, -12.1, "#2a7de1")]
S.append(scenario(8, "약품 보관실", "화학물질 보관실", "세척제·도료를 보관하는 약품 보관실입니다. 위험한 곳 1곳을 찾아 고치세요.",
                  hazard("H-CHEM-01", -11.2, -15.2, 90), props, zones, {"pos": [-3, 2.2, -7], "target": [-9, 1.2, -15]},
                  ["화학", "중독", "누출"]))

# ------------------------------------------------------------------ 9 전기실 앞 통로
props = [prop("hazards/electric_panel.glb", x, -WALL_Z, 0) for x in (7, 9.2)]
props += [prop("props/cnc.glb", -6.5, z, 90) for z in (-12, -8, -4)]
props += [prop("props/hand_cart.glb", 4, -12, 80), prop("hazards/stack.glb", 2, -6), prop("props/parts_bins.glb", -2, -10, 90),
          prop("props/fire_ext.glb", 10.9, -18.8, -90), prop("props/workbench.glb", 11.2, -10, -90), prop("props/tool_cabinet.glb", 11.1, -7.4, -90),
          prop("props/sign_stand.glb", 3, -2, 0), prop("props/trash_bins.glb", -10.9, 6, 90), walker([(5.5, -16), (5.5, 4)])]
props += [prop("props/cnc.glb", -6.5, z, 90) for z in (0, 4)]
props += [standing(-5.1, -12, -90), standing(-5.1, 0, -90), seated(8.0, -13, -90),
          walker([(-3.2, -16), (-3.2, 2)], carry=True)]
zones = [zone(6.2, -19.8, 10.6, -17.4, "#e03a3a")]
S.append(scenario(9, "전기실 앞 통로", "배전반 앞 통로", "분전함이 모여 있는 통로입니다. 위험한 곳 1곳을 찾아 고치세요.",
                  hazard("H-ELEC-01", 8.1, -WALL_Z, 0), props, zones, {"pos": [6, 1.9, -11], "target": [8, 1.3, -19]},
                  ["감전", "분전"]))

# ------------------------------------------------------------------ 10 자재 창고
props = []
for s, x in ((1, -10.6), (-1, 10.6)):
    props += [prop("props/pallet_rack.glb", x, z, 90 * s) for z in (-15.5, -12.5, -9.5, -6.5, -3.5)]
grid = [(x, z) for x in (-5, -3.4, 0.4, 2.0, 3.6) for z in (-13, -11.4, -8, -6.4)]
props += [prop("hazards/stack.glb", x, z) for x, z in grid if (x, z) != (2.0, -8)]
props += [moving(prop("props/forklift.glb", -6, 5, 90), [(-6, 5.2), (6, 5.2), (6, 7.6), (-6, 7.6)], 1.6),
          prop("props/hand_cart.glb", 5, 2.6, -20), prop("props/hand_cart.glb", -2, 3.4, 10),
          prop("props/fire_ext.glb", 8.6, 9, -90), prop("props/sign_stand.glb", 0, 11, 0), prop("props/trash_bins.glb", 8.6, 13, -90),
          worker("stand", -1.2, -2, 200), walker([(-7.5, -14), (-7.5, 2)]),
          hauler([(2.8, -4.8), (2.8, 0.6), (4.6, 0.6)], (4, -4.8))]
props += [walker([(7.5, -16), (7.5, 2)], carry=True), standing(-6.5, -15, 90), seated(7, 12, 180)]
zones = [zone(-5.8, -13.8, -2.6, -5.6), zone(-0.4, -13.8, 4.4, -5.6)]
S.append(scenario(10, "자재 창고", "팔레트 적재 창고", "박스 자재를 쌓아 두는 창고입니다. 위험한 곳 1곳을 찾아 고치세요.",
                  hazard("H-COLL-01", 2.0, -8, 0), props, zones, {"pos": [0, 2.5, 8], "target": [1, 1.2, -8]},
                  ["적재", "무너", "깔림"]))

# ------------------------------------------------------------------ 11~13 (2026-12-01 추가 틀: 사고 유형별 틀이 1개뿐이던 화재·전기·화학)
# 실제 배치는 factory_layouts.apply_layout 의 n==11~13 에서 정한다. 여기서는 위험요소·딸린 사람·해설만.
S.append(scenario(11, "CO₂ 드럼 절단 작업장", "공드럼통 구멍 가공 작업", "신나를 담았던 공드럼통에 CO₂ 용접기로 구멍을 내는 현장입니다. 위험한 곳 1곳을 찾아 화재·폭발을 예방하세요.",
                  hazard("H-FIRE-02", -10.6, -6, 90, neutral=['instruct_worker']), [], [], {"pos": [-6.2, 2.6, -3.4], "target": [-9.3, 1.0, -7.1]},
                  ["공드럼통 용단", "드럼통"], ["폭발"]))
S.append(scenario(12, "설비 정비 구역", "이동식 전동공구 작업", "그라인더 같은 이동식 전동공구로 정비하는 구역입니다. 위험한 곳 1곳을 찾아 고치세요.",
                  hazard("H-ELEC-02", -6.5, -4, 0, [attach("stand", 0.0, 0, 0.72, 180)], PERSON_NEUTRAL), [], [],
                  {"pos": [2, 2.8, 6], "target": [-6.5, 0.8, -4]}, ["누전", "외함", "전선", "전동"], ["감전"]))
S.append(scenario(13, "탱크 정비 구역", "밀폐공간 저장탱크", "저장탱크 내부를 청소하려고 맨홀을 연 정비 구역입니다. 위험한 곳 1곳을 찾아 고치세요.",
                  hazard("H-CHEM-02", -6.5, -8, 0, [attach("reach", 0.0, 0, 1.75, 180)], PERSON_NEUTRAL), [], [],
                  {"pos": [2, 2.8, 2], "target": [-6.5, 1.0, -7]}, ["질식", "밀폐", "탱크"]))

# ------------------------------------------------------------------ 겹침 검사
# 모델별 바닥 차지 범위 (로컬 xmin, xmax, zmin, zmax, m). yaw 로 돌린 뒤 축정렬 사각형으로 비교한다.
FOOT = {
    "press": (-1.4, 0.95, -0.75, 0.7), "conveyor": (-1.6, 1.6, -0.35, 0.85), "cnc": (-1.7, 1.15, -0.95, 0.85),
    "workbench": (-0.9, 0.9, -0.4, 0.4), "tool_cabinet": (-0.4, 0.4, -0.25, 0.25), "pallet_rack": (-1.4, 1.4, -0.6, 0.6),
    "stack": (-0.6, 0.6, -0.6, 0.6), "parts_bins": (-0.45, 0.45, -0.3, 0.3), "hand_cart": (-0.65, 0.65, -0.4, 0.4),
    "fire_ext": (-0.25, 0.25, -0.15, 0.15), "trash_bins": (-0.55, 0.55, -0.25, 0.25), "drums_pallet": (-0.65, 0.65, -0.65, 0.65),
    "die_rack": (-0.8, 0.8, -0.35, 0.35), "partition": (-1, 1, -0.15, 0.15), "weld_screen": (-1, 1, -0.3, 0.3),
    "sign_stand": (-0.2, 0.2, -0.2, 0.2), "forklift": (-0.6, 0.6, -1.3, 2.3), "floor_opening": (-0.5, 0.5, -0.5, 0.5), "pipeline_opening":(-1.75,1.75,-1.4,2.8),
    "ladder": (-0.7, 0.7, -0.5, 0.5), "platform_edge": (-1.2, 3.7, -0.8, 0.8), "welding_zone": (-1.6, 1.5, -1.2, 0.9),
    "chem_shelf": (-0.75, 0.95, -0.6, -0.1), "electric_panel": (-0.35, 0.35, 0, 0.9), "lamp_box": (-0.3, 0.3, -0.3, 0.3),
    "forklift_aisle": (-1.6, 2.8, -4, 4),
    "gas_cylinders": (-0.6, 0.6, -0.35, 0.55), "co2_drum": (-.85,1.65,.65,2.3), "portable_tool": (-1.32, 0.55, -0.5, 0.55), "confined_tank": (-2.05, 2.05, -1.0, 2.25),
    "hydrant": (-0.4, 0.4, 0, 1.0), "safety_board": (-1.0, 1.0, 0, 0.8), "bollard": (-0.13, 0.13, -0.13, 0.13),
    "guard_fence": (-1.0, 1.0, -0.1, 0.1), "pallet_jack": (-0.38, 0.38, -0.6, 0.8),
    "press_raw": (-0.56, 0.56, -0.56, 0.56), "press_done": (-0.42, 0.42, -0.32, 0.32), "cnc_raw": (-0.68, 0.68, -0.4, 0.4),
    "cnc_done": (-0.42, 0.42, -0.3, 0.3), "weld_raw": (-0.67, 0.67, -0.5, 0.5), "weld_done": (-0.52, 0.52, -0.45, 0.45),
    "assy_raw": (-0.3, 0.3, -0.2, 0.22), "assy_done": (-0.56, 0.56, -0.56, 0.56),
    "_stand": (-0.3, 0.3, -0.3, 0.3), "_seated": (-0.6, 0.6, -0.45, 1.0),
}


def _rect(foot, x, z, yaw):
    c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    x0, x1, z0, z1 = foot
    pts = [(px * c + pz * s, -px * s + pz * c) for px in (x0, x1) for pz in (z0, z1)]
    return (x + min(p[0] for p in pts), x + max(p[0] for p in pts), z + min(p[1] for p in pts), z + max(p[1] for p in pts))


def check_overlaps(sc):
    """고정 물체끼리 겹침, 걷는 사람·지게차 경로가 물체를 지나가는지 검사해 경고를 돌려준다."""
    rects, paths = [], []
    items = list(sc["props"]) + [sc["hazard"]]
    for i, p in enumerate(items):
        stem = p["model"].split("/")[-1].removesuffix(".glb")
        x, _, z = p["pos"]
        label = f"{p.get('name', stem)}#{i}({x},{z})"
        route = p.get("path") or p.get("route")
        if p.get("overhead"):
            continue
        if route:
            paths.append((label, route, 0.6 if stem == "forklift" else 0.3, "route" in p))
            continue
        if stem.startswith("worker"):
            stem = "_seated" if p.get("anim") == "work" else "_stand"
        if stem not in FOOT:
            continue
        rects.append((label, _rect(FOOT[stem], x, z, p.get("yaw", 0))))
    warn = []
    for a in range(len(rects)):
        for b in range(a + 1, len(rects)):
            (la, ra), (lb, rb) = rects[a], rects[b]
            if min(ra[1], rb[1]) - max(ra[0], rb[0]) > 0.05 and min(ra[3], rb[3]) - max(ra[2], rb[2]) > 0.05:
                warn.append(f"겹침: {la} ↔ {lb}")
    for label, route, half, cyc_off in paths:
        pts = [tuple(pt) for pt in route]
        if len(pts) > 2 and not cyc_off:
            pts = pts + [pts[0]]  # 순환 경로
        hit = set()
        for (ax, az), (bx, bz) in zip(pts, pts[1:]):
            n = max(1, int(math.hypot(bx - ax, bz - az) / 0.2))
            for k in range(n + 1):
                px, pz = ax + (bx - ax) * k / n, az + (bz - az) * k / n
                for lr, r in rects:
                    if r[0] - half < px < r[1] + half and r[2] - half < pz < r[3] + half:
                        hit.add(lr)
        for lr in sorted(hit):
            warn.append(f"경로: {label} → {lr}")
    return warn


# ------------------------------------------------------------------ 빈 공간 채우기 (실제 공장 배치 규칙)
# 무작위로 흩뿌리지 않고 실제 공장처럼:
#  1) 설비 라인 연장 — 맵에 이미 줄지어 선 설비(프레스·가공기·컨베이어·용접대·작업대·적재물)를 같은 방향·같은 간격으로
#     줄 끝에 이어 붙인다. 원래 설비에 딸린 작업자·바닥 구역선도 함께 복사 (한 '설비 단위').
#  2) 벽면 수납 — 벽을 따라 랙·공구함·부품함·금형 랙·드럼을 한 줄로 가지런히 (정면은 공장 안쪽).
#  통로(걷는 경로·지게차 길·운반 경로), 문제 물체 주변, 시작 시야, 출입구, 다른 물체와 0.5 m 는 비워 둔다.
EXTEND_MAX = 1                 # 줄 끝마다 더 놓는 최대 대수
PARALLEL_OK = {"workbench"}    # 나란한 두 번째 라인은 조립 작업대만 (기계 라인은 복제 안 함 — 빽빽해 보임)
CHAINED = {"conveyor", "stack"}  # 이어져야 하는 것(컨베이어, 팔레트 적재 블록): 중간에 빈 칸 없이만 연장·복제
LINE_MODELS = {"press": 6.0, "cnc": 4.0, "conveyor": 3.0, "welding_zone": 7.0, "workbench": 4.0, "stack": 1.6}
# 벽면 묶음: 실제 공장처럼 같은 종류를 몇 개씩 붙여 놓고 묶음 사이는 띄움
#   rack = 팔레트 랙 3연(보관 구역) / dies = 금형 랙 3연 / tools = 공구함+작업대+부품함(정비 코너) / drums = 드럼 팔레트 2개(위험물 보관)
WALL_GROUPS = {"rack": ["pallet_rack"] * 3, "dies": ["die_rack"] * 3, "tools": ["tool_cabinet", "workbench", "parts_bins"],
               "drums": ["drums_pallet"] * 2, "bins": ["parts_bins", "parts_bins", "tool_cabinet"]}
WALL_ITEMS = {  # 맵 번호 → (왼쪽 벽, 오른쪽 벽, 뒷벽, 앞벽) 에 놓을 묶음
    1: ("dies", "tools", "bins", "dies"), 2: ("rack", "rack", "bins", "rack"), 3: ("rack", "rack", "rack", "rack"),
    4: ("tools", "bins", "rack", "tools"), 5: ("tools", "drums", "bins", "tools"), 6: ("bins", "rack", "bins", "rack"),
    7: ("drums", "tools", "tools", "drums"), 8: ("drums", "rack", "rack", "drums"), 9: ("tools", "rack", "bins", "rack"),
    10: ("rack", "rack", "rack", "rack"),
}
GROUP_GAP = 2.5


def _stem(p):
    return p["model"].split("/")[-1].removesuffix(".glb")


def _foot_of(p):
    stem = _stem(p)
    if stem.startswith("worker"):
        stem = "_seated" if p.get("anim") == "work" else "_stand"
    return _rect(FOOT[stem], p["pos"][0], p["pos"][2], p.get("yaw", 0)) if stem in FOOT else None


def _seg_near(r, a, b, m):
    """사각형 r 이 선분 a-b 에서 m 이내인지 (선분을 표본점으로)."""
    n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25))
    for k in range(n + 1):
        px, pz = a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n
        if r[0] - m < px < r[1] + m and r[2] - m < pz < r[3] + m:
            return True
    return False


# 물체 높이(m): 시작 카메라 시야선보다 낮으면 시야를 가리지 않으므로 놓아도 됨
HEIGHT = {"press": 2.7, "cnc": 2.3, "conveyor": 1.1, "welding_zone": 1.9, "workbench": 1.0, "stack": 1.4, "pallet_rack": 2.6,
          "die_rack": 1.6, "tool_cabinet": 1.1, "hydrant": 2.4, "safety_board": 2.3, "bollard": 1.1, "guard_fence": 1.1,
          "pallet_jack": 1.2, "press_raw": 0.5, "press_done": 0.6, "cnc_raw": 0.6, "cnc_done": 0.9, "weld_raw": 0.4,
          "weld_done": 0.4, "assy_raw": 0.9, "assy_done": 0.9, "parts_bins": 1.3, "drums_pallet": 1.1, "_stand": 1.85, "_seated": 1.4,
          "gas_cylinders": 1.6, "portable_tool": 0.9, "confined_tank": 2.4}


def _height(p):
    stem = _stem(p)
    if stem.startswith("worker"):
        stem = "_seated" if p.get("anim") == "work" else "_stand"
    return HEIGHT.get(stem, 2.0)


class Floor:
    """빈 바닥 판정: 놓인 물체 사각형 + 비워 둘 선분(통로·시야)."""

    def __init__(self, sc):
        self.rects, self.segs = [], []
        for p in sc["props"] + [sc["hazard"]]:
            route = p.get("path") or p.get("route")
            if p.get("overhead"):
                continue
            if route:
                pts = [tuple(q) for q in route]
                if len(pts) > 2 and "path" in p:
                    pts.append(pts[0])
                wide = 1.5 if "forklift" in p["model"] else (1.4 if "route" in p else 0.9)
                self.segs += [(a, b, wide) for a, b in zip(pts, pts[1:])]
                continue
            r = _foot_of(p)
            if r:
                self.rects.append(r)
        hx, _, hz = sc["hazard"]["pos"]
        cam, tgt = sc["camera"]["pos"], sc["camera"]["target"]
        self.hazard_center = (hx, hz)
        self.segs += [((cam[0], cam[2]), (cam[0], cam[2]), 1.2)]
        self.sight = (cam, tgt)  # 시작 카메라 → 문제 시야선 (높이 비교)
        self.doors = [(0.5, 5.5, 16.5, 20), (0.5, 5.5, -20, -16.5)]

    def blocks_view(self, r, h):
        """사각형 r 위에 높이 h 인 물체가 시작 시야선을 가리는지: 시야선이 r 근처(1 m)를 지날 때 그 높이가 h+0.3 보다 낮으면 가림."""
        (cx, cy, cz), (tx, ty, tz) = self.sight
        n = max(1, int(math.hypot(tx - cx, tz - cz) / 0.25))
        for k in range(n + 1):
            f = k / n
            px, pz, py = cx + (tx - cx) * f, cz + (tz - cz) * f, cy + (ty - cy) * f
            if r[0] - 1.0 < px < r[1] + 1.0 and r[2] - 1.0 < pz < r[3] + 1.0 and py < h + 0.3:
                return True
        return False

    def free(self, rs, gap=0.5, hs=None, hazard_margin=3.8):
        for i, r in enumerate(rs):
            if self.blocks_view(r, hs[i] if hs else 2.0):
                return False
            if not (-11.85 < r[0] and r[1] < 11.85 and -19.85 < r[2] and r[3] < 19.85):
                return False
            if any(min(r[1], q[1]) - max(r[0], q[0]) > -gap and min(r[3], q[3]) - max(r[2], q[2]) > -gap for q in self.rects):
                return False
            if any(_seg_near(r, a, b, m) for a, b, m in self.segs):
                return False
            if _seg_near(r, self.hazard_center, self.hazard_center, hazard_margin):
                return False
            if any(min(r[1], d[1]) > max(r[0], d[0]) and min(r[3], d[3]) > max(r[2], d[2]) for d in self.doors):
                return False
        return True

    def take(self, rs):
        self.rects += rs


def _moved(p, dx, dz):
    q = json.loads(json.dumps(p))
    q["pos"][0] = round(q["pos"][0] + dx, 3)
    q["pos"][2] = round(q["pos"][2] + dz, 3)
    for k in ("path", "route"):
        q.pop(k, None)
    return q


def extend_lines(sc, floor):
    """줄지어 선 설비(2대 이상)를 같은 간격으로 줄 끝에 이어 붙인다."""
    added = 0
    hz = sc["hazard"]
    pool = [p for p in sc["props"] if _stem(p) in LINE_MODELS and not p.get("path")]
    if _stem(hz) in LINE_MODELS:
        pool.append(hz)
    groups = {}
    done_parallel = set()
    for p in pool:
        x, _, z = p["pos"]
        yaw = p.get("yaw", 0) % 360
        groups.setdefault((_stem(p), yaw, "x", round(x, 1)), []).append(p)  # 같은 x → z 방향 줄
        groups.setdefault((_stem(p), yaw, "z", round(z, 1)), []).append(p)  # 같은 z → x 방향 줄
    for (stem, yaw, fixed, _), g in sorted(groups.items(), key=lambda kv: -len(kv[1])):
        if len(g) < 2:
            continue
        axis = 2 if fixed == "x" else 0
        coords = sorted(p["pos"][axis] for p in g)
        diffs = [b - a for a, b in zip(coords, coords[1:]) if b - a > 0.5]
        step = min(diffs) if diffs else LINE_MODELS[stem]
        tmpl = next((p for p in g if p is not hz), None)
        if tmpl is None:
            continue
        # 설비 단위 = 설비 + 앞에 선 작업자(2 m 안, 걷지 않는) + 설비를 둘러싼 바닥 구역선
        tx, _, tz = tmpl["pos"]
        crew = [p for p in sc["props"] if _stem(p).startswith("worker") and not p.get("path") and not p.get("route")
                and not p.get("foreman") and math.hypot(p["pos"][0] - tx, p["pos"][2] - tz) < 2.0]
        zones = [zn for zn in sc["zones"] if abs(zn["x"] - tx) < zn["w"] / 2 and abs(zn["z"] - tz) < zn["d"] / 2
                 and zn["w"] < 6 and zn["d"] < 6]
        def place(dx, dz):
            unit = [_moved(tmpl, dx, dz)] + [_moved(c, dx, dz) for c in crew]
            rs = [_foot_of(u) for u in unit]
            if any(r is None for r in rs) or not floor.free(rs, hs=[_height(u) for u in unit]):
                return False
            floor.take(rs)
            sc["props"].extend(unit)
            sc["zones"].extend(dict(zn, x=round(zn["x"] + dx, 2), z=round(zn["z"] + dz, 2)) for zn in zones)
            return True

        off = (lambda at: (0, at - tz)) if axis == 2 else (lambda at: (at - tx, 0))
        slots = list(coords)
        # 1) 줄 끝 연장: 양 끝에 최대 EXTEND_MAX 대씩 (기계가 너무 빽빽하지 않게), 막힌 칸은 건너뜀
        for direction in (1, -1):
            edge = coords[-1] if direction > 0 else coords[0]
            placed_here = 0
            for k in range(1, 12):
                if placed_here >= EXTEND_MAX:
                    break
                at = edge + direction * step * k
                if abs(at) > (WALL_Z if axis == 2 else WALL_X):
                    break
                if place(*off(at)):
                    slots.append(at)
                    added += 1
                    placed_here += 1
                elif stem in CHAINED:
                    break  # 컨베이어·적재 블록은 끊기면 안 됨
        # 2) 나란한 두 번째 라인: 줄과 수직으로 (설비 단위 폭 + 통로 2.6 m) 떨어진 곳에 같은 간격으로.
        #    3대 이상 놓일 때만 (실제 공장의 병렬 생산 라인), 맵의 같은 종류 라인당 1번
        key = (stem, yaw)
        if stem not in PARALLEL_OK or key in done_parallel or len(slots) < 3:
            continue
        unit_rs = [_foot_of(u) for u in [tmpl] + crew]
        if any(r is None for r in unit_rs):
            continue
        lo = min(r[0] if axis == 2 else r[2] for r in unit_rs)
        hi = max(r[1] if axis == 2 else r[3] for r in unit_rs)
        pitch = (hi - lo) + 2.6
        for side in (1, -1):
            snapshot = (len(floor.rects), len(sc["props"]), len(sc["zones"]))
            n_ok = 0
            for at in sorted(slots):
                dx, dz = off(at)
                if axis == 2:
                    dx += side * pitch
                else:
                    dz += side * pitch
                n_ok += place(dx, dz)
            if n_ok >= 3 and (stem not in CHAINED or n_ok == len(slots)):
                added += n_ok
                done_parallel.add(key)
                break
            del floor.rects[snapshot[0]:], sc["props"][snapshot[1]:], sc["zones"][snapshot[2]:]
    return added


def line_walls(sc, n, floor):
    """벽을 따라 묶음 단위로 가지런히 (정면 = 공장 안쪽, 묶음 사이 2.5 m)."""
    added = 0
    walls = [(WALL_ITEMS[n][0], 90, "x", -WALL_X), (WALL_ITEMS[n][1], -90, "x", WALL_X),
             (WALL_ITEMS[n][2], 0, "z", -WALL_Z), (WALL_ITEMS[n][3], 180, "z", WALL_Z)]
    for group, yaw, fixed, wall in walls:
        stems = WALL_GROUPS[group]
        span = (WALL_Z if fixed == "x" else WALL_X) - 1.0
        t = -span
        while t < span:
            unit, cur = [], t
            for stem in stems:
                x0, x1, z0, _ = FOOT[stem]
                width = x1 - x0
                off = wall - math.copysign(0.25 - z0, wall)  # 뒷면을 벽에서 25 cm 띄움
                c = cur + width / 2
                x, z = (off, c) if fixed == "x" else (c, off)
                unit.append(prop(f"props/{stem}.glb", round(x, 2), round(z, 2), yaw))
                cur += width + 0.2
            rs = [_foot_of(u) for u in unit]
            if cur - 0.2 <= span and floor.free(rs, gap=0.3, hs=[_height(u) for u in unit]):
                floor.take(rs)
                sc["props"] += unit
                added += 1
                t = cur + GROUP_GAP
            else:
                t += 0.5
    return added


def mark_aisles(sc):
    """걷는 사람 경로를 보행 통로로 표시 (흰 선 두 줄). 경로를 감싸는 폭 1.6 m 띠, 겹치면 합침."""
    rects = []
    for p in sc["props"]:
        if p.get("anim") != "walk" or not p.get("path"):
            continue
        xs = [q[0] for q in p["path"]]
        zs = [q[1] for q in p["path"]]
        rects.append([min(xs) - 0.8, max(xs) + 0.8, min(zs) - 0.8, max(zs) + 0.8])
    merged = []
    for r in rects:
        for m in merged:
            if min(r[1], m[1]) > max(r[0], m[0]) and min(r[3], m[3]) > max(r[2], m[2]):
                m[:] = [min(r[0], m[0]), max(r[1], m[1]), min(r[2], m[2]), max(r[3], m[3])]
                break
        else:
            merged.append(r)
    for x0, x1, z0, z1 in merged:
        x0, x1, z0, z1 = max(x0, -11.6), min(x1, 11.6), max(z0, -19.6), min(z1, 19.6)
        zn = zone(x0, z0, x1, z1, "#e9e9e2")
        zn["kind"] = "aisle"
        sc["zones"].append(zn)
    return len(merged)


CRANE_MAPS = {1, 4, 5, 7, 9}          # 무거운 금형·가공물·철판을 다루는 작업장 = 천장크레인
FORKLIFT_MAPS = {3, 10}               # 지게차가 다니는 곳 = 지게차 통로 도장 + 볼라드 + 보행자 안전펜스
JACK_MAPS = {2, 3, 6, 10}             # 팔레트를 옮기는 곳 = 핸드 파레트 트럭
SIDE_SLOTS = [5.0, -6.9, 10.9, -10.9, -1.0, 16.9, -16.9]   # 옆벽에서 기둥·창문을 피한 빈 벽면 z


def _try(sc, floor, p, gap=0.3, hazard_margin=3.8):
    r = _foot_of(p)
    if r is None or floor.free([r], gap=gap, hs=[_height(p)], hazard_margin=hazard_margin):
        if r:
            floor.take([r])
        sc["props"].append(p)
        return True
    return False


def site_fixtures(sc, n, floor):
    """실제 공장에 늘 있는 시설: 옥내소화전, 비상구 유도등, 안전보건 게시판, 출입구 볼라드, (작업장에 따라) 천장크레인,
    지게차 통로 도장·볼라드·안전펜스, 핸드 파레트 트럭."""
    added = []
    # 옥내소화전: 좌우 벽에 하나씩 (앞 1 m 비움)
    for wall_x, yaw in ((-WALL_X + 0.02, 90), (WALL_X - 0.02, -90)):
        for z in SIDE_SLOTS:
            if _try(sc, floor, prop("props/hydrant.glb", wall_x, z, yaw)):
                added.append("hydrant")
                break
    # 안전보건 게시판(MSDS·작업안전수칙·위험성평가): 앞벽
    for x in (-3, 3, -9, 9):
        if _try(sc, floor, prop("props/safety_board.glb", x, WALL_Z - 0.02, 180)):
            added.append("board")
            break
    # 비상구 유도등: 뒷벽 출입구 위 + 옆벽 높은 곳(출입구 쪽 화살표)
    sc["props"].append(prop("props/exit_sign.glb", 3.0, -WALL_Z + 0.02, 0, y=4.85))
    sc["props"].append(prop("props/exit_sign.glb", -WALL_X + 0.02, 11.0, 90, y=2.95))
    sc["props"].append(prop("props/exit_sign_l.glb", WALL_X - 0.02, 11.0, -90, y=2.95))
    # 출입구 양옆 볼라드
    for x in (0.3, 5.7):  # 문틀(x 1~5) 바로 바깥
        _try(sc, floor, prop("props/bollard.glb", x, -WALL_Z + 0.6), gap=0.1)
    # 천장크레인: 주행 레일 + 거더(앞뒤로 천천히 주행, 방향 고정)
    if n in CRANE_MAPS:
        sc["props"].append(prop("props/crane_runway.glb", 0, 0, 0))
        br = prop("props/crane_bridge.glb", 0, -12, 0)
        br.update(path=[[0, -14], [0, 14]], speed=0.35, fixedYaw=True, overhead=True)
        sc["props"].append(br)
        added.append("crane")
    # 지게차 통로: 노란 도장 + 모서리 볼라드 + 옆 보행자 안전펜스
    if n in FORKLIFT_MAPS:
        for p in [q for q in sc["props"] if q["model"].endswith("forklift.glb") and q.get("path")]:
            xs = [q[0] for q in p["path"]]
            zs = [q[1] for q in p["path"]]
            x0, x1, z0, z1 = min(xs) - 1.4, max(xs) + 1.4, min(zs) - 1.4, max(zs) + 1.4
            sc["zones"].append(zone(x0, z0, x1, z1, "#f5c518"))
            for bx, bz in ((x0 - 0.3, z0 - 0.3), (x1 + 0.3, z0 - 0.3), (x0 - 0.3, z1 + 0.3), (x1 + 0.3, z1 + 0.3)):
                _try(sc, floor, prop("props/bollard.glb", bx, bz), gap=0.1)
            long_x = (x1 - x0) >= (z1 - z0)
            for side in (0, 1):
                t = (x0 if long_x else z0) + 1.5
                end = (x1 if long_x else z1) - 1.5
                while t + 1 <= end:
                    if long_x:
                        f = prop("props/guard_fence.glb", t + 1, (z0 - 0.6) if side == 0 else (z1 + 0.6), 0)
                    else:
                        f = prop("props/guard_fence.glb", (x0 - 0.6) if side == 0 else (x1 + 0.6), t + 1, 90)
                    _try(sc, floor, f, gap=0.1)
                    t += 2.05
        added.append("lane")
    # 핸드 파레트 트럭: 적재 팔레트 옆 (포크가 팔레트 쪽)
    if n in JACK_MAPS:
        placed = 0
        for st in [q for q in sc["props"] if q["model"].endswith("stack.glb")]:
            if placed >= 2:
                break
            x, _, z = st["pos"]
            for dx, dz, yaw in ((1.6, 0, -90), (-1.6, 0, 90), (0, 1.7, 180), (0, -1.7, 0)):
                if _try(sc, floor, prop("props/pallet_jack.glb", x + dx, z + dz, yaw)):
                    placed += 1
                    break
    return added


# 설비별로 만드는 물건: (원자재 모델, 원자재 자리 후보), (가공품 모델, 자리 후보) — 설비 로컬 좌표(정면 +Z = 작업자 쪽)
GOODS = {
    # 옆자리가 없으면(설비 간격이 좁으면) 작업자 앞쪽 좌우 — (dx, dz, 돌림각)
    "press": (("press_raw", [(-2.2, 0.2), (-2.2, -0.7), (-2.2, 1.0), (-1.05, 2.4)]),
              ("press_done", [(1.6, 0.3), (1.6, -0.5), (1.6, 1.1), (0.95, 2.3)])),
    "cnc": (("cnc_raw", [(-2.6, 0.2), (-2.6, -0.6), (-2.6, 1.0), (-0.95, 2.3, 90)]),
            ("cnc_done", [(1.8, 0.3), (1.8, -0.5), (1.8, 1.1), (0.85, 2.1)])),
    "welding_zone": (("weld_raw", [(-2.5, -0.2), (-2.5, 0.8)]), ("weld_done", [(2.3, -0.2), (2.3, 0.8)])),
    "workbench": (("assy_raw", [(-1.35, 0.0), (-1.35, 0.6)]), ("assy_done", [(1.65, 0.1), (1.65, 0.9)])),
    "conveyor": (("assy_raw", [(-2.1, 0.3), (-2.1, -0.5)]), ("assy_done", [(2.4, 0.3), (2.4, 1.2)])),
}


def place_goods(sc, floor):
    """각 설비 옆에 가공 전 물품(왼쪽)과 가공 후 물품(오른쪽)을 둔다 — 그 설비가 무엇을 만드는지 보이게."""
    added = 0
    for m in [p for p in sc["props"] if _stem(p) in GOODS and not p.get("path")]:
        x, _, z = m["pos"]
        yaw = m.get("yaw", 0)
        c, s_ = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
        for model, spots in GOODS[_stem(m)]:
            for spot in spots:
                dx, dz, dy = (*spot, 0)[:3]
                g = prop(f"props/{model}.glb", round(x + dx * c + dz * s_, 2), round(z - dx * s_ + dz * c, 2), yaw + dy)
                # 프레스 옆 낮은 원자재는 문제 설비에서 3 m를 비우면 배치 가능.
                # 3.8 m 공통 여유 범위 때문에 옆자리 대신 통로 앞쪽으로 밀리던 것을 방지.
                # 실제 물체·보행 경로·출입구·시야 검사는 그대로 적용한다.
                margin = 3.0 if model == "press_raw" else 3.8
                if _try(sc, floor, g, gap=0.15, hazard_margin=margin):
                    added += 1
                    break
    return added


def fill_empty(sc, n):
    floor = Floor(sc)
    site_fixtures(sc, n, floor)
    lines = extend_lines(sc, floor)
    place_goods(sc, floor)
    walls = line_walls(sc, n, floor)
    mark_aisles(sc)
    return lines, walls


if __name__ == "__main__":
    # Reviewed maps supersede the legacy seed layouts below.
    from build_curated_scenarios import main as build_curated
    build_curated()
    raise SystemExit(0)
    from factory_layouts import apply_layout, validate, write_plans
    OUT.mkdir(parents=True, exist_ok=True)
    errors=[]
    for sc in S:
        apply_layout(sc, globals())
        problems=validate(sc,globals())
        errors.extend(f"{sc['id']} {message}" for message in problems)
    if errors:
        print("\n".join(errors))
        raise SystemExit(f"Layout validation failed: {len(errors)} conflicts")
    for sc in S:
        (OUT / f"{sc['id']}.json").write_text(json.dumps(sc,ensure_ascii=False,indent=1),encoding="utf-8")
        print(sc['id'],sc['title'],f"props={len(sc['props'])}, validated")
    write_plans(S,ROOT)
