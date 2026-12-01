import {readFile,readdir,writeFile} from 'node:fs/promises'
import {Group,Mesh,BoxGeometry,MeshStandardMaterial} from 'three'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {buildCaseMachine} from '../src/caseMachines.js'
import {updateCaseMachine} from '../src/caseWorkMotion.js'
class FileReaderPolyfill{readAsArrayBuffer(blob){blob.arrayBuffer().then(v=>{this.result=v;this.onloadend?.()})}readAsDataURL(blob){blob.arrayBuffer().then(v=>{this.result=`data:${blob.type};base64,${Buffer.from(v).toString('base64')}`;this.onloadend?.()})}}
globalThis.FileReader=FileReaderPolyfill
const dir=new URL('../../shared/scenarios/',import.meta.url),exporter=new GLTFExporter()
for(const file of await readdir(dir)){
 const sc=JSON.parse(await readFile(new URL(file,dir),'utf8')),h=sc.hazard
 if(!h.program)continue
 const model=buildCaseMachine(h.program)
 updateCaseMachine(model,h.program,0)
 model.userData={}
 for(const name of Object.keys(h.state))if(!model.getObjectByName(name)){
  const g=new Group();g.name=name;g.add(new Mesh(new BoxGeometry(.03,.03,.01),new MeshStandardMaterial({color:'#d4b449'})));g.position.set(1.85,1.2,.01);model.add(g)
 }
 const data=await exporter.parseAsync(model,{binary:true,onlyVisible:false})
 await writeFile(new URL(`../public/models/${h.model}`,import.meta.url),Buffer.from(data))
 console.log(sc.id,h.program,data.byteLength)
}
