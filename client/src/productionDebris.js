import { Group, InstancedMesh, MeshStandardMaterial, BoxGeometry, TorusGeometry, IcosahedronGeometry, Object3D, Vector3 } from 'three'
import { cleaningCycle, cleaningPoint, cleaningToolPose } from './cleaningMotion.js'
const mats={filings:new MeshStandardMaterial({color:'#9ca8b0',metalness:.8,roughness:.5}),swarf:new MeshStandardMaterial({color:'#a9b2b6',metalness:.88,roughness:.32}),offcut:new MeshStandardMaterial({color:'#666e73',metalness:.7,roughness:.6}),slag:new MeshStandardMaterial({color:'#44423e',metalness:.3,roughness:.85}),paper:new MeshStandardMaterial({color:'#b6a489',roughness:.95})}
const dummy=new Object3D()
export function createDebris(config){
  const root=new Group();root.name='production_debris';root.userData.particles=[];root.userData.lastTime=-1;root.userData.collected=0
  for(const [index,patch] of config.patches.entries()){
    const geometry=patch.kind==='swarf'?new TorusGeometry(.012,.0025,4,9,Math.PI*1.65):patch.kind==='slag'?new IcosahedronGeometry(.014,0):new BoxGeometry(patch.kind==='paper'?.07:patch.kind==='offcut'?.045:.025,.004,patch.kind==='paper'?.04:.012)
    const mesh=new InstancedMesh(geometry,mats[patch.kind],40);mesh.name=`debris_patch_${index}`;mesh.frustumCulled=false;mesh.receiveShadow=true;root.add(mesh)
    let seed=index*173+29;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    const c={worker:[patch.stand[0],0,patch.stand[1]],yaw:patch.yaw*Math.PI/180}
    for(let i=0;i<40;i++){
      const original=cleaningPoint(c,[(random()-.5)*.50,.013,.65+random()*.23])
      const particle={mesh,index:i,patch:index,original,position:original.clone(),rotation:random()*Math.PI*2,size:.6+random()*.8,hit:null,hidden:false,respawnAt:Infinity}
      root.userData.particles.push(particle);draw(particle)
    }
    mesh.instanceMatrix.needsUpdate=true
  }
  return root
}
function draw(p){dummy.position.copy(p.position);dummy.rotation.set(.15,p.rotation,.08);dummy.scale.setScalar(p.hidden?0:p.size);dummy.updateMatrix();p.mesh.setMatrixAt(p.index,dummy.matrix)}
function swept(p,a,b){
  // Match the actual 31 cm bristle fan, including motion between rendered frames.
  const dx=b.x-a.x,dz=b.z-a.z,den=dx*dx+dz*dz,f=den?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/den)):0
  return Math.hypot(p.x-a.x-dx*f,p.z-a.z-dz*f)<.16
}
export function advanceDebris(root,config,time){
  const c=cleaningCycle(config,time),pose=cleaningToolPose(c),brush=cleaningPoint(c,pose.broom),pan=cleaningPoint(c,[pose.pan[0],.045,pose.pan[2]])
  const old=root.userData.previousBrush??brush,same=root.userData.previousPatch===c.patch&&time-root.userData.lastTime<.3
  for(const p of root.userData.particles){
    if(!p.hidden&&p.hit==null&&c.sweeping&&pose.contact&&p.patch===c.patch&&swept(p.position,same?old:brush,brush)){
      p.hit=time;p.hitFrom=p.position.clone();p.destination=pan.clone();p.respawnAt=time+90+p.index*1.3
    }
    if(p.hit!=null&&!p.hidden){
      const f=Math.max(0,Math.min(1,(time-p.hit)/.45));p.position.copy(p.hitFrom).lerp(p.destination,f)
      if(f===1){p.hidden=true;root.userData.collected++}
    }
    if(p.hidden&&time>p.respawnAt&&Math.hypot(c.worker[0]-p.original.x,c.worker[2]-p.original.z)>4){p.hidden=false;p.hit=null;p.position.copy(p.original)}
    draw(p)
  }
  for(const mesh of root.children)mesh.instanceMatrix.needsUpdate=true
  root.userData.previousBrush=brush;root.userData.previousPatch=c.patch;root.userData.lastTime=time
  return c
}
export function disposeDebris(root){for(const mesh of root.children)mesh.geometry.dispose()}
