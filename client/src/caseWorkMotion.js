import {Vector3,Euler} from 'three'
import {gripTool,curlFingers} from './handGrip.js'
import {reachHand} from './carryMotion.js'
import {lookAtWorkTarget} from './workerPose.js'
import {cableGeometry} from './caseMachines.js'
import {anatomicalPalm} from './anatomicalArm.js'
export const CASE_HIT=11.2
export function caseWorkTime(kind,time){
 if(kind==='filling')return Math.min(time,8)
 if(kind==='grating'){const phase=time%12;return phase<=6?phase:12-phase}
 return time%7
}
export const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
export const CASE_KINDS=['lathe','roller','roof','hoist','coil','silo','stove','welder','washer','condensate','co2bank','grating','solvent','filling','argon']
export function caseMotionAt(kind,t){
 if(!CASE_KINDS.includes(kind))throw Error(`Missing case motion: ${kind}`)
 const hit=smooth((t-CASE_HIT)/.35),fall=smooth((t-11.9)/1.35),cycle=Math.sin(Math.min(t,9)*2.6),fine=Math.sin(Math.min(t,9)*5)
 const s={kind,t,hit,fall,position:[0,0,.95],yaw:Math.PI,rotation:[0,Math.PI,0],right:[.18,1.15,.48],left:[-.18,1.15,.48],tool:[0,1.15,.48],toolRotation:[0,0,0],held:true,walkDistance:0,lean:.05,load:[0,1.65,0],loadAngle:0,carZ:0,panelDrop:0,rotor:Math.min(t,CASE_HIT)*4,flow:0,effect:0,stage:t<CASE_HIT?'work':'accident'}
 if(kind==='lathe'){
  const pull=smooth((t-CASE_HIT)/.55),brace=smooth((t-11.55)/.55)
  const strain=Math.sin(Math.max(0,t-12.1)*11)*.025*brace
  s.position=[-.10*pull,-.09*brace,.65-.08*pull];s.lean=.22+.38*pull+strain
  s.tool=[.12*cycle,1.245,.035]
  // The caught hand follows the shaft surface, then stays pinned while the free hand braces.
  const angle=1.65*pull
  s.right=[s.tool[0]+.15,1.17+.09*Math.cos(angle),.09*Math.sin(angle)+.065*(1-pull)]
  s.left=[s.tool[0]-.15-.12*brace,1.26-.20*brace,.065+.27*brace]
  s.held=true;s.rotor=Math.min(t,12.15)*4;s.wrap=pull
 }
 if(kind==='roller'){
  const feed=smooth((t-9)/2.2),pull=smooth((t-CASE_HIT)/.65),brace=smooth((t-11.65)/.65)
  s.position=[0,-.08*brace,.52-.015*pull];s.lean=.30+.28*pull
  s.tool=[.08*cycle,1.35-.08*feed-.08*pull,.18-.26*feed];s.toolRotation=[-.30*feed-.8*pull,0,0]
  s.right=[s.tool[0]+.13,1.38-.08*feed-.075*pull,.18-.26*feed];s.left=[s.tool[0]-.13,1.38-.08*feed+.05*brace,.18-.26*feed+.25*brace]
  s.held=true;s.rotor=Math.min(t,11.85)*3;s.drawIn=pull
 }
 if(kind==='roof'){
  const travel=smooth(t/2)*.25+Math.max(0,Math.min(1,(t-2)/9.2))*.90,air=Math.max(0,t-CASE_HIT)
  s.position=[-1.35+travel,Math.max(0,2.42-4.9*air*air),0];s.yaw=Math.PI/2;s.walkDistance=travel;s.panelDrop=Math.min(2.35,4.9*air*air);s.rotation[2]=-Math.PI/2*smooth((air-.55)/.75);s.held=t<CASE_HIT;s.tool=[s.position[0]+.46,3.65,0];s.toolRotation=[0,Math.PI/2,0];s.right=[s.position[0]+.24,3.65,.22];s.left=[s.position[0]+.24,3.65,-.22]
 }
 if(kind==='grating'){
  const lift=smooth(t/3),slip=smooth((t-10)/1.2),air=Math.max(0,t-CASE_HIT)
  s.position=[-1.05+.85*slip,Math.max(0,2.12-4.9*air*air),.30];s.yaw=Math.PI/2
  s.lean=.65*(1-lift)+.12*lift;s.crouch=.18*(1-lift)
  s.tool=[s.position[0]+.45,2.75+.42*lift,.30];s.toolRotation=[0,Math.PI/2,0]
  s.right=[s.position[0]+.25,s.tool[1],.55];s.left=[s.position[0]+.25,s.tool[1],.05]
  s.walkDistance=.85*slip;s.pitch=Math.PI/2*smooth((air-.30)/.80);s.position[0]+=.12*smooth(air/.8);s.panelDrop=0;s.held=t<CASE_HIT
  s.lean*=1-smooth(air/.6)
 }
 if(kind==='hoist'){
  s.position=[.75,0,1.0];s.right=[.65,1.17,.62];s.left=[.55,1.30,.6];s.tool=[.65,1.17,.62];s.load=[.45*smooth(t/8),.50+1.15*smooth(t/5)-Math.min(1.07,4.9*Math.max(0,t-CASE_HIT)**2),.48*smooth((t-7)/4)];s.loadAngle=.05*Math.sin(t*1.1);s.held=t<CASE_HIT
  // Shoulder recoil, a failed recovery step, then hip/side impact. The body
  // never rotates as a rigid plank from the ankles at the instant of release.
  const recoil=smooth((t-11.32)/.28),buckle=smooth((t-11.52)/.48),land=smooth((t-11.88)/.72),settle=smooth((t-12.60)/.55)
  s.position=[.75+.12*recoil+.18*land,-.24*buckle*(1-land),1+.20*recoil+.55*land+.06*settle]
  s.lean=.05-.12*recoil*(1-land)+.25*buckle*(1-land)
  s.yaw=Math.PI+.25*land;s.pitch=-.20*buckle-(1.30*land);s.roll=.32*land+.08*settle
 }
 if(kind==='coil'){
  s.position=[.90,0,1.12];s.tool=[.85,1.13,.72];s.right=[.87,1.13,.72];s.left=[.70,1.22,.72];s.carZ=-.65*smooth(t/10);const tip=smooth((t-CASE_HIT)/.9);s.load=[0,.83-.60*tip,s.carZ];s.loadAngle=Math.PI/2*tip;s.position[0]+=.8*fall;s.position[2]+=.4*fall;s.position[1]-=.25*fall;s.rotation[2]=-Math.PI/2*fall;s.held=t<CASE_HIT
 }
 if(kind==='silo'){s.position=[0,0,.80];s.tool=[.08+.08*cycle,1.32,.65];s.right=[s.tool[0],1.27,.65];s.left=[s.tool[0],1.36,.43];s.toolRotation=[.1*cycle,0,0];s.flow=t<CASE_HIT?1:0;s.effect=hit;s.held=t<11.6}
 if(kind==='stove'){
  const approach=smooth((t-3)/.8),lift=smooth((t-4)/.6),move=smooth((t-5)/3),turn=smooth((t-4.6)/.4),face=smooth((t-7.5)/.5),travelYaw=Math.atan2(1.25,.25)
  s.position=[-1.7+.45*approach+1.25*move,0,.60+.25*move];s.walkDistance=.45*approach+Math.hypot(1.25,.25)*move
  s.yaw=Math.PI+(travelYaw-Math.PI)*turn*(1-face)
  const fx=Math.sin(s.yaw),fz=Math.cos(s.yaw)
  s.lean=.35*(1-lift);s.tool=[s.position[0]+fx*.35,1.14,s.position[2]+fz*.35]
  if(t<4.6)s.tool=[-1.25,.96,.25].map((v,i)=>v+(s.tool[i]-v)*lift)
  s.right=[s.tool[0]-.09*Math.cos(s.yaw),s.tool[1],s.tool[2]+.09*Math.sin(s.yaw)]
  s.left=[s.tool[0]+.09*Math.cos(s.yaw),s.tool[1]-.02,s.tool[2]-.09*Math.sin(s.yaw)]
  if(t<3.8&&t>=3){s.right=[-1.52,.94,.22].map((v,i)=>v+(s.right[i]-v)*approach);s.left=[-1.91,.94,.22].map((v,i)=>v+(s.left[i]-v)*approach)}
  if(t<3){s.tool=[-1.62+.10*cycle,.907,.20];s.right=[s.tool[0],.94,.22];s.left=[-1.91,.94,.22];s.lean=.35}
  s.toolRotation=[-.9*smooth((t-8)/2.5),s.yaw-Math.PI,0];s.flow=t>9&&t<CASE_HIT?1:0;s.effect=hit;s.held=t<11.7;s.stage=t<3?'sanding':t<8?'carry':'pour'
 }

 if(kind==='welder'){s.position=[0,0,.94];s.right=[.12,1.11,.51];s.left=[-.12-.09*smooth((t-8.8)/2.4),1.04+.08*smooth((t-8.8)/2.4),.49+.13*smooth((t-8.8)/2.4)];s.tool=[.12,1.12,.51];s.toolRotation=[0,.3*fine,0];s.effect=hit;s.held=t<CASE_HIT}
 if(kind==='washer'){s.position=[0,0,.77];s.tool=[.10*cycle,1.19,.64];s.right=[s.tool[0],1.17,.64];s.left=[s.tool[0],1.25,.43];s.toolRotation=[.12*cycle,0,0];s.flow=t<CASE_HIT?1:0;s.effect=hit;s.held=t<12}
 if(kind==='condensate'){s.position=[0,0,.98];s.lean=.25;s.tool=[.12,.98,.54];s.toolRotation=[0,0,.25*cycle];s.right=[.12,1.0,.54];s.left=[-.13,1.02,.51];s.flow=hit;s.effect=hit;s.held=t<11.7}
 if(kind==='co2bank'){s.position=[0,0,.48];s.tool=[.08,1.55,.06];s.toolRotation=[0,0,.2*cycle];s.right=[.08,1.46,.06];s.left=[-.09,1.55,.06];s.flow=hit;s.effect=hit;s.held=t<11.7}
 if(kind==='solvent'){s.position=[0,0,.68];s.tool=[.12*cycle,1.20,.30];s.right=[s.tool[0],1.20,.30];s.left=[-.22,1.2,.3];s.lean=.10;s.effect=hit;s.held=t<11.6}
 if(kind==='filling'){
  const place=smooth(t/2),press=smooth((t-2.2)/.65)*(1-smooth((t-3.2)/.65)),rest=smooth((t-3.8)/1)
  s.position=[-.32*(1-place),0,.74];s.lean=.20*(1-rest)
  s.container=[-.32*(1-place),1.18+.04*Math.sin(Math.PI*place),.02];s.tool=[0,1.45,.12]
  const right=[s.container[0]+.15,1.20,.16],left=[s.container[0]-.15,1.20,.16]
  s.right=right.map((v,i)=>v+([.48,1.35,.42][i]-v)*press)
  s.left=left
  s.right=s.right.map((v,i)=>v+([.29,.92,.70][i]-v)*rest)
  s.left=s.left.map((v,i)=>v+([-.29,.92,.70][i]-v)*rest)
  s.controlPress=press;s.relaxed=rest;s.flow=t>3.2?1:0;s.effect=hit;s.held=false
 }
 if(kind==='argon'){const enter=smooth((t-2)/6);s.position=[0,0,1.3-enter*.85];s.lean=.4*enter;s.tool=[.1,1.2,.95-enter*.85];s.right=[.1,1.2,.95-enter*.85];s.left=[-.18,1.2,.95-enter*.85];s.walkDistance=enter*.85;s.effect=hit;s.held=t<11.8}
 const recoil=['silo','stove','solvent','filling','condensate'],shock=['welder','washer'],gas=['argon','co2bank']
 if(recoil.includes(kind)||shock.includes(kind)||gas.includes(kind)){
  const delayed=shock.includes(kind)?smooth((t-12)/1.25):gas.includes(kind)?smooth((t-12)/1.4):fall
  const tremor=shock.includes(kind)&&t>=CASE_HIT&&t<12?Math.sin((t-CASE_HIT)*25)*.012:0
  s.position[2]+=.75*delayed;s.position[1]-=.18*delayed;s.rotation[0]=(Math.PI/2)*delayed;s.rotation[2]=tremor;s.lean*=1-delayed
 }
 if(kind==='stove'&&t>=CASE_HIT){
  const retreat=smooth((t-CASE_HIT)/.75),kneel=smooth((t-11.65)/.65),land=smooth((t-12.15)/.85)
  s.position[2]= (kind==='stove'?.85:.68)+.62*retreat+.22*land
  s.position[1]=-.32*kneel*(1-land)
  s.yaw=Math.PI*(1-smooth((t-11.85)/.9));s.pitch=.30*kneel+(Math.PI/2-.30)*land
  s.rotation[0]=0;s.rotation[2]=0;s.lean=.20*kneel*(1-land)
 }
 if(kind==='solvent'&&t>=CASE_HIT){
  const retreat=smooth((t-11.45)/.95),buckle=smooth((t-12.35)/.35),land=smooth((t-12.60)/.72)
  s.position=[0,-.16*buckle*(1-land),.68+.78*retreat+.35*land]
  s.walkDistance=.78*retreat;s.backStepWeight=smooth((t-11.45)/.18)*(1-smooth((t-12.35)/.30))
  s.backward=true;s.yaw=Math.PI;s.pitch=-.18*buckle-1.37*land
  s.rotation[0]=0;s.rotation[2]=0;s.lean=.10*(1-retreat)-.08*buckle*(1-land)
 }
 s.rotation[1]=s.yaw
 if(s.pitch!==undefined)s.rotation=new Euler(s.pitch,s.yaw,s.roll??0,'YXZ').reorder('XYZ').toArray().slice(0,3)
 return s
}
export function toolRelease(kind){return ({lathe:Infinity,roller:Infinity,silo:11.6,stove:11.7,washer:12,condensate:11.7,co2bank:11.7,solvent:11.6,argon:11.8,filling:Infinity})[kind]??CASE_HIT}
export function applyCaseWorker(bones,frame,root,kind,t){
 const s=caseMotionAt(kind,t)
 if(s.crouch){bones.Hips.position.y-=s.crouch;for(const side of ['Left','Right']){bones[`${side}UpLeg`]?.rotateX(-.65*(s.crouch/.18));bones[`${side}Leg`]?.rotateX(1.3*(s.crouch/.18))}}
 bones.Spine?.rotateX(s.lean)
 const fallStart=kind==='solvent'?12.35:CASE_HIT,settleStart=kind==='grating'?12.05:kind==='solvent'?13.15:12.7
 const articulatedFall=['grating','solvent','stove','hoist'].includes(kind)&&t>=fallStart
 if(articulatedFall){
  const air=smooth((t-fallStart)/.35),settle=smooth((t-settleStart)/.65)
  bones.LeftUpLeg?.rotateX(-.58*air*(1-settle));bones.RightUpLeg?.rotateX(-.32*air*(1-settle))
  bones.LeftLeg?.rotateX(air*(1.12-.98*settle));bones.RightLeg?.rotateX(air*(.74-.65*settle))
  bones.Spine1?.rotateZ(.09*air*(1-settle));bones.Head?.rotateY(.5*settle)
  if(['hoist','solvent'].includes(kind)){
   bones.LeftUpLeg?.rotateX(-.18*settle);bones.RightUpLeg?.rotateX(-.38*settle)
   bones.LeftLeg?.rotateX(.36*settle);bones.RightLeg?.rotateX(.58*settle)
   bones.Spine2?.rotateY(-.13*air*(1-settle))
  }
 }else if(t>CASE_HIT&&kind!=='solvent'){const p=smooth((t-CASE_HIT)/.7);bones.LeftUpLeg?.rotateX(-.25*p);bones.RightUpLeg?.rotateX(-.3*p);bones.LeftLeg?.rotateX(.5*p);bones.RightLeg?.rotateX(.55*p)}
 root.updateWorldMatrix(true,true)
 if(s.held||['lathe','roller','filling'].includes(kind)&&t<CASE_HIT+.4){
  lookAtWorkTarget(bones,frame.localToWorld(new Vector3(...s.tool)))
  for(const [side,target]of [['Right',s.right],['Left',s.left]])anatomicalPalm(bones,side,frame.localToWorld(new Vector3(...target)),root,kind==='roller'?frame.localToWorld(new Vector3(side==='Right'?.36:-.36,1.47,.37)):undefined)
  if(kind==='filling'){curlFingers(bones,'Left','open');curlFingers(bones,'Right',s.controlPress>.1?'point':'open')}
 }else if(t>=CASE_HIT){
  const release=kind==='filling'?11.6:toolRelease(kind)
  const blend=smooth((t-release)/.55)
  const work=caseMotionAt(kind,Math.min(t,release-.001))
  for(const [side,sign,target]of [['Right',-1,work.right],['Left',1,work.left]]){
   {
    const pos=root.position.clone(),rotation=root.quaternion.clone()
    root.position.set(...work.position);root.rotation.set(...work.rotation);root.updateWorldMatrix(true,true)
    anatomicalPalm(bones,side,frame.localToWorld(new Vector3(...target)),root)
    root.position.copy(pos);root.quaternion.copy(rotation);root.updateWorldMatrix(true,true)
   }
   const chain=['Arm','ForeArm','Hand'].map(name=>bones[side+name]),prior=chain.map(b=>b.quaternion.clone())
   const settle=articulatedFall?smooth((t-settleStart)/.65):0
   const flail=articulatedFall?Math.sin(Math.min(1,Math.max(0,(t-(kind==='solvent'?fallStart:release))/.8))*Math.PI):0
   const protective=['hoist','solvent'].includes(kind)
    ?new Vector3(sign*(.28+.14*flail+.10*settle),1.4-(side==='Left'?.40:.30)*settle,.30+.10*flail-.22*settle)
    :new Vector3(sign*(.24+.16*flail+.08*settle),1.4-.12*settle+(side==='Left'?.08*flail:-.10*flail),.30+.12*flail-.22*settle)
   reachHand(bones,side,root.localToWorld(protective),1,root.localToWorld(new Vector3(sign*.25,.8,.04)))
   bones[`${side}Hand`].quaternion.identity();curlFingers(bones,side,'open')
   chain.forEach((b,i)=>b.quaternion.copy(prior[i].slerp(b.quaternion,blend)))
   root.updateWorldMatrix(true,true)
  }
 }

 return s
}
export function updateCaseMachine(model,kind,t){
 const s=caseMotionAt(kind,t),p=model.userData.parts
 if(p.tool){
  const released=Math.max(0,t-toolRelease(kind)),at=caseMotionAt(kind,Math.min(t,toolRelease(kind)))
  const radius=kind==='roof'?.26:.10
  p.tool.position.set(at.tool[0]+released*.75,Math.max(radius,at.tool[1]-.5*9.8*released*released),at.tool[2]-Math.min(.8,released*.9))
  p.tool.rotation.set(at.toolRotation[0]+Math.min(released,1)*2,at.toolRotation[1],at.toolRotation[2]+Math.min(released,1)*1.6)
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
  const points=kind==='washer'?[start,[.88,.10,.85],[.62,.025,1.1],[.20,.025,1.18],[end[0],Math.max(.08,end[1]*.55),end[2]+.13],end]:[start,[-.24,.75,.65],[-.45,.025,1.14],[-.18,.025,1.3],[end[0],Math.max(.08,end[1]*.5),end[2]+.18],end]
  p.service_hose.geometry.dispose();p.service_hose.geometry=cableGeometry(points);p.service_hose.userData.time=t
 }
 if(p.sanding){p.sanding.visible=true;p.sanding.position.set(...caseMotionAt('stove',Math.min(t,2.999)).tool)}
 if(p.wrapped_strip){p.wrapped_strip.visible=s.wrap>0;p.wrapped_strip.position.set(s.tool[0],1.17,0);p.wrapped_strip.rotation.x=-s.wrap*4;p.wrapped_strip.scale.x=Math.max(.01,s.wrap);p.tool.scale.z=1-.9*s.wrap}
 if(kind==='roller')p.tool.scale.z=1-.8*s.drawIn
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
