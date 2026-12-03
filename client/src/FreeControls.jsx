import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { MOUSE, Vector3 } from 'three'

// 공장 안 어디든 다닐 수 있는 카메라 조작
//  - 왼쪽 드래그: 둘러보기 / 오른쪽 드래그: 바닥을 따라 이동 / 휠: 가리키는 곳으로 다가가기
//  - WASD·방향키: 걷듯이 이동 (Shift 빠르게), Q/R: 아래/위
//  - 공장 벽·지붕 밖으로는 나가지 않음 (BOUNDS)

const BOUNDS = { x: 11.4, z: 19.4, yMin: 0.3, yMax: 8.0 }
const SPEED = 5 // m/s
const WALK_PIVOT = 2.5 // 걸을 때 바라보는 지점까지 거리 (m)
const KEYS = {
  KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b',
  KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r',
  KeyQ: 'down', KeyR: 'up',
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

// 이동량 m 의 한 축을, 카메라(a)와 바라보는 지점(b)이 모두 [lo, hi] 안에 남도록 줄인다
function limitAxis(m, axis, a, b, lo, hi) {
  const lowB = axis === 'y' ? 0 : lo // 바라보는 지점은 바닥(0)까지 내려갈 수 있음
  const maxUp = Math.min(hi - a[axis], hi - b[axis])
  const maxDown = Math.max(lo - a[axis], lowB - b[axis])
  m[axis] = clamp(m[axis], Math.min(0, maxDown), Math.max(0, maxUp))
}

function clampInside(p, yMin = BOUNDS.yMin) {
  p.x = clamp(p.x, -BOUNDS.x, BOUNDS.x)
  p.z = clamp(p.z, -BOUNDS.z, BOUNDS.z)
  p.y = clamp(p.y, yMin, BOUNDS.yMax)
}

// 1인칭(eye 가 숫자일 때): 눈높이를 eye(m)에 고정하고, 드래그는 제자리에서 고개 돌리기,
// WASD 는 바닥을 걷기(걸을 때 머리가 살짝 위아래로 흔들림), 휠은 앞뒤로 한 걸음.
const FP_PIVOT = 0.1 // 1인칭에서 바라보는 점까지 거리 (거의 0 → 제자리 회전)
const BOB_HEIGHT = 0.035, BOB_RATE = 9

export default function FreeControls({ target, enabled = true, eye = null, floorAt = null, start = null }) {
  const ref = useRef()
  const held = useRef(new Set())
  const fast = useRef(false)
  const fpReady = useRef(false), bob = useRef(0), phase = useRef(0), feet = useRef(0)
  useEffect(() => { fpReady.current = false }, [eye])

  useEffect(() => {
    const typing = (e) => ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName) || e.target?.closest?.('.hint-panel')
    const down = (e) => {
      if (!enabled || typing(e)) return
      fast.current = e.shiftKey
      const k = KEYS[e.code]
      if (k) { held.current.add(k); e.preventDefault() }
    }
    const up = (e) => { fast.current = e.shiftKey; const k = KEYS[e.code]; if (k) held.current.delete(k) }
    const clear = () => held.current.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
    }
  }, [enabled])

  const fwd = useRef(new Vector3())
  const right = useRef(new Vector3())
  const move = useRef(new Vector3())

  // 1인칭: 휠로 한 걸음씩 앞뒤 이동
  const { gl, camera: cam } = useThree()
  useEffect(() => {
    if (eye == null || !enabled) return
    const el = gl.domElement
    const wheel = (e) => {
      const c = ref.current
      if (!c) return
      e.preventDefault()
      const d = new Vector3(); cam.getWorldDirection(d); d.y = 0; d.normalize().multiplyScalar(e.deltaY < 0 ? 0.6 : -0.6)
      limitAxis(d, 'x', cam.position, c.target, -BOUNDS.x, BOUNDS.x)
      limitAxis(d, 'z', cam.position, c.target, -BOUNDS.z, BOUNDS.z)
      cam.position.add(d); c.target.add(d)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [eye, enabled, gl, cam])

  useFrame(({ camera }, dt) => {
    const c = ref.current
    if (!c || !enabled) { held.current.clear(); return }
    const h = held.current
    if (eye != null) {
      // 처음 한 번: 눈높이로 내리고, 원래 보던 곳을 그대로 바라보게
      if (!fpReady.current) {
        fpReady.current = true; bob.current = 0; feet.current = 0
        // 시작 위치가 정해진 현장(지붕 등)은 그 자리·발 높이에서 시작
        if (start) { camera.position.set(start.pos[0], 0, start.pos[2]); feet.current = start.feet ?? 0; c.target.set(...start.look) }
        camera.position.y = feet.current + eye
        const look = new Vector3().subVectors(c.target, camera.position)
        if (look.lengthSq() < 1e-6) camera.getWorldDirection(look)
        c.target.copy(camera.position).addScaledVector(look.normalize(), FP_PIVOT)
      }
      // 조사·대화 화면이 카메라를 옮겨 놓았어도 보는 방향은 유지한 채 제자리 회전점으로
      const look = move.current.subVectors(c.target, camera.position)
      if (look.length() > FP_PIVOT + 0.01) c.target.copy(camera.position).addScaledVector(look.normalize(), FP_PIVOT)
      h.delete('up'); h.delete('down')
      const walking = ['f', 'b', 'l', 'r'].some((k) => h.has(k))
      // 걷는 동안 머리가 위아래로 흔들림, 멈추면 천천히 가라앉음. 높이는 눈높이로 맞춤
      if (walking) phase.current += dt * BOB_RATE * (fast.current ? 1.5 : 1)
      const nextBob = walking ? Math.sin(phase.current) * BOB_HEIGHT : bob.current * Math.max(0, 1 - dt * 8)
      // 계단·발판 위에서는 발 높이가 따라 올라감 (climb.js)
      const ground = floorAt ? floorAt(camera.position.x, camera.position.z, feet.current) : 0
      feet.current += (ground - feet.current) * Math.min(1, dt * 12)
      const want = feet.current + eye + nextBob
      const y = camera.position.y + (want - camera.position.y) * Math.min(1, walking || floorAt ? Math.max(dt * 12, walking ? 1 : 0) : dt * 6)
      const dy = y - camera.position.y
      camera.position.y += dy; c.target.y += dy
      bob.current = nextBob
    }
    if (h.size) {
      // 걷기 시작하면 바라보는 지점을 시선 방향 2.5 m 앞으로 당김 (보는 방향은 그대로, 1인칭처럼 벽 앞까지 갈 수 있게)
      const look = move.current.subVectors(c.target, camera.position)
      if (eye == null && look.length() > WALK_PIVOT + 0.01) c.target.copy(camera.position).addScaledVector(look.normalize(), WALK_PIVOT)
      camera.getWorldDirection(fwd.current)
      fwd.current.y = 0
      fwd.current.normalize()
      right.current.crossVectors(fwd.current, camera.up).normalize()
      const m = move.current.set(0, 0, 0)
      if (h.has('f')) m.add(fwd.current)
      if (h.has('b')) m.sub(fwd.current)
      if (h.has('r')) m.add(right.current)
      if (h.has('l')) m.sub(right.current)
      if (h.has('up')) m.y += 1
      if (h.has('down')) m.y -= 1
      if (m.lengthSq() > 0) {
        m.normalize().multiplyScalar(SPEED * (fast.current ? 2.5 : 1) * Math.min(dt, 0.1))
        // 카메라와 바라보는 지점이 둘 다 공장 안에 남는 만큼만 같이 이동 (벽에 닿으면 함께 멈춤)
        limitAxis(m, 'x', camera.position, c.target, -BOUNDS.x, BOUNDS.x)
        limitAxis(m, 'z', camera.position, c.target, -BOUNDS.z, BOUNDS.z)
        limitAxis(m, 'y', camera.position, c.target, BOUNDS.yMin, BOUNDS.yMax)
        camera.position.add(m)
        c.target.add(m)
      }
    }
    // 공장 밖으로 나가지 않게 (드래그·휠 이동 포함)
    clampInside(camera.position)
    clampInside(c.target, 0)
    c.update()
  })

  return (
    <OrbitControls
      ref={ref}
      enabled={enabled}
      makeDefault
      target={target}
      enableDamping
      dampingFactor={0.12}
      enableZoom={eye == null}
      enablePan={eye == null}
      rotateSpeed={eye == null ? 1 : 0.45}
      screenSpacePanning={false}
      zoomToCursor
      minDistance={eye == null ? 0.3 : 0.01}
      maxDistance={45}
      maxPolarAngle={Math.PI - 0.05}
      panSpeed={1.2}
      mouseButtons={{ LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }}
    />
  )
}
