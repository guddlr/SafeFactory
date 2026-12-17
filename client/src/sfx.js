// 사고 장면 효과음 — 소리 파일 없이 Web Audio 로 합성. lead 초 뒤(암전 순간)에 충격음이 난다.
//  run·shake·impact : 모터 가동음 / fire·tilt-fire : 타오르는 소음 / spark : 전기 지직 / fall·tilt·tilt-fall : 바람 / gas·dark : 낮은 웅웅
// AudioContext 는 만들 때 오디오 장치를 여느라 Windows 에서 수백 ms~수 초 멈출 수 있어 하나만 만들어 재사용한다
let shared = null
function audio() {
  if (!shared || shared.state === 'closed') shared = new (window.AudioContext || window.webkitAudioContext)()
  if (shared.state === 'suspended') shared.resume().catch(() => {})
  return shared
}

export function playAccident(fx, lead = 3) {
  const L = lead
  try {
    const ctx = audio()
    const now = ctx.currentTime
    const out = ctx.createGain(); out.gain.value = 0.9; out.connect(ctx.destination)
    const noise = () => {
      const b = ctx.createBuffer(1, ctx.sampleRate * (L + 0.5), ctx.sampleRate), d = b.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      const s = ctx.createBufferSource(); s.buffer = b; return s
    }
    const env = (g, peak, a, hold) => {
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(peak, now + a)
      g.gain.setValueAtTime(peak, now + hold); g.gain.exponentialRampToValueAtTime(0.0001, now + L + 0.1)
    }
    const kind = fx === 'run' || fx === 'shake' || fx === 'impact' ? 'motor'
      : fx?.includes('fire') ? 'fire' : fx === 'spark' ? 'spark' : fx === 'gas' || fx === 'dark' ? 'drone' : 'wind'
    if (kind === 'motor' || kind === 'drone') {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain()
      o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = kind === 'motor' ? 600 : 220
      o.frequency.setValueAtTime(kind === 'motor' ? 35 : 48, now)
      o.frequency.exponentialRampToValueAtTime(kind === 'motor' ? 110 : 40, now + Math.min(2, L))
      env(g, kind === 'motor' ? 0.18 : 0.12, 0.8, L - 0.1)
      o.connect(f); f.connect(g); g.connect(out); o.start(now); o.stop(now + L + 0.2)
    } else {
      const n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain()
      f.type = kind === 'wind' ? 'bandpass' : 'highpass'
      f.frequency.setValueAtTime(kind === 'fire' ? 900 : kind === 'spark' ? 2500 : 400, now)
      if (kind === 'wind') f.frequency.exponentialRampToValueAtTime(1600, now + L)
      env(g, kind === 'spark' ? 0.05 : 0.08, kind === 'fire' ? L * 0.7 : L * 0.5, L - 0.1)
      if (kind === 'spark') for (let i = 0; i < 14; i++) { const t = now + L - 1.2 + i * 0.08; g.gain.setValueAtTime(i % 2 ? 0.01 : 0.25, t) }
      n.connect(f); f.connect(g); g.connect(out); n.start(now); n.stop(now + L + 0.2)
    }
    // 암전 순간의 충격음
    const hit = ctx.createOscillator(), hg = ctx.createGain(); hit.type = 'sine'
    hit.frequency.setValueAtTime(90, now + L); hit.frequency.exponentialRampToValueAtTime(30, now + L + 0.5)
    hg.gain.setValueAtTime(0.0001, now); hg.gain.setValueAtTime(0.5, now + L); hg.gain.exponentialRampToValueAtTime(0.0001, now + L + 0.6)
    hit.connect(hg); hg.connect(out); hit.start(now + L); hit.stop(now + L + 0.7)
    setTimeout(() => out.disconnect(), (L + 1.5) * 1000) // 이번 효과음만 끊는다 (컨텍스트는 재사용)
  } catch { /* 소리 없이 진행 */ }
}
