"""GLB 안의 텍스처를 줄여서 다시 저장 (웹용 용량 줄이기).

사용: python tools/3d/shrink_textures.py 입력.glb 출력.glb [최대크기=2048]
  - 투명(알파)이 있는 이미지는 PNG, 나머지는 JPEG(품질 88)로 다시 인코딩
  - glTF 표준 형식(PNG/JPEG)만 쓰므로 별도 확장 없이 three.js 에서 바로 읽힘
(gltf-transform 의 텍스처 압축이 이 PC 의 sharp 모듈 문제로 실패해서 대신 사용)
"""
import io
import json
import struct
import sys

from PIL import Image


def read_glb(path):
    d = open(path, "rb").read()
    jl = struct.unpack("<I", d[12:16])[0]
    j = json.loads(d[20:20 + jl])
    bl = struct.unpack("<I", d[20 + jl:24 + jl])[0]
    return j, d[28 + jl:28 + jl + bl]


def write_glb(path, j, bin_):
    js = json.dumps(j, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    bin_ += b"\0" * (-len(bin_) % 4)
    total = 12 + 8 + len(js) + 8 + len(bin_)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
        f.write(struct.pack("<II", len(bin_), 0x004E4942) + bin_)


def main(src, dst, max_size=2048):
    j, bin_ = read_glb(src)
    replace = {}
    for img in j.get("images", []):
        bv = img["bufferView"]
        v = j["bufferViews"][bv]
        raw = bin_[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]
        im = Image.open(io.BytesIO(raw))
        im.load()
        if max(im.size) > max_size:
            s = max_size / max(im.size)
            im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        has_alpha = im.mode in ("RGBA", "LA") and im.getextrema()[-1][0] < 255
        out = io.BytesIO()
        if has_alpha:
            if max(im.size) > max_size // 2:                     # 투명 텍스처(머리카락 등)는 절반 크기로
                im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
            im.save(out, "PNG", optimize=True)
            img["mimeType"] = "image/png"
        else:
            im.convert("RGB").save(out, "JPEG", quality=88, optimize=True)
            img["mimeType"] = "image/jpeg"
        replace[bv] = out.getvalue()
        print(f"  {img.get('name', bv)}: {len(raw) // 1024} KB -> {len(replace[bv]) // 1024} KB {im.size} {img['mimeType']}")
    new = bytearray()
    for i, v in enumerate(j["bufferViews"]):
        data = replace.get(i) or bin_[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]
        new += b"\0" * (-len(new) % 4)
        v["byteOffset"] = len(new)
        v["byteLength"] = len(data)
        new += data
    j["buffers"][0]["byteLength"] = len(new) + (-len(new) % 4)
    write_glb(dst, j, bytes(new))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 2048)
