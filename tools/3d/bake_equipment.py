"""Bake 64 local equipment details. Run from the repository root in Blender.

blender -b --factory-startup --python-exit-code 1 --python tools/3d/bake_equipment.py
"""
import json
from pathlib import Path

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
ROWS = json.loads((ROOT / "client/src/machining.json").read_text(encoding="utf8"))
OUT = ROOT / "client/public/textures"
TILE, SIDE, BLOCK = 224, 8, 4
assert len(ROWS) == SIDE ** 2


def relief(index, u, v):
    """Return relief height in tile units and linear reflectance."""
    name, _, kind, _, view, _, _ = ROWS[index]
    w, h = view[4:6]
    seed = sum(map(ord, name))
    count = 4 + seed % 4
    x, y = u * 2 - 1, v * 2 - 1
    X, Y = abs(x), abs(y)
    r = np.hypot(x, y)
    angle = np.arctan2(y, x)

    def edge(d, width=.018):
        a = np.clip(.5 - d / width, 0, 1)
        return a*a*(3-2*a)

    def line(d, width=.016):
        return np.exp(-(d / width)**2)

    def rect(cx, cy, radius=.05):
        a, b = X-cx+radius, Y-cy+radius
        return np.minimum(np.maximum(a, b), 0) + np.hypot(np.maximum(a, 0), np.maximum(b, 0))-radius

    # A perimeter gasket is hidden by the steel lip on the outer edge.
    rim = rect(.93, .93, .09)
    depth = .007 * edge(rim, .05) - .004 * line(rim+.044)
    shade = .82 - .46*line(rim+.044,.029) - .22*edge(-rim)
    if kind in ('vent', 'slots'):
        n = max(4, min(12, round(count * h / w + 3)))
        pitch = 1.36 / n
        t = (y + .68) % pitch / pitch
        frame = edge(Y-.68) * edge(X-.72,.042)
        if kind == 'vent':
            slit = edge(t-.23,.08)*frame
            depth += frame*(.018*(1-t)*edge(.15-t,.17)) - .005*slit
            shade -= .74*slit + .26*frame*line(t-.91,.11)
        else:
            px = 1.36 / max(3, round(n*w/h))
            q = (x+.68+px*.5*(np.floor((y+.68)/pitch)%2)) % px / px
            hole = np.hypot((q-.5)*1.1, t-.5)
            d = edge(hole-.335,.13)*frame
            depth -= .009*d
            shade -= .77*d
    elif kind in ('fan', 'bearing', 'flange', 'dial', 'socket'):
        depth, shade = .011*edge(r-.965,.05), .65 + .24*edge(r-.94)
        for radius in (.88, .94, .68):
            depth += .004*line(r-radius)
            shade -= .36*line(r-radius+.025, .02)
        if kind == 'fan':
            bars = np.maximum(edge(abs(np.sin(angle*count))*r-.027),edge(abs(np.sin(r*28))-.34,.17))
            gap = edge(r-.805)*edge(.221-r)*(1-bars)
            depth -= .011*gap
            shade -= .82*gap
            depth += .013*edge(r-.21,.06)
        elif kind == 'dial':
            arc = (angle+np.pi*1.5)%(2*np.pi)
            ticks = edge(abs(np.sin(arc*24))-.18,.15)*edge(r-.78)*edge(.63-r)*edge(abs(arc-np.pi)-2.52)
            needle = edge(abs(x*.84+y*.542)-.023)*edge(y-.55)*edge(-y-.12)
            shade -= .8*np.maximum(np.maximum(ticks,needle),edge(r-.079))
            depth += .004*edge(r-.078)
        else:
            six = r*np.cos((angle+np.pi/6)%(np.pi/3)-np.pi/6)
            depth += .019*edge(six-.46,.038)
            shade -= line(six-.47,.027)*.34 + .10*np.cos(r*128)
            if kind == 'socket':
                depth -= .022*edge(six-.23)
                shade -= .75*edge(six-.23)
            if kind == 'bearing':
                balls = np.hypot(r-.575,np.sin(angle*8)*.21)
                depth += .017*line(balls,.08)
                shade -= .34*line(r-.575,.089)*(1-line(balls,.08))
    elif kind in ('rib','hatch','hinge','splice','brace','clamp'):
        if kind == 'rib':
            freq = min(11,max(3,round(w/h*2)))
            rib = np.maximum(abs(np.sin(x*np.pi*freq/1.42))-.45,(Y-.55)*4)
            raised = edge(rib,.45)*edge(X-.69)
            depth += .014*raised
            shade -= .18*raised
        elif kind == 'hatch':
            groove = rect(.71,.71,.086)
            depth -= .008*line(groove,.022)
            shade -= .57*line(groove,.038)
            recess = np.hypot(np.maximum(0,abs(y-.09)-.16),x-.49)
            depth -= .012*edge(recess-.116,.06)
            shade -= .59*edge(recess-.116)
        elif kind == 'hinge':
            depth += np.sqrt(np.maximum(0,.225**2-X**2))*.14
            shade -= .52*(line(Y-.33)+line(Y-.79))*edge(X-.26)
        else:
            notch = X if w>h else Y
            depth += .009*edge(notch-.25,.06)
            shade -= .34*line(notch-.32,.026)
            depth -= .005*line(notch-.32)
    elif kind in ('tread','grip'):
        q = (x*min(15,3*w/h))%1-.5
        t = y*2%1-.5
        d = (np.hypot((q+t)*.6,(q-t)*2) if kind=='tread' else abs(np.sin(y*11)))
        raised = edge(d-.29,.17)*edge(rect(.9,.84))
        depth += .012*raised
        shade -= .21*(1-raised)
    elif kind == 'weld':
        seam = x+.014*np.sin(y*6)
        bead = line(seam,.16)*(.8+.2*np.cos(y*38+seam**2*64))
        depth = .026*bead
        shade = .63+.35*bead-.24*line(abs(seam)-.195,.054)
    elif kind in ('tape','nail'):
        grain = np.sin(141*y+5*np.cos(x*4)+seed)*np.sin(27*y+seed)
        if kind=='tape':
            grain=np.sin(157*x)*np.cos(174*y)
        depth = .0018*grain
        shade = .78+.12*grain-.12*line(X-.91)
    else:
        raise ValueError(kind)
    if kind not in ('fan','bearing','socket','dial','flange','tread','grip','tape','weld'):
        screw = np.hypot((X-.799)*max(1,w/h),(Y-.799)*max(1,h/w))
        depth += .005*line(screw-.074,.019)-.008*edge(screw-.055)
        shade -= .52*edge(screw-.058)
    feather = edge(np.maximum(X,Y)-.97,.05)
    # Keep untouched fields flat to avoid sparkling at a distance.
    return feather*depth,np.round(np.clip(shade,.032,1)*63)/63


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 1
bake = scene.render.bake
bake.use_selected_to_active = True
bake.normal_space = "TANGENT"
bake.cage_extrusion, bake.max_ray_distance, bake.margin = .06, .1, 0
size = TILE*BLOCK
normal = np.ones((SIDE*TILE,SIDE*TILE,4),dtype=np.float32)
color = np.ones_like(normal)
uv = np.linspace(0,1,TILE+1,dtype=np.float32)
u,v = np.meshgrid(uv,uv)

for by in range(0,SIDE,BLOCK):
    for bx in range(0,SIDE,BLOCK):
        bpy.ops.mesh.primitive_plane_add(size=BLOCK)
        low = bpy.context.object
        bpy.ops.mesh.primitive_grid_add(x_subdivisions=size, y_subdivisions=size, size=BLOCK)
        high = bpy.context.object
        verts = np.empty((size+1,size+1,3),dtype=np.float32)
        high.data.vertices.foreach_get('co',verts.ravel())
        for j in range(BLOCK):
            for i in range(BLOCK):
                x,y = bx+i, by+j
                z,a = relief(y*SIDE+x,u,v)
                verts[j*TILE:j*TILE+TILE+1,i*TILE:i*TILE+TILE+1,2]=z
                color[y*TILE:(y+1)*TILE,x*TILE:(x+1)*TILE,:3]=a[:-1,:-1,None]
        high.data.vertices.foreach_set('co',verts.ravel())
        high.data.update()
        bpy.ops.object.shade_smooth()
        image = bpy.data.images.new('Normals',width=size,height=size,alpha=False)
        image.colorspace_settings.name='Non-Color'
        mat=bpy.data.materials.new('Receiver')
        mat.use_nodes=True
        low.data.materials.append(mat)
        tex=mat.node_tree.nodes.new('ShaderNodeTexImage')
        tex.image=image
        mat.node_tree.nodes.active=tex
        low.select_set(True)
        bpy.context.view_layer.objects.active=low
        bpy.ops.object.bake(type='NORMAL')
        raw=np.empty((size,size,4),dtype=np.float32)
        image.pixels.foreach_get(raw.ravel())
        assert raw[:,:,0].std()>.015 and raw[:,:,2].mean()>.6
        normal[by*TILE:by*TILE+size,bx*TILE:bx*TILE+size]=raw
        bpy.ops.object.delete()
        bpy.data.materials.remove(mat)
        bpy.data.images.remove(image)
        bpy.ops.outliner.orphans_purge(do_recursive=True)

for name,pixels in [('normal',normal),('shading',color)]:
    img=bpy.data.images.new(name,width=SIDE*TILE,height=SIDE*TILE,alpha=False)
    img.colorspace_settings.name='Non-Color'
    img.pixels.foreach_set(pixels.ravel())
    img.file_format='PNG'
    img.filepath_raw=str(OUT/f'equipment-{name}.png')
    img.save()
print('Baked',len(ROWS),'tiles,',SIDE*SIDE*TILE*TILE*2,'source triangles')
