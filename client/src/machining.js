import {
  BoxGeometry, CircleGeometry, Color, CylinderGeometry, Float32BufferAttribute,
  LOD, Matrix4, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, Texture, TextureLoader, TorusGeometry,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import recipes from './machining.json' with { type: 'json' }

// Rows are in bake order, bottom left first. The mount is in model metres
// [x,y,z,outward axis,width,height]. Parent names track moving parts and stock.
const catalog = new Map(recipes.map((row,i) => [row[0],i]))
const colors = {
  steel: '#b3bbbf', dark: '#495359', gray: '#d1d6d3', green: '#698678',
  blue: '#3d719b', red: '#b53f33', ochre: '#edac39', light: '#f1f0dc',
  wood: '#c89f72', tape: '#cbb087', weld: '#b48974',
}
const cache = new Map()
let surface
function sharedFinish() {
  if (surface) return surface
  const load = name => {
    if (typeof globalThis.document?.createElementNS !== 'function') return new Texture()
    const tex = new TextureLoader().load('/textures/equipment-'+name+'.png')
    tex.anisotropy = 4
    return tex
  }
  // 맨 강철 부품은 금속(1), 칠한 부품·검은 산화 피막은 비금속(0). 중간값은 실제 물체에 없고 CG처럼 보인다.
  // 부품마다 정점 속성 metal 로 넘긴다 (재질 하나로 그대로 한 번에 그린다)
  surface = new MeshStandardMaterial({
    name:'machined_fittings', map:load('shading'), normalMap:load('normal'),
    vertexColors:true, metalness:1, roughness:.47,
  })
  surface.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float metal;\nvarying float vMetal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetal = metal;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vMetal;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vMetal;')
  }
  surface.customProgramCacheKey = () => 'fittings-metal'
  return surface
}

// Reuse one mesh per parent for the repeated components. Dimensions of the
// moving supports differ from the fixed machine frame (e.g. the coil car).
function placements(key, mount) {
  const [x,y,z,axis,w,h] = mount
  switch(key) {
    case 'case_argon': return Array.from({length:16},(_,i)=>{
      const theta=i*Math.PI/8
      return [1.05*Math.sin(theta),1+1.05*Math.cos(theta),z,axis,w,h]
    })
    case 'case_co2bank': return [-.77,.77].flatMap(a=>[.5,1.1].map(b=>[a,b,z,axis,w,h]))
    case 'case_lathe': return [mount,[1.015,y,z,axis,w,h]]
    case 'case_solvent': return Array.from({length:11},(_,i)=>[-.57+i*.12,y,z,axis,w,h])
    case 'chem_shelf': return [.187,.637,1.087,1.537].flatMap(b=>[-x,x].map(a=>[a,b,z,axis,w,h]))
    case 'conveyor': return [-.49,.49].map(a=>[a,y,z,axis,w,h])
    case 'gas_cylinders': return [mount,[-.525,y,z,axis,w,h]]
    case 'ladder': return Array.from({length:5},(_,i)=>[0,.3125+.3*i,.35667-i*.063334,axis,.48-.023*i,h])
    case 'pipeline_opening': return [-.51,.76].map(c=>[x,y,c,axis,w,h])
    case 'bollard': case 'sign_stand': return [-x,x].flatMap(a=>[-z,z].map(c=>[a,y,c,axis,w,h]))
    case 'crane_runway': return [-10.935,10.965].flatMap(a=>[-16,-8,0,8,16].map(c=>[a,y,c,axis,w,h]))
    case 'guard_fence': case 'partition': case 'press_done': case 'wall_sign':
      return [mount,[-x,y,z,axis,w,h]]
    case 'hydrant': return [mount,[x,1.15,z,axis,w,h]]
    case 'pallet_rack': return [-x,x].flatMap(a=>[1.5,3].map(b=>[a,b,z,axis,w,h]))
    case 'sorting_station': return [mount,[x,.786,z,axis,w,h]]
    case 'weld_screen': return Array.from({length:12},(_,i)=>[-.91+i*1.82/11,y,z,axis,w,h])
    default: return [mount]
  }
}

function buildFittings(index) {
  const [key,,kind,,mount,,finish] = recipes[index]
  const circular = ['socket','fan','flange','dial','bearing'].includes(kind)
  const parts = []
  for (const [x,y,z,axis,w,h] of placements(key,mount)) {
    const basis = new Matrix4()
    if (axis==='x') basis.makeRotationY(Math.PI/2)
    if (axis==='y') basis.makeRotationX(-Math.PI/2)
    basis.setPosition(x,y,z)
    const size = Math.min(w,h)
    const depth = Math.max(.00075,Math.min(.009,size*.041))
    const radius = size*.5
    const paint = colors[finish]
    const bright = '#bbc2c4', black = '#333b3e'
    const metallic = new Set([colors.steel, colors.weld, bright])
    function part(g, color, a,b,c, baked=false) {
      const geo = g.index ? g.toNonIndexed() : g
      const uv = geo.attributes.uv
      const rgb = new Float32Array(uv.count*3)
      const tint = new Color(color)
      geo.setAttribute('metal', new Float32BufferAttribute(new Float32Array(uv.count).fill(metallic.has(color)?1:0),1))
      for (let i=0;i<uv.count;i++) {
        tint.toArray(rgb,i*3)
        if (baked) {
          uv.setXY(i, (index%8+.017+.966*uv.getX(i))/8, (Math.floor(index/8)+.017+.966*uv.getY(i))/8)
        } else {
          // Colored metal surfaces use a flat, padded edge of the same tile.
          uv.setXY(i, (index%8+.005)/8,(Math.floor(index/8)+.005)/8)
        }
      }
      geo.setAttribute('color',new Float32BufferAttribute(rgb,3))
      geo.translate(a,b,c).applyMatrix4(basis)
      parts.push(geo)
      if (g!==geo) g.dispose()
    }
    const box = (color,a,b,c,l,t,d) => part(new BoxGeometry(l,t,d),color,a,b,c)
    const disc = (color,a,b,c,r,d,n=20) =>
      part(new CylinderGeometry(r,r,d,n).rotateX(Math.PI/2),color,a,b,c)
    const ring = (color,r,t,c) => part(new TorusGeometry(r,t,5,32),color,0,0,c)
    const face = circular ? new CircleGeometry(radius,40) : new PlaneGeometry(w,h)
    const thin = ['tread','grip','nail','tape','weld'].includes(kind)
    const lip = thin ? Math.min(.0017,depth) : depth
    if (kind==='weld') {
      const seam = new PlaneGeometry(w,h,16,12)
      const p=seam.attributes.position
      for (let i=0;i<p.count;i++) {
        const t=p.getX(i)/w, u=p.getY(i)/h
        p.setZ(i,w*.12*Math.exp(-44*t*t)*(.85+.15*Math.cos(u*39)))
      }
      seam.computeVertexNormals()
      part(seam,colors.weld,0,0,.00022,true)
      continue
    }
    if (circular) disc(black,0,0,lip*.40,radius,lip*1.12,40)
    else box(thin?paint:black,0,0,lip*.4,w,h,lip*1.12)
    part(face,paint,0,0,lip,true)
    const bolt = (a,b,r) => {
      disc(black,a,b,lip+r*.08,r*1.33,r*.25,10)
      disc(bright,a,b,lip+r*.35,r,r*.6,6)
    }
    if (kind==='fan') {
      ring(bright,radius*.92,radius*.029,lip)
      disc(black,0,0,lip*1.2,radius*.195,lip*.85)
      // Pressed protective wires stand clear of the recessed blades.
      for (const scale of [.33,.56,.78]) ring(black,radius*scale,radius*.012,lip*1.38)
      for (let i=0;i<3;i++) part(new BoxGeometry(radius*1.78,radius*.018,lip*.28).rotateZ(i*Math.PI/3),black,0,0,lip*1.48)
      for (let i=0;i<4;i++) {
        const theta=i*Math.PI/2+Math.PI/4
        bolt(Math.cos(theta)*radius*.85,Math.sin(theta)*radius*.85,radius*.045)
      }
    } else if (kind==='dial') {
      ring(bright,radius*.922,radius*.069,lip)
      disc(black,0,0,lip*1.1,radius*.077,lip*.57)
      for(let i=0;i<9;i++){
        const theta=(i-4)*Math.PI/5
        part(new BoxGeometry(radius*.024,radius*.146,lip*.19).translate(0,radius*.705,0).rotateZ(theta),black,0,0,lip*1.09)
      }
    } else if (circular) {
      ring(bright,radius*.88,radius*.056,lip)
      if (kind!=='socket') disc(bright,0,0,lip*1.36,radius*.342,lip,6)
      if (kind==='bearing') ring(black,radius*.46,radius*.024,lip*1.2)
    } else if (kind==='hinge') {
      for (let i=-1;i<=1;i++) part(new CylinderGeometry(w*.105,w*.105,h*.30,14),bright,0,i*h*.31,lip)
    } else if (kind==='hatch') {
      const px = w*.245
      for (const s of [-1,1]) {
        box(bright,px,h*(.045+s*.075),lip*2,w*.045,h*.024,lip*2.5)
        box(bright,-w*.362,h*.235*s,lip,w*.052,h*.096,lip)
      }
      box(bright,px,h*.045,lip*3.2,w*.036,h*.18,lip)
      for(const a of [-1,1]) for(const b of [-1,1]) bolt(a*w*.412,b*h*.412,size*.014)
    } else if (kind==='vent') {
      const seed=Array.from(key).reduce((acc,ch)=>acc+ch.charCodeAt(0),0)
      const count=Math.max(4,Math.min(12,Math.round((4+seed%4)*h/w+3)))
      for (let i=0;i<count;i++) {
        const dy=h*.704/count
        part(new BoxGeometry(w*.69,dy*.19,lip*.8).rotateX(-.48),paint,0,-h*.352+dy*(i+.28),lip*1.26)
      }
    } else if (['brace','splice','clamp'].includes(kind)) {
      for (const a of [-1,1]) for (const b of [-1,1]) bolt(a*w*.412,b*h*.412,size*.049)
    }
  }
  const geometry = mergeGeometries(parts)
  parts.forEach(g=>g.dispose())
  return geometry
}

export function addMachining(model,key) {
  const index=catalog.get(key)
  if (index===undefined || model.getObjectByName('finish_'+key)) return model
  const parentName=recipes[index][5]
  const parent=parentName ? model.getObjectByName(parentName) : model
  if (!parent) return model
  if (!cache.has(key)) {
    const geometry=buildFittings(index)
    geometry.computeBoundingSphere()
    cache.set(key,geometry)
  }
  const mesh = new Mesh(cache.get(key),sharedFinish())
  mesh.name='finish_'+key
  mesh.userData.noCollide=true
  mesh.receiveShadow=true
  mesh.raycast=()=>{}
  // Survey coordinates refer to the model in its original rest pose.
  // Invert the parent only once so later animation still moves this part.
  model.updateMatrixWorld(true)
  const lod=new LOD()
  lod.name='fittings_'+key
  lod.userData.noCollide=true
  const {center,radius}=mesh.geometry.boundingSphere
  lod.position.copy(center)
  mesh.position.copy(center).negate()
  lod.applyMatrix4(new Matrix4().copy(parent.matrixWorld).invert().multiply(model.matrixWorld))
  // Keep the original equipment visible at every distance. Cull only fine
  // fittings, with extra range for hardware spread over a long beam.
  const [,,,,w,h]=recipes[index][4]
  const distance=radius+Math.min(18,Math.max(3,Math.max(w,h)*40))
  lod.addLevel(mesh,0)
  lod.addLevel(new Object3D(),distance,.12)
  parent.add(lod)
  return model
}
