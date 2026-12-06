import { useMemo, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import RealWorker from './RealWorker.jsx'
import { createDebris, advanceDebris, disposeDebris } from './productionDebris.js'
// cine: 사고 영상 중이면 청소 작업자를 영상 시계에 묶어, 첫 청소 구역에서 비질하게 한다
// (실제 시간으로 돌면 녹화 시점에 따라 사고 당하는 사람의 길로 걸어 들어와 겹쳤다)
export default function Housekeeping({config,detailed,cine}){
  const cineClock=cine?.clock
  const debris=useMemo(()=>createDebris(config),[config])
  const spec=useMemo(()=>({model:'characters/worker.glb',name:'현장 청소 담당',pos:[config.patches[0].stand[0],0,config.patches[0].stand[1]],yaw:config.patches[0].yaw,anim:'inspect',operation:{kind:'cleaning',phase:0,config,clock:cineClock?()=>Math.max(0,cineClock()-1):undefined}}),[config,cineClock])
  useFrame(({clock})=>advanceDebris(debris,config,cineClock?Math.max(0,cineClock()-1):clock.elapsedTime))
  useEffect(()=>()=>disposeDebris(debris),[debris])
  return <><primitive object={debris}/><RealWorker spec={spec} detailed={detailed}/></>
}
