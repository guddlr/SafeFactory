"""작업자 캐릭터 + 자세별 변형 → client/public/models/characters/

참고: 국내 제조현장 작업자 — 작업복(회색 상의·남색 하의), 형광 주황 안전조끼(반사띠), 안전화, 장갑.
보호구: 흰 안전모(턱끈), 그네식(전체식) 안전대. 산업안전보건기준에 관한 규칙 제32조.

로우폴리, 키 약 1.72 m. 원점 = 발 사이 바닥, 정면 = +Z.
팔·다리는 관절(어깨·엉덩이)이 원점인 별도 노드라서 클라이언트가 회전시켜 걷기·작업 동작을 만든다.

자세 (파일) — 관절의 기본 각도만 다름
  worker.glb           서 있기 + 서류판
  worker_reach.glb     두 팔을 앞으로 뻗음 (기계 정비·박스 정리)
  worker_walk.glb      걷는 중
  worker_overhead.glb  두 팔을 머리 위로
  worker_weld.glb      용접 자세 (토치 + 용접면 + 불꽃 spark)

노드
  body                 : 몸통·머리·조끼 (항상 보임)
  arm_l, arm_r         : 팔 (어깨 관절 기준, 장갑·도구 포함)
  leg_l, leg_r         : 다리 (엉덩이 관절 기준, 안전화 포함)
  spark                : 용접 불꽃 (weld 자세만)
  hair / helmet / harness : 맨머리 / 안전모 / 안전대

python tools/3d/build_worker.py
"""
import math
from pathlib import Path

from glb_kit import Part, T, export, mat, rot_x, rot_z

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "characters"

SKIN = mat("skin", (226, 186, 150), rough=0.7)
HAIR = mat("hair_black", (30, 26, 24), rough=0.8)
SHIRT = mat("work_shirt_grey", (128, 136, 146), rough=0.8)
PANTS = mat("work_pants_navy", (40, 52, 82), rough=0.8)
VEST = mat("hivis_orange", (255, 120, 20), rough=0.6, emissive=[0.12, 0.04, 0.0])
REFLECT = mat("reflective_stripe", (230, 235, 230), rough=0.3, emissive=[0.25, 0.25, 0.25])
BOOT = mat("safety_boot", (35, 32, 30), rough=0.7)
GLOVE = mat("glove", (220, 220, 210), rough=0.8)
HELMET = mat("helmet_white", (244, 244, 240), rough=0.35)
STRAP = mat("harness_strap", (250, 190, 20), rough=0.6)
METAL = mat("buckle", (160, 164, 170), rough=0.3, metal=0.5)
BOARD = mat("clipboard", (90, 60, 35), rough=0.7)
PAPER = mat("paper", (245, 245, 240), rough=0.8)
MASK = mat("weld_mask", (30, 32, 36), rough=0.5)
LENS = mat("weld_lens", (40, 90, 60), rough=0.1)
TORCH = mat("torch", (60, 60, 64), rough=0.4, metal=0.4)
SPARK = mat("weld_spark", (255, 230, 150), emissive=[1.0, 0.85, 0.5])

SH_Y, HIP_Y = 1.44, 0.9      # 어깨·엉덩이 높이
ARM, LEG = 0.58, 0.8

# 관절 기본 각도 (앞으로 든 각도 pitch, 바깥으로 벌린 각도 roll) — 왼쪽, 오른쪽
POSES = {
    "stand": {"arms": ((0, 6), (60, 6)), "legs": ((0, 0), (0, 0)), "lean": 0},
    "reach": {"arms": ((75, 8), (75, 8)), "legs": ((0, 0), (0, 0)), "lean": 12},
    "walk": {"arms": ((-20, 6), (25, 6)), "legs": ((25, 0), (-20, 0)), "lean": 0},
    "overhead": {"arms": ((165, 15), (160, 15)), "legs": ((0, 0), (0, 0)), "lean": 0},
    "weld": {"arms": ((60, 10), (80, 4)), "legs": ((0, 0), (0, 0)), "lean": 12},
}


def joint(name, pos, pitch, roll, side):
    """관절 노드: 원점 = 관절, 기본 방향 = 아래(-Y). pitch 만큼 앞으로, roll 만큼 바깥으로."""
    return Part(name, T(*pos) @ rot_x(-pitch) @ rot_z(side * roll))


def build(pose):
    cfg = POSES[pose]
    lean = cfg["lean"]
    R = rot_x(lean)
    dz = math.sin(math.radians(lean)) * 0.35

    body = Part("body")
    body.box(PANTS, [0.36, 0.14, 0.2], [0, 0.92, 0])
    body.box(SHIRT, [0.4, 0.5, 0.22], [0, 1.24, dz * 0.5], R)
    body.box(VEST, [0.42, 0.42, 0.235], [0, 1.22, dz * 0.5], R)
    for y in (1.1, 1.26):
        body.box(REFLECT, [0.425, 0.035, 0.24], [0, y, dz * 0.5 + (y - 1.0) * math.sin(math.radians(lean))], R)
    hz = dz * 1.6
    body.box(SKIN, [0.1, 0.08, 0.1], [0, 1.52, hz])
    body.sphere(SKIN, 0.115, [0, 1.63, hz + 0.005], scale=(0.92, 1.05, 1.0))
    for ex in (-0.04, 0.04):
        body.box(HAIR, [0.02, 0.012, 0.005], [ex, 1.65, hz + 0.113])
    if pose == "weld":
        body.box(MASK, [0.26, 0.3, 0.04], [0, 1.62, hz + 0.14])
        body.box(LENS, [0.12, 0.05, 0.01], [0, 1.66, hz + 0.165])

    parts = [body]
    # 다리
    for side, name, (pitch, roll) in ((-1, "leg_l", cfg["legs"][0]), (1, "leg_r", cfg["legs"][1])):
        leg = joint(name, [side * 0.1, HIP_Y, 0], pitch, roll, side)
        leg.box(PANTS, [0.15, LEG, 0.17], [0, -LEG / 2, 0])
        leg.box(BOOT, [0.15, 0.1, 0.28], [0, -LEG + 0.05, 0.04])
        parts.append(leg)
    # 팔
    for side, name, (pitch, roll) in ((-1, "arm_l", cfg["arms"][0]), (1, "arm_r", cfg["arms"][1])):
        arm = joint(name, [side * 0.27, SH_Y, dz], pitch, roll, side)
        arm.box(SHIRT, [0.11, ARM, 0.12], [0, -ARM / 2, 0])
        arm.box(GLOVE, [0.1, 0.1, 0.1], [0, -ARM, 0])
        if pose == "stand" and side == 1:                       # 서류판 (오른손)
            arm.box(BOARD, [0.24, 0.015, 0.32], [-0.08, -ARM - 0.02, 0.1])
            arm.box(PAPER, [0.2, 0.004, 0.26], [-0.08, -ARM - 0.01, 0.1])
        if pose == "weld" and side == 1:                        # 용접 토치 + 불꽃
            arm.box(TORCH, [0.03, 0.22, 0.03], [0, -ARM - 0.12, 0.05], rot_x(-30))
            spark = Part("spark", T(side * 0.27, SH_Y, dz) @ rot_x(-pitch) @ rot_z(side * roll) @ T(0, -ARM - 0.24, 0.12))
            spark.sphere(SPARK, 0.035, [0, 0, 0], subdiv=1)
            parts.append(spark)
        parts.append(arm)

    hair = Part("hair")
    hair.sphere(HAIR, 0.12, [0, 1.665, hz - 0.005], scale=(0.94, 0.75, 1.02))
    helmet = Part("helmet")
    helmet.sphere(HELMET, 0.14, [0, 1.69, hz], scale=(1.0, 0.72, 1.12))
    helmet.box(HELMET, [0.3, 0.015, 0.36], [0, 1.64, hz + 0.02])
    helmet.box(HELMET, [0.02, 0.03, 0.26], [0, 1.79, hz])
    for s in (-1, 1):
        helmet.box(STRAP, [0.008, 0.12, 0.012], [s * 0.1, 1.57, hz + 0.02], rot_z(s * 15))
    harness = Part("harness")
    for s in (-1, 1):
        harness.box(STRAP, [0.05, 0.48, 0.245], [s * 0.1, 1.24, dz * 0.5], R)
    harness.box(STRAP, [0.42, 0.05, 0.245], [0, 1.3, dz * 0.5], R)
    harness.box(STRAP, [0.4, 0.05, 0.24], [0, 0.96, 0])
    harness.box(METAL, [0.05, 0.05, 0.02], [0, 1.36, dz - 0.13])
    harness.bar(STRAP, [0, 1.36, dz - 0.14], [0.15, 0.9, -0.2], 0.03)
    harness.box(METAL, [0.06, 0.1, 0.03], [0.15, 0.85, -0.2])
    return parts + [hair, helmet, harness]


if __name__ == "__main__":
    for pose, name in (("stand", "worker"), ("reach", "worker_reach"), ("walk", "worker_walk"),
                       ("overhead", "worker_overhead"), ("weld", "worker_weld")):
        path = OUT / f"{name}.glb"
        tris = export(build(pose), path)
        print(f"{name:16s} {path.stat().st_size // 1024} KB {tris} tris")
