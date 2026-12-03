import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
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

export default function FreeControls({ target, enabled = true }) {
  const ref = useRef()
  const held = useRef(new Set())
  const fast = useRef(false)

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

  useFrame(({ camera }, dt) => {
    const c = ref.current
    if (!c || !enabled) { held.current.clear(); return }
    const h = held.current
    if (h.size) {
      // 걷기 시작하면 바라보는 지점을 시선 방향 2.5 m 앞으로 당김 (보는 방향은 그대로, 1인칭처럼 벽 앞까지 갈 수 있게)
      const look = move.current.subVectors(c.target, camera.position)
      if (look.length() > WALK_PIVOT + 0.01) c.target.copy(camera.position).addScaledVector(look.normalize(), WALK_PIVOT)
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
      screenSpacePanning={false}
      zoomToCursor
      minDistance={0.3}
      maxDistance={45}
      maxPolarAngle={Math.PI - 0.05}
      panSpeed={1.2}
      mouseButtons={{ LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }}
    />
  )
}
