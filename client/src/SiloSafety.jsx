import {useEffect,useMemo} from 'react'
import {Text} from '@react-three/drei'
import {createSiloPermitBoard,createSiloVacuum,SILO_VACUUM_POINT} from './siloSafety.js'

export default function SiloSafety({permit,vacuum}){
 const board=useMemo(createSiloPermitBoard,[]),cleaner=useMemo(createSiloVacuum,[])
 useEffect(()=>()=>{for(const root of [board,cleaner])root.traverse(object=>object.geometry?.dispose())},[board,cleaner])
 return <group>
  <primitive object={board}/>
  <Text position={[1.3,1.61,.646]} fontSize={.065} color="#203b4b">청소 작업허가서</Text>
  <Text position={[1.3,1.38,.646]} fontSize={.037} color="#263b46" maxWidth={.55} textAlign="left">{'분진 위험성 평가\n점화원 차단 확인\n적합한 집진장비 확인'}</Text>
  <Text position={[1.3,1.14,.646]} fontSize={.052} color={permit?'#227c52':'#a44a25'}>{permit?'✓ 확인 완료':'미확인 · 허가 조건 확인'}</Text>
  {vacuum&&<>
   <primitive object={cleaner}/>
   <Text position={[SILO_VACUUM_POINT[0],.66,SILO_VACUUM_POINT[2]+.235]} fontSize={.035} maxWidth={.31} color="#1f3037" textAlign="center">{'분진 집진청소기\n호스 · 본딩 연결'}</Text>
  </>}
 </group>
}
