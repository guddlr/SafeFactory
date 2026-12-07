import {useEffect,useMemo} from 'react'
import {useFrame} from '@react-three/fiber'
import {createGratingDeck,createGratingLifeline,updateGratingLifeline} from './gratingSafety.js'

export default function GratingSafety({walkway,lifeline,attachment}){
 const deck=useMemo(createGratingDeck,[]),line=useMemo(createGratingLifeline,[])
 useFrame(()=>updateGratingLifeline(line,lifeline?attachment.current:null))
 useEffect(()=>()=>{
  const geometries=new Set()
  for(const root of [deck,line])root.traverse(object=>{if(object.geometry)geometries.add(object.geometry)})
  for(const geometry of geometries)geometry.dispose()
 },[deck,line])
 return <>{walkway&&<primitive object={deck}/>}<primitive object={line}/></>
}
