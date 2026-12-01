import { DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace } from 'three'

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
function noise(x, y, period) {
  const ix = Math.floor(x), iy = Math.floor(y)
  const fx = x - ix, fy = y - iy
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  const n = (dx, dy) => hash((ix + dx) % period, (iy + dy) % period)
  return (n(0, 0) * (1 - u) + n(1, 0) * u) * (1 - v) + (n(0, 1) * (1 - u) + n(1, 1) * u) * v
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
    for (const [data, value] of [[color, c], [rough, r], [bump, h]]) {
      data[at] = data[at + 1] = data[at + 2] = clamp(value); data[at + 3] = 255
    }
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

export function refineSurfaces(model) {
  model.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || o.material.isMeshBasicMaterial) return
    const src = o.material, name = src.name ?? ''
    // Keep all instruction labels, hazard markings and character textures intact.
    if (src.map) return
    let kind, color, metalness, bumpScale = 0.002, metres = 1
    if (name === 'floor_epoxy_green') { kind = 'floor'; color = '#83978b'; metalness = 0; bumpScale = 0.006; metres = 4 }
    else if (name === 'wall_panel') { kind = 'wall'; color = '#d3d2c8'; metalness = 0.05; bumpScale = 0.012 }
    else if (name === 'roof_panel') { kind = 'wall'; color = '#babdb7'; metalness = 0.1; bumpScale = 0.008 }
    else if (/press_green|press_green_dark/.test(name)) { kind = 'paint'; color = name.endsWith('_dark') ? '#5f7368' : '#879b8c'; metalness = 0.18; metres = 0.8 }
    else if (name === 'stock_millscale') { kind = 'millscale'; metalness = .65; bumpScale = .0003; metres = .4 }
    else if (/steel|chrome|stainless|aluminum|ladder_alu|motor_metal/.test(name)) { kind = 'metal'; metalness = /dark/.test(name) ? 0.45 : 0.8; bumpScale = 0.00015; metres = 0.6 }
    else if (/wood|bench_top/.test(name)) { kind = 'wood'; metalness = 0; bumpScale = 0.001; metres = 0.7 }
    else if (/cardboard|paper/.test(name)) { kind = 'cardboard'; metalness = 0; bumpScale = 0.0005; metres = 0.4 }
    else if (/wire_mesh|net_green/.test(name)) { kind = 'wire'; metalness = 0.6; bumpScale = 0; metres = 0.32 }
    else if (/checker_plate/.test(name)) { kind = 'checker'; metalness = 0.65; bumpScale = 0.002; metres = 0.16 }
    else if (/machined|bar_stock|workpiece|brass|copper|rim_grey|tool_flute|table_top|guard_alu/.test(name)) { kind = 'metal'; metalness = 0.8; bumpScale = 0.00012; metres = 0.3 }
    else if (/rubber|tire|belt|^black$|cable|forklift_black/.test(name)) { kind = 'rubber'; metalness = 0; bumpScale = 0.0005; metres = 0.3 }
    else if (/plastic|tote|bin_inside|jug_|cap_black|breaker_|button_|btn_|ladder_cap/.test(name)) { kind = 'plastic'; metalness = 0; bumpScale = 0.0002; metres = 0.35 }
    else if (/fabric|bag_|rag|blanket/.test(name)) { kind = 'fabric'; metalness = 0; bumpScale = 0.0008; metres = 0.15 }
    else if (/concrete|pit_wall/.test(name)) { kind = 'concrete'; metalness = 0; bumpScale = 0.003; metres = 1 }
    else if (name === 'weld_curtain') { kind = 'curtain'; metalness = 0; bumpScale = 0.012; metres = 1.6 }
    else if (name === 'stretch_wrap') { kind = 'wrap'; metalness = 0; bumpScale = 0.0005; metres = 0.5 }
    // Preserve optical/emissive surfaces and safety graphics; every other solid
    // receives restrained powder-coat microtexture without changing its color.
    else if (src.transparent || src.emissive?.getHex() || /label|sign|sticker|stripe|decal|ink|screen|lamp|light|glass|water|tape/.test(name)) return
    else { kind = 'paint'; metalness = Math.max(src.metalness ?? 0, 0.08); bumpScale = 0.0005; metres = 0.6 }
    if (!materials.has(src)) {
      const m = src.clone()
      Object.assign(m, surfaceMaps(kind))
      if (color) m.color.set(color)
      m.metalness = metalness; m.roughness = 1; m.bumpScale = bumpScale
      m.flatShading = false
      if (kind === 'wire') { m.transparent = false; m.opacity = 1; m.alphaTest = 0.5; m.depthWrite = true }
      m.envMapIntensity = kind === 'metal' ? 0.85 : 0.55
      materials.set(src, m)
    }
    o.material = materials.get(src)
    o.geometry = projectedGeometry(o.geometry, metres)
  })
  return model
}
