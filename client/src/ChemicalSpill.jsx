import ChemicalContainer from './ChemicalContainer.jsx'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3, Euler } from 'three'
import { chemicalSpillAt } from './chemicalSpill.js'

export default function ChemicalSpill({clock}) {
  const can=useRef(), liquid=useRef(), puddle=useRef()
  const drops=useMemo(()=>Array.from({length:36},(_,i)=>i),[])
  useFrame(()=>{
    const t=clock(),s=chemicalSpillAt(t)
    can.current.position.set(...s.container);can.current.rotation.set(...s.containerRotation)
    const mouth=new Vector3(0,.25,.09).applyEuler(new Euler(...s.containerRotation)).add(new Vector3(...s.container))
    liquid.current.visible=s.spilling && t<13.4
    liquid.current.children.forEach((drop,i)=>{
      const age=((t-10.8)*1.5+i/36)%1
      const spread=(i%5-2)*.035
      drop.position.set(mouth.x+spread,mouth.y-.1*age-2.7*age*age,mouth.z+.45*age+Math.sin(i*2.4)*.07)
      drop.visible=t>=10.8+i*.008 && drop.position.y>.025
      drop.scale.set(.018,.045+.035*age,.018)
    })
    puddle.current.visible=s.puddle>0
    puddle.current.scale.set(.1+.85*s.puddle,.1+.6*s.puddle,1)
  })
  return <>
    <group ref={can}>
      <ChemicalContainer/>
    </group>
    <group ref={liquid} visible={false}>{drops.map(i=><mesh key={i}><sphereGeometry args={[1,6,4]}/><meshStandardMaterial color="#c0bb69" transparent opacity={.65} roughness={.12}/></mesh>)}</group>
    <mesh ref={puddle} position={[0,.018,5.3]} rotation-x={-Math.PI/2} visible={false}><circleGeometry args={[1,48]}/><meshStandardMaterial color="#a6a66b" transparent opacity={.56} roughness={.12} depthWrite={false}/></mesh>
  </>
}
