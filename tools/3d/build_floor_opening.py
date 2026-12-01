"""바닥 개구부 floor_opening.glb (H-FALL-01 + 미끼 겸용).

참고 사진: 원형 개구부 덮개(개폐형) — 주황 철제 테두리, 마름모 철망, 가운데 십자 보강대,
          오른쪽 위 작은 사각 점검구, 뒤에 깔린 초록 망, "위험!개구부" 표지판(빨강·노랑 빗금 테두리).

바닥에 놓이는 물체. 원점 = 개구부 중심(바닥면), 정면 = +Z(표지판 글씨가 +Z 쪽에서 바로 읽힘).
개구부 Φ800, 덮개 Φ960.

노드
  body  : 바닥의 구멍(검은 원) + 콘크리트 테두리 (항상 보임)
  cover : 주황 철망 덮개 (안전 상태)
  sign  : 덮개 위 "위험!개구부" 표지판 (안전 상태, 덮개 다음에 부착 → 순서 채점)

python tools/3d/build_floor_opening.py
"""
import math
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image, ImageDraw, ImageFont

from glb_kit import Part, T, export, mat, rot_x, rot_y

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "hazards" / "floor_opening.glb"
FONT = Path("C:/Windows/Fonts/malgunbd.ttf")

R_HOLE = 0.40      # 개구부 반지름
R_COVER = 0.48     # 덮개 반지름
RING_W = 0.035     # 테두리 폭
H = 0.035          # 덮개 높이

ORANGE = mat("steel_orange", (238, 150, 18), rough=0.55, metal=0.15)
NET = mat("net_green", (28, 85, 58), rough=0.9)
CONCRETE = mat("concrete_rim", (150, 150, 144), rough=0.95)
PIT = mat("pit_black", (10, 10, 10), rough=1.0)
PIT_WALL = mat("pit_wall", (38, 38, 36), rough=1.0)
SIGN_BACK = mat("sign_back", (235, 235, 235), rough=0.7)


def sign_texture():
    """빨강·노랑 빗금 테두리 + 연한 바탕 + 빨간 "위험!개구부"."""
    w, h, band = 720, 300, 34
    img = Image.new("RGB", (w, h), (255, 214, 0))
    d = ImageDraw.Draw(img)
    for x in range(-h, w + h, 44):                                  # 빗금
        d.polygon([(x, 0), (x + 22, 0), (x + 22 - h, h), (x - h, h)], fill=(220, 30, 40))
    d.rectangle([band, band, w - band, h - band], fill=(236, 244, 248))
    font = ImageFont.truetype(str(FONT), 150) if FONT.exists() else ImageFont.load_default()
    text = "위험!개구부"
    for size in range(150, 11, -1):
        font = ImageFont.truetype(str(FONT), size) if FONT.exists() else ImageFont.load_default()
        box = d.textbbox((0, 0), text, font=font)
        if box[2] - box[0] <= w - 2 * (band + 24) and box[3] - box[1] <= h - 2 * (band + 20):
            break
    tw, th = box[2] - box[0], box[3] - box[1]
    d.text(((w - tw) / 2 - box[0], (h - th) / 2 - box[1]), text, font=font, fill=(215, 25, 35))
    return img


SIGN = mat("sign_opening", (255, 255, 255), rough=0.6, texture=sign_texture())

# ------------------------------------------------------------------ body: 바닥의 구멍
body = Part("body")
body.add(trimesh.creation.annulus(r_min=R_HOLE, r_max=R_COVER - 0.01, height=0.004, sections=48)
         .apply_transform(rot_x(90)).apply_translation([0, 0.002, 0]), CONCRETE)
body.add(trimesh.creation.annulus(r_min=R_HOLE - 0.05, r_max=R_HOLE, height=0.004, sections=48)
         .apply_transform(rot_x(90)).apply_translation([0, 0.0025, 0]), PIT_WALL)
body.cyl(PIT, R_HOLE - 0.05, 0.004, [0, 0.003, 0], sections=48)

# ------------------------------------------------------------------ cover: 주황 철망 덮개
cover = Part("cover")
cover.add(trimesh.creation.annulus(r_min=R_COVER - RING_W, r_max=R_COVER, height=H, sections=64)
          .apply_transform(rot_x(90)).apply_translation([0, H / 2, 0]), ORANGE)
r_in = R_COVER - RING_W + 0.004
cover.cyl(NET, r_in, 0.003, [0, 0.01, 0], sections=48)                       # 뒤에 깔린 초록 망
cover.box(ORANGE, [2 * r_in, 0.025, 0.03], [0, H - 0.0125, 0])               # 가로 보강대
cover.box(ORANGE, [0.03, 0.025, 2 * r_in], [0, H - 0.0125, 0])               # 세로 보강대
# 마름모 철망: ±45° 가는 철선을 원 안에 잘라 배치
step, wire = 0.055, 0.008
for ang in (45, -45):
    a = math.radians(ang)
    n = np.array([-math.sin(a), 0, -math.cos(a)])                             # 철선에 수직인 방향 (XZ)
    for dd in np.arange(-r_in + step / 2, r_in, step):
        half = math.sqrt(max(r_in ** 2 - dd ** 2, 0))
        if half < 0.02:
            continue
        cover.box(ORANGE, [2 * half, wire, wire], dd * n + [0, H - 0.008, 0], rot_y(ang))
# 오른쪽 위 사각 점검구 (사진 기준 위 = -Z)
cx, cz, s, b = 0.17, -0.17, 0.22, 0.022
for dx, dz, sx, sz in ((0, -s / 2, s, b), (0, s / 2, s, b), (-s / 2, 0, b, s), (s / 2, 0, b, s)):
    cover.box(ORANGE, [sx, 0.03, sz], [cx + dx, H - 0.01, cz + dz])
s2 = 0.09
for dx, dz, sx, sz in ((0, -s2 / 2, s2, b * 0.7), (0, s2 / 2, s2, b * 0.7), (-s2 / 2, 0, b * 0.7, s2), (s2 / 2, 0, b * 0.7, s2)):
    cover.box(ORANGE, [sx, 0.026, sz], [cx + dx, H - 0.008, cz + dz])

# ------------------------------------------------------------------ sign: 덮개 위 표지판
sign = Part("sign")
SW, SH = 0.40, 0.17
sy, sz = H + 0.004, 0.17
sign.box(SIGN_BACK, [SW + 0.01, 0.006, SH + 0.01], [0, sy, sz])
sign.quad(SIGN, SW, SH, T(0, sy + 0.0035, sz) @ rot_x(-90))                  # 위를 보고, 글씨 위쪽 = -Z

if __name__ == "__main__":
    tris = export([body, cover, sign], OUT)
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles")
