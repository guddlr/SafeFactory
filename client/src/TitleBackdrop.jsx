import { useEffect, useRef } from 'react'

// 메인 화면 배경: 사람과 기계가 움직이는 공장 영상(Higgsfield 로 assembly-hall.jpg 에서 만든 것)만 보여 준다.
// 영상 밑에는 같은 사진이 깔려 있다. 끝나기 직전에 영상을 서서히 감춰 사진을 드러낸 뒤
// 처음(사진과 같은 장면)으로 되감아 다시 보이면 반복될 때 끊기지 않는다.
// 영상을 못 불러오거나 움직임 줄이기 설정이면 사진만 남는다.
const FADE = 0.8 // 초

export default function TitleBackdrop() {
  const video = useRef(null)

  useEffect(() => {
    const v = video.current
    if (!v || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    const tick = () => {
      frame = requestAnimationFrame(tick)
      if (!v.duration) return
      const left = v.duration - v.currentTime
      v.style.opacity = left < FADE ? Math.max(left / FADE, 0) : 1
    }
    const restart = () => { v.style.opacity = 0; v.currentTime = 0; v.play().catch(() => {}) }
    v.addEventListener('ended', restart)
    v.play().catch(() => {})
    frame = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(frame); v.removeEventListener('ended', restart) }
  }, [])

  return <div className="assembly-scene" aria-hidden="true">
    <video className="assembly-video" ref={video} src="/assembly-hall.mp4"
      muted playsInline preload="auto" disablePictureInPicture
      onError={(e) => { e.currentTarget.style.display = 'none' }} />
  </div>
}
