import './experience.css'
import TitleScreen, { rememberInspection } from './TitleScreen.jsx'
import AdminScenarios from './AdminScenarios.jsx'
import EndingReview from './EndingReview.jsx'
import HintNotebook from './HintNotebook.jsx'
import { HintPanel, InvestigationScene, InspectionFocus, PlatformReplacement, ProximityInteraction, DialogueCamera, Dialogue, ForemanDialogue } from './Investigation.jsx'
import { investigationTargets, freshInvestigation, hintsFor, canSelectTarget, clueTarget, safetyTasks, taskBlock, actionBlock, investigationComplete, foremanFor, foremanLocation, supplyAvoid } from './scenarioHints.js'
import { retryState } from './endingReview.js'
import { makeTracker } from './sessionApi.js'
import { judgeReportLocal, ENDING_TEXT } from './reportRules.js'
import ConveyorLine from './ConveyorLine.jsx'
import Housekeeping from './Housekeeping.jsx'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import FreeControls from './FreeControls.jsx'
import FactoryAudio from './FactoryAudio.jsx'
import TargetMarker from './TargetMarker.jsx'
import ActionPoints from './ActionPoints.jsx'
import CloseUp from './CloseUp.jsx'
import SupplyCart, { ItemIconBaker } from './SupplyCart.jsx'
import PlayerBody from './PlayerBody.jsx'
import CUTSCENE_VIDEOS from './cutsceneVideos.json'
// 미리 녹화해 둔 사고 영상이 있는 현장: 실시간 3D 대신 영상을 튼다 (렉 없음)
const VIDEO_CUTS = new Set(CUTSCENE_VIDEOS)
import { interactionFor, supplyItems, supplySpot, supplyLayout, ITEMS, josa } from './interactions.js'
import Stairs from './Stairs.jsx'
import { climbFor } from './climb.js'
import { todoList, pendingFixes } from './todoList.js'
import { CameraStart, Factory, MapObject, Zones } from './Scene3D.jsx'
import PodCoach from './PodCoach.jsx'
import { CoachChat, CoachCheck, CoachReport, CoachTimeline } from './Coach.jsx'
import { ACTIONS, POINTS_PER_SCENARIO, PASS_SCORE, equipmentActionsFor, applyFix, finalResult, isFixed, judge, scenarioScore } from './exam.js'
import { actionLabel } from './actionLabels.js'
import { ACTION_DURATION_MS } from './actionMotion.js'
import { applyCaseVariant, radius } from './caseVariant.js'
import { FLASH_MS, attachAfter, propWrongMessage } from './reactions.js'
import ThinnerTask from './ThinnerTask.jsx'
import { thinnerTask, thinnerPoints, THINNER_ITEM } from './thinnerTask.js'
import { CineHazard, CutsceneOverlay, CutsceneRig } from './Cutscene.jsx'
import { CUT, CINE_START, PLAY_FOV, toWorld } from './cutscene.js'
import { playAccident } from './sfx.js'
import CUTSCENES from '../../shared/cutscenes.json'
import PostFX, { AdaptiveDpr } from './PostFX.jsx'
import { DustMotes } from './Atmosphere.jsx'
import { warmSurfaceMaps } from './visualMaterials.js'
import FpsMeter from './FpsMeter.jsx'
import { setQuality, useQuality } from './quality.js'

// Suspense 가 풀리면(맵 모델 로딩 끝) 한 번 알림 → 사고 장면 시계 시작
function Ready({ onReady }) {
  useEffect(() => { onReady() }, [onReady])
  return null
}
// 개발용: ?cut=s07&cine=12 → 그 맵의 사례로 사고 장면을 12초에 멈춰 봄
const DEV_REVIEW = import.meta.env.DEV && new URLSearchParams(location.search).has('review')
const ADMIN_START = new URLSearchParams(location.search).get('admin')==='1'
const DEV_CUT = import.meta.env.DEV ? new URLSearchParams(location.search).get('cut') : null
const DEV_CINE = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('cine')) || null : null
// 개발용 녹화 모드 (?cut=s02&record=1): 사고 장면을 mp4 로 구워 public/videos/cutscenes 에 저장
const RECORD = import.meta.env.DEV && new URLSearchParams(location.search).has('record')

import WorkshopLighting from './WorkshopLighting.jsx'
import { ACESFilmicToneMapping } from 'three'

// 상황 10개 (shared/scenarios/s01~s10.json, tools/maps/build_scenarios.py 로 생성)
// 맵마다 문제 1개 → 해결하면 해설 → 다음 맵 → 10개 끝나면 최종 결과. 규칙: docs/game-design.md
const SCENARIOS = Object.values(import.meta.glob('../../shared/scenarios/*.json', { eager: true, import: 'default' }))
  .sort((a, b) => a.order - b.order)

// 사고 유형 6개와 유형별 실제 사고사례 (tools/maps/build_case_index.py 로 생성)
// 유형 선택 → 사례 1건 무작위 → 사례에 연결된 맵 틀(상황)에서 예방 플레이. 설계: docs/game-design.md "다음 방향"
import ACCIDENT_DATA from '../../shared/accident_types.json'
const ACCIDENT_TYPES = ACCIDENT_DATA.types
const SC_INDEX = Object.fromEntries(SCENARIOS.map((s, i) => [s.id, i]))

// 선택 화면에서 맵 모델을 순차적으로 캐시에 준비한다. 캐릭터와 공장은 별도로 선로딩된다.
const MAP_URLS = [...new Set(SCENARIOS.flatMap((sc) => {
  const collect = (spec) => [spec.program ? null : spec.model, ...(spec.attach ?? []).flatMap(collect)]
  return [sc.hazard, ...sc.props].flatMap(collect)
}).filter((model) => model && !model.startsWith('characters/')).map((model) => `/models/${model}`))]


function randomCase(type, lastId) {
  const pool = type.cases.filter((c) => SC_INDEX[c.scenario] !== undefined)
  const choices = pool.length > 1 ? pool.filter((c) => c.id !== lastId) : pool
  return choices[Math.floor(Math.random() * choices.length)]
}

// 개발용: ?s=3 이면 (10개 상황 시험 모드로) 3번째 상황부터 바로 시작
// 전체 이수 시험은 처음 10개 상황(100점 만점·70점 이수). 11번부터는 사고 유형 체험용 추가 틀
const EXAM_COUNT = SCENARIOS.filter((s) => s.order <= 10).length
const START_AT = Math.max(0, Math.min(SCENARIOS.length - 1, (Number(new URLSearchParams(location.search).get('s')) || 1) - 1))
const DEV_SKIP_INTRO = new URLSearchParams(location.search).has('s')
// 개발용: ?cam=x,y,z,tx,ty,tz 면 맵의 시작 카메라 대신 그 위치에서 그 지점을 봄
const CAM_OVERRIDE = (() => {
  const v = new URLSearchParams(location.search).get('cam')?.split(',').map(Number)
  return v?.length === 6 && v.every(Number.isFinite) ? { pos: v.slice(0, 3), target: v.slice(3) } : null
})()

// 1인칭 시점 눈높이 (m)
const EYE_HEIGHT = 1.6
const HOTBAR_SLOTS = 4
const ACTION_LABEL = Object.fromEntries(ACTIONS.map((a) => [a.id, a.label]))
const MSG = {
  ok: (label) => `${label} 완료`,
  neutral: '작업자가 작업을 멈추고 위험한 자리에서 물러섰습니다. 하지만 위험의 원인은 그대로입니다.',
  marked: "'위험 아님'으로 표시했습니다.",
  wrong: '이 조치로는 달라지는 것이 없습니다. (-1점)',
  order: '지금 할 수 있는 조치가 아닙니다. 순서를 생각해 보세요. (-1점)',
  dismissed: '판단이 틀렸습니다. 다시 살펴보세요. (-1점)',
  already: '이미 안전한 상태입니다.',
}

function newRound(sc) {
  return {
    nodes: { ...sc.hazard.state },
    penalties: 0,
    log: [],
    message: '',
    marked: {},
    stopped: {},       // 지시해서 멈춘 작업자 { p3: true }
    instructed: false, // 문제 물체에 딸린 사람에게 지시함 → 물러섬
    flash: null,       // 틀린 조치 반응 { key, at }
    selected: null, // 'hazard' | 'p0'...
    pending: null,
    completedAt: null,
    investigation: freshInvestigation(),
    startedAt: Date.now(),
  }
}

// 개발 모드: document 에 'safebuild:dump' 이벤트 → <body data-r3f> 에 카메라·클릭 대상 정보
// 야간 사고 사례: 노출을 낮춰 현장 전체를 어둡게 (사례 내용 반영, caseVariant.js)
function NightMode({ on }) {
  const { gl } = useThree()
  useEffect(() => {
    if (!on) return
    const prev = gl.toneMappingExposure
    gl.toneMappingExposure = 0.3
    return () => { gl.toneMappingExposure = prev }
  }, [gl, on])
  return null
}

function DevExpose() {
  const state = useThree()
  useEffect(() => {
    if (!import.meta.env.DEV) return
    window.__r3f = state
    const dump = () => {
      const s = state.get ? state.get() : state
      const info = {
        cam: s.camera.position.toArray().map((v) => +v.toFixed(2)),
        target: s.controls?.target?.toArray().map((v) => +v.toFixed(2)),
        interactive: s.internal.interaction.length,
        anim: {},
      }
      // 움직이는 부품 표본: 프레스 슬라이드 높이, 컨베이어 박스 X, 걷는 사람 위치, 다리 각도
      s.scene.traverse((o) => {
        const add = (k, v) => (info.anim[k] ||= []).push(+v.toFixed(3))
        if (o.name === 'slide') add('slideY', o.position.y)
        if (o.name === 'cargo_1') add('cargoX', o.position.x)
        if (o.name === 'leg_l') add('legRot', o.rotation.x)
        if (o.name === 'spindle') add('spindleRot', o.rotation.y)
        if (/^mixamorig\d*Hips$/.test(o.name)) {
          const p = o.getWorldPosition(o.position.clone())
          ;(info.anim.workers ||= []).push(p.toArray().map((v) => +v.toFixed(2)))
        }
        // T자 자세 진단: 윗팔 방향의 세로 성분 (T자 ≈ 0, 팔 내림 ≈ -0.9)
        if (/^mixamorig\d*LeftArm$/.test(o.name) && o.children[0]) {
          const a = o.getWorldPosition(o.position.clone())
          const b = o.children[0].getWorldPosition(o.position.clone())
          const d = b.sub(a).normalize()
          ;(info.anim.armY ||= []).push(+d.y.toFixed(2))
        }
        // 키보드·손 위치 진단 (앉은 작업자)
        const g = o.geometry?.parameters
        if (g && g.width === 0.42 && g.height === 0.02) {
          ;(info.anim.keyboards ||= []).push(o.getWorldPosition(o.position.clone()).toArray().map((v) => +v.toFixed(3)))
        }
        if (/^mixamorig\d*(Left|Right)(Hand(Middle1)?|ToeBase)$/.test(o.name)) {
          ;(info.anim.hands ||= []).push([o.name.replace(/^mixamorig\d*/, ''), ...o.getWorldPosition(o.position.clone()).toArray().map((v) => +v.toFixed(3))])
        }
      })
      const { rayX, rayY } = document.body.dataset
      if (rayX) {
        const r = s.gl.domElement.getBoundingClientRect()
        s.raycaster.setFromCamera({ x: ((+rayX - r.left) / r.width) * 2 - 1, y: -((+rayY - r.top) / r.height) * 2 + 1 }, s.camera)
        info.hits = s.raycaster.intersectObjects(s.internal.interaction, true).slice(0, 4).map((h) => h.object.name)
      }
      document.body.dataset.r3f = JSON.stringify(info)
    }
    document.addEventListener('safebuild:dump', dump)
    return () => document.removeEventListener('safebuild:dump', dump)
  }, [state])
  return null
}

function MapScene({ sc, round, setSelected, motionEnabled, detailed, cine, interactive, nearby, guide, onPoints, onPickAction, supply, onPickItem, onThinnerCan, onThinnerCabinet, overlay = false }) {
  // cine: 사고 장면 중 { clock, fx, run } — 위험 설비를 기울일 수 있게 감싸고, run 이면 프레스를 가동 상태로
  const [hovered, setHovered] = useState(null)
  // 기록·설비는 가까이 가서 마우스 클릭으로 연다 (대화는 E키, Investigation.jsx ProximityInteraction)
  const hazardRef = useRef()
  const inReach = (id) => !!nearby?.reach?.includes(id)
  useEffect(() => { if (!nearby?.reach?.length) document.body.style.cursor = '' }, [nearby])
  const clickToUse = (id) => ({
    onClick: (e) => { if (!interactive || cine || !inReach(id) || e.delta > 6) return; e.stopPropagation(); setSelected(id) },
    onPointerOver: (e) => { if (interactive && inReach(id)) { e.stopPropagation(); document.body.style.cursor = 'pointer' } },
    onPointerOut: () => { document.body.style.cursor = '' },
  })
  const foreman = foremanFor(sc)
  // 시작 위치가 정해진 현장(S16 지붕 등): 플레이가 시작되면 그 자리, 1인칭 눈높이에서 시작
  const playView = useMemo(() => {
    const start = interactive && climbFor(sc)?.start
    return start ? { pos: [start.pos[0], start.feet + EYE_HEIGHT, start.pos[2]], target: start.look } : null
  }, [sc, interactive])
  // 딸린 사람: 지시하면 물러서 멈추고, 조치가 끝나면 안전 확인 (reactions.js)
  const hazardMode = round.completedAt ? 'safe' : round.instructed ? 'stopped' : null
  const hazardPeople = useMemo(() => attachAfter(sc.hazard.attach, hazardMode, sc.hazard), [sc, hazardMode])
  const objects = useMemo(() => [
    { key: 'hazard', spec: sc.hazard },
    ...(DEV_REVIEW || sc.hazard.program==='roof' ? [foremanFor(sc)] : sc.props.some(p=>p.foreman)?sc.props:[...sc.props,foremanFor(sc)]).map((p, i) => ({ key: `p${i}`, spec: p })),
  ], [sc])
  return (
    <>
      {sc.hazard.program==='roof'?<group>
        <mesh rotation-x={-Math.PI/2} position={[0,-.02,0]} receiveShadow><planeGeometry args={[80,80]}/><meshStandardMaterial color="#9a9a8d" roughness={.95}/></mesh>
        <mesh rotation-x={-Math.PI/2} position={[12,0,0]}><planeGeometry args={[5,70]}/><meshStandardMaterial color="#616866" roughness={.9}/></mesh>
        {[-23,23].map(x=><group key={x} position={[x,0,-15]}><mesh position={[0,2.2,0]}><boxGeometry args={[10,4.4,18]}/><meshStandardMaterial color="#bac1bb" roughness={.85}/></mesh><mesh position={[0,4.45,0]}><boxGeometry args={[10.5,.15,18.5]}/><meshStandardMaterial color="#707f83" metalness={.35} roughness={.7}/></mesh></group>)}
      </group>:<Factory detailed={detailed} />}
      <Zones zones={sc.zones} />
      {sc.hazard.conveyorLine && <ConveyorLine key={`conveyor-${sc.id}`} scenario={sc}/>}
      {sc.housekeeping && <Housekeeping key={`housekeeping-${sc.id}`} config={sc.housekeeping} detailed={detailed} cine={cine}/>}
      {objects.map(({ key, spec }) => {
        // Reserve the stunt corridor in the reconstructed cutscene: nearby
        // racks and carts must not intersect the actor's landing or hide it.
        if (key !== 'hazard' && (cine?.fx === 'tilt-fall' || cine?.fx === 'impact' || cine?.fx === 'gas' || cine?.fx === 'tilt' || cine?.fx === 'tilt-fire' || (cine && sc.hazard.id==='H-ELEC-02'))) {
          const points = sc.hazard.id==='H-ELEC-02' ? [[-1,0,.5],[1.3,0,0],[0,0,1.3],[0,0,3]] : cine.fx === 'tilt-fire' ? [[-.2,0,1],[1.3,0,1],[1.3,0,2.8]] : cine.fx === 'tilt' ? [[0,0,1],[1.8,0,1.4],[3.2,0,1.4],[-1,0,3]] : cine.fx === 'gas' ? [[0,0,1.3],[0,0,2.6],[.5,0,4]] : cine.fx === 'tilt-fall' ? [[0,0,0],[-.55,0,-1.6],[-.55,0,-3.3]] : [[1.25,0,3],[1.25,0,0],[2,0,-3.2]]
          if (points.some(p => {const w=toWorld(sc.hazard,p);return Math.hypot(spec.pos[0]-w[0],spec.pos[2]-w[2]) < radius(spec)+1.1})) return null
        }
        if (key === 'hazard' && cine) {
          return (
            <CineHazard key="hazard-cine" hazard={spec} fx={cine.fx} clock={cine.clock} detailed={detailed}
              nodes={cine.run ? { ...round.nodes, maintenance: false, power_on: true } : round.nodes} />
          )
        }
        const nodes = key === 'hazard' ? round.nodes : spec.nodes
        if(key==='hazard'&&sc.id==='s06'&&nodes.outrigger&&!cine)return <group key={key} ref={hazardRef}><PlatformReplacement spec={spec}  detailed={detailed}/></group>
        const ring = key === 'hazard' && round.completedAt ? '#42b883' : round.selected === key ? '#f5c518' : round.marked[key] ? '#8fa3b8' : null
        const object = (
          <MapObject
            key={key}
            spec={spec}
            nodes={nodes}
            animate={key === 'hazard' && motionEnabled}
            detailed={detailed}
            ring={ring}
            showLabel={false}
            
            
            safetyChecks={key === 'hazard' ? round.investigation?.checks : undefined}
            attach={key === 'hazard' ? hazardPeople : round.stopped[key] && spec.attach ? attachAfter(spec.attach, 'stopped') : undefined}
            stopped={round.stopped[key] || sc.id==='s03' && round.instructed && spec.model.endsWith('/forklift.glb')}
            workStopped={key==='hazard'&&round.instructed}
            badge={round.stopped[key] && spec.model.startsWith('characters/') ? { text: '작업 중지', color: '#d97706' } : undefined}
            flash={round.flash?.key === key ? round.flash.at : null}
            onHover={interactive && key === 'hazard' ? (on) => setHovered((h) => (on ? key : h === key ? null : h)) : undefined}
          />
        )
        return key === 'hazard' ? <group key={key} ref={hazardRef}>{object}</group> : object
      })}
      <group {...clickToUse('records')}><InvestigationScene sc={sc} round={round} onSelect={setSelected} enabled={interactive && !cine} /></group>
      {!cine && climbFor(sc) && climbFor(sc).kind!=='embedded' && <Stairs sc={sc} climb={climbFor(sc)} />}
      {/* 보관함은 현장 플레이 중에만 (유형 선택·사례 설명·시작 안내 화면에는 안 보임), 대화·힌트·조작 창이 열리면 이름표를 숨김 */}
      {!cine && interactive && supply && <SupplyCart spot={supply.spot} items={supply.items} labels={!overlay} reach={!overlay ? nearby?.reach : []} onPick={onPickItem} />}
      {/* 신너 통은 현장에서 직접 집어 인화성 물질 저장 캐비닛에 넣는다 (thinnerTask.js) */}
      {!cine && <ThinnerTask sc={sc} round={round} reach={interactive && !overlay ? nearby?.reach ?? [] : []} labels={interactive && !overlay} onCan={onThinnerCan} onCabinet={onThinnerCabinet} />}
      {interactive && !cine && !overlay && !round.completedAt && <ActionPoints sc={sc} anchor={hazardRef} points={pendingFixes(sc, round).filter(p => !(thinnerTask(sc) && p.action === 'remove'))} checks={round.investigation?.checks} reach={nearby?.reach} onPoints={onPoints} onPick={onPickAction} />}
      {interactive && !cine && guide === 'hazard' && <TargetMarker anchor={hazardRef} x={sc.hazard.pos[0]} z={sc.hazard.pos[2]} kicker="여기를 조사하세요" label={sc.hazard.name} />}
      {interactive && !cine && guide === 'foreman' && <TargetMarker x={foreman.pos[0]} z={foreman.pos[2]} minTop={foreman.pos[1] + 2.1} kicker="최종 확인 요청" label="작업반장" color="#f5c518" />}
      {interactive && <InspectionFocus sc={sc} round={round} focus={round.investigation?.focus} />}
      {!cine && <CameraStart pos={playView?.pos ?? (CAM_OVERRIDE ?? sc.camera).pos} target={playView?.target ?? (CAM_OVERRIDE ?? sc.camera).target} />}
    </>
  )
}

export default function App() {
  useEffect(() => {
    let awaitingFirstInput = !document.fullscreenElement
    const startFullscreen = () => {
      if (document.fullscreenElement || !document.documentElement.requestFullscreen) return
      return document.documentElement.requestFullscreen().catch(() => {})
    }
    if (awaitingFirstInput) startFullscreen()
    const onFirstInput = event => {
      if (!event.isTrusted || !awaitingFirstInput) return
      awaitingFirstInput = false
      startFullscreen()
    }
    const toggleFullscreen = event => {
      if (!event.altKey || event.key !== 'Enter' || event.ctrlKey || event.metaKey) {
        if (!event.repeat && !['Alt', 'Control', 'Meta', 'Shift', 'Escape'].includes(event.key)) onFirstInput(event)
        return
      }
      event.preventDefault()
      event.stopImmediatePropagation()
      if (event.repeat) return
      awaitingFirstInput = false
      const change = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen?.()
      change?.catch(() => {}) // Embedded browsers can disallow fullscreen.
    }
    const onFullscreenChange = () => { if (document.fullscreenElement) awaitingFirstInput = false }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    window.addEventListener('click', onFirstInput, true)
    window.addEventListener('keydown', toggleFullscreen, true)
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      window.removeEventListener('click', onFirstInput, true)
      window.removeEventListener('keydown', toggleFullscreen, true)
    }
  }, [])
  // select(사고 유형) → case(사례 소개) → play → solved  |  시험 모드: intro → play → solved → … → done
  const [phase, setPhase] = useState(ADMIN_START ? 'admin' : DEV_SKIP_INTRO ? 'play' : 'home')
  const [adminMode,setAdminMode]=useState(ADMIN_START)
  const [mode, setMode] = useState(DEV_SKIP_INTRO ? 'exam' : 'case') // case: 사고 유형 체험 | exam: 10개 상황 이수 시험
  const [accType, setAccType] = useState(null)
  const [accCase, setAccCase] = useState(null)
  // 사고 장면(컷신, 시작 → 암전 13초): 맵이 다 불러와진 뒤부터 시계가 간다
  const [vt, setVt] = useState(0)
  const [mapReadyAt, setMapReadyAt] = useState(null)
  const cineStart = useRef(null)
  const cineSound = useRef(false)
  const onMapReady = useCallback(() => setMapReadyAt(performance.now()), [])
  // 개발 중에는 window.__cineT 로 사고 장면 시각을 직접 옮겨 볼 수 있다
  // 녹화 영상을 틀 때는 영상의 실제 재생 위치를 시계로 쓴다 (영상이 잠깐 멈춰도 자막·암전이 먼저 가지 않게). 영상이 끝나면 이어서 실제 시간으로 흐른다
  const cineVideoEl = useRef(null)
  const cineClock = useCallback(() => {
    const dev = (import.meta.env.DEV && window.__cineT != null ? window.__cineT : DEV_CINE)
    if (dev != null) return dev
    const v = cineVideoEl.current
    if (v && cineStart.current != null && !v.ended && v.currentTime > 0) cineStart.current = performance.now() - v.currentTime * 1000
    return cineStart.current == null ? CINE_START : CINE_START + (performance.now() - cineStart.current) / 1000
  }, [])
  const [idx, setIdx] = useState(START_AT)
  const [round, setRound] = useState(() => newRound(SCENARIOS[START_AT]))
  if (import.meta.env.DEV) window.__setRound = setRound // 개발 중 상태 점검용(조치 결과 화면 확인)
  const [showInvestigation, setShowInvestigation] = useState(false)
  const [showNotebook,setShowNotebook]=useState(false)
  const [showSettings,setShowSettings]=useState(false)
  const [confirmHome,setConfirmHome]=useState(false) // 설정 → 홈으로 나가기: 진행 상황이 사라지므로 한 번 더 확인
  useEffect(()=>{if(!showSettings)setConfirmHome(false)},[showSettings])
  const [supplyMenu,setSupplyMenu]=useState(false)
  // 핫바·고르기 목록에 쓰는 실제 물품 그림 (3D 모형을 찍은 이미지)
  const [itemIcons,setItemIcons]=useState({})
  const onItemIcon=useCallback((n,url)=>setItemIcons(o=>o[n]===url?o:{...o,[n]:url}),[])
  // 현장 소리는 매번 켜진 채로 시작한다(지난번에 껐어도)
  const [ambientSound, setAmbientSound] = useState(true)
  // 왼쪽 게임 안내는 접었다 펼 수 있다 (이 브라우저에 기억)
  const [panelOpen, setPanelOpen] = useState(() => { try { return localStorage.getItem('sf-panel') !== 'closed' } catch { return true } })
  const togglePanel = () => setPanelOpen(o => { try { localStorage.setItem('sf-panel', o ? 'closed' : 'open') } catch { /* 저장 안 돼도 동작 */ } return !o })
  const [nearby, setNearby] = useState(null)
  // 설비 조작 지점(ActionPoints)의 실제 위치와, 지금 확인 창에 띄운 조치
  const [actionPoints, setActionPoints] = useState([])
  const [confirmAction, setConfirmAction] = useState(null)
  const [results, setResults] = useState([])
  const motionEnabled = true
  const detailed = true
  const quality = useQuality(), high = quality === 'high'
  const directPlay = high && phase === 'play' && !RECORD
  useEffect(() => {
    if (phase !== 'select'&&phase!=='admin') return
    const stopWarm = warmSurfaceMaps()
    let i = 0
    const id = setInterval(() => {
      if (i >= MAP_URLS.length) { clearInterval(id); return }
      useGLTF.preload(MAP_URLS[i++])
    }, 180)
    return () => { clearInterval(id); stopWarm() }
  }, [phase])
  const actionTimer = useRef(null)
  const busy = useRef(false)
  const submitted = useRef(false)
  // 행동 API (sessionApi.js): 시도마다 tracker 하나. 단서·조치·요청·보고를 서버에 기록하고 엔딩은 서버가 확정한다.
  const tracker = useRef(null)
  const [chat,setChat] = useState(false)
  const [coachTarget,setCoachTarget] = useState('')
  const openCoach = () => {
    if(round.completedAt||round.pending||reportBusy)return
    const nearbyPoint=actionPoints.find(p=>p.id===nearby?.use)
    const subject=showInvestigation ? round.selected : nearby?.use??nearby?.talk
    setCoachTarget(({records:'기록·점검표',witness:'작업자',foreman:'작업반장'})[subject]??nearbyPoint?.target??sc.hazard.name??sc.title)
    setShowNotebook(false);setShowInvestigation(false);setSupplyMenu(false);setChat(true)
  }
  const recordCheck = useCallback((id,quiz) => {
    setResults(rs=>rs.map(r=>r.attemptId===id?{...r,coachCheck:quiz,checkReady:true}:r))
  },[])
  const [reportBusy, setReportBusy] = useState(false)
  useEffect(() => () => clearTimeout(actionTimer.current), [])
  // 사고 유형 체험이면 사례 id 로 맵 틀을 변형 (caseVariant.js)
  const sc = useMemo(
    () => (mode === 'case' && accCase ? applyCaseVariant(SCENARIOS[idx], accCase) : SCENARIOS[idx]),
    [idx, mode, accCase],
  )
  const lastResult = results[results.length - 1]
  useEffect(()=>{setShowNotebook(false);setShowSettings(false);setChat(false)},[sc.id,phase])
  useEffect(()=>{
    if(phase!=='play')return
    const down=e=>{
      if(chat)return
      if(e.code==='KeyQ'&&!e.repeat&&!showSettings&&!confirmAction&&!round.completedAt&&!round.pending&&!reportBusy&&!e.target?.closest?.('input,textarea,select')){
        e.preventDefault();e.stopImmediatePropagation();openCoach();return
      }
      if(e.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return
      // Esc: 다른 창(힌트·대화·점검표·조사)이 없을 때 설정 창을 열고 닫는다
      if(showSettings){
        if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();setShowSettings(false)}
        else if(!['Tab','Enter','Space'].includes(e.code)){e.preventDefault();e.stopImmediatePropagation()}
        return
      }
      if(e.code==='Escape'&&!showNotebook&&!showInvestigation&&!confirmAction&&!document.querySelector('.dialogue-screen,.record-sheet,.hint-panel,.closeup-backdrop')){
        e.preventDefault();e.stopImmediatePropagation();setShowSettings(true);return
      }
      if(e.code==='KeyH'||showNotebook&&e.code==='Escape'){
        e.preventDefault();e.stopImmediatePropagation()
        if(!e.repeat)setShowNotebook(open=>e.code==='Escape'?false:!open)
      }else if(showNotebook&&['KeyE','Space'].includes(e.code)){e.preventDefault();e.stopImmediatePropagation()}
      else if(e.code==='Escape'&&confirmAction){e.preventDefault();e.stopImmediatePropagation();setConfirmAction(null)}
      else if(e.code==='Escape'&&showInvestigation&&round.selected==='hazard'){e.preventDefault();setShowInvestigation(false);setSelected(null)}
    }
    window.addEventListener('keydown',down,true)
    return()=>window.removeEventListener('keydown',down,true)
  },[phase,chat,showNotebook,showSettings,showInvestigation,round.selected,round.completedAt,round.pending,reportBusy,confirmAction,nearby,actionPoints,sc])

  const caseIdOf = () => accCase?.id ?? sc.explain.case?.id ?? sc.explain.case?.boardno
  useEffect(() => {
    if (phase !== 'play' || tracker.current?.startedAt === round.startedAt) return
    tracker.current = makeTracker({ scenarioId: sc.id, caseId: caseIdOf(), startedAt: round.startedAt }, tracker.current)
  }, [phase, round.startedAt, sc.id])
  const track = body => tracker.current?.send(body) ?? Promise.resolve({ error: 'offline', message: '서버에 연결할 수 없습니다.' })

  const setSelected = (key) => {
    if (phase !== 'play' || key && (busy.current || !canSelectTarget(sc,key))) return
    const recordClues=key==='records'?(hintsFor(sc)?.clues.filter(c=>clueTarget(c)==='records')??[]):[]
    recordClues.filter(c=>!round.investigation?.seen?.[c.id]).forEach(c=>track({type:'clue',target:'records',clueId:c.id}))
    if(key==='foreman')setRound(r=>({...r,reportFeedback:null}))
    setRound(r => ({ ...r, selected:key, investigation:{...(r.investigation??freshInvestigation()),activeClue:null,seen:{...r.investigation?.seen,...Object.fromEntries(recordClues.map(c=>[c.id,Date.now()]))}} }))
    if(key)setShowInvestigation(true)
  }
  const readClue = id => {
    const clue=hintsFor(sc)?.clues.find(c=>c.id===id)
    if(!clue || phase!=='play')return
    if(!round.investigation?.seen?.[id])track({type:'clue',target:clueTarget(clue),clueId:id})
    setRound(r=>({...r,selected:clueTarget(clue),investigation:{...(r.investigation??freshInvestigation()),activeClue:id,seen:{...r.investigation?.seen,[id]:Date.now()}}}))
  }
  const requestTask = id => {
    if(phase!=='play'||busy.current||round.completedAt)return
    if(id==='verify'&&(!showInvestigation||round.selected!=='foreman'))return
    const task=safetyTasks(sc).find(t=>t.id===id)
    if(!task||taskBlock(sc,round,task))return
    if(id!=='verify')track({type:'task',target:id})
    const r=round
      const next={...r,message:task.message,instructed:r.instructed||id==='stop',investigation:{...(r.investigation??freshInvestigation()),checks:{...r.investigation?.checks,[id]:Date.now()}}}
      // The scored stop action remains a real action in cases which require it.
      if(id==='stop'){
        const v=judge({kind:'hazard'},'instruct_worker',sc.hazard,r.nodes)
        if(v.fix){next.nodes=applyFix(r.nodes,v.fix);next.log=[...r.log,{t:Date.now(),target:'hazard',action:'instruct_worker',label:actionLabel(sc.hazard,'instruct_worker',r.nodes),result:v.result,penalty:0}]}
      }
      if(investigationComplete(sc,next))next.completedAt=Date.now()
      setRound(next)
  }

  // ending: { kind: prevented|abandoned, source: server|local, evidence? } — 서버가 확정한 엔딩을 결과 화면(A)으로 넘긴다
  const finish = (ending, r) => {
    if (submitted.current || busy.current) return
    submitted.current = true
    const solved = ending.kind === 'prevented', ids = ending.source === 'server' ? tracker.current?.ids() : null
    const res = {
      attemptId: ids?.attemptId ?? crypto.randomUUID(), sessionId: ids?.sessionId ?? null, ending,
      caseId: caseIdOf(),
      id: sc.id, title: sc.title, sif: sc.hazard.sif, solved,
      penalties: r.penalties, score: scenarioScore(r.penalties, solved),
      seconds: Math.round(((r.completedAt ?? Date.now()) - r.startedAt) / 1000), log: r.log,
      investigation: r.investigation, hints:r.hints??[], startedAt:r.startedAt,
      clueLabels:Object.fromEntries((hintsFor(sc)?.clues??[]).map(c=>[c.id,c.title])),
    }
    rememberInspection(res)
    setResults((rs) => [...rs, res])
    setPhase('solved')
  }

  const act = (actionId) => {
    // 설비 조작 지점을 클릭하고 확인 창에서 '예'를 누르면 들어온다 (ActionPoints → confirmAction)
    if (phase !== 'play' || busy.current || submitted.current || round.completedAt) return null
    if(!equipmentActionsFor(sc.hazard,round.nodes).some(a=>a.id===actionId))return null
    const blocked=actionBlock(sc,round,actionId)
    if(blocked){setRound(r=>({...r,message:blocked}));return null}
    const key = 'hazard'
    const target = key === 'hazard' ? { kind: 'hazard' } : { kind: 'prop' }
    const spec = key === 'hazard' ? sc.hazard : sc.props[+key.slice(1)]
    const label=actionLabel(spec,actionId,key==='hazard'?round.nodes:spec.nodes)
    const { result, penalty, fix } = judge(target, actionId, sc.hazard, round.nodes)
    track({ type: 'fix', target: 'hazard', action: actionId })
    const next = {
      ...round,
      penalties: round.penalties + penalty,
      log: [...round.log, { t: Date.now(), target: key, action: actionId, label, result, penalty }],
      message: typeof MSG[result] === 'function' ? MSG[result](label) : MSG[result],
      marked: result === 'marked' ? { ...round.marked, [key]: true } : round.marked,
    }
    // 현장 반응 (reactions.js): 틀린 조치는 빨간 고리 + 흔들림, 지시는 작업자가 멈춤
    if (key !== 'hazard' && result === 'wrong') next.message = propWrongMessage(spec, actionId)
    if (actionId === 'instruct_worker') {
      if (key === 'hazard') next.instructed = true
      else if (spec.model.startsWith('characters/') || spec.attach?.some((a) => a.model?.startsWith('characters/'))) next.stopped = { ...round.stopped, [key]: true }
    }
    if (['wrong', 'order', 'dismissed'].includes(result)) {
      if(result==='wrong'||result==='dismissed')next.message=`${MSG[result]} ${hintsFor(sc).wrong}`
      const at = performance.now()
      next.flash = { key, at }
      setTimeout(() => setRound((r) => (r.flash?.at === at ? { ...r, flash: null } : r)), FLASH_MS)
    }
    if (fix) {
      next.nodes = applyFix(round.nodes, fix)
      if (motionEnabled) {
        busy.current = true
        next.pending = actionId
        next.message = `${label} 조치를 적용하고 있습니다…`
        actionTimer.current = setTimeout(() => {
          busy.current = false
          setRound((r) => ({
            ...r, pending: null,
            message: MSG.ok(label),
            completedAt: investigationComplete(sc, r) ? Date.now() : null,
          }))
        }, ACTION_DURATION_MS)
      } else if (investigationComplete(sc, next)) next.completedAt = Date.now()
    }
    setRound(next)
    return result
  }

  // 보고·포기: 서버 응답을 기다려 엔딩을 확정한다. 서버가 꺼져 있으면 같은 규칙의 임시 판정.
  const settle = async (body, local) => {
    if (phase !== 'play' || busy.current || submitted.current || reportBusy) return
    setReportBusy(true)
    const res = await track(body)
    setReportBusy(false)
    let out
    if (res && !res.error) out = { ...res, source: 'server' }
    else if (res?.error === 'offline') out = { ...local(), source: 'local' }
    else { setRound(r => ({ ...r, reportFeedback: res?.message ?? '보고를 처리하지 못했습니다.' })); return }
    if (!out.ending) {
      // 할 일이 남았으면 작업반장이 거부한다: 남은 일을 알려 주고 플레이는 계속
      const left = todoList(sc, round).filter(t => !t.done && t.kind !== 'foreman').map(t => t.label)
      const refusal = left.length ? `${out.message} 남은 일: ${left.join(', ')}` : out.message
      setRound(r => ({ ...r, message: refusal, reportFeedback: refusal })); return
    }
    const ending = { kind: out.ending.kind, source: out.source, evidence: out.ending.evidence ?? [] }
    const r = ending.kind === 'prevented'
      ? { ...round, completedAt: Date.now(), investigation: { ...round.investigation, checks: { ...round.investigation?.checks, verify: Date.now() } } }
      : round
    setRound(r); setShowInvestigation(false); finish(ending, r)
  }
  // 작업반장 최종 확인 = 보고. 할 일을 모두 마쳤으면 예방 엔딩 (근거 고르기는 없음, reportRules.js EVIDENCE_NEEDED)
  const report = () => settle({ type: 'report', evidence: [] }, () => judgeReportLocal(sc, round, []))
  const skip = () => { if (!round.completedAt) settle({ type: 'give_up' }, () => ({ ending: { kind: 'abandoned' } })) }

  const goNext = () => {
    if (idx + 1 >= EXAM_COUNT) { setPhase('done'); return }
    setIdx(idx + 1)
    submitted.current = false
    setRound(newRound(SCENARIOS[idx + 1]))
    startCutscene() // 시험도 구역마다 그 구역의 사고 영상을 먼저 본다
  }

  const restart = () => {
    clearTimeout(actionTimer.current); busy.current = false; submitted.current = false
    setResults([]); setIdx(0); setRound(newRound(SCENARIOS[0])); startCutscene()
  }

  const retryCase = () => {
    clearTimeout(actionTimer.current); busy.current = false; submitted.current = false
    setRound({...retryState(sc),investigation:freshInvestigation()}); setShowInvestigation(false); setPhase('play')
  }

  // 사고 유형 체험: 유형을 고르면 그 유형의 실제 사례 1건을 무작위로 뽑아 연결된 맵을 연다
  // newMap: 다른 맵을 막 고른 경우 → 그 맵의 로딩이 끝날 때까지 기다림 / 다시 보기 → 이미 준비됨
  // 개발용 ?cut=s07: 그 맵에 연결된 첫 사례로 바로 사고 장면
  useEffect(() => {
    if (!DEV_CUT) return
    const t = ACCIDENT_TYPES.find((x) => x.cases.some((c) => c.scenario === DEV_CUT))
    const c = t?.cases.find((x) => x.scenario === DEV_CUT)
    if (!c) return
    setMode('case'); setAccType(t); setAccCase(c); setIdx(SC_INDEX[c.scenario]); setRound(newRound(SCENARIOS[SC_INDEX[c.scenario]])); startCutscene()
  }, [])

  const startCutscene = (newMap = true) => {
    if (newMap) setMapReadyAt(null)
    cineStart.current = null; cineSound.current = false; setVideoReady(false); setVt(DEV_CINE ?? CINE_START); setPhase('cutscene')
  }
  // 사례 체험은 사례 설명 화면으로, 시험은 바로 그 구역 현장 점검으로
  const endCutscene = () => { if (mode === 'exam') { setRound(newRound(sc)); setPhase('play') } else setPhase('case') }
  // 녹화된 영상으로 볼 때: 영상이 실제로 재생되기 시작한 순간부터 시계를 잰다 (자막·효과음·결과 화면이 영상과 맞게)
  const [videoReady, setVideoReady] = useState(false)
  const cineVideo = phase === 'cutscene' && !RECORD && DEV_CINE == null && VIDEO_CUTS.has(sc.id) && !(import.meta.env.DEV && window.__cineT != null)
  const cineReady = cineVideo ? videoReady : mapReadyAt != null
  // 녹화 모드: 현장이 다 그려지면 잠시 기다렸다가 1.5초~암전까지 한 프레임씩 구워 저장한다
  useEffect(() => {
    if (!RECORD || phase !== 'cutscene' || mapReadyAt == null) return
    let stop = false
    ;(async () => {
      const { recordCutscene } = await import('./cutsceneRecorder.js')
      window.__cineT = CINE_START
      await new Promise(r => setTimeout(r, 4000))
      if (stop) return
      document.title = `REC ${sc.id} 0%`
      const blob = await recordCutscene({ canvas: document.querySelector('canvas'), setT: t => { window.__cineT = t }, from: CINE_START, to: CUT.blackout, onProgress: f => { document.title = `REC ${sc.id} ${Math.round(f * 100)}%` } })
      await fetch(`/__save-cutscene?id=${sc.id}`, { method: 'POST', body: blob })
      document.title = `REC DONE ${sc.id} ${(blob.size / 1e6).toFixed(1)}MB`
      // &all=1: 다음 현장으로 이어서 녹화 (s01 → s24)
      // &list=s01,s03,...: 고른 현장만 차례로 녹화
      const list = new URLSearchParams(location.search).get('list')?.split(',')
      if (list) {
        const next = list[list.indexOf(sc.id) + 1]
        if (next) setTimeout(() => { location.href = `?cut=${next}&record=1&list=${list.join(',')}` }, 500)
        else { document.title = 'REC ALL DONE'; setTimeout(() => { location.href = '/videos/cutscenes/' + sc.id + '.mp4' }, 300) }
      } else if (new URLSearchParams(location.search).has('all')) {
        const ids = SCENARIOS.map(x => x.id), next = ids[ids.indexOf(sc.id) + 1]
        if (next) setTimeout(() => { location.href = `?cut=${next}&record=1&all=1` }, 500)
        else document.title = 'REC ALL DONE'
      }
    })().catch(e => { document.title = `REC FAIL ${e.message}` })
    return () => { stop = true }
  }, [phase, mapReadyAt])
  // 맵(또는 녹화 영상)이 준비됐고 사고 장면 중이면 시계 시작 (이미 준비된 맵을 다시 볼 때는 바로)
  useEffect(() => {
    if (RECORD || phase !== 'cutscene' || !cineReady) return
    if (cineStart.current == null) cineStart.current = performance.now()
    const id = setInterval(() => {
      const t = cineClock()
      setVt(t)
      if (t >= CUT.sound && !cineSound.current && !DEV_CINE) { cineSound.current = true; playAccident(script?.fx, CUT.blackout - CUT.sound) }
    }, 100)
    return () => clearInterval(id)
  }, [phase, cineReady])

  const pickCase = (type) => {
    const c = randomCase(type, accCase?.id)
    if (!c) return
    clearTimeout(actionTimer.current); busy.current = false; submitted.current = false
    const i = SC_INDEX[c.scenario]
    setMode('case'); setAccType(type); setAccCase(c)
    setIdx(i); setRound(newRound(SCENARIOS[i])); startCutscene()
  }

  const startExam = () => {
    clearTimeout(actionTimer.current); busy.current = false; submitted.current = false
    setMode('exam'); setAccType(null); setAccCase(null)
    setResults([]); setIdx(0); setRound(newRound(SCENARIOS[0])); setPhase('intro')
  }

  const toSelect = (destination) => {
    clearTimeout(actionTimer.current); busy.current = false; submitted.current = false
    setPhase(destination === 'home' ? 'home' : 'select')
  }
  // 설정 창에서 홈으로: 열린 창·대화·손에 든 물건 상태를 모두 닫고 현장 선택 화면으로
  const goHome = () => {
    document.exitPointerLock?.()
    setShowSettings(false); setShowInvestigation(false); setShowNotebook(false); setConfirmAction(null); setSelected(null)
    setRound(newRound(sc)); setAdminMode(false); toSelect('home')
  }
  const openAdmin=()=>{
    clearTimeout(actionTimer.current);busy.current=false;submitted.current=false
    setAdminMode(true);setPhase('admin')
  }
  const openAdminCase=(type,c,destination)=>{
    clearTimeout(actionTimer.current);busy.current=false;submitted.current=false
    const i=SC_INDEX[c.scenario]
    setMode('case');setAccType(type);setAccCase(c);setIdx(i);setResults([]);setRound(newRound(SCENARIOS[i]))
    if(destination==='video')startCutscene(true) // 관리자 목록 동안 현장을 내려 두었으므로 항상 새로 준비
    else setPhase('play')
  }

  const script = CUTSCENES[sc.hazard.id] // 이 맵의 사고 장면 대본
  const isCase = mode === 'case' && accCase
  const explainCase = isCase
    ? { title: accCase.title, summary: accCase.summary, relevance: `이 사례를 '${sc.title}' 현장으로 재구성했습니다.` }
    : sc.explain.case

  const bgColor = sc.hazard.program==='roof' ? '#b9d6e4' : sc.night ? '#20272b' : '#dfe4e0'
  const totalSoFar = results.reduce((s, r) => s + r.score, 0)
  const selSpec = round.selected === 'hazard' ? sc.hazard : null
  // 안전용품 보관함: 점검표·작업반장과 떨어진 빈 곳. 집은 물건은 보관함에서 빠지고 손(round.held)에 든다.
  const supplySpotMemo = useMemo(() => supplySpot(sc, supplyAvoid(sc)), [sc])
  const held = round.held ?? []
  const heldCounts = new Map()
  for (const name of held) heldCounts.set(name, (heldCounts.get(name) ?? 0) + 1)
  const heldTypes = [...heldCounts.keys()]
  const supplyLeft = supplyLayout(supplySpotMemo, supplyItems(sc)).filter(it => !(round.taken ?? []).includes(it.name))
  // 손 닿는 보관함 물건: '안전용품 집기' 한 줄로 묶고, 누르면 고르는 목록(숫자 키 1~n)을 연다
  const supplyReach = phase==='play' && nearby ? supplyLeft.filter(it => (nearby.reach ?? []).includes(it.id)) : []
  const supplyOpen = supplyMenu && supplyReach.length > 0 && !showInvestigation && !showNotebook && !confirmAction
  useEffect(() => { if (!supplyReach.length) setSupplyMenu(false) }, [supplyReach.length])
  useEffect(() => {
    if (!supplyOpen) return
    const down = e => {
      if (e.repeat || e.target?.closest?.('input,textarea,select')) return
      const i = /^Digit([1-9])$/.exec(e.code)?.[1] - 1
      if (i >= 0 && supplyReach[i]) { e.preventDefault(); pickItem(supplyReach[i].name) }
      else if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); setSupplyMenu(false) }
    }
    window.addEventListener('keydown', down, true)
    return () => window.removeEventListener('keydown', down, true)
  })
  const pickItem = name => {
    if (phase !== 'play' || round.completedAt) return
    setRound(r => (r.taken ?? []).includes(name) ? r : ({ ...r, held: [...(r.held ?? []), name], taken: [...(r.taken ?? []), name], message: `${josa(name, '을', '를')} 집었습니다. ${ITEMS[name]?.use ?? ''}` }))
  }
  // 신너 통 집기: 작업 중지 전에는 손대지 않는다(조치 순서). 집은 통은 손(hotbar)에 든다
  const takeThinner = index => {
    if (phase !== 'play' || round.completedAt || round.pending) return
    const blocked = actionBlock(sc, round, 'remove')
    if (blocked) { setRound(r => ({ ...r, message: blocked })); return }
    setRound(r => {
      const state = r.thinner ?? { taken: [], stored: 0 }
      if (state.taken.includes(index)) return r
      return { ...r, thinner: { ...state, taken: [...state.taken, index] }, held: [...(r.held ?? []), THINNER_ITEM], message: '신너 통을 들었습니다. 화기 작업구역 밖의 인화성 물질 저장 캐비닛에 넣으세요.' }
    })
  }
  // 캐비닛에 넣기: 손에 든 신너 통을 모두 선반에 올리고, 현장의 통을 다 넣으면 '신너 용기 격리' 조치가 적용된다
  const storeThinner = () => {
    const task = thinnerTask(sc)
    if (phase !== 'play' || round.completedAt || round.pending || !task) return
    const count = (round.held ?? []).filter(n => n === THINNER_ITEM).length
    if (!count) return
    const state = round.thinner ?? { taken: [], stored: 0 }, stored = state.stored + count
    if (stored >= task.cans.length) act('remove')
    setRound(r => ({ ...r, thinner: { ...state, stored }, held: (r.held ?? []).filter(n => n !== THINNER_ITEM),
      message: stored >= task.cans.length ? r.message : `신너 통 ${stored}개를 캐비닛에 넣었습니다. 남은 신너 통 ${task.cans.length - stored}개도 옮기세요.` }))
  }
  const finishCloseUp = action => {
    setConfirmAction(null)
    const result = act(action), item = interactionFor(sc, action).item
    // 조치가 실제로 적용됐을 때만 물건을 쓴다 (순서가 틀리면 손에 그대로)
    if (result === 'ok' && item) setRound(r => ({ ...r, held: (r.held ?? []).filter(n => n !== item) }))
  }

  return (
    <>
      {/* 녹화 영상을 트는 동안에는 뒤의 3D 를 그리지 않는다(현장은 그동안 불러 둔다. 시계는 영상 재생 위치를 따른다). 녹화 모드는 화면을 지우지 않고 1배율로 그림 */}
      {phase === 'home' && <TitleScreen onPractice={() => toSelect()} onStart={startExam} onAdmin={openAdmin} sound={ambientSound} onSound={() => setAmbientSound(v => !v)} />}
      {phase !== 'home' && <Canvas style={RECORD ? { position: 'fixed', left: 0, top: 0, width: 1280, height: 720 } : undefined} frameloop={phase==='admin'||cineVideo&&videoReady?'demand':'always'} shadows={high ? 'percentage' : true} dpr={RECORD || directPlay ? 1 : high ? [1, 1.25] : [0.85, 1]} gl={{ antialias: !high, toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1, powerPreference: 'high-performance', preserveDrawingBuffer: !!RECORD }} camera={{ position: sc.camera.pos, fov: PLAY_FOV }} >
        <color attach="background" args={[bgColor]} />
        {high && <fogExp2 attach="fog" args={[sc.hazard.program==='roof' ? '#c4d9e4' : sc.night ? '#1b2124' : '#cfd4d0', sc.hazard.program==='roof' ? 0.006 : sc.night ? 0.02 : 0.013]} />}
        {high && phase !== 'admin' && <DustMotes night={!!sc.night} />}
        <NightMode on={!!sc.night} />
        {sc.hazard.program==='roof'?<><hemisphereLight args={['#e5f2ff','#a4a28d',2.1]}/><directionalLight position={[-7,14,9]} intensity={2.4} castShadow shadow-mapSize={[2048,2048]} shadow-camera-left={-16} shadow-camera-right={16} shadow-camera-top={18} shadow-camera-bottom={-18}/></>:detailed ? <WorkshopLighting /> : <>
          <hemisphereLight args={['#eef1ec', '#3d7a5a', 0.7]} />
          <directionalLight position={[8, 14, 10]} intensity={0.5} castShadow shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={22} shadow-camera-bottom={-22} />
        </>}
        {/* 관리자 목록은 화면을 가리므로 그동안 뒤의 현장을 만들지·그리지 않는다 (페이지를 열자마자 들어가면 현장 생성으로 수 초 멈췄음) */}
        {phase !== 'admin' && <Suspense fallback={null}>
          <MapScene key={`${sc.id}-${sc.variant?.caseId ?? 'base'}`} sc={sc} round={round} setSelected={setSelected} motionEnabled={motionEnabled} detailed={detailed} interactive={phase==='play'&&!chat} nearby={nearby} onPoints={setActionPoints} onPickAction={setConfirmAction} supply={supplyItems(sc).length ? { spot: supplySpotMemo, items: supplyLeft } : null} onPickItem={pickItem} onThinnerCan={takeThinner} onThinnerCabinet={storeThinner} overlay={chat||showInvestigation||showNotebook||!!confirmAction}
            guide={phase==='play'&&!round.completedAt&&!showInvestigation&&!showNotebook?(isFixed(sc.hazard,round.nodes)?'foreman':'hazard'):null}
            cine={phase === 'cutscene' ? { clock: cineClock, fx: script?.fx, run: script?.fx === 'run' && vt >= CUT.moment } : null} />
          <Ready key={`ready-${sc.id}-${sc.variant?.caseId ?? 'base'}`} onReady={onMapReady} />
        </Suspense>}
        {phase !== 'admin' && <ItemIconBaker names={supplyItems(sc)} onIcon={onItemIcon} />}
        <DevExpose />
        <FpsMeter />
        <ProximityInteraction sc={sc} round={round} enabled={phase==='play'&&!chat&&!showInvestigation&&!showNotebook&&!confirmAction&&!showSettings&&!round.pending} onNearby={setNearby} onInteract={setSelected} extra={round.completedAt?[]:[...actionPoints,...supplyLeft,...thinnerPoints(sc,round)]}/>
        <DialogueCamera sc={sc} round={round} active={phase==='play'&&showInvestigation&&['witness','foreman'].includes(round.selected)} targetId={round.selected==='foreman'?'foreman':'witness'}/>

        {phase === 'cutscene' ? <CutsceneRig sc={sc} fx={script?.fx} clock={cineClock} /> : <FreeControls target={sc.camera.target} enabled={!(phase==='play'&&(chat||showInvestigation||showNotebook||confirmAction||showSettings))} eye={phase==='play'?EYE_HEIGHT:null} floorAt={climbFor(sc,round.nodes)?.floorAt} start={climbFor(sc)?.start} />}
        {/* 1인칭 플레이어 몸 (Ch18): 내가 움직이는 대로 걷기·달리기·점프 */}
        {phase === 'play' && <Suspense fallback={null}><PlayerBody eye={EYE_HEIGHT} /></Suspense>}
        {phase === 'play' && !showInvestigation && !showNotebook && !confirmAction && !showSettings &&
          <Suspense fallback={null}><PodCoach /></Suspense>}
        <FactoryAudio sc={sc} enabled={phase === 'play' && ambientSound} walkingEnabled={!showInvestigation && !showNotebook && !confirmAction && !showSettings && !round.pending} stopped={round.stopped} />
        {high && !directPlay && <PostFX cinematic={phase === 'cutscene'} night={!!sc.night} />}
        {!RECORD && !directPlay && <AdaptiveDpr max={high ? 1.25 : 1} min={high ? 1 : 0.85} />}
      </Canvas>}
      {phase==='play'&&!showInvestigation&&!showNotebook&&!confirmAction&&nearby&&<div className="interaction-prompts">
        {nearby.talk&&<button className="interaction-prompt" onClick={()=>setSelected(nearby.talk)}><kbd>E</kbd><span>대화</span><small>{nearby.talk==='foreman'?'작업반장과 대화':'작업자와 대화'}</small></button>}
        {nearby.use&&(()=>{
          // 손 닿는 범위의 것을 모두 보여 준다: 보관함(안전용품 집기 하나로 묶음) · 조작 대상(크게 보기) · 점검표
          const reach=nearby.reach??[],items=supplyReach
          const point=actionPoints.find(p=>p.id===nearby.use)??actionPoints.find(p=>reach.includes(p.id))
          return <>
            {items.length>0&&(supplyMenu
              ?<div className="supply-menu" role="menu" aria-label="안전용품 집기">
                <header><b>안전용품 집기</b><button onClick={()=>setSupplyMenu(false)}>닫기</button></header>
                {items.map((it,i)=><button key={it.id} role="menuitem" onClick={()=>pickItem(it.name)}><kbd>{i+1}</kbd><span className="supply-menu-icon">{itemIcons[it.name]?<img src={itemIcons[it.name]} alt=""/>:ITEMS[it.name]?.icon}</span><span><b>{it.name}</b><small>{ITEMS[it.name]?.use}</small></span></button>)}
              </div>
              :<button className="interaction-prompt" onClick={()=>setSupplyMenu(true)}><kbd className="mouse">🖱 클릭</kbd><span>안전용품 집기</span><small>보관함에서 하나씩 고르기</small></button>)}
            {point&&<button className="interaction-prompt" onClick={()=>setConfirmAction(point.action)}><kbd className="mouse">🖱 클릭</kbd><span>{point.target}</span><small>클릭해서 크게 보고 직접 조작</small></button>}
            {reach.includes('records')&&!point&&!items.length&&<button className="interaction-prompt" onClick={()=>setSelected('records')}><kbd className="mouse">🖱 클릭</kbd><span>기록·점검표</span><small>점검표를 클릭해 확인</small></button>}
          </>})()}
      </div>}
      {phase==='play'&&!showInvestigation&&!showNotebook&&<div className={`hotbar${confirmAction?' over-closeup':''}`} aria-label="손에 든 물건">
        {Array.from({length:HOTBAR_SLOTS},(_,i)=>{const n=heldTypes[i];return <div key={i} className={`hotbar-slot${n?' filled':''}`} title={n?`${n} · ${ITEMS[n]?.use??''}`:'빈 칸'}>
          <small className="hotbar-num">{i+1}</small>{n&&<><span className="hotbar-icon">{itemIcons[n]?<img src={itemIcons[n]} alt=""/>:ITEMS[n]?.icon}</span><span className="hotbar-name">{n}</span>{heldCounts.get(n)>1&&<small className="hotbar-count">×{heldCounts.get(n)}</small>}</>}
        </div>})}
      </div>}
      {phase==='play'&&confirmAction&&<CloseUp key={confirmAction} sc={sc} action={confirmAction} label={actionLabel(sc.hazard,confirmAction,round.nodes)} held={held} blocked={actionBlock(sc,round,confirmAction)||(round.pending?'다른 조치를 적용하고 있습니다. 잠시 기다리세요.':null)} onDone={()=>finishCloseUp(confirmAction)} onClose={()=>setConfirmAction(null)}/>}
      {phase==='play'&&showSettings&&<div className="notebook-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowSettings(false)}}>
        <section className="settings-panel" role="dialog" aria-modal="true" aria-labelledby="settings-title">
          <header><h2 id="settings-title">설정</h2><button onClick={()=>setShowSettings(false)}>닫기 · Esc</button></header>
          <div className="settings-row"><span>현장 소리</span><button className="settings-toggle" role="switch" aria-checked={ambientSound} onClick={()=>setAmbientSound(v=>!v)}>{ambientSound?'켜짐':'꺼짐'}</button></div>
          <h3>조작 방법</h3>
          <dl className="settings-keys">
            <dt>Alt + Enter</dt><dd>전체화면 / 창 모드 전환</dd>
            <dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> · 방향키</dt><dd>1인칭으로 걷기 (<kbd>Shift</kbd> 누르고 있으면 달리기)</dd>
            <dt><kbd>Space</kbd></dt><dd>점프</dd>
            <dt><kbd>V</kbd></dt><dd>1인칭 ↔ 3인칭(내 몸 뒤에서 보기) 바꾸기</dd>
            <dt>마우스 드래그</dt><dd>고개 돌리기</dd>
            <dt>마우스 휠</dt><dd>한 걸음 앞뒤</dd>
            <dt><kbd>E</kbd></dt><dd>가까운 작업자·작업반장과 대화, 대화 넘기기</dd>
            <dt>마우스 클릭</dt><dd>안전용품 보관함 열기 · 설비 직접 조작 · 점검표 보기</dd>
            <dt><kbd>1</kbd>~<kbd>9</kbd></dt><dd>보관함에서 안전용품 하나씩 집기 (보관함을 연 상태)</dd>
            <dt>끌어다 놓기</dt><dd>가까이 보기 화면에서 손에 든 물건을 놓을 자리로 옮기기 (물건 클릭 → 자리 클릭도 됨)</dd>
            <dt>화면 아래 칸</dt><dd>손에 든 물건 4칸 · 같은 물건은 수량으로 표시</dd>
            <dt><kbd>Q</kbd></dt><dd>현장 안전 도우미 포드와 힌트 대화 열기 · 답변 한 건당 1점 차감</dd>
            <dt><kbd>H</kbd></dt><dd>힌트 보기</dd>
            <dt><kbd>Esc</kbd></dt><dd>설정 열기 · 닫기, 열린 창 닫기</dd>
          </dl>
          <button className="settings-resume" onClick={()=>setShowSettings(false)}>계속하기</button>
          {/* 지금 맵에서 나가 처음(현장 선택) 화면으로. 진행 중인 조치·점수는 저장되지 않으므로 한 번 더 확인한다 */}
          {!confirmHome
            ?<button className="settings-home" onClick={()=>setConfirmHome(true)}>현장에서 나가 홈으로</button>
            :<div className="settings-home-confirm" role="alert">
              <p>지금 현장에서 한 조치와 점수는 저장되지 않습니다. 홈으로 나갈까요?</p>
              <div><button onClick={()=>setConfirmHome(false)}>취소</button><button className="danger" onClick={goHome}>홈으로 나가기</button></div>
            </div>}
        </section>
      </div>}
      {phase==='play'&&showNotebook&&<HintNotebook todo={todoList(sc,round)} sc={sc} round={round} onClose={()=>setShowNotebook(false)} onHelp={openCoach}/>}
      {phase==='play'&&showInvestigation&&round.selected==='foreman'&&<ForemanDialogue sc={sc} round={round} busy={reportBusy} feedback={round.reportFeedback} onReport={report} onClose={()=>{setShowInvestigation(false);setSelected(null)}}/>}
      {phase==='play'&&showInvestigation&&round.selected==='witness'&&<Dialogue key={sc.id} sc={sc} round={round} onRead={readClue} onTask={requestTask} onClose={()=>{setShowInvestigation(false);setSelected(null)}}/>}
      {phase==='play'&&showInvestigation&&round.selected==='records'&&<HintPanel sc={sc} round={round} onSelect={setSelected} onRead={readClue} onTask={requestTask}
        onClose={()=>{setShowInvestigation(false);setSelected(null)}}
        onFocus={target=>setRound(r=>({...r,investigation:{...(r.investigation??freshInvestigation()),focus:{target,at:Date.now()}}}))}
        onHelp={openCoach}/>}
      {phase==='admin'&&<AdminScenarios types={ACCIDENT_TYPES} scenarios={SCENARIOS} onOpen={openAdminCase} onClose={()=>{setAdminMode(false);toSelect()}}/>}
      {adminMode&&phase!=='admin'&&<nav className="admin-toolbar" aria-label="관리자 이동"><b>{sc.id.toUpperCase()} · {sc.title}</b><button onClick={openAdmin}>24개 목록</button><button onClick={()=>startCutscene(false)}>영상 다시 보기</button>{phase!=='play'&&<button onClick={()=>{setRound(newRound(sc));setPhase('play')}}>현장 체험</button>}</nav>}

      {cineVideo && <video ref={cineVideoEl} className="cutscene-video" src={`/videos/cutscenes/${sc.id}.mp4`} muted playsInline autoPlay preload="auto"
        onPlaying={() => setVideoReady(true)} onError={() => setVideoReady(true)} />}
      {phase === 'cutscene' && script && !RECORD && (
        <CutsceneOverlay script={script} fx={script.fx} vt={vt} ready={cineReady}
          typeLabel={mode === 'exam' ? `이수 시험 ${idx + 1} / ${EXAM_COUNT}` : accType?.label ?? ''} title={sc.title} accCase={accCase}
          doneLabel={mode === 'exam' ? '이 구역 점검 시작하기' : undefined} onDone={endCutscene} />
      )}

      {phase === 'select' && (
        <div className="experience-overlay">
          <main className="experience-card select-card">
            <button className="secondary-button" onClick={() => setPhase('home')}>← 시작 화면</button>
            <button className="admin-entry" onClick={openAdmin}>관리자 · 24개 직접 선택 ↗</button>
            <div className="quality-toggle" role="group" aria-label="그래픽 품질">
              <span>그래픽</span>
              <button className={high ? 'on' : ''} aria-pressed={high} onClick={() => { if (!high) { setQuality('high'); location.reload() } }}>고품질</button>
              <button className={!high ? 'on' : ''} aria-pressed={!high} onClick={() => { if (high) { setQuality('low'); location.reload() } }}>저사양</button>
            </div>
            <div className="brand"><span className="brand-mark">S</span><span>슬기로운 현장생활 <small>안전교육</small></span><span className="brand-step">사고 유형 선택 <b>01 / 03</b></span></div>
            <div className="select-intro"><div><span className="eyebrow">LEARN FROM REAL CASES</span><h1>안전은, 알아보는 것에서<br />시작됩니다.</h1></div><p>경험할 사고 유형을 선택해 주세요.<br />실제 사례를 바탕으로 위험을 발견하고 예방합니다.</p></div>
            <div className="section-heading"><span>사고 유형</span><small>유형을 선택하면 사례가 시작됩니다</small></div>
            <div className="type-grid">
              {ACCIDENT_TYPES.map((t, i) => (
                <button key={t.id} className="type-card" onClick={() => pickCase(t)} disabled={!t.cases.length}>
                  <span className="type-top"><span className="type-number">0{i + 1}</span><span className="type-arrow">↗</span></span>
                  <strong>{t.label}</strong><span className="type-desc">{t.desc}</span><span className="type-count">실제 사례 {t.cases.length}건</span>
                </button>
              ))}
            </div>
            <button className="exam-link" onClick={startExam}><span><b>전체 이수 시험</b><small>{EXAM_COUNT}개 구역 · {EXAM_COUNT * POINTS_PER_SCENARIO}점 만점</small></span><span>시험 시작하기　→</span></button>
          </main>
        </div>
      )}

      {phase === 'case' && isCase && (
        <div className="experience-overlay">
          <div className="experience-card case-card">
            <div className="case-kicker">
              {accType.label} · 실제 사고사례{accCase.deaths > 0 ? ` · 사망 ${accCase.deaths}명` : ''}
            </div>
            <h1 className="case-title">{accCase.title}</h1>
            <button className="replay" onClick={() => { startCutscene(false) }}><span className="play-icon">▶</span><span><b>사고 장면 다시 보기</b><small>13초 · 재구성 영상</small></span><span className="replay-arrow">↗</span></button>
            <Section title="사고 경위 (안전보건공단 국내재해사례)">
              <span style={{ fontSize: 13, color: '#444' }}>{accCase.summary}</span>
            </Section>
            <div className="case-question">
              <b>Q. 이런 사고를 막으려면 무엇을 해야 할까요?</b>
              <div style={{ marginTop: 6, lineHeight: 1.6 }}>
                사고가 일어나기 전의 <b>{sc.title}</b> 현장으로 들어갑니다. 위험한 곳을 찾아 올바른 조치를 해서 현장을 안전하게 만드세요.
              </div>
              {sc.variant?.reflected.length > 0 && (
                <div style={{ marginTop: 8, fontSize: 12 }}>
                  <b>이 사례에 맞춘 현장</b>
                  <ul style={{ margin: '3px 0 0', paddingLeft: 18 }}>{sc.variant.reflected.map((r) => <li key={r.tag}>{r.text}</li>)}</ul>
                </div>
              )}
              {sc.variant?.notes.length > 0 && (
                <div style={{ marginTop: 6, fontSize: 12, opacity: 0.8 }}>기본 배치와 다른 점: {sc.variant.notes.join(', ')}</div>
              )}
            </div>
            <div className="case-actions">
              <button className="secondary-button" onClick={toSelect}>← 유형 다시 고르기</button>
              <button className="secondary-button" onClick={() => pickCase(accType)}>다른 사례</button>
              <button className="primary-button" onClick={() => { setRound(newRound(sc)); setPhase('play') }}>현장으로 들어가기 <span>→</span></button>
            </div>
          </div>
        </div>
      )}

      {phase === 'intro' && (
        <div style={overlay}>
          <div style={{ ...card, width: 520 }}>
            <div style={{ fontSize: 26, fontWeight: 800 }}>슬기로운 현장생활 안전교육 이수 시험</div>
            <p style={{ lineHeight: 1.6 }}>
              공장의 여러 구역 <b>{EXAM_COUNT}곳</b>을 차례로 점검합니다. 구역마다 <b>위험한 곳이 1곳</b> 숨어 있습니다.
              찾아서 올바른 조치를 하면 다음 구역으로 넘어갑니다.
            </p>
            <ul style={{ lineHeight: 1.7, paddingLeft: 18, margin: 0 }}>
              <li>구역당 {POINTS_PER_SCENARIO}점, 잘못된 조치 1번마다 <b>-1점</b></li>
              <li>정상인 물체는 '위험 아님'으로 표시해도 감점이 없습니다</li>
              <li>통과: {PASS_SCORE}점 이상 + 사망사고급 위험 구역에서 0점이 없을 것</li>
              <li>구역마다 그 구역에서 일어날 수 있는 사고 영상을 먼저 보고 현장에 들어갑니다</li>
              <li>이동: WASD·방향키 (Shift 빠르게) · 드래그 둘러보기 · 오른쪽 드래그 이동 · 휠 다가가기</li>
            </ul>
            <button style={{ ...btnPrimary, marginTop: 16, width: '100%' }} onClick={() => { startCutscene(false) }}>시작하기</button>
          </div>
        </div>
      )}

      {phase==='play' && chat && <CoachChat key={round.startedAt} sc={sc} tracker={tracker.current}
        target={coachTarget}
        history={round.hints??[]} onClose={()=>setChat(false)} onDelivered={({hints,penalty})=>setRound(r=>r.startedAt===round.startedAt?
          {...r,hints,hintPenalty:penalty,penalties:r.penalties-(r.hintPenalty??0)+penalty}:r)}/>}
      {phase === 'play' && (
        <div className={`field-panel${panelOpen ? '' : ' collapsed'}`}>
          <button className="panel-toggle" onClick={togglePanel} aria-expanded={panelOpen} title={panelOpen ? '안내 접기' : '안내 펴기'}>{panelOpen ? '접기 ▲' : '펴기 ▼'}</button>
          <div className="field-kicker">
            {isCase ? `${accType.label} · 실제 사례 기반` : `상황 ${idx + 1} / ${EXAM_COUNT} · 누적 ${totalSoFar}점`}
          </div>
          <div className="field-title">{sc.title}</div>
          {!panelOpen && <div className="panel-mini">
            <span>조치 <b>{todoList(sc,round).filter(t=>t.done).length}/{todoList(sc,round).length}</b></span>
            <span>점수 <b>{scenarioScore(round.penalties, true)}</b>/{POINTS_PER_SCENARIO}</span>
          </div>}
          {!panelOpen && round.completedAt && <button style={{ ...btnPrimary, marginTop: 10, width: '100%' }} onClick={report}>해설 보기 →</button>}
          {panelOpen && <>
          <p className="interaction-instructions">단서 {Object.keys(round.investigation?.seen??{}).length}/6</p>
          {isCase ? (
            <div style={{ fontSize: 13, color: '#444', marginTop: 4 }}>
              <span style={{ color: '#c0392b' }}>사례: {accCase.title}</span>
              <div style={{ marginTop: 3 }}>이런 사고가 일어나지 않도록 위험한 곳 1곳을 찾아 고치세요.</div>
            </div>
          ) : <div style={{ fontSize: 13, color: '#444', marginTop: 4 }}>{sc.briefing}</div>}
          <div className="field-score">
            이 구역 점수 <b>{scenarioScore(round.penalties, true)}</b> / {POINTS_PER_SCENARIO}
            {round.penalties > 0 && <span style={{ color: '#c0392b' }}> (감점 -{round.penalties})</span>}
          </div>
          {round.completedAt ? (
            <div style={successBox}>
              <b>✓ 안전 조치 완료</b>
              <div style={{ marginTop: 5, lineHeight: 1.6 }}>변경된 현장을 둘러본 뒤 해설을 확인하세요.</div>
              <button style={{ ...btnPrimary, marginTop: 10, width: '100%' }} onClick={report}>해설 보기 →</button>
            </div>
          ) : (
            <div className="todo-block">
              <div className="todo-title">해야 할 조치 ({todoList(sc,round).filter(t=>t.done).length}/{todoList(sc,round).length})</div>
              <ul className="todo-list">
                {todoList(sc,round).map(t=><li key={t.id} className={t.done?'done':''}>
                  <input type="checkbox" checked={t.done} readOnly tabIndex={-1} aria-label={t.label}/>
                  <div><span>{t.label}</span><small>{t.kind==='fix'?'현장에서 직접 조작 · 방법은 힌트(H)':t.kind==='foreman'?'작업반장과 E키 대화':'작업자와 E키 대화'}</small></div>
                </li>)}
              </ul>
            </div>
          )}
          {!round.completedAt&&isFixed(sc.hazard,round.nodes)&&<div className="hint-pending">설비 조치를 완료했습니다. {foremanLocation(sc)}에게 다가가 E키로 대화하고 최종 확인을 요청하세요. 노란 안전모를 찾아보세요.</div>}
          {round.message && <div role="status" aria-live="polite" style={msg}>
            {round.message}
            {round.pending && <div style={progressTrack}><div key={round.log.length} style={{ ...progressBar, animation: `action-progress ${ACTION_DURATION_MS}ms linear forwards` }} /></div>}
          </div>}
          {/* 키·클릭 안내는 Esc 설정 창에 모아 두고 여기서는 여는 방법만 알려 준다 */}
          <div className="field-controls">Esc 조작 키 안내 · 설정</div>
          
          
          {!round.completedAt && <button disabled={!!round.pending} style={{ ...btn, marginTop: 8, fontSize: 12, ...(round.pending ? disabledBtn : {}) }} onClick={skip}>이 구역 포기 (0점)</button>}
          </>}
          {!panelOpen && round.message && <div role="status" aria-live="polite" className="panel-mini-msg">{round.message}</div>}
        </div>
      )}

      {phase === 'solved' && lastResult && (
        <div style={overlay}>
          <div style={{ ...card, width: 560 }}>
            {(() => { const e = ENDING_TEXT[lastResult.ending?.kind] ?? ENDING_TEXT[lastResult.solved ? 'prevented' : 'abandoned']; return <>
            <div data-ending={lastResult.ending?.kind} style={{ fontSize: 22, fontWeight: 800, color: e.color }}>
              {e.title} · {lastResult.score} / {POINTS_PER_SCENARIO}점
            </div>
            <div style={{ fontSize: 14, margin: '4px 0' }}>{e.line}</div>
            {lastResult.ending?.source === 'local' && <div style={{ fontSize: 12, color: '#a06000' }}>서버에 연결되지 않아 화면에서 임시로 판정했습니다. 기록은 저장되지 않았습니다.</div>}
            </> })()}
            <div style={{ fontSize: 13, color: '#666' }}>
              {sc.title} · 감점 {lastResult.penalties} · {lastResult.seconds}초
            </div>
            <CoachCheck key={lastResult.attemptId} sc={sc} result={lastResult} onChecked={recordCheck}/>
            <CoachTimeline r={lastResult}/>
            <Section title="위험 상황">
              {sc.explain.unsafe} <span style={{ color: '#888' }}>({sc.explain.type}{sc.explain.sif ? ' · 사망사고급' : ''})</span>
            </Section>
            <Section title="올바른 조치">{sc.explain.fix}</Section>
            <Section title="관찰에서 해결까지">{hintsFor(sc).deduction}<p>{hintsFor(sc).solution}</p><small>확인한 단서 {Object.keys(lastResult.investigation?.seen??{}).length}/6 · 안전 도우미 힌트 {lastResult.hints?.length??0}회</small></Section>
            <EndingReview key={lastResult.attemptId} sc={sc} result={lastResult} />
            {sc.explain.law?.length > 0 && (
              <Section title="근거 법령">
                {sc.explain.law.map((l, i) => (
                  <div key={i} style={{ marginBottom: 6 }}>
                    <b>{l.law} {l.article}({l.title})</b>
                    <div style={{ fontSize: 12, color: '#555' }}>{l.excerpt}</div>
                  </div>
                ))}
              </Section>
            )}
            {explainCase && (
              <Section title="실제 사고사례 (안전보건공단 국내재해사례)">
                <b>{explainCase.title}</b>
                <div style={{ fontSize: 12, color: '#555' }}>{explainCase.summary}</div>
                {explainCase.relevance && <p style={{ fontSize: 12, color: '#666' }}>{explainCase.relevance}</p>}
              </Section>
            )}
            {isCase ? (
              <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                <button style={{ ...btn, flex: 1 }} disabled={!lastResult.checkReady} onClick={toSelect}>사고 유형 다시 고르기</button>
                <button style={{ ...btnPrimary, flex: 1 }} disabled={!lastResult.checkReady} onClick={retryCase}>같은 사례 재도전</button>
                <button style={{ ...btnPrimary, flex: 1 }} disabled={!lastResult.checkReady} onClick={() => pickCase(accType)}>{accType.label} 다른 사례 →</button>
              </div>
            ) : (
              <button style={{ ...btnPrimary, marginTop: 14, width: '100%' }} disabled={!lastResult.checkReady} onClick={goNext}>
                {idx + 1 >= EXAM_COUNT ? '최종 결과 보기' : `다음 구역 → ${SCENARIOS[idx + 1].title}`}
              </button>
            )}
          </div>
        </div>
      )}

      {phase === 'done' && <Results results={results} onRestart={restart} />}
      <style>{`@keyframes action-progress { from { width: 0% } to { width: 100% } }`}</style>
    </>
  )
}

function Section({ title, children }) {
  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: '#666' }}>{title}</div>
      <div style={{ fontSize: 14, marginTop: 2, lineHeight: 1.5 }}>{children}</div>
    </div>
  )
}

function Results({ results, onRestart }) {
  const f = finalResult(results)
  return (
    <div style={overlay}>
      <div style={{ ...card, width: 600 }}>
        <div style={{ fontSize: 28, fontWeight: 800, color: f.passed ? '#2e7d4f' : '#c0392b' }}>
          {f.total} / {f.max}점 · {f.passed ? '이수' : '미이수'}
        </div>
        {!f.passed && (
          <div style={{ color: '#c0392b', fontSize: 13 }}>
            {f.total < PASS_SCORE && `통과 기준 ${PASS_SCORE}점에 못 미쳤습니다. `}
            {f.sifZero.length > 0 && `사망사고급 구역(${f.sifZero.map((r) => r.title).join(', ')})에서 0점을 받아 과락입니다.`}
          </div>
        )}
        <CoachReport results={results}/>
        <table style={{ width: '100%', marginTop: 12, borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: 'left', color: '#666' }}>
              <th style={th}>#</th><th style={th}>구역</th><th style={th}>점수</th><th style={th}>감점</th><th style={th}>시간</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r, i) => (
              <tr key={r.id}>
                <td style={td}>{i + 1}</td>
                <td style={td}>{r.title}{r.sif && <span style={{ color: '#c0392b' }}> ●</span>}{!r.solved && ' (포기)'}</td>
                <td style={td}><b>{r.score}</b></td>
                <td style={td}>{r.penalties}</td>
                <td style={td}>{r.seconds}초</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ fontSize: 12, color: '#888', marginTop: 6 }}>● 사망사고급 위험 구역</div>
        <button style={{ ...btnPrimary, marginTop: 14, width: '100%' }} onClick={onRestart}>처음부터 다시</button>
      </div>
    </div>
  )
}

const panel = {
  position: 'absolute', top: 12, left: 12, background: '#fff', padding: 14, borderRadius: 10,
  width: 330, maxWidth: 'calc(100vw - 48px)', maxHeight: 'calc(100vh - 48px)', overflowY: 'auto',
  boxShadow: '0 2px 10px rgba(0,0,0,.12)',
}
const overlay = {
  position: 'absolute', inset: 0, background: 'rgba(20,30,25,.45)', display: 'flex',
  alignItems: 'center', justifyContent: 'center', padding: 16,
}
const card = {
  background: '#fff', borderRadius: 12, padding: 22, maxWidth: '100%', maxHeight: 'calc(100vh - 32px)',
  overflowY: 'auto', boxShadow: '0 8px 30px rgba(0,0,0,.25)',
}
const grid = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 6 }
const btn = { padding: '6px 8px', borderRadius: 6, border: '1px solid #bbb', background: '#f7f7f7', cursor: 'pointer' }
const btnPrimary = { padding: '10px 14px', borderRadius: 8, border: 'none', background: '#1f6f4a', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }
const msg = { marginTop: 8, padding: '6px 8px', background: '#f1f4f8', borderRadius: 6, fontSize: 13 }
const disabledBtn = { opacity: 0.5, cursor: 'wait' }
const successBox = { marginTop: 12, padding: 12, borderRadius: 8, background: '#eaf6ef', color: '#1f6f4a', fontSize: 13 }
const actionBadge = { padding: '4px 7px', borderRadius: 5, background: '#eaf6ef' }
const progressTrack = { height: 4, background: '#dce6e0', borderRadius: 3, overflow: 'hidden', marginTop: 8 }
const progressBar = { height: '100%', background: '#2e9365', width: 0 }
const typeGrid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }
const typeBtn = { textAlign: 'left', padding: '12px 12px', borderRadius: 10, border: '1px solid #cfd8d3', background: '#f6f9f7', cursor: 'pointer' }
const sceneBox = { marginTop: 12, padding: '22px 14px', borderRadius: 8, background: '#1d2622', color: '#f2f5f3', textAlign: 'center' }
const questionBox = { marginTop: 14, padding: 12, borderRadius: 8, background: '#fff6e0', color: '#5a4300', fontSize: 14 }
const th = { borderBottom: '1px solid #ddd', padding: '4px 6px' }
const td = { borderBottom: '1px solid #f0f0f0', padding: '4px 6px' }
