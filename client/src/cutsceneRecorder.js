// 개발용: 사고 장면을 한 프레임씩 정확한 시각으로 그려 mp4 로 굽는다 (브라우저 WebCodecs H.264 + mp4-muxer).
// 실시간 녹화와 달리 컴퓨터가 느려도 프레임이 빠지지 않는다: 매 프레임 장면 시각(setT)과 함께
// performance.now 를 가상 시간으로 1/fps 씩만 앞으로 돌려, 시계로 움직이는 다른 것(주변 작업자·먼지)도 영상 시간에 맞춘다.
import { Muxer, ArrayBufferTarget } from 'mp4-muxer'

const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()))

export async function recordCutscene({ canvas, setT, from, to, fps = 30, onProgress }) {
  const width = canvas.width & ~1, height = canvas.height & ~1
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width, height, frameRate: fps }, fastStart: 'in-memory' })
  let failed = null
  const encoder = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: e => { failed = e } })
  let config = null
  for (const codec of ['avc1.640033', 'avc1.640028', 'avc1.4d0028', 'avc1.42001f']) {
    const c = { codec, width, height, bitrate: 3_500_000, framerate: fps, avc: { format: 'avc' } }
    if ((await VideoEncoder.isConfigSupported(c)).supported) { config = c; break }
  }
  if (!config) throw new Error('이 브라우저는 H.264 인코딩을 지원하지 않습니다')
  encoder.configure(config)

  const realNow = performance.now.bind(performance)
  let virtual = realNow()
  performance.now = () => virtual
  try {
    const frames = Math.round((to - from) * fps)
    for (let i = 0; i <= frames; i++) {
      setT(from + i / fps)
      // 한 영상 프레임(1/fps 초)을 두 번에 나눠 그려 물리·애니메이션이 매끄럽게 따라오게
      virtual += 500 / fps; await nextFrame()
      virtual += 500 / fps; await nextFrame()
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) })
      encoder.encode(frame, { keyFrame: i % fps === 0 })
      frame.close()
      if (failed) throw failed
      while (encoder.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 5))
      onProgress?.(i / frames)
    }
    await encoder.flush()
  } finally {
    performance.now = realNow
  }
  muxer.finalize()
  return new Blob([muxer.target.buffer], { type: 'video/mp4' })
}
