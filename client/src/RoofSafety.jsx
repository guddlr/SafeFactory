import {useEffect,useMemo} from 'react'
import {useFrame} from '@react-three/fiber'
import {createRoofWalkway,createRoofLifeline,updateRoofLifeline} from './roofSafety.js'

export default function RoofSafety({walkway,lifeline,attachment}){
  const deck=useMemo(createRoofWalkway,[]),line=useMemo(createRoofLifeline,[])
  useFrame(()=>updateRoofLifeline(line,lifeline?attachment.current:null))
  useEffect(()=>()=>{
    const geometries=new Set()
    for(const root of [deck,line])root.traverse(object=>{if(object.geometry)geometries.add(object.geometry)})
    for(const geometry of geometries)geometry.dispose()
  },[deck,line])
  return <>{walkway&&<primitive object={deck}/>}<primitive object={line}/></>
}
