"""용접 작업 구역 welding_zone.glb (H-FIRE-01 인화성 물질 옆 용접 + 미끼 겸용).

참고: 공장 용접 작업대 + 아크 용접기(바퀴형) + 산소(초록)·아세틸렌(노랑) 용기 카트 + 용접면,
      KOSHA 화재위험작업 지침 — 불티는 무풍 시 약 11 m 비산, 비산거리 내 가연물은 제거하거나
      방화포로 덮어야 함.

원점 = 작업대 앞 바닥 중심, 정면(작업자 쪽) = +Z.

노드
  body         : 작업대·작업물·용접기·가스 용기 카트·용접면·케이블 (항상 보임)
  flammable    : 작업대 옆 인화성 물질 — 기름 드럼 2개, 페인트 통, 기름 걸레 더미, 종이 박스 (위험 상태)
  fire_blanket : 인화성 물질을 덮은 회색 방화포 (안전 상태 대안)

python tools/3d/build_welding_zone.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from glb_kit import Part, T, export, mat, rot_x, rot_y, rot_z

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "hazards" / "welding_zone.glb"
FONT = "C:/Windows/Fonts/malgunbd.ttf"

STEEL = mat("table_steel", (78, 82, 88), rough=0.5, metal=0.35)
TOP = mat("table_top", (110, 114, 120), rough=0.4, metal=0.4)
WORK = mat("workpiece", (150, 150, 155), rough=0.4, metal=0.4)
WELDER = mat("welder_blue", (30, 90, 170), rough=0.5)
BLACK = mat("black", (25, 25, 26), rough=0.7)
O2 = mat("cyl_oxygen_green", (40, 130, 70), rough=0.5)
C2H2 = mat("cyl_acetylene_yellow", (235, 195, 30), rough=0.5)
BRASS = mat("brass", (200, 160, 70), rough=0.35, metal=0.4)
DRUM_RED = mat("drum_red", (185, 35, 30), rough=0.5)
DRUM_BLUE = mat("drum_blue", (35, 70, 150), rough=0.5)
CAN = mat("paint_can", (200, 200, 195), rough=0.4, metal=0.3)
RAG = mat("oily_rag", (120, 95, 60), rough=0.95)
CARD = mat("cardboard", (196, 150, 96), rough=0.9)
BLANKET = mat("fire_blanket", (176, 178, 172), rough=0.9)
RED = mat("red", (200, 30, 30), rough=0.5)


def flame_tex():
    """인화성 경고 스티커: 빨간 마름모 + 불꽃 + '인화성'."""
    s = 256
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.polygon([(s / 2, 4), (s - 4, s / 2), (s / 2, s - 4), (4, s / 2)], fill=(255, 255, 255, 255), outline=(220, 20, 20, 255), width=18)
    d.polygon([(128, 60), (160, 120), (150, 170), (106, 170), (96, 120)], fill=(20, 20, 20, 255))
    d.polygon([(128, 100), (142, 135), (128, 165), (114, 135)], fill=(255, 255, 255, 255))
    return img


FLAME = mat("ghs_flame", (255, 255, 255), texture=flame_tex(), alpha=254)

AX_X = rot_z(90)

# ================================================================== body
body = Part("body")
# 작업대 (1.4 x 0.8, 높이 0.8)
body.box(TOP, [1.4, 0.03, 0.8], [0, 0.8, -0.4])
for x in (-0.65, 0.65):
    for z in (-0.75, -0.05):
        body.box(STEEL, [0.06, 0.78, 0.06], [x, 0.39, z])
body.box(STEEL, [1.36, 0.04, 0.04], [0, 0.2, -0.75])
body.box(STEEL, [1.36, 0.04, 0.04], [0, 0.2, -0.05])
# 작업물: 철판 + 각관 용접 중
body.box(WORK, [0.6, 0.02, 0.4], [0.05, 0.825, -0.4])
body.box(WORK, [0.5, 0.06, 0.06], [0.05, 0.865, -0.4], rot_y(20))
body.box(WORK, [0.06, 0.06, 0.4], [-0.2, 0.865, -0.42])
# 용접면 (작업대 위)
body.box(BLACK, [0.22, 0.26, 0.12], [-0.45, 0.95, -0.25], rot_x(-60))
# 아크 용접기 (작업대 오른쪽, 바퀴형) + 케이블
wx, wz = 1.15, -0.45
body.box(WELDER, [0.4, 0.5, 0.6], [wx, 0.38, wz])
body.box(BLACK, [0.36, 0.04, 0.02], [wx, 0.55, wz + 0.31])
for dz in (-0.22, 0.22):
    body.cyl(BLACK, 0.07, 0.05, [wx + 0.22, 0.08, wz + dz], AX_X)
    body.cyl(BLACK, 0.07, 0.05, [wx - 0.22, 0.08, wz + dz], AX_X)
body.box(BLACK, [0.04, 0.04, 0.6], [wx - 0.25, 0.65, wz - 0.1], rot_x(60))  # 손잡이
body.bar(BLACK, [wx - 0.2, 0.3, wz + 0.25], [0.6, 0.83, -0.2], 0.025)       # 케이블
body.bar(BLACK, [wx - 0.2, 0.25, wz + 0.2], [0.3, 0.02, 0.3], 0.025)
# 가스 용기 카트 (작업대 뒤 왼쪽): 산소(초록) + 아세틸렌(노랑)
gx, gz = -1.05, -0.95
body.box(STEEL, [0.55, 0.05, 0.3], [gx, 0.12, gz])
body.box(STEEL, [0.04, 1.0, 0.04], [gx - 0.26, 0.6, gz - 0.14])
body.box(STEEL, [0.04, 1.0, 0.04], [gx + 0.26, 0.6, gz - 0.14])
body.box(STEEL, [0.56, 0.04, 0.04], [gx, 1.1, gz - 0.14])
for dx, m in ((-0.13, O2), (0.13, C2H2)):
    body.cyl(m, 0.11, 1.2, [gx + dx, 0.75, gz])
    body.sphere(m, 0.11, [gx + dx, 1.35, gz], scale=(1, 0.6, 1))
    body.cyl(BRASS, 0.03, 0.12, [gx + dx, 1.46, gz])
body.box(STEEL, [0.6, 0.03, 0.04], [gx, 1.0, gz + 0.13])                    # 고정 체인 자리
for s in (-1, 1):
    body.cyl(BLACK, 0.09, 0.05, [gx + s * 0.25, 0.09, gz + 0.05], AX_X)

# ================================================================== flammable: 인화성 물질 (작업대 왼쪽 1 m 안)
fl = Part("flammable")
fx, fz = -1.25, 0.15
fl.cyl(DRUM_RED, 0.29, 0.88, [fx - 0.2, 0.44, fz])
fl.cyl(DRUM_BLUE, 0.29, 0.88, [fx + 0.42, 0.44, fz - 0.05])
for m, x, z in ((DRUM_RED, fx - 0.2, fz), (DRUM_BLUE, fx + 0.42, fz - 0.05)):
    for y in (0.2, 0.68):
        fl.cyl(BLACK, 0.295, 0.03, [x, y, z])                                # 드럼 테
    fl.quad(FLAME, 0.18, 0.18, T(x, 0.5, z + 0.295))                           # 인화성 스티커
for i, (x, z) in enumerate(((fx - 0.25, fz + 0.5), (fx - 0.05, fz + 0.55), (fx + 0.15, fz + 0.48))):
    fl.cyl(CAN, 0.09, 0.2, [x, 0.1, z])                                       # 페인트 통
    fl.cyl(RED, 0.091, 0.06, [x, 0.12, z])
fl.sphere(RAG, 0.22, [fx + 0.55, 0.08, fz + 0.5], scale=(1.3, 0.35, 1.0))     # 기름 걸레 더미
fl.box(CARD, [0.5, 0.35, 0.4], [fx + 0.15, 1.06, fz - 0.05], rot_y(12))      # 드럼 위 종이 박스

# ================================================================== fire_blanket: 방화포로 덮음
fb = Part("fire_blanket")
fb.box(BLANKET, [1.35, 0.03, 1.05], [fx + 0.12, 1.26, fz + 0.12])
for (sx, sz, w, d) in ((fx - 0.53, fz + 0.12, 0.03, 1.05), (fx + 0.77, fz + 0.12, 0.03, 1.05),
                       (fx + 0.12, fz - 0.4, 1.35, 0.03), (fx + 0.12, fz + 0.64, 1.35, 0.03)):
    fb.box(BLANKET, [w, 1.25, d], [sx, 0.63, sz])                             # 사방으로 늘어뜨린 천
for x in (fx - 0.2, fx + 0.42):
    fb.box(BLANKET, [0.66, 0.03, 0.66], [x, 0.92, fz])                        # 드럼 윤곽

if __name__ == "__main__":
    tris = export([body, fl, fb], OUT)
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles")
