import { Box3, Vector3 } from 'three'
import { buildColliders } from './playerCollision.js'

const CELL=.4,BUCKET=2,RADIUS=.28
const sceneCache=new WeakMap()
const key=(x,z)=>`${x},${z}`

export function workerColliders(scene){
 const boxes=buildColliders(scene).boxes
 const visit=node=>{
  if(!node.visible)return
  if(node.name==='climb_stairs'||node.name==='climb_ladder'){
   const bounds=new Box3().setFromObject(node)
   if(!bounds.isEmpty())boxes.push({cx:(bounds.min.x+bounds.max.x)/2,cz:(bounds.min.z+bounds.max.z)/2,ax:1,az:0,ha:(bounds.max.x-bounds.min.x)/2,hb:(bounds.max.z-bounds.min.z)/2,y0:bounds.min.y,y1:bounds.max.y})
   return
  }
  for(const child of node.children)visit(child)
 }
 visit(scene)
 return boxes
}

export function navigationField(boxes,feet=0,radius=.36,docks=[]){
 const buckets=new Map(),blocked=new Map()
 for(const box of boxes){
  if(box.y1<feet+.25||box.y0>feet+1.8)continue
  const width=Math.abs(box.ax)*box.ha+Math.abs(box.az)*box.hb+radius
  const depth=Math.abs(box.az)*box.ha+Math.abs(box.ax)*box.hb+radius
  for(let x=Math.floor((box.cx-width)/BUCKET);x<=Math.floor((box.cx+width)/BUCKET);x++)for(let z=Math.floor((box.cz-depth)/BUCKET);z<=Math.floor((box.cz+depth)/BUCKET);z++){
   const id=key(x,z);if(!buckets.has(id))buckets.set(id,[]);buckets.get(id).push(box)
  }
 }
 const clearanceAt=(x,z)=>{
  const distance=docks.reduce((nearest,dock)=>Math.min(nearest,Math.hypot(x-dock.x,z-dock.z)),Infinity)
  return RADIUS+(radius-RADIUS)*Math.min(1,Math.max(0,(distance-.8)/.5))
 }
 const free=(x,z)=>{
  const clearance=clearanceAt(x,z)
  if(Math.abs(x)>11.4-clearance||Math.abs(z)>19.4-clearance)return false
  for(const box of buckets.get(key(Math.floor(x/BUCKET),Math.floor(z/BUCKET)))??[]){
   const dx=x-box.cx,dz=z-box.cz,along=dx*box.ax+dz*box.az,across=-dx*box.az+dz*box.ax
   if(Math.abs(along)<box.ha+clearance&&Math.abs(across)<box.hb+clearance)return false
  }
  return true
 }
 const cellFree=(x,z)=>{const id=key(x,z);if(!blocked.has(id))blocked.set(id,free(x*CELL,z*CELL));return blocked.get(id)}
 const clear=(from,to)=>{
  if(!free(from.x,from.z)||!free(to.x,to.z))return false
  const count=docks.length?Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.1)):1
  for(let step=0;step<count;step++){
   const startX=from.x+(to.x-from.x)*step/count,startZ=from.z+(to.z-from.z)*step/count
   const endX=from.x+(to.x-from.x)*(step+1)/count,endZ=from.z+(to.z-from.z)*(step+1)/count
   const clearance=Math.max(clearanceAt(startX,startZ),clearanceAt(endX,endZ)),checked=new Set()
   for(let bucketX=Math.floor(Math.min(startX,endX)/BUCKET);bucketX<=Math.floor(Math.max(startX,endX)/BUCKET);bucketX++)for(let bucketZ=Math.floor(Math.min(startZ,endZ)/BUCKET);bucketZ<=Math.floor(Math.max(startZ,endZ)/BUCKET);bucketZ++){
    for(const box of buckets.get(key(bucketX,bucketZ))??[]){
     if(checked.has(box))continue
     checked.add(box)
     const offsetX=startX-box.cx,offsetZ=startZ-box.cz,deltaX=endX-startX,deltaZ=endZ-startZ
     let enter=0,leave=1
     for(const [origin,delta,half]of [[offsetX*box.ax+offsetZ*box.az,deltaX*box.ax+deltaZ*box.az,box.ha+clearance],[-offsetX*box.az+offsetZ*box.ax,-deltaX*box.az+deltaZ*box.ax,box.hb+clearance]]){
      if(Math.abs(delta)<1e-10){if(Math.abs(origin)>=half){enter=2;break}}
      else{const first=(-half-origin)/delta,last=(half-origin)/delta;enter=Math.max(enter,Math.min(first,last));leave=Math.min(leave,Math.max(first,last))}
     }
     if(enter<leave-1e-9)return false
    }
   }
  }
  return true
 }
 return {free,cellFree,clear}
}

function push(heap,node){
 heap.push(node);let index=heap.length-1
 while(index>0){const parent=(index-1)>>1;if(heap[parent].score<=node.score)break;heap[index]=heap[parent];index=parent}
 heap[index]=node
}
function pop(heap){
 const first=heap[0],last=heap.pop();if(!heap.length)return first
 let index=0
 while(index*2+1<heap.length){let child=index*2+1;if(child+1<heap.length&&heap[child+1].score<heap[child].score)child++;if(heap[child].score>=last.score)break;heap[index]=heap[child];index=child}
 heap[index]=last;return first
}

export function planWorkerPath(start,goal,field){
 if(!field.free(start.x,start.z)||!field.free(goal.x,goal.z))return []
 if(field.clear(start,goal))return [goal.clone()]
 const heap=[],costs=new Map(),closed=new Set()
 const startX=Math.round(start.x/CELL),startZ=Math.round(start.z/CELL)
 for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
  const x=startX+dx,z=startZ+dz,point=new Vector3(x*CELL,start.y,z*CELL)
  if(!field.cellFree(x,z)||!field.clear(start,point))continue
  const cost=start.distanceTo(point),node={x,z,cost,score:cost+point.distanceTo(goal),parent:null}
  costs.set(key(x,z),cost);push(heap,node)
 }
 let end=null
 while(heap.length&&closed.size<6000){
  const node=pop(heap),id=key(node.x,node.z);if(closed.has(id))continue;closed.add(id)
  const point=new Vector3(node.x*CELL,start.y,node.z*CELL)
  if(point.distanceTo(goal)<CELL*2&&field.clear(point,goal)){end=node;break}
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
   if(!dx&&!dz)continue
   const x=node.x+dx,z=node.z+dz,nextId=key(x,z)
   if(closed.has(nextId)||!field.cellFree(x,z))continue
   const next=new Vector3(x*CELL,start.y,z*CELL)
   if(!field.clear(point,next))continue
   const cost=node.cost+CELL*Math.hypot(dx,dz)
   if(cost>=(costs.get(nextId)??Infinity))continue
   costs.set(nextId,cost);push(heap,{x,z,cost,score:cost+next.distanceTo(goal),parent:node})
  }
 }
 if(!end)return []
 const path=[goal.clone()]
 for(let node=end;node;node=node.parent)path.unshift(new Vector3(node.x*CELL,start.y,node.z*CELL))
 const smooth=[];let anchor=start,index=0
 while(index<path.length){let far=index;while(far+1<path.length&&field.clear(anchor,path[far+1]))far++;smooth.push(path[far]);anchor=path[far];index=far+1}
 return smooth
}

function sceneField(scene,time,feet,carrying,docks){
 let cached=sceneCache.get(scene)
 if(!cached||time-cached.time>=1){
  scene.updateMatrixWorld(true)
  cached={time,boxes:workerColliders(scene),fields:new Map()};sceneCache.set(scene,cached)
 }
 const id=`${key(Math.round(feet*10),carrying?1:0)}:${docks.map(dock=>key(dock.x,dock.z)).join(';')}`
 if(!cached.fields.has(id))cached.fields.set(id,navigationField(cached.boxes,feet,carrying?.48:.36,docks))
 return cached.fields.get(id)
}

export function resolveWorkerGoal(goal,start,field,docks=[]){
 if(field.free(goal.x,goal.z)||docks.some(dock=>dock.distanceToSquared(goal)<.0001))return goal.clone()
 for(let distance=.1;distance<=.8;distance+=.1){
  const candidates=[]
  for(let angle=0;angle<24;angle++){
   const point=goal.clone().add(new Vector3(Math.cos(angle*Math.PI/12)*distance,0,Math.sin(angle*Math.PI/12)*distance))
   if(field.free(point.x,point.z))candidates.push(point)
  }
  if(candidates.length)return candidates.sort((first,second)=>first.distanceToSquared(start)-second.distanceToSquared(start))[0]
 }
 return goal.clone()
}

export function workerWaypoint(scene,worker,destination,state,time,carrying=false,dockingPoints=[]){
 const start=worker.getWorldPosition(new Vector3()),goal=worker.parent.localToWorld(new Vector3(destination[0],worker.position.y,destination[1]))
 const docks=dockingPoints.map(point=>worker.parent.localToWorld(new Vector3(point[0],worker.position.y,point[1])))
 const field=sceneField(scene,time,start.y,carrying,docks),changed=!state.requestedGoal||state.requestedGoal.distanceToSquared(goal)>.0001||state.carrying!==carrying
 if(changed||!state.goal||!field.free(state.goal.x,state.goal.z))state.goal=resolveWorkerGoal(goal,start,field,docks)
 if(start.distanceTo(state.goal)<.05)return {target:worker.position.clone(),arrived:true,blocked:false}
 while(state.path?.length&&start.distanceTo(state.path[0])<.04)state.path.shift()
 const blocked=state.path?.length&&!field.clear(start,state.path[0])
 if(changed||blocked||(!state.path?.length&&time>=(state.retry??0))){
  state.path=planWorkerPath(start,state.goal,field);state.requestedGoal=goal;state.carrying=carrying;state.retry=time+1
 }
 if(!state.path?.length)return {target:worker.position.clone(),arrived:false,blocked:true}
 return {target:worker.parent.worldToLocal(state.path[0].clone()),arrived:false,blocked:false}
}
