"""배경 소품 일괄 생성 → client/public/models/props/*.glb

맵을 실제 공장처럼 채우는 정상(안전한) 설비·자재. 모두 원점 = 바닥 중심, 정면 = +Z, 1 unit = 1 m.

  workbench       작업대 (바이스·공구·뒤 공구판)
  tool_cabinet    빨간 이동식 공구함
  pallet_rack     3단 팔레트 랙 (파란 기둥·주황 빔, 팔레트 짐 적재)
  parts_bins      부품 상자(파란 플라스틱) 적재 대차
  hand_cart       평대차 + 박스
  fire_ext        소화기 받침대 + 소화기 2대 + "소화기" 표지
  trash_bins      분리수거함 2개
  drums_pallet    누출 방지 팔레트 위 닫힌 드럼 4개
  cnc             머시닝센터(가공기)
  die_rack        금형 보관 랙
  partition       철망 칸막이 패널 (2 m)
  weld_screen     용접 차광 커튼 (주황, 2 m)
  sign_stand      "안전제일" 입간판
  wall_sign       벽 부착 안전 표지판 ("안전모 착용")
  lamp_box        새 조명 기구 박스 묶음 (조명 교체 상황 소품)

python tools/3d/build_props.py
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from glb_kit import Part, T, export, mat, rot_x, rot_y, rot_z

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "props"
FONT = "C:/Windows/Fonts/malgunbd.ttf"

STEEL = mat("steel", (150, 154, 160), rough=0.4, metal=0.35)
STEEL_D = mat("steel_dark", (70, 74, 80), rough=0.5, metal=0.3)
GREY = mat("paint_grey", (170, 174, 172), rough=0.6)
WOOD = mat("wood", (176, 132, 82), rough=0.9)
TOP_WOOD = mat("bench_top", (150, 112, 70), rough=0.8)
CARD = mat("cardboard", (196, 150, 96), rough=0.9)
CARD_D = mat("cardboard_dark", (170, 126, 78), rough=0.9)
TAPE = mat("tape", (220, 190, 140), rough=0.6)
WRAP = mat("stretch_wrap", (220, 230, 235), rough=0.2, alpha=150)
RED = mat("red", (200, 32, 30), rough=0.5)
BLUE = mat("blue", (38, 92, 170), rough=0.5)
ORANGE = mat("orange", (236, 120, 24), rough=0.5)
YELLOW = mat("yellow", (245, 200, 25), rough=0.5)
GREEN = mat("green", (60, 140, 80), rough=0.6)
BLACK = mat("black", (28, 28, 30), rough=0.7)
WHITE = mat("white", (238, 238, 234), rough=0.6)
GLASS = mat("glass", (170, 200, 215), rough=0.1, alpha=120)
CNC_BODY = mat("cnc_body", (215, 220, 222), rough=0.5)
CNC_BLUE = mat("cnc_blue", (40, 80, 140), rough=0.5)
MESH = mat("wire_mesh", (90, 95, 100), rough=0.5, metal=0.3, alpha=110)
WELD_CURTAIN = mat("weld_curtain", (230, 110, 20), rough=0.6, alpha=200, double=True)
AX_X = rot_z(90)
AX_Z = rot_x(90)


def font(n):
    return ImageFont.truetype(FONT, n)


def size_w(size_px, img, pad):
    """글자를 넣을 수 있는 최대 폭 (테두리·여백 제외)."""
    return img.width - 2 * pad


def text_tex(lines, bg, fg, size=(400, 300), sizes=None, border=None):
    img = Image.new("RGB", size, bg)
    d = ImageDraw.Draw(img)
    if border:
        d.rectangle([8, 8, size[0] - 9, size[1] - 9], outline=border, width=14)
    n = len(lines)
    pad = (40 if border else 16)
    for i, t in enumerate(lines):
        fs = sizes[i] if sizes else 90
        # 글자가 판(테두리 안쪽) 폭·높이를 넘지 않도록 글꼴 크기를 자동으로 줄임
        while True:
            f = font(fs)
            b = d.textbbox((0, 0), t, font=f)
            if (b[2] - b[0] <= size_w(size_px=fs, img=img, pad=pad) and b[3] - b[1] <= img.height / n - pad) or fs <= 12:
                break
            fs -= 4
        y = size[1] * (i + 0.5) / n - (b[3] - b[1]) / 2 - b[1]
        d.text(((size[0] - (b[2] - b[0])) / 2 - b[0], y), t, font=f, fill=fg)
    return img


def carton(p, size, pos, yaw=0, m=CARD):
    p.box(m, size, pos, rot_y(yaw))
    p.box(TAPE, [size[0] + 0.002, 0.004, 0.05], [pos[0], pos[1] + size[1] / 2, pos[2]], rot_y(yaw))


def pallet(p, x=0, z=0, y=0):
    for dx in (-0.5, 0, 0.5):
        p.box(WOOD, [0.12, 0.1, 1.1], [x + dx, y + 0.05, z])
    p.box(WOOD, [1.1, 0.025, 1.1], [x, y + 0.112, z])


def pallet_load(p, x=0, z=0, y=0, layers=2):
    pallet(p, x, z, y)
    for lv in range(layers):
        for i in range(2):
            for j in range(2):
                carton(p, [0.52, 0.4, 0.52], [x - 0.27 + i * 0.54, y + 0.125 + 0.2 + lv * 0.4, z - 0.27 + j * 0.54],
                       m=CARD if (i + j + lv) % 2 else CARD_D)
    p.box(WRAP, [1.1, layers * 0.4 + 0.02, 1.1], [x, y + 0.125 + layers * 0.2, z])


def save(name, parts):
    path = OUT / f"{name}.glb"
    tris = export(parts, path)
    print(f"{name:14s} {path.stat().st_size // 1024:4d} KB {tris:5d} tris")


# ---------------------------------------------------------------- workbench
def workbench():
    p = Part("body")
    p.box(TOP_WOOD, [1.8, 0.05, 0.75], [0, 0.88, 0])
    for x in (-0.85, 0.85):
        for z in (-0.33, 0.33):
            p.box(STEEL_D, [0.05, 0.86, 0.05], [x, 0.43, z])
    p.box(STEEL_D, [1.75, 0.03, 0.7], [0, 0.18, 0])                     # 아래 선반
    p.box(GREY, [1.8, 0.9, 0.03], [0, 1.36, -0.36])                     # 뒤 공구판
    for i in range(10):
        p.box(STEEL_D, [0.01, 0.12 + (i % 3) * 0.04, 0.02], [-0.8 + i * 0.17, 1.45, -0.33])  # 걸린 공구
    p.box(STEEL_D, [0.16, 0.12, 0.2], [0.65, 0.97, 0.18])                # 바이스
    p.box(STEEL, [0.04, 0.05, 0.25], [0.65, 1.01, 0.32])
    p.box(RED, [0.3, 0.06, 0.05], [-0.3, 0.92, 0.15], rot_y(20))         # 드라이버·망치
    p.box(STEEL, [0.25, 0.03, 0.04], [-0.55, 0.92, 0.05], rot_y(-30))
    carton(p, [0.34, 0.22, 0.28], [-0.1, 0.18 + 0.12, 0.05])
    save("workbench", [p])


def tool_cabinet():
    p = Part("body")
    p.box(RED, [0.7, 0.85, 0.46], [0, 0.5, 0])
    for i in range(6):
        p.box(STEEL, [0.6, 0.012, 0.01], [0, 0.18 + i * 0.13, 0.235])     # 서랍 손잡이
        p.box(mat("drawer_line", (150, 22, 20)), [0.68, 0.005, 0.005], [0, 0.12 + i * 0.13, 0.232])
    p.box(BLACK, [0.72, 0.03, 0.48], [0, 0.94, 0])
    for x in (-0.28, 0.28):
        for z in (-0.17, 0.17):
            p.cyl(BLACK, 0.04, 0.03, [x, 0.04, z], AX_X)
    p.box(STEEL, [0.04, 0.04, 0.4], [0.37, 0.75, 0])                     # 미는 손잡이
    save("tool_cabinet", [p])


def pallet_rack():
    p = Part("body")
    W, D, levels = 2.7, 1.1, (0.0, 1.5, 3.0)
    for x in (-W / 2, W / 2):
        for z in (-D / 2, D / 2):
            p.box(BLUE, [0.08, 4.4, 0.08], [x, 2.2, z])
        for y in (0.6, 1.8, 3.0, 4.1):
            p.bar(BLUE, [x, y, -D / 2], [x, y + 0.6, D / 2], 0.03)
    for y in levels[1:]:
        for z in (-D / 2, D / 2):
            p.box(ORANGE, [W, 0.12, 0.06], [0, y, z])
    for y in levels:
        for x in (-0.68, 0.68):
            pallet_load(p, x, 0, y + (0.06 if y else 0), layers=2 if y < 3 else 1)
    save("pallet_rack", [p])


def parts_bins():
    p = Part("body")
    p.box(STEEL_D, [0.85, 0.04, 0.55], [0, 0.18, 0])
    for x in (-0.38, 0.38):
        for z in (-0.23, 0.23):
            p.cyl(BLACK, 0.06, 0.04, [x, 0.06, z], AX_X)
    p.box(STEEL_D, [0.04, 0.9, 0.04], [-0.42, 0.63, -0.25])
    p.box(STEEL_D, [0.04, 0.9, 0.04], [-0.42, 0.63, 0.25])
    p.box(STEEL_D, [0.04, 0.04, 0.54], [-0.42, 1.06, 0])
    for lv in range(3):
        for i, x in enumerate((-0.2, 0.2)):
            y = 0.2 + lv * 0.26
            p.box(BLUE, [0.38, 0.24, 0.5], [x, y + 0.12, 0])
            p.box(mat("bin_inside", (24, 60, 120)), [0.32, 0.01, 0.44], [x, y + 0.235, 0])
            p.box(WHITE, [0.1, 0.05, 0.004], [x, y + 0.14, 0.252])          # 라벨
    save("parts_bins", [p])


def hand_cart():
    p = Part("body")
    p.box(BLUE, [1.2, 0.05, 0.7], [0, 0.2, 0])
    p.box(STEEL_D, [0.04, 0.8, 0.04], [-0.58, 0.6, -0.3])
    p.box(STEEL_D, [0.04, 0.8, 0.04], [-0.58, 0.6, 0.3])
    p.box(STEEL_D, [0.04, 0.04, 0.64], [-0.58, 1.0, 0])
    for x in (-0.5, 0.5):
        for z in (-0.28, 0.28):
            p.cyl(BLACK, 0.08, 0.05, [x, 0.08, z], AX_X)
    carton(p, [0.45, 0.35, 0.45], [-0.15, 0.4, -0.1], 5)
    carton(p, [0.4, 0.3, 0.4], [0.3, 0.375, 0.1], -8, CARD_D)
    carton(p, [0.38, 0.28, 0.36], [-0.12, 0.73, -0.08], 12)
    save("hand_cart", [p])


def fire_ext():
    p = Part("body")
    p.box(RED, [0.5, 0.04, 0.3], [0, 0.02, 0])
    p.box(RED, [0.04, 1.3, 0.04], [0, 0.65, -0.12])
    p.quad(mat("sign_fire", (255, 255, 255), texture=text_tex(["소화기"], (215, 30, 30), (255, 255, 255), (400, 180), [110])),
           0.42, 0.19, T(0, 1.2, -0.095))
    for x in (-0.12, 0.12):
        p.cyl(RED, 0.08, 0.45, [x, 0.27, 0])
        p.sphere(RED, 0.08, [x, 0.5, 0], scale=(1, 0.5, 1))
        p.box(BLACK, [0.05, 0.08, 0.03], [x, 0.56, 0])
        p.box(BLACK, [0.02, 0.02, 0.2], [x + 0.03, 0.45, 0.06], rot_x(40))   # 호스
    save("fire_ext", [p])


def trash_bins():
    p = Part("body")
    for x, m, t in ((-0.3, BLUE, "재활용"), (0.3, GREEN, "일반")):
        p.box(m, [0.5, 0.8, 0.5], [x, 0.4, 0])
        p.box(BLACK, [0.52, 0.04, 0.52], [x, 0.82, 0])
        p.quad(mat(f"lbl_{t}", (255, 255, 255), texture=text_tex([t], (255, 255, 255), (20, 20, 20), (300, 150), [80])),
               0.3, 0.15, T(x, 0.6, 0.251))
    save("trash_bins", [p])


def drums_pallet():
    p = Part("body")
    p.box(YELLOW, [1.3, 0.3, 1.3], [0, 0.15, 0])                         # 누출 방지 팔레트
    p.box(BLACK, [1.2, 0.01, 1.2], [0, 0.305, 0])
    for i, (x, z) in enumerate(((-0.31, -0.31), (0.31, -0.31), (-0.31, 0.31), (0.31, 0.31))):
        m = BLUE if i % 2 else mat("drum_grey", (120, 126, 132), rough=0.5)
        p.cyl(m, 0.29, 0.88, [x, 0.75, z])
        for y in (0.5, 0.98):
            p.cyl(BLACK, 0.295, 0.025, [x, y, z])
        p.cyl(BLACK, 0.29, 0.01, [x, 1.195, z])
        p.cyl(STEEL, 0.03, 0.02, [x + 0.15, 1.2, z])
    save("drums_pallet", [p])


def cnc():
    p = Part("body")
    p.box(CNC_BODY, [2.2, 2.1, 1.7], [0, 1.05, -0.1])
    p.box(CNC_BLUE, [2.22, 0.25, 1.72], [0, 0.125, -0.1])
    p.box(CNC_BLUE, [2.22, 0.12, 1.72], [0, 2.06, -0.1])
    p.box(GLASS, [0.9, 0.7, 0.02], [-0.25, 1.25, 0.76])                    # 문 창
    p.box(STEEL_D, [1.4, 1.1, 0.03], [-0.25, 1.1, 0.755])                  # 문
    p.box(GLASS, [0.9, 0.7, 0.02], [-0.25, 1.2, 0.775])
    p.box(STEEL, [0.04, 0.4, 0.05], [0.4, 1.1, 0.8])                       # 문 손잡이
    p.box(mat("panel_dark", (50, 54, 60)), [0.45, 0.6, 0.12], [0.85, 1.35, 0.75])  # 조작반
    p.box(mat("screen", (60, 110, 160), emissive=[0.1, 0.2, 0.35]), [0.32, 0.22, 0.01], [0.85, 1.5, 0.815])
    for dx in (-0.12, 0, 0.12):
        p.cyl(mat("btn_g", (40, 190, 70)), 0.018, 0.02, [0.85 + dx, 1.22, 0.82], AX_Z)
    p.cyl(RED, 0.03, 0.03, [1.0, 1.12, 0.82], AX_Z)
    p.cyl(mat("tower_g", (60, 220, 90), emissive=[0.2, 0.6, 0.25]), 0.04, 0.08, [1.0, 2.2, 0.6])   # 경광등
    p.cyl(mat("tower_y", (240, 200, 30)), 0.04, 0.08, [1.0, 2.28, 0.6])
    p.cyl(RED, 0.04, 0.08, [1.0, 2.36, 0.6])
    p.box(mat("chip_bin", (90, 95, 100)), [0.6, 0.4, 0.5], [-1.4, 0.2, 0.3])  # 칩 통
    # 창 안쪽: 테이블·공작물(고정) + 주축(노드 spindle, 원점 = 회전축, 클라이언트가 Y축으로 회전)
    p.box(STEEL_D, [1.1, 0.12, 0.6], [-0.25, 0.85, 0.25])
    p.box(mat("workpiece", (175, 178, 182), rough=0.3, metal=0.5), [0.3, 0.12, 0.2], [-0.25, 0.97, 0.3])
    p.box(CNC_BODY, [0.3, 0.5, 0.3], [-0.25, 1.75, 0.3])
    sp = Part("spindle", T(-0.25, 1.4, 0.3))
    sp.cyl(STEEL, 0.07, 0.2, [0, 0, 0])
    sp.cyl(STEEL_D, 0.02, 0.18, [0, -0.19, 0])
    sp.box(mat("tool_flute", (220, 180, 60), metal=0.5), [0.05, 0.12, 0.012], [0, -0.22, 0])
    save("cnc", [p, sp])


def die_rack():
    """금형 랙 3단 × 3칸. 금형 하나하나를 slot_1~slot_9 노드로 → 맵마다 채워진 칸 수가 다름."""
    p = Part("body")
    for x in (-0.75, 0.75):
        for z in (-0.3, 0.3):
            p.box(STEEL_D, [0.06, 1.5, 0.06], [x, 0.75, z])
    die = mat("die_steel", (110, 116, 124), rough=0.35, metal=0.5)
    slots = []
    for y in (0.1, 0.6, 1.1):
        p.box(STEEL, [1.56, 0.04, 0.62], [0, y, 0])
        for i, x in enumerate((-0.5, 0.0, 0.5)):
            s_ = Part(f"slot_{len(slots) + 1}")
            h = 0.18 + 0.06 * ((i + int(y * 10)) % 3)
            s_.box(die, [0.36, h, 0.4], [x, y + 0.02 + h / 2, 0])
            s_.box(YELLOW, [0.1, 0.04, 0.004], [x, y + 0.05, 0.202])
            slots.append(s_)
    save("die_rack", [p, *slots])


def partition():
    p = Part("body")
    p.box(YELLOW, [2.0, 0.05, 0.05], [0, 1.8, 0])
    p.box(YELLOW, [2.0, 0.05, 0.05], [0, 0.15, 0])
    for x in (-1.0, 1.0):
        p.box(YELLOW, [0.05, 1.8, 0.05], [x, 0.9, 0])
        p.box(STEEL_D, [0.3, 0.02, 0.3], [x, 0.01, 0])
    p.box(MESH, [1.95, 1.6, 0.01], [0, 0.98, 0])
    save("partition", [p])


def weld_screen():
    p = Part("body")
    for x in (-1.0, 1.0):
        p.box(STEEL_D, [0.04, 1.9, 0.04], [x, 0.95, 0])
        p.box(STEEL_D, [0.04, 0.03, 0.6], [x, 0.03, 0])
    p.box(STEEL_D, [2.04, 0.04, 0.04], [0, 1.9, 0])
    p.box(WELD_CURTAIN, [1.95, 1.65, 0.01], [0, 1.03, 0])
    save("weld_screen", [p])


def sign_stand():
    p = Part("body")
    p.box(STEEL_D, [0.4, 0.03, 0.4], [0, 0.015, 0])
    p.box(STEEL_D, [0.05, 1.3, 0.05], [0, 0.65, 0])
    # 양면 표지: 판(두께 2 cm) 앞뒤에 같은 글자 (뒷면은 Y축 180° 돌려 붙여야 글자가 바로 읽힘)
    p.box(WHITE, [0.72, 0.33, 0.02], [0, 1.45, 0])
    tex = text_tex(["안전제일"], (30, 120, 60), (255, 255, 255), (500, 220), [130], border=(255, 255, 255))
    face = mat("sign_safety_first", (255, 255, 255), texture=tex)
    p.quad(face, 0.7, 0.31, T(0, 1.45, 0.011))
    p.quad(face, 0.7, 0.31, T(0, 1.45, -0.011) @ rot_y(180))
    save("sign_stand", [p])


def wall_sign():
    p = Part("body")
    tex = text_tex(["안전모", "착용"], (25, 80, 170), (255, 255, 255), (300, 360), [100, 100], border=(255, 255, 255))
    p.box(WHITE, [0.5, 0.6, 0.01], [0, 1.8, 0.005])
    p.quad(mat("sign_helmet", (255, 255, 255), texture=tex), 0.46, 0.55, T(0, 1.8, 0.012))
    save("wall_sign", [p])


def lamp_box():
    p = Part("body")
    for i in range(3):
        carton(p, [0.6, 0.15, 0.3], [0, 0.075 + i * 0.15, 0], 3 * i, WHITE if i % 2 else CARD)
    p.box(STEEL, [0.9, 0.05, 0.12], [0.6, 0.025, 0.25], rot_y(20))         # 꺼낸 조명기구
    save("lamp_box", [p])


# ================================================================ 실제 공장 설비·안전시설 (2026-11-30 추가)
# 참고: 산업단지 안전디자인 가이드북(보행자·지게차 통로 색 구분, 소화전·비상구·MSDS 게시), 시각적 작업장(5S) 자료
#       — 공장 내부에 흔히 있는데 우리 맵에 없던 것들.
CRANE_Y = mat("crane_yellow", (240, 185, 20), rough=0.45, metal=0.2)
STRIPE_K = mat("stripe_black", (25, 25, 25), rough=0.6)
HOOK = mat("hook_steel", (110, 112, 116), rough=0.35, metal=0.6)
CABLE = mat("cable", (40, 40, 42), rough=0.5, metal=0.3)
HYD_RED = mat("hydrant_red", (196, 26, 26), rough=0.45)
LAMP_RED = mat("hydrant_lamp", (255, 60, 40), rough=0.3, emissive=[1.0, 0.15, 0.1])

HALL_L, RUN_X, RUN_Y = 39.2, 10.95, 4.55   # 공장 길이, 주행 레일 x 위치(벽 기둥 안쪽), 레일 높이(조명 5.4 m 아래)
BAYS_Z = (-18, -12, -6, 0, 6, 12, 18)


def crane_runway():
    """천장크레인 주행 레일(런웨이): 양쪽 벽 기둥에 브래킷으로 붙은 I형강 + 레일. 맵 원점에 그대로 놓음."""
    p = Part("body")
    for s in (-1, 1):
        x = s * RUN_X
        p.box(STEEL_D, [0.3, 0.04, HALL_L], [x, RUN_Y - 0.36, 0])          # 아래 플랜지
        p.box(STEEL_D, [0.03, 0.34, HALL_L], [x, RUN_Y - 0.19, 0])         # 웨브
        p.box(STEEL_D, [0.3, 0.04, HALL_L], [x, RUN_Y - 0.02, 0])          # 위 플랜지
        p.box(STEEL, [0.06, 0.05, HALL_L], [x, RUN_Y + 0.025, 0])          # 주행 레일
        for z in BAYS_Z:                                                   # 기둥 브래킷
            p.box(STEEL_D, [abs(11.3 - RUN_X) + 0.3, 0.3, 0.25], [s * (RUN_X + 11.3) / 2, RUN_Y - 0.55, z])
            p.bar(STEEL_D, [s * 11.3, RUN_Y - 1.4, z], [s * (RUN_X + 0.1), RUN_Y - 0.6, z], 0.1)
        for z in (-HALL_L / 2 + 0.1, HALL_L / 2 - 0.1):                    # 끝 정지대(스토퍼)
            p.box(CRANE_Y, [0.3, 0.3, 0.2], [x, RUN_Y + 0.15, z])
    save("crane_runway", [p])


def crane_bridge():
    """천장크레인 거더(다리)·횡행 트롤리·호이스트·훅. 맵에서 z 방향으로 천천히 오감 (좌우 대칭이라 방향 전환해도 같아 보임)."""
    p = Part("body")
    top = RUN_Y + 0.55
    for z in (-0.45, 0.45):                                                # 2중 거더 (박스형)
        p.box(CRANE_Y, [2 * RUN_X - 0.2, 0.6, 0.32], [0, top - 0.3, z])
    for s in (-1, 1):                                                      # 새들(엔드 트럭) + 바퀴
        p.box(CRANE_Y, [0.4, 0.36, 2.4], [s * RUN_X, RUN_Y + 0.25, 0])
        for k, z in enumerate((-1.0, -0.5, 0, 0.5, 1.0)):                 # 경고 줄무늬
            p.box(STRIPE_K if k % 2 else CRANE_Y, [0.41, 0.37, 0.25], [s * RUN_X, RUN_Y + 0.25, z * 1.1])
        for z in (-0.9, 0.9):
            p.cyl(HOOK, 0.13, 0.08, [s * RUN_X, RUN_Y + 0.12, z], rot_z(90))
        p.box(STEEL_D, [0.5, 0.45, 0.5], [s * (RUN_X - 0.7), top - 0.1, 0.9])  # 주행 모터
    # 트롤리 + 호이스트 (가운데에서 약간 옆)
    tx = 1.5
    p.box(STEEL_D, [1.1, 0.25, 1.3], [tx, top + 0.13, 0])
    p.cyl(CRANE_Y, 0.32, 0.9, [tx, top - 0.05, 0], rot_z(90))           # 와이어 드럼
    p.box(STEEL_D, [0.4, 0.4, 0.4], [tx + 0.65, top + 0.05, 0])          # 호이스트 모터
    hook_y = 2.9
    for dz in (-0.08, 0.08):
        p.bar(CABLE, [tx, top - 0.4, dz], [tx, hook_y + 0.35, dz], 0.025)
    p.box(CRANE_Y, [0.3, 0.35, 0.22], [tx, hook_y + 0.2, 0])            # 훅 블록
    p.box(HOOK, [0.06, 0.25, 0.06], [tx, hook_y - 0.05, 0])
    p.box(HOOK, [0.18, 0.05, 0.06], [tx + 0.06, hook_y - 0.17, 0])       # 훅 끝
    tex = text_tex(["5 TON"], (240, 185, 20), (20, 20, 20), (400, 140), [100])
    face = mat("crane_rating", (255, 255, 255), texture=tex)
    for z, r in ((0.62, 0), (-0.62, 180)):
        p.quad(face, 1.0, 0.35, T(-3.5, top - 0.3, z) @ rot_y(r))
    save("crane_bridge", [p])


def hydrant():
    """옥내소화전함 (벽 부착, 정면 +Z): 빨간 함 + '소화전' 글자 + 위 표시등."""
    p = Part("body")
    p.box(HYD_RED, [0.75, 1.3, 0.18], [0, 1.55, 0.09])
    p.box(STEEL_D, [0.02, 0.9, 0.02], [0.3, 1.5, 0.19])                 # 손잡이
    tex = text_tex(["소화전"], (196, 26, 26), (255, 255, 255), (300, 120), [90])
    p.quad(mat("hydrant_text", (255, 255, 255), texture=tex), 0.5, 0.2, T(0, 1.95, 0.182))
    p.cyl(LAMP_RED, 0.06, 0.06, [0, 2.3, 0.08])
    p.box(RED, [0.6, 0.02, 0.4], [0, 0.01, 0.35])                        # 앞 바닥 '물건 적치 금지' 칠
    save("hydrant", [p])


def exit_sign():
    """비상구 유도등 (벽 부착, 정면 +Z). 녹색 바탕 흰 글자 '비상구' + 달리는 사람 대신 화살표."""
    p = Part("body")
    p.box(WHITE, [0.46, 0.2, 0.06], [0, 0, 0.03])
    tex = text_tex(["비상구 →"], (20, 150, 70), (255, 255, 255), (460, 180), [110])
    p.quad(mat("exit_face", (255, 255, 255), texture=tex, emissive=[0.25, 0.25, 0.25]), 0.42, 0.16, T(0, 0, 0.062))
    save("exit_sign", [p])
    p = Part("body")
    p.box(WHITE, [0.46, 0.2, 0.06], [0, 0, 0.03])
    tex = text_tex(["← 비상구"], (20, 150, 70), (255, 255, 255), (460, 180), [110])
    p.quad(mat("exit_face_l", (255, 255, 255), texture=tex, emissive=[0.25, 0.25, 0.25]), 0.42, 0.16, T(0, 0, 0.062))
    save("exit_sign_l", [p])


def safety_board():
    """안전보건 게시판 (벽 부착, 정면 +Z): MSDS·작업안전수칙·위험성평가 게시 (산업안전보건법상 MSDS 게시·비치)."""
    p = Part("body")
    p.box(STEEL, [1.9, 1.25, 0.04], [0, 1.6, 0.02])
    head = text_tex(["안전보건 게시판"], (25, 80, 170), (255, 255, 255), (760, 110), [80])
    p.quad(mat("board_head", (255, 255, 255), texture=head), 1.8, 0.26, T(0, 2.06, 0.045))
    for i, (title, color) in enumerate((("MSDS", (230, 120, 20)), ("작업안전수칙", (30, 130, 70)), ("위험성평가", (200, 40, 40)))):
        tex = text_tex([title, "━━━━", "· · · · · ·", "· · · · · ·"], (248, 248, 244), color, (300, 360), [56, 30, 34, 34])
        p.quad(mat(f"board_sheet_{i}", (255, 255, 255), texture=tex), 0.55, 0.72, T(-0.6 + i * 0.6, 1.5, 0.045))
    save("safety_board", [p])


def bollard():
    """볼라드(충돌 방지 기둥): 노란 강관 + 검은 띠, 바닥 앵커판."""
    p = Part("body")
    p.box(STEEL_D, [0.25, 0.02, 0.25], [0, 0.01, 0])
    for k in range(5):
        p.cyl(STRIPE_K if k % 2 else CRANE_Y, 0.07, 0.2, [0, 0.12 + k * 0.2, 0], sections=16)
    p.sphere(CRANE_Y, 0.07, [0, 1.02, 0], scale=(1, 0.5, 1), subdiv=1)
    save("bollard", [p])


def guard_fence():
    """보행자 안전펜스 2 m 한 칸 (노란 기둥 2개 + 가로대 2줄 + 발 걸림막). 로컬 x 방향으로 2 m."""
    p = Part("body")
    for x in (-0.95, 0.95):
        p.box(STEEL_D, [0.18, 0.02, 0.18], [x, 0.01, 0])
        p.box(CRANE_Y, [0.06, 1.1, 0.06], [x, 0.56, 0])
    for y in (0.55, 1.05):
        p.box(CRANE_Y, [1.9, 0.05, 0.05], [0, y, 0])
    p.box(CRANE_Y, [1.9, 0.15, 0.02], [0, 0.12, 0])
    save("guard_fence", [p])


def pallet_jack():
    """수동 파레트 트럭 (핸드자키): 포크 2개 + 유압 펌프 + 손잡이. 정면(+Z) = 포크 끝."""
    p = Part("body")
    for x in (-0.27, 0.27):
        p.box(RED, [0.16, 0.07, 1.15], [x, 0.06, 0.2])
        p.cyl(BLACK, 0.04, 0.06, [x, 0.04, 0.72], rot_z(90))
    p.box(RED, [0.7, 0.12, 0.2], [0, 0.1, -0.42])
    p.cyl(STEEL_D, 0.06, 0.35, [0, 0.3, -0.45])
    for x in (-0.1, 0.1):
        p.cyl(BLACK, 0.08, 0.06, [x, 0.08, -0.48], rot_z(90))
    p.bar(STEEL_D, [0, 0.45, -0.47], [0, 1.15, -0.72], 0.035)
    p.box(BLACK, [0.35, 0.05, 0.05], [0, 1.18, -0.73])
    save("pallet_jack", [p])


# ================================================================ 설비별 가공 전·후 물품 (2026-11-30)
# 각 설비가 무엇을 만드는지 정하고, 설비 옆에 원자재(가공 전)와 가공품(가공 후)을 둔다. 실제 현장처럼 상태 표찰을 붙임.
#   프레스   : 철판 블랭크(코일에서 자른 평판) → 프레스 성형 브라켓 (철망 바스켓에 담김)
#   가공기   : 환봉(둥근 쇠막대) → 가공된 플랜지 (부품 트레이 대차)
#   용접대   : 철판·각관 → 용접된 프레임
#   조립대   : 부품 상자(토트) → 포장된 완제품 박스
#   컨베이어 : 낱개 제품 토트 → 테이핑된 출하 박스 팔레트
# 쌓인 양이 제각각이도록 내용물을 층(fill_1 = 맨 아래 … fill_N = 맨 위)으로 나눠 노드로 내보낸다.
# 맵 생성기가 물건마다 몇 층까지 보일지 정함 (nodes: fill_k false = 그 층 숨김).
SHEET = mat("steel_sheet", (168, 172, 178), rough=0.3, metal=0.55)
SHEET_E = mat("steel_sheet_edge", (120, 124, 130), rough=0.4, metal=0.5)
OILED = mat("machined", (196, 200, 206), rough=0.2, metal=0.7)
BAR = mat("bar_stock", (140, 142, 146), rough=0.35, metal=0.55)
TOTE = mat("tote_blue", (40, 100, 180), rough=0.6)
TOTE_G = mat("tote_grey", (120, 126, 132), rough=0.6)
PRIMER = mat("primer_red", (150, 60, 45), rough=0.6)


def status_tag(p, text, bg, pos, yaw=0):
    """현장 상태 표찰 (원자재 / 가공품 / 완제품) — 작은 판, 양면."""
    return  # Stock status placards removed by product request; keep hazard labels.


RAW_BG, WIP_BG, DONE_BG = (200, 120, 20), (40, 110, 190), (30, 140, 70)


def fills(n):
    return [Part(f"fill_{i + 1}") for i in range(n)]


def wire_basket(p, w=0.8, d=0.6, h=0.5, y=0.0):
    p.box(STEEL_D, [w, 0.02, d], [0, y + 0.04, 0])
    for x in (-w / 2, w / 2):
        for z in (-d / 2, d / 2):
            p.box(STEEL_D, [0.03, h, 0.03], [x, y + h / 2, z])
    p.box(MESH, [w, h, 0.01], [0, y + h / 2, d / 2])
    p.box(MESH, [w, h, 0.01], [0, y + h / 2, -d / 2])
    p.box(MESH, [0.01, h, d], [w / 2, y + h / 2, 0])
    p.box(MESH, [0.01, h, d], [-w / 2, y + h / 2, 0])


def press_raw():
    """프레스 원자재: 팔레트 위 철판 블랭크 더미 (5층, 층마다 4장)."""
    p = Part("body")
    pallet(p)
    f = fills(5)
    for i in range(20):
        f[i // 4].box(SHEET if i % 2 else SHEET_E, [1.0, 0.012, 0.8], [0.01 * (i % 3), 0.13 + i * 0.013, 0.008 * (i % 2)])
    status_tag(p, "원자재", RAW_BG, [0, 0.5, 0.44])
    save("press_raw", [p, *f])


def press_done():
    """프레스 가공품: 철망 바스켓에 담긴 ㄷ자 성형 브라켓 (4층)."""
    p = Part("body")
    wire_basket(p)
    f = fills(4)
    for i in range(32):
        layer = i // 8
        x, z, yy = -0.28 + (i % 4) * 0.19, -0.16 + (i // 4 % 2) * 0.3, 0.08 + layer * 0.1 + (i % 3) * 0.015
        f[layer].box(SHEET, [0.16, 0.012, 0.1], [x, yy, z], rot_y(i * 23))
        f[layer].box(SHEET_E, [0.012, 0.05, 0.1], [x + 0.07, yy + 0.025, z], rot_y(i * 23))
    status_tag(p, "가공품", WIP_BG, [0, 0.58, 0.31])
    save("press_done", [p, *f])


def cnc_raw():
    """가공기 원자재: 받침대 위 환봉 묶음 (4층)."""
    p = Part("body")
    for x in (-0.45, 0.45):
        p.box(STEEL_D, [0.08, 0.35, 0.7], [x, 0.175, 0])
    f = fills(4)
    for row in range(4):
        for col in range(5 - row % 2):
            f[row].cyl(BAR, 0.035, 1.3, [0, 0.39 + row * 0.065, -0.16 + col * 0.075 + (row % 2) * 0.037], rot_z(90), sections=12)
    status_tag(p, "원자재", RAW_BG, [0.62, 0.45, 0], 90)
    save("cnc_raw", [p, *f])


def cnc_done():
    """가공기 가공품: 부품 트레이 대차 위 플랜지 (아래 칸 앞·뒤, 위 칸 앞·뒤 = 4묶음)."""
    p = Part("body")
    f = fills(4)
    for s_i, y in enumerate((0.3, 0.65)):
        p.box(STEEL, [0.8, 0.03, 0.55], [0, y, 0])
        for i in range(6):
            x, z = -0.25 + (i % 3) * 0.25, -0.12 + (i // 3) * 0.24
            g = f[s_i * 2 + i // 3]
            g.cyl(OILED, 0.08, 0.04, [x, y + 0.035, z], sections=16)
            g.cyl(BLACK, 0.025, 0.045, [x, y + 0.036, z], sections=8)
    for x in (-0.38, 0.38):
        for z in (-0.25, 0.25):
            p.box(STEEL_D, [0.03, 0.75, 0.03], [x, 0.4, z])
            p.cyl(BLACK, 0.04, 0.03, [x, 0.04, z], rot_z(90))
    status_tag(p, "가공품", WIP_BG, [0, 0.85, 0.28])
    save("cnc_done", [p, *f])


def weld_raw():
    """용접 원자재: 받침목 위 철판(아래) + 각관(위) — 4층."""
    p = Part("body")
    for z in (-0.4, 0.4):
        p.box(WOOD, [1.3, 0.08, 0.1], [0, 0.04, z])
    f = fills(4)
    for i in range(6):
        f[i // 3].box(SHEET_E, [1.2, 0.015, 0.9], [0, 0.09 + i * 0.016, 0])
    for i in range(6):
        f[2 + i // 3].box(PRIMER, [1.3, 0.06, 0.06], [0, 0.22 + (i // 3) * 0.065, -0.2 + (i % 3) * 0.2])
    status_tag(p, "원자재", RAW_BG, [0, 0.45, 0.46])
    save("weld_raw", [p, *f])


def weld_done():
    """용접 가공품: 사각 프레임을 겹쳐 쌓음 (4개)."""
    p = Part("body")
    f = fills(4)
    for i in range(4):
        y = 0.04 + i * 0.07
        for z in (-0.4, 0.4):
            f[i].box(PRIMER, [1.0, 0.05, 0.05], [0, y, z])
        for x in (-0.48, 0.48):
            f[i].box(PRIMER, [0.05, 0.05, 0.85], [x, y, 0])
        f[i].box(PRIMER, [0.05, 0.05, 0.85], [0, y, 0])
    status_tag(p, "가공품", WIP_BG, [0, 0.45, 0.45])
    save("weld_done", [p, *f])


def assy_raw():
    """조립 원자재: 부품 토트 상자 (1~4단)."""
    p = Part("body")
    f = fills(4)
    for i in range(4):
        f[i].box(TOTE if i % 2 == 0 else TOTE_G, [0.6, 0.22, 0.4], [0, 0.11 + i * 0.23, 0])
        f[i].box(BLACK, [0.2, 0.04, 0.01], [0, 0.15 + i * 0.23, 0.205])
    status_tag(p, "부품", RAW_BG, [0.36, 0.3, 0], 90)
    save("assy_raw", [p, *f])


def assy_done():
    """조립 완제품: 팔레트 위 테이핑한 박스 (아래층 4개, 위층 4개 = 8칸)."""
    p = Part("body")
    pallet(p)
    f = fills(8)
    k = 0
    for lv in range(2):
        for i in range(2):
            for j in range(2):
                carton(f[k], [0.5, 0.32, 0.5], [-0.26 + i * 0.52, 0.29 + lv * 0.32, -0.26 + j * 0.52],
                       m=CARD if (i + j + lv) % 2 else CARD_D)
                k += 1
    status_tag(p, "완제품", DONE_BG, [0, 0.3, 0.58])
    save("assy_done", [p, *f])


if __name__ == "__main__":
    for fn in (workbench, tool_cabinet, pallet_rack, parts_bins, hand_cart, fire_ext, trash_bins, drums_pallet,
               cnc, die_rack, partition, weld_screen, sign_stand, wall_sign, lamp_box,
               crane_runway, crane_bridge, hydrant, exit_sign, safety_board, bollard, guard_fence, pallet_jack,
               press_raw, press_done, cnc_raw, cnc_done, weld_raw, weld_done, assy_raw, assy_done):
        fn()
