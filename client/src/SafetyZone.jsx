import {useMemo} from 'react'
import {Vector3,Quaternion,Shape,ExtrudeGeometry,CanvasTexture,RepeatWrapping,SRGBColorSpace} from 'three'
import {Text} from '@react-three/drei'

// 현장 출입통제·위험구역 표시용 실물 장비
//  ChainBarrier : 고무 받침 스탠션 + 황·흑 플라스틱 체인으로 사방을 둘러친 출입통제 펜스(인양물 하부 등)
//  FloorTape    : 바닥에 붙인 황·흑 사선 위험구역 테이프(전도 반경 표시)
//  SignStand    : 받침대에 세운 경고 표지판
const YELLOW='#f2c21b',BLACK='#1d1d1b'

function Segment({a,b,r,color,children}){
 const t=useMemo(()=>{const s=new Vector3(...a),e=new Vector3(...b),d=e.clone().sub(s);return {p:s.add(e).multiplyScalar(.5),q:new Quaternion().setFromUnitVectors(new Vector3(0,1,0),d.clone().normalize()),l:d.length()}},[a.join(),b.join()])
 return <mesh position={t.p} quaternion={t.q} castShadow>{children??<cylinderGeometry args={[r,r,t.l,8]}/>}<meshStandardMaterial color={color} roughness={.55}/></mesh>
}

// 둘레를 일정 간격으로 나눈 꼭짓점 (사각형 x0,x1,z0,z1)
function perimeter([x0,x1,z0,z1],spacing){
 const corners=[[x0,z0],[x1,z0],[x1,z1],[x0,z1]],points=[]
 corners.forEach((c,i)=>{const n=corners[(i+1)%4],len=Math.hypot(n[0]-c[0],n[1]-c[1]),k=Math.max(1,Math.round(len/spacing))
  for(let j=0;j<k;j++)points.push([c[0]+(n[0]-c[0])*j/k,c[1]+(n[1]-c[1])*j/k])})
 return points
}

function Stanchion({x,z}){
 return <group position={[x,0,z]}>
  <mesh position={[0,.02,0]} castShadow receiveShadow><cylinderGeometry args={[.17,.19,.04,20]}/><meshStandardMaterial color={BLACK} roughness={.9}/></mesh>
  {[0,1,2,3].map(i=><mesh key={i} position={[0,.06+i*.21+.105,0]} castShadow><cylinderGeometry args={[.022,.022,.21,10]}/><meshStandardMaterial color={i%2?BLACK:YELLOW} roughness={.5}/></mesh>)}
  <mesh position={[0,.92,0]}><sphereGeometry args={[.032,12,8]}/><meshStandardMaterial color={YELLOW} roughness={.5}/></mesh>
 </group>
}

// 두 기둥 사이에 늘어진 황·흑 체인: 고리 대신 짧은 마디를 번갈아 색칠해 늘어진 곡선을 따라 놓는다
function Chain({a,b,height=.86,sag=.08}){
 const links=useMemo(()=>{const len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(6,Math.round(len/.06)),out=[]
  const at=u=>[a[0]+(b[0]-a[0])*u,height-4*sag*u*(1-u),a[1]+(b[1]-a[1])*u]
  for(let i=0;i<n;i++)out.push([at(i/n),at((i+1)/n),i%4<2])
  return out},[a.join(),b.join(),height,sag])
 return links.map(([p,q,yellow],i)=><Segment key={i} a={p} b={q} r={.011} color={yellow?YELLOW:BLACK}/>)
}

export function SignStand({position,rotation=0,title,lines=[],width=.5}){
 return <group position={position} rotation-y={rotation}>
  <mesh position={[0,.02,0]} castShadow><boxGeometry args={[.34,.04,.26]}/><meshStandardMaterial color={BLACK} roughness={.9}/></mesh>
  <mesh position={[0,.6,-.01]} castShadow><boxGeometry args={[.035,1.2,.035]}/><meshStandardMaterial color="#8a9296" metalness={.6} roughness={.4}/></mesh>
  <group position={[0,1.12,.012]}>
   <mesh castShadow><boxGeometry args={[width,.42,.012]}/><meshStandardMaterial color={YELLOW} roughness={.6}/></mesh>
   <mesh position={[0,.15,.007]}><boxGeometry args={[width-.03,.09,.002]}/><meshStandardMaterial color={BLACK}/></mesh>
   <Text position={[0,.15,.009]} fontSize={.055} color={YELLOW} anchorX="center" anchorY="middle">{title}</Text>
   {lines.map((line,i)=><Text key={i} position={[0,.04-i*.075,.008]} fontSize={.048} maxWidth={width-.05} color={BLACK} anchorX="center" anchorY="middle">{line}</Text>)}
  </group>
 </group>
}

// rect=[x0,x1,z0,z1] (설비 로컬 좌표). gap: 체인을 걸지 않는 변 번호(없으면 사방을 모두 막음)
export function ChainBarrier({rect,spacing=1.1,sign}){
 const posts=useMemo(()=>perimeter(rect,spacing),[rect.join(),spacing])
 return <group name="exclusion_barrier">
  {posts.map(([x,z],i)=><Stanchion key={i} x={x} z={z}/>)}
  {posts.map((p,i)=><Chain key={i} a={p} b={posts[(i+1)%posts.length]}/>)}
  {sign&&<SignStand {...sign}/>}
 </group>
}

// 바닥 위험구역 테이프: 폭 7.5 cm, 45° 황·흑 사선 무늬가 끊김 없이 이어진 바닥 표시 테이프
let tapeTexture=null
function hazardStripeTexture(){
 if(tapeTexture||typeof document==='undefined')return tapeTexture
 const c=document.createElement('canvas');c.width=128;c.height=64;const g=c.getContext('2d')
 g.fillStyle=YELLOW;g.fillRect(0,0,128,64);g.fillStyle=BLACK
 for(let x=-64;x<192;x+=64){g.beginPath();g.moveTo(x,64);g.lineTo(x+32,64);g.lineTo(x+64,0);g.lineTo(x+32,0);g.closePath();g.fill()}
 tapeTexture=new CanvasTexture(c);tapeTexture.wrapS=tapeTexture.wrapT=RepeatWrapping;tapeTexture.colorSpace=SRGBColorSpace;tapeTexture.anisotropy=8
 return tapeTexture
}
function TapeSide({a,b,width}){
 const len=Math.hypot(b[0]-a[0],b[1]-a[1])
 const map=useMemo(()=>{const t=hazardStripeTexture()?.clone();if(t){t.repeat.set(len/(width*2),1);t.needsUpdate=true}return t},[len,width])
 return <mesh position={[(a[0]+b[0])/2,.004,(a[1]+b[1])/2]} rotation={[-Math.PI/2,0,Math.atan2(a[1]-b[1],b[0]-a[0])]} receiveShadow>
  <planeGeometry args={[len+width,width]}/><meshStandardMaterial map={map} color={map?'white':YELLOW} roughness={.65} polygonOffset polygonOffsetFactor={-2}/>
 </mesh>
}
export function FloorTape({rect,width=.075}){
 const [x0,x1,z0,z1]=rect,c=[[x0,z0],[x1,z0],[x1,z1],[x0,z1]]
 return <group name="floor_hazard_tape" userData={{noCollide:true}}>{c.map((p,i)=><TapeSide key={i} a={p} b={c[(i+1)%4]} width={width}/>)}</group>
}

// 인증 섬유 벨트 슬링(평형): 폭 방향을 그대로 둔 납작한 띠. EN 1492-1 색상(녹색 = 사용하중 2 t), 검은 줄무늬 2개 = 2 t
export function WebSling({a,b,width=.05,color='#2f8f3a'}){
 const t=useMemo(()=>{const s=new Vector3(...a),e=new Vector3(...b),d=e.clone().sub(s);return {p:s.add(e).multiplyScalar(.5),q:new Quaternion().setFromUnitVectors(new Vector3(0,1,0),d.clone().normalize()),l:d.length()}},[a.join(),b.join()])
 return <group position={t.p} quaternion={t.q}>
  <mesh castShadow><boxGeometry args={[width,t.l,.006]}/><meshStandardMaterial color={color} roughness={.85}/></mesh>
  {[-.012,.012].map(x=><mesh key={x} position={[x,0,.0032]}><boxGeometry args={[.004,t.l,.001]}/><meshStandardMaterial color={BLACK}/></mesh>)}
  {/* 사용하중이 적힌 파란 라벨(봉제 꼬리표) */}
  <mesh position={[0,-t.l/2+.12,.006]}><boxGeometry args={[.045,.07,.003]}/><meshStandardMaterial color="#1f5fa8" roughness={.7}/></mesh>
 </group>
}

// 걷어 낸 PP 로프: 바닥에 사려 놓고 빨간 '사용 금지' 꼬리표를 단다
export function DiscardedRope({position}){
 return <group position={position} name="discarded_pp_rope">
  {[0,1,2,3].map(i=><mesh key={i} position={[.01*i,.012+i*.014,0]} rotation-x={Math.PI/2}><torusGeometry args={[.15+i*.012,.011,8,30]}/><meshStandardMaterial color="#c59a4d" roughness={.95}/></mesh>)}
  <mesh position={[.2,.03,.06]} rotation-x={-Math.PI/2}><planeGeometry args={[.08,.12]}/><meshStandardMaterial color="#c8302b" roughness={.6}/></mesh>
  <Text position={[.2,.034,.06]} rotation-x={-Math.PI/2} fontSize={.022} color="white" maxWidth={.075} anchorX="center">사용 금지</Text>
 </group>
}

// 코일카 전도 방지 지지구 (코일 대차 위, 대차 원점 기준. 코일 중심 (0,1.48), 외경 0.70, 내경 0.30, 폭 0.45, 대차 윗면 0.79)
//  · V 받침 쐐기: 코일 둘레에 45°로 접하는 쐐기 2개가 좌우 구름을 막는다
//  · 측면 지지 기둥: 코일 양 옆면(±z)을 고무 패드로 받쳐 작업자 쪽(+z)·설비 쪽으로 넘어지지 않게 한다(맨드릴을 피해 x=±0.45)
const WEDGE=(()=>{const s=new Shape();s.moveTo(.3,0);s.lineTo(.62,0);s.lineTo(.62,.32);s.lineTo(.3,0)
 return new ExtrudeGeometry(s,{depth:.7,bevelEnabled:false}).translate(0,0,-.35)})()
export function CoilRestraint(){
 const deck=.79
 return <group name="coil_anti_tip_support">
  {[1,-1].map(side=><group key={side} scale-x={side}>
   <mesh geometry={WEDGE} position={[0,deck,0]} castShadow><meshStandardMaterial color={YELLOW} roughness={.5} metalness={.2}/></mesh>
   {/* 쐐기 경사면의 고무 패드 */}
   <mesh position={[.48,deck+.18,0]} rotation-z={Math.PI/4}><boxGeometry args={[.012,.2,.66]}/><meshStandardMaterial color={BLACK} roughness={.95}/></mesh>
  </group>)}
  {[1,-1].map(face=>[-.45,.45].map(x=><group key={face+'_'+x} position={[x,deck,face*.3]}>
   <mesh position={[0,.24,0]} castShadow><boxGeometry args={[.06,.48,.06]}/><meshStandardMaterial color={YELLOW} roughness={.5} metalness={.2}/></mesh>
   <mesh position={[0,.42,-face*.06]}><boxGeometry args={[.1,.14,.03]}/><meshStandardMaterial color={BLACK} roughness={.95}/></mesh>
   {/* 바닥 쪽 경사 보강대 */}
   <mesh position={[0,.1,face*.07]} rotation-x={face*.75}><boxGeometry args={[.04,.26,.04]}/><meshStandardMaterial color={YELLOW} roughness={.5}/></mesh>
   <mesh position={[0,.006,face*.02]}><boxGeometry args={[.12,.012,.16]}/><meshStandardMaterial color="#7d868a" metalness={.6} roughness={.4}/></mesh>
  </group>))}
  {/* 작업자 쪽 옆면 기둥을 잇는 위쪽 가로대 (설비 쪽은 맨드릴이 들어오므로 가로대 없음) */}
  {[1].map(face=><mesh key={face} position={[0,deck+.46,face*.33]}><boxGeometry args={[.96,.04,.04]}/><meshStandardMaterial color={YELLOW} roughness={.5}/></mesh>)}
 </group>
}
