"""Validate every outbound/return segment in the 24 authored maps."""
import json,math
from pathlib import Path
from route_clearance import obstacles,segment_clear

root=Path(__file__).resolve().parents[2]
routes=segments=0
for path in sorted((root/'shared/scenarios').glob('s*.json')):
 sc=json.loads(path.read_text(encoding='utf-8'));rects=obstacles(sc);count=0
 for p in sc['props']:
  route=p.get('route') or p.get('path')
  if not route:continue
  margin=p['routeClearance'];pairs=list(zip(route,route[1:]))
  if p.get('path'):pairs.append((route[-1],route[0]))
  assert all(segment_clear(a,b,rects,margin) for a,b in pairs),(sc['id'],p['name'],'swept body/load intersects equipment')
  assert math.dist([p['pos'][0],p['pos'][2]],route[0])<.01,(sc['id'],'spawn is off route')
  if p.get('anim')=='haul':
   for at,previous,nxt in [(route[0],route[0],route[1]),(route[-1],route[-2],route[-1])]:
    dx,dz=nxt[0]-previous[0],nxt[1]-previous[1];length=math.hypot(dx,dz);side=p.get('stationSide',1)
    stand=[at[0]+dz/length*side*.52,at[1]-dx/length*side*.52]
    assert segment_clear(stand,stand,rects,.30),(sc['id'],'pickup/drop stand intersects equipment')
  routes+=1;count+=1;segments+=len(pairs)
 print(f'{sc["id"]}: {count} routes clear')
print(f'PASS: 24 maps, {routes} routes, {segments} swept segments; pickup/drop stands clear')
