import { readFile, writeFile, readdir } from 'node:fs/promises'
import { Box3, Texture } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { createModelInstance } from './src/modelAppearance.js'
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(()=>({name:'no-images',loadTexture:()=>Promise.resolve(new Texture())}))
const out={}
const library=JSON.parse(await readFile(new URL('../data/library/hazards.json',import.meta.url),'utf8'))
for(const dir of ['props','hazards'])for(const file of await readdir(new URL(`./public/models/${dir}/`,import.meta.url))){
  if(!file.endsWith('.glb'))continue
  const bytes=await readFile(new URL(`./public/models/${dir}/${file}`,import.meta.url))
  const source=(await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene
  const model=createModelInstance(source,file);model.updateMatrixWorld(true)
  const b=new Box3().setFromObject(model)
  out[file.replace('.glb','')]=[b.min.x,b.max.x,b.min.z,b.max.z].map(n=>+n.toFixed(4))
  const safe=library.find(h=>h.model===`${dir}/${file}`)?.safe_state
  if(safe){
    for(const [name,visible]of Object.entries(safe)){const node=model.getObjectByName(name);if(node)node.visible=visible}
    const box=new Box3();model.traverseVisible(o=>{if(o.isMesh){o.geometry.computeBoundingBox();box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))}})
    out[file.replace('.glb','')+':safe']=[box.min.x,box.max.x,box.min.z,box.max.z].map(n=>+n.toFixed(4))
  }
}
await writeFile(new URL('../tools/maps/model_bounds.json',import.meta.url),JSON.stringify(out,null,2)+'\n')
console.log(`Exported ${Object.keys(out).length} detailed model envelopes`)
