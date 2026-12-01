import { BoxGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Mesh, MeshStandardMaterial, Path, Shape, TubeGeometry, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Product references and adaptations are recorded in docs/visual-upgrade.md.
// Keep scene envelopes and production fill groups, rather than importing a new
// product scale or flattening animated inventory into the static body.
const steel = new MeshStandardMaterial({ name: 'reference_steel', color: '#afb5b8', metalness: .8, roughness: .3 })
const rubber = new MeshStandardMaterial({ name: 'reference_rubber', color: '#262a2c', roughness: .9 })
const red = new MeshStandardMaterial({ name: 'reference_red_paint', color: '#b92321', metalness: .25, roughness: .4 })

export function detailBuilder(parent, label) {
  const batches = new Map()
  const add = (m, g) => {
    const geometry = g.index ? g.toNonIndexed() : g
    if (geometry !== g) g.dispose()
    if (!batches.has(m)) batches.set(m, [])
    batches.get(m).push(geometry)
  }
  const box = (m, size, p) => add(m, (Math.min(...size) <= .003 ? new BoxGeometry(...size) : new RoundedBoxGeometry(...size, 1, Math.min(.004, Math.min(...size) / 4))).translate(...p))
  const cyl = (m, r, length, p, rot = [0, 0, 0]) => add(m, new CylinderGeometry(r, r, length, 20).rotateX(rot[0]).rotateZ(rot[2]).translate(...p))
  const tube = (m, points, r = .016) => add(m, new TubeGeometry(new CatmullRomCurve3(points.map(p => new Vector3(...p)), false, 'centripetal'), 32, r, 8, false))
  const finish = () => {
    for (const [m, gs] of batches) {
      const mesh = new Mesh(mergeGeometries(gs), m)
      mesh.name = `${label}_${m.name}`; mesh.castShadow = mesh.receiveShadow = true
      parent.add(mesh); gs.forEach(g => g.dispose())
    }
  }
  return { add, box, cyl, tube, finish }
}

function removeMaterials(parent, names) {
  for (const child of [...parent.children]) if (child.isMesh && names.includes(child.material.name)) child.removeFromParent()
}

export function refineReferenceProps(model, name) {
  const body = model.getObjectByName('body')
  if (!body) return
  const b = detailBuilder(body, `reference_${name}`)
  if (name === 'pallet_jack') {
    // BT Lifter product photographs: formed forks, tandem load rollers,
    // cast hydraulic unit and a closed loop tiller. Adapted to our cell footprint.
    body.clear()
    const paint = new MeshStandardMaterial({ name: 'pallet_paint', color: '#d95619', metalness: .32, roughness: .37 })
    const cast = new MeshStandardMaterial({ name: 'cast_steel', color: '#43494b', metalness: .65, roughness: .55 })
    const pu = new MeshStandardMaterial({ name: 'polyurethane_wheel', color: '#bd9560', roughness: .6 })
    for (const x of [-.27, .27]) {
      // Folded U section, with an actual opening above the load-wheel bogie.
      b.box(paint, [.156,.018,.83], [x,.092,.025])
      for (const side of [-1,1]) b.box(paint,[.014,.05,1.08],[x+side*.071,.066,.15])
      b.box(paint,[.156,.018,.13],[x,.092,.715])
      const nose = new Shape(); nose.moveTo(-.078,0); nose.lineTo(.078,0); nose.lineTo(.067,.075); nose.quadraticCurveTo(0,.10,-.067,.075); nose.closePath()
      b.add(paint,new ExtrudeGeometry(nose,{depth:.025,bevelEnabled:true,bevelSize:.003,bevelThickness:.003,bevelSegments:1,steps:1}).rotateX(Math.PI/2).translate(x,.077,.70))
      for (const z of [.50,.60]) {
        b.cyl(pu,.038,.112,[x,.038,z],[0,0,Math.PI/2])
        b.cyl(steel,.014,.154,[x,.038,z],[0,0,Math.PI/2])
      }
      for (const side of [-1,1]) b.box(cast,[.008,.032,.18],[x+side*.061,.044,.55])
      b.cyl(steel,.009,.76,[x,.035,.025],[Math.PI/2,0,0])
      b.cyl(pu,.021,.095,[x,.025,.735],[0,0,Math.PI/2])
      b.box(paint,[.156,.15,.17],[x,.15,-.36])
      for (const z of [-.34,-.28]) b.cyl(steel,.011,.006,[x,.229,z])
    }
    b.box(paint,[.70,.16,.18],[0,.19,-.42])
    b.box(paint,[.42,.045,.20],[0,.29,-.43])
    // Rear steer wheels and swivel axle: tyres are distinct from metal hubs.
    for (const x of [-.105,.105]) {
      b.cyl(pu,.09,.068,[x,.09,-.55],[0,0,Math.PI/2])
      b.cyl(cast,.060,.072,[x,.09,-.55],[0,0,Math.PI/2])
      b.cyl(steel,.026,.078,[x,.09,-.55],[0,0,Math.PI/2])
    }
    b.cyl(steel,.017,.29,[0,.09,-.55],[0,0,Math.PI/2])
    b.box(cast,[.19,.06,.17],[0,.16,-.54])
    b.cyl(cast,.066,.22,[0,.27,-.49])
    b.cyl(steel,.028,.12,[0,.42,-.49])
    b.cyl(cast,.076,.025,[0,.37,-.49])
    b.cyl(cast,.025,.12,[.086,.27,-.55])
    b.cyl(steel,.011,.08,[.086,.36,-.55])
    for(let i=0;i<8;i++) b.tube(steel,Array.from({length:13},(_,j)=>[.086+.018*Math.cos(j*Math.PI/6),.32+i*.007+j*.007/12,-.55+.018*Math.sin(j*Math.PI/6)]),.002)
    // Pressed-steel stem, hinge, lowering chain and ergonomic loop grip.
    b.cyl(steel,.023,.14,[0,.32,-.59],[0,0,Math.PI/2])
    b.tube(cast,[[0,.33,-.59],[0,.53,-.63],[0,.92,-.72]],.025)
    b.tube(rubber,[[-.035,.90,-.715],[-.14,.98,-.742],[-.175,1.10,-.755],[-.16,1.18,-.755],[0,1.195,-.755],[.16,1.18,-.755],[.175,1.10,-.755],[.14,.98,-.742],[.035,.90,-.715]],.022)
    b.box(rubber,[.26,.036,.042],[0,1.16,-.755])
    b.tube(steel,[[0,1.14,-.73],[0,1.08,-.70],[0,1.04,-.70]],.008)
    b.tube(steel,[[0,1.05,-.70],[0,.90,-.69],[0,.60,-.60],[0,.37,-.56]],.003)
    b.box(rubber,[.16,.04,.003],[0,.195,-.326])
    for(let i=0;i<5;i++) b.box(steel,[.035,.002,.001],[-.05+(i%2)*.07,.185+Math.floor(i/2)*.01,-.324])
  }
  if (name === 'hand_cart') {
    // TRUSCO 101N: continuous bent handle, folding hinge/release bar, deck mat.
    removeMaterials(body, ['steel_dark'])
    b.tube(steel, [[-.58,.25,-.3],[-.58,.90,-.3],[-.58,.985,-.26],[-.58,1,-.20],[-.58,1,.20],[-.58,.985,.26],[-.58,.90,.3],[-.58,.25,.3]])
    for (const z of [-.3,.3]) {
      b.box(steel, [.11,.09,.055], [-.55,.255,z])
      b.cyl(rubber,.016,.062,[-.55,.267,z],[Math.PI/2,0,0])
    }
    b.cyl(steel,.012,.56,[-.55,.28,0],[Math.PI/2,0,0])
    b.box(rubber,[1.12,.003,.62],[0,.227,0])
    for(let i=0;i<30;i++) b.box(rubber,[.003,.002,.6],[-.52+i*.036,.230,0])
  }
  if (name === 'tool_cabinet') {
    // KTC SKX3805: two shallow/two medium/one deep drawer, lip pulls and mat.
    for (const child of [...body.children]) if (child.isMesh && !child.material.map) child.removeFromParent()
    b.box(red,[.70,.805,.46],[0,.5325,0])
    b.box(rubber,[.634,.71,.006],[0,.506,.232])
    let bottom=.15
    for (const h of [.225,.157,.157,.077,.077]) {
      b.box(red,[.60,h-.008,.018],[0,bottom+h/2,.243])
      b.box(steel,[.586,.016,.024],[0,bottom+h-.017,.259])
      b.box(rubber,[.56,.006,.015],[0,bottom+h-.028,.257])
      bottom+=h
    }
    b.box(rubber,[.72,.022,.48],[0,.944,0])
    for (const z of [-.217,.217]) b.box(red,[.70,.025,.014],[0,.94,z])
    b.cyl(steel,.013,.006,[.27,.902,.235],[Math.PI/2,0,0])
    b.tube(steel,[[.35,.80,-.16],[.408,.80,-.16],[.42,.80,-.13],[.42,.80,.13],[.408,.80,.16],[.35,.80,.16]],.013)
    for(const x of [-.28,.28]) for(const z of [-.17,.17]) {
      b.cyl(rubber,.055,.033,[x,.055,z],[0,0,Math.PI/2])
      b.cyl(steel,.025,.039,[x,.055,z],[0,0,Math.PI/2])
      for(const s of [-1,1]) b.box(steel,[.007,.065,.04],[x+s*.023,.085,z])
      b.box(steel,[.067,.01,.07],[x,.122,z])
      if(z>0) b.box(rubber,[.045,.012,.047],[x,.092,z+.03])
    }
  }
  if (name === 'parts_bins') {
    // SSI SCHAEFER ELB: open interior, stacking rim, corner ribs and hand slots.
    const blue = body.children.find(o=>o.isMesh && o.material.name==='blue')?.material
    if (blue) {
      removeMaterials(body,['blue','bin_inside'])
      for(let level=0;level<3;level++) for(const x of [-.2,.2]) {
        const y=.2+level*.26, w=.38,d=.5,h=.24,t=.009
        b.box(blue,[w,t,d],[x,y+t/2,0])
        for(const s of [-1,1]) {
          b.box(blue,[t,h,d],[x+s*(w-t)/2,y+h/2,0])
          // Front/back split around a real rectangular hand opening.
          const z=s*(d-t)/2
          b.box(blue,[w,.168,t],[x,y+.084,z])
          b.box(blue,[w,.024,t],[x,y+h-.012,z])
          for(const a of [-1,1]) b.box(blue,[(w-.12)/2,.048,t],[x+a*(w+.12)/4,y+.192,z])
          b.box(blue,[w+.01,.014,.021],[x,y+h-.007,s*(d-.012)/2])
          for(const a of [-1,1]) b.box(blue,[.012,h-.025,.009],[x+a*(w/2-.025),y+h/2,s*(d/2+.004)])
          b.box(blue,[.021,.014,d],[x+s*(w-.012)/2,y+h-.007,0])
        }
      }
    }
  }
  if(name==='pallet_rack') {
    // Mecalux-style upright pitch, beam-end connectors and floor anchoring.
    for(const x of [-1.35,1.35]) for(const z of [-.55,.55]) {
      b.box(steel,[.13,.012,.13],[x,.006,z])
      for(let y=.16;y<4.35;y+=.10) b.box(rubber,[.012,.033,.002],[x,y,z+Math.sign(z)*.041])
      for(const y of [1.5,3]) {
        b.box(steel,[.024,.24,.084],[x-Math.sign(x)*.054,y,z])
        b.cyl(steel,.008,.007,[x,y+.075,z+Math.sign(z)*.048],[Math.PI/2,0,0])
      }
    }
  }
  if(name==='partition' || name==='guard_fence') {
    const h=name==='partition'?2:1.1, x=name==='partition'?1:.95
    for(const side of [-1,1]) for(const y of [.25,h-.2]) {
      b.box(steel,[.065,.055,.026],[side*(x-.025),y,.035])
      b.cyl(steel,.008,.008,[side*(x-.025),y,.052],[Math.PI/2,0,0])
    }
  }
  b.finish()
  if(name==='press_done') {
    // Each pressed U bracket is one coherent orientation, including its bends.
    // Previously the flange translated in world X after a separate rotation.
    const material = new MeshStandardMaterial({name:'reference_sheet_steel',color:'#969fa4',metalness:.85,roughness:.35})
    for(let layer=0;layer<4;layer++) {
      const group=model.getObjectByName(`fill_${layer+1}`)
      if(!group) continue
      group.clear()
      const p=detailBuilder(group,'pressed_brackets')
      for(let j=0;j<8;j++) {
        const i=layer*8+j, x=-.28+(i%4)*.19,z=-.16+(Math.floor(i/4)%2)*.3,y=.08+layer*.1+(i%3)*.015
        const shape=new Shape(); shape.moveTo(-.071,-.05); shape.lineTo(.071,-.05); shape.lineTo(.071,.05);shape.lineTo(-.071,.05);shape.closePath()
        for(const sx of [-.043,.043]) {const hole=new Path();hole.absarc(sx,0,.008,0,Math.PI*2,true);shape.holes.push(hole)}
        const base=new ExtrudeGeometry(shape,{depth:.004,bevelEnabled:false,curveSegments:8}).rotateX(-Math.PI/2)
        const pieces=[base]
        for(const s of [-1,1]) {
          pieces.push(new BoxGeometry(.004,.037,.1).translate(s*.078,.0285,0))
          // Quarter-round bend, radius 7 mm outside and 3 mm inside.
          const bend=new Shape();bend.absarc(s*.071,.01,.009,s>0?-Math.PI/2:Math.PI,s>0?0:Math.PI*1.5,false)
          bend.absarc(s*.071,.01,.005,s>0?0:Math.PI*1.5,s>0?-Math.PI/2:Math.PI,true);bend.closePath()
          pieces.push(new ExtrudeGeometry(bend,{depth:.1,bevelEnabled:false,curveSegments:4}).translate(0,0,-.05))
        }
        for(const g of pieces) p.add(material,g.rotateY(i*23*Math.PI/180).translate(x,y,z))
      }
      p.finish()
    }
  }
}
