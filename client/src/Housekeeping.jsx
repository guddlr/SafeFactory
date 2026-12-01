import { useMemo, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import RealWorker from './RealWorker.jsx'
import { createDebris, advanceDebris, disposeDebris } from './productionDebris.js'
export default function Housekeeping({config,detailed}){
  const debris=useMemo(()=>createDebris(config),[config])
  const spec=useMemo(()=>({model:'characters/worker.glb',name:'현장 청소 담당',pos:[config.patches[0].stand[0],0,config.patches[0].stand[1]],yaw:config.patches[0].yaw,anim:'inspect',operation:{kind:'cleaning',phase:0,config}}),[config])
  useFrame(({clock})=>advanceDebris(debris,config,clock.elapsedTime))
  useEffect(()=>()=>disposeDebris(debris),[debris])
  return <><primitive object={debris}/><RealWorker spec={spec} detailed={detailed}/></>
}
