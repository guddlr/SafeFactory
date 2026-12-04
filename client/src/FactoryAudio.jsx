import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3 } from 'three'

// Procedural ambience: no downloads, and no sound is tied to a hazard's state.
function createAudio(positions) {
  const AudioContext = window.AudioContext || window.webkitAudioContext
  if (!AudioContext) return null
  const ctx = new AudioContext(), master = ctx.createGain()
  master.gain.value = 0.22
  master.connect(ctx.destination)
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  const sources = []
  function loop(position, frequency, level) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter()
    const gain = ctx.createGain(), pan = ctx.createPanner()
    source.buffer = buffer; source.loop = true
    source.playbackRate.value = position[0] < 0 ? 0.83 : 1.03
    filter.type = 'lowpass'; filter.frequency.value = frequency
    gain.gain.value = level
    pan.panningModel = 'equalpower'; pan.distanceModel = 'inverse'
    pan.refDistance = 3; pan.rolloffFactor = 1.2; pan.maxDistance = 45
    pan.positionX.value = position[0]; pan.positionY.value = position[1]; pan.positionZ.value = position[2]
    source.connect(filter).connect(gain).connect(pan).connect(master)
    source.start(); sources.push(source)
  }
  // Ventilation is deliberately separate from equipment and its safety state.
  loop([-8, 5, -12], 320, 0.25)
  loop([8, 5, 12], 450, 0.2)
  for (const position of positions) loop([position[0], 1.1, position[2]], 180, 0.13)
  function step() {
    const now = ctx.currentTime, source = ctx.createBufferSource()
    const filter = ctx.createBiquadFilter(), gain = ctx.createGain()
    source.buffer = buffer; source.playbackRate.value = 0.8 + Math.random() * 0.25
    filter.type = 'lowpass'; filter.frequency.value = 480
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.2, now + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16)
    source.connect(filter).connect(gain).connect(master)
    source.start(now, Math.random()); source.stop(now + 0.17)
  }
  return { ctx, master, step, close() { for (const source of sources) source.stop(); ctx.close() } }
}

export default function FactoryAudio({ sc, enabled, walkingEnabled, stopped }) {
  const audio = useRef(null), held = useRef(new Set()), previous = useRef(null), distance = useRef(0)
  const direction = useRef(new Vector3()), up = useRef(new Vector3())
  const positions = useMemo(() => (sc.props ?? [])
    .map((p, i) => ({ p, i }))
    .filter(({ p, i }) => !stopped?.[`p${i}`] && p.nodes?.power_off !== true && p.operation && /^(press|cnc|conveyor)/.test(p.operation.kind ?? '') && p.pos)
    .slice(0, 3).map(({ p }) => p.pos), [sc, stopped])

  useEffect(() => {
    if (!enabled) return
    let engine
    try { engine = createAudio(positions) } catch { return }
    if (!engine) return
    audio.current = engine
    const unlock = () => { if (engine.ctx.state === 'suspended') engine.ctx.resume().catch(() => {}) }
    const down = e => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) held.current.add(e.code)
      unlock()
    }
    const keyup = e => held.current.delete(e.code)
    const clear = () => { held.current.clear(); previous.current = null; distance.current = 0 }
    const visibility = () => { engine.master.gain.setTargetAtTime(document.hidden ? 0 : 0.22, engine.ctx.currentTime, 0.08); if (document.hidden) clear() }
    window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', down)
    window.addEventListener('keyup', keyup); window.addEventListener('blur', clear)
    document.addEventListener('visibilitychange', visibility)
    unlock()
    return () => {
      window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', keyup); window.removeEventListener('blur', clear)
      document.removeEventListener('visibilitychange', visibility)
      clear(); audio.current = null; engine.close()
    }
  }, [enabled, positions])

  useFrame(({ camera }, dt) => {
    const engine = audio.current
    if (!engine) return
    const listener = engine.ctx.listener, p = camera.position
    camera.getWorldDirection(direction.current); up.current.set(0, 1, 0).applyQuaternion(camera.quaternion)
    const d = direction.current, u = up.current, t = engine.ctx.currentTime
    if (listener.positionX) {
      listener.positionX.setValueAtTime(p.x, t); listener.positionY.setValueAtTime(p.y, t); listener.positionZ.setValueAtTime(p.z, t)
      listener.forwardX.setValueAtTime(d.x, t); listener.forwardY.setValueAtTime(d.y, t); listener.forwardZ.setValueAtTime(d.z, t)
      listener.upX.setValueAtTime(u.x, t); listener.upY.setValueAtTime(u.y, t); listener.upZ.setValueAtTime(u.z, t)
    } else { listener.setPosition(p.x, p.y, p.z); listener.setOrientation(d.x, d.y, d.z, u.x, u.y, u.z) }
    if (previous.current && walkingEnabled && held.current.size && dt < 0.2) {
      const moved = Math.hypot(p.x - previous.current.x, p.z - previous.current.z)
      if (moved < 1.5) distance.current += moved
      if (distance.current >= 1.65) { engine.step(); distance.current = 0 }
    } else distance.current = 0
    if (!previous.current) previous.current = new Vector3()
    previous.current.copy(p)
  })
  return null
}
