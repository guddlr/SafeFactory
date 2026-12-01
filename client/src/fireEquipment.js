import { CanvasTexture, CatmullRomCurve3, CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, Texture, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Geometry references and source links are recorded in docs/visual-upgrade.md.
// Reference photos are not copied into the app; all meshes/labels are authored here.
const cache = new WeakMap()
const red = new MeshStandardMaterial({ name: 'fire_red_paint', color: '#a51219', roughness: 0.32, metalness: 0.22 })
const metal = new MeshStandardMaterial({ name: 'fire_stainless', color: '#a4acb0', roughness: 0.32, metalness: 0.8 })
const dark = new MeshStandardMaterial({ name: 'fire_rubber', color: '#242829', roughness: 0.8 })
const brass = new MeshStandardMaterial({ name: 'fire_brass', color: '#ab8844', metalness: 0.7, roughness: 0.3 })
const white = new MeshStandardMaterial({ name: 'fire_label_white', color: '#eee9db', roughness: 0.7 })
const green = new MeshStandardMaterial({ name: 'gauge_green', color: '#348a4d', roughness: 0.6 })
const yellow = new MeshStandardMaterial({ name: 'nozzle_yellow_plastic', color: '#dfb518', roughness: 0.45 })

function label(lines, color = '#263238', background = '#efece1', width = 512, height = 512) {
  let texture
  if (typeof document === 'undefined') texture = new Texture()
  else {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
    const ctx = canvas.getContext('2d')
    if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, width, height) }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    lines.forEach((line, i) => {
      ctx.fillStyle = color; ctx.font = `bold ${Math.min(height / (lines.length + 1), width / Math.max(2, line.length)) * 0.8}px "Malgun Gothic", sans-serif`
      ctx.fillText(line, width / 2, height * (i + 0.5) / lines.length, width * 0.9)
    })
    texture = new CanvasTexture(canvas); texture.colorSpace = SRGBColorSpace; texture.anisotropy = 4
  }
  return new MeshStandardMaterial({ name: 'fire_equipment_label', map: texture, roughness: 0.65, transparent: !background, depthWrite: !!background, polygonOffset: true, polygonOffsetFactor: -1 })
}

export function detailedFireEquipment(source, name) {
  if (cache.has(source)) return cache.get(source)
  const model = source.clone(true), body = model.getObjectByName('body')
  // Location placards removed; vessel operating labels remain.
  body.clear()
  const batches = new Map()
  function add(mat, geometry, pos = [0, 0, 0], rotation = [0, 0, 0]) {
    geometry.rotateX(rotation[0]); geometry.rotateY(rotation[1]); geometry.rotateZ(rotation[2]); geometry.translate(...pos)
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (g !== geometry) geometry.dispose()
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat).push(g)
  }
  const box = (mat, size, pos, r = 0.006) => add(mat, new RoundedBoxGeometry(...size, 1, Math.min(r, Math.min(...size) / 3)), pos)
  const cyl = (mat, radius, height, pos, front = false) => add(mat, new CylinderGeometry(radius, radius, height, 32), pos, front ? [Math.PI / 2, 0, 0] : [0, 0, 0])
  const tube = (mat, points, radius) => add(mat, new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 28, radius, 8, false))
  const sign = (mat, w, h, pos) => { const m = new Mesh(new PlaneGeometry(w, h), mat); m.position.set(...pos); body.add(m) }
  if (name === 'fire_ext') {
    box(red, [0.5, 0.04, 0.3], [0, 0.02, 0], 0.012)
    const sticker = label(['ABC  3.3 kg', '분말소화기', 'A   B   C', '안전핀 → 호스 → 레버', '점 검 표'], '#174680', '#eeeede', 512, 512)
    for (const x of [-0.12, 0.12]) {
      // Spun pressure vessel with domed shoulder, rolled foot ring and narrow neck.
      const profile = [[0, 0.048], [0.05, 0.048], [0.065, 0.055], [0.071, 0.07], [0.071, 0.31], [0.069, 0.33], [0.06, 0.35], [0.043, 0.367], [0.018, 0.38], [0.017, 0.399], [0, 0.399]].map((p) => new Vector2(...p))
      add(red, new LatheGeometry(profile, 48), [x, 0, 0])
      cyl(red, 0.068, 0.020, [x, 0.05, 0])
      add(red, new TorusGeometry(0.071, 0.0015, 5, 40), [x, 0.09, 0], [Math.PI / 2, 0, 0])
      cyl(brass, 0.018, 0.042, [x, 0.405, 0])
      // Two pressed-steel levers with a visible gap, valve and yellow pull ring.
      tube(red, [[x, 0.433, 0], [x + 0.035, 0.455, 0], [x + 0.074, 0.466, 0], [x + 0.085, 0.46, 0]], 0.0055)
      tube(red, [[x, 0.426, 0], [x + 0.04, 0.427, 0], [x + 0.075, 0.418, 0], [x + 0.088, 0.412, 0]], 0.0055)
      cyl(metal, 0.006, 0.035, [x + 0.012, 0.434, 0], true)
      const ring = new TorusGeometry(0.013, 0.0025, 6, 24)
      add(brass, ring, [x + 0.026, 0.436, 0.024])
      // Pressure gauge: bezel, white face, green working arc, graduations and needle.
      cyl(metal, 0.020, 0.012, [x, 0.409, 0.029], true)
      cyl(white, 0.017, 0.001, [x, 0.409, 0.036], true)
      add(green, new TorusGeometry(0.013, 0.0022, 4, 20, Math.PI * 0.6), [x, 0.409, 0.037], [0, 0, Math.PI * 0.2])
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.15 + i * 0.0875)
        box(dark, [0.001, 0.002, 0.001], [x + Math.cos(a) * 0.013, 0.409 + Math.sin(a) * 0.013, 0.038], 0)
      }
      box(dark, [0.0015, 0.012, 0.001], [x, 0.415, 0.039], 0)
      tube(dark, [[x - 0.018, 0.412, 0], [x - 0.079, 0.400, 0], [x - 0.095, 0.35, 0.006], [x - 0.093, 0.25, 0.012], [x - 0.084, 0.20, 0.016]], 0.006)
      add(yellow, new CylinderGeometry(0.007, 0.013, 0.065, 24), [x - 0.084, 0.158, 0.016])
      cyl(metal, 0.008, 0.018, [x - 0.084, 0.20, 0.016])
      add(metal, new CylinderGeometry(0.072, 0.072, 0.008, 48, 1, true), [x, 0.203, 0])
      // A curved label hugs the vessel instead of hovering in front of it.
      add(sticker, new CylinderGeometry(0.0715, 0.0715, 0.115, 32, 1, true, -1.05, 2.10), [x, 0.267, 0])
    }
  } else {
    // Yooksong IF-style cabinet: alarm panel above, wide hose compartment left,
    // narrow extinguisher compartment right, recessed pulls and gold lettering.
    box(metal, [0.75, 1.3, 0.18], [0, 1.55, 0.09], 0.01)
    box(dark, [0.704, 1.035, 0.004], [0, 1.44, 0.183], 0.004)
    box(metal, [0.509, 1.02, 0.014], [-0.09, 1.44, 0.191], 0.006)
    box(metal, [0.17, 1.02, 0.014], [0.26, 1.44, 0.191], 0.006)
    for (const x of [-0.363, 0.363]) box(metal, [0.023, 1.3, 0.024], [x, 1.55, 0.185])
    for (const y of [0.912, 2.188]) box(metal, [0.75, 0.024, 0.024], [0, y, 0.185])
    box(dark, [0.704, 0.007, 0.004], [0, 1.971, 0.183], 0.001)
    for (const y of [1.15, 1.77]) { box(metal, [0.022, 0.10, 0.025], [-0.35, y, 0.195]); cyl(dark, 0.003, 0.11, [-0.35, y, 0.21]) }
    for (const x of [-0.31, 0.20]) {
      box(dark, [0.030, 0.11, 0.003], [x, 1.45, 0.2])
      box(metal, [0.009, 0.085, 0.017], [x - 0.008, 1.45, 0.21])
    }
    // Red location indicator and manual alarm button.
    cyl(metal, 0.047, 0.009, [0, 2.12, 0.186], true)
    const lamp = new MeshStandardMaterial({ name: 'fire_indicator_light', color: '#bf1821', emissive: '#7c080e', emissiveIntensity: 0.6, roughness: 0.25 })
    add(lamp, new SphereGeometry(0.04, 24, 12).scale(1, 1, 0.45), [0, 2.12, 0.195])
    cyl(lamp, 0.011, 0.005, [0, 2.052, 0.186], true)
    cyl(red, 0.063, 0.009, [-0.23, 2.10, 0.187], true)
    cyl(white, 0.039, 0.004, [-0.23, 2.10, 0.194], true)
    cyl(red, 0.021, 0.005, [-0.23, 2.10, 0.198], true)
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y < 12) cyl(dark, 0.0035, 0.001, [0.23 + x * 0.014, 2.10 + y * 0.014, 0.182], true)
    sign(label(['소', '화', '전'], '#bd9c42', null, 256, 768), 0.10, 0.45, [-0.09, 1.52, 0.200])
    sign(label(['방 수 구'], '#bd9c42', null, 512, 128), 0.23, 0.060, [-0.09, 1.18, 0.201])
    sign(label(['소', '화', '기'], '#bd9c42', null, 256, 768), 0.085, 0.35, [0.275, 1.52, 0.200])
    // Retain the existing marked keep-clear area.
    box(red, [0.6, 0.02, 0.4], [0, 0.01, 0.35])
  }
  for (const [material, geometries] of batches) {
    const mesh = new Mesh(mergeGeometries(geometries), material); mesh.name = `fire_detail_${material.name}`
    mesh.castShadow = mesh.receiveShadow = true; body.add(mesh)
    geometries.forEach((g) => g.dispose())
  }
  model.userData.detailStats = { rebuilt: name }
  cache.set(source, model)
  return model
}
