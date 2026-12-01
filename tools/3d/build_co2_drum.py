"""CO2 drum workcell fallback/preload asset. Interactive detail shares Co2CuttingStation.jsx."""
from pathlib import Path
from glb_kit import Part, export, mat, rot_x, rot_z
OUT=Path(__file__).resolve().parents[2]/'client/public/models/hazards/co2_drum.glb'
red=mat('welder_red',(182,49,40),rough=.42,metal=.35)
steel=mat('steel',(146,157,161),rough=.35,metal=.8)
dark=mat('rubber',(36,42,45),rough=.65)
drum=mat('drum',(75,98,106),rough=.62,metal=.55)
green=mat('verified',(70,160,100))
body=Part('body')
body.box(red,[.52,.68,.65],[-.1,.45,1.1])
body.box(dark,[.47,.61,.012],[-.1,.46,1.432])
for x in [-.31,.11]:
 for z in [.85,1.35]:body.cyl(dark,.07,.04,[x,.07,z],rot_z(90))
body.cyl(steel,.11,.92,[-.7,.5,.82])
body.box(steel,[.7,.12,.7],[1.3,.06,1])
body.cyl(drum,.3,.88,[1.3,.59,1],sections=64)
for y in [.15,.36,.82,1.03]:body.cyl(steel,.307,.016,[1.3,y,1],sections=64)
power=Part('power_on');power.box(green,[.145,.075,.009],[-.23,.66,1.451])
clean=Part('cleaned');clean.box(steel,[.18,.16,.18],[.8,.08,1])
checked=Part('gas_checked');checked.box(green,[.12,.17,.065],[.82,.2,1.15])
if __name__=='__main__':
 export([body,power,clean,checked],OUT)
 print(OUT)
