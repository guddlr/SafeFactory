import { useEffect, useRef } from 'react'

// 메인 화면 배경: 공장 사진 위에 가벼운 움직임만 얹는다 (3D 없음).
// 사진 전체가 아주 천천히 움직이고(CSS), 창으로 들어온 빛줄기가 일렁이고, 그 빛 속에 먼지가 떠다닌다.
// 먼지 좌표는 사진(16:9 상자) 기준 비율이라 화면 크기가 달라도 같은 자리에 뜬다.

export default function TitleBackdrop({ dust = 70 }) {
  const box = useRef(null), canvas = useRef(null)

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const el = box.current, ctx = canvas.current.getContext('2d')
    const resize = () => {
      // 먼지는 부드러운 점이라 절반 해상도로 그려도 티가 나지 않는다
      canvas.current.width = Math.round(el.clientWidth / 2); canvas.current.height = Math.round(el.clientHeight / 2)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(el)

    // 먼지: 창 쪽(위·가운데)에서 빛을 받는 영역에 몰려 있다
    const motes = Array.from({ length: dust }, () => ({
      x: 0.25 + Math.random() * 0.7, y: 0.1 + Math.random() * 0.75,
      r: 0.8 + Math.random() * 1.8, speed: 0.012 + Math.random() * 0.025,
      phase: Math.random() * Math.PI * 2, glow: 0.35 + Math.random() * 0.55,
    }))

    let frame = 0, last = 0
    const tick = (now) => {
      frame = requestAnimationFrame(tick)
      if (now - last < 33) return // 30fps 면 충분하다
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      const t = now / 1000

      const cw = canvas.current.width, ch = canvas.current.height
      ctx.clearRect(0, 0, cw, ch)
      for (const m of motes) {
        m.y -= m.speed * dt * 0.6
        m.x += Math.sin(t * 0.3 + m.phase) * m.speed * dt
        if (m.y < 0.05) { m.y = 0.85; m.x = 0.25 + Math.random() * 0.7 }
        const twinkle = 0.55 + 0.45 * Math.sin(t * 0.8 + m.phase)
        ctx.globalAlpha = m.glow * twinkle
        ctx.fillStyle = '#ffe8c4'
        ctx.beginPath(); ctx.arc(m.x * cw, m.y * ch, m.r, 0, Math.PI * 2); ctx.fill()
      }
    }
    frame = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(frame); observer.disconnect() }
  }, [dust])

  return <div className="assembly-scene" ref={box} aria-hidden="true">
    <div className="assembly-light" />
    <canvas className="assembly-dust" ref={canvas} />
  </div>
}
