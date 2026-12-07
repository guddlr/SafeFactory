import {LATHE_GRIP} from './caseMachines.js'
import {Vector3,Euler} from 'three'
import {gripTool,curlFingers} from './handGrip.js'
import {reachHand} from './carryMotion.js'
import {lookAtWorkTarget} from './workerPose.js'
import {cableGeometry} from './caseMachines.js'
import {anatomicalPalm} from './anatomicalArm.js'
import {PRONE} from './ladderFall.js'
import {footSlipAt,applyFootSlip,pinFoot,SLIP} from './footSlip.js'
import {Quaternion} from 'three'
export const CASE_HIT=11.2
// 걸레질하는 손: 손바닥이 아래(걸레)를 향하고 손가락은 작업자 앞쪽(-z)으로 펴서 누른다
function wipePalm(bones,side,frame,target){
 const q=frame.getWorldQuaternion(new Quaternion())
 gripTool(bones,side,frame.localToWorld(new Vector3(...target)),new Vector3(side==='Right'?1:-1,0,0).applyQuaternion(q),new Vector3(0,0,-1).applyQuaternion(q).addScaledVector(new Vector3(0,-1,0),.05),false,1.6,'flat')
}
export function caseWorkTime(kind,time){
 if(kind==='stove')return time<=8?time:8+1.45*(1-Math.cos((time-8)*.8))
 if(kind==='argon')return time<=8.5?time:8.5+.4*(1-Math.cos((time-8.5)*.8))
 if(kind==='filling')return Math.min(time,8)
 if(kind==='grating'){const phase=time%12;return phase<=6?phase:12-phase}
 // 지붕 자재 운반: 현장 체험 중에는 사고 지점 전까지 자재를 들고 왕복한다. 음수 시간으로 구분(사고 연출 시계는 항상 0 이상)
 if(kind==='roof')return -1-(time%ROOF_PATROL.period)
 return time%7
}
// 왕복 구간: 지붕 왼쪽(x -4)에서 사고 출발점(x -1.35, 바로 앞이 채광판)까지. 끝에서 제자리 회전
const ROOF_A=-4,ROOF_B=-1.35,ROOF_SPEED=.6,ROOF_TURN=.8,ROOF_LEG=(ROOF_B-ROOF_A)/ROOF_SPEED
export const ROOF_PATROL={from:ROOF_A,to:ROOF_B,period:2*(ROOF_LEG+ROOF_TURN)}
function roofPatrol(s,u){
 const leg=ROOF_LEG,len=ROOF_B-ROOF_A
 let x,yaw,dist
 if(u<leg){x=ROOF_A+len*u/leg;yaw=Math.PI/2;dist=len*u/leg}
 else if(u<leg+ROOF_TURN){x=ROOF_B;yaw=Math.PI/2+Math.PI*smooth((u-leg)/ROOF_TURN);dist=len}
 else if(u<2*leg+ROOF_TURN){const k=(u-leg-ROOF_TURN)/leg;x=ROOF_B-len*k;yaw=-Math.PI/2;dist=len*(1+k)}
 else{x=ROOF_A;yaw=-Math.PI/2+Math.PI*smooth((u-2*leg-ROOF_TURN)/ROOF_TURN);dist=2*len}
 const dx=Math.sin(yaw),dz=Math.cos(yaw) // 앞 방향
 const rx=-dz,rz=dx // 오른쪽 (앞에서 -90°)
 s.position=[x,2.42,0];s.yaw=yaw;s.walkDistance=dist+.001;s.held=true;s.panelDrop=0
 s.tool=[x+.46*dx,3.65,.46*dz];s.toolRotation=[0,Math.PI/2,0]
 s.right=[x+.24*dx+.22*rx,3.65,.24*dz+.22*rz];s.left=[x+.24*dx-.22*rx,3.65,.24*dz-.22*rz]
}
// [시작 위치 z, 뒷걸음질 거리] — 고정 카메라 화면 안에 쓰러지도록 장면마다 거리를 맞춘다
const RETREAT={solvent:[.56,.9],silo:[.80,.45],stove:[.85,.5],argon:[-.15,.35],coil:[.95,.22]}
// 넘어진 코일: 작업자 쪽 테두리가 다리 위에 걸려 살짝 들린 채 멈춘다(중심 높이·위치, 기울기)
const COIL_LAND=[0,.34,1.12],COIL_REST=Math.PI/2-.15
export const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
// 조작기를 든 작업자: 2.6초마다 손의 조작기를 잠깐 내려다봤다가 다시 짐을 본다
// 펜던트(손)를 내려다보는 시간: 5.5초마다 한 번, 0.5초에 걸쳐 내려다보고 약 1.6초 보다가 다시 짐을 올려다본다
const glanceAt=w=>{const p=(w+.4)%5.5;return smooth(p/.5)*(1-smooth((p-1.6)/.5))}
const mixv=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k)
export const CASE_KINDS=['lathe','roller','roof','hoist','coil','silo','stove','welder','washer','condensate','co2bank','grating','solvent','filling','argon']
export function caseMotionAt(kind,t){
 if(!CASE_KINDS.includes(kind))throw Error(`Missing case motion: ${kind}`)
 const hit=smooth((t-CASE_HIT)/.35),fall=smooth((t-11.9)/1.35),cycle=Math.sin(Math.min(t,CASE_HIT)*2.6),fine=Math.sin(Math.min(t,CASE_HIT)*5)
 const s={kind,t,hit,fall,position:[0,0,.95],yaw:Math.PI,rotation:[0,Math.PI,0],right:[.18,1.15,.48],left:[-.18,1.15,.48],tool:[0,1.15,.48],toolRotation:[0,0,0],held:true,walkDistance:0,lean:.05,load:[0,1.65,0],loadAngle:0,carZ:0,panelDrop:0,rotor:Math.min(t,CASE_HIT)*4,flow:0,effect:0,stage:t<CASE_HIT?'work':'accident'}
 if(kind==='lathe'){
  const pull=smooth((t-CASE_HIT)/.5),brace=smooth((t-11.5)/.5)
  const strain=Math.sin(Math.max(0,t-12.0)*11)*.03*brace
  // 축이 띠를 감아 당기면 몸이 기계 쪽으로 끌려가 축 위로 고꾸라진다
  s.position=[-.08*pull,-.07*brace,.65-.13*pull];s.lean=.22+.5*pull+strain
  // 사포 띠를 가공물 뒤로 감고 두 끝을 양손으로 쥐어, 구두 닦듯 번갈아 당기며(tug) 천천히 축을 따라 옮겨 간다
  const w=Math.min(t,CASE_HIT),tug=.028*Math.sin(w*6.2)*(1-pull),bob=.006*Math.sin(w*12.4)*(1-pull)
  s.tool=[.11*Math.sin(w*.75+2.6),1.17,0]
  s.lean+=.012*Math.sin(w*6.2)*(1-pull)
  // 회전하는 축 앞면은 아래로 내려가므로, 아래쪽 끝을 쥔 왼손이 띠와 함께 축 밑으로 말려 든다
  const angle=Math.atan2(LATHE_GRIP.lower[2],LATHE_GRIP.lower[1])+1.25*pull,radius=Math.hypot(LATHE_GRIP.lower[1],LATHE_GRIP.lower[2])*(1-pull)+.09*pull
  const lower=[radius*Math.cos(angle)+strain*.3+bob,radius*Math.sin(angle)-tug]
  s.left=[s.tool[0]-.02,1.17+lower[0],lower[1]]
  // 오른손은 위쪽 끝을 놓치고 기계 앞 모서리를 짚어 빠져나오려 버틴다(놓친 끝은 축에 감겨 들어간다)
  const upper=[s.tool[0]+.02,1.17+LATHE_GRIP.upper[1]-bob,LATHE_GRIP.upper[2]+tug]
  const RB=[.15,0,.15];s.right=[upper[0]+RB[0]*brace,upper[1]+RB[1]*brace,upper[2]+RB[2]*brace]
  const wind=smooth((t-11.45)/.4)
  s.strip={upper:[(upper[1]-1.17)*(1-wind)+.07*wind,upper[2]*(1-wind)+.02*wind],lower}
  s.held=true;s.rotor=Math.min(t,12.15)*4;s.wrap=pull
 }
 if(kind==='roller'){
  const feed=smooth((t-9)/2.2),pull=smooth((t-CASE_HIT)/.65),brace=smooth((t-11.65)/.65)
  s.position=[0,-.08*brace,.52-.015*pull];s.lean=.30+.28*pull
  s.tool=[.08*cycle,1.35-.08*feed-.08*pull,.18-.26*feed];s.toolRotation=[-.30*feed-.8*pull,0,0]
  s.right=[s.tool[0]+.13,1.38-.08*feed-.075*pull,.18-.26*feed];s.left=[s.tool[0]-.13,1.38-.08*feed+.05*brace,.18-.26*feed+.25*brace]
  s.held=true;s.rotor=Math.min(t,11.85)*3;s.drawIn=pull
 }
 if(kind==='roof'&&t<0)roofPatrol(s,-1-t)
 else if(kind==='roof'){
  const travel=smooth(t/2)*.25+Math.max(0,Math.min(1,(t-2)/9.2))*.90,air=Math.max(0,t-CASE_HIT)
  const tip=smooth((air-.12)/.7)
  s.position=[-1.35+travel,Math.max(.12*tip,2.42-4.9*air*air),0];s.yaw=Math.PI/2;s.walkDistance=travel;s.panelDrop=Math.min(2.35,4.9*air*air);if(air>0){s.pitch=(Math.PI/2-.08)*tip;s.roll=.18*Math.sin(Math.PI*tip)};s.held=t<CASE_HIT;s.tool=[s.position[0]+.46,3.65,0];s.toolRotation=[0,Math.PI/2,0];s.right=[s.position[0]+.24,3.65,.22];s.left=[s.position[0]+.24,3.65,-.22]
 }
 if(kind==='grating'){
  // 구멍 가장자리(x -.6) 앞(-.8)에 멈춰 선 뒤 오른발을 구멍 위로 내딛어 빠지고(sink),
  // 발판에 남은 왼발이 미끄러지면 자유 낙하(air)해 아래층 바닥에 엎어진다
  const lift=smooth(t/3),slip=smooth((t-9.8)/1.2),foot=footSlipAt(t-CASE_HIT),air=foot.air
  s.position=[-1.05+.25*slip+foot.forward+.18*smooth(air/.5),Math.max(0,2.12-foot.drop-4.9*air*air),.30];s.yaw=Math.PI/2;s.walkWeight=1-smooth((t-10.9)/.3)
  s.lean=.65*(1-lift)+.12*lift;s.crouch=.18*(1-lift)
  const fit=lift*(1-slip),w=Math.min(t,CASE_HIT)
  s.tool=[-1.05+.25*slip+.45+.05*fit*(.5+.5*Math.sin(w*1.7)),2.75+.42*lift+.035*fit*Math.sin(w*2.6),.30+.05*fit*Math.sin(w*1.1)];s.toolRotation=[0,Math.PI/2,0]
  s.right=[s.tool[0]-.2,s.tool[1],s.tool[2]+.25];s.left=[s.tool[0]-.2,s.tool[1],s.tool[2]-.25];s.lean+=.05*fit*Math.sin(w*1.7)
  s.walkDistance=.25*slip;s.pitch=foot.pitch+(Math.PI/2-.32)*smooth((air-.04)/.56);s.panelDrop=0;s.held=t<CASE_HIT
  s.lean*=1-smooth((t-CASE_HIT)/.5)
 }
 if(kind==='hoist'){
  s.position=[.75,0,1.0];s.right=[.65,1.17,.62];s.left=[.55,1.30,.6];s.tool=[.65,1.17,.62];s.load=[.45*smooth(t/8),.50+1.15*smooth(t/5)-Math.min(1.07,4.9*Math.max(0,t-CASE_HIT)**2),.48*smooth((t-7)/4)];s.loadAngle=.05*Math.sin(t*1.1);s.held=t<CASE_HIT
  // 펜던트 버튼을 짧게 끊어 누르며(엄지) 올라가는 짐을 눈으로 따라간다
  {const w=Math.min(t,CASE_HIT),press=.012*Math.max(0,Math.sin(w*3.4));s.right=[.65,1.17-press,.62];s.tool=[.65,1.17-press,.62];s.look=mixv([s.load[0],s.load[1]+.25,s.load[2]],s.tool,glanceAt(w));s.lean=.05+.06*Math.sin(w*.9)}
  // Shoulder recoil, a failed recovery step, then hip/side impact. The body
  // never rotates as a rigid plank from the ankles at the instant of release.
  const recoil=smooth((t-11.32)/.28),buckle=smooth((t-11.52)/.48),land=smooth((t-11.88)/.72),settle=smooth((t-12.60)/.55)
  s.position=[.75+.12*recoil+.18*land,-.24*buckle*(1-land),1+.20*recoil+.55*land+.06*settle]
  s.lean=.05-.12*recoil*(1-land)+.25*buckle*(1-land)
  s.yaw=Math.PI+.25*land;s.pitch=-.20*buckle-(1.30*land);s.roll=.32*land+.08*settle
 }
 if(kind==='coil'){
  // 코일카 앞에서 펜던트 스위치로 이송하던 작업자. 코일이 흔들리다 작업자 쪽(+z)으로 넘어져 대차에서 굴러떨어지고,
  // 뒷걸음치다 뒤로 넘어진 작업자의 다리 위로 덮친다(깔림). 코일 그룹 원점 기준 코일 중심은 (0,.65,0).
  {const w=Math.min(t,CASE_HIT),press=.012*Math.max(0,Math.sin(w*3.1))
  // 펜던트를 짧게 끊어 누르며 이송되는 코일을 지켜본다(고개가 코일을 따라간다)
  s.position=[0,0,.95];s.tool=[-.05,1.13-press,.6];s.right=[-.03,1.13-press,.6];s.left=[-.2,1.22,.6];s.carZ=-.65*smooth(t/10);s.lean=.05+.06*Math.sin(w*.8)}
  const rock=.07*Math.sin(Math.max(0,t-CASE_HIT)*9)*smooth((t-CASE_HIT)/.3)*(1-smooth((t-12.0)/.2))
  const u=Math.max(0,Math.min(1,(t-12.1)/.7)),drop=u*u,bounce=t>12.8?.05*Math.sin((t-12.8)*20)*Math.exp(-(t-12.8)*6):0
  const angle=rock*(1-u)+COIL_REST*Math.min(1,u*1.15)-bounce
  const center=[0,1.48+(COIL_LAND[1]-1.48)*drop,s.carZ+(COIL_LAND[2]-s.carZ)*smooth(u)+bounce*.2]
  s.load=[0,center[1]-.65*Math.cos(angle),center[2]-.65*Math.sin(angle)];s.loadAngle=angle;s.held=t<CASE_HIT;s.look=mixv([.25*Math.sin(Math.min(t,CASE_HIT)*.6),1.5,s.carZ],s.tool,glanceAt(Math.min(t,CASE_HIT)))
 }
 if(kind==='silo'){s.position=[0,0,.80];s.tool=[.08+.08*cycle,1.32,.65];s.right=[s.tool[0],1.27,.65];s.left=[s.tool[0],1.36,.43];s.toolRotation=[.1*cycle,0,0];s.flow=t<CASE_HIT?1:0;s.effect=hit;s.held=t<11.6}
 if(kind==='stove'){
  const approach=smooth((t-3)/.8),lift=smooth((t-4)/.6),move=smooth((t-5)/3),turn=smooth((t-4.6)/.4),face=smooth((t-7.5)/.5),travelYaw=Math.atan2(1.25,.25)
  s.position=[-1.7+.45*approach+1.25*move,0,.60+.25*move];s.walkDistance=.45*approach+Math.hypot(1.25,.25)*move
  s.walkWeight=t>=3&&t<3.8?Math.sin(Math.PI*(t-3)/.8):t>=5&&t<8?Math.sin(Math.PI*(t-5)/3):0
  s.yaw=Math.PI+(travelYaw-Math.PI)*turn*(1-face)
  const fx=Math.sin(s.yaw),fz=Math.cos(s.yaw)
  s.lean=.35*(1-lift);s.tool=[s.position[0]+fx*.35,1.14,s.position[2]+fz*.35]
  if(t<4.6)s.tool=[-1.25,.96,.25].map((v,i)=>v+(s.tool[i]-v)*lift)
  s.right=[s.tool[0]-.09*Math.cos(s.yaw),s.tool[1],s.tool[2]+.09*Math.sin(s.yaw)]
  s.left=[s.tool[0]+.09*Math.cos(s.yaw),s.tool[1]-.02,s.tool[2]-.09*Math.sin(s.yaw)]
  if(t<3.8&&t>=3){s.right=[-1.52,.94,.22].map((v,i)=>v+(s.right[i]-v)*approach);s.left=[-1.91,.94,.22].map((v,i)=>v+(s.left[i]-v)*approach)}
  if(t<3){s.tool=[-1.62+.10*cycle,.907,.20];s.right=[s.tool[0],.94,.22];s.left=[-1.91,.94,.22];s.lean=.35}
  s.toolRotation=[-.9*smooth((t-8)/2.5),s.yaw-Math.PI,0];s.flow=t>9&&t<CASE_HIT?1:0;s.effect=hit;s.held=t<11.7;s.stage=t<3?'sanding':t<8?'carry':'pour'
  if(t>=8){
   const pour=smooth((t-8)/2.5)
   s.lean+=.22*pour;s.tool[1]+=.10*pour;s.tool[2]-=.12*pour
   const rotation=new Euler(...s.toolRotation)
   s.right=new Vector3(.09,.035*pour,.045*pour).applyEuler(rotation).add(new Vector3(...s.tool)).toArray()
   s.left=new Vector3(-.09,-.02-.045*pour,.035*pour).applyEuler(rotation).add(new Vector3(...s.tool)).toArray()
  }
 }

 if(kind==='welder'){const w=Math.min(t,CASE_HIT),run=.07*Math.sin(w*.55),weave=.006*Math.sin(w*9);s.position=[0,0,.94];s.right=[.12+run,1.11+weave,.51];s.left=[-.12-.09*smooth((t-8.8)/2.4),1.04+.08*smooth((t-8.8)/2.4),.49+.13*smooth((t-8.8)/2.4)];s.tool=[.12+run,1.12+weave,.51];s.toolRotation=[0,.3*fine,0];s.lean=.05+.02*Math.sin(w*.55);s.effect=hit;s.held=t<CASE_HIT}
 if(kind==='washer'){s.position=[0,0,.77];s.tool=[.10*cycle,1.19,.64];s.right=[s.tool[0],1.17,.64];s.left=[s.tool[0],1.25,.43];s.toolRotation=[.12*cycle,0,0];s.flow=t<CASE_HIT?1:0;s.effect=hit;s.held=t<12}
 if(kind==='condensate'){
  // 맨홀 덮개 볼트를 렌치로 푼다: 손잡이를 끝까지 당겨 돌리고(0.7) → 렌치를 되돌려 다시 물린다(0.3), 두 번마다 다음 볼트로
  const w=Math.min(t,CASE_HIT),k=w*.85,phase=k-Math.floor(k),swing=phase<.7?smooth(phase/.7):1-smooth((phase-.7)/.3)
  const bolt=[.55,.95,.25][Math.floor(k/2)%3],B=[.21*Math.cos(bolt),.85+.21*Math.sin(bolt),.54]
  const handle=1.15+.55*swing
  s.position=[.06+.03*Math.sin(w*.4),0,.98];s.lean=.25+.05*swing
  s.toolRotation=[0,0,handle+Math.PI/2]
  s.tool=[B[0]-.06*Math.cos(handle+Math.PI),B[1]-.06*Math.sin(handle+Math.PI),B[2]]
  s.right=[B[0]+.15*Math.cos(handle),B[1]+.15*Math.sin(handle),.55]
  // 왼손은 덮개 테두리를 짚어 버티고, 당길 때마다 조금 힘이 들어간다
  s.left=[-.15,1.0+.012*swing,.51-.01*swing]
  s.flow=hit;s.effect=hit;s.held=t<11.7
 }
 if(kind==='co2bank'){
  // 렌치로 호스 커플링을 돌린다: 오른손은 렌치 손잡이 끝(피벗 아래 0.18 m)을 잡고 같이 돌고, 왼손은 커플링을 받친다
  const turn=Math.sin(Math.min(t,11.5)*2.2),a=.4*turn // 사고 직전까지 계속 돌린다
  s.position=[0,0,.62];s.tool=[.12*Math.sin(a),1.5-.12*Math.cos(a),.22];s.toolRotation=[0,0,a]
  s.right=[.185*Math.sin(a),1.5-.185*Math.cos(a),.245];s.left=[.08,1.6,.285]
  s.lean=.05+.035*turn;s.flow=hit;s.effect=hit;s.held=t<11.7
 }
 if(kind==='solvent'){s.position=[0,0,.56];s.tool=[.09*cycle,1.18,.16];s.right=[s.tool[0],1.162,.12];s.left=[-.27,1.132,.16];s.lean=.10;s.effect=hit;s.held=t<11.6}
 if(kind==='filling'){
  const place=smooth(t/2),press=smooth((t-2.2)/.65)*(1-smooth((t-3.2)/.65)),rest=smooth((t-3.8)/1)
  s.position=[-.32*(1-place),0,.74];s.lean=.20*(1-rest)
  s.sideStep=place
  s.container=[-.32*(1-place),1.18+.04*Math.sin(Math.PI*place),.02];s.tool=[0,1.45,.12]
  const right=[s.container[0]+.15,1.20,.16],left=[s.container[0]-.15,1.20,.16]
  s.right=right.map((v,i)=>v+([.48,1.35,.42][i]-v)*press)
  s.left=left
  s.right=s.right.map((v,i)=>v+([.29,.92,.70][i]-v)*rest)
  s.left=s.left.map((v,i)=>v+([-.29,.92,.70][i]-v)*rest)
  // 충전하는 동안 용기와 조작반을 번갈아 보며 확인하고 몸을 조금씩 옮긴다
  {const w=Math.min(t,CASE_HIT),g=rest*smooth(.5+.5*Math.sin(w*.9-4));s.look=[.48*g,1.2+.15*g,.12+.3*g];s.lean+=.02*rest*Math.sin(w*.7)}
  s.controlPress=press;s.relaxed=rest;s.flow=(t>3.2&&t<7.6)||t>=CASE_HIT?1:0;s.effect=hit;s.held=false
 }
 if(kind==='argon'){
  // 배관 안으로 1.45 m 걸어 들어가(받침틀 앞까지) 내시경을 좌우·위아래로 비추며 검사한다
  const enter=smooth((t-2)/6),z=1.3-enter*1.45,scan=smooth((t-7.6)/.8)
  const sx=.14*Math.sin(Math.min(t,11.2)*1.3)*scan,sy=.10*Math.sin(Math.min(t,11.2)*.9+1)*scan
  s.position=[0,0,z];s.lean=.18+.12*enter;s.walkDistance=enter*1.45;s.walkWeight=1-smooth((t-7.7)/.5)
  s.tool=[.05+sx,1.25+sy,z-.42];s.right=[.08+sx,1.22+sy,z-.40];s.left=[-.12+sx*.6,1.2+sy*.6,z-.36]
  s.toolRotation=[.25*sy,-.6*sx,0];s.effect=hit;s.held=t<11.5
 }
 const recoil=['silo','stove','solvent','filling','condensate'],shock=['welder','washer'],gas=['argon','co2bank']
 if(recoil.includes(kind)||shock.includes(kind)||gas.includes(kind)){
  const delayed=shock.includes(kind)?smooth((t-12)/1.25):gas.includes(kind)?smooth((t-12)/1.4):fall
  const tremor=shock.includes(kind)&&t>=CASE_HIT&&t<12?Math.sin((t-CASE_HIT)*25)*.012:0
  s.position[2]+=.75*delayed;s.position[1]-=.18*delayed;s.rotation[0]=(Math.PI/2)*delayed;s.rotation[2]=tremor;s.lean*=1-delayed
 }
 // 뒷걸음질 치다가 다리가 꺾이며 뒤로 넘어짐 (용제·분말 사일로·목재 연마실 난로)
 if(RETREAT[kind]!==undefined&&t>=CASE_HIT){
  const retreat=smooth((t-11.45)/.95),buckle=smooth((t-12.35)/.35),land=smooth((t-12.60)/.72)
  s.position=[s.position[0]*(kind==='stove'?1:0),-.16*buckle*(1-land),RETREAT[kind][0]+RETREAT[kind][1]*retreat+(kind==='coil'?.06:.3)*land]
  s.walkDistance=RETREAT[kind][1]*retreat;s.backStepWeight=smooth((t-11.45)/.18)*(1-smooth((t-12.35)/.30))
  s.backward=true;s.walkWeight=undefined;s.yaw=Math.PI;s.pitch=-.18*buckle-1.37*land
  s.rotation[0]=0;s.rotation[2]=0;s.lean=.10*(1-retreat)-.08*buckle*(1-land)
 }
 s.rotation[1]=s.yaw
 if(s.pitch!==undefined)s.rotation=new Euler(s.pitch,s.yaw,s.roll??0,'YXZ').reorder('XYZ').toArray().slice(0,3)
 return s
}
// 난로 장면에서 떨어진 신너 통이 눕는 자리(기기 좌표). 쏟아진 신너 웅덩이도 여기서 퍼진다
export const STOVE_CAN_LAND=[.15,0,.8]
export function toolRelease(kind){return ({lathe:Infinity,roller:Infinity,silo:11.6,stove:11.7,washer:12,condensate:11.7,co2bank:11.7,solvent:11.6,argon:11.5,filling:Infinity})[kind]??CASE_HIT}
const ARMS_UP=['grating','roof']
const ARM_CHAIN=['Left','Right'].flatMap(side=>['Shoulder','Arm','ForeArm','Hand'].map(n=>side+n)),_rest=new Quaternion(),_offset=new Quaternion(),_euler=new Euler()
export function applyCaseWorker(bones,frame,root,kind,t){
 const s=caseMotionAt(kind,t)
 const armBase=ARM_CHAIN.filter(n=>bones[n]).map(n=>[n,bones[n].quaternion.clone()])
 if(kind==='filling'&&s.sideStep>0&&s.sideStep<1){
  root.updateWorldMatrix(true,true)
  const targets=['Right','Left'].map((side,index)=>{
   const foot=bones[side+'Foot'],progress=Math.max(0,Math.min(1,s.sideStep*2-index))
   const target=frame.worldToLocal(foot.getWorldPosition(new Vector3()))
   target.x+=.32*(smooth(progress)-s.sideStep)
   target.y+=.055*Math.sin(Math.PI*progress)
   return {side,target:frame.localToWorld(target),rotation:foot.getWorldQuaternion(new Quaternion())}
  })
  bones.Hips.position.y-=.035*Math.sin(Math.PI*s.sideStep)/bones.Hips.parent.getWorldScale(new Vector3()).y
  root.updateWorldMatrix(true,true)
  for(const {side,target,rotation}of targets){
   pinFoot(bones,side,target,new Vector3(0,0,-1).transformDirection(frame.matrixWorld))
   const foot=bones[side+'Foot']
   foot.quaternion.copy(foot.parent.getWorldQuaternion(new Quaternion()).invert().multiply(rotation))
   foot.updateWorldMatrix(false,true)
  }
 }
 if(s.crouch){bones.Hips.position.y-=s.crouch;for(const side of ['Left','Right']){bones[`${side}UpLeg`]?.rotateX(-.65*(s.crouch/.18));bones[`${side}Leg`]?.rotateX(1.3*(s.crouch/.18))}}
 bones.Spine?.rotateX(s.lean)
 if(kind==='grating')applyFootSlip(bones,t-CASE_HIT,root.parent,{x:-.8,y:2.12})
 const retreatFall=RETREAT[kind]!==undefined,fallStart=retreatFall?12.35:kind==='grating'?CASE_HIT+SLIP.sink:CASE_HIT,settleStart=kind==='grating'?CASE_HIT+SLIP.sink+.58:kind==='roof'?11.95:retreatFall?13.15:['argon','co2bank'].includes(kind)?13.0:12.7
 // 감전(welder·washer: 몸이 굳음)과 끼임(lathe·roller)을 뺀 모든 사고는 관절이 풀리며 넘어진다
 const articulatedFall=(['grating','hoist','roof','filling','condensate','argon','co2bank'].includes(kind)||retreatFall)&&t>=fallStart
 if(articulatedFall){
  const air=smooth((t-fallStart)/.35),settle=smooth((t-settleStart)/.65)
  if(kind!=='grating'){ // grating 다리는 footSlip이 한 발씩 따로 움직인다
  bones.LeftUpLeg?.rotateX(-.58*air*(1-settle));bones.RightUpLeg?.rotateX(-.32*air*(1-settle))
  bones.LeftLeg?.rotateX(air*(1.12-.98*settle));bones.RightLeg?.rotateX(air*(.74-.65*settle))
  }
  bones.Spine1?.rotateZ(.09*air*(1-settle));bones.Head?.rotateY(.5*settle)
  if(kind==='hoist'||retreatFall){
   bones.LeftUpLeg?.rotateX(-.18*settle);bones.RightUpLeg?.rotateX(-.38*settle)
   bones.LeftLeg?.rotateX(.36*settle);bones.RightLeg?.rotateX(.58*settle)
   bones.Spine2?.rotateY(-.13*air*(1-settle))
  }
 }else if(t>CASE_HIT&&!retreatFall&&kind!=='grating'){const p=smooth((t-CASE_HIT)/.7);bones.LeftUpLeg?.rotateX(-.25*p);bones.RightUpLeg?.rotateX(-.3*p);bones.LeftLeg?.rotateX(.5*p);bones.RightLeg?.rotateX(.55*p)}
 root.updateWorldMatrix(true,true)
 if(s.held||['lathe','roller','filling'].includes(kind)&&t<CASE_HIT+.4){
  lookAtWorkTarget(bones,frame.localToWorld(new Vector3(...(s.look??s.tool))))
  if(kind==='co2bank'){
   const rotation=frame.getWorldQuaternion(new Quaternion()),toolRotation=new Euler(...s.toolRotation)
   gripTool(bones,'Right',frame.localToWorld(new Vector3(...s.right)),new Vector3(0,1,0).applyEuler(toolRotation).applyQuaternion(rotation),new Vector3(-1,0,0).applyEuler(toolRotation).applyQuaternion(rotation),false,1.6)
   gripTool(bones,'Left',frame.localToWorld(new Vector3(...s.left)),new Vector3(.2,1,-.2).normalize().applyQuaternion(rotation),new Vector3(1,0,0).applyQuaternion(rotation),false,1.6)
  }else if(kind==='solvent'){
   // 걸레로 닦기: 주먹을 쥐지 않고 손바닥을 펴서 걸레 위에 얹고 누른다(손가락은 모아서 앞으로, 살짝만 굽힘)
   for(const [side,target]of [['Right',s.right],['Left',s.left]])wipePalm(bones,side,frame,target)
  }else for(const [side,target]of [['Right',s.right],['Left',s.left]])anatomicalPalm(bones,side,frame.localToWorld(new Vector3(...target)),root,kind==='roller'?frame.localToWorld(new Vector3(side==='Right'?.36:-.36,1.47,.37)):undefined)
  if(kind==='filling'){
   const rest=(s.relaxed??0)*(1-smooth((t-CASE_HIT)/.3))
   for(const [name,neutral]of armBase)bones[name].quaternion.slerp(neutral,rest)
   curlFingers(bones,'Left',s.relaxed>.5?'relaxed':'open');curlFingers(bones,'Right',s.relaxed>.5?'relaxed':s.controlPress>.1?'point':'open')
   root.updateWorldMatrix(true,true)
  }
 }else if(t>=CASE_HIT){
  const release=kind==='filling'?11.6:toolRelease(kind)
  const blend=smooth((t-release)/.55)
  const work=caseMotionAt(kind,Math.min(t,release-.001))
  for(const [side,sign,target]of [['Right',-1,work.right],['Left',1,work.left]]){
   {
    const pos=root.position.clone(),rotation=root.quaternion.clone()
    root.position.set(...work.position);root.rotation.set(...work.rotation);root.updateWorldMatrix(true,true)
    if(kind==='co2bank'){
     const rotation=frame.getWorldQuaternion(new Quaternion()),toolRotation=new Euler(...work.toolRotation)
     const forward=side==='Right'?new Vector3(0,1,0).applyEuler(toolRotation):new Vector3(.2,1,-.2).normalize()
     const fingers=side==='Right'?new Vector3(-1,0,0).applyEuler(toolRotation):new Vector3(1,0,0)
     gripTool(bones,side,frame.localToWorld(new Vector3(...target)),forward.applyQuaternion(rotation),fingers.applyQuaternion(rotation),false,1.6)
    }else if(kind==='solvent')wipePalm(bones,side,frame,target)
    else anatomicalPalm(bones,side,frame.localToWorld(new Vector3(...target)),root)
    root.position.copy(pos);root.quaternion.copy(rotation);root.updateWorldMatrix(true,true)
   }
   const chain=['Arm','ForeArm','Hand'].map(name=>bones[side+name]),prior=chain.map(b=>b.quaternion.clone())
   const settle=articulatedFall?smooth((t-settleStart)/.65):0
   const flail=articulatedFall?Math.sin(Math.min(1,Math.max(0,(t-(retreatFall?fallStart:release))/.8))*Math.PI):0
   // 높은 곳에서 떨어지는 사고(분쇄선별기 발판·지붕)는 떨어지는 동안과 엎어진 뒤에도 팔을 머리 위로 든다
   const protective=ARMS_UP.includes(kind)
    ?new Vector3(sign*(.26+.12*flail+.04*settle),1.55+.15*settle,.32-.1*settle)
    :(kind==='hoist'||retreatFall)
    ?new Vector3(sign*(.28+.14*flail+.06*settle),1.4-(side==='Left'?.40:.36)*settle,.30+.10*flail-.22*settle)
    :new Vector3(sign*(.24+.16*flail+.10*settle),1.4-.38*settle+(side==='Left'?.08*flail:-.10*flail),.30+.12*flail-.22*settle)
   reachHand(bones,side,root.localToWorld(protective),1,root.localToWorld(new Vector3(sign*.8,1.2,-.35)))
   bones[`${side}Hand`].quaternion.identity();curlFingers(bones,side,'open')
   chain.forEach((b,i)=>b.quaternion.copy(prior[i].slerp(b.quaternion,blend)))
   root.updateWorldMatrix(true,true)
  }
 }
 // 바닥에 누운 뒤에는 팔을 든 채 굳어 있지 않고 몸 옆으로 힘없이 내려놓는다
if(articulatedFall&&!ARMS_UP.includes(kind)){
  const w=smooth((t-settleStart)/.65)
  if(w>0)for(const [n,q0]of armBase){_rest.copy(q0);if(PRONE[n])_rest.multiply(_offset.setFromEuler(_euler.set(...PRONE[n])));bones[n].quaternion.slerp(_rest,w)}
  if(w>0)root.updateWorldMatrix(true,true)
 }
 return s
}
export function updateCaseMachine(model,kind,t){
 const s=caseMotionAt(kind,t),p=model.userData.parts
 if(p.tool){
  const released=Math.max(0,t-toolRelease(kind)),at=caseMotionAt(kind,Math.min(t,toolRelease(kind)))
  const radius=kind==='roof'?.26:kind==='solvent'?.012:.10
  // 놓친 공구는 떨어지면서 조금 밀려 나가다 바닥 마찰로 곧 멈춘다(계속 미끄러지지 않음)
  const slide=1-Math.exp(-2.2*released)
  p.tool.position.set(at.tool[0]+.34*slide,Math.max(radius,at.tool[1]-.5*9.8*released*released),at.tool[2]-.4*slide)
  p.tool.rotation.set(at.toolRotation[0]+Math.min(released,1)*2,at.toolRotation[1],at.toolRotation[2]+Math.min(released,1)*1.6)
  // 걸레는 천이라 뒤집혀 서지 않고 펄럭이며 바닥에 납작하게 내려앉는다
  if(kind==='solvent'&&released>0)p.tool.rotation.set(.5*Math.sin(Math.min(released,.6)*5)*(1-Math.min(1,released/.6)),.8*Math.min(released,1),0)
  // 난로: 놓친 신너 통은 난로를 지나치지 않고 작업자 발 앞으로 떨어져 주둥이가 작업자 쪽을 향한 채 옆으로 눕는다
  if(kind==='stove'&&released>0){const u=Math.min(1,released/.42),land=smooth((released-.42)/.25)
   p.tool.position.set(at.tool[0]+STOVE_CAN_LAND[0]*u,Math.max(.065,at.tool[1]-4.9*released*released),at.tool[2]+(STOVE_CAN_LAND[2]-at.tool[2])*u)
   p.tool.rotation.set(at.toolRotation[0]+(Math.PI/2-at.toolRotation[0])*Math.min(1,u*1.1),0,.35*land)}
  if(released>0&&['roof','grating'].includes(kind)){
   const settle=smooth((released-.85)/.45),travel=Math.min(released,1.3)
   p.tool.rotation.x*=1-settle;p.tool.rotation.z*=1-settle
   const half=kind==='roof'?[.86,.03,.25]:[.42,.07,.27]
   const clearance=half.reduce((sum,h,i)=>{const axis=new Vector3();axis.setComponent(i,h);return sum+Math.abs(axis.applyEuler(p.tool.rotation).y)},0)
   p.tool.position.set(at.tool[0]+travel*.75,Math.max(clearance,at.tool[1]-4.9*released*released),at.tool[2]-Math.min(.8,travel*.9))
  }
  p.tool.visible=kind!=='stove'||t>=3
  if(kind==='stove'&&t<3){p.tool.position.set(-1.25,.96,.25);p.tool.rotation.set(0,0,0);p.tool.visible=true}
 }
 if(p.service_hose&&p.service_hose.userData.time!==t){
  p.tool.updateMatrix();const end=new Vector3(0,kind==='washer'?-.08:-.055,kind==='washer'?.06:0).applyMatrix4(p.tool.matrix).toArray()
  const start=kind==='washer'?[1.08,.45,.6]:[-.12,1,.455]
  const points=kind==='washer'?[start,[.88,.10,.85],[.62,.025,1.1],[.20,.025,1.18],[end[0],Math.max(.08,end[1]*.55),end[2]+.13],end]:[start,[-.12,1.06,.56],[-.15,1.0,.70],[-.32,.72,.78],[-.45,.025,1.14],[-.18,.025,1.3],[end[0]-.04,.55,Math.max(.78,end[2]+.3)],[end[0],end[1]-.1,Math.max(.68,end[2]+.16)],end]
  p.service_hose.geometry.dispose();p.service_hose.geometry=cableGeometry(points);p.service_hose.userData.time=t
 }
 if(p.sanding){p.sanding.visible=true;p.sanding.position.set(...caseMotionAt('stove',Math.min(t,2.999)).tool)}
 if(p.wrapped_strip){p.wrapped_strip.visible=s.wrap>0;p.wrapped_strip.position.set(s.tool[0],1.17,0);p.wrapped_strip.rotation.x=-s.wrap*4;p.wrapped_strip.scale.x=Math.max(.01,s.wrap)}
 if(kind==='lathe'&&s.strip){p.tool.rotation.set(0,0,0);p.tool.getObjectByName('sand_strip')?.userData.update(s.strip.upper,s.strip.lower)}
 if(kind==='solvent')p.tool.getObjectByName('wipe_cloth')?.userData.update(t,t<toolRelease(kind)?1:0)
 if(kind==='roller'){p.tool.scale.z=1-.5*s.drawIn;p.tool.getObjectByName('rag')?.userData.update(t,s.drawIn)}
 if(kind==='lathe'&&p.rotor){p.rotor.rotation.x=s.rotor;p.rotor.position.set(0,1.17*(1-Math.cos(s.rotor)), -1.17*Math.sin(s.rotor))}
 if(kind==='roller')for(const [name,z,sign]of [['rotor',.12,1],['rotor2',-.28,-1]]){const a=sign*s.rotor;p[name].rotation.x=a;p[name].position.set(0,1.12-1.12*Math.cos(a)+z*Math.sin(a),z-1.12*Math.sin(a)-z*Math.cos(a))}
 if(p.load){p.load.position.set(...s.load);p.load.rotation.set(kind==='coil'?s.loadAngle:0,0,kind==='hoist'?s.loadAngle:0)}
 if(p.car)p.car.position.z=s.carZ
 if(p.slings){const stretch=(3-s.load[1])/1.3;p.slings.position.set(s.load[0],3*(1-stretch),s.load[2]);p.slings.scale.y=stretch;p.slings.visible=t<CASE_HIT}
 if(p.container&&s.container)p.container.position.set(...s.container)
 if(p.panel){p.panel.visible=kind!=='grating';p.panel.position.y=-s.panelDrop;p.panel.rotation.z=kind==='roof'?.35*s.hit*(1-smooth((t-11.5)/.38)):0;p.panel.rotation.x=kind==='roof'?-Math.atan(.14)*smooth((t-11.5)/.38):0;p.panel.position.x=kind==='grating'?s.panelDrop:0}
 if(p.lid&&kind==='condensate'){p.lid.position.z=.48+.18*s.hit;p.lid.rotation.y=.6*s.hit}
 if(p.hose&&kind==='co2bank')p.hose.rotation.x=.14*s.hit
 return s
}
