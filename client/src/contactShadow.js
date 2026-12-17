import {
  Box3, Color, CustomBlending, MaxEquation, Mesh, OneFactor, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget,
} from 'three'
import { FACTORY_BOX } from './reflectionProbe.js'

// ── 바닥 접촉 그늘 (굽기) ─────────────────────────────────────────
// 라이트맵에는 공장 건물만 들어 있어서, 시나리오마다 놓이는 설비는 바닥에 닿은 곳의 그늘이 없어 떠 보인다.
// 장면을 다 불러온 뒤 바닥 바로 위에서 위쪽을 보는 직교 카메라로 '바닥에서 얼마나 가까운가'를 한 번 그리고
// 흐리게 해서, 바닥 위에 얇은 반투명 판으로 깐다. 매 프레임 비용은 판 하나를 그리는 것뿐이다.
// 움직이는 물체(지게차·작업자 등)는 그늘이 제자리에 남으면 안 되므로, 굽기 사이에 움직인 물체는 빼고 다시 굽는다.

const HEIGHT = 0.7        // 이 높이 안에 있는 물체 밑면만 그늘을 만든다 (m)
const TEXEL = 0.022       // 그늘 지도 한 칸 ≈ 2.2 cm
const OPACITY = 0.62
const LIFT = 0.004        // 바닥 위로 띄우는 높이 (겹침 깜빡임 방지)

const depthMaterial = new ShaderMaterial({
  uniforms: { uHeight: { value: HEIGHT } },
  vertexShader: /* glsl */`
    varying float vY;
    void main() {
      vec4 w = modelMatrix * vec4( position, 1.0 );
      vY = w.y;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  // 바닥에서 높이 0 → 1, HEIGHT → 0. 제곱해서 바닥에 닿은 곳만 진하게
  fragmentShader: /* glsl */`
    uniform float uHeight;
    varying float vY;
    void main() {
      float k = clamp( 1.0 - vY / uHeight, 0.0, 1.0 );
      gl_FragColor = vec4( vec3( k * k ), 1.0 );
    }`,
  side: 2,
})
// 가장 진한 값(가장 낮은 면)을 남긴다
depthMaterial.blending = CustomBlending
depthMaterial.blendEquation = MaxEquation
depthMaterial.blendSrc = depthMaterial.blendDst = OneFactor
depthMaterial.depthTest = false
depthMaterial.depthWrite = false

const blurMaterial = new ShaderMaterial({
  uniforms: { tMap: { value: null }, uStep: { value: new Vector2() } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tMap; uniform vec2 uStep; varying vec2 vUv;
    void main() {
      float w[5]; w[0] = 0.227027; w[1] = 0.1945946; w[2] = 0.1216216; w[3] = 0.054054; w[4] = 0.016216;
      float s = texture2D( tMap, vUv ).r * w[0];
      for ( int i = 1; i < 5; i++ ) {
        s += texture2D( tMap, vUv + uStep * float( i ) ).r * w[i];
        s += texture2D( tMap, vUv - uStep * float( i ) ).r * w[i];
      }
      gl_FragColor = vec4( vec3( s ), 1.0 );
    }`,
  depthTest: false,
  depthWrite: false,
})

const _box = new Box3()
/** 그늘에 넣을 물체인가: 보이고, 불투명하고, 사람·손이 아니고, 바닥에 붙은 납작한 표시(선·테이프)가 아닌 메시 */
function caster(o, moved) {
  if (!o.isMesh || o.isSkinnedMesh || moved.has(o) || o.userData.noContactShadow) return false
  const m = o.material
  if (!m || Array.isArray(m) || m.transparent || m.visible === false) return false
  for (let p = o; p; p = p.parent) if (!p.visible) return false
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
  _box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)
  if (_box.min.y > HEIGHT || _box.max.y < 0.04) return false // 공중에 있거나 바닥 표시
  // 공장 바닥 자체처럼 넓고 납작한 면은 제외
  return !(_box.max.y - _box.min.y < 0.04 && (_box.max.x - _box.min.x) * (_box.max.z - _box.min.z) > 4)
}

const _warmTarget = { current: null }
/** 접촉 그늘 굽기용 셰이더를 미리 컴파일한다 (ShaderWarmup). 렌더 타깃 종류가 같아야 같은 셰이더가 된다 */
export function warmContactShaders(gl) {
  const scene = new Scene()
  const g = new PlaneGeometry(1, 1)
  scene.add(new Mesh(g, depthMaterial), new Mesh(g, blurMaterial))
  _warmTarget.current ??= new WebGLRenderTarget(4, 4, { depthBuffer: false })
  const previous = gl.getRenderTarget()
  try {
    gl.setRenderTarget(_warmTarget.current)
    return gl.compileAsync(scene, new OrthographicCamera()).finally(() => g.dispose())
  } finally {
    gl.setRenderTarget(previous)
  }
}

export function createContactShadow({ box = FACTORY_BOX, floorY = 0 } = {}) {
  const w = box.max[0] - box.min[0], d = box.max[2] - box.min[2]
  const size = [Math.min(2048, Math.ceil(w / TEXEL)), Math.min(2048, Math.ceil(d / TEXEL))]
  const targets = [0, 1].map(() => new WebGLRenderTarget(size[0], size[1], { depthBuffer: false }))
  const camera = new OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 0, 50)
  // 바닥에서 위를 본다. 화면 위쪽 = -z (그림자 판의 텍스처 방향과 맞춤)
  camera.position.set((box.min[0] + box.max[0]) / 2, floorY - 1, (box.min[2] + box.max[2]) / 2)
  camera.up.set(0, 0, -1)
  camera.lookAt(camera.position.x, floorY + 10, camera.position.z)
  camera.updateMatrixWorld(true)

  const material = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: OPACITY, alphaMap: targets[0].texture, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const plane = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), material)
  plane.position.set(camera.position.x, floorY + LIFT, camera.position.z)
  plane.renderOrder = 1
  plane.visible = false
  plane.userData.noContactShadow = true
  plane.raycast = () => {}
  // 뒤집힌 텍스처 방향 보정: 위에서 보는 판과 아래에서 찍은 그림은 x 가 거울상
  targets.forEach((t) => { t.texture.repeat.set(-1, 1); t.texture.offset.set(1, 0) })

  const blurScene = new Scene()
  const quad = new Mesh(new PlaneGeometry(2, 2), blurMaterial)
  quad.frustumCulled = false
  blurScene.add(quad)
  const blurCamera = new OrthographicCamera()

  const moved = new Set()
  const last = new Map()
  let casters = new Set()

  /** 마지막으로 본 뒤 움직인 메시를 찾아 영구히 뺀다. 새로 빠진 게 있으면 true */
  function sweep(scene) {
    let changed = false
    scene.traverse((o) => {
      if (!o.isMesh || moved.has(o)) return
      const e = o.matrixWorld.elements
      const key = e[12] * 7.1 + e[13] * 3.3 + e[14] * 1.7 + e[0] + e[2] * 5.3 + e[5] * 2.9 + e[8] * 4.1
      const prev = last.get(o)
      if (prev !== undefined && Math.abs(prev - key) > 1e-4 && casters.has(o)) { moved.add(o); changed = true }
      last.set(o, key)
    })
    return changed
  }

  function bake(gl, scene) {
    scene.updateMatrixWorld()
    casters = new Set()
    scene.traverse((o) => { if (caster(o, moved)) casters.add(o) })
    const hidden = []
    scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.visible && !casters.has(o)) { o.visible = false; hidden.push(o) } })
    const prev = { target: gl.getRenderTarget(), override: scene.overrideMaterial, bg: scene.background, fog: scene.fog, autoClear: gl.autoClear, shadow: gl.shadowMap.autoUpdate }
    scene.overrideMaterial = depthMaterial
    scene.background = null
    scene.fog = null
    gl.shadowMap.autoUpdate = false
    gl.autoClear = true
    const clearColor = gl.getClearColor(new Color())
    const clearAlpha = gl.getClearAlpha()
    gl.setClearColor(0x000000, 1)
    gl.setRenderTarget(targets[0])
    gl.render(scene, camera)
    hidden.forEach((o) => { o.visible = true })
    scene.overrideMaterial = prev.override
    scene.background = prev.bg
    scene.fog = prev.fog
    // 가로·세로 흐림 두 번 (≈ 반경 15 cm)
    for (let i = 0; i < 2; i++) {
      const r = i === 0 ? 2.2 : 1.2
      blurMaterial.uniforms.tMap.value = targets[0].texture
      blurMaterial.uniforms.uStep.value.set(r / size[0], 0)
      gl.setRenderTarget(targets[1]); gl.render(blurScene, blurCamera)
      blurMaterial.uniforms.tMap.value = targets[1].texture
      blurMaterial.uniforms.uStep.value.set(0, r / size[1])
      gl.setRenderTarget(targets[0]); gl.render(blurScene, blurCamera)
    }
    gl.setRenderTarget(prev.target)
    gl.setClearColor(clearColor, clearAlpha)
    gl.autoClear = prev.autoClear
    gl.shadowMap.autoUpdate = prev.shadow
    plane.visible = true
    return casters.size
  }

  function dispose() {
    targets.forEach((t) => t.dispose())
    plane.geometry.dispose(); material.dispose(); quad.geometry.dispose()
  }

  return { plane, bake, sweep, dispose, moved, target: targets[0] }
}
