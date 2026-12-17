import { Color, DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace, Vector2 } from 'three'
import { scannedMaps } from './scannedMaps.js'

// Original, deterministic surface maps. No remote fetches or image assets are required.
const maps = new Map()
const materials = new WeakMap()
const geometries = new WeakMap()
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)))
const hash = (x, y) => {
  let n = Math.imul(x + 43, 374761393) ^ Math.imul(y + 71, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295
}
// 픽셀마다 수십만 번 불리므로 클로저·배열을 만들지 않는다 (예전 구현과 결과는 같음)
function noise(x, y, period) {
  const ix = Math.floor(x), iy = Math.floor(y)
  const fx = x - ix, fy = y - iy
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  const x0 = ix % period, x1 = (ix + 1) % period, y0 = iy % period, y1 = (iy + 1) % period
  return (hash(x0, y0) * (1 - u) + hash(x1, y0) * u) * (1 - v) + (hash(x0, y1) * (1 - u) + hash(x1, y1) * u) * v
}

export function surfaceMaps(kind) {
  if (maps.has(kind)) return maps.get(kind)
  const size = kind === 'floor' ? 512 : 256
  const color = new Uint8Array(size * size * 4), rough = new Uint8Array(color.length), bump = new Uint8Array(color.length)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size
    const broad = noise(u * 8, v * 8, 8), fine = hash(x, y)
    let c = 236 + (broad - 0.5) * 15 + (fine - 0.5) * 5
    let r = 170 + (broad - 0.5) * 65, h = 128 + (fine - 0.5) * 36
    if (kind === 'floor') {
      // Subtle roller variation and sparse scuffs; no false puddles or hazards.
      const scuff = Math.max(0, noise(u * 64, v * 4, 64) - 0.72)
      c -= scuff * 62
      r = 145 + broad * 65 + scuff * 80
      h = 126 + (fine - 0.5) * 24 + (broad - 0.5) * 10
    } else if (kind === 'wall') {
      const seam = x < 2 || x > size - 3
      c = seam ? 160 : 242 + (broad - 0.5) * 8 + (fine - 0.5) * 3
      h = seam ? 45 : 160 + (fine - 0.5) * 9
      r = 206 + (broad - 0.5) * 22
    } else if (kind === 'metal') {
      c = 243 + (noise(u * 4, v * 128, 128) - 0.5) * 4
      r = 130 + (noise(u * 4, v * 128, 128) - 0.5) * 16
      h = 128 + (fine - 0.5) * 12
    } else if (kind === 'millscale') {
      c = 217 + (broad - .5) * 35 + (fine - .5) * 9
      r = 175 + broad * 40; h = 128 + (broad-.5)*22 + (fine-.5)*18
    } else if (kind === 'paint') {
      c = 244 + (broad - 0.5) * 9
      r = 161 + (broad - 0.5) * 35
      h = 128 + (fine - 0.5) * 28
    } else if (kind === 'wood') {
      const grain = noise(u * 8, v * 128, 128)
      const ring = Math.sin(v * Math.PI * 100 + noise(u * 4, v * 8, 8) * 10)
      c = 215 + grain * 23 + ring * 10; r = 225 + grain * 20; h = 128 + ring * 18 + (fine - 0.5) * 14
    } else if (kind === 'cardboard') {
      c = 238 + (broad - 0.5) * 14 + (fine - 0.5) * 16
      r = 232 + fine * 18; h = 128 + (fine - 0.5) * 32
    } else if (kind === 'belt') {
      // Fine woven PVC, lengthwise roller tracks and a narrow diagonal splice.
      const track = noise(u * 3, v * 45, 45)
      const grain = Math.sin(y * Math.PI / 2) * Math.cos(x * Math.PI / 2)
      const seam = Math.abs(u - .38 - .18 * v) < .006
      const edge = Math.abs(v - .5) > .47
      c = 202 + 26 * track + 22 * (fine - .5) + 17 * broad - (edge ? 45 : seam ? 35 : 0)
      h = 128 + grain * 35 + fine * 22 - (seam ? 60 : 0)
      r = 172 + 30 * track + 24 * fine
    } else if (kind === 'rubber') {
      c = 240 + (fine - 0.5) * 9; r = 218 + broad * 22; h = 128 + (fine - 0.5) * 40
    } else if (kind === 'plastic') {
      c = 248 + (broad - 0.5) * 6; r = 150 + broad * 32; h = 128 + (fine - 0.5) * 10
    } else if (kind === 'fabric') {
      const weave = ((x % 4 < 2) !== (y % 4 < 2)) ? 1 : -1
      c = 236 + weave * 8 + (fine - 0.5) * 8; r = 235; h = 128 + weave * 32
    } else if (kind === 'concrete') {
      c = 227 + (broad - 0.5) * 27 + (fine - 0.5) * 18; r = 235; h = 128 + (fine - 0.5) * 65
    } else if (kind === 'wire') {
      c = 240; r = 155; h = 128
    } else if (kind === 'checker') {
      const dx = x % 64 - 32, dy = y % 64 - 32
      const raised = Math.abs(dx + dy) < 4 && Math.abs(dx - dy) < 25
      c = raised ? 252 : 224; r = raised ? 130 : 180; h = raised ? 210 : 80
    } else if (kind === 'curtain') {
      const folds = Math.sin(u * Math.PI * 16)
      c = 230 + folds * 15; r = 170 + broad * 20; h = 128 + folds * 70
    } else if (kind === 'wrap') {
      c = 250; r = 70 + noise(u * 4, v * 128, 128) * 50; h = 128 + Math.sin(v * Math.PI * 80) * 15
    }
    const at = (y * size + x) * 4
    const cc = clamp(c), rr = clamp(r), hh = clamp(h)
    color[at] = color[at + 1] = color[at + 2] = cc; color[at + 3] = 255
    rough[at] = rough[at + 1] = rough[at + 2] = rr; rough[at + 3] = 255
    bump[at] = bump[at + 1] = bump[at + 2] = hh; bump[at + 3] = 255
    if (kind === 'wire') color[at + 3] = x % 32 < 3 || y % 32 < 3 ? 255 : 0
  }
  const texture = (data, srgb = false) => {
    const t = new DataTexture(data, size, size, RGBAFormat)
    t.wrapS = t.wrapT = RepeatWrapping
    t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true
    t.anisotropy = 4
    if (srgb) t.colorSpace = SRGBColorSpace
    t.needsUpdate = true
    return t
  }
  const out = { map: texture(color, true), roughnessMap: texture(rough), bumpMap: texture(bump) }
  maps.set(kind, out)
  return out
}

const SURFACE_KINDS = ['paint', 'metal', 'rubber', 'plastic', 'wood', 'cardboard', 'fabric', 'millscale', 'checker', 'wire', 'concrete', 'wall', 'curtain', 'wrap', 'floor']

/** 선택 화면처럼 한가할 때 질감을 한 종류씩 미리 만들어 둔다 → 현장 진입 시 멈춤이 줄어든다. 반환값: 중단 함수 */
export function warmSurfaceMaps() {
  let i = 0, id = null, stopped = false
  const idle = typeof requestIdleCallback === 'function' ? requestIdleCallback : (fn) => setTimeout(fn, 60)
  const cancel = typeof cancelIdleCallback === 'function' ? cancelIdleCallback : clearTimeout
  const step = () => {
    if (stopped) return
    while (i < SURFACE_KINDS.length && maps.has(SURFACE_KINDS[i])) i++
    if (i >= SURFACE_KINDS.length) return
    surfaceMaps(SURFACE_KINDS[i++])
    id = idle(step)
  }
  id = idle(step)
  return () => { stopped = true; if (id != null) cancel(id) }
}

// Imported procedural GLBs have no surface UVs. Project by face direction in metres
// so a large wall and a small panel keep a consistent texture scale.
export function projectedGeometry(source, metres = 1) {
  let byScale = geometries.get(source)
  if (!byScale) { byScale = new Map(); geometries.set(source, byScale) }
  if (byScale.has(metres)) return byScale.get(metres)
  const g = source.index ? source.toNonIndexed() : source.clone()
  if (!g.attributes.normal) g.computeVertexNormals()
  const p = g.attributes.position, n = g.attributes.normal
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i))
    uv[i * 2] = (nx > ny && nx > nz ? p.getZ(i) : p.getX(i)) / metres
    uv[i * 2 + 1] = (ny > nx && ny > nz ? p.getZ(i) : p.getY(i)) / metres
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  byScale.set(metres, g)
  return g
}

// 사용감: 윗면에 쌓인 먼지(밝고 거칠게) + 바닥 가까이 묻은 때(어둡게).
// 월드 좌표 노이즈로 얼룩지게 해서 같은 물체를 여러 개 놓아도 반복이 덜 보인다.
// 물웅덩이·기름 같은 '위험 요소로 오인될' 표현은 넣지 않는다 (무광·저대비만).
const WEAR = {
  paint: [0.22, 0.32], metal: [0.12, 0.28], millscale: [0.1, 0.2], checker: [0.18, 0.3],
  plastic: [0.14, 0.18], rubber: [0.12, 0.1], wood: [0.16, 0.22], cardboard: [0.1, 0.12],
  concrete: [0.08, 0.18], fabric: [0.08, 0.1], wall:[0,.62], structural:[.14,.38],
}
const DUST = new Color('#b9b2a2')
const WEAR_VERTEX = /* glsl */`
mat4 wearMatrix = modelMatrix;
#ifdef USE_INSTANCING
  wearMatrix = wearMatrix * instanceMatrix;
#endif
vWearPos = (wearMatrix * vec4(transformed, 1.0)).xyz;
vWearN = normalize(mat3(wearMatrix) * objectNormal);`
const WEAR_FRAGMENT = /* glsl */`
float wearN = wearNoise(vWearPos.xz * 2.3 + vWearPos.y * 1.7) * 0.65 + wearNoise(vWearPos.xz * 9.0) * 0.35;
float wearDust = smoothstep(0.6, 0.97, vWearN.y) * uWear.x * smoothstep(0.25, 0.75, wearN);
float wearLow = (1.0 - smoothstep(0.02, 0.38, vWearPos.y)) * uWear.y * (0.55 + 0.45 * wearN);
diffuseColor.rgb = mix(diffuseColor.rgb, uDust, wearDust);
diffuseColor.rgb *= 1.0 - wearLow;
#ifdef FRAME_PAINT
  float chips = smoothstep(.69,.86, wearNoise((vWearPos.xz + vWearPos.y * vec2(.18,1.)) * 58.));
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.22,.20,.17),chips*(.12+.8*wearLow));
#endif`
const WEAR_PARS = /* glsl */`
varying vec3 vWearPos; varying vec3 vWearN; uniform vec2 uWear; uniform vec3 uDust;
float wearHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wearNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wearHash(i), wearHash(i + vec2(1, 0)), f.x), mix(wearHash(i + vec2(0, 1)), wearHash(i + vec2(1, 1)), f.x), f.y); }`

function addWear(m, kind) {
  const amount = WEAR[kind]
  if (!amount) return
  m.userData.wear = amount
  if (kind === 'structural') m.defines = {...m.defines, FRAME_PAINT:1}
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWear = { value: new Vector2(...amount) }
    shader.uniforms.uDust = { value: DUST }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWearPos; varying vec3 vWearN;')
      .replace('#include <project_vertex>', `#include <project_vertex>${WEAR_VERTEX}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${WEAR_PARS}`)
      .replace('#include <map_fragment>', `#include <map_fragment>${WEAR_FRAGMENT}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 1.0, wearDust * 1.6);')
  }
  m.customProgramCacheKey = () => 'wear1'
}

// 바닥: 스캔 텍스처(7 m 반복)의 반복이 넓은 바닥에서 바둑판처럼 보이지 않게, 월드 좌표 노이즈로
// 수 m 크기의 옅은 밝기 얼룩과 통로 방향(z)으로 길게 난 무광 통행 자국을 곱한다. 텍스처를 더 읽지 않는다.
// 기름·물 같은 위험 요소로 오인되지 않게 반사는 늘리지 않고(거칠기만 ↑), 대비는 ±7 % 안쪽으로 둔다.
const FLOOR_PARS = /* glsl */`
varying vec3 vFloorPos;
float floorHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float floorNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(floorHash(i), floorHash(i + vec2(1, 0)), f.x), mix(floorHash(i + vec2(0, 1)), floorHash(i + vec2(1, 1)), f.x), f.y); }`
const FLOOR_FRAGMENT = /* glsl */`
float floorBig = floorNoise(vFloorPos.xz * 0.23) * 0.6 + floorNoise(vFloorPos.xz * 0.61 + 17.0) * 0.4;
float floorScuff = smoothstep(0.66, 0.92, floorNoise(vec2(vFloorPos.x * 2.6, vFloorPos.z * 0.11) + 5.0));
diffuseColor.rgb *= 1.0 + (floorBig - 0.5) * 0.13 - floorScuff * 0.05;`
function addFloorMacro(m) {
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFloorPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFloorPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${FLOOR_PARS}`)
      .replace('#include <map_fragment>', `#include <map_fragment>${FLOOR_FRAGMENT}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = min(1.0, roughnessFactor + floorScuff * 0.06 + abs(floorBig - 0.5) * 0.05);')
  }
  m.customProgramCacheKey = () => 'floor-macro1'
}

export function refineSurfaces(model) {
  // 금속도는 0(비금속: 페인트·산화 피막·주물 도장) 또는 1(맨 금속)만 쓴다. 중간값은 실제 재료에 없어 CG처럼 보인다.
  model.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || o.material.isMeshBasicMaterial) return
    const src = o.material, name = src.name ?? ''
    // Keep all instruction labels, hazard markings and character textures intact.
    if (src.map) return
    let kind, color, metalness, bumpScale = 0.002, metres = 1
    if (name === 'belt_green') { kind = 'belt'; color = '#194c41'; metalness = 0; bumpScale = .00035 }
    else if (name === 'floor_epoxy_green') { kind = 'floor'; color = '#83978b'; metalness = 0; bumpScale = 0.006; metres = 4 }
    else if (name === 'wall_panel') { kind = 'wall'; color = '#d3d2c8'; metalness = 0; bumpScale = 0.012 }
    else if (name === 'roof_panel') { kind = 'wall'; color = '#babdb7'; metalness = 0; bumpScale = 0.008 }
    else if (/press_green|press_green_dark/.test(name)) { kind = 'paint'; color = name.endsWith('_dark') ? '#5f7368' : '#879b8c'; metalness = 0; metres = 0.8 }
    else if (name === 'stock_millscale') { kind = 'millscale'; metalness = 0; bumpScale = .0003; metres = .4 }
    else if (/cast_iron/.test(name)) { kind = 'metal'; color = '#5d6163'; metalness = 0; bumpScale = 0.0004; metres = 0.5 }
    else if (o.name === 'steel') { kind = 'structural'; metalness = 0; color='#49565a'; metres=.65 }
    else if (/steel|chrome|stainless|aluminum|ladder_alu|motor_metal/.test(name)) { kind = 'metal'; metalness = /dark/.test(name) ? 0 : 1; bumpScale = 0.00015; metres = 0.6 }
    else if (/wood|bench_top/.test(name)) { kind = 'wood'; metalness = 0; bumpScale = 0.001; metres = 0.7 }
    else if (/cardboard|paper/.test(name)) { kind = 'cardboard'; metalness = 0; bumpScale = 0.0005; metres = 0.4 }
    else if (/wire_mesh|net_green/.test(name)) { kind = 'wire'; metalness = 1; bumpScale = 0; metres = 0.32 }
    else if (/checker_plate/.test(name)) { kind = 'checker'; metalness = 1; bumpScale = 0.002; metres = 0.16 }
    else if (/machined|bar_stock|workpiece|brass|copper|rim_grey|tool_flute|table_top|guard_alu/.test(name)) { kind = 'metal'; metalness = 1; bumpScale = 0.00012; metres = 0.3 }
    else if (/rubber|tire|belt|^black$|cable|forklift_black/.test(name)) { kind = 'rubber'; metalness = 0; bumpScale = 0.0005; metres = 0.3 }
    else if (/plastic|tote|bin_inside|jug_|cap_black|breaker_|button_|btn_|ladder_cap/.test(name)) { kind = 'plastic'; metalness = 0; bumpScale = 0.0002; metres = 0.35 }
    else if (/fabric|bag_|rag|blanket/.test(name)) { kind = 'fabric'; metalness = 0; bumpScale = 0.0008; metres = 0.15 }
    else if (/concrete|pit_wall/.test(name)) { kind = 'concrete'; metalness = 0; bumpScale = 0.003; metres = 1 }
    else if (name === 'weld_curtain') { kind = 'curtain'; metalness = 0; bumpScale = 0.012; metres = 1.6 }
    else if (name === 'stretch_wrap') { kind = 'wrap'; metalness = 0; bumpScale = 0.0005; metres = 0.5 }
    // Preserve optical/emissive surfaces and safety graphics; every other solid
    // receives restrained powder-coat microtexture without changing its color.
    else if (src.transparent || src.emissive?.getHex() || /label|sign|sticker|stripe|decal|ink|screen|lamp|light|glass|water|tape/.test(name)) return
    else { kind = 'paint'; metalness = (src.metalness ?? 0) >= 0.9 ? 1 : 0; bumpScale = 0.0005; metres = 0.6 }
    // 스캔 골강판 텍스처 한 장 ≈ 2.5 m (골 간격 약 8 cm)
    if ((name === 'wall_panel' || name === 'roof_panel') && scannedMaps('wall')) metres = 2.5
    if (name === 'floor_epoxy_green' && scannedMaps('floor')) metres = 7 // 넓게 깔아 반복 무늬가 덜 보이게
    if (!materials.has(src)) {
      const m = src.clone()
      Object.assign(m, surfaceMaps(kind === 'structural' ? 'paint' : kind))
      if (color) m.color.set(color)
      m.metalness = metalness; m.roughness = 1; m.bumpScale = bumpScale
      m.flatShading = false
      if (kind === 'wire') { m.transparent = false; m.opacity = 1; m.alphaTest = 0.5; m.depthWrite = true }
      m.envMapIntensity = kind === 'metal' ? 0.85 : 0.55
      // 큰 면(바닥·벽·지붕·콘크리트)은 실제 스캔 텍스처로 (브라우저·고품질일 때)
      const scanKind = name === 'roof_panel' ? 'wall' : kind
      const scan = ['floor', 'wall', 'concrete'].includes(scanKind) ? scannedMaps(scanKind) : null
      if (scan) {
        Object.assign(m, scan)
        m.bumpMap = null
        const ns = kind === 'floor' ? 0.17 : kind === 'concrete' ? 0.8 : 0.9
        m.normalScale = new Vector2(ns, ns)
        // 바닥은 반무광 에폭시: 광택 얼룩이 '젖은 바닥(미끄럼 위험)'으로 오인되지 않도록 충분히 거칠게
        m.roughness = kind === 'floor' ? 0.92 : kind === 'concrete' ? 1 : 0.85
        if (kind === 'floor') m.color.set('#788c83')
      }
      addWear(m, kind)
      if (kind === 'floor') addFloorMacro(m)
      materials.set(src, m)
    }
    o.material = materials.get(src)
    if (!o.geometry.userData.beltUV) o.geometry = projectedGeometry(o.geometry, metres)
  })
  return model
}
