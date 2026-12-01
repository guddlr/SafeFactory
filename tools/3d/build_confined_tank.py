"""밀폐공간 저장탱크 confined_tank.glb (H-CHEM-02 + 정상 배경 겸용).

참고: 산업안전보건기준에 관한 규칙 제619조의2(산소 및 유해가스 농도의 측정), 제620조(환기 등),
      제622조(출입의 금지). 누운 원통형 저장탱크, 앞쪽 맨홀이 열린 채 내부 청소·점검 작업 직전.

원점 = 탱크 중심 바닥, 정면(맨홀 쪽) = +Z. 길이 3.4 m(X), 지름 2.0 m.

노드
  body        : 탱크·받침(새들)·맨홀 링·열린 맨홀 뚜껑·상부 배관 (항상 보임)
  gas_monitor : 맨홀 앞 삼각대 위 산소·유해가스 측정기 + 탱크 안으로 늘어뜨린 흡입관 (안전 상태)
  blower      : 바닥의 송풍기 + 맨홀로 들어가는 송풍 덕트 (안전 상태)
  sign        : '밀폐공간 출입금지' 입간판 (안전 상태)

python tools/3d/build_confined_tank.py
"""
import math
from pathlib import Path

from glb_kit import Part, export, mat, rot_x, rot_y, rot_z

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "hazards" / "confined_tank.glb"

TANK = mat("tank_white", (214, 216, 212), rough=0.5, metal=0.25)
SADDLE = mat("saddle_grey", (95, 100, 106), rough=0.6, metal=0.3)
RING = mat("manhole_steel", (150, 155, 160), rough=0.35, metal=0.5)
DARK = mat("tank_inside", (12, 13, 14), rough=1.0)
PIPE = mat("pipe_grey", (130, 135, 140), rough=0.4, metal=0.5)
STRIPE = mat("hazard_yellow", (235, 190, 30), rough=0.55)
TRIPOD = mat("tripod_black", (35, 35, 38), rough=0.6)
METER = mat("meter_orange", (235, 120, 20), rough=0.5)
SCREEN = mat("meter_screen", (60, 170, 120), rough=0.3, emissive=(30, 110, 70))
BLOWER = mat("blower_yellow", (240, 195, 30), rough=0.5)
DUCT = mat("duct_grey", (175, 178, 180), rough=0.8)
RED = mat("sign_red", (205, 35, 30), rough=0.55)
WHITE = mat("sign_white", (240, 240, 236), rough=0.6)

L, R = 3.4, 1.0
CY = 0.35 + R                    # 탱크 중심 높이
MH = (0.0, 1.05, R)              # 맨홀 중심 (앞면 아래쪽, 사람이 기어 들어가는 높이)
MR = 0.3

body = Part("body")
body.cyl(TANK, R, L, [0, CY, 0], rot_z(90), sections=40)                       # 탱크 몸통
for s in (-1, 1):
    body.sphere(TANK, R, [s * L / 2, CY, 0], scale=(0.35, 1, 1), subdiv=3)     # 접시형 경판
    body.box(SADDLE, [0.25, 0.55, 1.5], [s * 1.1, 0.27, 0])                    # 새들 받침
    body.box(SADDLE, [0.4, 0.05, 1.6], [s * 1.1, 0.025, 0])
body.cyl(STRIPE, R + 0.005, 0.12, [-0.9, CY, 0], rot_z(90), sections=40)       # 표시 띠
# 맨홀: 탱크 앞면에서 튀어나온 목 + 링 + 안쪽 어둠
mx, my, mz = MH
neck_z = math.sqrt(max(R * R - (my - CY) ** 2, 0)) - 0.02
body.cyl(RING, MR + 0.04, 0.22, [mx, my, neck_z + 0.08], rot_x(90))
body.cyl(DARK, MR - 0.01, 0.01, [mx, my, neck_z + 0.2], rot_x(90))
for k in range(12):                                                            # 볼트
    a = k / 12 * 2 * math.pi
    body.cyl(PIPE, 0.015, 0.03, [mx + math.cos(a) * (MR + 0.02), my + math.sin(a) * (MR + 0.02), neck_z + 0.2], rot_x(90), 8)
# 열린 맨홀 뚜껑 (옆으로 젖혀 둠)
body.cyl(RING, MR + 0.04, 0.03, [mx + MR + 0.32, my, neck_z + 0.3], rot_y(70) @ rot_x(90))
# 상부 노즐·배관
body.cyl(PIPE, 0.08, 0.4, [0.8, CY + R + 0.15, 0])
body.cyl(PIPE, 0.05, 1.6, [0.8, CY + R + 0.35, -0.8], rot_x(90))
body.cyl(PIPE, 0.12, 0.25, [-0.6, CY + R + 0.08, 0])

gas = Part("gas_monitor")
gx, gz = mx - 0.65, neck_z + 0.55
for a in (0, 120, 240):                                                        # 삼각대
    r = math.radians(a)
    gas.bar(TRIPOD, [gx, 1.0, gz], [gx + math.cos(r) * 0.3, 0.0, gz + math.sin(r) * 0.3], 0.025)
gas.box(METER, [0.14, 0.22, 0.08], [gx, 1.1, gz])
gas.box(SCREEN, [0.09, 0.07, 0.005], [gx, 1.14, gz + 0.043])
gas.bar(DUCT, [gx + 0.05, 1.05, gz - 0.02], [mx - 0.1, my + 0.05, neck_z + 0.25], 0.015)  # 흡입관
gas.bar(DUCT, [mx - 0.1, my + 0.05, neck_z + 0.25], [mx - 0.1, my - 0.2, neck_z - 0.3], 0.015)

blow = Part("blower")
bx, bz = mx + 0.9, neck_z + 0.9
blow.box(BLOWER, [0.45, 0.4, 0.4], [bx, 0.22, bz])                             # 송풍기 함
blow.cyl(BLOWER, 0.17, 0.12, [bx, 0.26, bz - 0.24], rot_x(90))
blow.box(TRIPOD, [0.5, 0.04, 0.45], [bx, 0.02, bz])
pts = [(bx, 0.26, bz - 0.3), (bx - 0.3, 0.45, bz - 0.55), (mx + 0.1, my - 0.05, neck_z + 0.35), (mx + 0.05, my - 0.1, neck_z - 0.2)]
for a, b in zip(pts, pts[1:]):                                                 # 주름 덕트
    blow.bar(DUCT, a, b, 0.2)

sign = Part("sign")
sx, sz = mx - 1.25, neck_z + 1.0
for dz in (-0.12, 0.12):                                                       # A형 입간판
    sign.box(WHITE, [0.5, 0.75, 0.02], [sx, 0.42, sz + dz], rot_x(-12 if dz > 0 else 12))
sign.cyl(RED, 0.17, 0.01, [sx, 0.55, sz + 0.2], rot_x(90 - 12))
sign.box(WHITE, [0.26, 0.05, 0.012], [sx, 0.55, sz + 0.207], rot_x(-12))       # 금지 표시 가로띠
sign.box(RED, [0.4, 0.08, 0.012], [sx, 0.22, sz + 0.17], rot_x(-12))

if __name__ == "__main__":
    tris = export([body, gas, blow, sign], OUT)
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles")
