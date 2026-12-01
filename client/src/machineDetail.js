import { Group, MeshStandardMaterial, TorusGeometry, Shape, Path, ExtrudeGeometry, SphereGeometry, CanvasTexture, Texture, PlaneGeometry, Mesh, SRGBColorSpace } from 'three'
import { detailBuilder } from './referenceProps.js'

const material=(name,color,metalness=.3,roughness=.45)=>new MeshStandardMaterial({name,color,metalness,roughness})
const M={paint:material('machine_powder_paint','#d9dddc'),dark:material('machine_dark_steel','#343d42',.65),steel:material('machined_steel','#aab3b8',.85,.27),rubber:material('machine_rubber','#20252a',0,.85),blue:material('workbench_blue_paint','#35617c'),orange:material('truck_paint','#db621e'),wood:material('bench_top','#bd9c70',0,.75),red:material('red_paint','#ce3328'),yellow:material('safety_yellow','#e3bd26'),glass:new MeshStandardMaterial({name:'machine_window_glass',color:'#b6d7dd',transparent:true,opacity:.16,depthWrite:false,roughness:.1}),screen:material('machine_screen','#1b303c',.1,.3)}
const R=Math.PI/2
function clearUnlabelled(body) { for(const child of [...body.children]) if(child.isMesh && !child.material.map) child.removeFromParent() }
let displayMaterial
function display() {
  if(displayMaterial) return displayMaterial
  let map=new Texture()
  if(typeof document!=='undefined') {
    const c=document.createElement('canvas');c.width=640;c.height=400;const g=c.getContext('2d')
    g.fillStyle='#172732';g.fillRect(0,0,640,400);g.fillStyle='#68bfc6';g.fillRect(0,0,640,42)
    g.fillStyle='#142d3a';g.font='bold 22px monospace';g.fillText('CNC  |  AUTO  |  READY',20,29)
    g.fillStyle='#d5e1e4';g.font='24px monospace';['X   +125.000','Y    -24.500','Z    +18.200','S   2400 RPM','F    320 mm/min'].forEach((s,i)=>g.fillText(s,24,90+i*50))
    g.strokeStyle='#62d0b5';g.lineWidth=4;g.strokeRect(392,90,190,180);g.beginPath();g.moveTo(410,240);g.lineTo(560,115);g.lineTo(560,240);g.lineTo(410,115);g.stroke()
    g.fillStyle='#607c8b';for(let i=0;i<6;i++)g.fillRect(16+i*104,350,96,34)
    map=new CanvasTexture(c);map.colorSpace=SRGBColorSpace
  }
  displayMaterial=new MeshStandardMaterial({name:'cnc_display_label',map,emissiveMap:map,emissive:'#ffffff',emissiveIntensity:.2,roughness:.4})
  return displayMaterial
}

function cnc(body) {
  clearUnlabelled(body);const b=detailBuilder(body,'cnc_reference')
  // Hollow enclosure: the spindle/table are visible through the closed doors.
  b.box(M.dark,[2.22,.25,1.72],[0,.125,-.1])
  b.box(M.paint,[2.2,.12,1.7],[0,2.04,-.1])
  b.box(M.paint,[2.2,1.85,.065],[0,1.12,-.915])
  for(const x of [-1.065,1.065]) b.box(M.paint,[.07,1.85,1.7],[x,1.12,-.1])
  b.box(M.blue,[2.22,.12,1.72],[0,2.06,-.1])
  b.box(M.paint,[.35,1.77,.08],[.90,1.13,.73])
  b.box(M.paint,[.17,1.77,.08],[-1.015,1.13,.73])
  b.box(M.paint,[1.67,.30,.08],[-.25,1.89,.73])
  b.box(M.paint,[1.67,.28,.08],[-.25,.39,.73])
  b.box(M.dark,[1.12,.10,.63],[-.25,.81,.24])
  for(let i=0;i<8;i++) b.box(M.steel,[1.08,.012,.028],[-.25,.87,-.02+i*.07])
  b.box(M.steel,[.40,.075,.25],[-.25,.925,.30]);b.box(M.dark,[.36,.03,.23],[-.25,.977,.30])
  for(const z of [.19,.41]) b.box(M.steel,[.36,.06,.045],[-.25,1.01,z])
  // The production cycle supplies the actual blank/flange between the vise jaws.
  b.box(M.paint,[.32,.45,.34],[-.25,1.78,.30])
  b.tube(M.blue,[[-.42,1.58,.36],[-.44,1.38,.42],[-.34,1.25,.41]],.012)
  b.tube(M.orange,[[-.34,1.25,.41],[-.30,1.20,.36]],.010)
  for(const [x,name] of [[-.66,'cnc_door_left'],[.16,'cnc_door_right']]) {
    const door=new Group();door.name=name;body.add(door);const d=detailBuilder(door,name)
    d.box(M.paint,[.80,.32,.045],[x,.745,.79]);d.box(M.paint,[.80,.07,.045],[x,1.715,.79])
    for(const dx of [-.375,.375])d.box(M.paint,[.05,.94,.045],[x+dx,1.245,.79])
    d.box(M.glass,[.70,.76,.008],[x,1.30,.79])
    const hx=x<0?-.31:-.19;d.tube(M.steel,[[hx,.98,.817],[hx,.98,.85],[hx,1.32,.85],[hx,1.32,.817]],.012);d.finish()
  }
  for(const y of [.56,1.77]) b.box(M.steel,[1.65,.018,.024],[-.25,y,.78])
  b.box(M.dark,[.45,.65,.10],[.85,1.35,.755])
  b.box(M.paint,[.42,.62,.014],[.85,1.35,.813])
  b.box(M.rubber,[.35,.25,.008],[.85,1.50,.823])
  for(let row=0;row<5;row++)for(let col=0;col<6;col++)b.box(row===4?M.blue:M.dark,[.030,.022,.010],[.69+col*.046,1.35-row*.032,.83])
  b.cyl(M.rubber,.042,.014,[.73,1.105,.83],[R,0,0]);b.cyl(M.steel,.028,.016,[.73,1.105,.834],[R,0,0])
  b.cyl(M.yellow,.040,.007,[.99,1.11,.83],[R,0,0]);b.cyl(M.red,.027,.025,[.99,1.11,.84],[R,0,0])
  for(const [x,m]of [[.83,M.blue],[.90,M.yellow]])b.cyl(m,.014,.016,[x,1.105,.836],[R,0,0])
  for(let i=0;i<11;i++)b.box(M.dark,[.26,.012,.004],[.88,.42+i*.027,.777])
  for(const x of [-.91,.91])for(const z of [-.72,.58]) {b.cyl(M.dark,.065,.045,[x,.025,z]);b.cyl(M.steel,.023,.065,[x,.062,z])}
  b.cyl(M.dark,.018,.1,[1,2.16,.6]);for(const [i,m]of [M.blue,M.yellow,M.red].entries())b.cyl(m,.04,.075,[1,2.20+i*.08,.6])
  // Open chip trolley, folded chute and curled swarf (not a solid grey cube).
  b.box(M.dark,[.60,.025,.5],[-1.4,.09,.3]);for(const x of [-1.69,-1.11])b.box(M.dark,[.02,.30,.5],[x,.24,.3])
  for(const z of [.06,.54])b.box(M.dark,[.6,.30,.02],[-1.4,.24,z])
  b.box(M.steel,[.30,.02,.30],[-1.22,.35,.30]);for(const x of [-1.62,-1.18])for(const z of [.12,.48])b.cyl(M.rubber,.04,.035,[x,.04,z],[0,0,R])
  for(let i=0;i<22;i++)b.add(M.steel,new TorusGeometry(.015+(i%3)*.006,.002,4,9,Math.PI*1.5).rotateX(i*.9).translate(-1.60+(i%6)*.071,.15+Math.floor(i/6)*.025,.17+(i%4)*.075))
  b.finish()
  const screen=new Mesh(new PlaneGeometry(.32,.22),display());screen.name='cnc_live_display';screen.position.set(.85,1.50,.828);body.add(screen)
}

function bench(body) {
  clearUnlabelled(body);const b=detailBuilder(body,'workbench_reference')
  b.box(M.wood,[1.8,.05,.75],[0,.88,0])
  for(const x of [-.84,.84])for(const z of [-.31,.31]) {b.box(M.blue,[.055,.81,.055],[x,.435,z]);b.cyl(M.steel,.013,.045,[x,.035,z]);b.cyl(M.rubber,.031,.012,[x,.006,z])}
  for(const z of [-.31,.31])b.box(M.blue,[1.69,.09,.04],[0,.80,z])
  b.box(M.blue,[1.7,.035,.64],[0,.18,0]);b.box(M.blue,[.49,.56,.58],[-.54,.55,0])
  for(let i=0;i<4;i++){const y=.33+i*.124;b.box(M.dark,[.46,.119,.009],[-.54,y,.296]);b.box(M.blue,[.448,.109,.014],[-.54,y,.305]);b.box(M.steel,[.41,.018,.023],[-.54,y+.031,.321]);b.box(M.paint,[.08,.012,.002],[-.65,y+.029,.334])}
  for(const x of [-.86,.86])b.box(M.blue,[.04,.93,.04],[x,1.345,-.36])
  const panel=new Shape();panel.moveTo(-.82,.94);panel.lineTo(.82,.94);panel.lineTo(.82,1.81);panel.lineTo(-.82,1.81);panel.closePath()
  for(let row=0;row<12;row++)for(let col=0;col<23;col++){const x=-.77+col*.07,y=.985+row*.069,hole=new Path();hole.moveTo(x-.005,y-.009);hole.lineTo(x-.005,y+.009);hole.lineTo(x+.005,y+.009);hole.lineTo(x+.005,y-.009);hole.closePath();panel.holes.push(hole)}
  b.add(M.paint,new ExtrudeGeometry(panel,{depth:.006,bevelEnabled:false}).translate(0,0,-.36))
  // Separate tool groups allow stable, per-bench inventories without mutating
  // the shared geometry cache. Empty hooks remain visible.
  for(let i=0;i<6;i++){
    const x=-.68+i*.16,y=1.52,h=.17+i%3*.035
    b.tube(M.dark,[[x,1.65,-.354],[x,1.65,-.31],[x,1.67,-.31]],.004)
    const item=new Group();item.name=`peg_spanner_${i}`;body.add(item);const t=detailBuilder(item,item.name)
    t.box(M.steel,[.018,h,.009],[x,y,-.325]);t.add(M.steel,new TorusGeometry(.024,.006,5,12).translate(x,y+h/2,-.325));t.tube(M.steel,[[x-.022,y-h/2-.008,-.325],[x-.022,y-h/2+.016,-.325],[x,y-h/2+.026,-.325],[x+.022,y-h/2+.016,-.325],[x+.022,y-h/2-.008,-.325]],.005);t.finish()
  }
  for(let i=0;i<3;i++){
    const x=.40+i*.12,item=new Group();item.name=`peg_driver_${i}`;body.add(item);const t=detailBuilder(item,item.name)
    t.cyl(M.red,.019,.11,[x,1.48,-.32]);t.cyl(M.steel,.005,.14,[x,1.355,-.32]);t.finish()
    b.tube(M.dark,[[x-.02,1.43,-.354],[x-.02,1.43,-.30],[x+.02,1.43,-.30],[x+.02,1.43,-.354]],.003)
  }
  // Bench vise with sliding jaw, threaded spindle and rotating tommy bar.
  b.cyl(M.blue,.11,.025,[.63,.918,.18]);b.box(M.blue,[.15,.11,.22],[.63,.977,.18])
  for(const z of [.10,.29]){b.box(M.blue,[.21,.08,.044],[.63,1.04,z]);b.box(M.steel,[.20,.032,.006],[.63,1.062,z+(z<.2?.025:-.025)])}
  b.cyl(M.steel,.013,.32,[.63,.97,.27],[R,0,0]);b.cyl(M.steel,.009,.19,[.63,.97,.435],[0,0,R]);for(const x of [.535,.725])b.add(M.steel,new SphereGeometry(.014,10,6).translate(x,.97,.435))
  b.box(M.rubber,[.52,.004,.36],[-.25,.908,.08]);b.box(M.steel,[.26,.006,.015],[-.25,.916,.08])
  for(let i=0;i<24;i++)b.box(M.dark,[.001,.001,.007],[-.37+i*.01,.920,.084])
  for(const x of [-.84,.84])for(const y of [.23,.77])b.cyl(M.steel,.006,.004,[x,y,.341],[R,0,0])
  b.finish()
}

function truck(parent) {
  const b=detailBuilder(parent,'forklift_reference')
  b.box(M.dark,[1.08,.28,1.75],[0,.32,-.1]);b.box(M.orange,[1.12,.46,1.12],[0,.70,-.38])
  b.add(M.orange,new SphereGeometry(1,24,12).scale(.57,.34,.36).translate(0,.67,-.97))
  b.box(M.orange,[1.12,.42,.30],[0,.67,-.89]);b.box(M.dark,[1.0,.10,.42],[0,.5,.48]);b.box(M.orange,[1.12,.3,.18],[0,.6,.73])
  b.box(M.dark,[.9,.30,.14],[0,.98,.70]);b.box(M.screen,[.19,.09,.008],[-.12,1.09,.777])
  for(const x of [-.53,.53]){b.box(M.dark,[.08,.055,.40],[x,.39,.12]);for(let i=0;i<9;i++)b.box(M.steel,[.07,.003,.016],[x,.420,-.04+i*.035]);b.tube(M.dark,[[x,.8,.51],[x,1.1,.53],[x,1.28,.48]],.015)}
  // Contoured sprung vinyl seat, belt and control armrest.
  b.box(M.dark,[.36,.08,.36],[0,.94,-.30]);b.box(M.rubber,[.48,.10,.46],[0,1.035,-.30]);b.box(M.rubber,[.45,.40,.085],[0,1.30,-.51]);
  for(const x of [-.225,.225])b.add(M.rubber,new SphereGeometry(1,12,8).scale(.045,.07,.21).translate(x,1.06,-.30))
  b.box(M.dark,[.04,.22,.06],[.31,1.12,-.28]);b.box(M.rubber,[.12,.06,.36],[.31,1.24,-.12]);b.box(M.rubber,[.38,.014,.032],[0,1.097,-.36]);b.box(M.red,[.027,.035,.033],[-.25,1.11,-.30])
  b.tube(M.dark,[[0,1.03,.65],[0,1.44,.50]],.028)
  b.add(M.rubber,new TorusGeometry(.155,.014,8,32).rotateX(-55*Math.PI/180).translate(0,1.47,.52))
  for(const x of [-.12,0,.12])b.tube(M.dark,[[0,1.47,.52],[x,1.47+Math.abs(x)*.5,.52+Math.abs(x)*.35]],.009)
  b.add(M.rubber,new SphereGeometry(.037,12,8).translate(0,1.47,.52))
  for(let i=0;i<3;i++){b.tube(M.steel,[[.30+i*.05,1.10,.47],[.30+i*.05,1.29,.43]],.007);b.add(M.rubber,new SphereGeometry(.019,10,6).translate(.30+i*.05,1.29,.43))}
  for(const x of [-.50,.50]){b.tube(M.dark,[[x,.99,.72],[x,2.25,.56]],.037);b.tube(M.dark,[[x,2.25,-.89],[x,.99,-.85]],.037);b.box(M.dark,[.075,.06,1.55],[x,2.25,-.15])}
  for(const z of [-.9,.6])b.box(M.dark,[1.08,.06,.07],[0,2.25,z]);for(let i=0;i<6;i++)b.box(M.dark,[1,.03,.045],[0,2.26,.4-i*.22])
  b.cyl(M.dark,.05,.018,[.42,2.29,.55]);b.cyl(M.orange,.045,.075,[.42,2.335,.55])
  for(const x of [-.48,.48]){b.box(M.dark,[.14,.10,.05],[x,2.10,.57]);b.box(M.paint,[.115,.073,.005],[x,2.10,.599]);b.box(M.red,[.13,.055,.008],[x,.83,-1.20])}
  for(const [z,r,w]of [[.55,.33,.26],[-.8,.27,.20]])for(const sign of [-1,1]){
    const x=sign*(.62-w/2);b.cyl(M.rubber,r,w,[x,r,z],[0,0,R]);b.cyl(M.steel,r*.55,w+.014,[x,r,z],[0,0,R]);b.cyl(M.dark,r*.22,w+.025,[x,r,z],[0,0,R])
    for(let i=0;i<6;i++){const a=i*Math.PI/3;b.cyl(M.steel,.014,.012,[sign*.638,r+Math.cos(a)*r*.37,z+Math.sin(a)*r*.37],[0,0,R])}
    for(let i=0;i<30;i++){const a=i*Math.PI/15;b.add(M.dark,new TorusGeometry(r-.003,.006,3,5,.15).rotateY(R).rotateX(a).translate(x,r,z))}
  }
  // Open C-channel mast, lift chain links, pulleys and hydraulic hoses.
  for(const sign of [-1,1]){
    const x=sign*.34;for(const z of [.925,1.035])b.box(M.dark,[.11,2.15,.018],[x,1.12,z]);b.box(M.dark,[.018,2.15,.12],[x+sign*.045,1.12,.98]);b.box(M.steel,[.05,2.08,.06],[sign*.26,1.15,1.02])
    b.cyl(M.steel,.07,.045,[sign*.18,2.05,1.03],[0,0,R]);
    for(let i=0;i<45;i++)b.box(M.steel,[.024,.028,.009],[sign*.18,.35+i*.038,1.08]);
    b.tube(M.rubber,[[sign*.12,.3,.93],[sign*.12,1.95,.93],[sign*.12,2.03,.97],[sign*.12,1.94,1.03],[sign*.12,.65,1.03]],.009)
    b.tube(M.dark,[[sign*.4,.71,.55],[sign*.4,.92,.98]],.033);b.tube(M.steel,[[sign*.4,.87,.88],[sign*.4,1.01,1.03]],.019)
  }
  b.cyl(M.dark,.055,1.25,[0,.80,.95]);b.cyl(M.steel,.028,.70,[0,1.76,.95])
  for(const y of [.30,1.30,2.17])b.box(M.dark,[.78,.08,.10],[0,y,.98])
  for(const y of [.18,.55,1.1])b.box(M.dark,[1,.05,.06],[0,y,1.12]);for(let i=0;i<8;i++)b.box(M.dark,[.022,.9,.025],[-.45+i*.1286,.63,1.12])
  for(const x of [-.30,.30]){b.box(M.steel,[.12,.55,.045],[x,.30,1.17]);b.box(M.steel,[.12,.045,.96],[x,.04,1.67]);const tip=new Shape();tip.moveTo(0,0);tip.lineTo(.19,.015);tip.lineTo(.19,.028);tip.lineTo(0,.045);tip.closePath();b.add(M.steel,new ExtrudeGeometry(tip,{depth:.12,bevelEnabled:false}).rotateY(-R).translate(x+.06,.017,2.13));b.box(M.dark,[.08,.045,.08],[x,.61,1.14])}
  for(const x of [-.566,.566])for(let i=0;i<7;i++)b.box(M.dark,[.005,.013,.32],[x,.62+i*.033,-.77])
  b.finish()
}

export function refineMachines(model,name) {
  if(name==='drums_pallet') {
    const body=model.getObjectByName('body');body.clear();const b=detailBuilder(body,'opaque_drums')
    b.box(M.yellow,[1.3,.30,1.3],[0,.15,0]);b.box(M.dark,[1.20,.012,1.20],[0,.305,0])
    for(let i=0;i<24;i++)b.box(M.steel,[1.17,.004,.012],[0,.314,-.575+i*.05])
    const grey=material('drum_grey_paint','#737c82',.4,.48)
    for(const [i,[x,z]]of [[-.31,-.31],[.31,-.31],[-.31,.31],[.31,.31]].entries()) {
      const paint=i%2?M.blue:grey
      b.cyl(paint,.285,.88,[x,.75,z])
      for(const y of [.335,.52,.98,1.19])b.add(paint,new TorusGeometry(.283,.010,6,40).rotateX(R).translate(x,y,z))
      b.cyl(paint,.282,.014,[x,1.19,z]);b.cyl(M.steel,.032,.012,[x+.15,1.205,z]);b.cyl(M.steel,.017,.012,[x-.16,1.205,z])
      b.box(M.dark,[.035,.004,.006],[x+.15,1.213,z]);
    }
    b.finish()
  }
  if(name==='cnc') cnc(model.getObjectByName('body'))
  if(name==='workbench') bench(model.getObjectByName('body'))
  if(name==='forklift' || name==='forklift_aisle') {
    const body=model.getObjectByName(name==='forklift'?'forklift':'body')
    const names=new Set(['forklift_yellow','forklift_grey','forklift_black','tire','rim_grey','fork_steel','beacon_orange','head_light'])
    for(const o of [...body.children])if(o.isMesh && names.has(o.material.name))o.removeFromParent()
    const group=new Group();group.name='reference_forklift';body.add(group)
    if(name==='forklift_aisle'){group.position.set(1.25,0,.6);group.rotation.y=Math.PI}
    truck(group)
  }
}

export function configureBenchTools(model,variant=0){
  const layouts=[[[0,1,3,5],[0,2]],[[1,2,4],[1]],[[0,2,3,4],[0,1]],[[0,4,5],[2]],[[1,3,5],[0,1,2]],[[0,1,2,5],[1,2]]]
  const [spanners,drivers]=layouts[Math.abs(variant)%layouts.length]
  for(let i=0;i<6;i++){const o=model.getObjectByName(`peg_spanner_${i}`);if(o)o.visible=spanners.includes(i)}
  for(let i=0;i<3;i++){const o=model.getObjectByName(`peg_driver_${i}`);if(o)o.visible=drivers.includes(i)}
}
