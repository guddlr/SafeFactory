import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { DoubleSide } from 'three'
import { fxLevel } from './cutscene.js'

export const vertexShader = `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const noise = `
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float n=0.;float a=.5;for(int i=0;i<4;i++){n+=a*noise(p);p=p*2.03+vec2(13.1,7.7);a*=.5;}return n;}
`
export const fragmentShader = `
varying vec2 vUv;uniform float time;uniform float strength;uniform float seed;uniform float smoke;
${noise}
void main(){
 vec2 uv=vUv;float t=time+seed*7.3;
 if(smoke>.5){
   vec2 p=(uv-.5)*2.;float n=fbm(uv*5.+vec2(-t*.12,-t*.23));
   float alpha=smoothstep(1.,.22,length(p))*smoothstep(.18,.8,n)*strength*.24;
   gl_FragColor=vec4(mix(vec3(.08,.085,.08),vec3(.30,.29,.27),n),alpha);return;
 }
 float n=fbm(vec2(uv.x*4.2,uv.y*4.8-t*2.6));
 float fine=fbm(vec2(uv.x*10.,uv.y*9.-t*4.));
 float bend=sin(uv.y*7.-t*3.+seed)*.065*uv.y;
 float x=abs(uv.x-.5+bend+(n-.5)*.24*uv.y);
 float width=.40*pow(1.-uv.y,.7);
 float shape=(width-x)*5.+(n-.5)*.9;
 float edge=smoothstep(.0,.28,shape)*(1.-smoothstep(.74,1.,uv.y+(fine-.5)*.26));
 float heat=clamp(shape*.7+(1.-uv.y)*.45+fine*.18,0.,1.);
 vec3 col=mix(vec3(.65,.035,.002),vec3(1.,.30,.012),smoothstep(.1,.55,heat));
 col=mix(col,vec3(1.,.85,.30),smoothstep(.55,.9,heat));
 col=mix(col,vec3(1.,.97,.76),smoothstep(.87,1.,heat));
 float alpha=edge*smoothstep(0.,.08,uv.y)*strength*.82;
 gl_FragColor=vec4(col,alpha);
}`

function Plume({ index, smoke, clock, fx }) {
  const mesh = useRef()
  const uniforms = useMemo(() => ({time:{value:0},strength:{value:0},seed:{value:index*.37},smoke:{value:smoke?1:0}}), [index,smoke])
  useFrame(({camera}) => {
    const t=clock(), lv=fxLevel(fx,t), m=mesh.current
    if(!m)return
    uniforms.time.value=t; uniforms.strength.value=lv
    m.visible=lv>.01
    m.quaternion.copy(camera.quaternion)
    if(smoke){
      const age=((t-10.5)*.22+index*.137)%1
      const size=.7+age*1.7
      m.position.set(Math.sin(index*2.4)*.4+age*.6,.6+age*3.2,Math.cos(index*2.4)*.35)
      m.scale.set(size,size,1)
      uniforms.strength.value=lv*Math.sin(Math.max(0,age)*Math.PI)
    }else{
      const height=(1.05+(index%3)*.32)*(.35+.65*lv)*(1+.09*Math.sin(t*8+index))
      m.position.set(Math.sin(index*2.4)*.43,height/2,Math.cos(index*2.4)*.32)
      m.scale.set(.58+(index%3)*.12,height,1)
    }
  })
  return <mesh ref={mesh} renderOrder={smoke?1:2}>
    <planeGeometry args={[1,1]} />
    <shaderMaterial uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader} transparent depthWrite={false} side={DoubleSide} toneMapped={false} />
  </mesh>
}

export default function CinematicFire({position,clock,fx}) {
  const embers=useRef()
  useFrame(()=>{
    const t=clock(),lv=fxLevel(fx,t)
    if(!embers.current)return
    embers.current.visible=lv>.12
    embers.current.children.forEach((m,i)=>{
      const age=((t-10.5)*(.5+(i%3)*.11)+i*.071)%1
      m.position.set(Math.sin(i*3.7)*(.3+age*.5),.2+age*2.6,Math.cos(i*2.7)*.35+age*.3)
      m.scale.setScalar(Math.max(0,lv*(1-age)))
    })
  })
  return <group position={position}>
    {Array.from({length:10},(_,i)=><Plume key={`s${i}`} index={i} smoke clock={clock} fx={fx}/>)}
    {Array.from({length:7},(_,i)=><Plume key={`f${i}`} index={i} clock={clock} fx={fx}/>)}
    <group ref={embers}>{Array.from({length:20},(_,i)=><mesh key={i}><sphereGeometry args={[.012,4,4]}/><meshBasicMaterial color={i%3?'#ff9c32':'#ffe9a5'} toneMapped={false}/></mesh>)}</group>
  </group>
}
