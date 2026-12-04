import {Group,Mesh,CatmullRomCurve3,TubeGeometry,Vector3,MeshStandardMaterial,DoubleSide,CylinderGeometry,TorusGeometry,SphereGeometry,BoxGeometry} from 'three'
import {detailBuilder} from './referenceProps.js'
import {createRag} from './rag.js'
import {createSandStrip} from './sandStrip.js'
const M={steel:new MeshStandardMaterial({name:'brushed_steel',side:DoubleSide,color:'#a5adb0',metalness:.8,roughness:.38}),paint:new MeshStandardMaterial({name:'machine_enamel',color:'#477a79',metalness:.35,roughness:.48}),blue:new MeshStandardMaterial({name:'motor_blue',color:'#315f8b',metalness:.3,roughness:.5}),dark:new MeshStandardMaterial({name:'cast_iron',color:'#303b40',metalness:.55,roughness:.66}),rubber:new MeshStandardMaterial({name:'rubber',color:'#24282a',roughness:.9}),yellow:new MeshStandardMaterial({name:'safety_yellow',color:'#d7a72d',metalness:.25,roughness:.46}),red:new MeshStandardMaterial({name:'red_enamel',color:'#ae3c30',metalness:.35,roughness:.5}),brass:new MeshStandardMaterial({name:'brass',color:'#ae874b',metalness:.7,roughness:.37}),white:new MeshStandardMaterial({name:'labels',color:'#e7e7db',roughness:.7}),wood:new MeshStandardMaterial({name:'wood',color:'#9a794b',roughness:.9}),glass:new MeshStandardMaterial({name:'polycarbonate',color:'#acbcc3',transparent:true,opacity:.3,roughness:.4,depthWrite:false})}
const PX=[0,0,Math.PI/2],PZ=[Math.PI/2,0,0]
// 선반 사포 띠의 두 끝(가공물 축 기준): 오른손이 위쪽 끝, 왼손이 아래쪽 끝을 쥔다
export const LATHE_GRIP={upper:[0,.06,.175],lower:[0,-.065,.175]}
export function buildCaseMachine(kind){
 const root=new Group();root.name=kind
 const parts={}
 function part(name,fn,p=[0,0,0]){const g=new Group();g.name=name;g.position.set(...p);root.add(g);const b=detailBuilder(g,name);fn(b);b.finish();parts[name]=g;return g}
 function bolt(b,x,y,z,r=.012){b.add(M.steel,new CylinderGeometry(r,r,.02,6).rotateX(Math.PI/2).translate(x,y,z))}
 function ring(b,m,r,t,p,rot=0){b.add(m,new TorusGeometry(r,t,8,40).rotateY(rot).translate(...p))}
 function motor(b,p,r=.17,len=.4){const[x,y,z]=p;b.cyl(M.blue,r,len,p,PX);for(let i=0;i<12;i++){const a=i*Math.PI/6;b.box(M.blue,[len,.012,.012],[x,y+Math.sin(a)*(r+.008),z+Math.cos(a)*(r+.008)])}b.box(M.dark,[len,.05,r*1.6],[x,y-r,z]);b.box(M.dark,[.16,.1,.13],[x,y+r,z])}
 function cabinet(b,x,y,z,w=.4,h=.55){b.box(M.paint,[w,h,.26],[x,y,z]);b.box(M.white,[w-.035,h-.035,.008],[x,y,z+.135]);for(let i=0;i<3;i++)b.cyl(i===0?M.red:M.dark,.025,.018,[x-w*.25+i*w*.25,y+h*.25,z+.15],PZ);for(let i=0;i<6;i++)b.box(M.dark,[w*.6,.006,.002],[x,y-h*.25+i*.018,z+.142]);bolt(b,x-w*.4,y-h*.4,z+.15);bolt(b,x+w*.4,y+h*.4,z+.15)}
 function flange(b,p,r=.16){const[x,y,z]=p;for(const dz of [-.024,.024])b.cyl(M.steel,r,.03,[x,y,z+dz],PZ);b.cyl(M.rubber,r*.96,.009,p,PZ);for(let i=0;i<8;i++){const a=i*Math.PI/4;bolt(b,x+Math.cos(a)*r*.82,y+Math.sin(a)*r*.82,z+.048)}ring(b,M.dark,r*.68,.003,[x,y,z+.055])}
 function wheel(b,p,r=.11){b.cyl(M.rubber,r,.06,p,PX);b.cyl(M.steel,r*.55,.065,p,PX)}
 function grate(b,x,y,z,w,d){for(const side of [-1,1]){b.box(M.dark,[.03,.06,d],[x+side*w/2,y-.025,z]);b.box(M.dark,[w,.06,.03],[x,y-.025,z+side*d/2])}for(let xx=x-w/2+.03;xx<x+w/2;xx+=.045)b.box(M.steel,[.004,.025,d],[xx,y,z]);for(let zz=z-d/2+.02;zz<z+d/2;zz+=.12)b.box(M.steel,[w,.006,.007],[x,y+.01,zz])}
 function horizontalRing(b,m,r,t,p){b.add(m,new TorusGeometry(r,t,8,40).rotateX(Math.PI/2).translate(...p))}
 function vessel(b,x,y,z,r,h){b.add(M.steel,new CylinderGeometry(r,r,h,48,1,true).translate(x,y,z));for(const yy of [y-h/2,y+h/2])horizontalRing(b,M.dark,r,.008,[x,yy,z]);for(const xx of [-1,1])b.box(M.dark,[.08,y-h/2,.1],[x+xx*r*.7,(y-h/2)/2,z]);}
 function hose(b,pts,r=.012){b.add(M.rubber,cableGeometry(pts,r))}
 function table(b,x=0,z=0,w=1.8,d=.7,y=.85){b.box(M.steel,[w,.045,d],[x,y,z]);for(const xx of [-1,1])for(const zz of [-1,1])b.box(M.dark,[.05,y,.05],[x+xx*(w/2-.1),y/2,z+zz*(d/2-.06)])}
 function valve(b,x,y,z){b.cyl(M.brass,.035,.14,[x,y,z]);ring(b,M.red,.09,.012,[x,y+.08,z]);b.box(M.red,[.16,.012,.012],[x,y+.08,z])}
 if(kind==='lathe'){
  part('body',b=>{for(const x of [-1.05,1.05])b.box(M.paint,[.65,.74,.7],[x,.4,-.1]);b.box(M.dark,[2.8,.09,.75],[0,.82,-.1]);for(const z of [-.3,.12])b.box(M.steel,[2.5,.065,.06],[0,.90,z]);b.box(M.paint,[.65,.67,.72],[-1.05,1.14,-.1]);b.box(M.paint,[.35,.3,.42],[1.05,1.08,-.1]);b.cyl(M.steel,.065,.35,[.82,1.17,0],PX);b.cyl(M.steel,.025,2.5,[0,.79,.32],PX);for(let i=0;i<70;i++)ring(b,M.dark,.028,.003,[-1.2+i*.035,.79,.32],Math.PI/2);b.box(M.paint,[.35,.18,.3],[.4,1,.2]);b.box(M.dark,[.17,.15,.12],[.4,1.16,.1]);ring(b,M.steel,.11,.015,[.4,.88,.39]);cabinet(b,-1.06,1.2,.32,.46,.42);for(let i=0;i<4;i++)b.cyl(M.dark,.018,.1,[-1.2+i*.1,1.17,.53],PZ)})
  part('lathe_details',b=>{
   b.box(M.paint,[2.9,.055,.88],[0,.77,-.1]);b.box(M.paint,[2.8,.07,.025],[0,.83,-.54]);b.box(M.paint,[2.8,.48,.04],[0,1.08,-.52])
   for(const x of [-1.05,1.05]){b.box(M.dark,[.53,.61,.018],[x,.39,.259]);b.box(M.paint,[.50,.58,.02],[x,.39,.27]);b.box(M.steel,[.025,.11,.02],[x+.17,.48,.29]);for(const z of [-.35,.2])b.box(M.dark,[.7,.05,.12],[x,.035,z])}
   b.box(M.steel,[.47,.075,.42],[.55,1.02,.04]);b.box(M.dark,[.28,.04,.24],[.55,1.08,-.02]);b.box(M.steel,[.19,.04,.20],[.55,1.12,-.02])
   for(const x of [.49,.61])for(const z of [-.08,.04])b.cyl(M.dark,.012,.05,[x,1.16,z])
   b.tube(M.dark,[[.55,1.16,-.02],[.69,1.24,-.02],[.83,1.24,-.02]],.012)
   for(const [x,y,r]of [[.4,.88,.11],[.66,1.04,.07],[-1.08,.91,.08]]){ring(b,M.steel,r,.012,[x,y,.42]);for(let a=0;a<3;a++){const angle=a*Math.PI*2/3;b.tube(M.steel,[[x,y,.42],[x+Math.sin(angle)*r,y+Math.cos(angle)*r,.42]],.008)}b.cyl(M.dark,.015,.07,[x+r*.7,y,.46],PZ)}
   ring(b,M.steel,.10,.012,[1.30,1.17,0],Math.PI/2);b.cyl(M.steel,.025,.21,[1.28,1.17,0],PX)
   b.box(M.white,[.35,.10,.004],[-1.06,1.39,.468]);for(let i=0;i<7;i++)b.box(M.dark,[.29,.002,.002],[-1.06,1.35+i*.012,.472])
   b.tube(M.dark,[[.95,1.19,-.35],[.96,1.6,-.35],[.3,1.63,-.25]],.018);b.cyl(M.dark,.065,.14,[.28,1.62,-.25],PX)
   for(let i=0;i<30;i++)b.box(M.dark,[.003,.018,.002],[-.6+i*.05,.93,.17])
  })
  part('rotor',b=>{b.cyl(M.steel,.24,.15,[-.77,1.17,0],PX);b.cyl(M.steel,.065,1.4,[-.02,1.17,0],PX);for(let i=0;i<3;i++){const a=i*Math.PI*2/3;b.box(M.dark,[.10,.06,.06],[-.66,1.17+Math.sin(a)*.15,Math.cos(a)*.15])}})
  // 사포 띠: 가공물 뒤쪽을 감싸고 위·아래에서 접선으로 나와 양손까지 한 장으로 이어진다(sandStrip.js)
  part('tool',()=>{}).add(createSandStrip())
  part('wrapped_strip',b=>b.add(M.wood,new CylinderGeometry(.072,.072,.30,32,1,true,0,Math.PI*1.75).rotateZ(Math.PI/2)))
 }
 if(kind==='roller'){
  part('body',b=>{b.box(M.blue,[2.6,.18,.93],[.25,.12,-.215]);for(const x of [-.85,.85]){b.box(M.blue,[.27,1.1,.75],[x,.7,-.13]);for(const z of [-.28,.12]){b.cyl(M.dark,.21,.29,[x,1.12,z],PX);b.cyl(M.steel,.12,.31,[x,1.12,z],PX)}}motor(b,[1.25,.5,-.2],.23,.55);cabinet(b,1.08,1.42,.23);b.box(M.yellow,[1.65,.09,.06],[0,.4,.26]);b.box(M.steel,[1.6,.025,.55],[0,.25,-.025])})
  for(const [name,z]of [['rotor',.12],['rotor2',-.28]])part(name,b=>{b.cyl(M.steel,.195,1.45,[0,1.12,z],PX);for(let i=0;i<3;i++)b.box(M.dark,[1.45,.003,.01],[0,1.315,z+(i-1)*.045])})
  // 면걸레: 판이 아니라 늘어지고 주름지는 천(rag.js)
  part('tool',()=>{}).add(createRag())
 }
 if(kind==='roof'){
  const roofMetal=new MeshStandardMaterial({name:'weathered_roof_sheet',color:'#a9b2b1',metalness:.65,roughness:.6})
  const pv=new MeshStandardMaterial({name:'photovoltaic_cells',color:'#203a53',metalness:.48,roughness:.3})
  const roofY=z=>2.4-.14*z
  part('body',b=>{
   // Low-pitched industrial roof: a fragile rooflight interrupts the sheeting.
   const sheet=(x,z,w,d)=>{
    b.add(roofMetal,new BoxGeometry(w,.028,d).rotateX(Math.atan(.14)).translate(x,roofY(z),z))
    for(let xx=x-w/2+.14;xx<x+w/2;xx+=.30){
     b.add(roofMetal,new BoxGeometry(.035,.045,d).rotateX(Math.atan(.14)).translate(xx,roofY(z)+.025,z))
     for(let zz=z-d/2+.15;zz<z+d/2;zz+=1.1)b.cyl(M.steel,.009,.012,[xx,roofY(zz)+.055,zz])
    }
   }
   sheet(-3.3,0,5.4,8);sheet(3.3,0,5.4,8);sheet(0,-2.45,1.2,3.1);sheet(0,2.45,1.2,3.1)
   // Opposite slope, ridge flashing and folded eaves establish a complete roof.
   b.add(roofMetal,new BoxGeometry(12,.03,4).rotateX(-Math.atan(.14)).translate(0,2.68,-6))
   for(let x=-5.85;x<6;x+=.30)b.add(roofMetal,new BoxGeometry(.035,.045,4).rotateX(-Math.atan(.14)).translate(x,2.705,-6))
   b.box(M.steel,[12,.10,.22],[0,2.98,-4])
   for(const z of [4,-8]){b.box(M.dark,[12,.16,.09],[0,1.81,z]);b.box(M.steel,[12,.025,.21],[0,1.76,z]);b.box(M.steel,[12,.12,.025],[0,1.81,z+.10])}
   for(const x of [-5.8,5.8]){
    for(const z of [-7.8,-4,0,3.8]){b.box(M.dark,[.16,roofY(Math.max(-4,z)),.16],[x,roofY(Math.max(-4,z))/2,z]);b.box(M.steel,[.35,.035,.35],[x,.02,z])}
    b.box(roofMetal,[.06,1.65,12],[x,.825,-2]);b.tube(M.steel,[[x,1.8,4],[x,1.7,4.2],[x,.15,4.2]],.055)
   }
   for(const z of [-3.8,-1.1,1.1,3.8])b.box(M.dark,[11.6,.12,.075],[0,roofY(z)-.14,z])
   // Installed modules stay outside the material-carrying corridor.
   for(const x of [-4.6,-2.5,2.5,4.6])for(const z of [-2.8,2.5]){
    const y=roofY(z)+.13
    b.add(M.steel,new BoxGeometry(1.85,.045,1.25).rotateX(Math.atan(.14)).translate(x,y,z))
    b.add(pv,new BoxGeometry(1.78,.01,1.18).rotateX(Math.atan(.14)).translate(x,y+.03,z))
    for(let i=-5;i<=5;i++)b.add(M.steel,new BoxGeometry(.003,.003,1.16).rotateX(Math.atan(.14)).translate(x+i*.16,y+.039,z))
    for(let j=-2;j<=2;j++)b.box(M.steel,[1.77,.003,.003],[x,y+.039-.14*j*.22,z+j*.22])
    for(const dx of [-.8,.8])for(const dz of [-.5,.5])b.box(M.dark,[.10,.10,.10],[x+dx,roofY(z+dz)+.06,z+dz])
   }
   for(const x of [2.5,3])b.box(M.steel,[.07,.07,2],[x,roofY(0)+.12,0])
  })
  part('panel',b=>{b.add(M.glass,new BoxGeometry(1.2,.025,1.8).rotateX(Math.atan(.14)).translate(0,2.4,0));for(let x=-.5;x<.6;x+=.12)b.add(M.glass,new BoxGeometry(.025,.028,1.8).rotateX(Math.atan(.14)).translate(x,2.42,0))})
  part('tool',b=>{for(const z of [-.22,.22])b.box(M.steel,[1.7,.04,.04],[0,0,z]);for(const x of [-.8,.8])b.box(M.steel,[.04,.04,.48],[x,0,0])})
 }
 if(kind==='grating'){
  const roof=kind==='roof',y=roof?2.4:2.1
  part('body',b=>{for(const x of [-1.7,1.7])for(const z of [-1.5,1.5]){b.box(M.dark,[.10,y,.10],[x,y/2,z]);b.box(M.steel,[.25,.025,.25],[x,.02,z])}for(const x of [-1.65,1.65])b.box(M.dark,[.1,.15,3.2],[x,y-.12,0]);for(const z of [-1.5,1.5])b.box(M.dark,[3.4,.15,.1],[0,y-.12,z]);for(const x of [-1.15,1.15]){if(roof){b.box(M.steel,[1.1,.04,3.2],[x,y-.025,0]);for(let z=-1.55;z<1.6;z+=.16)b.box(M.steel,[1.1,.025,.03],[x,y+.005,z])}else grate(b,x,y,0,1.1,3.2)}grate(b,0,y,-1.14,1.2,.8);grate(b,0,y,1.25,1.2,.5);if(!roof){b.box(M.blue,[2,1.4,1.2],[0,.7,-1.6]);motor(b,[1.3,.7,-1.6]);b.box(M.yellow,[1.4,.05,.8],[0,1.5,-1.5])}})
  part('panel',b=>roof?b.box(M.glass,[1.2,.035,1.8],[0,y,0]):grate(b,0,y,0,1.2,1.8))
  part('tool',b=>{if(roof){for(const z of [-.22,.22])b.box(M.steel,[1.7,.04,.04],[0,0,z]);for(const x of [-.8,.8])b.box(M.steel,[.04,.04,.48],[x,0,0])}else grate(b,0,0,0,.8,.5)})
 }
 if(kind==='hoist'){
  part('body',b=>{for(const x of [-2.0,2.0]){b.box(M.dark,[.15,3.8,.15],[x,1.9,0]);b.box(M.dark,[.5,.05,.5],[x,.025,0])}b.box(M.yellow,[4.3,.32,.24],[0,3.8,0]);b.box(M.dark,[.7,.16,.5],[0,3.58,0]);motor(b,[.25,3.4,0],.14,.4);b.cyl(M.dark,.12,.4,[0,3.3,0],PX);for(const x of [-.20,.20])b.cyl(M.steel,.18,.025,[x,3.3,0],PX);b.box(M.paint,[.65,.25,.38],[0,3.48,0]);for(const z of [-.10,.10])b.tube(M.steel,[[0,3.3,z],[0,3.04,z]],.007);hose(b,[[.4,3.5,.15],[.6,2.2,.2],[.65,1.2,.6]])})
  part('load',b=>{grate(b,0,0,0,1.5,.9);for(const x of [-.7,.7])for(const z of [-.4,.4])b.box(M.dark,[.04,.55,.04],[x,-.28,z]);for(const x of [-.7,.7]){b.cyl(M.yellow,.018,.85,[x,.43,-.4]);b.cyl(M.yellow,.018,.85,[x,.43,.4])}},[0,1.65,0])
  part('slings',b=>{for(const x of [-.65,.65])b.tube(M.wood,[[x,1.7,0],[x*.4,2.5,0],[0,2.95,0]],.015);ring(b,M.steel,.09,.025,[0,3.03,0]);b.box(M.yellow,[.20,.16,.10],[0,3.13,0]);bolt(b,0,3.13,.06)})
  part('tool',b=>{b.box(M.yellow,[.09,.22,.06],[0,0,0]);for(let i=0;i<3;i++)b.cyl(i===0?M.red:M.dark,.015,.01,[0,.065-i*.05,.034],PZ)})
 }
 if(kind==='coil'){
  part('body',b=>{for(const x of [-.5,.5])b.box(M.steel,[.08,.07,3.2],[x,.04,-.5]);b.box(M.paint,[1.5,.8,.7],[0,.45,-1.7]);b.cyl(M.steel,.18,.7,[0,1.05,-1.25],PZ);motor(b,[.8,.45,-1.65]);cabinet(b,1.2,1.1,-1.5)})
  part('car',b=>{b.box(M.yellow,[1.3,.25,1],[0,.23,0]);for(const x of [-.5,.5])for(const z of [-.35,.35])wheel(b,[x,.13,z]);b.cyl(M.dark,.11,.4,[0,.55,0]);b.box(M.yellow,[1.25,.08,.8],[0,.75,0]);for(const x of [-.5,.5])b.box(M.dark,[.1,.12,.8],[x,.84,0])})
  part('load',b=>{for(let i=0;i<28;i++)ring(b,M.steel,.30+i*.014,.008,[0,.65,-.23]);for(let i=0;i<28;i++)ring(b,M.steel,.30+i*.014,.008,[0,.65,.23]);b.add(M.steel,new CylinderGeometry(.70,.70,.45,64,1,true).rotateX(Math.PI/2).translate(0,.65,0));b.add(M.dark,new CylinderGeometry(.30,.30,.45,48,1,true).rotateX(Math.PI/2).translate(0,.65,0));for(const x of [-.38,.38])b.box(M.dark,[.023,1.15,.47],[x,.65,0])},[0,.83,0])
  part('tool',b=>{b.box(M.yellow,[.10,.18,.06],[0,0,0]);b.cyl(M.red,.025,.012,[0,.045,.035],PZ)})
 }
 if(['silo','condensate','argon'].includes(kind)){
  part('body',b=>{if(kind==='argon'){
   b.add(M.steel,new CylinderGeometry(1,1,2.6,56,1,true).rotateX(Math.PI/2).translate(0,1,-.7));for(const z of [-1.95,.6]){ring(b,M.steel,1.02,.045,[0,1,z]);for(let i=0;i<16;i++){const a=i*Math.PI/8;bolt(b,Math.cos(a)*1.05,1+Math.sin(a)*1.05,z+.03)}}b.cyl(M.blue,.16,1.1,[1.3,.6,-1.6]);valve(b,1.3,1.23,-1.6);hose(b,[[1.3,1.2,-1.6],[1.1,.2,-1],[.7,.2,-.8]])
  }else{
   vessel(b,0,1.8,-.65,.65,2.4);b.add(M.steel,new CylinderGeometry(.65,.22,.5,48).translate(0,.35,-.65));for(const y of [.65,1.8,2.85]){b.cyl(M.dark,.66,.012,[0,y,-.65])}b.cyl(M.steel,.21,.6,[0,kind==='silo'?1.3:.85,.1],PZ);flange(b,[0,kind==='silo'?1.3:.85,.42],.26);b.cyl(M.dark,.20,.005,[0,kind==='silo'?1.3:.85,.47],PZ);for(const x of [-.8,.8])b.box(M.dark,[.07,3.1,.07],[x,1.55,-.7]);if(kind==='silo'){motor(b,[.6,3,-.65],.13,.3);b.tube(M.steel,[[.5,2.6,-.7],[1.3,2.6,-.7],[1.3,.4,-.7]],.09)}else{b.tube(M.steel,[[0,.5,-.65],[.85,.5,-.65],[.85,.5,-.1]],.08);valve(b,.85,.55,-.1);b.cyl(M.white,.08,.03,[.5,1.5,-.05],PZ);b.box(M.dark,[.005,.055,.005],[.5,1.52,-.025])}}
  })
  part('tool',b=>kind==='silo'?b.cyl(M.steel,.014,.5,[0,0,-.2],PZ):kind==='argon'?b.box(M.dark,[.16,.13,.04],[0,0,0]):b.box(M.steel,[.025,.25,.018],[0,-.08,0]))
  part('lid',b=>{b.cyl(M.steel,.26,.025,[0,0,0],PZ);for(let i=0;i<8;i++){const a=i*Math.PI/4;bolt(b,Math.cos(a)*.21,Math.sin(a)*.21,.02)}},[0,kind==='condensate'?.85:1.3,.48]);parts.lid.visible=kind==='condensate'
 }
 if(kind==='welder'){
  part('body',b=>{b.box(M.blue,[.65,.75,.82],[0,.55,0]);for(const x of [-.3,.3])for(const z of [-.3,.3])wheel(b,[x,.14,z],.12);cabinet(b,0,.70,.43,.52,.48);for(let y=.28;y<.55;y+=.035)b.box(M.dark,[.45,.012,.01],[0,y,.419]);b.box(M.dark,[.38,.14,.06],[0,.99,.37]);for(const x of [-.12,0,.12]){b.cyl(M.brass,.022,.05,[x,1,.43],PZ);}b.tube(M.dark,[[-.25,.96,-.2],[-.25,1.12,-.2],[.25,1.12,-.2],[.25,.96,-.2]],.018);hose(b,[[.2,.3,.4],[.8,.025,.8],[1.4,.025,.7],[1.85,.025,-.3],[1.85,.45,-.43],[1.85,1.02,-.43]])})
  part('tool',b=>{b.cyl(M.red,.025,.11,[0,0,0]);b.cyl(M.steel,.005,.15,[0,-.12,0])})

 }
 if(kind==='washer'){
  part('body',b=>{table(b,0,-.7,1.6,1.2,.6);b.add(M.steel,new CylinderGeometry(.7,.6,.8,48,1,true).translate(0,1,-.7));horizontalRing(b,M.steel,.7,.018,[0,1.4,-.7]);for(const x of [-.6,.6])b.box(M.blue,[.1,.9,.12],[x,.6,-.7]);motor(b,[.85,1.05,-.7]);b.box(M.steel,[.65,.05,.55],[1.4,.25,.5]);motor(b,[1.4,.45,.5],.16,.45);b.box(M.brass,[.16,.18,.23],[1.08,.45,.5]);for(const z of [.4,.5,.6])b.cyl(M.brass,.025,.05,[.98,.45,z],PX);for(const x of [1.1,1.7])wheel(b,[x,.16,.5],.16);b.tube(M.steel,[[1.1,.25,.75],[1.1,.85,.75],[1.7,.85,.75],[1.7,.25,.75]],.018);b.cyl(M.white,.055,.025,[1.08,.57,.63],PZ);})
  part('tool',b=>{b.box(M.dark,[.06,.14,.12],[0,-.03,0]);b.cyl(M.steel,.012,.56,[0,.045,-.23],PZ);b.cyl(M.brass,.023,.04,[0,.045,-.52],PZ)})
 }
 if(kind==='co2bank'){
  part('body',b=>{for(const x of [-.52,0,.52]){b.cyl(M.red,.19,1.1,[x,.7,-.2]);b.add(M.red,new SphereGeometry(.19,20,12).scale(1,.65,1).translate(x,1.25,-.2));b.cyl(M.brass,.04,.16,[x,1.42,-.2]);valve(b,x,1.51,-.2);b.box(M.white,[.13,.23,.01],[x,.9,-.005]);hose(b,[[x,1.48,-.2],[x+.12,1.6,.02],[x+.1,1.85,-.25]])}b.cyl(M.red,.05,1.8,[0,1.86,-.25],PX);for(const x of [-.85,.85])b.box(M.dark,[.06,1.9,.06],[x,.95,-.35]);for(const y of [.5,1.1])b.box(M.steel,[1.75,.045,.03],[0,y,.02]);b.box(M.dark,[1.9,.05,.55],[0,.03,-.2])})
  part('tool',b=>b.box(M.steel,[.025,.22,.015],[0,0,0]))
  part('hose',b=>hose(b,[[0,1.5,-.1],[.08,1.6,.1],[.1,1.86,-.25]],.014))
 }
 if(kind==='filling')part('container',b=>{b.box(M.white,[.26,.4,.21],[0,0,0]);horizontalRing(b,M.dark,.037,.006,[0,.22,0]);b.box(M.blue,[.12,.12,.005],[0,0,.108])},[0,1.18,.02])
 if(kind==='stove'||kind==='solvent'||kind==='filling'){
  part('body',b=>{if(kind==='stove'){b.cyl(M.dark,.3,.72,[0,.45,0]);b.cyl(M.dark,.34,.04,[0,.83,0]);b.box(M.dark,[.25,.26,.035],[0,.48,.29]);b.cyl(M.dark,.08,2.5,[-.12,2.1,-.08]);table(b,-1.7,0,1.5,.7,.82);b.box(M.wood,[.75,.05,.4],[-1.7,.87,0])}else{table(b);if(kind==='filling'){b.box(M.steel,[.5,.08,.45],[0,.91,.05]);b.box(M.blue,[.4,.12,.27],[0,.99,-.05]);b.tube(M.steel,[[.65,.85,-.2],[.65,1.65,-.2],[0,1.65,-.2],[0,1.45,.02]],.018);cabinet(b,.48,1.25,.25,.25,.4);b.cyl(M.steel,.055,.28,[0,1.80,.02]);for(const x of [-.065,.065])b.cyl(M.steel,.007,.42,[x,1.70,.02]);for(const y of [1.53,1.66,1.94])b.cyl(M.steel,.075,.012,[0,y,.02]);b.box(M.dark,[.18,.07,.012],[.48,1.25,.391]);b.box(M.glass,[.15,.04,.003],[.48,1.25,.399]);b.cyl(M.blue,.27,.8,[-1.2,.45,-.4]);hose(b,[[-1.2,.85,-.4],[-.9,.03,-.5],[.65,.03,-.2],[.65,1.5,-.2]])}else{for(const z of [-.29,.29])b.box(M.steel,[1.35,.18,.035],[0,1.05,z]);for(let x=-.57;x<.65;x+=.12)b.cyl(M.steel,.058,.55,[x,1.10,0],PZ);motor(b,[.78,.65,-.15],.10,.25);b.box(M.white,[.3,.003,.20],[0,1.174,.03]);b.box(M.yellow,[.3,.36,.22],[.65,1.05,.1])}}})
  part('tool',b=>{if(kind==='stove'){b.box(M.yellow,[.18,.25,.12],[0,0,0]);b.cyl(M.steel,.025,.04,[.055,.14,0]);b.box(M.dark,[.09,.025,.02],[0,.14,0])}else if(kind==='solvent'){b.box(M.white,[.15,.01,.10],[0,0,0]);}else{b.cyl(M.dark,.02,.16,[0,0,0])}})
 }
 if(['condensate','co2bank'].includes(kind)){const b=detailBuilder(parts.tool,'wrench_jaw'),y=kind==='co2bank'?.12:.06;b.add(M.steel,new TorusGeometry(.024,.007,8,20,Math.PI*1.5).rotateZ(Math.PI*.25).translate(0,y,0));b.finish()}
 if(kind==='solvent')part('weld_table',b=>{table(b,1.7,-.9,.9,.6,.85);b.box(M.steel,[.45,.025,.3],[1.7,.887,-.9]);b.box(M.blue,[.35,.4,.42],[2.4,.25,-.7]);hose(b,[[2.4,.4,-.5],[2.2,.04,-.4],[1.7,.05,-.6]])})
 if(kind==='stove'){
  const beech=new MeshStandardMaterial({name:'laminated_beech',color:'#bc955f',roughness:.85})
  part('bench_details',b=>{
   b.box(beech,[1.5,.08,.7],[-1.7,.80,0]);for(let i=0;i<10;i++)b.box(M.wood,[1.48,.001,.002],[-1.7,.841,-.32+i*.065])
   for(const x of [-2.3,-1.1])for(const z of [-.25,.25]){b.box(beech,[.10,.74,.10],[x,.40,z]);bolt(b,x,.68,z+.055);bolt(b,x,.25,z+.055)}
   for(const z of [-.25,.25])b.box(beech,[1.3,.11,.06],[-1.7,.26,z]);b.box(beech,[.37,.13,.06],[-2.15,.75,.39]);b.cyl(M.steel,.018,.18,[-2.15,.75,.43],PZ);b.cyl(beech,.018,.24,[-2.15,.75,.53])
   for(let x=-2.3;x<-.98;x+=.16)b.cyl(M.dark,.009,.002,[x,.842,-.25])
   // Fine longitudinal grain, worn board edges and a separate paper stack.
   for(let i=0;i<18;i++)b.box(beech,[.72,.001,.0015],[-1.7,.896,-.18+i*.02])
   for(let i=0;i<3;i++)b.box(M.wood,[.18,.002,.12],[-1.13,.845+i*.003,-.16])
  })
  part('sanding',b=>{b.box(M.rubber,[.12,.026,.10],[0,.014,0]);b.box(M.wood,[.125,.003,.106],[0,0,0]);for(const x of [-.062,.062])b.box(M.wood,[.003,.022,.106],[x,.009,0])})
 }
 if(['washer','welder'].includes(kind)){const cable=new Mesh(cableGeometry([[0,.1,0],[.2,.1,.2]]),M.rubber);cable.name='service_hose';root.add(cable);parts.service_hose=cable}
 if(!parts.body)throw new Error(`Unknown case machine ${kind}`)
 // Every machine has a physical isolator and small safety equipment rack.
 part('isolator',b=>{b.box(M.dark,[.05,1.2,.05],[1.85,.6,-.55]);b.box(M.dark,[.35,.025,.3],[1.85,.015,-.55]);b.box(M.white,[.16,.20,.08],[1.85,1.1,-.5]);b.cyl(M.red,.035,.025,[1.85,1.1,-.447],PZ);b.box(M.yellow,[.07,.10,.02],[1.85,.96,-.43])})
 root.userData.parts=parts;return root
}

// Keep the whole tube above the floor, including spline overshoot between knots.
export function cableGeometry(points,r=.012){
 const curve=new CatmullRomCurve3(points.map(p=>new Vector3(...p)),false,'centripetal')
 const sample=curve.getPoint.bind(curve)
 curve.getPoint=(t,target)=>{const p=sample(t,target);p.y=Math.max(r+.004,p.y);return p}
 return new TubeGeometry(curve,64,r,8,false)
}
