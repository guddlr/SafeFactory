"""Mixamo FBX → 웹용 GLB 변환 (캐릭터 + 동작)

입력: assets-src/mixamo/*.fbx  (캐릭터는 FBX Binary·T-pose·With Skin, 동작은 FBX Binary·Without Skin·30fps)
출력: client/public/models/characters/real/<캐릭터>.glb, .../real/anim/<동작 id>.glb

과정: FBX2glTF(npm fbx2gltf)로 GLB 변환 → 텍스처를 2048(투명은 1024)로 줄여 JPEG/PNG 재인코딩(shrink_textures.py)
      → gltf-transform 으로 메시·애니메이션 Meshopt 압축.  Ch17: 65 MB → 4.2 MB, 동작 19개 합계 1.1 MB.

새 동작을 받으면 아래 ANIMS 표에 "Mixamo 파일 이름": "동작 id" 를 추가하고 다시 실행:
  python tools/3d/convert_mixamo.py
"""
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets-src" / "mixamo"
OUT = ROOT / "client" / "public" / "models" / "characters" / "real"
FBX2GLTF = ROOT / "node_modules" / "fbx2gltf" / "bin" / "Windows_NT" / "FBX2glTF.exe"

CHARACTERS = {"Ch17_nonPBR": "ch17", "Ch18_nonPBR": "ch18"}  # ch18: 1인칭 플레이어 몸

ANIMS = {
    "Breathing Idle": "idle", "Looking Around": "look",
    "Walking": "walk", "Walking (1)": "carry_walk",  # Walking (1) = 박스 들고 걷기
    # 플레이어 달리기·점프 (2026-12-04 받음): Standard Run = 팔꿈치 굽혀 흔드는 달리기,
    # Jumping = 제자리 점프(웅크림→도약→착지), Running Jump = 달리다 뛰는 점프(체공 0.72초)
    "Standard Run": "run", "Jumping": "jump", "Running Jump": "run_jump",
    "Left Turn": "turn_left", "Right Turn": "turn_right",
    "Picking Up": "pick_up", "Putting Down": "put_down", "Carrying": "carry", "Carrying Turn": "carry_turn",
    "Working On Device": "work_bench", "Button Pushing": "panel", "Typing": "typing",
    "Pointing": "point", "Pointing (1)": "point_2", "Pointing (2)": "point_3",
    "Climbing Ladder": "ladder_climb", "Climbing To Top": "ladder_top",
}

OPT = ["--compress", "meshopt", "--texture-compress", "false", "--simplify", "false", "--join", "false",
       "--instance", "false", "--flatten", "false", "--palette", "false"]


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True, shell=(sys.platform == "win32" and cmd[0] == "npx"))
    if r.returncode:
        raise RuntimeError(f"{cmd[0]} 실패: {r.stderr[-400:]}")


def main():
    tmp = Path(tempfile.mkdtemp())
    (OUT / "anim").mkdir(parents=True, exist_ok=True)
    for src, cid in CHARACTERS.items():
        if not (SRC / f"{src}.fbx").exists():
            print(f"  (없음) {src}")
            continue
        run([str(FBX2GLTF), "--binary", "--input", str(SRC / f"{src}.fbx"), "--output", str(tmp / cid)])
        run([sys.executable, str(ROOT / "tools/3d/shrink_textures.py"), str(tmp / f"{cid}.glb"), str(tmp / f"{cid}_s.glb"), "2048"])
        run(["npx", "gltf-transform", "optimize", str(tmp / f"{cid}_s.glb"), str(OUT / f"{cid}.glb"), *OPT])
        print(f"character {cid}: {(OUT / f'{cid}.glb').stat().st_size // 1024} KB")
    for src, aid in ANIMS.items():
        f = SRC / f"{src}.fbx"
        if not f.exists():
            print(f"  (없음) {src}")
            continue
        run([str(FBX2GLTF), "--binary", "--input", str(f), "--output", str(tmp / aid)])
        run(["npx", "gltf-transform", "optimize", str(tmp / f"{aid}.glb"), str(OUT / "anim" / f"{aid}.glb"), *OPT, "--prune", "false"])
        print(f"  anim {aid:12s} ← {src}")


if __name__ == "__main__":
    main()
