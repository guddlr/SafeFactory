import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { mkdir, writeFile } from 'node:fs/promises'

// GLTFExporter uses this browser interface when serializing its binary buffer.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const dir = new URL('../public/models/coaches/', import.meta.url)
await mkdir(dir, { recursive: true })
function material(color, metalness = .22, roughness = .38, glow = false) {
  return new T.MeshStandardMaterial({ color, metalness, roughness, emissive: glow ? color : 0, emissiveIntensity: .6 })
}
const ivory = material(0xe4dfcd), black = material(0x26323a), rubber = material(0x101e27)
const silver = material(0x97a8af,.68), glass = material(0x164459,.65,.12)
const mint = material(0x71f4ce,.15,.25,true), yellow = material(0xf7af39), orange = material(0xdf784d)
let root
function mesh(shape, mat, x, y, z, parent=root) {
  const m = new T.Mesh(shape,mat)
  m.position.set(x,y,z)
  parent.add(m)
  return m
}
function box(x,y,z,w,h,d,mat,r=.04) {
  return mesh(new RoundedBoxGeometry(w,h,d,3,r),mat,x,y,z)
}
function sphere(x,y,z,w,h,d,mat) {
  const m=mesh(new T.SphereGeometry(1,40,28),mat,x,y,z)
  m.scale.set(w,h,d)
  return m
}
function disk(x,y,z,r,d,mat) {
  const m=mesh(new T.CylinderGeometry(r,r,d,48),mat,x,y,z)
  m.rotation.x=Math.PI/2
  return m
}
function ring(x,y,z,r,t,mat) {
  return mesh(new T.TorusGeometry(r,t,12,64),mat,x,y,z)
}
function lens(x,y,z,r) {
  disk(x,y,z,r,.16,black)
  ring(x,y,z+.084,r*.91,r*.065,silver)
  disk(x,y,z+.09,r*.77,.04,rubber)
  sphere(x,y,z+.117,r*.62,r*.62,.052,glass)
  ring(x,y,z+.15,r*.33,r*.029,mint)
  sphere(x-r*.16,y+r*.18,z+.163,r*.12,r*.075,.018,ivory)
}
function vents(x,y,z,count) {
  for(let i=0;i<count;i++) box(x+i*.083,y,z,.037,.12,.022,rubber,.012)
}
function pod() {
  sphere(0,0,0,.65,.59,.55,ivory)
  sphere(0,-.02,.22,.59,.43,.39,black)
  lens(0,0,.56,.306)
  for(const s of [-1,1]) {
    sphere(s*.61,.03,-.04,.12,.25,.23,orange)
    box(s*.49,.48,-.04,.066,.34,.085,black).rotation.z=-s*.32
    sphere(s*.54,.64,-.04,.058,.058,.058,mint)
  }
  box(0,-.47,.24,.21,.038,.055,mint)
}
function field() {
  box(0,0,0,1.39,.74,.79,yellow,.14)
  box(0,.035,.365,1.23,.57,.15,black,.10)
  lens(-.24,.045,.47,.232)
  vents(.10,-.07,.45,4)
  box(.235,.165,.45,.29,.042,.025,mint)
  for(const s of [-1,1]) {
    box(s*.54,-.40,-.03,.21,.17,.65,rubber)
    box(s*.39,.44,-.06,.10,.20,.14,black)
    for(const y of [-.19,.22]) disk(s*.53,y,.44,.034,.024,silver)
  }
  box(0,.53,-.06,.87,.088,.15,black)
}
function orbit() {
  sphere(0,-.02,0,.40,.40,.40,black)
  lens(0,-.02,.34,.223)
  const hoop=ring(0,.01,-.03,.63,.082,ivory)
  hoop.rotation.set(.48,-.16,-.26)
  for(const s of [-1,1]) {
    box(s*.465,-s*.08,0,.24,.105,.12,silver)
    sphere(s*.60,-s*.10,.01,.135,.17,.15,orange)
    disk(s*.60,-s*.10,.14,.053,.023,mint)
  }
  box(0,-.41,0,.13,.10,.16,ivory)
}
for(const [name,build] of Object.entries({pod,field,orbit})) {
  root=new T.Group()
  root.name=name
  build()
  const glb=await new GLTFExporter().parseAsync(root,{binary:true})
  await writeFile(new URL(name+'.glb',dir),Buffer.from(glb))
}
