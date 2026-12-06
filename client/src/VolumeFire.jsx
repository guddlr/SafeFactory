// 사고 장면의 불: 3D 잡음으로 쌓은 볼륨 불꽃(어느 각도에서나 입체) + 그 위로 퍼지며 오르는 검은 연기 + 깜빡이는 불빛.
// (불 비교 페이지 firelab.html 의 후보 E)
// 시간은 사고 장면 시계(clock)를 따른다 → 영상 녹화 때도 프레임마다 같은 모습이 나온다.
// size: 기기마다 불 크기(1 = 높이 약 2.3 m·폭 약 0.9 m). 불은 fxLevel 에 맞춰 작게 붙었다가 커진다.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, BackSide, Matrix4, NormalBlending, Vector3 } from 'three'
import { fxLevel } from './cutscene.js'

const NOISE3 = `
float hash3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm3(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*noise3(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
`
const HALF = [0.62, 1.15, 0.62]
const V3 = a => `vec3(${a.map(v => v.toFixed(2)).join(',')})`
const flameFrag = `
uniform float time;uniform float strength;uniform vec3 camObj;varying vec3 vPos;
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
vec3 flameColor(float t){
 vec3 c=mix(vec3(.45,.03,.0),vec3(1.,.28,.02),smoothstep(.05,.4,t));
 c=mix(c,vec3(1.,.62,.12),smoothstep(.35,.7,t));
 return mix(c,vec3(1.,.93,.7),smoothstep(.75,1.,t));
}
void main(){
 vec3 ro=camObj,rd=normalize(vPos-camObj);
 vec3 bmax=${V3(HALF)},bmin=-bmax;
 vec3 t0=(bmin-ro)/rd,t1=(bmax-ro)/rd,lo=min(t0,t1),hi=max(t0,t1);
 float tn=max(max(max(lo.x,lo.y),lo.z),0.),tf=min(min(hi.x,hi.y),hi.z);
 if(tf<=tn||strength<.01)discard;
 const int STEPS=56;float dt=(tf-tn)/float(STEPS),j=hash3(vec3(gl_FragCoord.xy,fract(time)));
 vec3 col=vec3(0);float trans=1.;
 for(int i=0;i<STEPS;i++){
  vec3 p=ro+rd*(tn+(float(i)+j)*dt);float h;float d=density(p,h)*strength;
  if(d>.001){
   float temp=clamp(d*1.1-h*.6+.02,0.,1.);
   // 속 불꽃만 노랗게 밝고 대부분은 주황·빨강 (하얗게 날아가지 않게)
   vec3 e=flameColor(temp)*(.55+2.*temp*temp);
   float a=clamp(d*dt*9.,0.,1.);
   col+=e*a*trans;trans*=1.-a*.6;
   if(trans<.03)break;
  }
 }
 gl_FragColor=vec4(col,1.);
}`
const flameVert = `varying vec3 vPos;void main(){vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`

const smokeVert = `
uniform float time;uniform float scale;attribute float seed;varying float vAge;varying float vSeed;
float h1(float n){return fract(sin(n)*43758.5453);}
void main(){
 float life=4.2+h1(seed*5.)*2.,age=fract(time/life+h1(seed*7.7));vAge=age;vSeed=seed;
 float a=h1(seed*1.3)*6.2832,r=sqrt(h1(seed*2.9));
 float spread=.25+age*1.2+smoothstep(.55,1.,age)*1.4; // 높이 올라가면 천장 쪽으로 넓게 퍼진다
 vec3 p=vec3(cos(a)*r*spread,1.3+age*4.4,sin(a)*r*spread*.9);
 p.x+=sin(time*.7+seed*5.)*.25*age+age*.35;
 vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
 gl_PointSize=(.6+age*1.9)*620.*scale/-mv.z*(projectionMatrix[1][1]/2.1445);
}`
const smokeFrag = `
uniform float time;uniform float strength;varying float vAge;varying float vSeed;
${NOISE3}
void main(){
 vec2 c=gl_PointCoord-.5;float r=length(c)*2.;if(r>1.)discard;
 float n=fbm3(vec3(c*3.+vSeed,time*.6+vSeed));
 float a=smoothstep(1.,.2,r)*smoothstep(.25,.75,n)*smoothstep(0.,.15,vAge)*(1.-vAge*.8)*.62*strength;
 gl_FragColor=vec4(mix(vec3(.03,.028,.026),vec3(.17,.16,.15),n),a);
}`

// 불티: 불꽃 속에서 튀어 올라 흩어지며 식는다
const emberVert = `
uniform float time;uniform float scale;attribute float seed;varying float vAge;
float h1(float n){return fract(sin(n)*43758.5453);}
void main(){
 float life=1.4+h1(seed)*1.2,age=fract(time/life+h1(seed*3.3));vAge=age;
 float a=h1(seed*1.7)*6.2832;
 vec3 p=vec3(cos(a)*(.15+age*.7*h1(seed*4.)),age*(2.+h1(seed*6.)*1.8),sin(a)*(.15+age*.5*h1(seed*8.)));
 p.x+=sin(time*4.+seed*30.)*.15*age;
 vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
 gl_PointSize=max(1.5,.03*620.*scale/-mv.z);
}`
const emberFrag = `
uniform float strength;varying float vAge;
void main(){vec2 c=gl_PointCoord-.5;float r=length(c)*2.;if(r>1.)discard;
 gl_FragColor=vec4(vec3(1.,.62,.22)*(1.-vAge)*2.2*(1.-r)*strength,1.);}`
// 바닥 빛: 불 밑의 바닥·물체 면이 달아올라 빛난다(불이 떠 있지 않고 붙어 타는 느낌)
const glowFrag = `
uniform float strength;uniform float time;varying vec2 vUv;
void main(){float r=length(vUv-.5)*2.;float f=.85+.15*sin(time*11.)+.08*sin(time*23.+1.);
 gl_FragColor=vec4(vec3(1.,.42,.08)*pow(max(0.,1.-r),2.2)*strength*f*.9,1.);}`
const glowVert = `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const SMOKE = 190, EMBERS = 70
// levelAt(t): 불 세기 0..1 (없으면 fxLevel). tilt: 불꽃 방향(맨홀에서 옆으로 뿜는 불 등) — 연기는 늘 위로 오른다
export const igniteAt = (at, ramp = .8) => t => Math.min(1, Math.max(0, (t - at) / ramp)) ** .7
export default function VolumeFire({ position = [0, 0, 0], clock, fx = 'fire', size = 1, light = true, start = 10.5, levelAt, tilt = [0, 0, 0], smoke = true }) {
  const group = useRef(), flame = useRef(), lamp = useRef()
  const flameU = useMemo(() => ({ time: { value: 0 }, strength: { value: 0 }, camObj: { value: new Vector3() } }), [])
  const smokeU = useMemo(() => ({ time: { value: 0 }, strength: { value: 0 }, scale: { value: 1 } }), [])
  const emberU = useMemo(() => ({ time: { value: 0 }, strength: { value: 0 }, scale: { value: 1 } }), [])
  const glowU = useMemo(() => ({ time: { value: 0 }, strength: { value: 0 } }), [])
  const emberSeeds = useMemo(() => Float32Array.from({ length: EMBERS }, (_, i) => i + 1), [])
  const emberPos = useMemo(() => new Float32Array(EMBERS * 3), [])
  const glow = useRef()
  const seeds = useMemo(() => Float32Array.from({ length: SMOKE }, (_, i) => i + 1), [])
  const pos = useMemo(() => new Float32Array(SMOKE * 3), [])
  const inv = useMemo(() => new Matrix4(), [])
  useFrame(({ camera }) => {
    const t = clock(), lv = levelAt ? levelAt(t) : fxLevel(fx, t), g = group.current, f = flame.current
    if (!g || !f) return
    g.visible = lv > .01
    // 붙는 순간에는 작은 불꽃, 커지면서 위로 자란다
    const grow = .35 + .65 * lv
    g.scale.set(size * (.6 + .4 * lv), size * grow, size * (.6 + .4 * lv))
    flameU.time.value = smokeU.time.value = t - start
    flameU.strength.value = Math.min(1, lv * 1.6)
    smokeU.strength.value = lv; smokeU.scale.value = size * grow
    emberU.time.value = glowU.time.value = t - start; emberU.strength.value = Math.min(1, lv * 1.4); emberU.scale.value = size
    glowU.strength.value = Math.min(1, lv * 1.5)
    if (glow.current) { glow.current.visible = lv > .01; glow.current.scale.setScalar(size * (1.6 + .6 * lv)) }
    f.updateWorldMatrix(true, false)
    flameU.camObj.value.copy(camera.position).applyMatrix4(inv.copy(f.matrixWorld).invert())
    // 불빛은 불꽃과 같은 박자로 흔들리며 주변을 주황빛으로 비춘다
    if (lamp.current) lamp.current.intensity = lv * size * 16 * (.78 + .12 * Math.sin(t * 13.1) + .07 * Math.sin(t * 23.7 + 1) + .05 * Math.sin(t * 5.3))
  })
  return <group position={position}>
    <group ref={group} visible={false}>
      <group rotation={tilt}>
      <mesh ref={flame} position={[0, HALF[1], 0]} renderOrder={3}>
        <boxGeometry args={HALF.map(v => v * 2)} />
        <shaderMaterial uniforms={flameU} vertexShader={flameVert} fragmentShader={flameFrag} side={BackSide} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </mesh>
      </group>
      <points frustumCulled={false} renderOrder={1} visible={smoke}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={SMOKE} array={pos} itemSize={3} />
          <bufferAttribute attach="attributes-seed" count={SMOKE} array={seeds} itemSize={1} />
        </bufferGeometry>
        <shaderMaterial uniforms={smokeU} vertexShader={smokeVert} fragmentShader={smokeFrag} transparent depthWrite={false} blending={NormalBlending} toneMapped={false} />
      </points>
      <points frustumCulled={false} renderOrder={4}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={EMBERS} array={emberPos} itemSize={3} />
          <bufferAttribute attach="attributes-seed" count={EMBERS} array={emberSeeds} itemSize={1} />
        </bufferGeometry>
        <shaderMaterial uniforms={emberU} vertexShader={emberVert} fragmentShader={emberFrag} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </points>
    </group>
    <mesh ref={glow} rotation-x={-Math.PI / 2} position={[0, .015, 0]} visible={false} renderOrder={2}>
      <planeGeometry args={[1, 1]} />
      <shaderMaterial uniforms={glowU} vertexShader={glowVert} fragmentShader={glowFrag} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
    </mesh>
    {light && <pointLight ref={lamp} position={[0, size * .9, 0]} color="#ff8a2a" intensity={0} distance={10 * size} decay={1.6} castShadow shadow-mapSize={[512, 512]} shadow-bias={-.002} />}
  </group>
}
