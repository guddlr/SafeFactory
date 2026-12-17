import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import { BoxGeometry, Group, HalfFloatType, Mesh, WebGLCubeRenderTarget } from 'three'
import { warmContactShaders } from './contactShadow.js'
import { hintMaterials } from './hintProps.js'

// ── 셰이더 미리 컴파일 ───────────────────────────────────────────
// three 는 재질을 처음 그리는 순간 셰이더를 컴파일하고, 끝날 때까지 화면이 멈춘다(내장 그래픽에서 재질 40여 개 ≈ 수십 초).
// 사고 영상은 녹화된 mp4 라서 영상이 나오는 동안 3D 장면을 그리지 않으므로, 그대로 두면 '현장 점검 시작' 순간에 몰린다.
// 안내·영상·사례 화면 동안 모델을 다 불러오면, 현장과 같은 조건으로 compileAsync 를 불러 멈추지 않고 미리 컴파일한다
// (KHR_parallel_shader_compile 로 드라이버가 뒤에서 컴파일하고, 완료 여부만 가끔 확인).
//  1) 화면에 바로 그리는 경우: 톤 매핑·sRGB 출력 (현장 플레이)
//  2) 반사 프로브 큐브(HalfFloat 렌더 타깃): 톤 매핑 없음·선형 출력 (WorkshopLighting 의 captureProbe)
// 셰이더 종류는 '어디에 그리는가'에 따라 갈리므로, 두 경우를 모두 준비해야 현장에 들어간 뒤 다시 멈추지 않는다.

const QUIET_MS = 500

let probeTarget = null
function probeLike() {
  probeTarget ??= new WebGLCubeRenderTarget(16, { type: HalfFloatType })
  return probeTarget
}

// 현장에 들어간 뒤에야 장면에 붙는 재질 (점검 힌트 소품). 보이지 않는 작은 상자에 입혀 같이 컴파일한다
const extraGeometry = new BoxGeometry(0.01, 0.01, 0.01)
function extras() {
  const group = new Group()
  group.visible = false
  for (const m of hintMaterials) {
    const o = new Mesh(extraGeometry, m)
    o.castShadow = o.receiveShadow = true
    group.add(o)
  }
  return group
}

const COMPILE_CHUNK = 120 // compile() 한 번에 넘길 물체 수 (Iris Xe 에서 약 0.1~0.2 s)

/**
 * 장면의 모든 재질(숨긴 물체 포함)을 현장·반사 프로브 두 조건으로 컴파일한다.
 * compile() 의 셰이더 종류를 정하고 소스를 만드는 부분은 동기라서(재질 1300개 ≈ 1.5 s) 물체를 묶음으로 나눠 넘기고 사이에 쉰다.
 * 묶음은 '조명은 장면 전체에서 모으고(targetScene) 재질은 이 묶음 것만 보는' 가짜 루트로 넘긴다.
 */
export async function warmShaders(gl, scene, camera, isStopped = () => false) {
  const extra = extras()
  scene.add(extra)
  const objects = []
  scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material) objects.push(o) })
  const pending = []
  try {
    for (let i = 0; i < objects.length; i += COMPILE_CHUNK) {
      if (isStopped()) break
      const part = objects.slice(i, i + COMPILE_CHUNK)
      const root = { traverse: (fn) => part.forEach(fn), traverseVisible: () => {} }
      const previous = gl.getRenderTarget()
      const face = gl.getActiveCubeFace(), level = gl.getActiveMipmapLevel()
      try {
        // 셰이더 종류는 지금 렌더 타깃으로 정해지므로, 잠깐 바꿨다가 곧바로 되돌린다
        gl.setRenderTarget(null)
        pending.push(gl.compileAsync(root, camera, scene))
        gl.setRenderTarget(probeLike(), 0)
        pending.push(gl.compileAsync(root, camera, scene))
      } finally {
        gl.setRenderTarget(previous, face, level)
      }
      await new Promise((r) => setTimeout(r, 16))
    }
  } finally {
    scene.remove(extra)
  }
  pending.push(warmContactShaders(gl))
  return Promise.all(pending)
}

// ── 첫 그리기 나눠 하기 ──
// compileAsync 가 끝나도, ANGLE(D3D11)은 처음 그릴 때 정점 입력·출력 형식에 맞는 셰이더 변형을 또 만들고
// 그림자 깊이 셰이더도 그때 생긴다. 한 번에 그리면 수 초 멈추므로(Iris Xe 6 s) 물체를 몇 개씩만 보이게 하고 여러 프레임에 나눠 그린다.
// 화면 밖 물체도 셰이더를 쓰게 하려고 그리는 동안은 시야 밖 생략(frustumCulled)을 끈다.
const SLICE_MS = 90

function drawables(scene) {
  const list = []
  scene.traverseVisible((o) => { if ((o.isMesh || o.isPoints || o.isLine) && o.material) list.push(o) })
  return list
}

function drawOnly(gl, scene, camera, chunk, all) {
  const saved = all.map((o) => [o.visible, o.frustumCulled])
  const on = new Set(chunk)
  try {
    for (const o of all) { o.visible = on.has(o); if (o.visible) o.frustumCulled = false }
    const previous = gl.getRenderTarget()
    gl.shadowMap.needsUpdate = true
    gl.setRenderTarget(null)
    gl.render(scene, camera)
    // 반사 프로브(HalfFloat 큐브) 쪽 첫 그리기도 같이 해 둔다 (현장 들어간 뒤 captureProbe 가 멈추지 않게)
    gl.setRenderTarget(probeLike(), 0)
    gl.render(scene, camera)
    gl.setRenderTarget(previous)
  } finally {
    all.forEach((o, i) => { o.visible = saved[i][0]; o.frustumCulled = saved[i][1] })
  }
}

/** 장면을 조금씩 나눠 한 번씩 그린다. 한 조각이 SLICE_MS 근처가 되도록 조각 크기를 조절하고, 조각 사이에 쉰다 */
export async function drawInSlices(gl, scene, camera, isStopped) {
  const all = drawables(scene)
  // 재질이 처음 나오는 물체를 앞쪽에 모은다 (같은 재질 물체는 셰이더가 이미 있어 빨리 그려진다)
  const seen = new Set(), first = [], rest = []
  for (const o of all) {
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    const fresh = mats.some((m) => !seen.has(m))
    mats.forEach((m) => seen.add(m))
    ;(fresh ? first : rest).push(o)
  }
  const order = [...first, ...rest]
  let i = 0, size = 4
  while (i < order.length) {
    if (isStopped()) return false
    const chunk = order.slice(i, i + size)
    const t = performance.now()
    drawOnly(gl, scene, camera, chunk, all)
    const dt = performance.now() - t
    i += chunk.length
    if (dt < SLICE_MS * 0.5) size = Math.min(size * 2, 512)
    else if (dt > SLICE_MS * 1.5) size = Math.max(1, size >> 1)
    await new Promise((r) => setTimeout(r, 16))
  }
  return true
}

/**
 * active 인 동안 모델 불러오기가 끝날 때마다(재질 수가 바뀔 때마다) 미리 컴파일하고, 끝나면 한 장만 그린다.
 * (안내·영상 화면은 frameloop 'never' 라서 여기서 그리는 것이 전부다)
 */
export default function ShaderWarmup({ active }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const advance = useThree((s) => s.advance)
  useEffect(() => {
    if (!active) return
    let stopped = false, busy = false, lastCount = -1, quietSince = 0
    // 이 동안은 화면을 그리지 않으므로(frameloop never) useFrame 대신 타이머로 확인한다
    const id = setInterval(() => {
      if (stopped || busy) return
      const loading = useProgress.getState().active
      let count = 0
      scene.traverse((o) => { if (o.material) count += Array.isArray(o.material) ? o.material.length : 1 })
      if (loading) { quietSince = 0; return }
      if (count === lastCount) return
      const now = performance.now()
      if (!quietSince) { quietSince = now; return }
      if (now - quietSince < QUIET_MS) return
      busy = true; lastCount = count; quietSince = 0
      const started = performance.now()
      warmShaders(gl, scene, camera, () => stopped)
        .then(async () => {
          const drawStart = performance.now()
          const done = await drawInSlices(gl, scene, camera, () => stopped)
          const sliceMs = performance.now() - drawStart
          if (import.meta.env.DEV) {
            window.__warmup = { materials: count, ms: Math.round(performance.now() - started), programs: gl.info.programs?.length }
          }
          if (stopped || !done) return
          // 다 준비된 뒤 장면 전체를 한 장 그린다 (안내 화면 뒤 배경)
          gl.shadowMap.needsUpdate = true
          const t = performance.now()
          advance(t); advance(t + 16)
          if (import.meta.env.DEV) Object.assign(window.__warmup, { sliceMs: Math.round(sliceMs), drawMs: Math.round(performance.now() - t) })
        })
        .catch(() => {})
        .finally(() => { busy = false })
    }, 250)
    return () => { stopped = true; clearInterval(id) }
  }, [active, gl, scene, camera, advance])
  return null
}
