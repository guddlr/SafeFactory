import { useEffect, useRef, useState } from 'react'
import { interactionFor, stageText, ITEMS, SUPPLY_NAME, josa } from './interactions.js'
import { thinnerTask, THINNER_ITEM } from './thinnerTask.js'
import { itemIconUrl } from './SupplyCart.jsx'

// 물건 그림: 보관함·핫바와 같은 3D 모형 이미지 (아직 못 찍었으면 이모티콘)
export const ItemPic = ({ name, size = 22 }) => itemIconUrl(name)
  ? <img className="item-pic" src={itemIconUrl(name)} alt="" width={size} height={size} />
  : <span>{ITEMS[name]?.icon ?? '📦'}</span>

// 조작 표시를 클릭하면 대상을 크게 보여 주고, 플레이어가 직접 조작한다 (예/아니오 대신).
// 단계(stages)를 모두 끝내면 onDone() → App 의 act() 로 실제 조치가 적용된다.
const W = 640, H = 360

function svgPoint(svg, e) {
  const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY
  return p.matrixTransform(svg.getScreenCTM().inverse())
}

// 끌어다 놓기 (클릭 → 자리 클릭도 지원)
function useDrag(svg, start, onDrop) {
  const [pos, setPos] = useState(start), [drag, setDrag] = useState(false), moved = useRef(false)
  const down = e => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); moved.current = false; setDrag(true) }
  const move = e => { if (!drag) return; moved.current = true; const p = svgPoint(svg.current, e); setPos([p.x, p.y]) }
  const up = e => { if (!drag) return; setDrag(false); const p = svgPoint(svg.current, e); if (moved.current && !onDrop(p.x, p.y)) setPos(start) }
  return { pos, setPos, drag, picked: !moved.current && drag, handlers: { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } }
}

const ItemCard = ({ name, x, y, scale = 1, ...rest }) => <g transform={`translate(${x} ${y}) scale(${scale})`} style={{ cursor: 'grab' }} {...rest}>
  <rect x={-62} y={-30} width={124} height={60} rx={10} fill="#fffdf4" stroke="#c98a22" strokeWidth={3} />
  {itemIconUrl(name)
    ? <image href={itemIconUrl(name)} x={-60} y={-27} width={54} height={54} style={{ pointerEvents: 'none' }} />
    : <text x={-36} y={9} fontSize={26} textAnchor="middle">{ITEMS[name]?.icon ?? '📦'}</text>}
  <text x={16} y={7} fontSize={14} fontWeight={700} textAnchor="middle" fill="#3b2c10">{name.length > 6 ? name.slice(0, 6) + '…' : name}</text>
</g>

function Press({ s, done }) {
  const [on, setOn] = useState(false)
  const hit = () => { if (on) return; setOn(true); setTimeout(done, 600) }
  return <g>
    <rect x={200} y={50} width={240} height={260} rx={18} fill={s.door ? '#b9c2c9' : '#d9dde0'} stroke="#7d868c" strokeWidth={4} />
    {s.door ? <>
      <rect x={on ? 214 : 214} y={64} width={on ? 212 : 70} height={232} rx={6} fill="#8f9aa3" stroke="#59636a" strokeWidth={3} style={{ transition: 'width .4s' }} />
      <text x={320} y={34} fontSize={16} textAnchor="middle" fill="#fff">{on ? '문이 닫혔습니다' : '분전함 문이 열려 있습니다'}</text>
    </> : <>
      <circle cx={320} cy={95} r={12} fill={on ? '#555' : '#3ddc6b'} /><text x={345} y={100} fontSize={14} fill="#333">운전</text>
      <circle cx={260} cy={95} r={12} fill={on ? '#ff3b30' : '#555'} /><text x={210} y={100} fontSize={14} fill="#333">정지</text>
    </>}
    <g onClick={hit} style={{ cursor: 'pointer' }} role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') hit() }}>
      <circle cx={320} cy={205} r={78} fill="#ffd54a" stroke="#9c7a12" strokeWidth={4} />
      <circle cx={320} cy={on ? 210 : 200} r={56} fill={s.door ? '#4a7fb5' : '#d32f2f'} stroke="#7a1414" strokeWidth={on ? 2 : 8} style={{ transition: 'all .15s' }} />
      <text x={320} y={(on ? 216 : 206)} fontSize={s.button.length > 5 ? 14 : 20} fontWeight={800} textAnchor="middle" fill="#fff">{s.button}</text>
    </g>
  </g>
}

function Lever({ svg, done }) {
  const TOP = 110, BOT = 250
  const [y, setY] = useState(TOP), [drag, setDrag] = useState(false), finished = useRef(false), moved = useRef(false)
  const finish = () => { if (finished.current) return; finished.current = true; setY(BOT); setTimeout(done, 500) }
  return <g>
    <rect x={210} y={40} width={220} height={290} rx={14} fill="#e4e6e3" stroke="#6b7370" strokeWidth={4} />
    <text x={320} y={70} fontSize={16} fontWeight={700} textAnchor="middle" fill="#2d3a33">차단기</text>
    <rect x={302} y={TOP - 10} width={36} height={BOT - TOP + 20} rx={8} fill="#3c4542" />
    <text x={360} y={TOP + 6} fontSize={18} fontWeight={800} fill="#c62828">ON</text>
    <text x={360} y={BOT + 6} fontSize={18} fontWeight={800} fill="#2e7d32">OFF</text>
    <g style={{ cursor: drag ? 'grabbing' : 'grab' }}
      onPointerDown={e => { e.currentTarget.setPointerCapture?.(e.pointerId); setDrag(true); moved.current = false }}
      onPointerMove={e => { if (!drag || finished.current) return; moved.current = true; const p = svgPoint(svg.current, e); const ny = Math.max(TOP, Math.min(BOT, p.y)); setY(ny); if (ny >= BOT - 12) finish() }}
      onPointerUp={() => { setDrag(false); if (!moved.current) finish(); else if (!finished.current) setY(TOP) }}>
      <rect x={282} y={y - 22} width={76} height={44} rx={10} fill="#1d1f1e" stroke="#000" strokeWidth={2} />
      <text x={320} y={y + 6} fontSize={14} fill="#fff" textAnchor="middle">↓ 내리기</text>
    </g>
  </g>
}

function Turn({ s, svg, done }) {
  const dir = s.dir ?? 1, NEED = Math.PI * 4
  const [sum, setSum] = useState(0), last = useRef(null), finished = useRef(false)
  const add = d => setSum(v => {
    const n = Math.max(0, v + d * dir)
    if (n >= NEED && !finished.current) { finished.current = true; setTimeout(done, 500) }
    return Math.min(n, NEED)
  })
  const ang = e => { const p = svgPoint(svg.current, e); return Math.atan2(p.y - 180, p.x - 320) }
  const t = sum / NEED
  return <g onWheel={e => add(Math.sign(e.deltaY) * 0.5)}>
    <rect x={160} y={300} width={320} height={14} rx={7} fill="#d0d6d3" /><rect x={160} y={300} width={320 * t} height={14} rx={7} fill="#2e9c62" />
    <text x={160} y={336} fontSize={14} fill="#eee">{dir === 1 ? '열림' : '닫힘'}</text><text x={480} y={336} fontSize={14} fill="#eee" textAnchor="end">{dir === 1 ? '닫힘' : '열림'}</text>
    <g transform={`rotate(${(sum * dir * 180) / Math.PI} 320 160)`} style={{ cursor: 'grab' }}
      onPointerDown={e => { e.currentTarget.setPointerCapture?.(e.pointerId); last.current = ang(e) }}
      onPointerMove={e => { if (last.current == null) return; const a = ang(e); let d = a - last.current; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; last.current = a; add(d) }}
      onPointerUp={() => { last.current = null }}>
      <circle cx={320} cy={160} r={118} fill="transparent" />
      <circle cx={320} cy={160} r={110} fill="none" stroke="#c62828" strokeWidth={20} />
      {[0, 60, 120].map(a => <rect key={a} x={312} y={56} width={16} height={208} rx={6} fill="#b71c1c" transform={`rotate(${a} 320 160)`} />)}
      <circle cx={320} cy={160} r={26} fill="#7f1010" />
      <circle cx={320} cy={58} r={12} fill="#ffcc80" />
    </g>
    <text x={500} y={100} fontSize={34} fill="#ffcc80">{dir === 1 ? '↻' : '↺'}</text>
  </g>
}

function Place({ s, spec, svg, done }) {
  const slot = { x: 400, y: 150, w: 190, h: 120 }
  const inSlot = (x, y) => x > slot.x - 20 && x < slot.x + slot.w + 20 && y > slot.y - 20 && y < slot.y + slot.h + 20
  const [placed, setPlaced] = useState(false), [picked, setPicked] = useState(false)
  const put = () => { setPlaced(true); setTimeout(done, 550) }
  const d = useDrag(svg, [130, 270], (x, y) => { if (inSlot(x, y)) { put(); return true } return false })
  return <g>
    <rect x={20} y={215} width={220} height={110} rx={12} fill="#00000040" stroke="#ffffff50" strokeDasharray="4 4" />
    <text x={130} y={236} fontSize={13} fill="#fff" textAnchor="middle">손에 든 물건</text>
    <g onClick={() => { if (picked && !placed) put() }} style={{ cursor: picked ? 'pointer' : 'default' }}>
      <rect x={slot.x} y={slot.y} width={slot.w} height={slot.h} rx={10} fill={placed ? '#2e9c6240' : picked ? '#ffd54a30' : '#ffffff18'} stroke={placed ? '#2e9c62' : '#ffd54a'} strokeWidth={3} strokeDasharray={placed ? '' : '10 7'} />
      <text x={slot.x + slot.w / 2} y={slot.y - 12} fontSize={15} fill="#ffd54a" textAnchor="middle">{s.slot ?? `${spec.item} 놓을 자리`}</text>
    </g>
    {!placed && <ItemCard name={spec.item} x={d.pos[0]} y={d.pos[1]} {...d.handlers}
      onClick={() => setPicked(p => !p)} style={{ cursor: 'grab', filter: picked ? 'drop-shadow(0 0 8px #ffd54a)' : '' }} />}
    {placed && <ItemCard name={spec.item} x={slot.x + slot.w / 2} y={slot.y + slot.h / 2} />}
  </g>
}

function Snap({ done }) {
  const [shut, setShut] = useState(false)
  const hit = () => { if (shut) return; setShut(true); setTimeout(done, 600) }
  return <g onClick={hit} style={{ cursor: 'pointer' }} role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') hit() }}>
    <rect x={180} y={60} width={280} height={60} rx={8} fill="#7d868c" /><text x={320} y={98} fontSize={16} fill="#fff" textAnchor="middle">걸쇠</text>
    <path d={shut ? 'M280 200 V120 a40 40 0 0 1 80 0 V200' : 'M280 200 V105 a40 40 0 0 1 80 0 V140'} fill="none" stroke="#b0b6ba" strokeWidth={16} style={{ transition: 'd .2s' }} />
    <rect x={250} y={190} width={140} height={120} rx={16} fill="#d33c2c" stroke="#7a1414" strokeWidth={4} />
    <circle cx={320} cy={240} r={12} fill="#3a0d0d" /><rect x={316} y={240} width={8} height={30} fill="#3a0d0d" />
    <text x={320} y={340} fontSize={16} fill={shut ? '#7ee2a8' : '#fff'} textAnchor="middle">{shut ? '딸깍! 잠겼습니다' : '자물쇠를 클릭해 채우기'}</text>
  </g>
}

function Bolts({ s, spec, loosen, done }) {
  const n = s.n, pts = n === 2 ? [[200, 180], [440, 180]] : [[190, 95], [450, 95], [190, 265], [450, 265]]
  const [turned, setTurned] = useState([]), [gone, setGone] = useState(false)
  const hit = i => {
    if (turned.includes(i)) return
    const t = [...turned, i]; setTurned(t)
    if (t.length === n) { if (loosen) setTimeout(() => setGone(true), 250); setTimeout(done, loosen ? 900 : 600) }
  }
  const name = loosen ? s.old : spec.item
  return <g>
    <g style={{ transition: 'transform .6s, opacity .6s', transform: gone ? 'translate(0px,260px)' : '', opacity: gone ? 0 : 1 }}>
      <rect x={150} y={60} width={340} height={240} rx={14} fill={loosen ? '#7b6a5a' : ITEMS[name]?.color ?? '#999'} stroke="#333" strokeWidth={4} opacity={.92} />
      <text x={320} y={188} fontSize={22} fontWeight={800} fill="#fff" textAnchor="middle" stroke="#0006" strokeWidth={.6}>{loosen ? `기존 ${name}` : name}</text>
    </g>
    {pts.map(([x, y], i) => !(loosen && gone) && <g key={i} onClick={() => hit(i)} style={{ cursor: 'pointer' }} role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') hit(i) }}>
      <circle cx={x} cy={y} r={30} fill="#00000001" />
      <circle cx={x} cy={y} r={20} fill={turned.includes(i) ? (loosen ? '#9e9e9e' : '#43a047') : '#cfd8dc'} stroke="#37474f" strokeWidth={4} />
      <g transform={`rotate(${turned.includes(i) ? (loosen ? -270 : 270) : 0} ${x} ${y})`} style={{ transition: 'transform .35s' }}>
        <rect x={x - 3} y={y - 14} width={6} height={28} fill="#37474f" />
      </g>
      {!turned.includes(i) && <circle cx={x} cy={y} r={27} fill="none" stroke="#ffd54a" strokeWidth={3} strokeDasharray="5 5" />}
    </g>)}
  </g>
}

function Scrub({ svg, trace, done }) {
  const cells = useRef(trace
    ? Array.from({ length: 26 }, (_, i) => [70 + i * 19.5, 270 - i * 6.5])
    : Array.from({ length: 70 }, (_, i) => [140 + (i % 10) * 40 + (Math.floor(i / 10) % 2) * 14, 90 + Math.floor(i / 10) * 32]).filter(([x, y]) => ((x - 330) / 230) ** 2 + ((y - 186) / 115) ** 2 < 1))
  const [gone, setGone] = useState(() => new Set()), [down, setDown] = useState(false), [cur, setCur] = useState(null), finished = useRef(false)
  const rub = e => {
    const p = svgPoint(svg.current, e); setCur([p.x, p.y])
    if (!down) return
    setGone(g => {
      const n = new Set(g); cells.current.forEach(([x, y], i) => { if (Math.hypot(x - p.x, y - p.y) < (trace ? 30 : 42)) n.add(i) })
      if (n.size >= cells.current.length * (trace ? 0.9 : 0.93) && !finished.current) { finished.current = true; setTimeout(done, 500) }
      return n
    })
  }
  const pct = Math.round((gone.size / cells.current.length) * 100)
  return <g onPointerDown={e => { e.currentTarget.setPointerCapture?.(e.pointerId); setDown(true) }} onPointerUp={() => setDown(false)} onPointerMove={rub} onPointerLeave={() => setCur(null)} style={{ cursor: 'none' }}>
    <rect x={0} y={0} width={W} height={H} fill={trace ? '#6d6f6c' : '#8a8f8c'} />
    {trace && <path d="M70 270 L558 107" stroke="#f5c400" strokeWidth={4} strokeDasharray="12 10" fill="none" />}
    {cells.current.map(([x, y], i) => trace
      ? (gone.has(i) && <rect key={i} x={x - 11} y={y - 11} width={24} height={22} fill="#f5c400" transform={`rotate(-18 ${x} ${y})`} />)
      : <circle key={i} cx={x} cy={y} r={30} fill="#4aa3e8" opacity={gone.has(i) ? 0 : 0.55} style={{ transition: 'opacity .3s' }} />)}
    {cur && <text x={cur[0]} y={cur[1]} fontSize={44} textAnchor="middle" dominantBaseline="middle" style={{ pointerEvents: 'none' }}>{trace ? '🟨' : '🧽'}</text>}
    <text x={W - 20} y={30} fontSize={16} fill="#fff" textAnchor="end">{trace ? '구획선' : '닦은 정도'} {pct}%</text>
  </g>
}

function DragThing({ svg, start, label, zone, onIn }) {
  const [inZone, setIn] = useState(false)
  const d = useDrag(svg, start, (x, y) => { if (x > zone.x && x < zone.x + zone.w && y > zone.y && y < zone.y + zone.h) { setIn(true); onIn(); d.setPos([x, y]); return true } return false })
  if (inZone) return <g transform={`translate(${d.pos[0]} ${d.pos[1]})`} opacity={.85}><rect x={-34} y={-30} width={68} height={60} rx={8} fill="#8d6e63" /><text y={6} fontSize={13} fill="#fff" textAnchor="middle">✓</text></g>
  return <g transform={`translate(${d.pos[0]} ${d.pos[1]})`} style={{ cursor: 'grab' }} {...d.handlers}>
    <rect x={-40} y={-34} width={80} height={68} rx={8} fill={label.includes('신너') ? '#e53935' : label.includes('상자') ? '#c49a6c' : '#607d8b'} stroke="#222" strokeWidth={3} />
    <text y={5} fontSize={13} fontWeight={700} fill="#fff" textAnchor="middle">{label}</text>
  </g>
}
function Drag({ s, svg, done }) {
  const zone = { x: 420, y: 90, w: 190, h: 190 }, count = useRef(0)
  const onIn = () => { count.current++; if (count.current === s.things.length) setTimeout(done, 500) }
  return <g>
    <rect x={zone.x} y={zone.y} width={zone.w} height={zone.h} rx={14} fill="#2e9c6230" stroke="#2e9c62" strokeWidth={3} strokeDasharray="10 7" />
    <text x={zone.x + zone.w / 2} y={zone.y - 12} fontSize={15} fill="#9fe3bd" textAnchor="middle">{s.zone}</text>
    {s.things.map((t, i) => <DragThing key={i} svg={svg} label={t} zone={zone} onIn={onIn} start={[110 + (i % 2) * 110, 120 + i * 70 - (i % 2) * 20]} />)}
  </g>
}

function Hold({ s, done }) {
  const [p, setP] = useState(0), timer = useRef(null), finished = useRef(false)
  const start = () => { clearInterval(timer.current); timer.current = setInterval(() => setP(v => { const n = Math.min(1, v + 0.02); if (n >= 1 && !finished.current) { finished.current = true; clearInterval(timer.current); setTimeout(done, 400) } return n }), 50) }
  const stop = () => clearInterval(timer.current)
  useEffect(() => stop, [])
  return <g>
    <rect x={140} y={60} width={360} height={36} rx={18} fill="#2b3430" /><rect x={140} y={60} width={360 * p} height={36} rx={18} fill="#36b37e" />
    <text x={320} y={84} fontSize={15} fill="#fff" textAnchor="middle">{Math.round(p * 100)}%</text>
    <g onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} style={{ cursor: 'pointer' }}>
      <circle cx={320} cy={220} r={86} fill="#ffd54a" stroke="#9c7a12" strokeWidth={4} />
      <circle cx={320} cy={220} r={64} fill="#1e88e5" />
      <text x={320} y={226} fontSize={s.button.length > 4 ? 15 : 20} fontWeight={800} fill="#fff" textAnchor="middle">{s.button}</text>
    </g>
    <text x={320} y={340} fontSize={14} fill="#ddd" textAnchor="middle">누르고 있는 동안만 진행됩니다</text>
  </g>
}

function Measure({ s, spec, svg, done }) {
  const pt = [450, 170]
  const [reading, setReading] = useState(null)
  const d = useDrag(svg, [130, 270], (x, y) => {
    if (Math.hypot(x - pt[0], y - pt[1]) > 70) return false
    d.setPos([pt[0] - 70, pt[1] + 60]); setReading('측정 중…'); setTimeout(() => setReading(s.ok), 1300); setTimeout(done, 2300); return true
  })
  return <g>
    <circle cx={pt[0]} cy={pt[1]} r={56} fill="#00000040" stroke="#ffd54a" strokeWidth={3} strokeDasharray="8 6" />
    <circle cx={pt[0]} cy={pt[1]} r={14} fill="#111" />
    <text x={pt[0]} y={pt[1] - 70} fontSize={15} fill="#ffd54a" textAnchor="middle">{s.point}</text>
    {reading && <g><rect x={150} y={40} width={250} height={56} rx={8} fill="#102018" stroke="#36b37e" strokeWidth={2} /><text x={275} y={75} fontSize={18} fontWeight={700} fill="#8ef0b9" textAnchor="middle">{reading}</text></g>}
    <ItemCard name={spec.item} x={d.pos[0]} y={d.pos[1]} {...(reading ? {} : d.handlers)} />
  </g>
}

function Check({ s, done }) {
  const [rows, setRows] = useState([]), [signed, setSigned] = useState(false)
  const all = rows.length === s.rows.length
  return <g>
    <rect x={150} y={20} width={340} height={320} rx={6} fill="#fffdf6" stroke="#b9a77a" strokeWidth={3} />
    <text x={320} y={52} fontSize={18} fontWeight={800} textAnchor="middle" fill="#3b3020">작업허가서</text>
    {s.rows.map((r, i) => <g key={r} onClick={() => setRows(v => v.includes(i) ? v : [...v, i])} style={{ cursor: 'pointer' }}>
      <rect x={175} y={80 + i * 52} width={26} height={26} rx={4} fill="#fff" stroke="#555" strokeWidth={2} />
      {rows.includes(i) && <path d={`M180 ${93 + i * 52} l7 8 l12 -16`} stroke="#2e7d32" strokeWidth={4} fill="none" />}
      <text x={212} y={99 + i * 52} fontSize={15} fill="#333">{r}</text>
    </g>)}
    <g onClick={() => { if (!all || signed) return; setSigned(true); setTimeout(done, 700) }} style={{ cursor: all ? 'pointer' : 'not-allowed' }} opacity={all ? 1 : .45}>
      <rect x={175} y={250} width={290} height={64} rx={6} fill={all ? '#fff7d6' : '#eee'} stroke="#555" strokeDasharray="6 4" />
      <text x={190} y={272} fontSize={12} fill="#666">확인자 서명 (클릭)</text>
      {signed && <path d="M200 300 c20 -30 30 10 50 -10 s30 -20 40 5 s25 -15 60 -8" stroke="#1a237e" strokeWidth={3} fill="none" />}
    </g>
  </g>
}

export default function CloseUp({ sc, action, label, held, blocked, onDone, onClose }) {
  const spec = interactionFor(sc, action), svg = useRef()
  const [step, setStep] = useState(0), ref = useRef()
  const missing = spec.item && !held.includes(spec.item)
  const finished = step >= spec.stages.length
  useEffect(() => { ref.current?.focus() }, [])
  useEffect(() => { if (finished) { const t = setTimeout(onDone, 700); return () => clearTimeout(t) } }, [finished])
  const stage = spec.stages[step], next = () => setStep(v => v + 1)
  const storingCans = action === 'remove' && !!thinnerTask(sc)
  const cans = storingCans ? held.filter(name => name === THINNER_ITEM) : []
  const s = storingCans && stage?.t === 'drag' ? {...stage, things:cans} : stage
  const props = { s, spec, svg, done: next }
  const Stage = s && { press: Press, lever: Lever, turn: Turn, place: Place, snap: Snap, measure: Measure, hold: Hold, drag: Drag, check: Check }[s.t]
  return <div className="closeup-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <section className="closeup-card" role="dialog" aria-modal="true" aria-labelledby="closeup-title" ref={ref} tabIndex={-1}>
      <header>
        <div><small>{sc.hazard.name} · 가까이 보기</small><h3 id="closeup-title">{spec.target}</h3></div>
        <button onClick={onClose}>그만두기 · Esc</button>
      </header>
      {blocked ? <p className="closeup-note block">{blocked}</p>
        : storingCans && !cans.length ? <p className="closeup-note">현장의 신너 통을 먼저 집어 오세요.</p>
        : missing ? <div className="closeup-need">
          <span className="closeup-need-icon"><ItemPic name={spec.item} size={72} /></span>
          <div><b>{josa(spec.item, '이', '가')} 필요합니다.</b><p>지금 이 물건이 없어 조작할 수 없습니다. 현장의 노란색 <b>'{SUPPLY_NAME}'</b>에서 <b>{spec.item}</b>{josa(spec.item, '을', '를').slice(spec.item.length)} 찾아 클릭해 집어 온 뒤 다시 오세요.</p><small>어디 있는지 모르겠으면 H 키로 힌트를 보세요.</small></div>
        </div>
        : <>
          <ol className="closeup-steps">{spec.stages.map((x, i) => <li key={i} className={i < step ? 'done' : i === step ? 'now' : ''}>{i + 1}</li>)}</ol>
          <p className="closeup-note">{finished ? `✓ ${label}` : stageText(s, spec)}</p>
          <svg ref={svg} data-stage={finished ? "done" : s.t} className="closeup-stage" viewBox={`0 0 ${W} ${H}`} style={{ touchAction: 'none' }}>
            <defs><radialGradient id="cu-bg" cx="50%" cy="45%" r="70%"><stop offset="0" stopColor="#3b4a45" /><stop offset="1" stopColor="#151c1a" /></radialGradient></defs>
            <rect width={W} height={H} fill="url(#cu-bg)" />
            {finished ? <text x={W / 2} y={H / 2} fontSize={30} fontWeight={800} fill="#8ef0b9" textAnchor="middle">✓ 조치 완료</text>
              : s.t === 'bolts' || s.t === 'unbolt' ? <Bolts key={step} {...props} loosen={s.t === 'unbolt'} />
                : s.t === 'scrub' || s.t === 'trace' ? <Scrub key={step} {...props} trace={s.t === 'trace'} />
                  : Stage && <Stage key={step} {...props} />}
          </svg>
        </>}
      {/* 손에 든 물건은 화면 아래 핫바(인벤토리)로 보여 준다 */}
    </section>
  </div>
}
