import {safetyBoard,weldingScreen} from './siteFixtures.js'
import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, MeshStandardMaterial, Path, Quaternion, Shape, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { detailBuilder } from './referenceProps.js'

const mat=(name,color,metalness=.4,roughness=.5)=>new MeshStandardMaterial({name,color,metalness,roughness})
const M={steel:mat('fixture_steel','#aab5bc',.85,.3),dark:mat('fixture_dark_steel','#3d474c',.6),blue:mat('fixture_blue_paint','#38698f'),yellow:mat('fixture_yellow_paint','#ddb42c'),orange:mat('fixture_orange_paint','#db7a25'),black:mat('fixture_rubber','#24282b',0,.85),white:mat('fixture_white_plastic','#e1e3da',0,.5),amber:mat('amber_bottle','#6c3e1c',0,.25),brass:mat('brass','#baa25e',.8,.35),red:mat('fixture_red_paint','#b83730'),green:mat('gas_green_paint','#3b735c'),cloth:mat('fabric_grey','#6d7371',0,.95)}
const R=Math.PI/2
function clear(parent){for(const o of [...parent.children])if(o.isMesh&&!o.material.map)o.removeFromParent()}
function bar(b,m,start,end,w=.02,d=w){const a=new Vector3(...start),v=new Vector3(...end).sub(a),q=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),v.clone().normalize());b.add(m,new BoxGeometry(w,v.length(),d).applyQuaternion(q).translate(...a.addScaledVector(v,.5).toArray()))}
function plateWithHoles(b,m,w,d,spacing,hole,y,z=0){const s=new Shape();s.moveTo(-w/2,-d/2);s.lineTo(w/2,-d/2);s.lineTo(w/2,d/2);s.lineTo(-w/2,d/2);s.closePath();for(let x=-w/2+spacing/2;x<w/2;x+=spacing)for(let zz=-d/2+spacing/2;zz<d/2;zz+=spacing){const h=new Path();h.absarc(x,zz,hole,0,Math.PI*2,true);s.holes.push(h)}b.add(m,new ExtrudeGeometry(s,{depth:.018,bevelEnabled:false,curveSegments:6}).rotateX(-R).translate(0,y-.018,z))}

function ladder(model){
  const body=model.getObjectByName('body');clear(body);const b=detailBuilder(body,'ladder_reference')
  for(const sign of [-1,1])for(const face of [-1,1]){
    const bottom=[sign*.28,.03,face*.42],top=[sign*.21,1.8,face*.04]
    // Open extrusion: two flanges and a web rather than a solid square bar.
    for(const dx of [-.021,.021])bar(b,M.steel,[bottom[0]+dx,bottom[1],bottom[2]],[top[0]+dx,top[1],top[2]],.006,.056)
    bar(b,M.steel,bottom,top,.042,.006)
    b.box(M.black,[.076,.05,.085],[sign*.28,.025,face*.42])
    for(let i=0;i<4;i++)b.box(M.dark,[.060,.002,.003],[sign*.28,.049,face*.42-.03+i*.02])
  }
  for(let i=1;i<6;i++){
    const f=i/6,y=1.8*f,z=.42-.38*f,w=.56-.14*f
    b.box(M.steel,[w,.025,.11],[0,y,z])
    for(let j=0;j<7;j++)b.box(M.dark,[w-.045,.0015,.002],[0,y+.013,z-.042+j*.014])
    for(const sign of [-1,1]){b.box(M.steel,[.025,.08,.09],[sign*(w/2-.02),y-.026,z]);for(const dz of [-.025,.025])b.cyl(M.dark,.006,.006,[sign*(w/2+.004),y-.025,z+dz],[0,0,R])}
  }
  for(const y of [.36,1.08])b.box(M.steel,[.56-.14*y/1.8,.035,.03],[0,y,-.42+.38*y/1.8])
  for(const sign of [-1,1]){
    const x=sign*.25
    bar(b,M.steel,[x,.87,-.24],[x,.86,0],.024,.009);bar(b,M.steel,[x,.86,0],[x,.87,.24],.024,.009)
    for(const z of [-.24,0,.24])b.cyl(M.dark,.012,.012,[x,.87,z],[0,0,R])
    b.box(M.orange,[.015,.14,.13],[sign*.235,1.74,0]);b.cyl(M.steel,.025,.025,[sign*.244,1.76,0],[0,0,R])
  }
  b.box(M.orange,[.50,.055,.22],[0,1.8275,0]);b.box(M.black,[.30,.004,.13],[0,1.857,0])
  for(let i=0;i<9;i++)b.box(M.dark,[.28,.001,.003],[0,1.86,-.052+i*.013])
  b.box(M.yellow,[.05,.11,.004],[.251,.55,.31]);for(let i=0;i<6;i++)b.box(M.black,[.035,.003,.001],[.251,.51+i*.012,.313])
  b.box(M.cloth,[.22,.16,.12],[-.12,1.1,-.207]);b.tube(M.black,[[-.22,1.17,-.20],[-.22,1.26,-.20],[-.02,1.26,-.20],[-.02,1.17,-.20]],.008)
  b.finish()
  const ou=model.getObjectByName('outrigger'),o=detailBuilder(ou,'outrigger_hardware')
  for(const z of [-.44,.44])for(const x of [-.28,.28]){o.box(M.steel,[.07,.08,.08],[x,.095,z]);o.cyl(M.steel,.013,.09,[x,.11,z],[R,0,0]);o.cyl(M.black,.025,.014,[x,.11,z+.055],[R,0,0])}
  o.finish()
}

function chemical(model){
  const body=model.getObjectByName('body');clear(body);const b=detailBuilder(body,'chemical_reference')
  for(const x of [-.6,.6])for(const z of [-.6,-.1]){b.box(M.blue,[.038,1.8,.038],[x,.9,z]);b.box(M.steel,[.075,.009,.075],[x,.005,z]);for(let i=0;i<24;i++)b.box(M.dark,[.009,.014,.001],[x,.08+i*.07,z+.020])}
  for(const y of [.15,.6,1.05,1.5]){
    b.box(M.steel,[1.2,.025,.5],[0,y,-.35]);
    // Each shelf contains a removable, hollow retention tray.
    b.box(M.yellow,[1.15,.007,.46],[0,y+.017,-.35]);for(const z of [-.575,-.125])b.box(M.yellow,[1.15,.040,.008],[0,y+.037,z]);for(const x of [-.571,.571])b.box(M.yellow,[.008,.040,.45],[x,y+.037,-.35])
  }
  for(const x of [-.58,.58])bar(b,M.steel,[x,.2,-.617],[-x,1.78,-.617],.018,.006)
  for(const x of [-.3,.3]){
    b.cyl(M.blue,.17,.38,[x,.44,-.35]);for(const y of [.27,.61])b.add(M.blue,new TorusGeometry(.168,.008,5,28).rotateX(R).translate(x,y,-.35));b.cyl(M.black,.021,.018,[x+.09,.64,-.35])
  }
  for(const [y,xs,h]of [[.6,[-.38,0,.38],.36],[1.5,[-.3,.3],.30]])for(const x of xs){const m=x===0?M.blue:M.white
    b.box(m,[.28,h,.22],[x,y+h/2+.01,-.35]);
    // Moulded hollow handle rises within the established top envelope.
    b.tube(m,[[x-.105,y+h-.035,-.35],[x-.105,y+h+.025,-.35],[x-.015,y+h+.025,-.35],[x-.015,y+h-.035,-.35]],.014)
    b.cyl(M.black,.030,.027,[x+.08,y+h+.024,-.35]);for(let i=0;i<12;i++){const a=i*Math.PI/6;b.box(M.dark,[.003,.022,.003],[x+.08+.031*Math.cos(a),y+h+.024,-.35+.031*Math.sin(a)])}
    for(const z of [-.458,-.242])b.box(m,[.23,.014,.004],[x,y+.06,z])
  }
  for(const x of [-.44,-.22,0,.22,.44]){
    b.cyl(M.amber,.07,.245,[x,1.1875,-.30]);b.add(M.amber,new SphereGeometry(.07,20,10,0,Math.PI*2,0,R).scale(1,.7,1).translate(x,1.31,-.30));b.cyl(M.amber,.025,.05,[x,1.35,-.30]);b.cyl(M.black,.028,.026,[x,1.395,-.30])
  }
  b.box(M.blue,[1.2,.03,.03],[0,1.8,-.1]);b.finish()
  const ms=model.getObjectByName('msds_box'),m=detailBuilder(ms,'msds_documents')
  m.box(M.white,[.22,.025,.065],[.77,1.435,-.12]);for(let i=0;i<5;i++)m.box(M.dark,[.17,.001,.053],[.77,1.426+i*.004,-.12]);m.finish()
}

function welding(model){
  const body=model.getObjectByName('body');clear(body);const b=detailBuilder(body,'welding_reference')
  plateWithHoles(b,M.dark,1.4,.8,.1,.008,.815,-.4)
  for(const x of [-.65,.65])for(const z of [-.75,-.05]){b.box(M.dark,[.06,.71,.06],[x,.42,z]);b.cyl(M.steel,.018,.09,[x,.065,z]);b.cyl(M.black,.045,.018,[x,.009,z])}
  for(const z of [-.75,-.05])b.box(M.dark,[1.36,.05,.04],[0,.20,z]);for(const x of [-.65,.65])b.box(M.dark,[.04,.05,.7],[x,.2,-.4])
  b.box(M.steel,[.6,.020,.4],[.05,.825,-.4]);b.box(M.steel,[.5,.06,.06],[.05,.865,-.36]);b.box(M.steel,[.06,.06,.4],[-.2,.865,-.42])
  for(const x of [-.25,.25]){b.cyl(M.dark,.012,.13,[x,.87,-.5]);b.box(M.dark,[.13,.018,.035],[x,.926,-.46]);b.cyl(M.steel,.007,.10,[x+.045,.90,-.45]);b.cyl(M.black,.016,.05,[x+.045,.96,-.45])}
  // Portable MIG source on a welded trolley: knobs, connectors, vent slots.
  b.box(M.dark,[.50,.035,.68],[1.15,.16,-.45]);b.box(M.blue,[.40,.44,.60],[1.15,.40,-.45]);b.box(M.black,[.36,.40,.014],[1.15,.40,-.142])
  for(const x of [1.05,1.25]){b.cyl(M.steel,.032,.02,[x,.48,-.13],[R,0,0]);b.box(M.white,[.035,.003,.002],[x,.48,-.118])}
  for(let i=0;i<9;i++)b.box(M.dark,[.27,.012,.003],[1.15,.24+i*.014,-.132])
  b.tube(M.black,[[1.04,.625,-.59],[1.04,.67,-.59],[1.27,.67,-.59],[1.27,.625,-.59]],.015)
  for(const x of [.91,1.39])for(const z of [-.67,-.23]){b.cyl(M.black,.07,.045,[x,.08,z],[0,0,R]);b.cyl(M.steel,.022,.049,[x,.08,z],[0,0,R])}
  b.tube(M.black,[[.99,.27,-.13],[.81,.12,.12],[.48,.035,.2],[.12,.035,.16],[-.08,.12,.04],[-.12,.79,-.08]],.012)
  b.box(M.brass,[.09,.025,.03],[-.12,.823,-.08])
  // Rounded gas cylinders with valve guards, regulator faces and securing chain.
  for(const [x,m]of [[-1.18,M.green],[-.92,M.yellow]]){
    b.cyl(m,.11,1.12,[x,.72,-.95]);b.add(m,new SphereGeometry(.11,20,12).scale(1,.65,1).translate(x,1.28,-.95));b.cyl(M.brass,.022,.12,[x,1.42,-.95]);b.cyl(M.black,.04,.012,[x,1.48,-.95]);
    for(const dx of [-.045,.045]){b.cyl(M.steel,.035,.025,[x+dx,1.42,-.86],[R,0,0]);b.cyl(M.white,.030,.002,[x+dx,1.42,-.845],[R,0,0]);bar(b,M.dark,[x+dx,1.42,-.842],[x+dx+.012,1.439,-.842],.002)}
    b.tube(M.black,[[x,1.39,-.84],[x+.08,1.23,-.81],[x+.12,.55,-.77],[x+.1,.19,-.83]],.007)
  }
  b.box(M.dark,[.55,.04,.30],[-1.05,.12,-.95]);for(const x of [-1.31,-.79]){bar(b,M.dark,[x,.12,-1.09],[x,1.10,-1.09],.035);b.cyl(M.black,.09,.05,[x,.09,-.9],[0,0,R])}b.box(M.dark,[.56,.035,.035],[-1.05,1.1,-1.09])
  for(let i=0;i<22;i++){const x=-1.33+i*.026;b.add(M.steel,new TorusGeometry(.014,.003,4,8).rotateY(i%2?R:0).translate(x,1.0-.035*Math.sin(i/21*Math.PI),-.815))}
  b.finish()
  // Preserve the hazard parent's GHS decals and state, replace toy flat drums.
  const fl=model.getObjectByName('flammable');for(const o of [...fl.children])if(o.isMesh&&['drum_red','drum_blue','paint_can','red','black'].includes(o.material.name))o.removeFromParent()
  const f=detailBuilder(fl,'flammable_containers')
  for(const [x,z,m]of [[-1.45,.15,M.red],[-.83,.10,M.blue]]){f.cyl(m,.29,.88,[x,.44,z]);for(const y of [.018,.20,.68,.868])f.add(m,new TorusGeometry(.29,.008,5,40).rotateX(R).translate(x,y,z));f.cyl(M.steel,.03,.015,[x+.13,.889,z]);f.cyl(M.steel,.015,.015,[x-.13,.889,z])}
  for(const [x,z]of [[-1.5,.65],[-1.3,.70],[-1.1,.63]]){f.cyl(M.steel,.09,.20,[x,.1,z]);f.cyl(M.red,.091,.065,[x,.12,z]);for(const y of [.007,.195])f.add(M.steel,new TorusGeometry(.089,.004,4,24).rotateX(R).translate(x,y,z));f.tube(M.steel,[[x-.087,.16,z],[x-.087,.27,z],[x,.30,z],[x+.087,.27,z],[x+.087,.16,z]],.003)}
  f.finish()
}

function crane(model,name){
  const body=model.getObjectByName('body'),b=detailBuilder(body,'crane_reference')
  if(name==='crane_runway'){
    for(const x of [-10.95,10.95])for(let z=-18;z<=18;z+=1.5)for(const dx of [-.09,.09]){b.box(M.steel,[.055,.014,.055],[x+dx,4.566,z]);b.cyl(M.dark,.009,.018,[x+dx,4.58,z])}
  } else {
    for(const x of [-10.95,10.95])for(const z of [-1.19,1.19])b.cyl(M.black,.07,.07,[x,4.81,z],[R,0,0])
    for(const z of [-.45,.45])b.box(M.steel,[21.4,.025,.025],[0,5.11,z])
    for(const x of [1.03,1.97])for(const z of [-.46,.46]){b.cyl(M.dark,.10,.06,[x,5.16,z],[R,0,0]);b.cyl(M.steel,.036,.068,[x,5.16,z],[R,0,0])}
    for(let i=0;i<30;i++)b.add(M.steel,new TorusGeometry(.322,.003,4,24).rotateY(R).translate(1.06+i*.03,5.05,0))
    for(const z of [-.091,.091])b.cyl(M.steel,.105,.018,[1.5,3.1,z],[R,0,0])
    for(const x of [1.38,1.62])for(const y of [2.98,3.22])b.cyl(M.dark,.013,.012,[x,y,.118],[R,0,0])
    // Curved forged hook and spring latch; keep the existing block and load tag.
    b.tube(M.steel,[[1.5,2.94,0],[1.5,2.83,0],[1.53,2.75,0],[1.62,2.74,0],[1.68,2.79,0],[1.68,2.84,0]],.028)
    bar(b,M.dark,[1.51,2.89,0],[1.675,2.84,0],.012,.018)
    for(let i=0;i<11;i++)b.box(M.dark,[.006,.31,.34],[2.00+i*.026,5.15,0])
    for(let i=0;i<10;i++)b.tube(M.black,[[-8+i*.9,5.13,.57],[-7.8+i*.9,4.86,.57],[-7.55+i*.9,4.86,.57],[-7.1+i*.9,5.13,.57]],.008)
  }
  b.finish()
}
export function refineFixtures(model,name){
  if(name==='safety_board')safetyBoard(model)
  if(name==='weld_screen')weldingScreen(model)
  if(name==='lamp_box'){
    const body=model.getObjectByName('body')
    for(const o of [...body.children])if(o.isMesh&&o.material.name==='steel')o.removeFromParent()
    const lamp=new Group();lamp.name='spare_led_batten';lamp.position.set(.6,.025,.25);lamp.rotation.y=20*Math.PI/180;body.add(lamp)
    const b=detailBuilder(lamp,'led_batten')
    // Folded aluminium channel, opaque opal cover, replaceable end caps.
    b.box(M.steel,[.88,.009,.105],[0,-.018,0])
    for(const z of [-.049,.049])b.box(M.steel,[.88,.027,.007],[0,-.009,z])
    b.box(M.white,[.855,.028,.090],[0,.005,0])
    for(const x of [-.444,.444]){
      b.box(M.white,[.018,.048,.11],[x,0,0])
      b.cyl(M.dark,.003,.002,[x,.025,0])
    }
    for(const x of [-.28,.28]){
      b.box(M.steel,[.026,.003,.119],[x,-.023,0])
      for(const z of [-.057,.057])b.box(M.steel,[.026,.019,.003],[x,-.015,z])
    }
    b.box(M.dark,[.006,.016,.028],[.455,-.008,0])
    b.tube(M.black,[[.459,-.008,0],[.49,-.01,0],[.50,-.016,.025],[.49,-.018,.05]],.003)
    b.finish()
  }
  if(name==='ladder')ladder(model)
  if(name==='chem_shelf')chemical(model)
  if(name==='welding_zone')welding(model)
  if(name==='crane_bridge'||name==='crane_runway')crane(model,name)
}
