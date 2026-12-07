import {useMemo,useRef} from 'react'
import {CatmullRomCurve3,Vector3,Quaternion,Matrix4,Object3D,TubeGeometry,TorusGeometry} from 'three'
import {useFrame} from '@react-three/fiber'

// 밀폐공간용 이동식 축류 송풍기(현장에서 흔히 쓰는 8인치급, 노란 폴리에틸렌 몸통) + 노란 자바라(스파이럴 철선) 덕트.
// 덕트는 송풍기 '덕트 쪽'(+z) 플랜지에 물리고, 반대쪽(-z)은 보호망이 달린 흡입·토출구다.
//  mode 'supply'  : 바깥 공기를 빨아들여 덕트 끝으로 내보낸다(배관 내부 급기)
//  mode 'exhaust' : 덕트 끝에서 바닥에 고인 가스를 빨아들여 송풍기 뒤로 내보낸다(CO₂ 배기)
const YELLOW='#f1b411',DARK='#2a2e30',GRILLE='#3a3f42'
const R=.2,LEN=.32,AXIS_Y=.3

function Mat({color,metal=.1,rough=.55,...rest}){return <meshStandardMaterial color={color} metalness={metal} roughness={rough} {...rest}/>}

function BlowerUnit({blades}){
 return <group>
  {/* 몸통: 앞뒤 립이 두꺼운 원통 */}
  <mesh position={[0,AXIS_Y,0]} rotation-x={Math.PI/2} castShadow receiveShadow><cylinderGeometry args={[R,R,LEN,40,1,true]}/><Mat color={YELLOW} side={2}/></mesh>
  {[-1,1].map(s=><mesh key={s} position={[0,AXIS_Y,s*LEN/2]}><torusGeometry args={[R+.004,.018,10,40]}/><Mat color={YELLOW}/></mesh>)}
  {/* 덕트 쪽 플랜지(덕트를 끼우는 칼라) */}
  <mesh position={[0,AXIS_Y,LEN/2+.04]} rotation-x={Math.PI/2}><cylinderGeometry args={[R*.9,R*.95,.08,32,1,true]}/><Mat color="#d99f0c" side={2}/></mesh>
  {/* 흡입쪽 보호망: 동심원 + 살 */}
  <group position={[0,AXIS_Y,-LEN/2-.012]}>
   {[.05,.1,.15,.19].map(r=><mesh key={r}><torusGeometry args={[r,.0035,6,32]}/><Mat color={GRILLE} metal={.6} rough={.4}/></mesh>)}
   {Array.from({length:8},(_,i)=><mesh key={i} rotation-z={i*Math.PI/8}><boxGeometry args={[.38,.006,.006]}/><Mat color={GRILLE} metal={.6} rough={.4}/></mesh>)}
   <mesh position={[0,0,.004]}><cylinderGeometry args={[.035,.035,.02,16]} /><Mat color={DARK}/></mesh>
  </group>
  {/* 안쪽 모터 허브와 날개(돌아감) */}
  <mesh position={[0,AXIS_Y,.02]} rotation-x={Math.PI/2}><cylinderGeometry args={[.065,.065,.16,20]}/><Mat color={DARK} metal={.4}/></mesh>
  {[0,1,2].map(i=><mesh key={i} position={[0,AXIS_Y,.02]} rotation-z={i*Math.PI/1.5}><boxGeometry args={[.012,.01,.01]}/><Mat color={DARK}/></mesh>)}
  <group ref={blades} position={[0,AXIS_Y,-.07]}>
   {Array.from({length:5},(_,i)=><group key={i} rotation-z={i*Math.PI*2/5}><mesh position={[0,.11,0]} rotation-y={.55}><boxGeometry args={[.07,.13,.006]}/><Mat color="#545b5f" metal={.3}/></mesh></group>)}
   <mesh rotation-x={Math.PI/2}><cylinderGeometry args={[.045,.045,.04,16]}/><Mat color="#6b7276" metal={.5}/></mesh>
  </group>
  {/* 위 손잡이, 아래 받침 다리 */}
  <mesh position={[0,AXIS_Y+R+.03,0]} rotation-y={Math.PI/2}><torusGeometry args={[.09,.017,10,24,Math.PI]}/><Mat color={YELLOW}/></mesh>
  {[-1,1].map(s=><mesh key={s} position={[0,.035,s*.11]} castShadow><boxGeometry args={[.34,.07,.05]}/><Mat color="#d99f0c"/></mesh>)}
  {[-1,1].map(s=>[-1,1].map(t=><mesh key={s+'_'+t} position={[s*.15,.01,t*.11]}><boxGeometry args={[.05,.02,.06]}/><Mat color={DARK} rough={.9}/></mesh>))}
  {/* 옆면 스위치 상자, 명판, 전원 코드 */}
  <group position={[R+.012,AXIS_Y-.04,.02]}>
   <mesh><boxGeometry args={[.03,.1,.08]}/><Mat color={DARK}/></mesh>
   <mesh position={[.017,.02,0]}><boxGeometry args={[.006,.025,.04]}/><Mat color="#c8302b"/></mesh>
   <mesh position={[.017,-.025,0]} rotation-z={Math.PI/2}><cylinderGeometry args={[.006,.006,.006,10]}/><meshStandardMaterial color="#45d36a" emissive="#2bd35a" emissiveIntensity={1.4}/></mesh>
  </group>
  <mesh position={[-R-.003,AXIS_Y,0]} rotation-y={-Math.PI/2}><planeGeometry args={[.12,.07]}/><Mat color="#e8e8e2"/></mesh>
 </group>
}

// 자바라 덕트: 노란 비닐 관 + 6 cm 간격 검은 스파이럴 철선 고리
function Duct({curve}){
 const tube=useMemo(()=>new TubeGeometry(curve,80,.17,20,false),[curve])
 const ribs=useRef()
 const count=Math.max(2,Math.floor(curve.getLength()/.06))
 const ring=useMemo(()=>new TorusGeometry(.172,.007,6,24),[])
 const place=mesh=>{
  if(!mesh)return
  const o=new Object3D(),z=new Vector3(0,0,1)
  for(let i=0;i<count;i++){const u=(i+.5)/count;o.position.copy(curve.getPointAt(u));o.quaternion.setFromUnitVectors(z,curve.getTangentAt(u));o.updateMatrix();mesh.setMatrixAt(i,o.matrix)}
  mesh.instanceMatrix.needsUpdate=true;ribs.current=mesh
 }
 return <group userData={{noCollide:true}}>
  <mesh geometry={tube} castShadow receiveShadow><Mat color="#f3c21a" rough={.45} transparent opacity={.92} side={2}/></mesh>
  <instancedMesh ref={place} args={[ring,undefined,count]}><Mat color="#262a2c" rough={.6}/></instancedMesh>
 </group>
}

// 바람: 덕트 끝(또는 송풍기 흡입구)에서 퍼져 나가는 옅은 공기 줄기
function Wind({origin,dir,inward=false,count=46,length=1.6,spread=.35}){
 const mesh=useRef(),o=useMemo(()=>new Object3D(),[])
 const seeds=useMemo(()=>Array.from({length:count},(_,i)=>({phase:i/count,a:Math.random()*Math.PI*2,r:Math.sqrt(Math.random()),speed:.75+Math.random()*.5})),[count])
 const basis=useMemo(()=>{const d=new Vector3(...dir).normalize(),q=new Quaternion().setFromUnitVectors(new Vector3(0,0,1),d);return {d,q,u:new Vector3(1,0,0).applyQuaternion(q),v:new Vector3(0,1,0).applyQuaternion(q)}},[dir.join()])
 useFrame(({clock})=>{
  const m=mesh.current;if(!m)return
  const t=clock.elapsedTime
  seeds.forEach((s,i)=>{
   let k=(t*.9*s.speed+s.phase)%1;if(inward)k=1-k
   const along=k*length,radius=(.05+s.r*.12)+k*spread*s.r
   o.position.set(...origin).addScaledVector(basis.d,along).addScaledVector(basis.u,Math.cos(s.a+k*2)*radius).addScaledVector(basis.v,Math.sin(s.a+k*2)*radius)
   o.quaternion.copy(basis.q)
   const fade=Math.sin(Math.PI*k)
   o.scale.set(fade*.9+.1,fade*.9+.1,.6+fade*1.4);o.updateMatrix();m.setMatrixAt(i,o.matrix)
  })
  m.instanceMatrix.needsUpdate=true
 })
 return <instancedMesh ref={mesh} args={[undefined,undefined,count]} userData={{noCollide:true}} frustumCulled={false}>
  <boxGeometry args={[.006,.006,.09]}/><meshBasicMaterial color="#eef6f8" transparent opacity={.42} depthWrite={false}/>
 </instancedMesh>
}

// 덕트 끝에 묶은 빨간·흰 리본: 바람 방향으로 나부낀다(공기가 실제로 나오고 있다는 현장 확인 표시)
function Streamer({at,dir,inward}){
 const ref=useRef()
 const q=useMemo(()=>new Quaternion().setFromUnitVectors(new Vector3(0,0,1),new Vector3(...dir).normalize().multiplyScalar(inward?-1:1)),[dir.join(),inward])
 useFrame(({clock})=>{if(!ref.current)return;const t=clock.elapsedTime;ref.current.children.forEach((c,i)=>{c.rotation.x=.25*Math.sin(t*14+i*1.7);c.rotation.y=.35*Math.sin(t*9+i)})})
 return <group position={at} quaternion={q}><group ref={ref}>
  {[-1,1].map(s=><mesh key={s} position={[s*.05,.12,.12]}><planeGeometry args={[.025,.24]}/><meshStandardMaterial color={s<0?'#d43a2f':'#f4f4f0'} side={2}/></mesh>)}
 </group></group>
}

// position: 송풍기 바닥 중심, path: 덕트 경로(같은 좌표계). 송풍기 덕트 쪽이 path[0] 을 향하도록 돌려 놓는다
export default function VentBlower({position,path,mode='supply'}){
 const blades=useRef()
 const {yaw,curve,end,endDir,free,freeDir}=useMemo(()=>{
  const p0=new Vector3(...position),first=new Vector3(...path[0])
  const yaw=Math.atan2(first.x-p0.x,first.z-p0.z)
  const fwd=new Vector3(Math.sin(yaw),0,Math.cos(yaw))
  const collar=p0.clone().add(new Vector3(0,AXIS_Y,0)).addScaledVector(fwd,LEN/2+.06)
  const pts=[collar,collar.clone().addScaledVector(fwd,.18),...path.map(p=>new Vector3(...p))]
  const curve=new CatmullRomCurve3(pts,false,'centripetal')
  const end=curve.getPointAt(1),endDir=curve.getTangentAt(1)
  const free=p0.clone().add(new Vector3(0,AXIS_Y,0)).addScaledVector(fwd,-LEN/2-.03)
  return {yaw,curve,end:end.toArray(),endDir:endDir.toArray(),free:free.toArray(),freeDir:fwd.clone().negate().toArray()}
 },[position.join(),JSON.stringify(path)])
 useFrame((_,dt)=>{if(blades.current)blades.current.rotation.z+=dt*(mode==='supply'?38:-38)})
 const supply=mode==='supply'
 return <group name="vent_blower">
  <group position={position} rotation-y={yaw} userData={{collisionBoxes:[{min:[-.24,0,-.2],max:[.24,.56,.26]}]}}><BlowerUnit blades={blades}/></group>
  <Duct curve={curve}/>
  {/* 급기: 뒤에서 빨아들여 덕트 끝으로 뿜음 / 배기: 덕트 끝으로 빨아들여 송풍기 뒤로 뿜음 */}
  <Wind origin={end} dir={endDir} inward={!supply} length={supply?1.5:.9} spread={supply?.4:.25}/>
  <Wind origin={free} dir={freeDir} inward={supply} length={supply?.8:1.4} spread={supply?.2:.4} count={30}/>
  <Streamer at={end} dir={endDir} inward={!supply}/>
 </group>
}
