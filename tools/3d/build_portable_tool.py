"""이동식 전동공구 작업 자리 portable_tool.glb (H-ELEC-02 + 정상 배경 겸용).

참고: 산업안전보건기준에 관한 규칙 제304조(누전차단기에 의한 감전방지) — 이동형·휴대형 전기기계·기구에
      감전방지용 누전차단기 설치. 제313조(배선 등의 절연피복 등) — 피복 손상된 이동전선 사용 금지.

원점 = 작업 받침대 중심 바닥, 정면(작업자 쪽) = +Z.
릴 전선(전선 드럼)에서 이동전선이 바닥을 지나 받침대 위 그라인더로 이어진다.

노드
  body          : 받침대(작업 스탠드)·철판 가공물·그라인더·전선 드럼 (항상 보임)
  cable_damaged : 피복이 벗겨져 구리선이 드러나고 테이프로 감은 이동전선 (위험 상태)
  cable_ok      : 새 이동전선 (안전 상태)
  elcb          : 전선 드럼 출력에 꽂은 휴대용 누전차단기 (안전 상태)

python tools/3d/build_portable_tool.py
"""
from pathlib import Path

from glb_kit import Part, export, mat, rot_x, rot_y, rot_z

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "hazards" / "portable_tool.glb"

STAND = mat("stand_blue", (45, 85, 150), rough=0.55, metal=0.3)
STEEL = mat("workpiece_steel", (120, 124, 130), rough=0.45, metal=0.6)
GRINDER = mat("grinder_teal", (20, 140, 140), rough=0.5)
BLACK = mat("black_plastic", (30, 30, 32), rough=0.6)
DISC = mat("disc_grey", (90, 90, 95), rough=0.6, metal=0.3)
REEL = mat("reel_red", (200, 45, 35), rough=0.55)
CORD = mat("cord_black", (25, 25, 27), rough=0.7)
COPPER = mat("copper_bare", (205, 120, 60), rough=0.35, metal=0.7)
TAPE = mat("tape_black_glossy", (15, 15, 15), rough=0.3)
ELCB = mat("elcb_grey", (205, 208, 210), rough=0.5)
GREEN = mat("test_green", (40, 160, 70), rough=0.5)
YEL = mat("label_yellow", (240, 200, 40), rough=0.6)

TOP = 0.82
REEL_POS = (-1.1, 0.0, -0.3)
PLUG = (-0.88, 0.34, -0.3)                 # 드럼 출력 콘센트
TOOL = (0.15, TOP + 0.08, 0.05)            # 그라인더 뒤꽁무니(전선 들어가는 곳)
PATH = [PLUG, (-0.75, 0.03, -0.1), (-0.3, 0.03, 0.35), (0.35, 0.03, 0.45), (0.5, 0.4, 0.28), (0.3, TOP, 0.12), TOOL]

body = Part("body")
for x in (-0.45, 0.45):                                                        # 작업 스탠드 다리
    for z in (-0.25, 0.25):
        body.bar(STAND, [x, 0, z], [x * 0.9, TOP - 0.03, z * 0.9], 0.04)
body.box(STAND, [1.0, 0.04, 0.55], [0, TOP - 0.02, 0])                         # 상판
body.box(STEEL, [0.8, 0.02, 0.35], [-0.05, TOP + 0.01, -0.02])                 # 철판 가공물
body.cyl(GRINDER, 0.035, 0.28, [0.02, TOP + 0.08, 0.05], rot_z(90))            # 그라인더 몸통
body.cyl(BLACK, 0.025, 0.12, [-0.12, TOP + 0.08, 0.05], rot_z(90))             # 기어 머리
body.cyl(DISC, 0.06, 0.008, [-0.19, TOP + 0.05, 0.05], rot_x(0))               # 절단석
body.box(BLACK, [0.03, 0.03, 0.12], [-0.08, TOP + 0.08, 0.13])                 # 보조 손잡이
# 전선 드럼
rx, ry, rz = REEL_POS
for dz in (-0.14, 0.14):
    body.cyl(REEL, 0.2, 0.02, [rx, 0.22, rz + dz], rot_x(90))
body.cyl(CORD, 0.13, 0.26, [rx, 0.22, rz], rot_x(90), sections=20)            # 감긴 전선
body.box(REEL, [0.06, 0.45, 0.06], [rx, 0.22, rz - 0.17])
body.box(REEL, [0.32, 0.03, 0.06], [rx, 0.44, rz - 0.17])                      # 손잡이
body.box(REEL, [0.12, 0.1, 0.1], [rx + 0.17, 0.34, rz])                        # 콘센트 함
body.box(YEL, [0.08, 0.05, 0.002], [rx, 0.3, rz + 0.151])                      # 정격 표지


def cord(part, damaged):
    for a, b in zip(PATH, PATH[1:]):
        part.bar(CORD, a, b, 0.018)
    if damaged:                                                                # 바닥 구간 피복 벗겨짐 + 테이프
        a, b = PATH[2], PATH[3]
        mid = [(a[i] + b[i]) / 2 for i in range(3)]
        part.bar(COPPER, [mid[0] - 0.08, 0.035, mid[2] + 0.01], [mid[0] + 0.06, 0.035, mid[2] + 0.02], 0.022)
        for k in (-0.2, 0.18):
            part.box(TAPE, [0.05, 0.028, 0.03], [mid[0] + k, 0.035, mid[2] + k * 0.1])
        part.bar(COPPER, [mid[0] + 0.06, 0.035, mid[2] + 0.02], [mid[0] + 0.1, 0.05, mid[2] + 0.08], 0.006)


cable_damaged = Part("cable_damaged")
cord(cable_damaged, True)
cable_ok = Part("cable_ok")
cord(cable_ok, False)

elcb = Part("elcb")
ex, ey, ez = PLUG
elcb.box(ELCB, [0.12, 0.16, 0.08], [ex + 0.05, ey + 0.02, ez + 0.06])          # 휴대용 누전차단기
elcb.box(GREEN, [0.03, 0.02, 0.01], [ex + 0.05, ey + 0.06, ez + 0.105])        # 시험 버튼
elcb.box(BLACK, [0.05, 0.03, 0.01], [ex + 0.05, ey - 0.01, ez + 0.105])        # 레버

if __name__ == "__main__":
    tris = export([body, cable_damaged, cable_ok, elcb], OUT)
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles")
