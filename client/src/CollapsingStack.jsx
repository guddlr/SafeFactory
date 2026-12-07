import {useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {Euler,Quaternion} from 'three'
import {STACK,STACK_BOXES,stackBoxAt,separateStackBox,heldCartonAt} from './stackCollapse.js'
import {CARRY_BOX} from './carryMotion.js'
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
  const held=useRef(),last=useRef(null)
  const heldCarton=useMemo(()=>{
    const carton=refineSurfaces(createShippingCarton())
    carton.scale.set(CARRY_BOX.width/.28,CARRY_BOX.height/.18,CARRY_BOX.depth/.22)
    carton.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true})
    return carton
  },[])
  useFrame(()=>{
    const t=clock()
    root.current.children.forEach((group,i)=>{
      const state=separateStackBox(stackBoxAt(STACK_BOXES[i],t),body.current,frame.current)
      group.position.copy(state.position);group.quaternion.copy(state.quaternion)
    })
    // 작업자가 실제로 들고 있는 자리(RealWorker 가 넘겨 준 세계 좌표)를 적재물 좌표로 바꿔 따라간다.
    // 부딪힌 뒤에는 마지막으로 들고 있던 자리에서 손을 놓쳐 옆으로 떨어진다.
    const c=body.carton,f=frame.current
    if(c&&f&&t<STACK.contact){
      f.updateWorldMatrix(true,false)
      const p=f.worldToLocal(c.position.clone()),q=f.getWorldQuaternion(new Quaternion()).invert().multiply(c.quaternion)
      last.current={p,q};held.current.position.copy(p);held.current.quaternion.copy(q);return
    }
    if(last.current&&t>=STACK.contact){
      const {p,q}=last.current,dt=t-STACK.contact,s=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)},roll=s(dt/.55)
      held.current.quaternion.copy(q).multiply(new Quaternion().setFromEuler(new Euler(.35*roll,0,-Math.PI/2*roll)))
      held.current.position.set(p.x+.55*s(dt/.6),Math.max(.15+.06*roll,p.y-4.9*dt*dt),p.z+.25*s(dt/.6))
      return
    }
    const h=heldCartonAt(t);held.current.position.copy(h.position);held.current.quaternion.copy(h.quaternion)
  })
  return <>
    <group ref={root}>{cartons.map((carton,i)=><group key={i}><primitive object={carton}/></group>)}</group>
    <group ref={held}><primitive object={heldCarton}/></group>
  </>
}
