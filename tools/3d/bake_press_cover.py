"""Cycles selected-to-active tangent bake for the press inspection lid.
blender -b --factory-startup --python-exit-code 1 --python tools/3d/bake_press_cover.py
"""
from pathlib import Path
import bpy
import numpy as np

root = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 1
scene.render.bake.use_selected_to_active = True
scene.render.bake.cage_extrusion = .014
scene.render.bake.max_ray_distance = .03
scene.render.bake.margin = 2
scene.render.bake.normal_space = "TANGENT"

# In millimetres, centred at (0, 2.18, 0.415) on the press. The fine casting
# and stamped louvres only exist for the bake. The browser uses two triangles.
w, h = 960, 576
def grid(name, cols, rows):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=cols, y_subdivisions=rows, size=1)
    obj = bpy.context.object
    obj.name = name
    obj.scale = (.588,.348,1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj

low = grid("Panel game", 1, 1)
high = grid("Panel casting", w, h)
mesh = high.data
v = np.empty(len(mesh.vertices)*3, dtype=np.float32)
mesh.vertices.foreach_get("co",v)
x,y,z = v.reshape((-1,3)).T
x *= 1000
y *= 1000
def rounded(x,y,a,b,r):
    dx,dy=np.abs(x)-a+r,np.abs(y)-b+r
    return np.hypot(dx.clip(0),dy.clip(0))+np.minimum(np.maximum(dx,dy),0)-r
def seam(d,width):
    return np.exp(-(d/width)**2)
rng=np.random.default_rng(1307)
z[:] = rng.normal(0,.042,len(z))
z += 1.6*seam(rounded(x,y,282,162,18),2.8)
z += 1.2*seam(rounded(x+145,y+43,78,79,15),3)
for cy in range(-100,75,29):
    d=rounded(x-105,y-cy-5,100,10,8)
    z += 6.5*np.clip((cy+16-y)/18,0,1)*np.clip(-d/3.5,0,1)
for cx in (-265,265):
    for cy in (-140,140):
        z += 1.9*seam(np.hypot(x-cx,y-cy)-25,3)
v *= .001
mesh.vertices.foreach_set("co",v)
mesh.update()
bpy.ops.object.shade_smooth()
material = bpy.data.materials.new('Enamel')
material.use_nodes = True
low.data.materials.append(material)
image=bpy.data.images.new('Tangent',width=w,height=h,alpha=False)
image.colorspace_settings.name='Non-Color'
node=material.node_tree.nodes.new("ShaderNodeTexImage")
node.image=image
material.node_tree.nodes.active=node
low.select_set(True)
bpy.context.view_layer.objects.active=low
print("Source triangles",len(mesh.polygons)*2,"target",len(low.data.polygons)*2)
bpy.ops.object.bake(type="NORMAL")
image.filepath_raw=str(root/"client/public/textures/press-cover-normal.png")
image.file_format="PNG"
image.save()
