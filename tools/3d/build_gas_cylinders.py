"""가스 용기 보관대 gas_cylinders.glb (H-FIRE-02 + 정상 배경 겸용).

참고: 산업안전보건기준에 관한 규칙 제234조(가스등의 용기) — 전도의 위험이 없도록 할 것,
      운반·보관 시 캡을 씌울 것. 용접·용단에 쓰는 산소(녹색)·아세틸렌(황색)·LPG(회색) 용기 3개.

원점 = 보관대 바닥 중심, 정면(용기 쪽) = +Z. 폭 약 1.1 m, 높이 약 1.6 m.

노드
  body  : 바닥판·뒤 프레임·용기 3개·밸브·압력조정기 호스 (항상 보임)
  chain : 용기를 프레임에 묶는 체인 2줄 (안전 상태)
  cap   : 밸브 보호캡 (안전 상태)

python tools/3d/build_gas_cylinders.py
"""
from pathlib import Path

from glb_kit import Part, export, mat, rot_x, rot_z

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "hazards" / "gas_cylinders.glb"

FRAME = mat("rack_yellow", (226, 180, 30), rough=0.55, metal=0.2)
PLATE = mat("checker_plate", (150, 154, 158), rough=0.5, metal=0.4)
O2 = mat("cyl_oxygen_green", (40, 125, 70), rough=0.45, metal=0.2)
C2H2 = mat("cyl_acetylene_yellow", (225, 190, 40), rough=0.45, metal=0.2)
LPG = mat("cyl_lpg_grey", (160, 165, 170), rough=0.45, metal=0.2)
BRASS = mat("valve_brass", (190, 150, 70), rough=0.3, metal=0.6)
HOSE_R = mat("hose_red", (190, 40, 35), rough=0.7)
HOSE_B = mat("hose_blue", (40, 80, 170), rough=0.7)
CHAIN = mat("chain_steel", (70, 72, 76), rough=0.4, metal=0.7)
CAP = mat("cap_steel", (95, 100, 108), rough=0.4, metal=0.5)
LABEL = mat("label_white", (235, 235, 230), rough=0.6)

R, H = 0.115, 1.3
XS = (-0.34, 0.0, 0.34)
Z0 = 0.05

body = Part("body")
body.box(PLATE, [1.15, 0.04, 0.55], [0, 0.02, -0.05])                         # 바닥판
for x in (-0.55, 0.55):
    body.box(FRAME, [0.05, 1.5, 0.05], [x, 0.75, -0.3])                        # 뒤 기둥
body.box(FRAME, [1.15, 0.05, 0.05], [0, 1.5, -0.3])                            # 위 가로대
body.box(FRAME, [1.15, 0.05, 0.05], [0, 0.35, -0.3])
for x in (-0.55, 0.55):
    body.box(FRAME, [0.05, 0.05, 0.5], [x, 0.06, -0.05])                       # 바닥 다리
body.box(LABEL, [0.5, 0.18, 0.01], [0, 1.3, -0.27])                            # 보관대 표지
for x, m, hose in zip(XS, (O2, C2H2, LPG), (HOSE_B, HOSE_R, HOSE_R)):
    body.cyl(m, R, H, [x, 0.04 + H / 2, Z0])                                   # 용기 몸통
    body.sphere(m, R, [x, 0.04 + H, Z0], scale=(1, 0.55, 1))                   # 어깨
    body.cyl(BRASS, 0.025, 0.12, [x, 0.04 + H + 0.1, Z0])                      # 밸브 목
    body.box(BRASS, [0.07, 0.04, 0.04], [x + 0.04, 0.04 + H + 0.12, Z0])       # 밸브 손잡이
    body.cyl(LABEL, R + 0.002, 0.12, [x, 0.95, Z0])                            # 띠 라벨
    # 압력조정기에서 내려오는 호스 (바닥으로 늘어짐)
    body.bar(hose, [x + 0.07, 0.04 + H + 0.12, Z0 + 0.02], [x + 0.12, 0.7, Z0 + 0.2], 0.018)
    body.bar(hose, [x + 0.12, 0.7, Z0 + 0.2], [x + 0.18, 0.03, Z0 + 0.45], 0.018)

chain = Part("chain")
for y in (0.55, 1.05):
    zf = Z0 + R + 0.01
    chain.bar(CHAIN, [-0.55, y, -0.3], [-0.5, y, zf], 0.02)
    chain.bar(CHAIN, [-0.5, y, zf], [0.5, y, zf], 0.02)
    chain.bar(CHAIN, [0.5, y, zf], [0.55, y, -0.3], 0.02)
    for i in range(12):                                                         # 고리 무늬
        chain.box(CHAIN, [0.035, 0.03, 0.012], [-0.48 + i * 0.087, y, zf + 0.008], rot_z(45 if i % 2 else 0))

cap = Part("cap")
for x in XS:
    cap.cyl(CAP, 0.07, 0.17, [x, 0.04 + H + 0.12, Z0])
    cap.sphere(CAP, 0.07, [x, 0.04 + H + 0.205, Z0], scale=(1, 0.5, 1))

if __name__ == "__main__":
    tris = export([body, chain, cap], OUT)
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles")
