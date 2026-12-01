"""3톤급 전동 카운터밸런스 지게차 forklift.glb (정적 소품).

참고 사진: 노란 차체·뒤 카운터웨이트, 짙은 회색 아래 프레임, 검은 좌석, 기울어진 핸들,
          짙은 회색 오버헤드 가드(앞 기둥 기울어짐 + 지붕 살), 앞 큰 바퀴·뒤 작은 바퀴(회색 휠),
          앞 2단 마스트·포크 받침대·포크 2개, 가드 위 주황 경광등. (브랜드 표기는 넣지 않음)

원점 = 차체 바닥 중심, 앞(포크 쪽) = +Z. 전장(포크 제외) 약 2.4 m, 폭 1.15 m, 높이 2.15 m.

다른 생성기에서 재사용: from build_forklift import add_forklift  →  add_forklift(part, 변환행렬)

python tools/3d/build_forklift.py   → client/public/models/props/forklift.glb
"""
import math
from pathlib import Path

import numpy as np

from glb_kit import Part, export, mat, rot_x, rot_y, rot_z

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "props" / "forklift.glb"

YELLOW = mat("forklift_yellow", (242, 182, 18), rough=0.45)
GREY = mat("forklift_grey", (62, 66, 72), rough=0.55, metal=0.2)
BLACK = mat("forklift_black", (28, 28, 30), rough=0.6)
TIRE = mat("tire", (22, 22, 22), rough=0.9)
RIM = mat("rim_grey", (120, 126, 134), rough=0.5, metal=0.3)
STEEL = mat("fork_steel", (70, 72, 76), rough=0.4, metal=0.4)
BEACON = mat("beacon_orange", (255, 140, 20), emissive=[0.9, 0.45, 0.05])
LIGHT = mat("head_light", (240, 240, 230), emissive=[0.5, 0.5, 0.45])

AX_X = rot_z(90)


def _build(p):
    # ---- 차체: 아래 프레임 + 노란 몸체 + 뒤 카운터웨이트 + 발판
    p.box(GREY, [1.08, 0.28, 1.75], [0, 0.32, -0.1])
    p.box(YELLOW, [1.12, 0.5, 1.15], [0, 0.72, -0.38])                     # 배터리 덮개·몸체
    p.box(YELLOW, [1.14, 0.62, 0.42], [0, 0.66, -0.96])                    # 카운터웨이트
    p.cyl(YELLOW, 0.21, 1.14, [0, 0.76, -1.12], AX_X)                      # 둥근 뒤
    p.box(GREY, [1.0, 0.12, 0.42], [0, 0.5, 0.48])                          # 발판(짙은 회색)
    p.box(YELLOW, [1.12, 0.35, 0.18], [0, 0.6, 0.73])                       # 앞 계기판 아래
    p.box(GREY, [0.9, 0.38, 0.12], [0, 0.98, 0.72])                         # 계기판
    for s in (-1, 1):
        p.box(GREY, [0.02, 0.06, 0.4], [s * 0.57, 0.85, -0.85])             # 옆 통풍구
        p.box(GREY, [0.02, 0.06, 0.4], [s * 0.57, 0.75, -0.85])
    # ---- 좌석 + 핸들
    p.box(BLACK, [0.48, 0.12, 0.46], [0, 1.03, -0.3])
    p.box(BLACK, [0.48, 0.5, 0.1], [0, 1.3, -0.52], rot_x(-12))
    p.box(BLACK, [0.07, 0.42, 0.07], [0, 1.25, 0.6], rot_x(25))            # 핸들 기둥
    p.cyl(BLACK, 0.17, 0.03, [0, 1.47, 0.52], rot_x(-35), sections=24)     # 핸들
    for dx in (-0.12, 0.0, 0.12):                                           # 조작 레버
        p.box(BLACK, [0.02, 0.22, 0.02], [0.35 + dx * 0.3, 1.2, 0.55 + dx * 0.1])
    # ---- 오버헤드 가드: 앞 기둥(기울어짐) 2 + 뒤 기둥 2 + 지붕 테두리·살
    for s in (-1, 1):
        x = s * 0.5
        p.box(GREY, [0.07, 1.3, 0.07], [x, 1.62, 0.55], rot_x(-14))         # 앞 기둥
        p.box(GREY, [0.07, 1.25, 0.07], [x, 1.62, -0.85])                   # 뒤 기둥
        p.box(GREY, [0.08, 0.06, 1.55], [x, 2.25, -0.15])                   # 지붕 옆 테두리
    for z in (0.6, -0.9):
        p.box(GREY, [1.08, 0.06, 0.08], [0, 2.25, z])
    for i in range(6):
        p.box(GREY, [1.0, 0.03, 0.05], [0, 2.26, 0.4 - i * 0.22])          # 지붕 살
    p.box(BEACON, [0.1, 0.08, 0.1], [0.42, 2.33, 0.55])                     # 경광등
    # ---- 바퀴: 앞 큰 바퀴, 뒤 작은 바퀴
    for (z, r, w) in ((0.55, 0.33, 0.26), (-0.8, 0.27, 0.2)):
        for s in (-1, 1):
            x = s * (0.56 - w / 2 + 0.06)
            p.cyl(TIRE, r, w, [x, r, z], AX_X, sections=28)
            p.cyl(RIM, r * 0.58, w + 0.01, [x, r, z], AX_X, sections=20)
            p.cyl(GREY, r * 0.2, w + 0.02, [x, r, z], AX_X, sections=12)
    # ---- 마스트 (2단): 바깥 레일 + 안쪽 레일 + 가로대, 틸트 실린더
    mz = 0.98
    for s in (-1, 1):
        p.box(BLACK, [0.1, 2.15, 0.12], [s * 0.34, 1.12, mz])
        p.box(GREY, [0.07, 2.1, 0.08], [s * 0.26, 1.15, mz + 0.06])
        p.cyl(STEEL, 0.035, 0.5, [s * 0.4, 0.95, 0.83], rot_x(70))          # 틸트 실린더
    for y in (0.3, 1.3, 2.17):
        p.box(BLACK, [0.78, 0.09, 0.1], [0, y, mz])
    p.cyl(STEEL, 0.05, 1.8, [0, 1.05, mz - 0.03])                           # 리프트 실린더
    p.box(LIGHT, [0.08, 0.06, 0.04], [0.34, 1.95, mz + 0.08])               # 전조등
    # ---- 포크 받침대(캐리지) + 포크 2개
    cz = mz + 0.14
    p.box(BLACK, [1.0, 0.08, 0.06], [0, 0.18, cz])
    p.box(BLACK, [1.0, 0.08, 0.06], [0, 0.55, cz])
    for i in range(6):
        x = -0.45 + i * 0.18
        p.box(BLACK, [0.04, 0.95, 0.04], [x, 0.62, cz])
    p.box(BLACK, [1.0, 0.05, 0.05], [0, 1.1, cz])
    for s in (-1, 1):
        x = s * 0.3
        p.box(STEEL, [0.12, 0.55, 0.05], [x, 0.3, cz + 0.05])               # 포크 세로
        p.box(STEEL, [0.12, 0.045, 1.07], [x, 0.04, cz + 0.6])              # 포크 날
        p.box(STEEL, [0.12, 0.02, 0.1], [x, 0.025, cz + 1.12], rot_x(-8))   # 끝 경사


def add_forklift(part, transform):
    """다른 Part 에 지게차를 transform 위치로 추가."""
    tmp = Part("_tmp")
    _build(tmp)
    for material, meshes in tmp.meshes.items():
        for m in meshes:
            part.add(m.copy().apply_transform(transform), material)


if __name__ == "__main__":
    fl = Part("forklift")
    _build(fl)
    tris = export([fl], OUT)
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles")
