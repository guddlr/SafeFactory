"""Bake collision-free background routes, including the worker's carried load."""
import heapq, math
from pathlib import Path
import json

BOUNDS=json.loads((Path(__file__).parent/'model_bounds.json').read_text())
CASE={'lathe':[-1.5,2.1,-.7,.7],'roller':[-1.2,2.1,-.8,.8],
 'grating':[-1.9,2.1,-2.3,1.8],'roof':[-6,6,-5,5],
 'stove':[-2.6,2.1,-.8,1.2],'washer':[-1,2.1,-1.5,1.3],
 'argon':[-1.1,2.1,-2.1,1.8],'hoist':[-2.3,2.3,-.6,1.6],
 'coil':[-1,2.1,-2.2,1.8],'filling':[-1.6,2.1,-.9,1.2],
 'solvent':[-1,2.7,-1.5,1.3],'silo':[-1,2.1,-1.5,1.3],
 'condensate':[-1,2.1,-1.5,1.5],'co2bank':[-1,2.1,-.7,1],
 'welder':[-.6,2.1,-.7,1.2]}

def obstacles(sc):
 out=[]
 for p in [sc['hazard']]+sc['props']:
  if p.get('path') or p.get('route') or p.get('overhead') or p['pos'][1]>2.2:continue
  stem=Path(p['model']).stem
  if stem.startswith('worker') or stem in ['exit_sign','crane_bridge','crane_runway']:continue
  bb=CASE.get(p.get('program')) or BOUNDS.get(stem,[-.7,.7,-.7,.7])
  a=math.radians(p.get('yaw',0));c,s=math.cos(a),math.sin(a)
  pts=[(p['pos'][0]+x*c+z*s,p['pos'][2]-x*s+z*c) for x in bb[:2] for z in bb[2:]]
  out.append((min(x for x,z in pts),max(x for x,z in pts),min(z for x,z in pts),max(z for x,z in pts)))
 return out

def segment_clear(a,b,rects,margin):
 # Slab intersection of the swept actor/load envelope with every footprint.
 for x0,x1,z0,z1 in rects:
  lo,hi=0.,1.
  for p,d,mn,mx in [(a[0],b[0]-a[0],x0-margin,x1+margin),(a[1],b[1]-a[1],z0-margin,z1+margin)]:
   if abs(d)<1e-10:
    if p<mn or p>mx:lo,hi=1,0;break
   else:
    u,v=(mn-p)/d,(mx-p)/d
    lo=max(lo,min(u,v));hi=min(hi,max(u,v))
  if lo<=hi:return False
 return True

def repair_routes(sc):
 if sc['hazard'].get('program')=='roof':sc['props']=[];return 0
 rects=obstacles(sc);changed=0;grids={}
 for p in sc['props']:
  key='route' if p.get('route') else 'path' if p.get('path') else None
  if not key:continue
  old=p[key];margin=1.15 if 'forklift' in p['model'] else .72
  # Endpoints also reserve room for the pickup/drop stand beside the worker.
  endmargin=margin+.35 if p.get('anim')=='haul' else margin
  def free(v,m=margin):return abs(v[0])<=10.7 and abs(v[1])<=18.5 and segment_clear(v,v,rects,m)
  def nearest(v,m):
   if m not in grids:grids[m]=[(x*.25,z*.25) for x in range(-42,43) for z in range(-73,74) if free((x*.25,z*.25),m)]
   return min(grids[m],key=lambda q:math.dist(v,q))
  destination=old[len(old)//2] if p.get('routeClearance') and key=='path' and p.get('anim')=='walk' and len(old)>2 else old[-1]
  endpoints=p.get('routeEndpoints',[old[0],destination]);p['routeEndpoints']=endpoints
  start=nearest(endpoints[0],endmargin);end=nearest(endpoints[-1],endmargin)
  if start==end:raise ValueError(f"{sc['id']}: route has no extent")
  todo=[(math.dist(start,end),0,start)];cost={start:0};prev={}
  while todo:
   _,g,u=heapq.heappop(todo)
   if g>cost[u]+1e-8:continue
   if u==end:break
   for dx,dz in [(.25,0),(-.25,0),(0,.25),(0,-.25),(.25,.25),(.25,-.25),(-.25,.25),(-.25,-.25)]:
    v=(u[0]+dx,u[1]+dz);ng=g+math.hypot(dx,dz)
    if free(v) and segment_clear(u,v,rects,margin) and ng<cost.get(v,1e9):
     cost[v]=ng;prev[v]=u;heapq.heappush(todo,(ng+math.dist(v,end),ng,v))
  if end not in cost:raise ValueError(f"{sc['id']}: no clear route for {p['model']}")
  route=[end]
  while route[-1]!=start:route.append(prev[route[-1]])
  route.reverse();simple=[route[0]];i=0
  while i<len(route)-1:
   j=len(route)-1
   while not segment_clear(route[i],route[j],rects,margin):j-=1
   simple.append(route[j]);i=j
  # Walk programs loop; retrace detours instead of cutting back through machinery.
  if key=='path':simple+=simple[-2:0:-1]
  p[key]=[list(q) for q in simple];p['pos']=[*simple[0][:1],p['pos'][1],simple[0][1]]
  p['routeClearance']=margin
  if p[key]!=old:changed+=1
  pairs=list(zip(p[key],p[key][1:]))
  if key=='path':pairs.append((p[key][-1],p[key][0]))
  assert all(segment_clear(a,b,rects,margin) for a,b in pairs),sc['id']
 return changed
