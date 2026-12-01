"""공장 장면 템플릿 factory_01.glb 생성기.

참고: 철골조 공장 사진 (초록 에폭시 바닥, 밝은 패널 벽 + 창문 줄, 어두운 철골 기둥·지붕 트러스,
흰 지붕 패널, 펜던트 원형 조명 줄, 뒷벽 X자 가새와 밝은 출입구).
내부 설비는 넣지 않는다. 위험요소는 slot_* 빈 오브젝트 자리에 프로그램이 배치한다.

규칙 (docs/asset-rules.md): 1 unit = 1 m, Y-up, 원점 = 바닥 중앙.
건물: 폭 24 m (x), 길이 40 m (z), 처마 6 m, 용마루 8.5 m.

출력 노드
  floor / walls / steel / roof / window_frame / window_glass / lamp_shade / lamp_bulb / outside_light : 재질별 메시
  lamp_01 ~        : 조명 위치 (빈 오브젝트, 클라이언트가 여기에 광원을 붙임)
  slot_<태그>_<번호> : 위험요소 자리 (빈 오브젝트, -Z가 아니라 +Z 방향이 물체 정면)
  player_start     : 시작 위치

python tools/3d/build_factory.py
"""
import math
from pathlib import Path

import numpy as np
import trimesh
from trimesh.transformations import rotation_matrix, translation_matrix
from trimesh.visual.material import PBRMaterial

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "env" / "factory_01.glb"

W, L = 24.0, 40.0          # 폭(x), 길이(z)
EAVE, RIDGE = 6.0, 8.5     # 처마, 용마루 높이
HW, HL = W / 2, L / 2
BAYS = [-18, -12, -6, 0, 6, 12, 18]   # 기둥 줄 (z)
WALL_T = 0.2


def mat(name, rgb, rough=0.8, metal=0.0, emissive=None):
    return PBRMaterial(
        name=name,
        baseColorFactor=[*rgb, 255],
        roughnessFactor=rough,
        metallicFactor=metal,
        emissiveFactor=emissive,
    )


MATS = {
    "floor": mat("floor_epoxy_green", (52, 140, 96), rough=0.35),
    "walls": mat("wall_panel", (214, 220, 212), rough=0.9),
    "steel": mat("steel_dark", (52, 58, 64), rough=0.6, metal=0.3),
    "roof": mat("roof_panel", (232, 234, 230), rough=0.9),
    "window_frame": mat("window_frame", (245, 245, 245), rough=0.6),
    "window_glass": mat("window_glass", (200, 225, 240), rough=0.1, emissive=[0.55, 0.62, 0.68]),
    "lamp_shade": mat("lamp_shade", (70, 74, 78), rough=0.5, metal=0.4),
    "lamp_bulb": mat("lamp_bulb", (255, 250, 235), rough=0.3, emissive=[1.0, 0.97, 0.9]),
    "outside_light": mat("outside_light", (255, 255, 255), emissive=[1.0, 1.0, 1.0]),
}

parts = {k: [] for k in MATS}


def box(group, size, pos, rot=None):
    m = trimesh.creation.box(extents=size)
    if rot is not None:
        m.apply_transform(rot)
    m.apply_translation(pos)
    parts[group].append(m)


def beam(group, a, b, thick=0.2, depth=None):
    """a→b 를 잇는 각재."""
    a, b = np.array(a, float), np.array(b, float)
    v = b - a
    length = np.linalg.norm(v)
    m = trimesh.creation.box(extents=[thick, depth or thick, length])
    # 기본 방향 +Z 를 v 로 회전
    z = np.array([0, 0, 1.0])
    d = v / length
    axis = np.cross(z, d)
    if np.linalg.norm(axis) > 1e-9:
        m.apply_transform(rotation_matrix(math.acos(np.clip(np.dot(z, d), -1, 1)), axis))
    elif d[2] < 0:
        m.apply_transform(rotation_matrix(math.pi, [1, 0, 0]))
    m.apply_translation((a + b) / 2)
    parts[group].append(m)


def roof_y(x):
    return EAVE + (RIDGE - EAVE) * (1 - abs(x) / HW)


def gable_triangle(z, thick):
    """박공벽 삼각형 (처마~용마루) 프리즘."""
    zs = (z - thick / 2, z + thick / 2)
    v = []
    for zz in zs:
        v += [[-HW, EAVE, zz], [HW, EAVE, zz], [0, RIDGE, zz]]
    f = [[0, 1, 2], [3, 5, 4], [0, 3, 4], [0, 4, 1], [1, 4, 5], [1, 5, 2], [2, 5, 3], [2, 3, 0]]
    m = trimesh.Trimesh(vertices=v, faces=f)
    m.fix_normals()
    parts["walls"].append(m)


# ---------------------------------------------------------------- 바닥
box("floor", [W, 0.1, L], [0, -0.05, 0])

# ---------------------------------------------------------------- 옆벽 + 창문
WIN_W, WIN_Y0, WIN_Y1 = 2.0, 1.2, 2.6
win_z = [-15, -9, -3, 3, 9, 15]
for side in (-1, 1):
    x = side * (HW - WALL_T / 2)
    box("walls", [WALL_T, WIN_Y0, L], [x, WIN_Y0 / 2, 0])                          # 창 아래
    box("walls", [WALL_T, EAVE - WIN_Y1, L], [x, (WIN_Y1 + EAVE) / 2, 0])          # 창 위
    edges = [-HL] + sum([[z - WIN_W / 2, z + WIN_W / 2] for z in win_z], []) + [HL]
    for z0, z1 in zip(edges[0::2], edges[1::2]):                                    # 창 사이 벽
        box("walls", [WALL_T, WIN_Y1 - WIN_Y0, z1 - z0], [x, (WIN_Y0 + WIN_Y1) / 2, (z0 + z1) / 2])
    for z in win_z:
        h = WIN_Y1 - WIN_Y0
        box("window_glass", [0.04, h, WIN_W], [x, (WIN_Y0 + WIN_Y1) / 2, z])
        fx = x - side * 0.08
        for dz in (-WIN_W / 2, 0, WIN_W / 2):                                       # 세로 창틀
            box("window_frame", [0.08, h, 0.07], [fx, (WIN_Y0 + WIN_Y1) / 2, z + dz])
        for yy in (WIN_Y0, WIN_Y1):                                                 # 가로 창틀
            box("window_frame", [0.08, 0.07, WIN_W + 0.07], [fx, yy, z])

# ---------------------------------------------------------------- 앞·뒤 박공벽
DOOR_X, DOOR_W, DOOR_H = 3.0, 4.0, 4.5          # 뒷벽 출입구 (사진처럼 밝게 열린 문)
for zsign in (-1, 1):
    z = zsign * (HL - WALL_T / 2)
    gable_triangle(z, WALL_T)
    if zsign == -1:
        l0, l1 = -HW, DOOR_X - DOOR_W / 2
        r0, r1 = DOOR_X + DOOR_W / 2, HW
        box("walls", [l1 - l0, EAVE, WALL_T], [(l0 + l1) / 2, EAVE / 2, z])
        box("walls", [r1 - r0, EAVE, WALL_T], [(r0 + r1) / 2, EAVE / 2, z])
        box("walls", [DOOR_W, EAVE - DOOR_H, WALL_T], [DOOR_X, (DOOR_H + EAVE) / 2, z])
        box("outside_light", [DOOR_W, DOOR_H, 0.05], [DOOR_X, DOOR_H / 2, z - 0.6])   # 문 밖 밝은 빛
        box("steel", [DOOR_W + 0.3, 0.15, 0.25], [DOOR_X, DOOR_H, z + 0.05])         # 문틀
    else:
        box("walls", [W, EAVE, WALL_T], [0, EAVE / 2, z])

# ---------------------------------------------------------------- 철골: 기둥, 지붕보, 중도리, 가새
COL = 0.35
for z in BAYS:
    for side in (-1, 1):
        x = side * (HW - WALL_T - COL / 2)
        box("steel", [COL, EAVE, 0.3], [x, EAVE / 2, z])
        # 지붕보(경사): 처마 → 용마루, 지붕 바로 아래
        beam("steel", [x, EAVE - 0.35, z], [0, RIDGE - 0.35, z], thick=0.28, depth=0.45)
for zsign in (-1, 1):                                    # 박공벽 기둥
    z = zsign * (HL - WALL_T - 0.15)
    for x in (-6, 0, 6):
        top = roof_y(x) - 0.3
        box("steel", [0.3, top, 0.25], [x, top / 2, z])
    for side in (-1, 1):
        x = side * (HW - WALL_T - COL / 2)
        box("steel", [COL, EAVE, 0.3], [x, EAVE / 2, z])
        beam("steel", [x, EAVE - 0.35, z], [0, RIDGE - 0.35, z], thick=0.28, depth=0.45)
for side in (-1, 1):                                     # 중도리 (지붕 아래 길이 방향 각재)
    for t in (0.15, 0.4, 0.65, 0.9):
        x = side * HW * (1 - t)
        y = roof_y(x) - 0.12
        box("steel", [0.12, 0.18, L - 0.4], [x, y, 0])
box("steel", [0.3, 0.3, L - 0.4], [0, RIDGE - 0.2, 0])    # 용마루보
for side in (-1, 1):                                     # 처마보
    box("steel", [0.3, 0.35, L - 0.4], [side * (HW - WALL_T - COL / 2), EAVE - 0.2, 0])
# 뒷벽 X자 가새 (사진 뒤쪽)
zb = -(HL - WALL_T - 0.3)
for x0, x1 in ((-12 + 0.4, -6), (-6, 0)):
    beam("steel", [x0, 0.3, zb], [x1, EAVE - 0.5, zb], thick=0.06)
    beam("steel", [x0, EAVE - 0.5, zb], [x1, 0.3, zb], thick=0.06)
# 옆벽 X자 가새 (양 끝 칸)
for side in (-1, 1):
    x = side * (HW - WALL_T - 0.1)
    for z0, z1 in ((-HL + 0.4, -18), (18, HL - 0.4)):
        beam("steel", [x, 0.3, z0], [x, EAVE - 0.5, z1], thick=0.05)
        beam("steel", [x, EAVE - 0.5, z0], [x, 0.3, z1], thick=0.05)

# ---------------------------------------------------------------- 지붕 패널 (양쪽 경사면)
slope = math.atan2(RIDGE - EAVE, HW)
panel_len = math.hypot(HW, RIDGE - EAVE) + 0.3
for side in (-1, 1):
    rot = rotation_matrix(-side * slope, [0, 0, 1])
    box("roof", [panel_len, 0.12, L + 0.4], [side * HW / 2, (EAVE + RIDGE) / 2 + 0.06, 0], rot)

# ---------------------------------------------------------------- 펜던트 조명
lamps = []
for x in (-6, 0, 6):
    for z in (-15, -9, -3, 3, 9, 15):
        y = 5.4
        lamps.append((x, y, z))
        beam("steel", [x, y + 0.25, z], [x, roof_y(x) - 0.2, z], thick=0.03)     # 줄
        shade = trimesh.creation.cone(radius=0.42, height=0.32, sections=24)
        shade.apply_transform(rotation_matrix(math.pi / 2, [-1, 0, 0]))           # 꼭짓점 위로
        shade.apply_translation([x, y - 0.05, z])
        parts["lamp_shade"].append(shade)
        bulb = trimesh.creation.cylinder(radius=0.3, height=0.03, sections=24)
        bulb.apply_transform(rotation_matrix(math.pi / 2, [1, 0, 0]))
        bulb.apply_translation([x, y - 0.06, z])
        parts["lamp_bulb"].append(bulb)

# ---------------------------------------------------------------- 슬롯 (위험요소 자리)
# (이름, x, z, 정면 방향 각도[deg]) — 0 = +Z(입구 쪽)을 봄
SLOTS = [
    ("slot_floor_opening_01", 3, -2, 0),
    ("slot_floor_opening_02", -4, 10, 0),
    ("slot_machine_01", -7, -10, 90),
    ("slot_machine_02", -7, 2, 90),
    ("slot_machine_03", 7, -12, -90),
    ("slot_machine_side_01", -4.5, -10, 90),
    ("slot_machine_side_02", -4.5, 2, 90),
    # 벽걸이 분전함: 원점 = 벽 안쪽 면. 기둥(z=±6 등)과 창문(z=±3, ±9 …) 사이 빈 벽면
    ("slot_panel_01", -HW + WALL_T, -4.8, 90),
    ("slot_panel_02", HW - WALL_T, 4.8, -90),
    ("slot_panel_03", 9, -HL + WALL_T, 0),          # 뒷벽 오른쪽 (X자 가새 없는 칸)
    ("slot_edge_01", 8, 12, -90),
    ("slot_edge_02", -8, 14, 90),
    ("slot_ladder_01", 9, -4, -90),
    ("slot_ladder_02", -9, -16, 90),
    ("slot_aisle_01", 0, -6, 0),
    ("slot_aisle_02", 0, 8, 0),
    ("slot_work_zone_01", 7, 2, -90),
    ("slot_work_zone_02", -5, -16, 0),
    ("slot_chem_shelf_01", -9, -HL + 1.2, 0),
    ("slot_chem_shelf_02", -HW + 1.0, 16, 90),
    ("slot_worker_01", 2, 4, 180),
    ("slot_worker_02", -2, -14, 0),
    ("slot_storage_01", 8, 16, -90),
    ("slot_storage_02", -3, 16, 0),
]


def main():
    scene = trimesh.Scene()
    for group, meshes in parts.items():
        merged = trimesh.util.concatenate(meshes)
        merged.visual = trimesh.visual.TextureVisuals(material=MATS[group])
        scene.add_geometry(merged, node_name=group, geom_name=group)

    base = scene.graph.base_frame
    for i, (x, y, z) in enumerate(lamps, 1):
        scene.graph.update(frame_to=f"lamp_{i:02d}", frame_from=base, matrix=translation_matrix([x, y - 0.2, z]))
    for name, x, z, deg in SLOTS:
        T = translation_matrix([x, 0, z]) @ rotation_matrix(math.radians(deg), [0, 1, 0])
        scene.graph.update(frame_to=name, frame_from=base, matrix=T)
    scene.graph.update(frame_to="player_start", frame_from=base,
                       matrix=translation_matrix([0, 1.6, HL - 3]))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    scene.export(OUT)
    tris = sum(len(g.faces) for g in scene.geometry.values())
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles, {len(lamps)} lamps, {len(SLOTS)} slots")


if __name__ == "__main__":
    main()
