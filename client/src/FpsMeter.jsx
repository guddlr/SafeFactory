import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'

// 오른쪽 위 한 줄 성능 표시 (게임 HUD 처럼 작게): "FPS 60  ms 16"
//  FPS: 0.5초 평균, ms: 평균 프레임 시간. 그 구간에 30 ms 넘게 걸린 프레임(끊김)이 있으면 ms 가 노랗게 바뀐다.
// React 상태를 쓰지 않고 DOM 텍스트만 바꿔서 측정 자체가 화면을 다시 그리게 하지 않는다.
const LABEL = 'color:#9aa3a8'
export default function FpsMeter() {
  const fps = useRef(null), ms = useRef(null)
  const acc = useRef({ last: 0, frames: 0, sum: 0, max: 0, since: 0 })
  useEffect(() => {
    const d = document.createElement('div')
    d.style.cssText = 'position:fixed;top:4px;right:8px;z-index:1000;padding:2px 8px;border-radius:3px;background:#0009;color:#fff;font:600 12px/1.4 Consolas,ui-monospace,monospace;pointer-events:none;white-space:nowrap;letter-spacing:.02em'
    d.innerHTML = `<span style="${LABEL}">FPS</span> <b data-fps>--</b>&nbsp;&nbsp;<span style="${LABEL}">ms</span> <b data-ms>--</b>`
    document.body.appendChild(d)
    fps.current = d.querySelector('[data-fps]'); ms.current = d.querySelector('[data-ms]')
    return () => d.remove()
  }, [])
  useFrame(() => {
    const now = performance.now(), a = acc.current
    if (a.last) {
      const dt = now - a.last
      a.frames++; a.sum += dt; if (dt > a.max) a.max = dt
    } else a.since = now
    a.last = now
    if (now - a.since >= 500 && a.frames && fps.current) {
      const avg = a.sum / a.frames, f = Math.round(1000 / avg)
      fps.current.textContent = f
      fps.current.style.color = f >= 50 ? '#fff' : f >= 30 ? '#ffd479' : '#ff8f7d'
      ms.current.textContent = Math.round(avg)
      ms.current.style.color = a.max > 30 ? '#ffd479' : '#fff'
      a.frames = 0; a.sum = 0; a.max = 0; a.since = now
    }
  })
  return null
}
