import {useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {Text} from '@react-three/drei'
import {Group,MeshStandardMaterial,CylinderGeometry,TorusGeometry} from 'three'
import {detailBuilder} from './referenceProps.js'
import {pipelineFallAt} from './pipelineFall.js'
import {PIPELINE_COLLIDERS} from './pipelineAccess.js'
import {addMachining} from './machining.js'
const STILL=()=>0
export function build(){
 const root=new Group(),b=detailBuilder(root,'pipeline'),steel=new MeshStandardMaterial({color:'#a0a9ab',metalness:.75,roughness:.42}),dark=new MeshStandardMaterial({color:'#384143',metalness:.6,roughness:.6}),paint=new MeshStandardMaterial({color:'#a4afb1',metalness:.65,roughness:.46})
 const gasket=new MeshStandardMaterial({color:'#423e36',roughness:.9}),yellow=new MeshStandardMaterial({color:'#c9a338',metalness:.3,roughness:.55})
 const ring=(m,r,t,x,y,z)=>b.add(m,new TorusGeometry(r,t,6,32).translate(x,y,z))
 const bolt=(x,y,z,r=.013)=>{b.cyl(steel,r*1.5,.005,[x,y,z],[Math.PI/2,0,0]);b.add(steel,new CylinderGeometry(r,r,.025,6).rotateX(Math.PI/2).translate(x,y,z+.012))}
 const flange=(x,y,z,r)=>{
  for(const dz of [-.025,.025])b.cyl(steel,r*1.4,.035,[x,y,z+dz],[Math.PI/2,0,0])
  b.cyl(gasket,r*1.36,.012,[x,y,z],[Math.PI/2,0,0])
  for(let i=0;i<8;i++){const a=i*Math.PI/4;bolt(x+Math.cos(a)*r*1.19,y+Math.sin(a)*r*1.19,z+.047)}
  for(const dz of [-.065,.065])ring(dark,r+.002,.003,x,y,z+dz)
 }
 // Raised service deck has an actual rectangular gap; no black disk on a solid floor.
 for(const [x,z,w,d]of [[-1.2,.2,1.0,3.2],[1.2,.2,1.0,3.2],[0,-1.1,1.4,.6],[0,1.45,1.4,.7]]){
  // Open bearing bars and cross rods, as in industrial galvanized grating.
  for(const side of [-1,1]){
   b.box(steel,[.025,.08,d],[x+side*(w/2-.0125),1.16,z])
   b.box(steel,[w,.08,.025],[x,1.16,z+side*(d/2-.0125)])
  }
  for(let xx=x-w/2+.035;xx<x+w/2-.025;xx+=.035)b.box(steel,[.003,.035,d-.04],[xx,1.1825,z])
  for(let zz=z-d/2+.055;zz<z+d/2-.025;zz+=.10)b.box(steel,[w-.04,.006,.006],[x,1.193,zz])
 }
 for(const x of [-1.65,1.65])for(const z of [-1.3,1.7]){
  b.box(dark,[.09,1.15,.09],[x,.575,z]);b.box(steel,[.22,.025,.22],[x,.015,z])
  for(const dx of [-.075,.075])for(const dz of [-.075,.075])b.cyl(steel,.014,.04,[x+dx,.035,z+dz])
 }
 for(const x of [-1.65,1.65]){
  b.box(dark,[.07,.14,3.2],[x,1.06,.2])
  for(const z of [-1.3,.2,1.7])b.cyl(yellow,.021,1.05,[x,1.725,z])
  for(const y of [1.72,2.23])b.cyl(yellow,.021,3.0,[x,y,.2],[Math.PI/2,0,0])
  b.box(yellow,[.012,.10,3.0],[x,1.26,.2])
 }
 // Parallel lines border the open gap. Upper branch is the flange modification work.
 for(const x of [-.88,.88]){
  b.cyl(paint,.18,3.2,[x,1.02,.2],[Math.PI/2,0,0])
  for(const z of [-1.05,1.48]){
   flange(x,1.02,z,.18)
   b.box(dark,[.45,.04,.22],[x,.8,z-.18]);b.box(dark,[.07,.70,.14],[x,.43,z-.18])
   b.box(steel,[.28,.025,.24],[x,.065,z-.18])
   b.tube(steel,[[x-.205,.79,z-.18],[x-.205,1.06,z-.18],[x-.14,1.20,z-.18],[x,1.23,z-.18],[x+.14,1.20,z-.18],[x+.205,1.06,z-.18],[x+.205,.79,z-.18]],.009)
   for(const dx of [-.205,.205])b.cyl(steel,.019,.025,[x+dx,.83,z-.18])
  }
  for(const z of [-.6,.7])ring(dark,.181,.003,x,1.02,z)
 }
 b.tube(paint,[[-1.40,.2,-.8],[-1.40,2.15,-.8],[-1.3,2.45,-.8],[-.9,2.45,-.8],[-.9,2.45,-.10]],.105)
 flange(-.9,2.45,-.10,.11)
 b.cyl(steel,.109,.014,[-.9,2.45,-.043],[Math.PI/2,0,0])
 ring(dark,.104,.003,-.9,2.45,-.036)
 // Replacement elbow and removed spool on the adjacent service rack.
 b.box(dark,[.48,.04,.8],[-1.4,1.58,.55])
 b.tube(paint,[[-1.4,1.71,.25],[-1.4,1.71,.62],[-1.33,1.71,.72],[-1.16,1.71,.72]],.10)
 b.cyl(steel,.145,.04,[-1.4,1.71,.25],[Math.PI/2,0,0])
 b.box(dark,[.28,.11,.20],[-1.4,1.66,1.05])
 const stairs=new Group();stairs.name='climb_stairs';root.add(stairs)
 const access=detailBuilder(stairs,'pipeline_stairs')
 for(let i=0;i<4;i++){
  const y=.29+i*.29,z=2.55-i*.25
  for(const side of [-1,1])access.box(dark,[.035,.12,.32],[-1.2+side*.32,y-.03,z])
  for(let j=0;j<9;j++)access.box(steel,[.60,.025,.012],[-1.2,y,z-.14+j*.035])
  access.box(yellow,[.66,.045,.025],[-1.2,y,z+.15])
 }
 access.finish();root.userData.collisionBoxes=PIPELINE_COLLIDERS
 b.finish();return addMachining(root,'pipeline_opening')
}
export default function PipelineWorksite({clock=STILL,nodes={}}){
 const model=useMemo(build,[]),wrench=useRef()
 useFrame(()=>{if(wrench.current)wrench.current.rotation.z=pipelineFallAt(clock()).angle})
 return <group>
  <primitive object={model}/>
  <mesh position={[0,.012,.3]} rotation-x={-Math.PI/2}><planeGeometry args={[1.4,1.6]}/><meshStandardMaterial color="#080c0d" roughness={1}/></mesh>
  <group ref={wrench} position={[-.9,2.45,-.10]}>
   <mesh position={[.075,-.07,.06]}><boxGeometry args={[.025,.27,.018]}/><meshStandardMaterial color="#bbc2c4" metalness={.85} roughness={.3}/></mesh>
   <mesh position={[.075,.065,.06]} rotation-x={Math.PI/2}><torusGeometry args={[.024,.009,8,20,Math.PI*1.5]}/><meshStandardMaterial color="#bbc2c4" metalness={.85} roughness={.3}/></mesh>
  </group>
  {nodes.cover&&<group position={[0,1.21,.3]}>
   <mesh><boxGeometry args={[1.50,.065,1.70]}/><meshStandardMaterial color="#ca9631" metalness={.5} roughness={.55}/></mesh>
   {[-.48,.48].map(x=><group key={x} position={[x,.038,0]}>
    <mesh><boxGeometry args={[.09,.006,.22]}/><meshStandardMaterial color="#343c3e"/></mesh>
    <mesh position={[0,.01,0]}><boxGeometry args={[.018,.018,.16]}/><meshStandardMaterial color="#bec4c5" metalness={.8} roughness={.4}/></mesh>
   </group>)}
   {[-.62,.62].map(x=>[-.41,1.01].map(z=><mesh key={`${x}:${z}`} position={[x,.04,z-.3]}><cylinderGeometry args={[.018,.018,.02,6]}/><meshStandardMaterial color="#bfc4c4" metalness={.8} roughness={.4}/></mesh>))}
  </group>}
  {nodes.sign&&<Text position={[0,1.26,.3]} rotation-x={-Math.PI/2} fontSize={.13} color="#3c2924" maxWidth={1.1} textAlign="center">개구부 주의{ '\n' }덮개 임의 제거 금지</Text>}
 </group>
}
