import {createShippingCarton} from './shippingCarton.js'
import { createCncPart } from './cncWorkpiece.js'
import { Group, BoxGeometry, CylinderGeometry, ExtrudeGeometry, MeshStandardMaterial, Path, Shape, TorusGeometry } from 'three'
import { detailBuilder } from './referenceProps.js'

// Photo-based structural references are listed in docs/visual-upgrade.md.
// All inventory detail stays inside its original fill group.
const metal = new MeshStandardMaterial({name:'stock_cut_steel',color:'#b5bec3',metalness:.86,roughness:.34})
const scale = new MeshStandardMaterial({name:'stock_millscale',color:'#626b72',metalness:.65,roughness:.62})
const weld = new MeshStandardMaterial({name:'stock_weld_steel',color:'#797873',metalness:.72,roughness:.48})
const rubber = new MeshStandardMaterial({name:'stock_rubber',color:'#252a2b',roughness:.85})
const liner = new MeshStandardMaterial({name:'bag_liner_plastic',color:'#474b48',roughness:.48})
const strap = new MeshStandardMaterial({name:'stock_strap_plastic',color:'#315d48',roughness:.48})
const paper = new MeshStandardMaterial({name:'stock_label_paper',color:'#ddd7c1',roughness:.9})
const ink = new MeshStandardMaterial({name:'stock_label_ink',color:'#454843',roughness:.8})
const primer = new MeshStandardMaterial({name:'stock_primer_paint',color:'#77584b',metalness:.35,roughness:.68})
const blue = new MeshStandardMaterial({name:'bin_blue_plastic',color:'#275b88',roughness:.5})
const green = new MeshStandardMaterial({name:'bin_green_plastic',color:'#3f7657',roughness:.5})
const tape = new MeshStandardMaterial({name:'stock_carton_tape',color:'#bfa177',roughness:.52})
const sheets = [.94,.965,.99].map(v=>{const m=metal.clone();m.color.multiplyScalar(v);return m})

function rectangle(w,d,r=.008, path=new Shape()) {
  const x=w/2,z=d/2
  path.moveTo(-x+r,-z);path.lineTo(x-r,-z);path.quadraticCurveTo(x,-z,x,-z+r)
  path.lineTo(x,z-r);path.quadraticCurveTo(x,z,x-r,z)
  path.lineTo(-x+r,z);path.quadraticCurveTo(-x,z,-x,z-r)
  path.lineTo(-x,-z+r);path.quadraticCurveTo(-x,-z,-x+r,-z);path.closePath()
  return path
}
function extrude(shape,depth) { return new ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:6}) }
function ring(w,d,t,h) {
  const s=rectangle(w,d);s.holes.push(rectangle(w-2*t,d-2*t,.006,new Path()))
  return extrude(s,h).rotateX(-Math.PI/2)
}
function openContainer(b,m,w,d,h,p,t=.008,taper=.9) {
  const shell=ring(w,d,t,h), pos=shell.attributes.position
  for(let i=0;i<pos.count;i++) {
    const factor=taper+(1-taper)*pos.getY(i)/h
    pos.setX(i,pos.getX(i)*factor);pos.setZ(i,pos.getZ(i)*factor)
  }
  shell.computeVertexNormals();b.add(m,shell.translate(...p))
  b.box(m,[w*taper,t,d*taper],[p[0],p[1]+t/2,p[2]])
}
function hollowSection(w,t,length) {
  const s=rectangle(w,w,.004);s.holes.push(rectangle(w-t*2,w-t*2,.002,new Path()))
  return extrude(s,length).translate(0,0,-length/2)
}
function tag(b,x,y,z,w=.10,h=.04) {
  b.box(paper,[w,h,.001],[x,y,z])
  for(let i=0;i<12;i++) b.box(ink,[i%3===0?.002:.001,h*.52,.0005],[x-w*.36+i*w*.058,y,z+.001])
}
function fillGroups(model,count,fn,clear=false) {
  for(let i=0;i<count;i++) {
    const parent=model.getObjectByName(`fill_${i+1}`);if(!parent) continue
    if(clear) parent.clear()
    const b=detailBuilder(parent,`stock_fill_${i+1}`);fn(b,i,parent);b.finish()
  }
}

export function refineStock(model,name) {
  const body=model.getObjectByName('body');if(!body) return
  if(!['trash_bins','press_raw','press_done','cnc_raw','cnc_done','weld_raw','weld_done','assy_raw','assy_done'].includes(name)) return
  const b=detailBuilder(body,`stock_${name}`)
  if(name==='trash_bins') {
    // Keep the Korean waste-stream labels at their original positions.
    for(const child of [...body.children]) if(child.isMesh && !child.material.map) child.removeFromParent()
    for(const [x,m,recycle] of [[-.3,blue,true],[.3,green,false]]) {
      openContainer(b,m,.49,.49,.79,[x,.01,0],.009,.85)
      b.add(rubber,ring(.52,.52,.022,.025).translate(x,.79,0))
      b.add(liner,ring(.467,.467,.007,.035).translate(x,.76,0))
      const lid=rectangle(.51,.51,.025)
      if(recycle) for(const cx of [-.112,.112]) {const hole=new Path();hole.absarc(cx,0,.088,0,Math.PI*2,true);lid.holes.push(hole)}
      else lid.holes.push(rectangle(.36,.30,.02,new Path()))
      b.add(rubber,extrude(lid,.018).rotateX(-Math.PI/2).translate(x,.815,0))
      if(!recycle) {
        b.add(m,new BoxGeometry(.344,.008,.278).rotateX(.2).translate(x,.806,0))
        for(const s of [-1,1]) b.cyl(m,.009,.025,[x+s*.18,.81,0],[0,0,Math.PI/2])
      }
      for(const s of [-1,1]) {
        b.tube(m,[[x+s*.236,.715,-.11],[x+s*.264,.715,-.08],[x+s*.264,.715,.08],[x+s*.236,.715,.11]],.009)
        for(const z of [-.16,.16]) b.tube(m,[[x+s*.211,.08,z*.88],[x+s*.244,.75,z]],.004)
      }
      b.box(m,[.316,.16,.022],[x,.60,.238])
      b.box(rubber,[.41,.02,.41],[x,.01,0])
    }
  }
  if(name==='press_raw') fillGroups(model,5,(p,layer)=>{
    // Pre-cut press blanks match the carried 200 x 120 mm part exactly.
    // Full 1 m sheets implied an impossible size change at pickup.
    const y=.125+layer*.052
    for(const x of [-.30,0,.30])for(const z of [-.27,-.09,.09,.27]){
      for(let i=0;i<4;i++)p.box(sheets[i%3],[.20,.012,.12],[x,y+.006+i*.012,z])
      if(layer===0)p.box(paper,[.10,.002,.035],[x,y-.002,z])
    }
  },true)
  if(name==='press_done') {
    // Real welded wire basket, replacing the old flat alpha mesh panels.
    for(const child of [...body.children]) if(child.isMesh && child.material.name==='wire_mesh') child.removeFromParent()
    for(const z of [-.30,.30]) {
      for(let x=-.375;x<.40;x+=.05) b.box(scale,[.003,.45,.003],[x,.275,z])
      for(let y=.1;y<=.5;y+=.05) b.box(scale,[.80,.003,.003],[0,y,z])
    }
    for(const x of [-.40,.40]) {
      for(let z=-.275;z<.30;z+=.05) b.box(scale,[.003,.45,.003],[x,.275,z])
      for(let y=.1;y<=.5;y+=.05) b.box(scale,[.003,.003,.60],[x,y,0])
    }
    for(const z of [-.30,.30]) b.box(metal,[.82,.018,.018],[0,.50,z])
    for(const x of [-.4,.4]) b.box(metal,[.018,.018,.60],[x,.50,0])
    // Coherent bent U brackets/through holes are built in referenceProps.js.
  }
  if(name==='cnc_raw'){
    body.clear()
    b.box(scale,[1.20,.035,.42],[0,.6225,0]);b.box(metal,[1.16,.006,.39],[0,.643,0])
    for(const x of [-.51,.51])for(const z of [-.15,.15])b.box(scale,[.04,.60,.04],[x,.30,z])
    for(const z of [-.205,.205])b.box(scale,[1.20,.035,.012],[0,.66,z])
    fillGroups(model,4,(_p,i,parent)=>{
      for(const z of [-.10,.10]){const part=createCncPart(false);part.position.set([-.48,-.24,.24,.48][i],.70,z);parent.add(part)}
    },true)
  }
  if(name==='cnc_done')fillGroups(model,4,(_p,group,parent)=>{
    const shelf=group<2?.3:.65,z=group%2===0?-.12:.12
    for(const x of [-.25,0,.25]){
      if(group===3&&x===0)continue // Reserved for the actual operator handoff.
      const part=createCncPart(true);part.position.set(x,shelf+.0385,z);parent.add(part)
    }
  },true)
  if(name==='weld_raw') fillGroups(model,4,(p,layer,parent)=>{
    if(layer<2) {
      // Preserve the steel plate groups; the hollow sections are rebuilt below.
      return
    }
    parent.clear()
    for(let i=0;i<3;i++) {
      const y=.22+(layer-2)*.065,z=-.2+i*.2
      p.add(primer,hollowSection(.06,.003,1.3).rotateY(Math.PI/2).translate(0,y,z))
      for(const s of [-1,1]) p.add(metal,hollowSection(.06,.003,.0008).rotateY(Math.PI/2).translate(s*.6505,y,z))
    }
  },false)
  if(name==='weld_done') fillGroups(model,4,(p,i)=>{
    const y=.04+i*.07
    for(const z of [-.4,.4]) p.add(primer,hollowSection(.05,.003,1).rotateY(Math.PI/2).translate(0,y,z))
    for(const x of [-.475,0,.475]) p.add(primer,hollowSection(.05,.003,.75).translate(x,y,0))
    for(const x of [-.475,0,.475]) for(const z of [-.373,.373]) {
      for(let j=0;j<7;j++) p.add(weld,new TorusGeometry(.003,.0014,3,8,Math.PI).rotateX(-Math.PI/2).translate(x-.02+j*.006,y+.026,z))
    }
  },true)
  if(name==='assy_raw') fillGroups(model,4,(p,i,parent)=>{
    const m=i%2?green:blue,y=i*.23
    openContainer(p,m,.6,.4,.22,[0,y,0],.007,.93)
    p.add(m,ring(.612,.412,.016,.012).translate(0,y+.208,0))
    for(const s of [-1,1]) {
      p.box(rubber,[.14,.032,.003],[0,y+.155,s*.201])
      p.box(m,[.16,.014,.018],[0,y+.176,s*.202])
      for(const x of [-.25,.25]) p.tube(m,[[x*.93,y+.025,s*.188],[x,y+.20,s*.202]],.004)
    }
    const contents=new Group();contents.name="tote_loose_parts";parent.add(contents)
    const parts=detailBuilder(contents,"tote_parts")
    // Keep loose inventory separate so a finished-parts collection tote can be empty.
    for(let j=0;j<6;j++) {
      const x=-.19+(j%3)*.18,z=-.09+Math.floor(j/3)*.18
      parts.cyl(metal,.025,.035,[x,y+.026,z])
      parts.add(scale,new TorusGeometry(.012,.003,4,12).rotateX(Math.PI/2).translate(x,y+.045,z))
    }
    parts.finish()
    tag(p,0,y+.08,.197,.13,.045)
  },true)
  if(name==='assy_done') fillGroups(model,8,(p,k,parent)=>{
    const level=Math.floor(k/4),x=(Math.floor(k%4/2)-.5)*.30,z=(k%2-.5)*.24
    const carton=createShippingCarton();carton.position.set(x,.22+level*.18,z);parent.add(carton)
  },true)
  b.finish()
  model.userData.stockDetail=name
}
