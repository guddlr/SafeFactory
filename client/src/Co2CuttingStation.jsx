import {useEffect,useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {Group,Mesh,MeshStandardMaterial,Shape,Path,ShapeGeometry,SphereGeometry,DoubleSide} from 'three'
import {detailBuilder} from './referenceProps.js'
import {CO2,co2CutAt} from './co2Cutting.js'
import {addMachining} from './machining.js'

// Visual reference: Huaao MIG-500-I power source, external feeder and MIG torch.
export function createStation(){
 const root=new Group(),b=detailBuilder(root,'co2_station')
 const red=new MeshStandardMaterial({color:'#b63128',metalness:.35,roughness:.42}),dark=new MeshStandardMaterial({color:'#242a2d',roughness:.65})
 const steel=new MeshStandardMaterial({color:'#929da1',metalness:.8,roughness:.35}),brass=new MeshStandardMaterial({color:'#af8248',metalness:.7,roughness:.4})
 const screen=new MeshStandardMaterial({name:'welder_display',color:'#182925',emissive:'#1f503a',emissiveIntensity:.25})
 // Wheeled power cabinet, separate feed assembly and exposed copper wire reel.
 b.box(red,[.52,.68,.65],[-.1,.45,1.1]);b.box(dark,[.47,.61,.012],[-.1,.46,1.432])
 for(const x of [-.23,.03]){b.box(steel,[.17,.10,.008],[x,.66,1.444]);b.box(screen,[.145,.075,.009],[x,.66,1.451]);b.cyl(dark,.031,.025,[x,.52,1.45],[Math.PI/2,0,0])}
 for(let i=0;i<8;i++)b.box(dark,[.43,.013,.03],[-.1,.18+i*.032,1.452])
 for(const x of [-.31,.11])for(const z of [.85,1.35])b.cyl(dark,.07,.04,[x,.07,z],[0,0,Math.PI/2])
 for(const x of [-.28,.08])b.tube(dark,[[x,.79,.91],[x,.87,.91],[x,.87,1.25],[x,.79,1.25]],.018)
 b.box(red,[.41,.03,.44],[-.1,.92,1.1])
 for(const x of [-.3,.1])b.box(red,[.025,.23,.42],[x,1.04,1.1])
 b.cyl(brass,.14,.10,[-.1,1.07,1.02],[0,0,Math.PI/2])
 for(const x of [-.16,-.04])b.cyl(dark,.15,.012,[x,1.07,1.02],[0,0,Math.PI/2])
 b.box(dark,[.32,.14,.035],[-.1,1.02,1.32]);b.cyl(brass,.025,.06,[-.1,.98,1.37],[Math.PI/2,0,0])
 for(const x of [-.19,-.01])b.cyl(dark,.022,.02,[x,1.06,1.35],[Math.PI/2,0,0])
 b.tube(dark,[[-.3,.17,1.4],[-.45,.04,1.75],[.6,.03,1.6],[1,.13,1.1],[1.03,.45,1.03]],.012)
 // Shielding-gas bottle with regulator and hose, separate from the work drum.
 b.cyl(steel,.11,.92,[-.7,.50,.82]);b.add(steel,new SphereGeometry(.11,20,12).scale(1,.5,1).translate(-.7,.96,.82))
 b.cyl(brass,.025,.13,[-.7,1.05,.82]);b.cyl(steel,.048,.025,[-.63,1.09,.84],[Math.PI/2,0,0])
 b.tube(dark,[[-.64,1.04,.84],[-.5,.55,.7],[-.35,.4,.76]],.009)
 b.box(steel,[.7,.12,.7],[1.3,.06,1])
 b.finish();return addMachining(root,'co2_drum')
}
function drumSurface(plug=false){
 const r=.3,h=.88,shape=new Shape()
 if(plug)shape.absarc(0,.20,CO2.radius-.003,0,Math.PI*2,false)
 else {shape.moveTo(-Math.PI*r,-h/2);shape.lineTo(Math.PI*r,-h/2);shape.lineTo(Math.PI*r,h/2);shape.lineTo(-Math.PI*r,h/2);shape.closePath();const hole=new Path();hole.absarc(0,.20,CO2.radius,0,Math.PI*2,true);shape.holes.push(hole)}
 // Subdivide the wall into narrow curved strips; hole region is triangulated separately.
 const geometry=new ShapeGeometry(shape,48),pos=geometry.attributes.position
 for(let i=0;i<pos.count;i++){const u=pos.getX(i);pos.setXYZ(i,r*Math.sin(u/r),pos.getY(i),r*Math.cos(u/r))}
 geometry.computeVertexNormals();return geometry
}
export default function Co2CuttingStation({clock,powered=true}){
 const station=useMemo(createStation,[]),plug=useRef(),cut=useRef()
 useEffect(()=>{station.traverse(o=>{if(o.material?.name==='welder_display'){o.material.emissiveIntensity=powered?.25:0;o.material.color.set(powered?'#182925':'#111514')}})},[station,powered])
 // Cylinder wall with a real circular aperture in a front curved panel.
 const panel=useMemo(()=>{const shape=new Shape();shape.moveTo(-.17,-.44);shape.lineTo(.17,-.44);shape.lineTo(.17,.44);shape.lineTo(-.17,.44);shape.closePath();const hole=new Path();hole.absarc(0,.20,CO2.radius,0,Math.PI*2,true);shape.holes.push(hole);const g=new ShapeGeometry(shape,48);const p=g.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,Math.sqrt(.09-p.getX(i)**2));g.computeVertexNormals();return g},[])
 const disk=useMemo(()=>drumSurface(true),[])
 useEffect(()=>()=>{panel.dispose();disk.dispose()},[panel,disk])
 useFrame(()=>{const t=clock(),s=co2CutAt(t);const drop=Math.max(0,Math.min(1,(t-CO2.finish)/.65));plug.current.position.set(0,-.45*drop*drop,.1*drop);plug.current.rotation.x=drop*.8;cut.current.visible=s.on})
 return <group>
  <primitive object={station}/>
  <group position={[1.3,.59,1]}>
   <mesh rotation-y={Math.asin(.17/.3)}><cylinderGeometry args={[.3,.3,.88,80,1,true,0,Math.PI*2-2*Math.asin(.17/.3)]}/><meshStandardMaterial color="#4b626a" metalness={.55} roughness={.62} side={DoubleSide}/></mesh>
   <mesh geometry={panel}><meshStandardMaterial color="#4b626a" metalness={.55} roughness={.62} side={DoubleSide}/></mesh>
   {[-.44,-.23,.23,.44].map(y=><mesh key={y} position={[0,y,0]} rotation-x={Math.PI/2}><torusGeometry args={[.30,.009,8,64]}/><meshStandardMaterial color="#65787e" metalness={.65} roughness={.45}/></mesh>)}
   {[-.44,.44].map(y=><mesh key={y} position={[0,y,0]}><cylinderGeometry args={[.298,.298,.008,64]}/><meshStandardMaterial color="#52686f" metalness={.55} roughness={.6}/></mesh>)}
   <group ref={plug}><mesh geometry={disk}><meshStandardMaterial color="#4b626a" metalness={.55} roughness={.62} side={DoubleSide}/></mesh></group>
   <mesh ref={cut} position={[0,.20,.302]}><torusGeometry args={[CO2.radius,.0015,5,64]}/><meshBasicMaterial color="#b66a32"/></mesh>
  </group>
 </group>
}
