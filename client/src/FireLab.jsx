// 개발용: 불 표현 후보를 같은 바닥·조명에서 나란히 비교하는 페이지 (/firelab.html)
//  A 지금 불(판 셰이더) / B 볼륨 불(레이마칭) / C 입자 불 / D 볼륨 + 입자 연기·불티 + 깜빡이는 조명
import { StrictMode, useMemo, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { AdditiveBlending, BackSide, Matrix4, NormalBlending, Vector3 } from 'three'
import CinematicFire from './CinematicFire.jsx'

const NOISE3 = `
float hash3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm3(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*noise3(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
`

// ---------------------------------------------------------------- B. 볼륨 불: 상자 안을 광선으로 훑으며 3D 잡음으로 불꽃 밀도를 쌓는다
const HALF = [0.62, 1.15, 0.62]
const volumeFrag = `
uniform float time;uniform vec3 camObj;varying vec3 vPos;
${NOISE3}
float density(vec3 p,out float h){
 h=(p.y+${HALF[1].toFixed(2)})/${(HALF[1] * 2).toFixed(2)};
 vec3 q=p;q.x+=sin(time*1.9+p.y*2.6)*.07*h;q.z+=cos(time*1.4+p.y*2.1)*.05*h;
 float n=fbm3(vec3(q.x*2.7,q.y*1.7-time*2.1,q.z*2.7));
 float m=fbm3(vec3(q.x*5.5,q.y*4.2-time*3.4,q.z*5.5));
 float r=length(q.xz);
 float radius=(.46*pow(1.-h,.8)+.02)*(.7+.6*n);
 float d=(radius-r)*5.5+(n-.5)*1.6+(m-.5)*.8-h*.9;
 return clamp(d,0.,1.)*smoothstep(0.,.05,h);
}
vec3 flameColor(float t){ // 온도 0..1 → 진한 빨강 → 주황 → 노랑 → 흰빛
 vec3 c=mix(vec3(.45,.03,.0),vec3(1.,.28,.02),smoothstep(.05,.4,t));
 c=mix(c,vec3(1.,.62,.12),smoothstep(.35,.7,t));
 return mix(c,vec3(1.,.93,.7),smoothstep(.75,1.,t));
}
void main(){
 vec3 ro=camObj,rd=normalize(vPos-camObj);
 vec3 bmin=-vec3(${HALF.map(v => v.toFixed(2)).join(',')}),bmax=vec3(${HALF.map(v => v.toFixed(2)).join(',')});
 vec3 t0=(bmin-ro)/rd,t1=(bmax-ro)/rd,lo=min(t0,t1),hi=max(t0,t1);
 float tn=max(max(max(lo.x,lo.y),lo.z),0.),tf=min(min(hi.x,hi.y),hi.z);
 if(tf<=tn)discard;
 const int STEPS=56;float dt=(tf-tn)/float(STEPS),j=hash3(vec3(gl_FragCoord.xy,fract(time)));
 vec3 col=vec3(0);float trans=1.;
 for(int i=0;i<STEPS;i++){
  vec3 p=ro+rd*(tn+(float(i)+j)*dt);float h;float d=density(p,h);
  if(d>.001){
   float temp=clamp(d*1.25-h*.55+.1,0.,1.);
   vec3 e=flameColor(temp)*(.8+4.5*temp*temp);
   float a=clamp(d*dt*9.,0.,1.);
   col+=e*a*trans;trans*=1.-a*.6;
   if(trans<.03)break;
  }
 }
 gl_FragColor=vec4(col,1.);
}`
const volumeVert = `varying vec3 vPos;void main(){vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`

function VolumeFlame({ scale = 1 }) {
  const mesh = useRef()
  const uniforms = useMemo(() => ({ time: { value: 0 }, camObj: { value: new Vector3() } }), [])
  const inv = useMemo(() => new Matrix4(), [])
  useFrame(({ clock, camera }) => {
    const m = mesh.current; if (!m) return
    uniforms.time.value = clock.elapsedTime
    m.updateWorldMatrix(true, false)
    uniforms.camObj.value.copy(camera.position).applyMatrix4(inv.copy(m.matrixWorld).invert())
  })
  return <mesh ref={mesh} position={[0, HALF[1] * scale, 0]} scale={scale}>
    <boxGeometry args={HALF.map(v => v * 2)} />
    <shaderMaterial uniforms={uniforms} vertexShader={volumeVert} fragmentShader={volumeFrag} side={BackSide} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
  </mesh>
}

// ---------------------------------------------------------------- C. 입자: 작은 빛 덩어리 수백 개가 솟아오르며 식는다 (불꽃·연기·불티)
const particleVert = `
uniform float time;uniform float kind;attribute float seed;varying float vAge;varying float vSeed;
float h1(float n){return fract(sin(n)*43758.5453);}
void main(){
 float life=kind<.5?.9+h1(seed*3.1)*.5:kind<1.5?3.2+h1(seed*5.)*1.5:1.6+h1(seed)*1.2;
 float age=fract(time/life+h1(seed*7.7));vAge=age;vSeed=seed;
 float a=h1(seed*1.3)*6.2832,r=sqrt(h1(seed*2.9));
 vec3 p;
 if(kind<.5){ // 불꽃: 바닥 원판에서 출발해 가운데로 모이며 위로
  p=vec3(cos(a)*r*.42*(1.-age*.85),age*(1.3+h1(seed*9.)*.9),sin(a)*r*.36*(1.-age*.85));
  p.x+=sin(time*3.1+seed*17.+age*5.)*.10*age;p.z+=cos(time*2.6+seed*11.+age*4.)*.08*age;
 }else if(kind<1.5){ // 연기: 불꽃 위에서 퍼지며 천천히 오른다
  p=vec3(cos(a)*r*(.25+age*1.1),1.3+age*3.4,sin(a)*r*(.22+age*.9));
  p.x+=sin(time*.7+seed*5.)*.25*age+age*.45;
 }else{ // 불티: 빠르게 튀어 올라 흩어진다
  p=vec3(cos(a)*(.2+age*.8*h1(seed*4.)),age*(2.2+h1(seed*6.)*1.6),sin(a)*(.2+age*.6*h1(seed*8.)));
  p.x+=sin(time*4.+seed*30.)*.15*age;
 }
 vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
 float size=kind<.5?(.55-.35*age)*(.7+h1(seed*2.)*.6):kind<1.5?(.6+age*1.9):.025;
 gl_PointSize=size*620./-mv.z;
}`
const particleFrag = `
uniform float kind;uniform float time;varying float vAge;varying float vSeed;
${NOISE3}
void main(){
 vec2 c=gl_PointCoord-.5;float r=length(c)*2.;if(r>1.)discard;
 float n=fbm3(vec3(c*3.+vSeed,time*.6+vSeed));
 if(kind<.5){
  float soft=pow(1.-r,1.6)*(.6+.8*n);
  vec3 col=mix(vec3(1.,.9,.6),vec3(1.,.42,.06),smoothstep(.05,.4,vAge));
  col=mix(col,vec3(.55,.05,.0),smoothstep(.45,.9,vAge));
  gl_FragColor=vec4(col*soft*(1.-smoothstep(.6,1.,vAge))*.55,1.);
 }else if(kind<1.5){
  float a=smoothstep(1.,.2,r)*smoothstep(.25,.75,n)*smoothstep(0.,.15,vAge)*(1.-vAge)*.32;
  gl_FragColor=vec4(mix(vec3(.05),vec3(.22,.21,.2),n),a);
 }else{
  gl_FragColor=vec4(vec3(1.,.7,.3)*(1.-vAge)*2.*(1.-r),1.);
 }
}`
function Particles({ count, kind, normal }) {
  const ref = useRef()
  const seeds = useMemo(() => Float32Array.from({ length: count }, (_, i) => i + 1), [count])
  const pos = useMemo(() => new Float32Array(count * 3), [count])
  const uniforms = useMemo(() => ({ time: { value: 0 }, kind: { value: kind } }), [kind])
  useFrame(({ clock }) => { uniforms.time.value = clock.elapsedTime })
  return <points ref={ref} frustumCulled={false} renderOrder={normal ? 1 : 2}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" count={count} array={pos} itemSize={3} />
      <bufferAttribute attach="attributes-seed" count={count} array={seeds} itemSize={1} />
    </bufferGeometry>
    <shaderMaterial uniforms={uniforms} vertexShader={particleVert} fragmentShader={particleFrag} transparent depthWrite={false} blending={normal ? NormalBlending : AdditiveBlending} toneMapped={false} />
  </points>
}

// 불빛: 불꽃처럼 불규칙하게 깜빡이며 주변 바닥·물체를 비춘다
function FlickerLight({ power = 1 }) {
  const light = useRef()
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (light.current) light.current.intensity = power * 9 * (.78 + .12 * Math.sin(t * 13.1) + .07 * Math.sin(t * 23.7 + 1) + .05 * Math.sin(t * 5.3))
  })
  return <pointLight ref={light} position={[0, 1, 0]} color="#ff8a2a" distance={8} decay={1.7} castShadow />
}

// 비교 기준 소품: 금속 드럼과 바닥 위 용제 웅덩이
function Props() {
  return <>
    <mesh position={[.8, .45, -.5]} castShadow receiveShadow><cylinderGeometry args={[.29, .29, .9, 24]} /><meshStandardMaterial color="#3a4a5a" metalness={.6} roughness={.45} /></mesh>
    <mesh position={[0, .005, 0]} rotation-x={-Math.PI / 2}><circleGeometry args={[.7, 32]} /><meshStandardMaterial color="#111" roughness={.15} metalness={.2} /></mesh>
  </>
}

const CANDIDATES = [
  { id: 'A', name: 'A. 지금 불', note: '판 7장 셰이더 + 연기 판', make: () => <><CinematicFire position={[0, 0, 0]} clock={() => 14 + performance.now() / 1000} fx="fire" /><FlickerLight power={.8} /></> },
  { id: 'B', name: 'B. 볼륨 불', note: '3D 잡음 레이마칭 (어느 각도에서나 입체)', make: () => <><VolumeFlame /><FlickerLight /></> },
  { id: 'C', name: 'C. 입자 불', note: '빛 입자 700개 + 연기 + 불티', make: () => <><Particles count={700} kind={0} /><Particles count={90} kind={1} normal /><Particles count={60} kind={2} /><FlickerLight /></> },
  { id: 'E', name: 'E. 볼륨 불 + 연기', note: 'B 불꽃 위로 검은 연기가 퍼지며 오름', make: () => <><VolumeFlame /><Particles count={140} kind={1} normal /><FlickerLight /></> },
  { id: 'D', name: 'D. 볼륨 + 입자 (종합)', note: '볼륨 불꽃 + 입자 불꽃 가장자리 + 연기·불티 + 불빛', make: () => <><VolumeFlame /><Particles count={260} kind={0} /><Particles count={110} kind={1} normal /><Particles count={70} kind={2} /><FlickerLight power={1.1} /></> },
]

function Lab() {
  const only = new URLSearchParams(location.search).get('only')
  const list = only ? CANDIDATES.filter(c => c.id === only) : CANDIDATES
  const gap = 3.2
  return <Canvas shadows dpr={[1, 1.5]} camera={{ position: only ? [0, 1.6, 4.2] : [0, 2.4, 9], fov: 50 }} gl={{ antialias: true }}>
    <color attach="background" args={['#0b0c0e']} />
    <fog attach="fog" args={['#0b0c0e', 10, 26]} />
    <hemisphereLight args={['#8a93a0', '#1a1712', .25]} />
    <directionalLight position={[4, 8, 3]} intensity={.25} />
    <mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[40, 20]} /><meshStandardMaterial color="#5b5d5f" roughness={.85} /></mesh>
    {list.map((c, i) => <group key={c.id} position={[(i - (list.length - 1) / 2) * gap, 0, 0]}>
      {c.make()}<Props />
      <Html position={[0, -.05, 1.3]} center style={{ color: '#fff', font: '600 14px system-ui', whiteSpace: 'nowrap', textAlign: 'center', textShadow: '0 1px 3px #000' }}>{c.name}<div style={{ fontWeight: 400, fontSize: 11, opacity: .75 }}>{c.note}</div></Html>
    </group>)}
    <OrbitControls target={[0, 1, 0]} />
    <EffectComposer multisampling={0}>
      <Bloom intensity={.9} luminanceThreshold={.55} luminanceSmoothing={.3} mipmapBlur />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  </Canvas>
}

createRoot(document.getElementById('root')).render(<StrictMode><div style={{ width: '100vw', height: '100vh' }}><Lab /></div></StrictMode>)
