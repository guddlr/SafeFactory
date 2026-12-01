"""동력 프레스 + 전원 스위치함 press.glb (H-CAUGHT-02 LOTO + 미끼 겸용).

참고 사진: C형 동력 프레스 — 연두색 프레임, 오른쪽 플라이휠(크림색·검은 벨트), 왼쪽 기어 커버(노란 원판),
          슬라이드·금형, 노랑/검정 줄무늬 볼스터, 양손 조작 버튼함, 옆 전기함, 아래 터널형 베이스.
전원 스위치함은 사진에 없어 새로 설계: 프레스 왼쪽 바닥 기둥 위 차단 스위치(레버식).

원점 = 프레스 바닥 중심, 정면 = +Z (작업자가 서는 쪽).

노드
  body        : 프레스 + 스위치함 몸체 (항상 보임)
  slide       : 슬라이드·위 금형 (가동 중이면 클라이언트가 위아래로 움직임)
  flywheel    : 플라이휠 (원점 = 회전축, 가동 중이면 X축으로 회전)
  maintenance : 정비 중 표시 — 볼스터 위 공구함·렌치, 바닥 "정비 중" 입간판
  power_on    : 스위치 레버 위(ON) + 초록 표시등 켜짐
  power_off   : 스위치 레버 아래(OFF) + 표시등 꺼짐
  lock        : 레버에 건 자물쇠
  tag         : 자물쇠에 단 "위험 정비중 조작금지" 꼬리표

LOTO 순서: 전원 차단(power_off) → 잠금(lock) → 표지 부착(tag)

python tools/3d/build_press.py
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from glb_kit import Part, T, export, mat, rot_x, rot_y, rot_z

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "hazards" / "press.glb"
FONT = "C:/Windows/Fonts/malgunbd.ttf"


def font(size):
    try:
        return ImageFont.truetype(FONT, size)
    except OSError:
        return ImageFont.load_default()


def centered(d, w, y, text, f, fill):
    b = d.textbbox((0, 0), text, font=f)
    d.text(((w - (b[2] - b[0])) / 2 - b[0], y - b[1]), text, font=f, fill=fill)


def stripes_tex(w=512, h=64, step=48):
    img = Image.new("RGB", (w, h), (245, 200, 20))
    d = ImageDraw.Draw(img)
    for x in range(-h, w + h, step):
        d.polygon([(x, h), (x + step / 2, h), (x + step / 2 + h, 0), (x + h, 0)], fill=(25, 25, 25))
    return img


def tag_tex():
    w, h = 240, 400
    img = Image.new("RGB", (w, h), (250, 250, 250))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, w, 130], fill=(210, 25, 30))
    d.ellipse([w / 2 - 18, 20, w / 2 + 18, 56], fill=(250, 250, 250))       # 끈 구멍
    centered(d, w, 66, "위험", font(56), (255, 255, 255))
    centered(d, w, 160, "정비중", font(58), (20, 20, 20))
    centered(d, w, 250, "조작금지", font(50), (210, 25, 30))
    d.rectangle([4, 4, w - 5, h - 5], outline=(20, 20, 20), width=6)
    return img


def onoff_tex():
    w, h = 200, 300
    img = Image.new("RGB", (w, h), (60, 60, 62))
    d = ImageDraw.Draw(img)
    centered(d, w, 18, "ON", font(60), (90, 230, 110))
    centered(d, w, 210, "OFF", font(60), (240, 80, 70))
    return img


def sign_tex():
    w, h = 300, 400
    img = Image.new("RGB", (w, h), (250, 205, 20))
    d = ImageDraw.Draw(img)
    d.rectangle([12, 12, w - 13, h - 13], outline=(20, 20, 20), width=10)
    centered(d, w, 70, "정비 중", font(78), (20, 20, 20))
    centered(d, w, 200, "기계 조작", font(48), (200, 20, 25))
    centered(d, w, 270, "금지", font(64), (200, 20, 25))
    return img


GREEN = mat("press_green", (150, 196, 140), rough=0.6)
GREEN_D = mat("press_green_dark", (112, 158, 108), rough=0.6)
YELLOW = mat("press_yellow", (240, 200, 30), rough=0.5)
CREAM = mat("flywheel_cream", (232, 226, 196), rough=0.5)
BLACK = mat("black_rubber", (25, 25, 26), rough=0.8)
STEEL = mat("steel", (150, 154, 160), rough=0.4, metal=0.4)
DARK = mat("steel_dark", (60, 64, 70), rough=0.5, metal=0.3)
ORANGE = mat("box_orange", (235, 120, 30), rough=0.5)
RED = mat("red", (200, 30, 30), rough=0.5)
BTN_G = mat("button_green", (40, 190, 70), rough=0.4)
BTN_R = mat("button_red", (215, 35, 35), rough=0.4)
SW_GREY = mat("switch_grey", (178, 180, 176), rough=0.6)
LAMP_ON = mat("lamp_green_on", (80, 255, 120), emissive=[0.25, 1.0, 0.4])
LAMP_OFF = mat("lamp_off", (40, 60, 45), rough=0.4)
BRASS = mat("padlock_brass", (205, 165, 70), rough=0.35, metal=0.3)
CHROME = mat("chrome", (225, 228, 232), rough=0.2, metal=0.4)
STRIPES = mat("stripes", (255, 255, 255), rough=0.5, texture=stripes_tex())
TAG = mat("tag_danger", (255, 255, 255), rough=0.7, texture=tag_tex(), double=True)
ONOFF = mat("onoff_label", (255, 255, 255), rough=0.6, texture=onoff_tex())
SIGN = mat("sign_maintenance", (255, 255, 255), rough=0.6, texture=sign_tex(), double=True)

AX_X = rot_z(90)   # 원기둥 축을 X 로
AX_Z = rot_x(90)   # 원기둥 축을 Z 로

# ================================================================== 프레스 몸체
body = Part("body")
# 베이스: 양쪽 다리 + 윗판 + 뒤판 (앞쪽 아래가 터널처럼 뚫림) + 발판 플랜지
for s in (-1, 1):
    body.box(GREEN, [0.24, 0.47, 1.25], [s * 0.36, 0.235, -0.08])
    body.box(GREEN_D, [0.3, 0.08, 1.45], [s * 0.38, 0.04, -0.08])
body.box(GREEN, [0.96, 0.36, 1.25], [0, 0.65, -0.08])
body.box(GREEN, [0.5, 0.47, 0.2], [0, 0.235, -0.6])
# 볼스터(작업대) + 앞 줄무늬 + 아래 금형
body.box(YELLOW, [0.9, 0.07, 0.72], [0, 0.865, 0.12])
body.quad(STRIPES, 0.9, 0.07, T(0, 0.865, 0.481))
body.box(DARK, [0.34, 0.06, 0.3], [0, 0.93, 0.22])
# 뒤 기둥(C형 목) + 머리
body.box(GREEN, [0.82, 0.78, 0.55], [0, 1.29, -0.46])
body.box(GREEN, [0.82, 0.78, 1.05], [0, 2.07, -0.13])
for s in (-1, 1):                                                     # 옆판 테두리 (C형 윤곽 강조)
    body.box(GREEN_D, [0.04, 1.6, 0.6], [s * 0.43, 1.65, -0.45])
    body.box(GREEN_D, [0.04, 0.82, 1.1], [s * 0.43, 2.07, -0.13])
# 슬라이드(램) + 가이드 + 줄무늬 + 위 금형
for s in (-1, 1):
    body.box(DARK, [0.05, 0.5, 0.08], [s * 0.23, 1.47, 0.36])          # 슬라이드 가이드 (고정)
# 슬라이드: 가동 중이면 클라이언트가 위아래로 움직임 (노드 slide)
slide = Part("slide")
slide.box(GREEN_D, [0.4, 0.42, 0.32], [0, 1.47, 0.24])
slide.quad(STRIPES, 0.4, 0.07, T(0, 1.33, 0.401))
slide.box(YELLOW, [0.4, 0.12, 0.01], [0, 1.6, 0.405])                  # 노란 슬라이드 덮개
slide.box(DARK, [0.3, 0.1, 0.26], [0, 1.21, 0.24])                     # 위 금형
slide.box(STEEL, [0.08, 0.12, 0.08], [0.12, 1.72, 0.33])               # 슬라이드 조절나사
# 머리 앞 경고 라벨
body.box(mat("label_white", (240, 240, 235)), [0.16, 0.1, 0.005], [-0.2, 2.15, 0.4])
body.box(YELLOW, [0.06, 0.06, 0.006], [-0.2, 2.15, 0.403], rot_z(45))
# 오른쪽 플라이휠 (크림색 + 검은 벨트 + 구멍)
fx, fy, fz = 0.56, 1.95, -0.25
fly = Part("flywheel", T(fx, fy, fz))                                  # 축 = X, 가동 중이면 회전
fly.cyl(CREAM, 0.5, 0.13, [0, 0, 0], AX_X, sections=40)
fly.cyl(BLACK, 0.52, 0.09, [0, 0, 0], AX_X, sections=40)
fly.cyl(DARK, 0.09, 0.2, [0, 0, 0], AX_X)
for k in range(5):
    a = 2 * math.pi * k / 5
    fly.cyl(GREEN_D, 0.075, 0.135, [0, 0.28 * math.sin(a), 0.28 * math.cos(a)], AX_X)
# 왼쪽 기어 커버 (연두 + 노란 원판)
gx = -0.55
body.cyl(GREEN, 0.44, 0.2, [gx, 1.82, -0.2], AX_X, sections=40)
body.box(GREEN, [0.2, 0.45, 0.88], [gx, 1.55, -0.2])
body.cyl(YELLOW, 0.3, 0.02, [gx - 0.105, 1.82, -0.2], AX_X, sections=32)
body.cyl(DARK, 0.08, 0.04, [gx - 0.11, 1.82, -0.2], AX_X)
# 위 모터
body.cyl(GREEN_D, 0.17, 0.5, [0.02, 2.62, -0.5], AX_X)
body.box(GREEN_D, [0.3, 0.12, 0.3], [0.02, 2.5, -0.5])
# 양손 조작 버튼함 (볼스터 아래 앞) + 옆 전기함
body.box(ORANGE, [0.34, 0.12, 0.1], [0.18, 0.74, 0.5])
for dx, m in ((-0.08, BTN_G), (0.0, BTN_R), (0.08, BTN_G)):
    body.cyl(m, 0.022, 0.03, [0.18 + dx, 0.74, 0.56], AX_Z)
body.box(GREEN, [0.22, 0.28, 0.16], [-0.53, 1.1, 0.12])
body.box(YELLOW, [0.05, 0.05, 0.005], [-0.53, 1.18, 0.2], rot_z(45))

# ================================================================== 전원 스위치함 (프레스 왼쪽)
sx, sz = -1.1, 0.4
body.box(DARK, [0.32, 0.02, 0.32], [sx, 0.01, sz])                      # 바닥 받침
body.cyl(DARK, 0.03, 1.08, [sx, 0.55, sz - 0.08])                       # 기둥
body.box(SW_GREY, [0.3, 0.4, 0.18], [sx, 1.28, sz])                     # 스위치함
body.box(DARK, [0.32, 0.03, 0.2], [sx, 1.495, sz])                      # 지붕
body.quad(ONOFF, 0.1, 0.15, T(sx + 0.08, 1.24, sz + 0.091))             # ON/OFF 글씨
body.cyl(DARK, 0.035, 0.03, [sx - 0.04, 1.24, sz + 0.1], AX_Z)          # 레버 축
body.cyl(LAMP_OFF, 0.018, 0.02, [sx - 0.08, 1.42, sz + 0.095], AX_Z)    # 표시등 자리
body.box(DARK, [0.05, 0.03, 0.05], [sx, 1.06, sz])                      # 아래 배관
body.box(BLACK, [0.66, 0.025, 0.05], [sx + 0.33, 0.012, sz])            # 바닥 전선 → 프레스
body.box(BLACK, [0.025, 1.03, 0.025], [sx + 0.03, 0.55, sz - 0.08])     # 기둥 따라 내려오는 전선

LX, LY, LZ = sx - 0.04, 1.24, sz + 0.12                                  # 레버 축 앞


def lever(part, up):
    """레버: 위(ON) 또는 아래(OFF). 끝에 빨간 손잡이."""
    s = 1 if up else -1
    part.box(DARK, [0.035, 0.15, 0.03], [LX, LY + s * 0.075, LZ])
    part.box(RED, [0.06, 0.05, 0.05], [LX, LY + s * 0.16, LZ + 0.01])
    part.box(STEEL, [0.012, 0.04, 0.03], [LX + 0.035, LY + s * 0.11, LZ])    # 잠금 고리(hasp)


power_on = Part("power_on")
lever(power_on, True)
power_on.cyl(LAMP_ON, 0.02, 0.022, [sx - 0.08, 1.42, sz + 0.096], AX_Z)
power_off = Part("power_off")
lever(power_off, False)

# 자물쇠: 내린 레버의 잠금 고리에 (게임에서 보이게 크게)
lock = Part("lock")
kx, ky, kz = LX + 0.05, LY - 0.13, LZ + 0.02
lock.box(BRASS, [0.07, 0.08, 0.035], [kx, ky - 0.04, kz])
for dx in (-0.022, 0.022):
    lock.box(CHROME, [0.014, 0.06, 0.014], [kx + dx, ky + 0.025, kz])
lock.box(CHROME, [0.058, 0.014, 0.014], [kx, ky + 0.055, kz])

# 꼬리표: 자물쇠 아래에 매달림
tag = Part("tag")
tag.box(BLACK, [0.004, 0.05, 0.004], [kx, ky - 0.105, kz + 0.005])     # 끈
tag.quad(TAG, 0.09, 0.15, T(kx, ky - 0.205, kz + 0.012))

# ================================================================== 정비 중 표시
mnt = Part("maintenance")
mnt.box(RED, [0.32, 0.12, 0.16], [-0.18, 0.96, 0.08])                   # 볼스터 위 공구함
mnt.box(DARK, [0.2, 0.025, 0.025], [-0.18, 1.04, 0.08])
mnt.box(STEEL, [0.24, 0.012, 0.035], [0.22, 0.906, 0.36], rot_y(30))     # 렌치
mnt.box(STEEL, [0.05, 0.012, 0.05], [0.31, 0.906, 0.31])
# 바닥 A형 입간판 "정비 중" (프레스 앞 오른쪽)
ax_, az_ = 0.75, 0.95
for s in (-1, 1):
    tilt = rot_x(-s * 12)
    mnt.box(YELLOW, [0.34, 0.62, 0.015], [ax_, 0.31, az_ + s * 0.06], tilt)
mnt.quad(SIGN, 0.3, 0.4, T(ax_, 0.35, az_ + 0.075) @ rot_x(-12))

if __name__ == "__main__":
    tris = export([body, slide, fly, mnt, power_on, power_off, lock, tag], OUT)
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles")
