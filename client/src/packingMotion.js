import {Group,Mesh,MeshStandardMaterial,BoxGeometry,Vector3,Quaternion} from 'three'
import {detailBuilder} from './referenceProps.js'
import {createConveyorTools,updateConveyorProduct} from './conveyorMotion.js'
import {gripTool} from './handGrip.js'
import {lookAtWorkTarget} from './workerPose.js'

const paint=new MeshStandardMaterial({name:'packing_frame',color:'#31596b',metalness:.35,roughness:.6})
const steel=new MeshStandardMaterial({name:'packing_roller',color:'#a3adb2',metalness:.8,roughness:.35})
const wood=new MeshStandardMaterial({name:'packing_top',color:'#b79c72',roughness:.85})
const dark=new MeshStandardMaterial({name:'packing_rubber',color:'#303b3b',roughness:.9})
const paper=new MeshStandardMaterial({name:'packing_paper',color:'#eee9da',roughness:.9})
const smooth=value=>{const blend=Math.max(0,Math.min(1,value));return blend*blend*(3-2*blend)}
const mix=(first,last,blend)=>first.map((value,index)=>value+(last[index]-value)*smooth(blend))

export const PACKING_COUNT=6,PACKING_DURATION=34
export const PACKING_DOCK=[.49,1.04,.16]
export function packingStockPosition(index,finished=false){
 const column=((index%2)+2)%2,layer=finished?Math.floor((index+2)/2):2-Math.floor(index/2)
 return [(finished?1.25:-1.25)+(column?.17:-.17),(finished?.64:.84)+layer*(finished?.19:.23),.12]
}
export function packingCycle(time,phase=0){
 const total=Math.max(0,time+phase),item=Math.min(PACKING_COUNT-1,Math.floor(total/PACKING_DURATION))
 const done=total>=PACKING_COUNT*PACKING_DURATION,elapsed=done?34:total%PACKING_DURATION
 const source=packingStockPosition(item),destination=packingStockPosition(item,true),table=[0,1.01,.18]
 const cycle={t:elapsed,item,done,worker:[source[0],0,.68],yaw:Math.PI,role:'pack',visible:!done,cartonVisible:!done,turn:0,close:0,carton:source,stage:'reach',holding:false,gun:PACKING_DOCK.slice(),tape:0,handBlend:1}
 const transport=(from,to,start,end)=>mix(from,to,(elapsed-start)/(end-start))
 if(elapsed<2){cycle.worker=transport([0,0,.68],[source[0],0,.68],0,2);cycle.handBlend=smooth(elapsed/2)}
 else if(elapsed<4){cycle.stage='lift';cycle.carton=transport(source,[source[0],1.38,.24],2,4);cycle.holding=true}
 else if(elapsed<7){cycle.stage='carry';cycle.worker=transport([source[0],0,.68],[0,0,.68],4,7);cycle.carton=transport([source[0],1.38,.24],[0,1.38,.24],4,7);cycle.holding=true}
 else if(elapsed<9){cycle.stage='set';cycle.worker=[0,0,.68];cycle.carton=transport([0,1.38,.24],table,7,9);cycle.holding=true}
 else if(elapsed<13){cycle.stage='fold';cycle.worker=[0,0,.68];cycle.carton=table;cycle.close=smooth((elapsed-9)/4)}
 else if(elapsed<15){cycle.stage='take_tape';cycle.worker=[0,0,.68];cycle.carton=table;cycle.close=1;cycle.gun=transport(PACKING_DOCK,[0,1.18,.065],13,15)}
 else if(elapsed<18){cycle.stage='seal';cycle.worker=[0,0,.68];cycle.carton=table;cycle.close=1;cycle.tape=smooth((elapsed-15)/3);cycle.gun=[0,1.18,.065+.225*cycle.tape]}
 else if(elapsed<20){cycle.stage='put_tape';cycle.worker=[0,0,.68];cycle.carton=table;cycle.close=1;cycle.tape=1;cycle.gun=transport([0,1.18,.29],PACKING_DOCK,18,20)}
 else if(elapsed<22){cycle.stage='grasp';cycle.worker=[0,0,.68];cycle.carton=table;cycle.close=1;cycle.tape=1}
 else if(elapsed<24){cycle.stage='lift';cycle.worker=[0,0,.68];cycle.carton=transport(table,[0,1.25,.24],22,24);cycle.close=1;cycle.tape=1;cycle.holding=true}
 else if(elapsed<27){cycle.stage='carry';cycle.worker=transport([0,0,.68],[destination[0],0,.68],24,27);cycle.carton=transport([0,1.25,.24],[destination[0],1.25,.24],24,27);cycle.close=1;cycle.tape=1;cycle.holding=true}
 else if(elapsed<29){cycle.stage='set';cycle.worker=[destination[0],0,.68];cycle.carton=transport([destination[0],1.25,.24],destination,27,29);cycle.close=1;cycle.tape=1;cycle.holding=true}
 else {cycle.stage=done?'complete':'return';cycle.worker=done?[0,0,.68]:transport([destination[0],0,.68],[0,0,.68],31,34);cycle.carton=destination;cycle.close=1;cycle.tape=1;cycle.handBlend=1-smooth((elapsed-29)/2)}
 cycle.holdingCarton=cycle.holding;cycle.part=[cycle.carton[0],cycle.carton[1]-.035,cycle.carton[2]]
 return cycle
}

export function configurePackingBench(model){
 if(model.getObjectByName('shipping_packing_bench'))return
 model.traverse(object=>{if(object.isMesh)object.visible=false})
 const root=new Group();root.name='shipping_packing_bench';model.add(root)
 root.userData.collisionBoxes=[{min:[-.91,0,-.44],max:[.91,1.95,.44]},...[-1.25,1.25].map(center=>({min:[center-.38,0,-.25],max:[center+.38,1.45,.40]}))]
 const build=detailBuilder(root,'packing_bench')
 for(const xpos of [-.84,.84])for(const zpos of [-.34,.34]){
  build.box(paint,[.055,.86,.055],[xpos,.45,zpos]);build.box(dark,[.09,.025,.09],[xpos,.02,zpos])
 }
 build.box(wood,[1.82,.045,.84],[0,.8975,0])
 build.box(paint,[1.7,.035,.70],[0,.24,0])
 build.box(dark,[.76,.004,.54],[-.20,.922,.09])
 for(const xpos of [-.76,.76]){
  build.box(paint,[.035,1.05,.035],[xpos,1.42,-.38])
  for(let index=0;index<10;index++)build.box(dark,[.012,.018,.002],[xpos,1.02+index*.07,-.36])
 }
 build.box(wood,[1.6,.025,.26],[0,1.70,-.38])
 build.box(paint,[1.64,.035,.05],[0,1.95,-.25]);build.box(paper,[1.45,.008,.035],[0,1.93,-.25])
 build.cyl(wood,.10,.63,[0,1.49,-.38],[0,0,Math.PI/2]);build.cyl(steel,.012,.78,[0,1.49,-.38],[0,0,Math.PI/2])
 build.box(paper,[.60,.20,.003],[0,1.37,-.28])
 for(const xpos of [-.7,-.35,0,.35,.7])build.box(paint,[.012,.32,.56],[xpos,.41,-.035])
 build.box(paint,[.14,.025,.18],[.49,.935,.16])
 for(const center of [-1.25,1.25]){
  build.box(paint,[.76,.035,.65],[center,center<0?.7325:.5325,.075])
  for(const xpos of [-.31,.31])for(const zpos of [-.18,.33]){
   build.box(paint,[.035,center<0?.69:.49,.035],[center+xpos,center<0?.37:.27,zpos]);build.box(dark,[.065,.025,.065],[center+xpos,.0125,zpos])
  }
  build.box(center<0?wood:paper,[.38,.13,.005],[center,.43,.405])
  if(center<0){
   for(const height of [.9625,1.1925])build.box(paint,[.76,.035,.65],[center,height,.075])
   for(const xpos of [-.36,.36])build.box(paint,[.025,.68,.025],[center+xpos,.88,-.23])
  }
 }
 build.box(dark,[.25,.13,.19],[-.58,.985,-.23])
 build.box(paper,[.13,.003,.18],[-.58,.924,-.06])
 for(let index=0;index<12;index++)build.box(dark,[.003,.001,.035],[-.63+index*.009,.926,-.055])
 for(let index=0;index<5;index++)build.box(wood,[.45,.012,.32],[-.40,.27+index*.015,0])
 build.box(paper,[.42,.12,.28],[.35,.32,0])
 build.finish();return root
}

export function createPackingTools(){
 const root=createConveyorTools();root.name='shipping_packing_tools'
 const gun=new Group();gun.name='packing_tape_gun';root.add(gun)
 const build=detailBuilder(gun,'packing_tape_gun')
 build.box(paint,[.035,.10,.065],[0,0,0]);build.box(steel,[.04,.014,.15],[0,-.07,.035])
 build.cyl(wood,.045,.05,[0,.035,-.04],[0,0,Math.PI/2]);build.cyl(dark,.018,.052,[0,.035,-.04],[0,0,Math.PI/2]);build.cyl(dark,.018,.06,[0,-.068,.065],[0,0,Math.PI/2]);build.finish()
 const label=new Mesh(new BoxGeometry(.09,.002,.07),paper);label.name='packing_label';label.position.set(.065,.098,0);root.getObjectByName('packing_carton').add(label)
 const barcode=detailBuilder(label,'shipping_barcode')
 for(let index=0;index<10;index++)barcode.box(dark,[.002,.001,.027],[-.034+index*.007,.002,0]);barcode.finish()
 for(let index=-2;index<PACKING_COUNT;index++){
  const stock=root.getObjectByName('packing_carton').clone(true);stock.name='packing_stock_'+index;root.add(stock)
  const product=root.getObjectByName('conveyor_product').clone();product.name='stock_product';product.position.set(0,-.035,0);stock.add(product)
 }
 return root
}

function setClosure(carton,close,tape){
 for(const sign of [-1,1])carton.getObjectByName('carton_flap_'+sign).rotation.z=sign*Math.PI*(.92+.08*close)
 const strip=carton.getObjectByName('carton_tape');strip.visible=tape>0;strip.scale.z=Math.max(.001,tape);strip.position.z=-.1125*(1-tape)
 carton.getObjectByName('packing_label').visible=false
}

export function updatePackingWorker(root,worker,bones,operation,time){
 const cycle=packingCycle(time,operation.phase),frame=worker.parent
 worker.position.set(...cycle.worker);worker.rotation.y=cycle.yaw
 const previous=packingCycle(Math.max(0,time-.02),operation.phase),speed=(cycle.worker[0]-previous.worker[0])/.02
 const step=Math.sin(time*8)*Math.min(1,Math.abs(speed)*2)
 for(const [side,sign] of [['Left',1],['Right',-1]]){
  bones[side+'UpLeg']?.rotateZ(sign*step*.09);bones[side+'Leg']?.rotateX(Math.abs(step)*.08)
 }
 bones.Spine?.rotateX(cycle.stage==='complete'?.04:.55+.5*smooth((1.05-cycle.carton[1])/.4)*cycle.handBlend);worker.updateWorldMatrix(true,true)
 updateConveyorProduct(root,frame,cycle)
 const carton=root.getObjectByName('packing_carton'),gun=root.getObjectByName('packing_tape_gun')
 setClosure(carton,cycle.close,cycle.tape)
 const orientation=root.getWorldQuaternion(new Quaternion()).invert().multiply(frame.getWorldQuaternion(new Quaternion()))
 for(let index=-2;index<PACKING_COUNT;index++){
  const stock=root.getObjectByName('packing_stock_'+index),finished=index<cycle.item||cycle.done
  stock.visible=index!==cycle.item||cycle.done
  stock.position.copy(root.worldToLocal(frame.localToWorld(new Vector3(...packingStockPosition(index,finished)))))
  stock.quaternion.copy(orientation);setClosure(stock,finished?1:0,finished?1:0)
 }
 gun.visible=true;gun.position.copy(root.worldToLocal(frame.localToWorld(new Vector3(...cycle.gun))));gun.quaternion.copy(orientation);gun.updateWorldMatrix(true,true)
 const forward=new Vector3(0,0,-1).transformDirection(frame.matrixWorld)
 const toWorld=point=>frame.localToWorld(new Vector3(...point))
 for(const [side,sign] of [['Right',1],['Left',-1]]){
  const resting=[cycle.worker[0]+sign*.24,1.0,.44]
  let target=mix(resting,[cycle.carton[0]+sign*.15,cycle.carton[1],cycle.carton[2]],cycle.handBlend)
  if(cycle.stage==='fold'){
   target=mix([sign*.15,1.01,.18],[sign*.15*(1-cycle.close),1.12,.18],(cycle.t-9)/.6)
   if(cycle.t>12)target=mix(target,side==='Right'?PACKING_DOCK:[-.14,1.10,.18],cycle.t-12)
  }
  if(['take_tape','seal','put_tape'].includes(cycle.stage))target=side==='Right'?cycle.gun:[-.14,1.10,.18]
  if(cycle.stage==='grasp')target=mix(side==='Right'?PACKING_DOCK:[-.14,1.10,.18],[sign*.15,1.01,.18],(cycle.t-20)/2)
  gripTool(bones,side,toWorld(target),new Vector3(0,-1,0),forward,false,.8,cycle.holding?'grip':'relaxed')
 }
 if(!cycle.done)lookAtWorkTarget(bones,toWorld(cycle.carton))
 return cycle
}
