"""A형 이동식 사다리 ladder.glb (H-FALL-03 아웃트리거 없음 + 미끼 겸용).

참고: 알루미늄 A형(발붙임) 사다리 6단, 높이 1.8 m. 산업안전보건기준에 관한 규칙 제42조 제4항 —
넘어짐 방지를 위해 아웃트리거(전도방지용 지지대) 설치 또는 고정, 3.5 m 이하에서만 작업.

원점 = 사다리 바닥 중심, 정면(디딤대 쪽) = +Z.

노드
  body      : 사다리 본체·디딤대·상부 발판·벌림 방지대·고무발·최대사용하중 스티커·걸어 둔 공구 가방 (항상 보임)
  outrigger : 앞·뒤 다리 아래 넓게 벌어진 전도방지 지지대 (안전 상태)

python tools/3d/build_ladder.py
"""
from pathlib import Path

from glb_kit import Part, export, mat, rot_x

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "hazards" / "ladder.glb"

ALU = mat("ladder_alu", (196, 200, 206), rough=0.35, metal=0.35)
CAP = mat("ladder_cap_orange", (235, 110, 25), rough=0.5)
RUBBER = mat("rubber_black", (25, 25, 26), rough=0.85)
STICKER = mat("sticker_yellow", (245, 205, 30), rough=0.6)
OUT_MAT = mat("outrigger_red", (205, 40, 35), rough=0.5)
GREY = mat("bag_grey", (80, 84, 90), rough=0.7)

H = 1.8
STEPS = 6
BW, TW = 0.56, 0.42          # 바닥·꼭대기 폭
ZF, ZB = 0.42, -0.42         # 앞·뒤 다리 바닥 위치

body = Part("body")
for s in (-1, 1):
    body.bar(ALU, [s * BW / 2, 0.03, ZF], [s * TW / 2, H, 0.04], 0.05)     # 앞 다리(레일)
    body.bar(ALU, [s * BW / 2, 0.03, ZB], [s * TW / 2, H, -0.04], 0.045)   # 뒤 다리
    for z in (ZF, ZB):
        body.box(RUBBER, [0.07, 0.05, 0.07], [s * BW / 2, 0.025, z])       # 고무발
    # 벌림 방지대 (앞·뒤 다리를 잇는 금속 띠)
    body.bar(ALU, [s * (BW / 2 - 0.05), 0.85, ZF * 0.53], [s * (BW / 2 - 0.05), 0.85, ZB * 0.53], 0.025)
for i in range(1, STEPS):                                                  # 앞 디딤대 (넓적한 발판)
    t = i / STEPS
    y = H * t
    z = ZF + (0.04 - ZF) * t
    w = BW + (TW - BW) * t
    body.box(ALU, [w, 0.025, 0.09], [0, y, z], rot_x(-13))
for i in (1, 3):                                                           # 뒤 가로대
    t = i / STEPS * 1.2
    body.box(ALU, [BW + (TW - BW) * t, 0.03, 0.03], [0, H * t, ZB + (-0.04 - ZB) * t])
body.box(CAP, [TW + 0.08, 0.06, 0.22], [0, H + 0.03, 0])                   # 상부 발판(캡)
body.box(STICKER, [0.08, 0.1, 0.004], [BW / 2 - 0.02, 0.55, ZF * 0.65 + 0.03], rot_x(-13))
body.box(GREY, [0.22, 0.16, 0.12], [-0.12, 1.1, ZB * 0.35 - 0.06])         # 걸어 둔 공구 가방

outr = Part("outrigger")
for z in (ZF + 0.02, ZB - 0.02):                                           # 넓게 벌어진 지지대
    outr.box(OUT_MAT, [1.3, 0.05, 0.06], [0, 0.06, z])
    for s in (-1, 1):
        outr.box(RUBBER, [0.12, 0.04, 0.12], [s * 0.65, 0.02, z])
        outr.bar(OUT_MAT, [s * 0.6, 0.08, z], [s * BW / 2, 0.45, z + (-0.08 if z > 0 else 0.08)], 0.035)

if __name__ == "__main__":
    tris = export([body, outr], OUT)
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles")
