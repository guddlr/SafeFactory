// Standalone image exporter; not imported by the application or production build.
import { Scene, Color, WebGLRenderer, PerspectiveCamera, Vector3, Box3, Group, AmbientLight, DirectionalLight, PMREMGenerator, ACESFilmicToneMapping, SRGBColorSpace } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { createModelInstance } from './modelAppearance.js'
import { createTransferStand } from './transferStand.js'
import { createCleaningTools } from './cleaningMotion.js'
import { createWorkstation } from './workstation.js'
import { createOperationTools } from './workcellMotion.js'

const post=(url,data)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).then(r=>{if(!r.ok)throw Error(`Save failed ${r.status}`)})
const hazards=new Set(['chem_shelf','conveyor','electric_panel','ladder','press'])
function selectTriangles(mesh,test){
 const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone(),pos=geometry.attributes.position,indices=[]
 for(let i=0;i<pos.count;i+=3){const p=new Vector3();for(let j=0;j<3;j++)p.add(new Vector3().fromBufferAttribute(pos,i+j));p.multiplyScalar(1/3);if(test(p,mesh))indices.push(i,i+1,i+2)}
 if(!indices.length)return null
 geometry.setIndex(indices);const result=mesh.clone();result.geometry=geometry.toNonIndexed();geometry.dispose();return result
}
const states={electric_panel:{door:false,door_closed:true,lock:true,puddle:false},press:{power_on:false,power_off:true,lock:false,tag:false},conveyor:{guard:true,guard_removed:false,blocking_box:false,cargo:false},ladder:{outrigger:true}}
try{
 const renderer=new WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:false});renderer.setSize(1280,1280);renderer.setPixelRatio(1);renderer.outputColorSpace=SRGBColorSpace;renderer.toneMapping=ACESFilmicToneMapping;renderer.toneMappingExposure=1.15
 document.body.appendChild(renderer.domElement)
 const scene=new Scene();scene.background=new Color('#ffffff')
 const pmrem=new PMREMGenerator(renderer),environment=new RoomEnvironment();scene.environment=pmrem.fromScene(environment,.04).texture;scene.environmentIntensity=.8;environment.dispose()
 scene.add(new AmbientLight('#ffffff',1.2))
 const key=new DirectionalLight('#fff7ec',3);key.position.set(3,6,5);scene.add(key)
 const fill=new DirectionalLight('#e8f0ff',1.8);fill.position.set(-4,3,-2);scene.add(fill)
 const camera=new PerspectiveCamera(32,1,.001,2000),loader=new GLTFLoader()
 const assets=await fetch('/__meshy_list').then(r=>r.json())
 for(const asset of assets){
  let model
  if(asset.id==='transfer_stand')model=createTransferStand(.9,.45,true)
  else if(asset.id.startsWith('industrial_')){model=createCleaningTools().getObjectByName(asset.id);model.removeFromParent();model.getObjectByName('collected_debris')?.removeFromParent()}
  else if(asset.id==='adjustable_wrench'){model=createOperationTools('maintenance').getObjectByName('operation_hand_tool');model.removeFromParent()}
  else if(asset.id.startsWith('office_')){
   const desk=createWorkstation(new Vector3(0,.57,0),{mid:new Vector3(0,.795,.35),l:new Vector3(.10,.795,.35)},true)
   if(asset.id==='office_desk'||asset.id==='office_monitor'){
    model=new Group();const {top,keyZ}=desk.userData.layout,monitorZ=keyZ+.38
    for(const mesh of desk.children.filter(c=>c.isMesh)){
     if(mesh.name==='office_display'||mesh.name==='office_cursor'){if(asset.id==='office_monitor')model.add(mesh.clone());continue}
     const selected=selectTriangles(mesh,(p,m)=>asset.id==='office_monitor'?p.y>top+.002&&Math.abs(p.x)<.28&&Math.abs(p.z-monitorZ)<.14:p.y<=top+.003&&!/office_plastic|key_plastic|office_rubber/.test(m.material.name))
     if(selected)model.add(selected)
    }
   }
   else{model=desk.getObjectByName(asset.id);if(!model)throw Error('Missing office part '+asset.id);model.removeFromParent()}
  }else{
   const url=`/models/${hazards.has(asset.id)?'hazards':'props'}/${asset.id}.glb`
   model=createModelInstance((await loader.loadAsync(url)).scene,url,true)
   for(const [n,value] of Object.entries(states[asset.id]??{})){const o=model.getObjectByName(n);if(o)o.visible=value}
   if(asset.id==='fire_ext'){
    const single=new Group();model.updateWorldMatrix(true,true)
    model.traverseVisible(mesh=>{if(!mesh.isMesh)return;const selected=selectTriangles(mesh,p=>{p.applyMatrix4(mesh.matrixWorld);return p.x<0&&p.y>.041});if(selected){mesh.matrixWorld.decompose(selected.position,selected.quaternion,selected.scale);single.add(selected)}})
    model=single
   }
  }
  // Exclude hidden alternate states from framing, as well as from rendering.
  model.updateWorldMatrix(true,true)
  const box=new Box3();let triangles=0
  model.traverseVisible(o=>{if(o.isMesh){o.geometry.computeBoundingBox();box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3}})
  if(box.isEmpty())throw Error('Empty asset '+asset.id)
  const size=box.getSize(new Vector3()),center=box.getCenter(new Vector3())
  const wrapper=new Group();wrapper.add(model);wrapper.position.copy(center).multiplyScalar(-1);scene.add(wrapper)
  const corners=[];for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])corners.push(new Vector3(x,y,z).sub(center))
  const views=[['main',new Vector3(.75,.43,1)],['front',new Vector3(0,.12,1)],['back',new Vector3(-.75,.43,-1)]]
  for(const [view,dir] of views){
   dir.normalize();camera.position.copy(dir);camera.lookAt(0,0,0);camera.updateMatrixWorld(true)
   const right=new Vector3(1,0,0).applyQuaternion(camera.quaternion),up=new Vector3(0,1,0).applyQuaternion(camera.quaternion),tan=Math.tan(camera.fov*Math.PI/360)
   let distance=0;for(const p of corners)distance=Math.max(distance,p.dot(dir)+Math.max(Math.abs(p.dot(right)),Math.abs(p.dot(up)))/(tan*.79))
   camera.position.copy(dir).multiplyScalar(distance);camera.near=Math.max(.0001,distance/1000);camera.far=distance*10;camera.updateProjectionMatrix();camera.lookAt(0,0,0)
   renderer.render(scene,camera);await new Promise(requestAnimationFrame);renderer.render(scene,camera)
   await post('/__meshy_save',{id:asset.id,view,png:renderer.domElement.toDataURL('image/png'),size:size.toArray(),triangles:Math.round(triangles)})
  }
  wrapper.removeFromParent()
 }
 await post('/__meshy_done',{ok:true})
}catch(e){await post('/__meshy_error',{message:e.message,stack:e.stack})}
