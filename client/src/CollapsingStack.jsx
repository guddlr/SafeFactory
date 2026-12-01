import {useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {STACK_BOXES,stackBoxAt,separateStackBox} from './stackCollapse.js'
import {createShippingCarton} from './shippingCarton.js'
import {refineSurfaces} from './visualMaterials.js'

export default function CollapsingStack({clock,body,frame}){
  const root=useRef()
  const cartons=useMemo(()=>STACK_BOXES.map(()=>{
    const carton=refineSurfaces(createShippingCarton())
    carton.scale.set(.35/.28,.32/.18,.35/.22)
    carton.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true})
    return carton
  }),[])
  useFrame(()=>{
    const t=clock()
    root.current.children.forEach((group,i)=>{
      const state=separateStackBox(stackBoxAt(STACK_BOXES[i],t),body.current,frame.current)
      group.position.copy(state.position);group.quaternion.copy(state.quaternion)
    })
  })
  return <group ref={root}>{cartons.map((carton,i)=><group key={i}><primitive object={carton}/></group>)}</group>
}
