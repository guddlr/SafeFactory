import { useMemo } from 'react'
import { RoundedBox } from '@react-three/drei'
import { CanvasTexture, CatmullRomCurve3, LatheGeometry, RepeatWrapping, SRGBColorSpace, TubeGeometry, Vector2, Vector3 } from 'three'
import { ITEMS } from './interactions.js'

// 안전용품 보관함·핫바 아이콘에 쓰는 실제 물품 모형.
// 실제 현장 제품 생김새를 따라 만든다: 잠금 자물쇠(나일론 몸통+긴 고리+열쇠), LOTO 꼬리표, 알루미늄 경고판,
// 무늬강판 개구부 덮개, 확장메탈 방호덮개, 접은 용접 방화포, 아연도금 타공 발판, 안전대(웨빙+D링+훅),
// 휴대용 가스 측정기(고무 보호대·LCD), 누전차단기, 송풍기, 그라인더, 대걸레(알루미늄 자루+면 술) 등.
// 바닥(y=0)에 놓이며, 크기는 interactions.js SHAPE_SIZE 와 맞춘다.

const texCache = new Map()
function canvasTex(key, draw, w = 256, h = 256, repeat = null) {
  if (texCache.has(key)) return texCache.get(key)
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4
  if (repeat) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(...repeat) }
  texCache.set(key, t); return t
}
const font = (g, size, weight = 800) => { g.font = `${weight} ${size}px system-ui,sans-serif` }

// 재질 묶음
const STEEL = { color: '#b9bec2', metalness: 0.85, roughness: 0.32 }
const GALV = { color: '#a9b0b3', metalness: 0.75, roughness: 0.45 }
const CHROME = { color: '#d8dcdf', metalness: 1, roughness: 0.15 }
const BRASS = { color: '#c9a646', metalness: 0.9, roughness: 0.3 }
const RUBBER = { color: '#1d1d1f', roughness: 0.85 }
const BLACK_PLASTIC = { color: '#262729', roughness: 0.5 }
const plastic = color => ({ color, roughness: 0.38, metalness: 0.02 })

const Box = ({ s, p = [0, 0, 0], r = [0, 0, 0], m, rad = 0, shadow = true }) => rad > 0
  ? <RoundedBox args={s} radius={rad} smoothness={3} position={p} rotation={r} castShadow={shadow} receiveShadow><meshStandardMaterial {...m} /></RoundedBox>
  : <mesh position={p} rotation={r} castShadow={shadow} receiveShadow><boxGeometry args={s} /><meshStandardMaterial {...m} /></mesh>
const Cyl = ({ r: rad, h, p = [0, 0, 0], rot = [0, 0, 0], m, seg = 20, r2 }) =>
  <mesh position={p} rotation={rot} castShadow receiveShadow><cylinderGeometry args={[r2 ?? rad, rad, h, seg]} /><meshStandardMaterial {...m} /></mesh>
const Tube = ({ pts, r, m, seg = 40, closed = false }) => {
  const geo = useMemo(() => new TubeGeometry(new CatmullRomCurve3(pts.map(p => new Vector3(...p)), closed), seg, r, 8, closed), [JSON.stringify(pts), r, closed])
  return <mesh geometry={geo} castShadow receiveShadow><meshStandardMaterial {...m} /></mesh>
}
const Torus = ({ R, r, p = [0, 0, 0], rot = [0, 0, 0], m, arc = Math.PI * 2 }) =>
  <mesh position={p} rotation={rot} castShadow><torusGeometry args={[R, r, 10, 32, arc]} /><meshStandardMaterial {...m} /></mesh>
const Decal = ({ map, s, p, r = [-Math.PI / 2, 0, 0], rough = 0.5 }) =>
  <mesh position={p} rotation={r}><planeGeometry args={s} /><meshStandardMaterial map={map} roughness={rough} transparent polygonOffset polygonOffsetFactor={-2} /></mesh>

// ── 잠금장치 ────────────────────────────────────────────────
function Padlock({ color }) {
  // LOTO 안전 자물쇠: 매끈한 나일론 몸통, 긴 스테인리스 고리, 아래에 꽂힌 황동 열쇠, 앞면 'DANGER' 라벨
  const label = canvasTex('padlock-label', (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8102e'; g.fillRect(0, 0, w, h * .34)
    g.fillStyle = '#fff'; g.textAlign = 'center'; font(g, 44, 900); g.fillText('위험', w / 2, h * .26)
    g.fillStyle = '#111'; font(g, 30); g.fillText('잠금 중', w / 2, h * .58); font(g, 22, 600); g.fillText('이름 ______', w / 2, h * .85)
  }, 200, 240)
  return <group rotation-y={0.5}>
    <group rotation-x={-Math.PI / 2} position-y={0.014}>
      <Box s={[0.045, 0.058, 0.026]} p={[0, 0, 0]} m={plastic(color)} rad={0.007} />
      <Decal map={label} s={[0.034, 0.04]} p={[0, -0.002, 0.0132]} r={[0, 0, 0]} />
      {[-0.015, 0.015].map(x => <Cyl key={x} r={0.0032} h={0.03} p={[x, 0.043, 0]} m={CHROME} seg={10} />)}
      <Torus R={0.015} r={0.0032} p={[0, 0.058, 0]} m={CHROME} arc={Math.PI} />
      {/* 열쇠: 몸통 아래 열쇠구멍에 꽂혀 있음 */}
      <Cyl r={0.0025} h={0.012} p={[0, -0.034, 0]} m={BRASS} seg={8} />
      <Box s={[0.016, 0.018, 0.002]} p={[0, -0.047, 0]} m={BRASS} rad={0.0009} />
    </group>
  </group>
}

function LotoTag({ color }) {
  // 조작 금지 꼬리표: 두꺼운 PVC 꼬리표 + 놋쇠 구멍테 + 케이블 타이, 비스듬히 놓임
  const map = useMemo(() => canvasTex(`loto-tag-${color}`, (g, w, h) => {
    g.fillStyle = '#f7f5ef'; g.fillRect(0, 0, w, h)
    g.fillStyle = '#111'; g.fillRect(0, h * .16, w, h * .2); g.fillStyle = color; g.fillRect(8, h * .17, w - 16, h * .18)
    g.fillStyle = '#fff'; g.textAlign = 'center'; font(g, 48, 900); g.fillText('위 험', w / 2, h * .31)
    g.fillStyle = '#111'; font(g, 44); g.fillText('조작 금지', w / 2, h * .5); font(g, 34, 700); g.fillText('정비 중', w / 2, h * .61)
    g.strokeStyle = '#999'; g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(30, h * (.72 + i * .08)); g.lineTo(w - 30, h * (.72 + i * .08)); g.stroke() }
    font(g, 18, 600); g.fillStyle = '#555'; g.textAlign = 'left'; g.fillText('성명', 30, h * .705); g.fillText('일시', 30, h * .785); g.fillText('부서', 30, h * .865)
  }, 200, 380), [color])
  return <group rotation-y={-0.25} position-y={0.002}>
    <Box s={[0.075, 0.0016, 0.14]} m={{ color: '#f7f5ef', roughness: 0.5 }} rad={0} />
    <Decal map={map} s={[0.075, 0.14]} p={[0, 0.0012, 0]} />
    <Torus R={0.007} r={0.0018} p={[0, 0.0016, -0.057]} rot={[Math.PI / 2, 0, 0]} m={BRASS} />
    <Tube pts={[[0, 0.002, -0.057], [0.02, 0.004, -0.08], [0.05, 0.003, -0.075], [0.07, 0.002, -0.05]]} r={0.0016} m={BLACK_PLASTIC} />
  </group>
}

function WarnPlate({ name, color }) {
  // 경고 표지판: 모서리 둥근 알루미늄 판에 인쇄된 삼각 경고 그림 + 문구, 고정 구멍 4개, 반사 코팅
  const text = name.replace(' 표지', '')
  const map = useMemo(() => canvasTex(`warn-${text}-${color}`, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h)
    g.fillStyle = '#111'; g.fillRect(10, 10, w - 20, h - 20); g.fillStyle = color; g.fillRect(18, 18, w - 36, h - 36)
    g.beginPath(); g.moveTo(w / 2, 34); g.lineTo(w / 2 + 70, 150); g.lineTo(w / 2 - 70, 150); g.closePath(); g.fillStyle = '#111'; g.fill()
    g.beginPath(); g.moveTo(w / 2, 56); g.lineTo(w / 2 + 52, 140); g.lineTo(w / 2 - 52, 140); g.closePath(); g.fillStyle = color; g.fill()
    g.fillStyle = '#111'; g.fillRect(w / 2 - 6, 78, 12, 38); g.fillRect(w / 2 - 6, 122, 12, 11)
    g.textAlign = 'center'; font(g, 46, 900); g.fillText('경 고', w / 2, 200); font(g, text.length > 4 ? 34 : 40, 800); g.fillText(text, w / 2, 248)
    g.fillStyle = '#777'; for (const [x, y] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill() }
  }, 256, 280), [text, color])
  // 받침대(접이식 철제 스탠드)에 비스듬히 기대 놓인 판
  return <group>
    <Box s={[0.14, 0.008, 0.03]} p={[0, 0.004, 0.03]} m={{ color: '#3b3b3d', roughness: 0.6, metalness: 0.4 }} />
    <Tube pts={[[-0.055, 0.006, 0.03], [-0.055, 0.12, -0.012]]} r={0.003} m={STEEL} />
    <Tube pts={[[0.055, 0.006, 0.03], [0.055, 0.12, -0.012]]} r={0.003} m={STEEL} />
    <group position={[0, 0.01, 0.022]} rotation-x={-0.3}>
      <Box s={[0.15, 0.164, 0.002]} p={[0, 0.082, 0]} m={{ color: '#c9ccce', metalness: 0.7, roughness: 0.35 }} rad={0.0008} />
      <Decal map={map} s={[0.146, 0.16]} p={[0, 0.082, 0.0012]} r={[0, 0, 0]} rough={0.3} />
    </group>
  </group>
}

// ── 테이프·밴드 ─────────────────────────────────────────────
const ring = (ri, ro, h) => new LatheGeometry([new Vector2(ri, -h / 2), new Vector2(ro, -h / 2), new Vector2(ro, h / 2), new Vector2(ri, h / 2), new Vector2(ri, -h / 2)], 40)
const TAPE = ring(0.027, 0.055, 0.048), CORE = ring(0.022, 0.0272, 0.05)
function Tape({ color, line }) {
  // 덕트 테이프는 천 결이 보이는 무광, 라인 테이프는 매끈한 비닐(유광)
  const weave = canvasTex('tape-weave', (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(0,0,0,.12)'
    for (let i = 0; i < w; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke() }
    for (let i = 0; i < h; i += 6) { g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke() }
  }, 128, 128, [4, 1])
  return <group position-y={0.024}>
    <mesh geometry={TAPE} castShadow receiveShadow><meshStandardMaterial color={color} map={line ? null : weave} roughness={line ? 0.32 : 0.8} metalness={line ? 0 : 0.08} /></mesh>
    <mesh geometry={CORE}><meshStandardMaterial color="#a8834f" roughness={0.9} /></mesh>
    {/* 롤에서 살짝 풀려 늘어진 끝자락 */}
    <mesh position={[0.06, -0.012, 0.018]} rotation={[0, 0.3, 0.25]} castShadow><boxGeometry args={[0.002, 0.048, 0.04]} /><meshStandardMaterial color={color} roughness={line ? 0.32 : 0.8} /></mesh>
  </group>
}

// ── 청소 도구(세워 두는 긴 물건) ─────────────────────────────
function Mop({ upright }) {
  // 대걸레: 알루미늄 자루 + 노란 플라스틱 집게 + 굵은 면 술(젖어 처진 가닥들)
  // 눕혀 놓으면 술이 바닥으로 처져 납작하게 퍼진다(자루 기준 z 가 바닥 쪽)
  const strands = useMemo(() => Array.from({ length: 34 }, (_, i) => {
    if (!upright) {
      const a = (i / 34) * Math.PI * 2, ox = Math.cos(a) * 0.035, side = Math.sin(a), len = 0.15 + 0.04 * ((i * 13) % 7) / 7
      return [[ox * 0.6, 0, side * 0.008], [ox * 1.6, -0.07, 0.02 + side * 0.004], [ox * 2.6 + 0.02 * Math.sin(i * 2.3), -len, 0.03]]
    }
    const a = (i / 34) * Math.PI * 2, rr = 0.025 + 0.02 * ((i * 37) % 5) / 5
    const ox = Math.cos(a) * rr, oz = Math.sin(a) * rr, spread = 0.07 + 0.04 * ((i * 13) % 7) / 7
    return [[ox * 0.6, 0, oz * 0.6], [ox * 1.5, -0.08, oz * 1.5], [ox * 1.6 + Math.cos(a) * spread, -0.16, oz * 1.6 + Math.sin(a) * spread]]
  }), [upright])
  return <group rotation-x={upright ? 0 : Math.PI / 2} rotation-z={upright ? -0.05 : 0} position-y={upright ? 0.2 : 0.035}>
    <Cyl r={0.012} h={1.1} p={[0, 0.55, 0]} m={{ ...STEEL, color: '#c4c9cc' }} seg={12} />
    <Cyl r={0.0135} h={0.12} p={[0, 1.04, 0]} m={{ color: '#2f6fbf', roughness: 0.45 }} seg={12} />
    <Box s={[0.06, 0.05, 0.035]} p={[0, -0.01, 0]} m={plastic('#f0c419')} rad={0.008} />
    <Cyl r={0.016} h={0.04} p={[0, 0.025, 0]} m={plastic('#f0c419')} seg={12} />
    <group position-y={-0.03}>{strands.map((pts, i) => <Tube key={i} pts={pts} r={0.0055} m={{ color: i % 6 ? '#e9e5da' : '#d8d2c2', roughness: 0.97 }} seg={8} />)}</group>
  </group>
}
function Broom({ upright }) {
  // 빗자루(실내 수수비 대신 공장용 플라스틱 비): 나무색 자루 + 경사진 머리 + 촘촘한 솔
  return <group rotation-x={upright ? 0 : Math.PI / 2} rotation-z={upright ? -0.05 : 0} position-y={upright ? 0.09 : 0.035}>
    <Cyl r={0.012} h={1.1} p={[0, 0.6, 0]} m={{ color: '#b8893f', roughness: 0.6 }} seg={12} />
    <Box s={[0.26, 0.04, 0.05]} p={[0, 0.03, 0]} r={[0, 0, 0]} m={plastic('#d0392b')} rad={0.008} />
    <Cyl r={0.017} h={0.05} p={[0, 0.07, 0]} m={plastic('#d0392b')} seg={12} />
    {Array.from({ length: 26 }, (_, i) => <mesh key={i} position={[-0.12 + i * 0.0096, -0.035, 0]} rotation-z={(i - 12.5) * 0.008} castShadow><boxGeometry args={[0.007, 0.1, 0.042]} /><meshStandardMaterial color="#2d2d2d" roughness={0.9} /></mesh>)}
  </group>
}

// ── 판·덮개 ──────────────────────────────────────────────────
function GuardPanel({ color }) {
  // 방호덮개: 노란 도장 각관 틀 + 확장메탈 망 + 고정 브래킷
  const mesh = canvasTex('expanded-metal', (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#2a2a2a'; g.lineWidth = 5
    for (let y = -16; y < h + 16; y += 16) for (let x = -24; x < w + 24; x += 32) {
      const o = (y / 16) % 2 ? 16 : 0
      g.beginPath(); g.moveTo(x + o, y); g.lineTo(x + o + 16, y + 8); g.lineTo(x + o, y + 16); g.lineTo(x + o - 16, y + 8); g.closePath(); g.stroke()
    }
  }, 256, 256, [3, 2])
  return <group position-y={0.016}>
    {[[0, -0.155, 0.42, 0.02], [0, 0.155, 0.42, 0.02]].map(([x, z, w, d], i) => <Box key={i} s={[w, 0.022, d]} p={[x, 0, z]} m={{ color, roughness: 0.45, metalness: 0.3 }} />)}
    {[-0.2, 0.2].map(x => <Box key={x} s={[0.02, 0.022, 0.31]} p={[x, 0, 0]} m={{ color, roughness: 0.45, metalness: 0.3 }} />)}
    <mesh rotation-x={-Math.PI / 2} position-y={0.002}><planeGeometry args={[0.38, 0.29]} /><meshStandardMaterial map={mesh} transparent alphaTest={0.3} color="#3a3a3a" metalness={0.6} roughness={0.5} side={2} /></mesh>
    {[-0.12, 0.12].map(x => <Box key={x} s={[0.04, 0.004, 0.05]} p={[x, 0.012, 0.185]} m={{ ...GALV }} />)}
  </group>
}
function CheckerPlate({ color }) {
  // 개구부 덮개: 무늬(체크) 강판 + 손잡이 구멍 + 노랑·검정 사선 테두리 + '개구부' 표시
  const tread = canvasTex('tread', (g, w, h) => {
    g.fillStyle = '#9aa1a5'; g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) {
      g.save(); g.translate(x + 8, y + 8); g.rotate(((x + y) / 16) % 2 ? Math.PI / 4 : -Math.PI / 4)
      g.fillStyle = '#c3c9cc'; g.fillRect(-6, -1.5, 12, 3); g.fillStyle = '#6c7377'; g.fillRect(-6, 1.5, 12, 1); g.restore()
    }
  }, 256, 256, [3, 2.4])
  const mark = canvasTex('opening-mark', (g, w, h) => {
    for (let i = -4; i < 24; i++) { g.fillStyle = i % 2 ? '#111' : '#f2c200'; g.beginPath(); g.moveTo(i * 20, 0); g.lineTo(i * 20 + 20, 0); g.lineTo(i * 20 - 20, h); g.lineTo(i * 20 - 40, h); g.fill() }
    g.fillStyle = '#f2c200'; g.fillRect(40, 18, w - 80, h - 36); g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; font(g, 34, 900); g.fillText('개구부 덮개', w / 2, h / 2)
  }, 320, 80)
  return <group position-y={0.004}>
    <mesh position-y={0.003} castShadow receiveShadow><boxGeometry args={[0.42, 0.006, 0.32]} /><meshStandardMaterial color={color} map={tread} metalness={0.8} roughness={0.38} /></mesh>
    <Decal map={mark} s={[0.24, 0.06]} p={[0, 0.0065, 0.1]} rough={0.6} />
    {[-0.16, 0.16].map(x => <mesh key={x} position={[x, 0.0068, -0.12]} rotation-x={-Math.PI / 2}><planeGeometry args={[0.05, 0.016]} /><meshStandardMaterial color="#111" /></mesh>)}
  </group>
}
function WeldBlanket({ color }) {
  // 불티 차단막(용접 방화포): 유리섬유 천을 세 겹 접어 놓음, 가장자리 박음질과 놋쇠 아일릿
  const weave = canvasTex('blanket-weave', (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < w; i += 3) { g.fillStyle = `rgba(0,0,0,${i % 6 ? .06 : .13})`; g.fillRect(i, 0, 1.5, h); g.fillRect(0, i, w, 1.5) }
  }, 128, 128, [5, 4])
  const layers = [0, 1, 2]
  return <group>
    {layers.map(i => <RoundedBox key={i} args={[0.42 - i * 0.004, 0.012, 0.32 - i * 0.006]} radius={0.005} smoothness={2} position={[i * 0.003, 0.006 + i * 0.012, i * 0.002]} castShadow receiveShadow><meshStandardMaterial color={color} map={weave} roughness={0.92} /></RoundedBox>)}
    {/* 접힌 쪽 둥근 겹 */}
    <mesh position={[0.21, 0.018, 0]} rotation-x={Math.PI / 2} castShadow><cylinderGeometry args={[0.018, 0.018, 0.31, 16, 1, false, Math.PI, Math.PI]} /><meshStandardMaterial color={color} map={weave} roughness={0.92} side={2} /></mesh>
    {[-0.13, 0, 0.13].map(z => <Torus key={z} R={0.007} r={0.0018} p={[-0.195, 0.043, z]} rot={[Math.PI / 2, 0, 0]} m={BRASS} />)}
    <Box s={[0.4, 0.001, 0.004]} p={[0, 0.0425, 0.148]} m={{ color: '#6b4a24', roughness: 0.9 }} />
  </group>
}
function ClearCover() {
  // 차폐 커버: 두께 있는 투명 폴리카보네이트 판 + 파란 보호필름 귀퉁이 + 검은 고무 테두리
  return <group position-y={0.012}>
    <mesh castShadow><boxGeometry args={[0.42, 0.008, 0.32]} /><meshPhysicalMaterial color="#cfe6f5" transmission={0.75} roughness={0.08} thickness={0.008} transparent opacity={0.55} /></mesh>
    {[[0, -0.16, 0.42, 0.012], [0, 0.16, 0.42, 0.012]].map(([x, z, w, d], i) => <Box key={i} s={[w, 0.012, d]} p={[x, 0, z]} m={RUBBER} />)}
    {[-0.21, 0.21].map(x => <Box key={x} s={[0.012, 0.012, 0.32]} p={[x, 0, 0]} m={RUBBER} />)}
    <mesh position={[0.15, 0.0045, 0.11]} rotation={[-Math.PI / 2, 0, 0.6]}><planeGeometry args={[0.11, 0.07]} /><meshStandardMaterial color="#3a7fc4" transparent opacity={0.7} roughness={0.6} /></mesh>
  </group>
}
function ScaffoldPlank({ color }) {
  // 임시 작업발판: 아연도금 타공 강판 발판, 양 끝 걸이 훅, 미끄럼 방지 돌기
  const holes = canvasTex('plank-holes', (g, w, h) => {
    g.fillStyle = '#b8bec1'; g.fillRect(0, 0, w, h)
    for (let y = 10; y < h; y += 22) for (let x = 12; x < w; x += 24) {
      g.fillStyle = '#2b2f31'; g.beginPath(); g.ellipse(x + ((y / 22) % 2) * 12, y, 5, 8, 0, 0, 7); g.fill()
      g.fillStyle = '#e2e6e8'; g.beginPath(); g.ellipse(x + ((y / 22) % 2) * 12, y - 7, 6, 2, 0, 0, 7); g.fill()
    }
  }, 256, 256, [1, 1.5])
  return <group position-y={0.02}>
    <mesh castShadow receiveShadow><boxGeometry args={[0.28, 0.006, 0.44]} /><meshStandardMaterial color={color} map={holes} metalness={0.7} roughness={0.42} /></mesh>
    {[-0.14, 0.14].map(x => <Box key={x} s={[0.006, 0.04, 0.44]} p={[x, -0.017, 0]} m={GALV} />)}
    {[-0.22, 0.22].map(z => <group key={z}>{[-0.09, 0.09].map(x => <Tube key={x} pts={[[x, 0, z], [x, 0.01, z + Math.sign(z) * 0.02], [x, -0.02, z + Math.sign(z) * 0.035]]} r={0.006} m={GALV} seg={10} />)}</group>)}
  </group>
}

// ── 펜스·지지대 ──────────────────────────────────────────────
function Barrier({ color }) {
  // 접이식 안전펜스(플라스틱 바리케이드)를 접어 눕힌 모양: 빨강·흰 띠 판 + 반사 띠 + 다리
  const stripe = useMemo(() => canvasTex(`barrier-${color}`, (g, w, h) => {
    for (let i = -4; i < 20; i++) { g.fillStyle = i % 2 ? '#f5f5f5' : color; g.beginPath(); g.moveTo(i * 28, 0); g.lineTo(i * 28 + 28, 0); g.lineTo(i * 28, h); g.lineTo(i * 28 - 28, h); g.fill() }
  }, 320, 64), [color])
  return <group position-y={0.012}>
    {[0, 0.02].map((y, i) => <group key={i} position={[i * 0.01, y, i * 0.012]}>
      <Box s={[0.34, 0.016, 0.07]} m={plastic('#f2f2f2')} rad={0.005} />
      <Decal map={stripe} s={[0.32, 0.055]} p={[0, 0.0085, 0]} rough={0.35} />
    </group>)}
    {[-0.15, 0.15].map(x => <Box key={x} s={[0.025, 0.014, 0.08]} p={[x, -0.003, -0.002]} m={plastic(color)} rad={0.004} />)}
  </group>
}
function SupportBracket({ color }) {
  // 전도 방지 지지대: 두꺼운 ㄱ형강 + 보강 리브 + 볼트 구멍 + 바닥 고정 플레이트
  return <group position-y={0}>
    <Box s={[0.34, 0.008, 0.07]} p={[0, 0.004, 0]} m={{ color, roughness: 0.5, metalness: 0.4 }} />
    <Box s={[0.008, 0.16, 0.07]} p={[0.166, 0.084, 0]} m={{ color, roughness: 0.5, metalness: 0.4 }} />
    <mesh position={[0.135, 0.04, 0]} rotation-z={Math.PI / 4} castShadow><boxGeometry args={[0.09, 0.006, 0.05]} /><meshStandardMaterial color={color} roughness={0.5} metalness={0.4} /></mesh>
    {[-0.12, -0.04].map(x => <mesh key={x} position={[x, 0.0085, 0]} rotation-x={-Math.PI / 2}><circleGeometry args={[0.009, 16]} /><meshStandardMaterial color="#222" /></mesh>)}
    {[0.11, 0.14].map(y => <mesh key={y} position={[0.1705, y, 0]} rotation-z={-Math.PI / 2}><circleGeometry args={[0.008, 16]} /><meshStandardMaterial color="#222" /></mesh>)}
  </group>
}

// ── 안전대·줄 ────────────────────────────────────────────────
function Harness({ color }) {
  // 전신 안전대: 주황 웨빙 고리 여러 겹 + 등 D링 + 버클 + 충격흡수 죔줄 끝 큰 훅(카라비너)
  const web = { color, roughness: 0.75 }
  return <group position-y={0.008}>
    {[[0, 0, 0.08, 0.06, 0], [0.03, 0.006, 0.07, 0.05, 0.6], [-0.04, 0.012, 0.06, 0.05, -0.4]].map(([x, y, a, b, r], i) =>
      <group key={i} position={[x, y, 0]} rotation-y={r}>
        <Tube pts={Array.from({ length: 12 }, (_, k) => { const t = (k / 12) * Math.PI * 2; return [Math.cos(t) * a, 0.004 * Math.sin(t * 3), Math.sin(t) * b] })} r={0.0055} m={web} closed seg={48} />
      </group>)}
    <Torus R={0.02} r={0.004} p={[0.02, 0.02, -0.02]} rot={[Math.PI / 2.4, 0, 0]} m={CHROME} arc={Math.PI * 1.3} />
    {[[-0.06, 0.012, 0.05], [0.07, 0.012, 0.04]].map((p, i) => <Box key={i} s={[0.03, 0.006, 0.02]} p={p} m={CHROME} rad={0.002} />)}
    {/* 죔줄(충격흡수 팩)과 큰 훅 */}
    <Box s={[0.07, 0.03, 0.035]} p={[0.06, 0.016, -0.06]} m={plastic('#1f1f1f')} rad={0.008} />
    <Tube pts={[[0.095, 0.016, -0.06], [0.12, 0.01, -0.03], [0.12, 0.01, 0.0]]} r={0.005} m={{ color: '#2b5fae', roughness: 0.8 }} />
    <Torus R={0.022} r={0.0045} p={[0.125, 0.01, 0.025]} rot={[Math.PI / 2, 0, 0]} m={STEEL} arc={Math.PI * 1.6} />
    <Box s={[0.006, 0.008, 0.03]} p={[0.145, 0.01, 0.02]} m={{ ...STEEL, color: '#d23a2a' }} />
  </group>
}
function Coil({ color, kind }) {
  // 감아 둔 호스·케이블·줄걸이. 케이블은 끝에 플러그, 호스는 노즐, 줄걸이는 납작한 원형 슬링과 라벨
  const flat = kind === 'sling'
  const loops = [0, 1, 2, 3].map(i => {
    const r = 0.095 - i * 0.004
    return Array.from({ length: 16 }, (_, k) => { const t = (k / 16) * Math.PI * 2; return [Math.cos(t) * r + i * 0.004, 0.012 + i * (flat ? 0.009 : 0.016) + 0.003 * Math.sin(t * 2 + i), Math.sin(t) * r * (flat ? 0.82 : 1)] })
  })
  const m = { color, roughness: flat ? 0.9 : kind === 'hose' ? 0.4 : 0.55 }
  return <group>
    {loops.map((pts, i) => flat
      ? <Tube key={i} pts={pts} r={0.009} m={m} closed seg={64} />
      : <Tube key={i} pts={pts} r={kind === 'hose' ? 0.011 : 0.0075} m={m} closed seg={64} />)}
    {kind === 'cable' && <group position={[0.12, 0.016, 0.02]} rotation-y={-0.4}>
      <Box s={[0.04, 0.024, 0.032]} m={BLACK_PLASTIC} rad={0.006} />
      {[-0.007, 0.007].map(z => <Cyl key={z} r={0.0024} h={0.02} p={[0.028, 0, z]} rot={[0, 0, Math.PI / 2]} m={CHROME} seg={8} />)}
    </group>}
    {kind === 'hose' && <group position={[0.12, 0.016, 0.03]} rotation-z={Math.PI / 2}>
      <Cyl r={0.016} h={0.05} m={BRASS} seg={16} /><Cyl r={0.011} h={0.06} p={[0, -0.05, 0]} m={plastic('#222')} seg={14} />
    </group>}
    {flat && <Box s={[0.045, 0.004, 0.03]} p={[0.07, 0.05, 0.03]} m={{ color: '#f2f2f2', roughness: 0.6 }} />}
  </group>
}
function Fitting({ color }) {
  // 새 연결부: 육각 너트가 달린 유니온 이음쇠(도금)
  return <group position-y={0.03} rotation-z={Math.PI / 2}>
    <Cyl r={0.022} h={0.06} m={{ color, metalness: 0.85, roughness: 0.28 }} seg={24} />
    {[-0.04, 0.04].map(y => <Cyl key={y} r={0.03} h={0.025} p={[0, y, 0]} m={{ color, metalness: 0.85, roughness: 0.3 }} seg={6} />)}
    {[-0.068, 0.068].map(y => <Cyl key={y} r={0.019} h={0.03} p={[0, y, 0]} m={{ color: '#b7a06a', metalness: 0.8, roughness: 0.35 }} seg={20} />)}
  </group>
}
function SafetyPin({ color }) {
  // 소화설비 안전핀: 스테인리스 핀 + 당김 고리 + 빨간 꼬리표 + 봉인 케이블
  return <group position-y={0.006}>
    <Cyl r={0.004} h={0.11} p={[0.02, 0, 0]} rot={[0, 0, Math.PI / 2]} m={CHROME} seg={10} />
    <Torus R={0.022} r={0.004} p={[-0.055, 0, 0]} rot={[Math.PI / 2, 0, 0]} m={CHROME} />
    <Tube pts={[[-0.077, 0, 0], [-0.09, 0.002, 0.03], [-0.07, 0.002, 0.05]]} r={0.0012} m={{ color: '#c82020', roughness: 0.5 }} />
    <Box s={[0.035, 0.002, 0.05]} p={[-0.06, 0, 0.065]} r={[0, 0.3, 0]} m={plastic(color)} />
  </group>
}

// ── 측정기·전기 ──────────────────────────────────────────────
function GasDetector({ color, name }) {
  // 휴대용 가스·산소 측정기: 고무 보호대(본체 색) + 검은 앞판 + 초록 LCD 수치 + 버튼 + 센서 격자 + 뒤 클립
  const screen = useMemo(() => canvasTex(`lcd-${name}`, (g, w, h) => {
    g.fillStyle = '#a9d8a6'; g.fillRect(0, 0, w, h); g.fillStyle = '#16301a'; g.textAlign = 'left'
    const rows = name.includes('산소') ? [['O₂', '20.9', '%'], ['CO₂', '0.04', '%']] : [['LEL', '0', '%'], ['O₂', '20.9', '%']]
    rows.forEach(([a, b, c], i) => { font(g, 22, 700); g.fillText(a, 8, 34 + i * 46); font(g, 38, 900); g.fillText(b, 62, 38 + i * 46); font(g, 18, 700); g.fillText(c, w - 24, 34 + i * 46) })
  }, 160, 110), [name])
  return <group rotation-x={-Math.PI / 2 + 0.12} position-y={0.024}>
    <Box s={[0.075, 0.13, 0.04]} m={{ color, roughness: 0.7 }} rad={0.014} />
    <Box s={[0.058, 0.1, 0.004]} p={[0, -0.004, 0.0195]} m={{ color: '#1f2224', roughness: 0.4 }} rad={0.003} />
    <mesh position={[0, 0.018, 0.0222]}><planeGeometry args={[0.046, 0.032]} /><meshStandardMaterial map={screen} emissive="#4f7f4d" emissiveIntensity={0.35} roughness={0.25} /></mesh>
    {[-0.015, 0, 0.015].map(x => <Cyl key={x} r={0.0055} h={0.003} p={[x, -0.025, 0.0222]} rot={[Math.PI / 2, 0, 0]} m={{ color: x ? '#3a3d40' : '#d8a019', roughness: 0.5 }} seg={14} />)}
    {Array.from({ length: 4 }, (_, i) => <Box key={i} s={[0.03, 0.0025, 0.003]} p={[0, -0.042 - i * 0.005, 0.022]} m={{ color: '#0d0d0d' }} shadow={false} />)}
    <Box s={[0.012, 0.016, 0.012]} p={[0.028, 0.067, 0]} m={{ color: '#d8a019', roughness: 0.5 }} rad={0.003} />
    <Box s={[0.03, 0.07, 0.006]} p={[0, 0.01, -0.023]} m={CHROME} rad={0.002} />
  </group>
}
function VoltageTester({ color }) {
  // 검전기(펜형 비접촉 + 접촉 프로브): 노란 몸통, 검은 그립, 투명 램프 창, 쇠 탐침
  return <group position-y={0.014} rotation-y={0.3}>
    <Cyl r={0.013} h={0.14} p={[0, 0, 0]} rot={[0, 0, Math.PI / 2]} m={plastic(color)} seg={16} />
    <Cyl r={0.0135} h={0.05} p={[-0.05, 0, 0]} rot={[0, 0, Math.PI / 2]} m={RUBBER} seg={16} />
    <Cyl r={0.012} r2={0.004} h={0.04} p={[0.09, 0, 0]} rot={[0, 0, -Math.PI / 2]} m={{ color: '#ff5a3a', transparent: true, opacity: 0.85, roughness: 0.2, emissive: '#7a1d10' }} seg={16} />
    <Cyl r={0.0016} h={0.03} p={[0.124, 0, 0]} rot={[0, 0, Math.PI / 2]} m={CHROME} seg={8} />
    <Box s={[0.05, 0.003, 0.01]} p={[0.01, 0.012, 0]} m={CHROME} />
  </group>
}
function IrThermometer({ color }) {
  // 표면 온도계(적외선 온도계 권총형): 몸통 + 손잡이 + 방아쇠 + 뒷면 LCD + 렌즈
  return <group position-y={0.022} rotation={[Math.PI / 2, 0, 0.4]}>
    <Box s={[0.12, 0.045, 0.04]} p={[0, 0.03, 0]} m={plastic(color)} rad={0.012} />
    <Box s={[0.035, 0.08, 0.034]} p={[-0.03, -0.03, 0]} r={[0, 0, 0.25]} m={plastic('#2b2b2b')} rad={0.01} />
    <Box s={[0.008, 0.022, 0.012]} p={[0.0, 0.0, 0]} r={[0, 0, 0.3]} m={plastic('#2b2b2b')} rad={0.003} />
    <Cyl r={0.013} h={0.006} p={[0.062, 0.03, 0]} rot={[0, 0, Math.PI / 2]} m={{ color: '#111', metalness: 0.4, roughness: 0.15 }} seg={18} />
    <mesh position={[-0.0605, 0.032, 0]} rotation-y={-Math.PI / 2}><planeGeometry args={[0.028, 0.02]} /><meshStandardMaterial color="#9fd8c0" emissive="#3c6b5d" emissiveIntensity={0.4} /></mesh>
  </group>
}
function Breaker() {
  // 누전차단기: 흰 몸통 + 회색 앞판 + 검정 레버 + 노란(시험) 버튼 + 위아래 단자 나사 + 정격 표시
  const face = canvasTex('elcb-face', (g, w, h) => {
    g.fillStyle = '#eceae4'; g.fillRect(0, 0, w, h); g.fillStyle = '#222'; g.textAlign = 'center'
    font(g, 20, 800); g.fillText('ELB 30A', w / 2, h * .2); font(g, 14, 600); g.fillText('30mA  0.03s', w / 2, h * .3)
    g.fillText('TEST', w * .76, h * .82); g.strokeStyle = '#777'; g.lineWidth = 2; g.strokeRect(10, h * .36, w - 20, h * .34)
    font(g, 13, 700); g.fillText('ON ▲', w / 2, h * .42); g.fillText('OFF ▼', w / 2, h * .68)
  }, 128, 180)
  return <group>
    <Box s={[0.08, 0.11, 0.07]} p={[0, 0.055, 0]} r={[0, 0, 0]} m={plastic('#f1f0ec')} rad={0.005} />
    <mesh position={[0, 0.11, 0.0]} rotation-x={-Math.PI / 2}><planeGeometry args={[0.075, 0.065]} /><meshStandardMaterial map={face} roughness={0.5} /></mesh>
    <Box s={[0.016, 0.016, 0.03]} p={[0, 0.118, 0.0]} m={plastic('#1c1c1c')} rad={0.003} />
    <Cyl r={0.006} h={0.006} p={[0.022, 0.112, 0.022]} m={plastic('#f0c419')} seg={12} />
    {[-0.02, 0.02].flatMap(x => [-0.036, 0.036].map(z => <Cyl key={`${x}${z}`} r={0.0045} h={0.004} p={[x, 0.112, z]} m={CHROME} seg={6} />))}
  </group>
}

// ── 장비 ─────────────────────────────────────────────────────
function Blower({ color }) {
  // 휴대용 송풍기(환기팬): 원통 몸체 + 앞뒤 철망 + 손잡이 + 받침 다리, 덕트 연결 칼라
  const grille = canvasTex('fan-grille', (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#d0d4d6'; g.lineWidth = 3
    for (let r = 12; r < w / 2; r += 14) { g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.stroke() }
    for (let a = 0; a < 8; a++) { g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(a * Math.PI / 4) * w / 2, h / 2 + Math.sin(a * Math.PI / 4) * h / 2); g.stroke() }
  }, 256, 256)
  return <group position-y={0.15}>
    <mesh rotation-x={Math.PI / 2} castShadow><cylinderGeometry args={[0.14, 0.14, 0.13, 32, 1, true]} /><meshStandardMaterial color={color} roughness={0.45} metalness={0.3} side={2} /></mesh>
    {[-0.066, 0.066].map(z => <mesh key={z} position-z={z} rotation-y={z < 0 ? Math.PI : 0}><circleGeometry args={[0.138, 32]} /><meshStandardMaterial map={grille} transparent alphaTest={0.3} metalness={0.8} roughness={0.3} side={2} /></mesh>)}
    <Cyl r={0.04} h={0.04} p={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} m={{ color: '#333', metalness: 0.5 }} seg={16} />
    {[0, 1, 2, 3, 4].map(i => <mesh key={i} rotation-z={i * Math.PI * 2 / 5} position-z={0.01}><boxGeometry args={[0.03, 0.2, 0.004]} /><meshStandardMaterial color="#2a2a2a" /></mesh>)}
    <Tube pts={[[-0.12, 0.08, 0], [-0.1, 0.18, 0], [0.1, 0.18, 0], [0.12, 0.08, 0]]} r={0.009} m={STEEL} />
    <Tube pts={[[-0.1, -0.11, -0.06], [-0.13, -0.15, -0.06], [0.13, -0.15, -0.06], [0.1, -0.11, -0.06]]} r={0.008} m={STEEL} />
    <Tube pts={[[-0.1, -0.11, 0.06], [-0.13, -0.15, 0.06], [0.13, -0.15, 0.06], [0.1, -0.11, 0.06]]} r={0.008} m={STEEL} />
  </group>
}
function Grinder({ color }) {
  // 전용 연마공구(앵글 그라인더): 몸통(통풍구) + 기어 머리 + 연마석 + 안전커버 + 보조 손잡이 + 전원선
  return <group position-y={0.032}>
    <Cyl r={0.03} h={0.17} p={[-0.02, 0, 0]} rot={[0, 0, Math.PI / 2]} m={plastic(color)} seg={18} />
    <Cyl r={0.027} h={0.05} p={[-0.13, 0, 0]} rot={[0, 0, Math.PI / 2]} m={RUBBER} seg={18} />
    {Array.from({ length: 5 }, (_, i) => <Box key={i} s={[0.004, 0.02, 0.003]} p={[-0.07 + i * 0.008, 0.026, 0]} m={{ color: '#111' }} shadow={false} />)}
    <Box s={[0.05, 0.045, 0.05]} p={[0.085, 0, 0]} m={{ color: '#8d9497', metalness: 0.8, roughness: 0.35 }} rad={0.01} />
    <Cyl r={0.062} h={0.007} p={[0.11, -0.03, 0]} m={{ color: '#5d5f60', roughness: 0.8 }} seg={32} />
    <mesh position={[0.11, -0.022, 0]} rotation-y={Math.PI / 2}><cylinderGeometry args={[0.066, 0.066, 0.02, 32, 1, true, 0, Math.PI]} /><meshStandardMaterial color="#9da3a6" metalness={0.8} roughness={0.35} side={2} /></mesh>
    <Cyl r={0.009} h={0.07} p={[0.085, 0, 0.055]} rot={[Math.PI / 2, 0, 0]} m={RUBBER} seg={12} />
    <Tube pts={[[-0.155, 0, 0], [-0.19, -0.02, 0.03], [-0.2, -0.028, 0.08]]} r={0.005} m={RUBBER} />
  </group>
}
function DustVacuum({ color }) {
  // 방폭 집진청소기: 스테인리스 통 + 색 뚜껑(모터부) + 바퀴 + 흡입 호스 + 접지선
  return <group>
    <Cyl r={0.095} h={0.16} p={[0, 0.1, 0]} m={{ ...CHROME, roughness: 0.3 }} seg={28} />
    <Cyl r={0.1} r2={0.085} h={0.06} p={[0, 0.21, 0]} m={plastic(color)} seg={28} />
    <Box s={[0.08, 0.02, 0.025]} p={[0, 0.25, 0]} m={plastic('#222')} rad={0.006} />
    {[[0.07, 0.07], [-0.07, 0.07], [0.07, -0.07], [-0.07, -0.07]].map(([x, z]) => <Cyl key={`${x}${z}`} r={0.016} h={0.012} p={[x, 0.016, z]} rot={[0, 0, Math.PI / 2]} m={RUBBER} seg={14} />)}
    <Tube pts={[[0.09, 0.12, 0], [0.14, 0.1, 0.02], [0.16, 0.03, 0.06], [0.1, 0.02, 0.12]]} r={0.016} m={{ color: '#2b2b2b', roughness: 0.6 }} />
    <Tube pts={[[-0.09, 0.05, 0], [-0.12, 0.02, 0.04], [-0.1, 0.012, 0.09]]} r={0.0025} m={{ color: '#3a9b3a' }} />
  </group>
}
function Heater({ color }) {
  // 안전 난방기(전기 팬히터): 앞 철망 안에 빨갛게 달아오른 열선, 위 손잡이, 조작 다이얼
  const grill = canvasTex('heater-grill', (g, w, h) => {
    g.fillStyle = '#1c1c1c'; g.fillRect(0, 0, w, h)
    for (let y = 18; y < h - 10; y += 16) { g.fillStyle = '#ff6a2a'; g.fillRect(16, y, w - 32, 4) }
    g.strokeStyle = '#bfc4c6'; g.lineWidth = 3; for (let x = 10; x < w; x += 14) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke() }
  }, 160, 200)
  return <group>
    <Box s={[0.24, 0.28, 0.12]} p={[0, 0.14, 0]} m={{ color, roughness: 0.45, metalness: 0.3 }} rad={0.02} />
    <mesh position={[0, 0.14, 0.0605]}><planeGeometry args={[0.18, 0.2]} /><meshStandardMaterial map={grill} emissive="#ff5020" emissiveIntensity={0.25} emissiveMap={grill} roughness={0.5} /></mesh>
    <Tube pts={[[-0.06, 0.28, 0], [-0.05, 0.31, 0], [0.05, 0.31, 0], [0.06, 0.28, 0]]} r={0.008} m={BLACK_PLASTIC} />
    {[0.06, 0.09].map(x => <Cyl key={x} r={0.012} h={0.012} p={[x, 0.255, 0.06]} rot={[Math.PI / 2, 0, 0]} m={plastic('#222')} seg={16} />)}
    <Box s={[0.22, 0.015, 0.14]} p={[0, 0.0075, 0]} m={plastic('#333')} rad={0.005} />
  </group>
}
function Platform({ color }) {
  // 이동식 작업대 축소 모형: 초록 도장 철제 2단 발판 + 손잡이 난간 + 바퀴
  const m = { color, roughness: 0.45, metalness: 0.4 }
  return <group>
    {[[-0.1, -0.08], [0.1, -0.08], [-0.1, 0.08], [0.1, 0.08]].map(([x, z]) => <Tube key={`${x}${z}`} pts={[[x, 0.02, z], [x, 0.22, z * 0.6]]} r={0.007} m={m} seg={6} />)}
    <Box s={[0.22, 0.012, 0.12]} p={[0, 0.22, 0]} m={{ ...GALV }} />
    <Box s={[0.22, 0.01, 0.07]} p={[0, 0.11, 0.07]} m={{ ...GALV }} />
    <Tube pts={[[-0.1, 0.22, -0.05], [-0.1, 0.38, -0.05], [0.1, 0.38, -0.05], [0.1, 0.22, -0.05]]} r={0.0065} m={m} />
    <Tube pts={[[-0.1, 0.31, -0.05], [0.1, 0.31, -0.05]]} r={0.005} m={m} />
    {[[-0.1, -0.08], [0.1, -0.08], [-0.1, 0.08], [0.1, 0.08]].map(([x, z]) => <Cyl key={`w${x}${z}`} r={0.016} h={0.012} p={[x, 0.016, z]} rot={[0, 0, Math.PI / 2]} m={RUBBER} seg={12} />)}
  </group>
}
function PermitBoard() {
  // 작업허가서: 갈색 하드보드 클립보드 + 금속 집게 + 표가 인쇄된 서식(서명란·체크박스)
  const form = canvasTex('permit-form', (g, w, h) => {
    g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.textAlign = 'center'; font(g, 26, 900); g.fillText('작 업 허 가 서', w / 2, 40)
    g.strokeStyle = '#444'; g.lineWidth = 1.5; g.strokeRect(14, 56, w - 28, h - 80)
    for (let i = 1; i < 10; i++) { g.beginPath(); g.moveTo(14, 56 + i * 28); g.lineTo(w - 14, 56 + i * 28); g.stroke() }
    g.beginPath(); g.moveTo(90, 56); g.lineTo(90, 56 + 28 * 9); g.stroke()
    font(g, 13, 700); g.textAlign = 'left'; ['작업명', '장소', '일시', '위험성평가', '가스측정', '화기감시', '보호구', '허가자', '작업자'].forEach((t, i) => g.fillText(t, 20, 75 + i * 28))
    for (let i = 3; i < 7; i++) { g.strokeRect(w - 40, 62 + i * 28, 14, 14) }
    g.textAlign = 'right'; font(g, 12, 500); g.fillText('(서명)', w - 20, h - 30)
  }, 256, 360)
  return <group position-y={0}>
    <Box s={[0.23, 0.006, 0.31]} p={[0, 0.003, 0]} m={{ color: '#8b6b3d', roughness: 0.75 }} rad={0.002} />
    <mesh position={[0, 0.0065, 0.01]} rotation-x={-Math.PI / 2}><planeGeometry args={[0.2, 0.28]} /><meshStandardMaterial map={form} roughness={0.85} /></mesh>
    <Box s={[0.09, 0.012, 0.03]} p={[0, 0.012, -0.135]} m={CHROME} rad={0.004} />
    <Tube pts={[[-0.03, 0.018, -0.14], [0, 0.026, -0.16], [0.03, 0.018, -0.14]]} r={0.0025} m={CHROME} />
  </group>
}

export function SupplyShape({ name, upright = false }) {
  const it = ITEMS[name] ?? {}, c = it.color ?? '#888'
  switch (it.shape) {
    case 'padlock': return <Padlock color={c} />
    case 'sign': return name.includes('조작') ? <LotoTag color={c} /> : <WarnPlate name={name} color={c} />
    case 'tape': return <Tape color={c} line={name.includes('라인')} />
    case 'mop': return <Mop upright={upright} />
    case 'broom': return <Broom upright={upright} />
    case 'panel': return name.includes('개구부') ? <CheckerPlate color={c} /> : name.includes('불티') ? <WeldBlanket color="#c9a77a" /> : name.includes('차폐') ? <ClearCover /> : <GuardPanel color={c} />
    case 'plank': return <ScaffoldPlank color={c} />
    case 'fence': return <Barrier color={c} />
    case 'harness': return <Harness color={c} />
    case 'platform': return <Platform color={c} />
    case 'fitting': return <Fitting color={c} />
    case 'hose': case 'cable': case 'sling': return <Coil color={c} kind={it.shape} />
    case 'meter': return name.includes('검전') ? <VoltageTester color={c} /> : name.includes('온도') ? <IrThermometer color={c} /> : <GasDetector color={c} name={name} />
    case 'breaker': return <Breaker />
    case 'fan': return <Blower color={c} />
    case 'tool': return <Grinder color={c} />
    case 'bracket': return <SupportBracket color={c} />
    case 'vacuum': return <DustVacuum color={c} />
    case 'paper': return <PermitBoard />
    case 'heater': return <Heater color={c} />
    case 'pin': return <SafetyPin color={c} />
    default: return <RoundedBox args={[0.12, 0.12, 0.12]} radius={0.01} position-y={0.06}><meshStandardMaterial color={c} roughness={0.55} /></RoundedBox>
  }
}
