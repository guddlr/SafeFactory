"""Preload/fallback geometry; detailed interactive pipework is PipelineWorksite.jsx."""
from pathlib import Path
from glb_kit import Part,export,mat,rot_x
out=Path(__file__).resolve().parents[2]/'client/public/models/hazards/pipeline_opening.glb'
steel=mat('steel',(90,110,114),rough=.6,metal=.6)
yellow=mat('cover',(202,150,49),rough=.6,metal=.5)
body=Part('body')
for x in [-1.2,1.2]:body.box(steel,[1,.09,3.2],[x,1.135,.2])
for x in [-.88,.88]:body.cyl(steel,.18,3.2,[x,1.02,.2],rot_x(90))
cover=Part('cover');cover.box(yellow,[1.5,.065,1.7],[0,1.21,.3])
sign=Part('sign');sign.box(steel,[.8,.015,.3],[0,1.255,.3])
if __name__=='__main__':export([body,cover,sign],out);print(out)
