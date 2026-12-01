import {useMemo,useEffect} from 'react'
import {useFrame} from '@react-three/fiber'
import {Group} from 'three'
import {dispatchCycle,shippingSlot} from './dispatchMotion.js'
import {createShippingCarton} from './shippingCarton.js'
import {createConveyorTools,conveyorLineItems,updateConveyorProduct} from './conveyorMotion.js'

// A physical item retains its mesh/identity across all five conveyor sections.
// Station actors solve their hand contacts against this exact shared trajectory.
export default function ConveyorLine({scenario}){
  const setup=useMemo(()=>{
    const frames={}
    for(const spec of [scenario.hazard,...scenario.props])if(spec.operation?.line){
      const frame=new Group();frame.position.set(...spec.pos);frame.rotation.y=spec.yaw*Math.PI/180;frame.updateMatrixWorld(true)
      frames[spec.operation.kind.replace('conveyor_','')]=frame
    }
    const root=new Group(),pool=Array.from({length:20},()=>{const item=createConveyorTools();root.add(item);return item})
    const stored=Array.from({length:6},()=>{const box=createShippingCarton();root.add(box);return box})
    return{frames,root,pool,stored}
  },[scenario])
  useFrame(({clock})=>{
    for(const item of setup.pool)item.visible=false
    const dispatch=dispatchCycle(clock.elapsedTime)
    const active=conveyorLineItems(clock.elapsedTime)
    if(dispatch.cartonVisible)active.push(dispatch)
    for(const c of active){
      const frame=setup.frames[c.role==='dispatch'?'pack':c.role];if(!frame)continue
      const item=setup.pool[((c.item%20)+20)%20];item.visible=true;item.userData.itemId=c.item
      updateConveyorProduct(item,frame,c)
    }
    // Keep six destination slots occupied after hand release; use the same dimensions.
    for(const box of setup.stored)box.visible=false
    let assigned=new Set()
    for(let id=dispatch.item;id>=Math.max(0,dispatch.item-10);id--){
      if(((Math.floor(id/2)%4)+4)%4===3||id===dispatch.item&&dispatch.t<13.9)continue
      const slot=shippingSlot(id),key=slot.join(',');if(assigned.has(key))continue;
      if(id!==dispatch.item&&key===shippingSlot(dispatch.item).join(',')&&dispatch.stage==='deposit')continue
      assigned.add(key)
      const box=setup.stored[assigned.size-1];if(!box)break
      // Current deposited item is still the original moving mesh until the next cycle.
      box.visible=id!==dispatch.item||!dispatch.cartonVisible
      box.position.set(...slot);setup.frames.pack.localToWorld(box.position)
      box.rotation.y=setup.frames.pack.rotation.y
    }
  })
  useEffect(()=>()=>{setup.root.traverse(o=>{if(o.isMesh)o.geometry.dispose()})},[setup])
  return <primitive object={setup.root}/>
}
