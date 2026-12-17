import { BoxGeometry, CanvasTexture, ExtrudeGeometry, Mesh, MeshStandardMaterial, Path, PlaneGeometry, Shape, SRGBColorSpace, Texture, TorusGeometry } from 'three'
import { detailBuilder } from './referenceProps.js'
import { unwrapBelt } from './sortingLine.js'

// Visual adaptations of the linked manufacturer/product photographs, not CAD
// reproductions or certified equipment. See docs/visual-upgrade.md.
const steel = new MeshStandardMaterial({ name: 'equipment_stainless', color: '#adb4b9', metalness: .82, roughness: .32 })
const dark = new MeshStandardMaterial({ name: 'equipment_dark_steel', color: '#353d41', metalness: .5, roughness: .5 })
const rubber = new MeshStandardMaterial({ name: 'equipment_rubber', color: '#24282a', roughness: .85 })
const paint = new MeshStandardMaterial({ name: 'rack_green_paint', color: '#6e8170', metalness: .3, roughness: .45 })
const yellow = new MeshStandardMaterial({ name: 'equipment_yellow_paint', color: '#e3b52a', metalness: .2, roughness: .45 })
const white = new MeshStandardMaterial({ name: 'exit_plastic', color: '#e9e8e2', roughness: .36 })
const led = new MeshStandardMaterial({ name: 'exit_indicator_light', color: '#58cb60', emissive: '#25aa35', emissiveIntensity: .6 })
const faceMaterials = new Map()

// A single atlas for both plates. Leave the original switches and state nodes intact.
function conveyorPlates(builder) {
  if (typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = 768; canvas.height = 320
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#24343b'; ctx.fillRect(0, 0, 768, 320)
  ctx.strokeStyle = '#c1c6c3'; ctx.lineWidth = 4
  ctx.strokeRect(9, 9, 750, 190)
  ctx.fillStyle = '#e2e4df'; ctx.font = 'bold 80px Arial'
  ctx.fillText('CV  /  3M', 46, 104)
  ctx.font = 'bold 38px Arial'; ctx.fillText('SORTING   •   3000 × 500 mm', 48, 166)
  for (let i=0; i<52; i++) ctx.fillRect(462 + 4.6*i, 48, i%3===0 ? 3 : 1.5, 56)
  ctx.fillStyle = '#d1d6d3'; ctx.fillRect(0, 208, 768, 112)
  ctx.fillStyle = '#202d32'; ctx.font = 'bold 70px Arial'; ctx.fillText('BELT  CONTROL', 77, 289)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace; map.anisotropy = 4
  const material = new MeshStandardMaterial({ name: 'conveyor_plate_label', map, roughness: .54, metalness: .23 })
  function plate(w, h, x, y, z, top, bottom) {
    const g = new PlaneGeometry(w, h)
    const uv = g.attributes.uv
    for(let i=0; i<uv.count; i++) uv.setY(i, 1 - (uv.getY(i) ? top : bottom)/320)
    builder.add(material, g.translate(x, y, z))
  }
  plate(.216, .057, -1.05, .75, .308, 0, 208)
  plate(.163, .022, -.79, .44, .476, 209, 320)
}

function exitFace(left) {
  if (faceMaterials.has(left)) return faceMaterials.get(left)
  let texture = new Texture()
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 384
    const c = canvas.getContext('2d')
    c.fillStyle = '#08783c'; c.fillRect(0, 0, 1024, 384)
    // Mirror the whole symbol, including the running figure and arrow.
    c.save(); if (left) { c.translate(1024, 0); c.scale(-1, 1) }
    c.fillStyle = '#f4fff5'; c.fillRect(390, 38, 155, 304)
    c.fillStyle = '#08783c'; c.fillRect(414, 60, 107, 282)
    c.fillStyle = '#f4fff5'; c.beginPath(); c.arc(333, 87, 25, 0, Math.PI * 2); c.fill()
    c.strokeStyle = '#f4fff5'; c.lineWidth = 35; c.lineCap = 'square'; c.lineJoin = 'miter'
    const stroke = (points) => { c.beginPath(); points.forEach(([x,y], i) => i ? c.lineTo(x,y) : c.moveTo(x,y)); c.stroke() }
    stroke([[330,132],[304,210],[363,249],[392,315]])
    stroke([[307,204],[271,274],[211,306]])
    c.lineWidth=24; stroke([[323,145],[382,168],[435,150]]); stroke([[318,142],[268,138],[237,184]])
    c.lineWidth=30; stroke([[648,190],[855,190]])
    stroke([[790,125],[855,190],[790,255]])
    c.restore()
    texture = new CanvasTexture(canvas); texture.colorSpace = SRGBColorSpace; texture.anisotropy = 4
  }
  const material = new MeshStandardMaterial({ name: 'exit_pictogram_label', map: texture, emissiveMap: texture, emissive: '#ffffff', emissiveIntensity: .45, roughness: .4, toneMapped: false })
  material.userData.direction = left ? 'left' : 'right'
  faceMaterials.set(left, material); return material
}

export function refineEquipment(model, name) {
  const body = model.getObjectByName('body')
  if (!body) return
  if (name === 'exit_sign' || name === 'exit_sign_l') {
    body.clear()
    const b = detailBuilder(body, 'exit_housing')
    b.box(white,[.46,.20,.052],[0,0,.026])
    b.box(dark,[.438,.164,.002],[0,.006,.053])
    for (const x of [-.223,.223]) b.box(white,[.014,.18,.014],[x,0,.055])
    for (const y of [-.084,.096]) b.box(white,[.44,.009,.014],[0,y,.055])
    for (let i=0;i<5;i++) b.box(rubber,[.001,.002,.023],[.231,-.025+i*.009,.026])
    b.cyl(led,.0025,.002,[.176,-.092,.054],[Math.PI/2,0,0])
    b.cyl(rubber,.0035,.003,[.196,-.092,.054],[Math.PI/2,0,0])
    for(const x of [-.211,.211]) b.cyl(steel,.0028,.002,[x,-.092,.054],[Math.PI/2,0,0])
    b.finish()
    const face = new Mesh(new PlaneGeometry(.422,.158), exitFace(name.endsWith('_l')))
    face.name='exit_pictogram'; face.position.set(0,.006,.055); body.add(face)
    model.userData.referenceDetail = 'exit-sign'
  }
  if (name === 'die_rack') {
    body.clear()
    const b = detailBuilder(body, 'die_rack_frame')
    for(const x of [-.75,.75]) for(const z of [-.3,.3]) {
      // Folded steel upright: channel web/flanges, perforations and baseplate.
      b.box(paint,[.065,1.5,.014],[x,.75,z])
      for(const s of [-1,1]) b.box(paint,[.009,1.5,.06],[x+s*.028,.75,z-.023])
      for(let y=.18;y<1.46;y+=.075) b.box(dark,[.012,.026,.001],[x,y,z+.008])
      b.box(steel,[.11,.012,.10],[x,.006,z])
      for(const dx of [-.039,.039]) b.cyl(steel,.007,.008,[x+dx,.016,z])
    }
    // Rear X bracing with a low-profile flat strip.
    for(const s of [-1,1]) b.tube(paint,[[s*.70,.12,-.326],[-s*.70,1.44,-.326]],.009)
    b.box(paint,[1.56,.065,.06],[0,1.4675,-.30])
    for(const y of [.1,.6,1.1]) {
      b.box(paint,[1.49,.035,.60],[0,y,0])
      b.box(paint,[1.43,.07,.018],[0,y-.025,.31])
      for(const x of [-.69,.69]) {
        b.box(dark,[.024,.065,.57],[x,y-.018,0])
        b.box(steel,[.012,.018,.53],[x-Math.sign(x)*.017,y+.005,.015])
        for(const z of [-.20,0,.20]) b.cyl(steel,.018,.012,[x,y-.012,z],[0,0,Math.PI/2])
        b.box(yellow,[.04,.045,.026],[x,y+.005,.328])
      }
      b.tube(steel,[[-.16,y-.02,.325],[-.16,y-.02,.361],[.16,y-.02,.361],[.16,y-.02,.325]],.009)
      b.box(white,[.13,.028,.002],[-.40,y-.025,.321])
    }
    b.finish()
    for(let layer=0;layer<3;layer++) for(let i=0;i<3;i++) {
      const slot=model.getObjectByName(`slot_${layer*3+i+1}`)
      if(!slot) continue
      slot.clear()
      const d=detailBuilder(slot,`die_slot_${layer*3+i+1}`), x=(i-1)*.5,y=[.1,.6,1.1][layer]+.02
      const h=.18+.06*((i+[1,6,11][layer])%3)
      d.box(steel,[.36,.024,.40],[x,y+.012,0])
      d.box(dark,[.29,h-.064,.30],[x,y+h/2-.004,0])
      d.box(steel,[.36,.024,.40],[x,y+h-.012,0])
      d.box(steel,[.30,.012,.32],[x,y+h*.48,0])
      for(const dx of [-.145,.145]) for(const z of [-.165,.165]) {
        d.cyl(steel,.012,h-.048,[x+dx,y+h/2,z])
        d.cyl(dark,.006,.003,[x+dx,y+h+.001,z])
      }
      // Locating ring and recessed bore on the top platen.
      d.add(steel,new TorusGeometry(.035,.006,6,24).rotateX(Math.PI/2).translate(x,y+h+.005,0))
      d.cyl(dark,.027,.001,[x,y+h+.001,0])
      d.box(yellow,[.10,.034,.003],[x,y+.034,.202])
      for(const dx of [-.04,.04]) d.cyl(steel,.0025,.003,[x+dx,y+.034,.205],[Math.PI/2,0,0])
      d.finish()
    }
    model.userData.referenceDetail='die-rack'
  }
  if (name === 'conveyor') {
    // Upstream cargo is an unpacked machined product. Only the packing actor
    // introduces a carton after folding and sealing it.
    for(const cargoName of ['cargo_1','cargo_2']){
      const cargo=model.getObjectByName(cargoName);if(!cargo)continue
      cargo.clear()
      if(cargo.isMesh){cargo.geometry=new BoxGeometry(.14,.08,.12);cargo.material=steel}
      else {const product=new Mesh(new BoxGeometry(.14,.08,.12),steel);product.position.y=.85-cargo.position.y;cargo.add(product)}
      if(cargo.isMesh)cargo.position.y=.85
    }
    const b=detailBuilder(body,'conveyor_detail')
    conveyorPlates(b)
    const belt=body.children.find(o=>o.isMesh && o.material.name==='belt_green')
    if(belt) {
      // One continuous 6 mm belt loops around both end pulleys.
      const shape=new Shape();shape.moveTo(-1.5,.803);shape.lineTo(1.5,.803)
      shape.absarc(1.5,.75,.053,Math.PI/2,-Math.PI/2,true);shape.lineTo(-1.5,.697)
      shape.absarc(-1.5,.75,.053,-Math.PI/2,-Math.PI*1.5,true);shape.closePath()
      const inside=new Path();inside.moveTo(-1.5,.797)
      inside.absarc(-1.5,.75,.047,Math.PI/2,Math.PI*1.5,false);inside.lineTo(1.5,.703)
      inside.absarc(1.5,.75,.047,-Math.PI/2,Math.PI/2,false);inside.closePath();shape.holes.push(inside)
      const loop = new ExtrudeGeometry(shape,{depth:.5,bevelEnabled:false,curveSegments:12}).translate(0,0,-.25)
      unwrapBelt(loop)
      b.add(belt.material,loop)
      belt.removeFromParent()
    }
    for(const s of [-1,1]) {
      for(const y of [.725,.775]) b.box(dark,[2.90,.004,.001],[0,y,s*.304])
      for(const x of [-1.3,0,1.3]) {
        // Pressed wheel hubs and the through axle under each caster fork.
        b.cyl(steel,.026,.006,[x,.045,s*.297],[Math.PI/2,0,0])
        b.cyl(dark,.011,.009,[x,.045,s*.303],[Math.PI/2,0,0])
        b.box(dark,[.005,.48,.001],[x,.42,s*.304])
        b.box(steel,[.074,.085,.010],[x,.66,s*.31])
        for(const dx of [-.022,.022]) b.cyl(dark,.005,.004,[x+dx,.68,s*.318],[Math.PI/2,0,0])
        b.box(rubber,[.062,.009,.052],[x,.105,s*.28+.02])
      }
      for(const x of [-1.5,1.5]) {
        b.cyl(dark,.043,.007,[x,.75,s*.307],[Math.PI/2,0,0])
        b.cyl(steel,.013,.012,[x,.75,s*.314],[Math.PI/2,0,0])
        for(const dy of [-.033,.033]) b.cyl(steel,.0045,.005,[x,.75+dy,s*.312],[Math.PI/2,0,0])
      }
    }
    // Motor cooling ribs, terminal box, fan grille and fixed cable glands.
    for(const x of [-.78,-.73]){
      b.add(dark,new TorusGeometry(.021,.003,6,20).translate(x,.51,.474))
      b.add(steel,new TorusGeometry(.019,.0014,6,20).translate(x,.51,.477))
    }
    for(const y of [.405,.635]) b.box(dark,[.294,.002,.002],[-.75,y,.471])
    for(const x of [-.897,-.603]) b.box(dark,[.002,.23,.002],[x,.52,.471])
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6
      b.box(steel,[.007,.008,.19],[1.45+Math.cos(a)*.077,.42+Math.sin(a)*.077,.525])
    }
    b.box(dark,[.07,.055,.07],[1.45,.51,.53])
    for(let i=-2;i<=2;i++) b.box(rubber,[.065,.004,.002],[1.45,.42+i*.013,.672])
    b.tube(rubber,[[1.45,.53,.54],[1.35,.57,.52],[1.25,.63,.34],[.8,.65,.325],[-.64,.65,.325],[-.75,.39,.40]],.007)
    for(const x of [-.89,-.61]) for(const y of [.41,.63]) b.cyl(steel,.004,.003,[x,y,.473],[Math.PI/2,0,0])
    b.box(white,[.17,.018,.002],[-.79,.44,.474])
    // Chain links stay under the existing guard, visible when it is removed.
    for(const s of [-1,1]) for(let i=0;i<13;i++) {
      const t=i/12
      b.add(steel,new TorusGeometry(.006,.0018,4,8).translate(1.45+.05*t+s*.06,.42+.33*t,.337))
    }
    b.finish()
    const loop = body.getObjectByName('conveyor_detail_belt_green')
    if (loop) loop.geometry.userData.beltUV = true
    for(const name of ['guard','guard_removed']) {
      const parent=model.getObjectByName(name);if(!parent) continue
      const g=detailBuilder(parent,'guard_fasteners')
      if(name==='guard') {
        for(const [x,y] of [[1.5,.81],[1.45,.36],[1.40,.59]]) g.cyl(dark,.006,.004,[x,y,.404],[Math.PI/2,0,0])
      } else for(const x of [-.16,.16]) g.cyl(dark,.006,.004,[x,.062,0])
      g.finish()
    }
    model.userData.referenceDetail='conveyor'
  }
}
