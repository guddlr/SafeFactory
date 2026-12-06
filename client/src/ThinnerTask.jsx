import {useEffect,useMemo,useRef,useState} from 'react'
import {Shape} from 'three'
import {useFrame} from '@react-three/fiber'
import {Text,Html} from '@react-three/drei'
import {toWorld} from './cutscene.js'
import {thinnerTask,cabinetWorld,CABINET_BOX} from './thinnerTask.js'

// 실제 인화성 물질 저장 캐비닛(45갤런급, 국내 '인화성 물질 보관 캐비넷')을 본떠 만든다
//  · 이중벽 강판, 안전 황색 분체도장, 폭 1.09 × 깊이 0.46 × 높이 1.65 m
//  · 양여닫이 자동폐쇄 문(전장 피아노 경첩), 오른쪽 문 가운데 3점 잠금 손잡이와 열쇠
//  · 문 전면 빨간 글씨 '인화성 물질 / 화기엄금', GHS 인화성 그림문자(빨간 마름모 + 불꽃)
//  · 양 옆면 화염방지기 달린 환기구, 접지 단자, 높이 조절 발 4개
//  · 안쪽: 누액 방지 섬프(바닥 5 cm 턱) + 높이 조절 선반 1단 — 넣은 신너 통이 선반 위에 실제로 놓인다
const W=1.09,D=.46,H=1.65,WALL=.025
const YELLOW='#f0b81c',RED='#c8221b',DARK='#2a2d2c',GALV='#b9c0c2'

function Mat({color,metal=.35,rough=.5}){return <meshStandardMaterial color={color} metalness={metal} roughness={rough}/>}

// 4 L 각관 신너 통(함석): 은색 몸통, 노란 라벨에 빨간 띠, 빨간 주둥이 캡, 철사 손잡이
export function ThinnerCan(props){
 return <group {...props}>
  <mesh position={[0,.122,0]} castShadow receiveShadow><boxGeometry args={[.16,.24,.11]}/><Mat color="#c9cdd0" metal={.8} rough={.32}/></mesh>
  <mesh position={[0,.244,0]}><boxGeometry args={[.165,.008,.115]}/><Mat color="#aeb3b6" metal={.85} rough={.3}/></mesh>
  {[1,-1].map(side=><group key={side} rotation-y={side<0?Math.PI:0}>
   <mesh position={[0,.115,.0556]}><planeGeometry args={[.15,.17]}/><Mat color="#f3d22b" metal={0} rough={.6}/></mesh>
   <mesh position={[0,.16,.0558]}><planeGeometry args={[.15,.04]}/><Mat color={RED} metal={0} rough={.6}/></mesh>
   <Text position={[0,.16,.0562]} fontSize={.026} color="white" anchorX="center" anchorY="middle">신 나</Text>
   <Text position={[0,.09,.0562]} fontSize={.015} color={DARK} anchorX="center" anchorY="middle" maxWidth={.14}>{'인화성 액체\n4 L'}</Text>
  </group>)}
  <mesh position={[.045,.262,0]}><cylinderGeometry args={[.017,.019,.03,14]}/><Mat color={RED} metal={0} rough={.5}/></mesh>
  <mesh position={[-.02,.27,0]} rotation-z={Math.PI/2} rotation-y={Math.PI/2}><torusGeometry args={[.035,.003,6,16,Math.PI]}/><Mat color="#8c9396" metal={.9} rough={.3}/></mesh>
 </group>
}

const FLAME=(()=>{const s=new Shape();s.moveTo(0,-.022);s.bezierCurveTo(.026,-.022,.03,.0,.012,.02);s.bezierCurveTo(.014,.008,.004,.004,.002,.012);s.bezierCurveTo(.0,.026,-.01,.03,-.008,.04);s.bezierCurveTo(-.03,.02,-.028,-.022,0,-.022);return s})()
function GhsFlame({position,size=1}){
 return <group position={position} scale={size}>
  <mesh rotation-z={Math.PI/4}><planeGeometry args={[.1,.1]}/><meshStandardMaterial color={RED} roughness={.6}/></mesh>
  <mesh rotation-z={Math.PI/4} position={[0,0,.0005]}><planeGeometry args={[.086,.086]}/><meshStandardMaterial color="white" roughness={.6}/></mesh>
  <mesh position={[0,-.005,.001]}><shapeGeometry args={[FLAME]}/><meshStandardMaterial color={DARK}/></mesh>
  <mesh position={[0,-.034,.001]}><planeGeometry args={[.05,.006]}/><meshStandardMaterial color={DARK}/></mesh>
 </group>
}

// 문 한 짝: 경첩(바깥쪽 모서리)을 원점으로 회전. side=-1 왼쪽, 1 오른쪽
function Door({side,open,words}){
 const ref=useRef()
 useFrame((_,dt)=>{if(ref.current){const target=open?side*1.75:0;ref.current.rotation.y+=(target-ref.current.rotation.y)*Math.min(1,dt*4)}})
 const w=W/2-.012,cx=-side*w/2
 return <group ref={ref} position={[side*(W/2-.004),0,D/2]}>
  <mesh position={[cx,H/2+.03,.012]} castShadow><boxGeometry args={[w,H-.17,.022]}/><Mat color={YELLOW}/></mesh>
  {/* 문 안쪽 보강 패널과 경첩 */}
  <mesh position={[cx,H/2+.03,-.004]}><boxGeometry args={[w-.06,H-.3,.012]}/><Mat color="#d9a416"/></mesh>
  <mesh position={[0,H/2+.03,.006]}><cylinderGeometry args={[.007,.007,H-.2,8]}/><Mat color={GALV} metal={.8} rough={.35}/></mesh>
  <Text position={[cx,1.28,.024]} fontSize={.085} color={RED} anchorX="center" anchorY="middle" fontWeight={700}>{words[0]}</Text>
  <Text position={[cx,1.15,.024]} fontSize={.085} color={RED} anchorX="center" anchorY="middle" fontWeight={700}>{words[1]}</Text>
  {side<0&&<GhsFlame position={[cx,.92,.0235]} size={1.6}/>}
  {side>0&&<group position={[-w+.05,.9,.03]}>
   {/* 3점 잠금 패들 손잡이 + 열쇠 구멍 */}
   <mesh><boxGeometry args={[.05,.16,.012]}/><Mat color="#9aa2a6" metal={.85} rough={.25}/></mesh>
   <mesh position={[0,-.02,.012]}><boxGeometry args={[.028,.09,.014]}/><Mat color="#c4cacc" metal={.9} rough={.2}/></mesh>
   <mesh position={[0,.06,.008]} rotation-x={Math.PI/2}><cylinderGeometry args={[.009,.009,.006,12]}/><Mat color="#d7b14a" metal={.9} rough={.25}/></mesh>
  </group>}
  {side>0&&<Text position={[cx,.6,.024]} fontSize={.032} color={DARK} anchorX="center" maxWidth={w-.06}>{'자동폐쇄 문\n사용 후 반드시 닫을 것'}</Text>}
 </group>
}

export function FlammableCabinet({open,stored=0}){
 const shelfY=.82
 return <group name="flammable_storage_cabinet" userData={{collisionBoxes:[CABINET_BOX]}}>
  {/* 몸체: 양 옆판·뒤판·지붕·바닥 섬프 */}
  {[-1,1].map(x=><mesh key={x} position={[x*(W/2-WALL/2),H/2+.04,0]} castShadow receiveShadow><boxGeometry args={[WALL,H,D]}/><Mat color={YELLOW}/></mesh>)}
  <mesh position={[0,H/2+.04,-D/2+WALL/2]} receiveShadow><boxGeometry args={[W,H,WALL]}/><Mat color={YELLOW}/></mesh>
  <mesh position={[0,H+.04-WALL/2,0]} castShadow><boxGeometry args={[W,WALL,D]}/><Mat color={YELLOW}/></mesh>
  <mesh position={[0,.06,0]} receiveShadow><boxGeometry args={[W,.04,D]}/><Mat color={YELLOW}/></mesh>
  <mesh position={[0,.1,D/2-.02]}><boxGeometry args={[W-.04,.06,.02]}/><Mat color={YELLOW}/></mesh>
  {/* 안쪽: 짙은 내벽, 섬프 바닥, 아연도금 선반 */}
  <mesh position={[0,H/2+.06,-D/2+WALL+.002]}><planeGeometry args={[W-.06,H-.08]}/><Mat color="#c79a17" rough={.7}/></mesh>
  <mesh position={[0,shelfY,.01]} receiveShadow><boxGeometry args={[W-.06,.018,D-.08]}/><Mat color={GALV} metal={.7} rough={.35}/></mesh>
  <mesh position={[0,shelfY+.02,D/2-.06]}><boxGeometry args={[W-.06,.03,.012]}/><Mat color={GALV} metal={.7} rough={.35}/></mesh>
  <Text position={[0,.112,D/2-.005]} fontSize={.022} color={DARK} anchorX="center">누액 방지 섬프 · 5 cm</Text>
  {/* 옆면: 화염방지기 환기구(위·아래), 접지 단자 */}
  {[-1,1].map(x=>[.35,1.45].map(y=><group key={x+'_'+y} position={[x*(W/2+.004),y,0]} rotation-z={x*Math.PI/2}>
   <mesh><cylinderGeometry args={[.04,.04,.012,20]}/><Mat color="#c5ccce" metal={.85} rough={.3}/></mesh>
   <mesh position={[0,-x*.008,0]}><cylinderGeometry args={[.025,.025,.006,16]}/><Mat color={DARK}/></mesh>
  </group>))}
  <group position={[W/2+.008,.25,.12]}>
   <mesh rotation-z={Math.PI/2}><cylinderGeometry args={[.012,.012,.02,10]}/><Mat color="#c9a640" metal={.9} rough={.25}/></mesh>
   <mesh position={[.015,.04,0]}><boxGeometry args={[.004,.05,.05]}/><meshStandardMaterial color="#3f9a3a"/></mesh>
  </group>
  {/* 높이 조절 발 */}
  {[-1,1].map(x=>[-1,1].map(z=><mesh key={x+'_'+z} position={[x*(W/2-.06),.02,z*(D/2-.06)]}><cylinderGeometry args={[.028,.032,.04,12]}/><Mat color={DARK} metal={.4}/></mesh>))}
  {/* 문 위 머리판 */}
  <mesh position={[0,H-.04,D/2+.008]}><boxGeometry args={[W,.06,.012]}/><Mat color={YELLOW}/></mesh>
  <Door side={-1} open={open} words={['인화성','화기']}/>
  <Door side={1} open={open} words={['물질','엄금']}/>
  {/* 넣은 신너 통: 선반 위에 나란히 */}
  {Array.from({length:stored},(_,i)=><ThinnerCan key={i} position={[-.33+i*.2,shelfY+.009,.02]}/>)}
 </group>
}

// 현장에 놓인 신너 통(집을 수 있음)과 격리 캐비닛
export default function ThinnerTask({sc,round,reach=[],onCan,onCabinet,labels=true}){
 const task=thinnerTask(sc)
 const state=round.thinner??{taken:[],stored:0}
 const done=!!round.nodes.fuel_removed
 const [peek,setPeek]=useState(false)
 const holding=(round.held??[]).includes('신너 통')
 useEffect(()=>{if(!state.stored)return;setPeek(true);const t=setTimeout(()=>setPeek(false),6000);return ()=>clearTimeout(t)},[state.stored])
 const cabinet=useMemo(()=>task&&cabinetWorld(sc),[sc,task])
 if(!task)return null
 const stored=done?task.cans.length:state.stored
 const cursor=on=>{document.body.style.cursor=on?'pointer':''}
 const nearCabinet=reach.includes('thinner:cabinet')
 return <group name="thinner_isolation">
  {!done&&task.cans.map((can,i)=>state.taken.includes(i)?null:<group key={i} position={toWorld(sc.hazard,can.pos)} rotation-y={(sc.hazard.yaw??0)*Math.PI/180+can.yaw} userData={{noCollide:true}}
   onClick={e=>{if(e.delta>6||!reach.includes(`thinner:${i}`))return;e.stopPropagation();onCan(i)}}
   onPointerOver={e=>{if(reach.includes(`thinner:${i}`)){e.stopPropagation();cursor(true)}}} onPointerOut={()=>cursor(false)}>
   <ThinnerCan/>
   {/* 눌러지는 범위는 통보다 넉넉하게 */}
   <mesh position={[0,.13,0]}><boxGeometry args={[.32,.4,.28]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>
   {labels&&reach.includes(`thinner:${i}`)&&<Html position={[0,.42,0]} center zIndexRange={[39,0]} style={{pointerEvents:'none'}}><div className="action-point-tag">신너 통 집기 (클릭)</div></Html>}
  </group>)}
  <group position={cabinet.pos} rotation-y={cabinet.yaw}
   onClick={e=>{if(e.delta>6||!nearCabinet)return;e.stopPropagation();if(holding)onCabinet();else setPeek(v=>!v)}}
   onPointerOver={e=>{if(nearCabinet){e.stopPropagation();cursor(true)}}} onPointerOut={()=>cursor(false)}>
   <FlammableCabinet open={peek||nearCabinet&&holding} stored={stored}/>
   {labels&&nearCabinet&&<Html position={[0,1.85,.3]} center zIndexRange={[39,0]} style={{pointerEvents:'none'}}><div className="action-point-tag">{holding?'신너 통 넣기 (클릭)':done?'격리 보관 완료 · 클릭하여 내부 확인':'인화성 물질 저장 캐비닛'}</div></Html>}
  </group>
 </group>
}
