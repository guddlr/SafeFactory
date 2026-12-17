"""Build the fixed s02 feed chute and scrap cart in conveyor-local metres.
blender --background --factory-startup --python-exit-code 1 --python tools/3d/build_sorting_station.py
"""
from math import pi
from pathlib import Path
import bpy
import bmesh
from mathutils import Matrix

out = Path(__file__).resolve().parents[2] / "client/public/models/props/sorting_station.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
batches = {}


def finish(name, rgb, metal, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = rough
    m.use_backface_culling = True
    batches[m] = bmesh.new()
    return m


alloy = finish("brushed_steel", (.41, .47, .51), .77, .35)
frame = finish("graphite_paint", (.045, .064, .078), .27, .48)
blue = finish("slate_paint", (.057, .143, .209), .16, .43)
black = finish("rubber_skirt", (.012, .015, .018), .02, .84)


def locate(p):
    x, y, z = p
    return Matrix.Translation((x, -z, y))


def box(m, p, dims, angle=0):
    w, h, d = dims
    matrix = locate(p) @ Matrix.Rotation(angle, 4, 'Z') @ Matrix.Diagonal((w, d, h, 1))
    bmesh.ops.create_cube(batches[m], size=1, matrix=matrix)


def axle(m, p, r, length, segments=12):
    bmesh.ops.create_cone(batches[m], cap_ends=True, segments=segments, radius1=r,
                          radius2=r, depth=length, matrix=locate(p) @ Matrix.Rotation(pi/2, 4, 'X'))


# Hollow, folded stainless sheet, continuous hem and a clear exit above the belt.
cx = -1.34
bm = batches[alloy]
rings = []
for y, r in [(.862, .143), (.95, .143), (1.29, .283), (1.29, .278), (.951, .138), (.862, .138)]:
    rings.append([bm.verts.new((cx+x*r, z*r, y)) for x, z in [(-1,-1),(1,-1),(1,1),(-1,1)]])
for a, b in zip(rings, rings[1:]+rings[:1]):
    for i in range(4):
        bm.faces.new([a[i-1], a[i], b[i], b[i-1]])
for s in (-1, 1):
    box(alloy, (cx, 1.289, s*.287), (.608, .023, .032))
    box(alloy, (cx+s*.287, 1.289, 0), (.032, .023, .542))
    box(frame, (cx, .885, s*.335), (.052, .424, .038))
    box(frame, (cx, .967, s*.237), (.056, .034, .177))
    box(frame, (cx, .751, s*.31), (.132, .092, .014))
    for dx in (-.045, .045):
        axle(alloy, (cx+dx,.751,s*.321), .01,.011,6)
    box(frame, (cx, .878, s*.146), (.302, .025, .009))
    for i in range(5):
        axle(alloy, (cx+.064*(i-2),.878,s*.153), .005,.006,6)
    box(black, (cx,.844,s*.143), (.29,.064,.006))
for i in range(8):
    box(black, (cx+.145,.84,(i-3.5)*.035), (.005,.059,.033))

# Stamped steel trolley. The base clears all four 56 mm casters.
bx, bz = 1.68, -.02
box(frame, (bx,.072,bz), (.46,.02,.4))
for s in (-1, 1):
    box(blue, (bx+s*.225,.258,bz), (.009,.37,.39))
    box(blue, (bx,.258,bz+s*.196), (.46,.37,.009))
    box(frame, (bx+s*.225,.449,bz), (.022,.023,.421))
    box(frame, (bx,.449,bz+s*.2), (.43,.023,.021))
    for i in range(-1,2):
        box(blue, (bx+.115*i,.255,bz+s*.202), (.033,.268,.011))
        box(blue, (bx+s*.231,.255,bz+.095*i), (.011,.268,.033))
    for k in (-1,1):
        x, z = bx+s*.18, bz+k*.15
        axle(black,(x,.028,z),.028,.026,18)
        axle(alloy,(x,.028,z),.01,.051)
        box(frame,(x,.059,z),(.056,.009,.05))
        for side in (-1,1):
            box(alloy,(x,.043,z+.018*side),(.029,.039,.005))
        box(blue,(bx+s*.219,.26,bz+k*.199),(.021,.36,.015))
        for y in (.104,.417):
            axle(alloy,(bx+s*.219,y,bz+k*.208),.006,.005,6)
for z in (-.115,.115):
    box(alloy,(bx+.258,.388,bz+z),(.052,.018,.017))
box(alloy,(bx+.287,.388,bz),(.018,.018,.247))
box(black,(bx+.287,.388,bz),(.022,.022,.185))

# One primitive per finish. Small chamfers catch the HDRI on the steel edges.
for mat, bm in batches.items():
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=.0014, segments=1, affect='EDGES', clamp_overlap=True)
    mesh = bpy.data.meshes.new(mat.name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(mat.name, mesh)
    bpy.context.collection.objects.link(obj)
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True)

