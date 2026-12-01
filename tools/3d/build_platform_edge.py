"""높은 작업발판 platform_edge.glb (H-FALL-02 안전난간 미설치 + 미끼 겸용).

참고: 공장 내 철제 작업대(메자닌형 작업발판) + 옆 계단. 안전난간 치수는 산업안전보건기준에 관한 규칙
제13조를 따름 — 상부 난간대 110 cm(90 cm 이상, 120 cm 이하 → 중간 난간대 1단을 중간 55 cm에),
발끝막이판 10 cm 이상, 난간대 지름 2.7 cm 이상(여기서는 4 cm 각재).

발판 높이 2.0 m, 크기 2.4 m(X) × 1.6 m(Z). 계단은 +X 쪽 뒤편으로 내려옴.
원점 = 발판 아래 바닥 중심, 정면 = +Z.

노드
  body    : 기둥·보·체크플레이트 발판·노란 끝단 표시·계단과 계단 손잡이·발판 위 자재 (항상 보임)
  railing : 발판 둘레 안전난간(상부·중간 난간대, 난간기둥, 발끝막이판) — 계단 입구만 열림 (안전 상태)

python tools/3d/build_platform_edge.py
"""
from pathlib import Path

from glb_kit import Part, export, mat, rot_y, rot_z

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "hazards" / "platform_edge.glb"

H = 2.0
PW, PD = 2.4, 1.6                  # 발판 폭(X), 깊이(Z)
STAIR_W = 0.8                      # 계단 폭 (발판 뒤쪽 +X 모서리)

STEEL = mat("platform_steel", (92, 104, 118), rough=0.55, metal=0.3)
DECK = mat("checker_plate", (150, 156, 162), rough=0.45, metal=0.35)
YELLOW = mat("safety_yellow", (245, 200, 25), rough=0.5)
BLACK = mat("stripe_black", (25, 25, 25), rough=0.6)
CARD = mat("cardboard", (196, 150, 96), rough=0.9)
PIPE = mat("steel_pipe", (170, 174, 180), rough=0.35, metal=0.4)

# ================================================================== body
body = Part("body")
x0, x1, z0, z1 = -PW / 2, PW / 2, -PD / 2, PD / 2
for x in (x0 + 0.05, x1 - 0.05):                                     # 기둥 4개
    for z in (z0 + 0.05, z1 - 0.05):
        body.box(STEEL, [0.1, H - 0.05, 0.1], [x, (H - 0.05) / 2, z])
        body.box(STEEL, [0.2, 0.015, 0.2], [x, 0.008, z])
for z in (z0 + 0.05, z1 - 0.05):                                     # 보 + 가새
    body.box(STEEL, [PW, 0.15, 0.08], [0, H - 0.12, z])
    body.bar(STEEL, [x0 + 0.05, 0.3, z], [x1 - 0.05, H - 0.25, z], 0.05)
for x in (x0 + 0.05, x1 - 0.05):
    body.box(STEEL, [0.08, 0.15, PD], [x, H - 0.12, 0])
body.box(DECK, [PW, 0.04, PD], [0, H - 0.02, 0])                     # 체크플레이트 발판
for i in range(12):                                                  # 미끄럼 방지 돌기 줄
    body.box(STEEL, [PW - 0.1, 0.006, 0.02], [0, H + 0.002, z0 + 0.07 + i * 0.125])
# 발판 끝 노랑·검정 끝단 표시 (앞면)
n = 12
for i in range(n):
    body.box(YELLOW if i % 2 == 0 else BLACK, [PW / n, 0.06, 0.01], [x0 + (i + 0.5) * PW / n, H - 0.07, z1 + 0.005])
# 계단: +X 끝 뒤편에서 +X 방향으로 내려감
steps = 10
run = 0.25
sx0 = x1                                                             # 계단 시작(발판 끝)
sz = z0 + STAIR_W / 2 + 0.05
for i in range(steps):
    y = H - (i + 1) * H / (steps + 0.5)
    body.box(DECK, [run, 0.03, STAIR_W], [sx0 + (i + 0.5) * run, y, sz])
for zz in (sz - STAIR_W / 2, sz + STAIR_W / 2):                      # 옆판(사선)
    body.bar(STEEL, [sx0, H - 0.05, zz], [sx0 + steps * run, 0.05, zz], 0.08)
    for (a, b) in (((sx0 + 0.05, H + 0.9), (sx0 + steps * run - 0.05, 0.95)),):  # 계단 손잡이
        body.bar(PIPE, [a[0], a[1], zz], [b[0], b[1], zz], 0.04)
    body.box(PIPE, [0.04, 0.9, 0.04], [sx0 + steps * run - 0.05, 0.5, zz])
    body.box(PIPE, [0.04, 0.9, 0.04], [sx0 + 0.05, H + 0.45, zz])
# 발판 위 자재 (작업 중)
body.box(CARD, [0.5, 0.35, 0.4], [-0.6, H + 0.175, -0.3], rot_y(10))
body.box(CARD, [0.4, 0.3, 0.35], [-0.6, H + 0.5, -0.32], rot_y(-6))

# ================================================================== railing: 안전난간 (제13조)
rail = Part("railing")
TOP, MID, TOE = 1.1, 0.55, 0.12


def rail_run(a, b, axis):
    """발판 가장자리 한 변: a~b 구간, axis='x' 또는 'z', 다른 좌표는 고정."""
    (ax, az), (bx, bz) = a, b
    length = abs(bx - ax) if axis == "x" else abs(bz - az)
    cx, cz = (ax + bx) / 2, (az + bz) / 2
    size = lambda t, h: [length, h, t] if axis == "x" else [t, h, length]
    rail.box(YELLOW, size(0.045, 0.045), [cx, H + TOP, cz])            # 상부 난간대
    rail.box(YELLOW, size(0.04, 0.04), [cx, H + MID, cz])              # 중간 난간대
    rail.box(YELLOW, size(0.02, TOE), [cx, H + TOE / 2, cz])           # 발끝막이판
    k = max(1, round(length / 1.2))
    for i in range(k + 1):                                              # 난간기둥 (1.2 m 이하 간격)
        t = i / k
        px, pz = ax + (bx - ax) * t, az + (bz - az) * t
        rail.box(YELLOW, [0.05, TOP, 0.05], [px, H + TOP / 2, pz])


e = 0.03
rail_run((x0 + e, z1 - e), (x1 - e, z1 - e), "x")                       # 앞
rail_run((x0 + e, z0 + e), (x0 + e, z1 - e), "z")                       # 왼쪽
rail_run((x0 + e, z0 + e), (x1 - e, z0 + e), "x")                       # 뒤
rail_run((x1 - e, z0 + STAIR_W + 0.1), (x1 - e, z1 - e), "z")           # 오른쪽 (계단 입구 제외)

if __name__ == "__main__":
    tris = export([body, rail], OUT)
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles")
