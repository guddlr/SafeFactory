"""분전함 electric_panel.glb (H-ELEC-01 + 미끼 겸용).

참고 사진: 겉 = 스테인리스 함 + 비 가림 지붕 + 오른쪽 손잡이·자물쇠 + 고압 경고 삼각형,
          속 = 베이지 취부판, 상단 메인 차단기, 구리·파란 부스바, 좌우 소형 차단기 줄, 접지 바.

벽걸이형. 원점 = 벽면과 바닥이 만나는 곳의 중앙, 정면 = +Z. 함 바닥 높이 1.0 m.

노드 (클라이언트가 visible 로 켜고 끔)
  body        : 함 몸체·지붕·배관 (항상 보임)
  interior    : 내부 차단기·부스바 (항상 보임, 문이 열려야 보임)
  door        : 열린 문 (위험 상태)
  door_closed : 닫힌 문 (안전 상태)
  lock        : 손잡이 자물쇠 (안전 상태)
  puddle      : 함 앞 바닥의 물웅덩이 (위험 상태)

python tools/3d/build_electric_panel.py
"""
from pathlib import Path

import numpy as np
import trimesh

from glb_kit import Part, T, export, mat, rot_x, rot_y, rot_z

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "hazards" / "electric_panel.glb"

W, H, D = 0.6, 0.8, 0.25   # 함 폭·높이·깊이
Y0 = 1.0                   # 함 바닥 높이
t = 0.015                  # 철판 두께

STEEL = mat("stainless", (198, 202, 206), rough=0.35, metal=0.25)
STEEL_DARK = mat("stainless_dark", (150, 155, 160), rough=0.4, metal=0.25)
CHROME = mat("chrome", (225, 228, 232), rough=0.2, metal=0.4)
PLATE = mat("mount_plate", (206, 206, 190), rough=0.8)
BREAKER = mat("breaker_white", (236, 236, 232), rough=0.6)
GREY = mat("breaker_grey", (175, 178, 180), rough=0.6)
BLACK = mat("black", (30, 30, 32), rough=0.6)
COPPER = mat("copper", (190, 110, 60), rough=0.4, metal=0.3)
BLUE = mat("busbar_blue", (40, 80, 200), rough=0.5)
YELLOW = mat("label_yellow", (240, 200, 40), rough=0.6)
RED = mat("sign_red", (200, 30, 35), rough=0.5)
WHITE = mat("sign_white", (245, 245, 245), rough=0.6)
GREEN = mat("logo_green", (40, 150, 90), rough=0.6)
WATER = mat("water", (110, 150, 190), rough=0.05, metal=0.0, alpha=150)

# ------------------------------------------------------------------ body
body = Part("body")
body.box(STEEL, [W, H, t], [0, Y0 + H / 2, t / 2])                         # 뒤판
for s in (-1, 1):
    body.box(STEEL, [t, H, D], [s * (W / 2 - t / 2), Y0 + H / 2, D / 2])     # 옆판
body.box(STEEL, [W, t, D], [0, Y0 + H - t / 2, D / 2])                     # 윗판
body.box(STEEL, [W, t, D], [0, Y0 + t / 2, D / 2])                         # 밑판
# 비 가림 지붕 (앞쪽이 낮게 기울어짐) + 앞 턱 + 받침
hood_y = Y0 + H + 0.05
body.box(STEEL, [W + 0.1, 0.012, D + 0.12], [0, hood_y, D / 2 + 0.03], rot_x(9))
body.box(STEEL, [W + 0.1, 0.05, 0.012], [0, hood_y - 0.05, D + 0.085])
for x in (-W / 2 + 0.06, W / 2 - 0.06):
    body.box(STEEL_DARK, [0.03, 0.05, D - 0.04], [x, Y0 + H + 0.02, D / 2])
# 위로 올라가는 전선관
body.cyl(STEEL_DARK, 0.025, 1.6, [0.17, Y0 + H + 0.8, 0.06])
# 벽 고정 브래킷
for y in (Y0 + 0.1, Y0 + H - 0.1):
    body.box(STEEL_DARK, [W + 0.08, 0.04, 0.02], [0, y, 0.01])

# ------------------------------------------------------------------ interior (두 번째 사진)
inn = Part("interior")
zp = t + 0.006
inn.box(PLATE, [W - 0.06, H - 0.06, 0.008], [0, Y0 + H / 2, zp])          # 취부판
# 메인 차단기 + 손잡이 + 경고 라벨
inn.box(GREY, [0.15, 0.17, 0.08], [0, Y0 + H - 0.15, zp + 0.044])
inn.box(BLACK, [0.03, 0.045, 0.03], [0, Y0 + H - 0.13, zp + 0.098])
inn.box(YELLOW, [0.11, 0.045, 0.003], [0, Y0 + H - 0.265, zp + 0.06])
# 수직 구리 부스바
for x in (-0.03, 0, 0.03):
    inn.box(COPPER, [0.014, 0.4, 0.008], [x, Y0 + 0.37, zp + 0.03])
# 수평 파란 부스바 + 좌우 소형 차단기 줄
rows = [Y0 + 0.2 + i * 0.055 for i in range(6)]
for y in rows:
    inn.box(BLUE, [0.28, 0.022, 0.012], [0, y, zp + 0.045])
    for s in (-1, 1):
        inn.box(BREAKER, [0.075, 0.045, 0.055], [s * 0.2, y, zp + 0.032])
        inn.box(BLACK, [0.012, 0.018, 0.012], [s * 0.2, y + 0.005, zp + 0.064])
# 접지 바 (왼쪽 위)
inn.box(COPPER, [0.016, 0.16, 0.012], [-0.24, Y0 + H - 0.17, zp + 0.012])
# 아래쪽 단자
for x in (-0.06, 0.06):
    inn.box(BLACK, [0.04, 0.025, 0.03], [x, Y0 + 0.1, zp + 0.02])


# ------------------------------------------------------------------ 문 (경첩 = 왼쪽 앞 모서리)
def build_door(part):
    """경첩 기준 로컬 좌표: x 0..W, y 0..H, 바깥 = +Z."""
    th = 0.018
    part.box(STEEL, [W, H, th], [W / 2, H / 2, th / 2])
    # 빨간 경고 삼각형 + 흰 안쪽 + 번개
    cx, cy, s = W * 0.4, H * 0.4, 0.2
    tri = [(-s / 2, -s * 0.29), (s / 2, -s * 0.29), (0, s * 0.58)]
    part.prism(RED, tri, 0.002, T(cx, cy, th + 0.001))
    part.prism(WHITE, [(x * 0.78, y * 0.78) for x, y in tri], 0.002, T(cx, cy, th + 0.003))
    part.box(RED, [0.018, 0.07, 0.002], [cx + 0.008, cy + 0.025, th + 0.005], rot_z(-25))
    part.box(RED, [0.018, 0.07, 0.002], [cx - 0.008, cy - 0.03, th + 0.005], rot_z(-25))
    part.box(RED, [0.04, 0.014, 0.002], [cx, cy - 0.002, th + 0.005])
    # 초록 로고
    part.cyl(GREEN, 0.035, 0.002, [0.1, H - 0.17, th + 0.001], rot_x(90))
    # 손잡이 (오른쪽)
    part.box(CHROME, [0.05, 0.17, 0.012], [W - 0.07, H * 0.55, th + 0.006])
    part.box(CHROME, [0.022, 0.11, 0.022], [W - 0.07, H * 0.55, th + 0.02])
    # 경첩
    for y in (0.12, H - 0.12):
        part.cyl(STEEL_DARK, 0.008, 0.07, [0, y, th / 2])


HINGE = T(-W / 2, Y0, D)
door_closed = Part("door_closed", HINGE)
build_door(door_closed)
door_open = Part("door", HINGE @ rot_y(-110))
build_door(door_open)

# ------------------------------------------------------------------ 자물쇠 (닫힌 문 손잡이에 걸림)
# 게임 화면에서 보이도록 실물보다 약 1.7배 크게
lock = Part("lock")
k = 1.7
LOCK_BODY = mat("padlock_brass", (205, 165, 70), rough=0.35, metal=0.3)
lx, ly, lz = W / 2 - 0.07, Y0 + H * 0.55 - 0.13, D + 0.06
lock.box(LOCK_BODY, [0.045 * k, 0.05 * k, 0.022 * k], [lx, ly, lz])
for dx in (-0.014 * k, 0.014 * k):
    lock.box(CHROME, [0.009 * k, 0.045 * k, 0.009 * k], [lx + dx, ly + 0.045 * k, lz])
lock.box(CHROME, [0.037 * k, 0.009 * k, 0.009 * k], [lx, ly + 0.066 * k, lz])
lock.box(STEEL_DARK, [0.012 * k, 0.04 * k, 0.005], [lx, ly - 0.05 * k, lz])   # 매달린 열쇠

# ------------------------------------------------------------------ 물웅덩이
puddle = Part("puddle")
for (x, z, r, sx, sz) in ((0.05, 0.6, 0.45, 1.35, 0.85), (0.42, 0.42, 0.2, 1.2, 1.0), (-0.38, 0.75, 0.16, 1.0, 1.3)):
    m = trimesh.creation.cylinder(radius=r, height=0.006, sections=40)
    m.apply_transform(rot_x(90))
    m.apply_scale([sx, 1, sz])
    m.apply_translation([x, 0.004, z])
    puddle.add(m, WATER)

if __name__ == "__main__":
    tris = export([body, inn, door_open, door_closed, lock, puddle], OUT)
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles")
