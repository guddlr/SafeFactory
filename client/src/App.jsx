import ConveyorLine from './ConveyorLine.jsx'
import Housekeeping from './Housekeeping.jsx'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import FreeControls from './FreeControls.jsx'
import { CameraStart, Factory, MapObject, Zones } from './Scene3D.jsx'
import { ACTIONS, POINTS_PER_SCENARIO, PASS_SCORE, applyFix, finalResult, isFixed, judge, scenarioScore } from './exam.js'
import { ACTION_DURATION_MS } from './actionMotion.js'
import WorkshopLighting from './WorkshopLighting.jsx'
import { ACESFilmicToneMapping } from 'three'

// 상황 10개 (shared/scenarios/s01~s10.json, tools/maps/build_scenarios.py 로 생성)
// 맵마다 문제 1개 → 해결하면 해설 → 다음 맵 → 10개 끝나면 최종 결과. 규칙: docs/game-design.md
const SCENARIOS = Object.values(import.meta.glob('../../shared/scenarios/*.json', { eager: true, import: 'default' }))
  .sort((a, b) => a.order - b.order)

// 개발용: ?s=3 이면 3번째 상황부터 바로 시작
const START_AT = Math.max(0, Math.min(SCENARIOS.length - 1, (Number(new URLSearchParams(location.search).get('s')) || 1) - 1))
const DEV_SKIP_INTRO = new URLSearchParams(location.search).has('s')
// 개발용: ?cam=x,y,z,tx,ty,tz 면 맵의 시작 카메라 대신 그 위치에서 그 지점을 봄
const CAM_OVERRIDE = (() => {
  const v = new URLSearchParams(location.search).get('cam')?.split(',').map(Number)
  return v?.length === 6 && v.every(Number.isFinite) ? { pos: v.slice(0, 3), target: v.slice(3) } : null
})()

const ACTION_LABEL = Object.fromEntries(ACTIONS.map((a) => [a.id, a.label]))
const MSG = {
  ok: (a) => `${ACTION_LABEL[a]} 완료`,
  neutral: '작업자를 잠시 멈추게 했습니다. 하지만 위험의 원인은 그대로입니다.',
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
    selected: null, // 'hazard' | 'p0'...
    pending: null,
    completedAt: null,
    startedAt: Date.now(),
  }
}

// 개발 모드: document 에 'safebuild:dump' 이벤트 → <body data-r3f> 에 카메라·클릭 대상 정보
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

function MapScene({ sc, round, setSelected, motionEnabled, detailed }) {
  const [hovered, setHovered] = useState(null)
  const objects = useMemo(() => [
    { key: 'hazard', spec: sc.hazard },
    ...sc.props.map((p, i) => ({ key: `p${i}`, spec: p })),
  ], [sc])
  return (
    <>
      <Factory detailed={detailed} />
      <Zones zones={sc.zones} />
      {sc.hazard.conveyorLine && <ConveyorLine key={sc.id} scenario={sc}/>}
      {sc.housekeeping && <Housekeeping key={sc.id} config={sc.housekeeping} detailed={detailed}/>}
      {objects.map(({ key, spec }) => {
        const nodes = key === 'hazard' ? round.nodes : spec.nodes
        const ring = key === 'hazard' && round.completedAt ? '#42b883' : round.selected === key ? '#f5c518' : round.marked[key] ? '#8fa3b8' : null
        return (
          <MapObject
            key={key}
            spec={spec}
            nodes={nodes}
            animate={key === 'hazard' && motionEnabled}
            detailed={detailed}
            ring={ring}
            showLabel={hovered === key || round.selected === key}
            onSelect={() => setSelected(key)}
            onHover={(on) => setHovered((h) => (on ? key : h === key ? null : h))}
          />
        )
      })}
      <CameraStart pos={(CAM_OVERRIDE ?? sc.camera).pos} target={(CAM_OVERRIDE ?? sc.camera).target} />
    </>
  )
}

export default function App() {
  const [phase, setPhase] = useState(DEV_SKIP_INTRO ? 'play' : 'intro') // intro | play | solved | done
  const [idx, setIdx] = useState(START_AT)
  const [round, setRound] = useState(() => newRound(SCENARIOS[START_AT]))
  const [results, setResults] = useState([])
  const [motionEnabled, setMotionEnabled] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [detailed, setDetailed] = useState(() => new URLSearchParams(location.search).get('graphics') !== 'basic')
  const actionTimer = useRef(null)
  const busy = useRef(false)
  const submitted = useRef(false)
  useEffect(() => () => clearTimeout(actionTimer.current), [])
  const sc = SCENARIOS[idx]
  const lastResult = results[results.length - 1]

  const setSelected = (key) => phase === 'play' && !busy.current && setRound((r) => ({ ...r, selected: key }))

  const finish = (solved, r) => {
    if (submitted.current || busy.current) return
    submitted.current = true
    const res = {
      id: sc.id, title: sc.title, sif: sc.hazard.sif, solved,
      penalties: r.penalties, score: scenarioScore(r.penalties, solved),
      seconds: Math.round(((r.completedAt ?? Date.now()) - r.startedAt) / 1000), log: r.log,
    }
    setResults((rs) => [...rs, res])
    setPhase('solved')
  }

  const act = (actionId) => {
    if (phase !== 'play' || busy.current || submitted.current || round.completedAt || !round.selected) return
    const key = round.selected
    const target = key === 'hazard' ? { kind: 'hazard' } : { kind: 'prop' }
    const { result, penalty, fix } = judge(target, actionId, sc.hazard, round.nodes)
    const next = {
      ...round,
      penalties: round.penalties + penalty,
      log: [...round.log, { t: Date.now(), target: key, action: actionId, result, penalty }],
      message: typeof MSG[result] === 'function' ? MSG[result](actionId) : MSG[result],
      marked: result === 'marked' ? { ...round.marked, [key]: true } : round.marked,
    }
    if (fix) {
      next.nodes = applyFix(round.nodes, fix)
      if (motionEnabled) {
        busy.current = true
        next.pending = actionId
        next.message = `${ACTION_LABEL[actionId]} 조치를 적용하고 있습니다…`
        actionTimer.current = setTimeout(() => {
          busy.current = false
          setRound((r) => ({
            ...r, pending: null,
            message: MSG.ok(actionId),
            completedAt: isFixed(sc.hazard, r.nodes) ? Date.now() : null,
          }))
        }, ACTION_DURATION_MS)
      } else if (isFixed(sc.hazard, next.nodes)) next.completedAt = Date.now()
    }
    setRound(next)
  }

  const skip = () => { if (!round.completedAt) finish(false, round) }

  const goNext = () => {
    if (idx + 1 >= SCENARIOS.length) { setPhase('done'); return }
    setIdx(idx + 1)
    submitted.current = false
    setRound(newRound(SCENARIOS[idx + 1]))
    setPhase('play')
  }

  const restart = () => {
    clearTimeout(actionTimer.current); busy.current = false; submitted.current = false
    setResults([]); setIdx(0); setRound(newRound(SCENARIOS[0])); setPhase('play')
  }

  const totalSoFar = results.reduce((s, r) => s + r.score, 0)
  const selSpec = round.selected === 'hazard' ? sc.hazard : round.selected ? sc.props[+round.selected.slice(1)] : null

  return (
    <>
      <Canvas shadows dpr={[1, 1.5]} gl={{ antialias: true, toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1 }} camera={{ position: sc.camera.pos, fov: 60 }} onPointerMissed={() => setSelected(null)}>
        <color attach="background" args={['#dfe4e0']} />
        {detailed ? <WorkshopLighting /> : <>
          <hemisphereLight args={['#eef1ec', '#3d7a5a', 0.7]} />
          <directionalLight position={[8, 14, 10]} intensity={0.5} castShadow shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={22} shadow-camera-bottom={-22} />
        </>}
        <Suspense fallback={null}>
          <MapScene key={sc.id} sc={sc} round={round} setSelected={setSelected} motionEnabled={motionEnabled} detailed={detailed} />
        </Suspense>
        <DevExpose />
        <FreeControls target={sc.camera.target} />
      </Canvas>

      {phase === 'intro' && (
        <div style={overlay}>
          <div style={{ ...card, width: 520 }}>
            <div style={{ fontSize: 26, fontWeight: 800 }}>SafeBuild 안전교육 이수 시험</div>
            <p style={{ lineHeight: 1.6 }}>
              공장의 여러 구역 <b>{SCENARIOS.length}곳</b>을 차례로 점검합니다. 구역마다 <b>위험한 곳이 1곳</b> 숨어 있습니다.
              찾아서 올바른 조치를 하면 다음 구역으로 넘어갑니다.
            </p>
            <ul style={{ lineHeight: 1.7, paddingLeft: 18, margin: 0 }}>
              <li>구역당 {POINTS_PER_SCENARIO}점, 잘못된 조치 1번마다 <b>-1점</b></li>
              <li>정상인 물체는 '위험 아님'으로 표시해도 감점이 없습니다</li>
              <li>통과: {PASS_SCORE}점 이상 + 사망사고급 위험 구역에서 0점이 없을 것</li>
              <li>이동: WASD·방향키 (Shift 빠르게) · 드래그 둘러보기 · 오른쪽 드래그 이동 · 휠 다가가기</li>
            </ul>
            <button style={{ ...btnPrimary, marginTop: 16, width: '100%' }} onClick={() => { setRound(newRound(sc)); setPhase('play') }}>시작하기</button>
          </div>
        </div>
      )}

      {phase === 'play' && (
        <div style={panel}>
          <div style={{ fontSize: 12, color: '#666' }}>상황 {idx + 1} / {SCENARIOS.length} · 누적 {totalSoFar}점</div>
          <div style={{ fontSize: 18, fontWeight: 800, marginTop: 2 }}>{sc.title}</div>
          <div style={{ fontSize: 13, color: '#444', marginTop: 4 }}>{sc.briefing}</div>
          <div style={{ marginTop: 6, fontSize: 13 }}>
            이 구역 점수 <b>{scenarioScore(round.penalties, true)}</b> / {POINTS_PER_SCENARIO}
            {round.penalties > 0 && <span style={{ color: '#c0392b' }}> (감점 -{round.penalties})</span>}
          </div>
          {round.completedAt ? (
            <div style={successBox}>
              <b>✓ 안전 조치 완료</b>
              <div style={{ marginTop: 5, lineHeight: 1.6 }}>변경된 현장을 둘러본 뒤 해설을 확인하세요.</div>
              <button style={{ ...btnPrimary, marginTop: 10, width: '100%' }} onClick={() => finish(true, round)}>해설 보기 →</button>
            </div>
          ) : selSpec ? (
            <div style={{ marginTop: 10 }}>
              <b>{selSpec.name}</b>
              <div style={grid}>
                {ACTIONS.map((a) => <button key={a.id} disabled={!!round.pending} style={{ ...btn, ...(round.pending ? disabledBtn : {}) }} onClick={() => act(a.id)}>{a.label}</button>)}
              </div>
            </div>
          ) : (
            <div style={{ marginTop: 10, color: '#888', fontSize: 13 }}>물체를 클릭해서 조치를 고르세요.</div>
          )}
          {round.message && <div role="status" aria-live="polite" style={msg}>
            {round.message}
            {round.pending && <div style={progressTrack}><div key={round.log.length} style={{ ...progressBar, animation: `action-progress ${ACTION_DURATION_MS}ms linear forwards` }} /></div>}
          </div>}
          {round.log.some((l) => l.result === 'ok') && (
            <div style={{ marginTop: 10, fontSize: 12, color: '#34634f' }}>
              <b>완료한 조치</b>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 5 }}>
                {round.log.filter((l) => l.result === 'ok').map((l, i, actions) => (
                  <span key={i} style={actionBadge}>{round.pending && i === actions.length - 1 ? '…' : '✓'} {ACTION_LABEL[l.action]}</span>
                ))}
              </div>
            </div>
          )}
          <div style={{ fontSize: 11, color: '#999', marginTop: 8 }}>
            WASD·방향키 이동 (Shift 빠르게, Q/E 아래·위) · 드래그 둘러보기 · 오른쪽 드래그 이동 · 휠 다가가기
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 10, fontSize: 12, color: '#555' }}>
            <input type="checkbox" checked={motionEnabled} disabled={!!round.pending} onChange={(e) => setMotionEnabled(e.target.checked)} />조치 애니메이션
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 6, fontSize: 12, color: '#555' }}>
            <input type="checkbox" checked={detailed} disabled={!!round.pending} onChange={(e) => setDetailed(e.target.checked)} />고품질 그래픽
          </label>
          {!round.completedAt && <button disabled={!!round.pending} style={{ ...btn, marginTop: 8, fontSize: 12, ...(round.pending ? disabledBtn : {}) }} onClick={skip}>이 구역 포기 (0점)</button>}
        </div>
      )}

      {phase === 'solved' && lastResult && (
        <div style={overlay}>
          <div style={{ ...card, width: 560 }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: lastResult.solved ? '#2e7d4f' : '#c0392b' }}>
              {lastResult.solved ? '해결했습니다' : '포기한 구역'} · {lastResult.score} / {POINTS_PER_SCENARIO}점
            </div>
            <div style={{ fontSize: 13, color: '#666' }}>
              {sc.title} · 감점 {lastResult.penalties} · {lastResult.seconds}초
            </div>
            <Section title="위험 상황">
              {sc.explain.unsafe} <span style={{ color: '#888' }}>({sc.explain.type}{sc.explain.sif ? ' · 사망사고급' : ''})</span>
            </Section>
            <Section title="올바른 조치">{sc.explain.fix}</Section>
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
            {sc.explain.case && (
              <Section title="실제 사고사례 (안전보건공단 국내재해사례)">
                <b>{sc.explain.case.title}</b>
                <div style={{ fontSize: 12, color: '#555' }}>{sc.explain.case.summary}</div>
                {sc.explain.case.relevance && <p style={{ fontSize: 12, color: '#666' }}>{sc.explain.case.relevance}</p>}
              </Section>
            )}
            <button style={{ ...btnPrimary, marginTop: 14, width: '100%' }} onClick={goNext}>
              {idx + 1 >= SCENARIOS.length ? '최종 결과 보기' : `다음 구역 → ${SCENARIOS[idx + 1].title}`}
            </button>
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
const th = { borderBottom: '1px solid #ddd', padding: '4px 6px' }
const td = { borderBottom: '1px solid #f0f0f0', padding: '4px 6px' }
