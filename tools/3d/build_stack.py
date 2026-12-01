"""자재 더미 stack.glb (H-COLL-01 불안정하게 높이·한쪽으로 쌓은 적재물 + 미끼 겸용).

근거: 산업안전보건기준에 관한 규칙 제393조(화물의 적재) 3호 "불안정할 정도로 높이 쌓아 올리지 말 것",
      4호 "하중이 한쪽으로 치우치지 않도록 쌓을 것".
참고: 목재 팔레트(1.1 × 1.1 m) 위 골판지 박스 적재.

원점 = 팔레트 바닥 중심, 정면 = +Z.

노드
  body       : 팔레트 (항상 보임)
  stack_bad  : 6단으로 높이, 위로 갈수록 한쪽으로 밀려 기울어진 박스 더미 (위험 상태)
  stack_good : 3단으로 낮고 가지런히, 랩으로 감싼 박스 (안전 상태)

python tools/3d/build_stack.py
"""
from pathlib import Path

from glb_kit import Part, export, mat, rot_y, rot_z

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "hazards" / "stack.glb"

WOOD = mat("pallet_wood", (176, 132, 82), rough=0.9)
CARD = mat("cardboard", (196, 150, 96), rough=0.9)
CARD_D = mat("cardboard_dark", (170, 126, 78), rough=0.9)
TAPE = mat("tape", (220, 190, 140), rough=0.6)
WRAP = mat("stretch_wrap", (220, 230, 235), rough=0.2, alpha=150)
WARN = mat("label_red", (200, 40, 35), rough=0.6)

body = Part("body")
for dx in (-0.5, 0.0, 0.5):
    body.box(WOOD, [0.12, 0.1, 1.1], [dx, 0.05, 0])
for dz in (-0.45, 0.0, 0.45):
    body.box(WOOD, [1.1, 0.025, 0.14], [0, 0.112, dz])
PY = 0.125     # 팔레트 윗면

BOX = 0.36     # 박스 한 변(높이 0.32)
BH = 0.32


def layer(part, y, ox, oz, tilt, yaw, n=3, mats=(CARD, CARD_D)):
    k = 0
    for i in range(n):
        for j in range(n):
            x = -BOX + i * BOX + ox
            z = -BOX + j * BOX + oz
            part.box(mats[k % 2], [BOX - 0.01, BH, BOX - 0.01], [x, y + BH / 2, z], rot_z(tilt) @ rot_y(yaw))
            part.box(TAPE, [BOX - 0.005, 0.004, 0.05], [x, y + BH, z], rot_z(tilt) @ rot_y(yaw))
            k += 1


bad = Part("stack_bad")
# 위로 갈수록 +X 쪽으로 밀리고 기울어짐 (한쪽 치우침), 6단 ≈ 2 m
for lv in range(6):
    shift = 0.035 * lv ** 1.4
    layer(bad, PY + lv * BH, shift, 0.01 * lv, -1.2 * lv, 3 * (lv % 2), mats=(CARD, CARD_D) if lv % 2 else (CARD_D, CARD))
bad.box(WARN, [0.12, 0.08, 0.004], [0.1, PY + 1.3, BOX * 1.5 + 0.02])   # 박스 취급주의 라벨

good = Part("stack_good")
for lv in range(3):
    layer(good, PY + lv * BH, 0, 0, 0, 0)
good.box(WRAP, [BOX * 3 + 0.03, BH * 3 + 0.02, BOX * 3 + 0.03], [0, PY + BH * 1.5, 0])

if __name__ == "__main__":
    tris = export([body, bad, good], OUT)
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles")
