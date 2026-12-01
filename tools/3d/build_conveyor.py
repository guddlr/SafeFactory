"""평벨트 컨베이어 conveyor.glb (H-CAUGHT-01 방호덮개, H-CAUGHT-03 비상정지 가림 + 미끼 겸용).

참고 사진: 알루미늄 프로파일 프레임 PVC 벨트 컨베이어 (3000 mm) — 은색 프로파일 레일·다리,
          사선 보강대, 바퀴 달린 다리, 둥근 끝단, 끝단 옆 감속모터 + 둥근 구동부 덮개,
          옆에 단 스테인리스 조작함(선택 손잡이, 초록/빨강 버튼, 빨간 비상정지), 레일 명판.

길이 3 m(X 방향), 벨트 폭 0.5 m, 벨트 윗면 0.8 m. 원점 = 바닥 중심, 정면(작업자 쪽) = +Z.
구동부(모터·덮개)는 +X 끝 정면 쪽, 조작함은 정면 가운데 왼쪽 — 교육생이 바로 볼 수 있게 앞에 둠.

노드
  body          : 프레임·벨트·다리·모터·체인·조작함(비상정지 포함) (항상 보임)
  cargo_1, cargo_2 : 벨트 위 박스 (가동 중이면 클라이언트가 +X 방향으로 흘려보냄)
  guard         : 구동부 덮개 (안전 상태) — 없으면 체인·스프로킷이 드러남
  guard_removed : 떼어 내 바닥에 둔 덮개 (위험 상태)
  blocking_box  : 조작함(비상정지) 앞을 가린 박스 더미 (H-CAUGHT-03 위험 상태)

python tools/3d/build_conveyor.py
"""
import math
from pathlib import Path

from glb_kit import Part, T, export, mat, rot_x, rot_y, rot_z

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "models" / "hazards" / "conveyor.glb"

L, W, TOP = 3.0, 0.5, 0.8      # 길이, 벨트 폭, 벨트 윗면 높이
R_P = 0.05                     # 풀리 반지름

ALU = mat("aluminum", (200, 204, 210), rough=0.35, metal=0.3)
ALU_D = mat("aluminum_dark", (150, 154, 160), rough=0.4, metal=0.3)
BELT = mat("belt_green", (30, 90, 62), rough=0.6)
STEEL = mat("steel", (170, 174, 180), rough=0.35, metal=0.4)
DARK = mat("steel_dark", (55, 58, 62), rough=0.5, metal=0.3)
RUBBER = mat("rubber_black", (25, 25, 26), rough=0.8)
STAINLESS = mat("stainless", (206, 208, 212), rough=0.35, metal=0.25)
PLATE = mat("name_plate", (235, 236, 238), rough=0.5)
BTN_G = mat("button_green", (40, 190, 70), rough=0.4)
BTN_R = mat("button_red", (215, 35, 35), rough=0.4)
ESTOP_Y = mat("estop_yellow", (245, 200, 20), rough=0.5)
LAMP_ON = mat("lamp_green_on", (80, 255, 120), emissive=[0.25, 1.0, 0.4])
CARD = mat("cardboard", (196, 150, 96), rough=0.9)
TAPE = mat("tape", (220, 190, 140), rough=0.6)
GUARD = mat("guard_alu", (212, 215, 220), rough=0.3, metal=0.3)
STICKER = mat("sticker_yellow", (245, 205, 30), rough=0.6)

AX_Z = rot_x(90)


def carton(part, size, pos, yaw=0):
    part.box(CARD, size, pos, rot_y(yaw))
    part.box(TAPE, [size[0] + 0.002, 0.004, 0.05], [pos[0], pos[1] + size[1] / 2, pos[2]], rot_y(yaw))


def bar(part, material, a, b, t=0.03):
    """XY 평면 안에서 a→b 를 잇는 각재 (z 는 a[2])."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    part.box(material, [math.hypot(dx, dy), t, t], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]],
             rot_z(math.degrees(math.atan2(dy, dx))))


# ================================================================== body
body = Part("body")
zf = W / 2 + 0.03                                       # 옆 레일 중심
for s in (-1, 1):
    body.box(ALU, [L, 0.1, 0.045], [0, TOP - 0.05, s * zf])                # 프로파일 레일
    body.box(ALU_D, [L, 0.012, 0.004], [0, TOP - 0.05, s * (zf + 0.023)])  # 레일 홈
    for x in (-L / 2, L / 2):                                              # 둥근 끝단
        body.cyl(ALU, 0.06, 0.045, [x, TOP - R_P, s * zf], AX_Z)
body.box(PLATE, [0.22, 0.06, 0.004], [-L / 2 + 0.45, TOP - 0.05, zf + 0.025])   # 명판
# 벨트 (윗면 + 복귀) + 양 끝 풀리
body.box(BELT, [L, 0.006, W], [0, TOP - 0.003, 0])
body.box(BELT, [L, 0.006, W], [0, TOP - 2 * R_P - 0.003, 0])
for x in (-L / 2, L / 2):
    body.cyl(BELT, R_P + 0.003, W, [x, TOP - R_P, 0], AX_Z)
# 다리 3쌍: 40x40 프로파일 + 아래 가로대 + 사선 보강 + 바퀴
leg_x = (-L / 2 + 0.2, 0.0, L / 2 - 0.2)
y_bot = 0.14
for x in leg_x:
    for s in (-1, 1):
        z = s * zf
        body.box(ALU, [0.045, TOP - 0.1 - y_bot, 0.045], [x, (TOP - 0.1 + y_bot) / 2, z])
        body.box(DARK, [0.07, 0.02, 0.07], [x, y_bot - 0.01, z])                      # 바퀴 판
        body.box(DARK, [0.05, 0.06, 0.03], [x, y_bot - 0.05, z])                      # 바퀴 포크
        body.cyl(RUBBER, 0.045, 0.03, [x, 0.045, z], AX_Z, sections=20)               # 바퀴
        if x != 0.0:                                                                  # 사선 보강
            d = 0.25 if x < 0 else -0.25
            bar(body, ALU, (x, TOP - 0.36, z), (x + d, TOP - 0.1, z), 0.03)
    body.box(ALU, [0.04, 0.04, 2 * zf], [x, 0.24, 0])                                 # 아래 가로대
for s in (-1, 1):
    body.box(ALU, [L - 0.4, 0.04, 0.035], [0, 0.24, s * zf])                         # 길이 방향 보강

# 구동부: +X 끝 정면 쪽. 풀리 축 스프로킷 → 체인 → 아래 모터 스프로킷
cz = zf + 0.045
px, py = L / 2, TOP - R_P
mx, my = L / 2 - 0.05, 0.42
body.cyl(DARK, 0.07, 0.015, [px, py, cz], AX_Z, sections=20)
body.cyl(DARK, 0.055, 0.015, [mx, my, cz], AX_Z, sections=20)
ang = math.degrees(math.atan2(py - my, px - mx))
for off in (-1, 1):
    r = 0.062
    nx, ny = -math.sin(math.radians(ang)) * r * off, math.cos(math.radians(ang)) * r * off
    bar(body, RUBBER, (mx + nx, my + ny, cz + 0.004), (px + nx, py + ny, cz + 0.004), 0.014)
# 감속모터 (덮개 바깥으로 튀어나옴, 축 = Z)
body.cyl(ALU_D, 0.075, 0.24, [mx, my, cz + 0.2], AX_Z)
body.cyl(DARK, 0.05, 0.03, [mx, my, cz + 0.33], AX_Z)
body.box(ALU_D, [0.15, 0.15, 0.1], [mx, my, cz + 0.06])                              # 감속기
body.box(ALU, [0.05, 0.38, 0.05], [mx - 0.12, my + 0.05, zf])                       # 모터 받침 기둥

# 조작함 (정면, 가운데 왼쪽 다리 사이에 매달림) — 스테인리스
bx, by, bz = -0.75, 0.52, zf + 0.12
body.box(STAINLESS, [0.32, 0.26, 0.14], [bx, by, bz])
body.box(ALU_D, [0.05, 0.2, 0.08], [bx, by + 0.16, zf + 0.04])                      # 레일에 거는 브래킷
fz = bz + 0.071
body.cyl(DARK, 0.022, 0.02, [bx - 0.1, by + 0.03, fz], AX_Z)                         # 선택 손잡이
body.box(STEEL, [0.008, 0.03, 0.01], [bx - 0.1, by + 0.03, fz + 0.012])
power_on = Part('power_on')
power_on.cyl(LAMP_ON, 0.016, 0.02, [bx - 0.03, by + 0.07, fz], AX_Z)
isolated = Part('isolated')
isolated.box(BTN_R, [.065, .085, .035], [bx-.1, by-.015, fz+.045])
for dx in [-.022,.022]:
    isolated.cyl(STEEL,.005,.04,[bx-.1+dx,by+.04,fz+.045])
isolated.box(STEEL,[.05,.01,.01],[bx-.1,by+.06,fz+.045])
body.cyl(BTN_G, 0.018, 0.02, [bx - 0.03, by - 0.01, fz], AX_Z)
body.cyl(BTN_R, 0.018, 0.02, [bx + 0.02, by - 0.01, fz], AX_Z)
body.cyl(ESTOP_Y, 0.045, 0.01, [bx + 0.09, by + 0.02, fz], AX_Z)                     # 비상정지 받침
body.cyl(BTN_R, 0.034, 0.04, [bx + 0.09, by + 0.02, fz + 0.02], AX_Z)                # 빨간 버섯 버튼
body.box(PLATE, [0.12, 0.03, 0.003], [bx - 0.05, by - 0.08, fz])
# 벨트 위 박스 (가동 중)
# 벨트 위 박스 (가동 중) — 노드 cargo_1, cargo_2: 클라이언트가 벨트 방향(+X)으로 흘려보냄. 원점 = 박스 바닥 중심
cargo1 = Part("cargo_1", T(-0.4, TOP, 0.02))
carton(cargo1, [0.34, 0.22, 0.3], [0, 0.11, 0], 8)
cargo2 = Part("cargo_2", T(0.6, TOP, -0.04))
carton(cargo2, [0.28, 0.18, 0.26], [0, 0.09, 0], -5)

# ================================================================== guard: 둥근 구동부 덮개
guard = Part("guard")
gz = cz + 0.045
g_len = math.hypot(px - mx, py - my)
guard.box(GUARD, [g_len, 0.2, 0.06], [(px + mx) / 2, (py + my) / 2, gz], rot_z(ang))
guard.cyl(GUARD, 0.1, 0.06, [px, py, gz], AX_Z, sections=24)
guard.cyl(GUARD, 0.1, 0.06, [mx, my, gz], AX_Z, sections=24)
guard.box(STICKER, [0.055, 0.055, 0.004], [(px + mx) / 2, (py + my) / 2 + 0.05, gz + 0.031], rot_z(45))

# ================================================================== guard_removed: 떼어 내 바닥에 둔 덮개
removed = Part("guard_removed", T(-0.30, 0, zf + 0.85) @ rot_y(-20))
removed.box(GUARD, [g_len, 0.06, 0.2], [0, 0.03, 0])
for ex in (-g_len / 2, g_len / 2):
    removed.cyl(GUARD, 0.1, 0.06, [ex, 0.03, 0], sections=24)
removed.box(STEEL, [0.18, 0.012, 0.025], [0.05, 0.006, 0.2], rot_y(35))             # 렌치

# ================================================================== blocking_box: 조작함 앞을 가린 박스
blk = Part("blocking_box")
fz0 = bz + 0.32
carton(blk, [0.48, 0.34, 0.4], [bx, 0.17, fz0], 4)
carton(blk, [0.42, 0.3, 0.36], [bx + 0.02, 0.49, fz0 - 0.01], -6)
carton(blk, [0.34, 0.24, 0.3], [bx - 0.03, 0.76, fz0 - 0.02], 10)

if __name__ == "__main__":
    tris = export([body, cargo1, cargo2, guard, removed, blk, power_on, isolated], OUT)
    print(f"{OUT}  {OUT.stat().st_size // 1024} KB, {tris} triangles")
