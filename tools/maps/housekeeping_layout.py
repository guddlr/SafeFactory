"""Collision-checked housekeeping routes through the authored factory cells."""
import heapq
import json
import math
from pathlib import Path

def housekeeping(sc,api):
    bounds=dict(api['FOOT']);bounds.update(json.loads(Path(__file__).with_name('model_bounds.json').read_text(encoding='utf-8')))
    rects=[]
    for p in [sc['hazard'],*sc['props']]:
        name=Path(p['model']).stem
        if p.get('overhead') or p['pos'][1]>2.5 or name.startswith('worker'):continue
        b=bounds.get(name+':safe',bounds.get(name)) if p is not sc['hazard'] else bounds.get(name)
        if b:rects.append(api['_rect'](b,p['pos'][0],p['pos'][2],p.get('yaw',0)))
        if p.get('operation',{}).get('kind','').startswith('conveyor_'):
            offset=-.45 if p['operation']['kind']=='conveyor_pack' else 0
            for b in [(offset-.05,offset+1.03,.40,.88),(offset+.77,offset+1.85,-.88,-.40)]:rects.append(api['_rect'](b,p['pos'][0],p['pos'][2],p.get('yaw',0)))
    for x in [-11.625,11.625]:
        for z in [-18,-12,-6,0,6,12,18]:rects.append((x-.22,x+.22,z-.25,z+.25))
    def free(x,z):
        return -11.35<x<11.35 and -19.25<z<19.25 and not any(a-.32<x<b+.32 and c-.32<z<d+.32 for a,b,c,d in rects)
    patches=[]
    for p in sc['props']:
        name=Path(p['model']).stem
        if name not in ['press','cnc','workbench','welding_zone','conveyor','stack']:continue
        if name=='conveyor' and not p.get('operation'):continue
        angle=math.radians(p.get('yaw',0));sn,cs=math.sin(angle),math.cos(angle)
        stand=[round(p['pos'][0]+2.50*sn,3),round(p['pos'][2]+2.50*cs,3)]
        if not free(*stand):continue
        patches.append({'pos':[round(p['pos'][0]+1.80*sn,3),.012,round(p['pos'][2]+1.80*cs,3)],'stand':stand,'yaw':(p.get('yaw',0)+180)%360,'kind':{'press':'offcut','cnc':'swarf','workbench':'filings','welding_zone':'slag','conveyor':'paper','stack':'paper'}[name]})
    step=.25
    def cell(p):return (round(p[0]/step),round(p[1]/step))
    cache={}
    def allowed(p):
        if p not in cache:cache[p]=free(p[0]*step,p[1]*step)
        return cache[p]
    def path(start,end):
        a,b=cell(start),cell(end)
        if not allowed(a) or not allowed(b):return None
        queue=[(0,a)];cost={a:0};prev={}
        while queue:
            _,u=heapq.heappop(queue)
            if u==b:break
            for dx,dz in [(1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)]:
                v=(u[0]+dx,u[1]+dz)
                if not allowed(v) or not allowed((u[0]+dx,u[1])) or not allowed((u[0],u[1]+dz)):continue
                # Prefer a different strip from the established patrol worker.
                price=math.hypot(dx,dz)+(1 if abs(v[0]*step-2.4)<.45 else 0)
                new=cost[u]+price
                if new>=cost.get(v,float('inf')):continue
                cost[v]=new;prev[v]=u;heapq.heappush(queue,(new+math.dist(v,b),v))
        if b not in cost:return None
        route=[b]
        while route[-1]!=a:route.append(prev[route[-1]])
        route.reverse();out=[list(start)]
        for i,u in enumerate(route):
            if i==0 or i==len(route)-1 or (u[0]-route[i-1][0],u[1]-route[i-1][1])!=(route[i+1][0]-u[0],route[i+1][1]-u[1]):out.append([u[0]*step,u[1]*step])
        out.append(list(end));out=[v for i,v in enumerate(out) if i==0 or v!=out[i-1]]
        for p,q in zip(out,out[1:]):
            n=max(1,math.ceil(math.dist(p,q)/.08))
            assert all(free(p[0]+(q[0]-p[0])*i/n,p[1]+(q[1]-p[1])*i/n) for i in range(n+1)), 'housekeeping clearance'
        return out
    # Nearest next stop reduces backtracking; never traverse a machine footprint.
    ordered=[]
    while patches:
        index=0 if not ordered else min(range(len(patches)),key=lambda i:math.dist(ordered[-1]['stand'],patches[i]['stand']))
        ordered.append(patches.pop(index))
    legs=[]
    for i,p in enumerate(ordered):
        route=path(ordered[i-1]['stand'],p['stand'])
        if route is None:raise ValueError(f"s{sc['order']:02d}: no housekeeping route to {p}")
        legs.append(route)
    if not ordered:raise ValueError('No housekeeping work area')
    sc['housekeeping']={'patches':ordered,'legs':legs,'speed':.8,'stopSeconds':12}
