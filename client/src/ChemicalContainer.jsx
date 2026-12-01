import { useEffect, useMemo } from 'react'
import { DataTexture, RGBAFormat, RepeatWrapping } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// Shape reference: Invopak natural HDPE jerrycan, molded handle and open screw neck.
// Keep the warning panel blank: this scenario specifically concerns an unlabeled container.
export default function ChemicalContainer() {
  const assets=useMemo(()=>{
    const pixels=new Uint8Array(128*128*4)
    for(let i=0;i<128*128;i++) {
      const grain=120+Math.floor((Math.sin(i*127.1+19.7)*43758.5453%1)*13)
      pixels.set([grain,grain,grain,255],i*4)
    }
    const bump=new DataTexture(pixels,128,128,RGBAFormat)
    bump.wrapS=bump.wrapT=RepeatWrapping;bump.repeat.set(4,4);bump.needsUpdate=true
    return {bump,body:new RoundedBoxGeometry(.36,.39,.28,5,.035),
      panel:new RoundedBoxGeometry(.006,.27,.195,3,.002),
      handle:new RoundedBoxGeometry(.052,.045,.18,4,.018),
      support:new RoundedBoxGeometry(.058,.09,.05,4,.016),
      rim:new RoundedBoxGeometry(.354,.024,.274,4,.01)}
  },[])
  useEffect(()=>()=>Object.values(assets).forEach(a=>a.dispose()),[assets])
  const plastic=<meshPhysicalMaterial color="#e2e3d9" roughness={.38} metalness={0} clearcoat={.12} clearcoatRoughness={.45} bumpMap={assets.bump} bumpScale={.00045}/>
  return <group>
    <mesh geometry={assets.body} castShadow receiveShadow>{plastic}</mesh>
    <mesh geometry={assets.rim} position={[0,-.175,0]}>{plastic}</mesh>
    {[-1,1].map(side=><mesh key={side} geometry={assets.panel} position={[side*.179,-.012,0]}><meshPhysicalMaterial color="#d7d9cf" roughness={.48} bumpMap={assets.bump} bumpScale={.0003}/></mesh>)}
    <mesh geometry={assets.handle} position={[0,.285,-.025]} castShadow>{plastic}</mesh>
    {[-.095,.045].map(z=><mesh key={z} geometry={assets.support} position={[0,.23,z]} castShadow>{plastic}</mesh>)}
    <group position={[0,.205,.095]}>
      <mesh><cylinderGeometry args={[.046,.057,.035,32]}/>{plastic}</mesh>
      <mesh position={[0,.035,0]}><cylinderGeometry args={[.035,.036,.06,32,1,true]}/>{plastic}</mesh>
      {[.017,.032,.047,.062].map(y=><mesh key={y} position={[0,y,0]} rotation-x={Math.PI/2}><torusGeometry args={[.035,.003,8,32]}/>{plastic}</mesh>)}
      <mesh position={[0,.018,0]} rotation-x={-Math.PI/2}><circleGeometry args={[.031,32]}/><meshStandardMaterial color="#77796a" roughness={.5}/></mesh>
    </group>
  </group>
}
