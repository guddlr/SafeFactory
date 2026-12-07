import Co2CuttingStation from './Co2CuttingStation.jsx'
import {ConveyorScrap} from './CaughtWorkplace.jsx'
import {PRESS_RAM_DOWN} from './caughtMotion.js'
import CaseWorkplace from './CaseWorkplace.jsx'
import GranulatorStation from './GranulatorStation.jsx'
import PipelineWorksite from './PipelineWorksite.jsx'
import {pipelineFallAt} from './pipelineFall.js'
import {ladderTiltOffset} from './ladderFall.js'
import { GRANULATOR_CONTACT } from './granulatorMotion.js'
import CollapsingStack from './CollapsingStack.jsx'
import { ELECTRIC, LIVE_TERMINAL } from './electricContact.js'
import { ELECTRIC_EFFECT } from './electricEffect.js'
// 사고 장면(컷신, 시작 → 암전 13초) — 모든 상황 맵 공통. 동영상 파일이 아니라 지금 뽑힌 맵을 대본대로 찍는 실시간 장면.
// 카메라 컷·연출 시간은 cutscene.js, 대본(자막·연출 종류)은 shared/cutscenes.json.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3, Quaternion, DoubleSide } from 'three'
import { cineFocus } from './PostFX.jsx'
import { BEATS, CUT, IMPACT, PLAY_FOV, VICTIM_SPAWN, buildShots, cameraAt, dustAt, fxLevel, tiltAt, toWorld, victimAt } from './cutscene.js'
import { vertexShader, fragmentShader } from './CinematicFire.jsx'
import VolumeFire from './VolumeFire.jsx'
import ChemicalSpill from './ChemicalSpill.jsx'
import { chemicalSpillAt } from './chemicalSpill.js'
import { forkliftCollisionAt } from './forkliftCollision.js'
import { MapObject } from './Scene3D.jsx'

/** Canvas 안: 카메라 + 불·스파크 빛 */
export function CutsceneRig({ sc, fx, clock }) {
  const { camera } = useThree()
  const shots = useMemo(() => buildShots(sc, fx), [sc, fx])
  const look = useMemo(() => new Vector3(), [])
  const light = useRef()
  const fireOrigin = useMemo(() => toWorld(sc.hazard, sc.hazard.id === 'H-FIRE-01' ? [-1.15, .35, .35] : sc.hazard.id === 'H-FIRE-02' ? [1.3,.8,1.25] : [0, .12, .35]), [sc])
  const center = useMemo(() => (fx === 'fire' || fx === 'tilt-fire') ? [fireOrigin[0], fireOrigin[1]+.8, fireOrigin[2]] : toWorld(sc.hazard, fx === 'spark' ? (sc.hazard.id==='H-ELEC-02'?GRANULATOR_CONTACT:LIVE_TERMINAL) : [0, 1.0, .3]), [sc, fx, fireOrigin])
  useEffect(() => () => { camera.fov = PLAY_FOV; camera.updateProjectionMatrix() }, [camera])
  useFrame(() => {
    const t = clock()
    const c = cameraAt(shots, t, fx)
    camera.position.set(...c.pos)
    if (camera.fov !== c.fov) { camera.fov = c.fov; camera.updateProjectionMatrix() }
    look.set(...c.look)
    cineFocus.copy(look)
    // 핸드헬드: 어깨에 멘 카메라처럼 아주 작은 흔들림 (주기가 다른 사인 합 → 반복이 안 보임)
    camera.position.x += Math.sin(t * 0.83) * 0.012 + Math.sin(t * 2.1 + 1.3) * 0.004
    camera.position.y += Math.sin(t * 1.07 + 0.4) * 0.009 + Math.sin(t * 2.7) * 0.003
    look.x += Math.sin(t * 0.61 + 2.0) * 0.01
    look.y += Math.sin(t * 0.77 + 0.9) * 0.008
    camera.lookAt(look)
    const lv = fxLevel(fx, t)
    if (light.current) light.current.intensity = fx === 'spark' ? lv * ELECTRIC_EFFECT.intensity : lv * (25 + Math.sin(t * 31) * 6 + Math.sin(t * 17) * 4)

  })
  const fire = !sc.hazard.program && (fx === 'fire' || fx === 'tilt-fire')
  const spark = !sc.hazard.program && fx === 'spark'
  return (
    <>
      {/* 불빛은 VolumeFire 가 직접(그림자 포함) 비춘다 */}
      {spark && <pointLight ref={light} position={center} color={spark ? ELECTRIC_EFFECT.lightColor : '#ff7a1a'} intensity={0} distance={9} decay={1.6} />}
      {fire && <VolumeFire position={fireOrigin} clock={clock} fx={fx} size={sc.hazard.id === 'H-FIRE-02' ? .65 : .75} />}
    </>
  )
}

const isPerson = (a) => a.model?.startsWith('characters/')
const SAFE = { hair: false, helmet: true, harness: false }
const noop = () => {}

/**
 * Canvas 안: 사고 장면의 위험 설비 + 사고 당사자.
 *  설비는 넘어질 수 있게(사다리·적재물·가스 용기) 기울임 그룹에, 사람은 따로 꺼내 끌려감·추락·감전·쓰러짐 동작을 준다.
 *  딸린 사람이 없는 맵은 VICTIM_SPAWN 으로 장면에서만 사람을 세운다. 먼지·불꽃 파편도 여기서.
 */
export function CineHazard({ hazard, nodes, fx, clock, detailed = true }) {
  if(hazard.program)return <CaseWorkplace spec={hazard} nodes={nodes} clock={clock} cinematic detailed={detailed}/>
  return <LegacyCineHazard hazard={hazard} nodes={nodes} fx={fx} clock={clock} detailed={detailed}/>
}
function LegacyCineHazard({ hazard, nodes, fx, clock, detailed = true }) {
  const workFrame = useRef()
  const body = useRef([])
  const tilt = useRef()
  const vehicle = useRef()
  const bare = useMemo(() => ({ ...hazard, cinematic:true, conveyorLine:undefined, pos: [0, 0, 0], yaw: 0, attach: (hazard.attach ?? []).filter((a) => !isPerson(a)) }), [hazard])
  const people = useMemo(() => {
    if(hazard.id==='H-CAUGHT-01')return [{model:'characters/worker.glb',pos:[1.2,0,.72],yaw:180,nodes:SAFE}]
    if(hazard.id==='H-FALL-01')return [{model:'characters/worker.glb',pos:[0,0,0],yaw:0,nodes:SAFE}]
    if (hazard.id === 'H-ELEC-02') return [{model:'characters/worker.glb',pos:[0,0,1.24],yaw:180,nodes:SAFE}]
    if (hazard.id === 'H-CHEM-01') return [{model:'characters/worker.glb',pos:[0,0,0],yaw:0,nodes:SAFE}]
    const a = (hazard.attach ?? []).filter(isPerson)
    return a.length ? a : VICTIM_SPAWN[hazard.id] ? [{ ...VICTIM_SPAWN[hazard.id], nodes: SAFE, name: '작업자' }] : []
  }, [hazard])
  useFrame(() => {
    if (tilt.current) {
      const a = hazard.id === 'H-COLL-01' ? 0 : tiltAt(fx, clock())
      tilt.current.rotation.x = a
      // 사다리는 작업자 등 쪽 앞발을 축으로 넘어져 바닥에 파묻히지 않는다
      if (fx === 'tilt-fall') tilt.current.position.set(...ladderTiltOffset(a))
    }
    if(tilt.current&&hazard.id==='H-CAUGHT-02'){
      const slide=tilt.current.getObjectByName('slide')
      if(slide)slide.position.y=-.11*Math.max(0,Math.min(1,(clock()-PRESS_RAM_DOWN)/.25))
    }
    if(tilt.current&&hazard.id==='H-CAUGHT-01')for(const [name,offset]of [['cargo_1',0],['cargo_2',1.4]]){
      const cargo=tilt.current.getObjectByName(name)
      if(cargo)cargo.position.x=-1.2+((Math.min(clock(),13.2)*.35+offset)%2.4)
    }
    if (vehicle.current) vehicle.current.position.set(...forkliftCollisionAt(clock()).vehicle)
  }, -1)
  const victims = people.map((p, i) => <Victim key={i} spec={p} fx={fx} hazardId={hazard.id} floor={hazard.pos[1]} workFrame={workFrame} body={body} clock={clock} detailed={detailed} />)
  return (
    <group ref={workFrame} position={hazard.pos} rotation-y={(hazard.yaw * Math.PI) / 180}>
      {!['H-FIRE-02','H-ELEC-02','H-FALL-01'].includes(hazard.id) && <group ref={tilt}>
        <MapObject spec={bare} nodes={hazard.id === 'H-COLL-01' ? {...nodes,stack_bad:false,stack_good:false} : fx === 'impact' ? {...nodes, body:false} : nodes} animate={false} detailed={detailed} onHover={noop} />
      </group>}
      {hazard.id === 'H-FIRE-02' && <Co2CuttingStation clock={clock}/>}
      {hazard.id === 'H-ELEC-02' && <GranulatorStation clock={clock}/>}
      {hazard.id === 'H-FALL-01' && <PipelineWorksite clock={clock}/>}
      {fx === 'impact' && <group ref={vehicle}><MapObject spec={{model:'props/forklift.glb',pos:[0,0,0],yaw:180}} detailed={detailed} onHover={noop}/></group>}
      {hazard.id === 'H-CHEM-01' && <ChemicalSpill clock={clock}/>}
      {victims}
      {hazard.id==='H-CAUGHT-01'&&<ConveyorScrap clock={clock}/>}
      {hazard.id === 'H-COLL-01' && <CollapsingStack clock={clock} body={body} frame={workFrame}/>}
      {hazard.id!=='H-FALL-01' && dustAt(fx) != null && <Dust at={dustAt(fx)} clock={clock} pos={fx === 'tilt' ? [0, 0.1, 0.9] : people[0] ? [people[0].pos[0], 0.1, people[0].pos[2] + (fx === 'tilt-fall' ? 1.1 : fx === 'fall' ? 0.9 : 0)] : [0, 0.1, 0.8]} />}
      {fx === 'spark' && <Sparks clock={clock} origin={hazard.id==='H-ELEC-02'?GRANULATOR_CONTACT:LIVE_TERMINAL} />}
    </group>
  )
}

function Victim({ spec, fx, hazardId, floor, workFrame, body, clock, detailed }) {
  const ref = useRef()
  // 컷신에서는 경로 재생 도중 위치가 초기화되지 않도록 작업 위치를 고정한다.
  const local = useMemo(() => ({ ...spec, pos: [0, 0, 0], yaw: fx === 'impact' ? -90 : 0, path: undefined, operation: undefined }), [spec, fx])
  useFrame(() => {
    if(hazardId==='H-FALL-01'&&ref.current){
      const s=pipelineFallAt(clock());ref.current.position.set(...s.position);ref.current.rotation.set(...s.rotation);return
    }
    if (hazardId === 'H-CHEM-01' && ref.current) {
      const state=chemicalSpillAt(clock())
      ref.current.position.set(...state.person);ref.current.rotation.set(...state.rotation);return
    }
    if (fx === 'impact' && ref.current) {
      const state = forkliftCollisionAt(clock())
      ref.current.position.set(...state.person)
      ref.current.rotation.set(...state.rotation)
      return
    }
    const v = victimAt(fx, hazardId, clock(), spec.pos[1])
    if (!ref.current) return
    ref.current.position.set(v.x, v.y, v.z)
    const weight = (fx === 'tilt-fall' || hazardId === 'H-ELEC-01' || hazardId === 'H-ELEC-02' || hazardId === 'H-COLL-01') ? 1 : .72
    ref.current.rotation.set(v.rx * weight, v.ry ?? 0, v.rz * weight)
  }, -1)
  return (
    <group position={fx === 'impact' ? [0,0,0] : spec.pos} rotation-y={fx === 'impact' ? 0 : (spec.yaw * Math.PI) / 180}>
      <group ref={ref}>
        <MapObject spec={local} nodes={spec.nodes ?? SAFE} detailed={detailed} onHover={noop} stopped cinePose={{ fx, hazardId, clock, root: ref, floor, workFrame, body }} />
      </group>
    </group>
  )
}

// 떨어지거나 무너진 자리에서 피어오르는 먼지
function Dust({ at, clock, pos }) {
  const g = useRef()
  const rotation = useMemo(() => new Quaternion(), [])
  const uniforms = useMemo(() => Array.from({length:4},(_,i)=>({time:{value:0},strength:{value:0},seed:{value:i*.7},smoke:{value:1}})),[])
  useFrame(({camera}) => {
    if (!g.current) return
    const d = (clock() - at) / .65
    g.current.visible = d > 0 && d < 1
    if (d <= 0 || d >= 1) return
    g.current.getWorldQuaternion(rotation).invert().multiply(camera.quaternion)
    g.current.children.forEach((m,i)=>{
      m.quaternion.copy(rotation)
      m.position.set(Math.cos(i*2.4)*d*.45,.035+d*.09,Math.sin(i*2.4)*d*.35)
      m.scale.set(.25+d*.5,.10+d*.14,1)
      uniforms[i].time.value=clock(); uniforms[i].strength.value=.65*Math.sin(d*Math.PI)*(1-d)
    })
  })
  return <group ref={g} position={pos} visible={false}>
    {uniforms.map((u,i)=><mesh key={i}><planeGeometry args={[1,1]}/><shaderMaterial uniforms={u} vertexShader={vertexShader} fragmentShader={fragmentShader} transparent depthWrite={false} side={DoubleSide}/></mesh>)}
  </group>
}

// 감전 순간 튀는 불꽃 파편
function Sparks({ clock, origin = LIVE_TERMINAL }) {
  const g = useRef()
  const v = useMemo(() => Array.from({ length: ELECTRIC_EFFECT.count }, (_, i) => [Math.cos(i * 1.7) * (0.8 + (i % 4) * 0.3), 1.2 + (i % 5) * 0.35, 0.9 + Math.sin(i * 2.3) * 0.6]), [])
  useFrame(() => {
    const t = clock() - ELECTRIC.contact
    if (!g.current) return
    const on = t >= 0 && t < ELECTRIC_EFFECT.duration
    g.current.visible = on
    if (!on) return
    g.current.children.forEach((m, i) => {
      const dt = t*ELECTRIC_EFFECT.speed
      m.position.set(origin[0]+v[i][0]*dt, origin[1]+v[i][1]*dt-4.9*dt*dt, origin[2]+Math.abs(v[i][2])*dt)
    })
  })
  return (
    <group ref={g} visible={false}>
      {v.map((_, i) => (
        <mesh key={i}><boxGeometry args={ELECTRIC_EFFECT.particleSize} /><meshBasicMaterial color={ELECTRIC_EFFECT.colors[i%3]} /></mesh>
      ))}
    </group>
  )
}

/** 화면 위: 자막·연기·섬광·암전·결과 화면 (풀화면) */
export function CutsceneOverlay({ script, fx, vt, ready, typeLabel, title, accCase, onDone, doneLabel = '사고 직전으로 돌아가기' }) {
  const beat = BEATS.find(([a, b]) => vt >= a && vt < b)
  const lv = fxLevel(fx, vt)
  return (
    <div style={wrap}>
      {!ready && <div style={loading}>현장을 불러오는 중…</div>}
      {ready && vt < 3.5 && <div style={tag}>{typeLabel} · {title}</div>}
      {ready && fx === 'gas' && <div style={{ ...layer, background: 'radial-gradient(circle, rgba(170,200,90,.03), rgba(120,150,40,.12))', opacity: lv }} />}
      {ready && fx === 'dark' && <div style={{ ...layer, background: 'radial-gradient(circle, rgba(0,0,0,0) 20%, rgba(0,0,0,.92) 75%)', opacity: lv }} />}
      {ready && fx === 'spark' && lv > 0.9 && <div style={{ ...layer, background: ELECTRIC_EFFECT.flash }} />}
      {ready && ['run', 'shake', 'impact', 'fire', 'tilt-fire'].includes(fx) && vt > IMPACT - 0.3 && vt < CUT.blackout && (
        <div style={{ ...layer, background: 'radial-gradient(circle, rgba(0,0,0,0) 45%, rgba(200,20,10,.65) 100%)', opacity: 0.55 + 0.45 * Math.abs(Math.sin(vt * 9)) }} />
      )}
      {ready && beat && vt < CUT.blackout && <div style={caption}>{script[beat[2]]}</div>}
      <div style={{ ...layer, background: '#000', opacity: vt >= CUT.blackout ? 1 : 0, transition: 'opacity .35s' }} />
      {vt >= CUT.result && (
        <div className="result-screen">
          <div className="result-content">
            <div className="result-kicker"><span /> 사고 결과 <small>CASE REVIEW</small></div>
            <h1>{script.title}</h1>
            {accCase && <>
              <div className="result-case"><span>실제 사고사례</span><h2>{accCase.title}</h2>
                {accCase.summary !== accCase.title && <p>{accCase.summary}</p>}
              </div>
              <div className="result-source">안전보건공단 국내재해사례 · 게시번호 {accCase.id}{accCase.deaths > 0 ? ` · 사망 ${accCase.deaths}명` : ''}<br />장면은 교육용으로 재구성했으며, 사례의 사업장을 재현한 것이 아닙니다.</div>
            </>}
            {vt >= CUT.button && <button className="result-button" onClick={onDone}>{doneLabel} <span>→</span></button>}
          </div>
        </div>
      )}
    </div>
  )
}

const wrap = { position: 'fixed', inset: 0, zIndex: 50 }
const layer = { position: 'absolute', inset: 0, pointerEvents: 'none' }
const loading = { position: 'absolute', inset: 0, background: '#000', color: '#aaa', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15 }
const tag = { position: 'absolute', top: '5vh', left: '4vw', color: '#fff', fontSize: 15, letterSpacing: 1, textShadow: '0 1px 4px #000', opacity: 0.9 }
const caption = { position: 'absolute', bottom: '6vh', left: 0, right: 0, textAlign: 'center', color: '#fff', fontSize: 'clamp(30px, 3.2vw, 44px)', lineHeight: 1.4, padding: '0 4vw', boxSizing: 'border-box', wordBreak: 'keep-all', overflowWrap: 'anywhere', fontWeight: 500, textShadow: '0 1px 3px #000, 0 0 10px rgba(0,0,0,.8)' }
const result = { position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff', textAlign: 'center', padding: 24 }
const btn = { marginTop: 28, padding: '14px 28px', fontSize: 18, fontWeight: 800, borderRadius: 10, border: 'none', background: '#f5c518', color: '#111', cursor: 'pointer' }
