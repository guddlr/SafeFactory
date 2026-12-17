import { Float32BufferAttribute, SRGBColorSpace, TextureLoader } from 'three'
import { FACTORY_LIGHTMAP, factoryLightmapLayout } from './lightmapUV.js'

// Blender 로 미리 구운 간접광(바닥·벽·천장 사이의 바운스)을 공장 건물에 입힌다.
// 굽기: client/tools/export-lightmap-scene.mjs → tools/3d/bake_factory_lightmap.py
// 직접광과 그림자는 여전히 실시간이고, 라이트맵은 '튄 빛'만 더한다.
const BASE = '/lightmaps/'
// 라이트맵이 하늘·바운스를 맡으므로 같은 역할의 환경광(IBL) 비중을 줄인다 (이중 계산 방지)
const ENV_SCALE = 0.2
// 반구광(전역)이 이미 고르게 깔아 주는 바닥 밝기를 빼고, 위치에 따른 차이만 남도록 굽기 값을 줄여 더한다
const LIGHTMAP_SCALE = 0.55
let meta = null

function loadMeta() {
  meta ??= fetch(`${BASE}factory_lightmap.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
  return meta
}

/** 굽기 때와 같은 삼각형 순서·좌표로 uv1 을 계산 (refineSurfaces 가 만든 비인덱스 지오메트리에 한 번만) */
function ensureUV1(mesh, name) {
  const g = mesh.geometry
  if (g.attributes.uv1) return true
  if (g.index) return false
  mesh.updateWorldMatrix(true, false)
  const world = g.attributes.position.clone().applyMatrix4(mesh.matrixWorld)
  g.setAttribute('uv1', new Float32BufferAttribute(factoryLightmapLayout(name, world.array).uv, 2))
  return true
}

/** env: refineSurfaces 를 거친 공장 장면 복제본. 텍스처는 비동기로 붙는다 */
export function applyFactoryLightmap(env) {
  const targets = []
  for (const name of Object.keys(FACTORY_LIGHTMAP.meshes)) {
    const mesh = env.getObjectByName(name)
    if (!mesh?.isMesh || Array.isArray(mesh.material) || !ensureUV1(mesh, name)) continue
    const surface = mesh.material
    mesh.material = surface.clone() // 같은 재질을 쓰는 다른 모델(uv1 없음)에 번지지 않게
    // Three.js leaves shader callbacks out of clone(). Keep the wall's
    // base staining when the secondary UV channel and indirect map arrive.
    mesh.material.onBeforeCompile = surface.onBeforeCompile
    mesh.material.customProgramCacheKey = surface.customProgramCacheKey
    targets.push([name, mesh.material])
  }
  if (!targets.length) return env
  loadMeta().then((m) => {
    if (!m) return
    const loader = new TextureLoader()
    for (const [name, material] of targets) {
      const f = m.files?.[name]
      if (!f) continue
      loader.load(`${BASE}${f.file}?v=${m.version}`, (tex) => {
        tex.colorSpace = SRGBColorSpace
        tex.channel = 1
        material.lightMap = tex
        material.lightMapIntensity = f.intensity * LIGHTMAP_SCALE
        material.envMapIntensity *= ENV_SCALE
        material.needsUpdate = true
      })
    }
  })
  return env
}
