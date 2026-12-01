"""지게차 통로 forklift_aisle.glb (H-HIT-01 보행로·지게차 통로 구분 + 미끼 겸용).

바닥에 길게 깔리는 구역. 원점 = 구역 중심(바닥면), 길이 방향 = Z (8 m), 정면 = +Z.
  지게차 길   : x  -0.2 ~ 2.7
  보행자 통로 : x  -1.5 ~ -0.4

노드
  body         : 지게차(통로 위 정차) + 팔레트 짐 (항상 보임)
  walkway_line : 노란 경계선 + "보행자 통로" 바닥 글씨·발자국 (안전 상태)
  fence        : 경계선을 따라 세운 노랑·검정 안전펜스 (안전 상태)

python tools/3d/build_forklift_aisle.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from build_forklift import add_forklift
from glb_kit import Part, T, export, mat, rot_x, rot_y

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "hazards" / "forklift_aisle.glb"
FONT = "C:/Windows/Fonts/malgunbd.ttf"

LEN = 8.0
X_BOUND, X_WALK_OUT, X_LANE_OUT = -0.3, -1.55, 2.75

YELLOW_PAINT = mat("paint_yellow", (250, 205, 20), rough=0.5)
YELLOW = mat("fence_yellow", (245, 195, 20), rough=0.5)
BLACK = mat("fence_black", (25, 25, 25), rough=0.6)
WOOD = mat("pallet_wood", (176, 132, 82), rough=0.9)
CARD = mat("cardboard", (196, 150, 96), rough=0.9)
WRAP = mat("stretch_wrap", (220, 230, 235), rough=0.2, alpha=170)


def walkway_tex():
    """투명 바탕에 흰 발자국 2쌍 + '보행자 통로'."""
    w, h = 512, 1024
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    white = (255, 255, 255, 235)
    for cx, cy in ((190, 170), (320, 290), (190, 700), (320, 820)):          # 발자국
        d.ellipse([cx - 38, cy - 60, cx + 38, cy + 40], fill=white)
        d.ellipse([cx - 30, cy + 50, cx + 30, cy + 100], fill=white)
    f = ImageFont.truetype(FONT, 110)
    for i, line in enumerate(("보행자", "통로")):
        b = d.textbbox((0, 0), line, font=f)
        d.text(((w - (b[2] - b[0])) / 2 - b[0], 400 + i * 130 - b[1]), line, font=f, fill=white)
    return img


DECAL = mat("walkway_decal", (255, 255, 255), rough=0.6, texture=walkway_tex(), alpha=254)

# ================================================================== body: 지게차 + 팔레트 짐
body = Part("body")
add_forklift(body, T(1.25, 0, 0.6) @ rot_y(180))                   # 통로 안쪽을 보고 정차
px, pz = 1.25, -2.6                                                 # 팔레트
for dx in (-0.5, 0.0, 0.5):
    body.box(WOOD, [0.12, 0.1, 1.1], [px + dx, 0.05, pz])
body.box(WOOD, [1.1, 0.03, 1.1], [px, 0.115, pz])
for i, (dx, dz) in enumerate(((-0.27, -0.27), (0.27, -0.27), (-0.27, 0.27), (0.27, 0.27))):
    body.box(CARD, [0.52, 0.45, 0.52], [px + dx, 0.355, pz + dz])
    body.box(CARD, [0.52, 0.45, 0.52], [px + dx, 0.805, pz + dz])
body.box(WRAP, [1.08, 0.92, 1.08], [px, 0.59, pz])

# ================================================================== walkway_line: 바닥 선·글씨
line = Part("walkway_line")
for x in (X_BOUND, X_WALK_OUT, X_LANE_OUT):
    line.box(YELLOW_PAINT, [0.1, 0.004, LEN], [x, 0.002, 0])
for z in (-2.2, 2.2):                                              # 보행자 통로 표시 2곳
    line.quad(DECAL, 0.95, 1.9, T((X_BOUND + X_WALK_OUT) / 2, 0.005, z) @ rot_x(-90))

# ================================================================== fence: 경계 안전펜스
fence = Part("fence")
fx = X_BOUND - 0.08
posts = [-3.6 + i * 1.2 for i in range(7)]
for z in posts:
    fence.box(BLACK, [0.22, 0.03, 0.22], [fx, 0.015, z])                   # 받침
    for k in range(5):                                                      # 노랑·검정 줄무늬 기둥
        fence.box(YELLOW if k % 2 == 0 else BLACK, [0.07, 0.2, 0.07], [fx, 0.13 + k * 0.2, z])
for y in (0.45, 0.95):                                                      # 가로대
    fence.box(YELLOW, [0.05, 0.06, posts[-1] - posts[0]], [fx, y, 0])

if __name__ == "__main__":
    tris = export([body, line, fence], OUT)
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles")
