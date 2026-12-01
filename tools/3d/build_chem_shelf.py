"""화학약품 선반 chem_shelf.glb (H-CHEM-01 경고표지·MSDS 없음 + 미끼 겸용).

참고: 철제 4단 보관 선반 + 20 L 말통·4 L 갈색 병·소형 드럼 + 바닥 누출 방지 트레이.
산업안전보건법 제114조(MSDS 게시·비치)·제115조(용기 경고표시), GHS 그림문자(빨간 마름모).

선반 1.2 m(X) × 0.5 m(Z) × 1.8 m. 원점 = 선반 앞 바닥 중심(뒤판이 원점에서 -0.6 m), 정면 = +Z.

노드
  body     : 선반·용기·누출 방지 트레이 (항상 보임)
  label    : 용기마다 붙인 GHS 경고표지 (안전 상태)
  msds_box : 선반 옆 기둥에 단 노란 MSDS 비치함 (안전 상태)

python tools/3d/build_chem_shelf.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from glb_kit import Part, T, export, mat, rot_y

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "hazards" / "chem_shelf.glb"
FONT = "C:/Windows/Fonts/malgunbd.ttf"

STEEL = mat("shelf_steel", (120, 132, 140), rough=0.5, metal=0.3)
BOARD = mat("shelf_board", (168, 176, 182), rough=0.5, metal=0.2)
TRAY = mat("spill_tray_yellow", (235, 190, 25), rough=0.5)
WHITE_JUG = mat("jug_white", (235, 236, 232), rough=0.5)
BLUE_JUG = mat("jug_blue", (40, 90, 170), rough=0.5)
AMBER = mat("bottle_amber", (120, 60, 15), rough=0.2, alpha=230)
CAP = mat("cap_black", (25, 25, 25), rough=0.6)
DRUM = mat("drum_small", (60, 110, 160), rough=0.5)
MSDS_Y = mat("msds_box_yellow", (245, 200, 25), rough=0.5)


def ghs_tex():
    """GHS 경고표지: 흰 바탕 + 빨간 마름모 2개(불꽃·느낌표) + '위험'."""
    w, h = 300, 220
    img = Image.new("RGB", (w, h), (255, 255, 255))
    d = ImageDraw.Draw(img)
    for cx in (75, 185):
        d.polygon([(cx, 20), (cx + 52, 72), (cx, 124), (cx - 52, 72)], fill=(255, 255, 255), outline=(220, 20, 20), width=9)
    d.polygon([(75, 45), (92, 80), (86, 104), (64, 104), (58, 80)], fill=(20, 20, 20))       # 불꽃
    d.rectangle([180, 45, 190, 88], fill=(20, 20, 20))                                       # 느낌표
    d.rectangle([180, 96, 190, 106], fill=(20, 20, 20))
    f = ImageFont.truetype(FONT, 46)
    d.text((110, 140), "위험", font=f, fill=(20, 20, 20))
    d.rectangle([2, 2, w - 3, h - 3], outline=(20, 20, 20), width=4)
    return img


def msds_tex():
    w, h = 300, 360
    img = Image.new("RGB", (w, h), (245, 200, 25))
    d = ImageDraw.Draw(img)
    f1, f2 = ImageFont.truetype(FONT, 78), ImageFont.truetype(FONT, 34)
    for i, (t, f, y) in enumerate((("MSDS", f1, 50), ("물질안전", f2, 190), ("보건자료", f2, 240))):
        b = d.textbbox((0, 0), t, font=f)
        d.text(((w - (b[2] - b[0])) / 2 - b[0], y - b[1]), t, font=f, fill=(20, 20, 20))
    return img


GHS = mat("ghs_label", (255, 255, 255), rough=0.6, texture=ghs_tex())
MSDS = mat("msds_label", (255, 255, 255), rough=0.6, texture=msds_tex())

W, D, Hs = 1.2, 0.5, 1.8
ZC = -0.35                                   # 선반 중심 z (뒤판 ≈ -0.6)
LEVELS = [0.15, 0.6, 1.05, 1.5]

body = Part("body")
for x in (-W / 2, W / 2):                    # 기둥 4개
    for z in (ZC - D / 2, ZC + D / 2):
        body.box(STEEL, [0.04, Hs, 0.04], [x, Hs / 2, z])
for y in LEVELS:                             # 선반 판
    body.box(BOARD, [W, 0.025, D], [0, y, ZC])
body.box(STEEL, [W, 0.03, 0.03], [0, Hs, ZC + D / 2])
body.box(TRAY, [W - 0.05, 0.08, D - 0.04], [0, LEVELS[0] + 0.05, ZC])   # 누출 방지 트레이

containers = []   # (라벨 위치) 기록: (x, y, 앞면 z, 크기)
# 1단(바닥): 소형 드럼 2개
for x in (-0.3, 0.3):
    body.cyl(DRUM, 0.17, 0.4, [x, LEVELS[0] + 0.29, ZC])
    containers.append((x, LEVELS[0] + 0.3, ZC + 0.171, 0.15))
# 2단: 20 L 말통 3개
for i, x in enumerate((-0.38, 0.0, 0.38)):
    m = WHITE_JUG if i != 1 else BLUE_JUG
    body.box(m, [0.28, 0.36, 0.22], [x, LEVELS[1] + 0.19, ZC])
    body.cyl(CAP, 0.03, 0.04, [x + 0.08, LEVELS[1] + 0.39, ZC])
    body.box(m, [0.06, 0.05, 0.14], [x - 0.06, LEVELS[1] + 0.39, ZC])     # 손잡이
    containers.append((x, LEVELS[1] + 0.2, ZC + 0.111, 0.13))
# 3단: 4 L 갈색 병 5개
for x in (-0.44, -0.22, 0.0, 0.22, 0.44):
    body.cyl(AMBER, 0.07, 0.26, [x, LEVELS[2] + 0.14, ZC + 0.05])
    body.cyl(AMBER, 0.025, 0.06, [x, LEVELS[2] + 0.3, ZC + 0.05])
    body.cyl(CAP, 0.027, 0.03, [x, LEVELS[2] + 0.345, ZC + 0.05])
    containers.append((x, LEVELS[2] + 0.13, ZC + 0.05 + 0.071, 0.09))
# 4단: 말통 2개
for x in (-0.3, 0.3):
    body.box(WHITE_JUG, [0.28, 0.3, 0.22], [x, LEVELS[3] + 0.16, ZC])
    containers.append((x, LEVELS[3] + 0.16, ZC + 0.111, 0.12))

label = Part("label")
for (x, y, z, s) in containers:
    label.quad(GHS, s, s * 0.73, T(x, y, z + 0.004))

msds = Part("msds_box")
bx, by, bz = W / 2 + 0.17, 1.25, ZC + D / 2 - 0.02
msds.box(MSDS_Y, [0.28, 0.36, 0.1], [bx, by, bz])
msds.quad(MSDS, 0.24, 0.29, T(bx, by, bz + 0.051))
msds.box(STEEL, [0.1, 0.04, 0.04], [W / 2 + 0.03, by + 0.1, bz])          # 기둥에 거는 브래킷

if __name__ == "__main__":
    tris = export([body, label, msds], OUT)
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles")
