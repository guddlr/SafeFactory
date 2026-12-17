"""공장 라이트맵 굽기 2단계 (Blender / Cycles).

간접광(바운스)만 굽는다: 직접광(햇빛·천장 등)과 그림자는 three.js 가 실시간으로 그리므로
라이트맵에는 '벽·바닥·천장에서 튄 빛'만 담는다. 반사율(색)은 빼고 조도만 저장한다.

  blender -b --factory-startup --python tools/3d/bake_factory_lightmap.py -- <작업폴더> <출력폴더> [samples]

작업폴더: client/tools/export-lightmap-scene.mjs 결과 (factory_lightmap.obj/.json)
출력폴더: <이름>_lightmap.jpg + factory_lightmap.json (클라이언트가 읽는 배율 정보)

단위 보정: Cycles DIFFUSE 패스(색 제외)는 조도/π 를 돌려준다 (태양 1 → 0.3183).
three.js lightMap 은 조도 E 를 그대로 더하므로 E = 패스 × π.
천장 등: three 의 I [cd] == Cycles 점광원 4π·I [W].
"""
import json
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(args) < 2:
    raise SystemExit("usage: blender -b --python bake_factory_lightmap.py -- <workdir> <outdir> [samples]")
work, outdir = os.path.abspath(args[0]), os.path.abspath(args[1])
samples = int(args[2]) if len(args) > 2 else 512
os.makedirs(outdir, exist_ok=True)
cfg = json.load(open(os.path.join(work, "factory_lightmap.json"), encoding="utf-8"))

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = samples
sc.cycles.max_bounces = 6
sc.cycles.diffuse_bounces = 4
sc.cycles.glossy_bounces = 0
sc.cycles.transmission_bounces = 0
sc.render.bake.margin = 8
sc.render.bake.margin_type = "EXTEND"
sc.view_settings.view_transform = "Standard"
sc.view_settings.look = "None"
sc.view_settings.exposure = 0
sc.view_settings.gamma = 1

# OBJ 는 이미 Blender 좌표(Z-up)로 저장되어 있으므로 축 변환 없이 읽는다.
bpy.ops.wm.obj_import(filepath=os.path.join(work, "factory_lightmap.obj"), forward_axis="Y", up_axis="Z")

objects = {o.name: o for o in sc.objects if o.type == "MESH"}
for spec in cfg["objects"]:
    ob = objects[spec["name"]]
    mat = bpy.data.materials.new(spec["name"] + "_bake")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*spec["albedo"], 1)
    bsdf.inputs["Roughness"].default_value = 1.0
    bsdf.inputs["Metallic"].default_value = 0.0
    if spec["emission"]:
        bsdf.inputs["Emission Color"].default_value = (1, 1, 1, 1)
        bsdf.inputs["Emission Strength"].default_value = spec["emission"]
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    for poly in ob.data.polygons:
        poly.use_smooth = False

# 하늘: 창·문으로 들어오는 바깥 빛
world = bpy.data.worlds.new("sky")
sc.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (*cfg["sky"]["color"], 1)
bg.inputs["Strength"].default_value = cfg["sky"]["strength"]

sun_data = bpy.data.lights.new("sun", "SUN")
sun_data.energy = cfg["sun"]["strength"]
sun_data.color = cfg["sun"]["color"]
sun_data.angle = math.radians(1.5)
sun = bpy.data.objects.new("sun", sun_data)
sun.rotation_euler = Vector(cfg["sun"]["direction"]).to_track_quat("-Z", "Y").to_euler()
sc.collection.objects.link(sun)

for i, p in enumerate(cfg["lamps"]["positions"]):
    d = bpy.data.lights.new(f"lamp_{i}", "POINT")
    profile = cfg["lamps"]["profiles"][i]
    d.energy = 4 * math.pi * profile["candela"]
    d.color = profile["color"]
    d.shadow_soft_size = 0.15
    o = bpy.data.objects.new(f"lamp_{i}", d)
    o.location = p
    sc.collection.objects.link(o)

bk = sc.render.bake
bk.use_pass_direct = False
bk.use_pass_indirect = True
bk.use_pass_color = False


def denoise(rgb):
    """OIDN(컴포지터 Denoise 노드)으로 굽기 샘플 노이즈를 지운다. 가장자리를 지키므로 가우시안보다 모서리 그늘이 선명하다."""
    h, w = rgb.shape[:2]
    src = bpy.data.images.new("denoise_src", w, h, float_buffer=True)
    px = np.ones((h, w, 4), dtype=np.float32)
    px[:, :, :3] = rgb
    src.pixels[:] = px.ravel()
    ng = bpy.data.node_groups.new("denoise", "CompositorNodeTree")
    ng.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    node_in = ng.nodes.new("CompositorNodeImage")
    node_in.image = src
    node = ng.nodes.new("CompositorNodeDenoise")
    node.inputs["HDR"].default_value = True
    out = ng.nodes.new("NodeGroupOutput")
    ng.links.new(node_in.outputs[0], node.inputs["Image"])
    ng.links.new(node.outputs[0], out.inputs[0])
    sc.compositing_node_group = ng
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100
    path = os.path.join(outdir, "_denoise.exr")
    sc.render.filepath = path
    sc.render.image_settings.file_format = "OPEN_EXR"
    sc.render.image_settings.color_depth = "32"
    bpy.ops.render.render(write_still=True)
    done = bpy.data.images.load(path)
    result = np.array(done.pixels[:], dtype=np.float32).reshape(h, w, 4)[:, :, :3]
    bpy.data.images.remove(done)
    bpy.data.images.remove(src)
    bpy.data.node_groups.remove(ng)
    sc.compositing_node_group = None
    os.remove(path)
    return result


def blur(a, sigma=2.5):
    """간접광은 저주파라 가우시안으로 샘플 노이즈를 줄인다 (차트 하나 안에서만 호출)."""
    r = int(math.ceil(sigma * 3))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    out = a
    for axis in (0, 1):
        pad = [(0, 0)] * 3
        pad[axis] = (r, r)
        p = np.pad(out, pad, mode="edge")
        out = sum(k[j] * np.take(p, range(j, j + a.shape[axis]), axis=axis) for j in range(2 * r + 1))
    return out


BLUR_SIGMA = 1.2
meta = {"version": int(time.time()), "samples": samples, "files": {}}
for spec in cfg["objects"]:
    if not spec["bake"]:
        continue
    name, size = spec["name"], spec["bake"]
    ob = objects[name]
    img = bpy.data.images.new(f"{name}_lm", size, size, float_buffer=True)
    nodes = ob.active_material.node_tree.nodes
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = img
    nodes.active = tex
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    t0 = time.time()
    bpy.ops.object.bake(type="DIFFUSE")
    px = np.array(img.pixels[:], dtype=np.float32).reshape(size, size, 4)
    raw = denoise(px[:, :, :3] * math.pi)
    irradiance = raw.copy()
    # 디노이즈 후 남은 잔노이즈만 약하게 흐린다 (1024px 기준 1.2 texel). 차트마다 따로 흐리고 여백(padding)까지 가장자리 값을 늘려 이웃 차트와 섞이지 않게 한다
    pad = 4
    for r in spec["rects"]:
        x, y, w, h = r["x"], r["y"], r["w"], r["h"]
        smooth = blur(raw[y:y + h, x:x + w], BLUR_SIGMA) if w > 2 and h > 2 else raw[y:y + h, x:x + w]
        y0, x0 = max(0, y - pad), max(0, x - pad)
        grown = np.pad(smooth, ((y - y0, pad), (x - x0, pad), (0, 0)), mode="edge")
        y1, x1 = min(size, y + h + pad), min(size, x + w + pad)
        irradiance[y0:y1, x0:x1] = grown[: y1 - y0, : x1 - x0]
    # 8bit sRGB JPEG 에 담기 위해 상위 0.5% 를 0.92 에 맞추는 배율 → 클라이언트는 1/scale 로 복원
    p995 = float(np.percentile(irradiance.max(axis=2), 99.5))
    scale = 0.92 / max(p995, 1e-4)
    px[:, :, :3] = np.clip(irradiance * scale, 0, 1)
    px[:, :, 3] = 1
    img.pixels[:] = px.ravel()
    path = os.path.join(outdir, f"{name}_lightmap.jpg")
    sc.render.image_settings.file_format = "JPEG"
    sc.render.image_settings.color_depth = "8"
    sc.render.image_settings.quality = 92
    img.save_render(path, scene=sc)
    meta["files"][name] = {"file": f"{name}_lightmap.jpg", "size": size, "intensity": round(1 / scale, 5),
                           "mean": round(float(irradiance.mean()), 4)}
    print(f"BAKED {name} {size}px in {time.time() - t0:.0f}s  mean E={irradiance.mean():.3f}  p99.5={p995:.3f}")

meta["denoise"] = "oidn"
json.dump(meta, open(os.path.join(outdir, "factory_lightmap.json"), "w", encoding="utf-8"), indent=2)
print("DONE", outdir, flush=True)
# Intel 내장 그래픽 드라이버가 Blender 종료 정리 중에 충돌하므로 결과를 모두 쓴 뒤 바로 끝낸다
os._exit(0)
