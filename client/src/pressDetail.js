import { BoxGeometry, CatmullRomCurve3, CylinderGeometry, Group, Mesh, MeshStandardMaterial, TubeGeometry, Vector3 } from 'three'
import { filletBox, filletCylinder } from './bevel.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const cache = new WeakMap()

// Enhance the visual body while retaining every original functional parent node.
// Geometry is shared by all presses; static small parts are batched by material.
export function detailedPress(source) {
  if (cache.has(source)) return cache.get(source)
  const model = source.clone(true)
  const body = model.getObjectByName('body')
  const batches = new Map()
  const original = (name) => { let m; model.traverse((o) => { if (o.isMesh && o.material.name === name) m = o.material }); return m }
  const green = original('press_green'), darkGreen = original('press_green_dark')
  const metal = new MeshStandardMaterial({ name: 'press_machined_steel', color: '#b1b8ba', metalness: 0.85, roughness: 0.32 })
  const dark = new MeshStandardMaterial({ name: 'press_dark_steel', color: '#44494a', metalness: 0.6, roughness: 0.55 })
  const rubber = new MeshStandardMaterial({ name: 'press_hose', color: '#252827', roughness: 0.85 })
  const fastener = new MeshStandardMaterial({ name: 'press_fastener_chrome', color: '#bbc0bc', metalness: 0.8, roughness: 0.36 })
  function add(material, geometry, pos = [0, 0, 0], rotation = null) {
    if (rotation) { geometry.rotateX(rotation[0]); geometry.rotateY(rotation[1]); geometry.rotateZ(rotation[2]) }
    geometry.translate(...pos)
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (g !== geometry) geometry.dispose()
    if (!batches.has(material)) batches.set(material, [])
    batches.get(material).push(g)
  }
  const box = (mat, size, pos, radius = 0.01) => add(mat, filletBox(size, mat, Math.min(radius, Math.min(...size) / 3)), pos)
  // 큰 원통(플라이휠·크랭크 하우징)만 마개 모서리를 둥글게, 볼트 같은 작은 원통은 정점 절약
  const cyl = (mat, radius, height, pos, rot = [0, 0, 0], segments = 32) => add(mat, radius > 0.05 ? filletCylinder(radius, height, mat, segments) : new CylinderGeometry(radius, radius, height, segments), pos, rot)
  const bolt = (x, y, z, axis = 'z') => {
    const rot = axis === 'x' ? [0, 0, Math.PI / 2] : axis === 'y' ? [0, 0, 0] : [Math.PI / 2, 0, 0]
    cyl(dark, 0.024, 0.005, [x, y, z], rot, 16)
    cyl(fastener, 0.016, 0.017, [x, y, z], rot, 6)
  }

  // Replace just the painted castings with radiused geometry, using the same envelope.
  const replace = []
  body.traverse((o) => { if (o.isMesh && [green, darkGreen].includes(o.material)) replace.push(o) })
  replace.forEach((o) => o.removeFromParent())
  for (const s of [-1, 1]) {
    box(green, [0.24, 0.47, 1.25], [s * 0.36, 0.235, -0.08], 0.028)
    box(darkGreen, [0.3, 0.08, 1.45], [s * 0.38, 0.04, -0.08], 0.012)
    for (const z of [-0.66, 0.49]) bolt(s * 0.38, 0.09, z, 'y')
    box(darkGreen, [0.04, 1.6, 0.6], [s * 0.43, 1.65, -0.45], 0.008)
    box(darkGreen, [0.04, 0.82, 1.1], [s * 0.43, 2.07, -0.13], 0.008)
    // Machined slide guides and lubricator housings.
    box(metal, [0.065, 0.48, 0.035], [s * 0.235, 1.48, 0.415], 0.005)
    for (const y of [1.29, 1.66]) bolt(s * 0.235, y, 0.442)
  }
  // 노란 볼스터(y 0.83~0.90)와 면이 정확히 겹치면 깜빡이므로(z-fighting) 위·아래 주물을 2 mm씩 띄운다
  box(green, [0.96, 0.36, 1.25], [0, 0.648, -0.08], 0.035)
  box(green, [0.5, 0.47, 0.2], [0, 0.235, -0.6], 0.018)
  box(green, [0.82, 0.776, 0.55], [0, 1.292, -0.46], 0.04)
  box(green, [0.82, 0.78, 1.05], [0, 2.07, -0.13], 0.045)
  cyl(green, 0.44, 0.2, [-0.55, 1.82, -0.2], [0, 0, Math.PI / 2], 48)
  box(green, [0.2, 0.45, 0.88], [-0.55, 1.55, -0.2], 0.025)
  box(green, [0.22, 0.28, 0.16], [-0.53, 1.1, 0.12], 0.012)
  cyl(darkGreen, 0.17, 0.5, [0.02, 2.62, -0.5], [0, 0, Math.PI / 2], 40)
  box(darkGreen, [0.3, 0.12, 0.3], [0.02, 2.5, -0.5])

  // Front service panel: gasket, rounded cover, countersunk fasteners and vents.
  box(dark, [0.62, 0.38, 0.008], [0, 2.18, 0.399], 0.012)
  box(green, [0.60, 0.36, 0.014], [0, 2.18, 0.408], 0.014)
  for (const x of [-0.265, 0.265]) for (const y of [2.04, 2.32]) bolt(x, y, 0.425)
  for (let i = 0; i < 7; i++) box(dark, [0.19, 0.012, 0.006], [0.105, 2.08 + i * 0.029, 0.419], 0.003)
  // Put a warning badge on the new cover, ahead of the original recessed decal.
  const warning = new MeshStandardMaterial({ name: 'warning_yellow', color: '#f4cf31', roughness: 0.6 })
  add(warning, new BoxGeometry(0.065, 0.065, 0.003), [-0.16, 2.17, 0.421], [0, 0, Math.PI / 4])
  add(dark, new BoxGeometry(0.009, 0.033, 0.003), [-0.16, 2.177, 0.424])
  add(dark, new BoxGeometry(0.009, 0.009, 0.003), [-0.16, 2.151, 0.424])
  box(metal, [0.14, 0.048, 0.008], [-0.16, 2.28, 0.423], 0.003)
  for (const x of [-0.21, -0.11]) bolt(x, 2.28, 0.429)

  // Motor cooling fins, end cap and sealed cable gland.
  for (let i = 0; i < 10; i++) cyl(dark, 0.181, 0.009, [-0.19 + i * 0.045, 2.62, -0.5], [0, 0, Math.PI / 2])
  cyl(dark, 0.178, 0.028, [0.284, 2.62, -0.5], [0, 0, Math.PI / 2])
  box(darkGreen, [0.16, 0.09, 0.13], [0.02, 2.79, -0.49], 0.012)
  // Bolted gearbox rim and side service cover.
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; bolt(-0.659, 1.82 + Math.sin(a) * 0.36, -0.2 + Math.cos(a) * 0.36, 'x') }
  box(dark, [0.013, 0.39, 0.33], [0.456, 1.19, -0.48], 0.006)
  box(darkGreen, [0.018, 0.36, 0.30], [0.466, 1.19, -0.48], 0.008)
  for (const y of [1.05, 1.33]) for (const z of [-0.59, -0.37]) bolt(0.482, y, z, 'x')

  // Bolster tooling slots and die clamps; all remain inside the original footprint.
  for (const x of [-0.31, 0.31]) {
    add(dark, new BoxGeometry(0.024, 0.003, 0.53), [x, 0.902, 0.12])
    box(metal, [0.1, 0.025, 0.065], [x, 0.92, 0.23], 0.004)
    bolt(x, 0.941, 0.23, 'y')
  }
  for (const points of [
    [[0.12, 2.79, -0.49], [0.33, 2.72, -0.64], [0.37, 2.18, -0.67], [0.37, 1.2, -0.67]],
    [[-0.53, 1.02, 0.1], [-0.59, 0.91, 0.05], [-0.5, 0.6, -0.1], [-0.48, 0.22, -0.3]],
  ]) add(rubber, new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 20, 0.014, 6, false))

  const detail = new Group(); detail.name = 'press_detail'
  for (const [material, list] of batches) {
    const geometry = mergeGeometries(list)
    list.forEach((g) => g.dispose())
    const mesh = new Mesh(geometry, material); mesh.name = `detail_${material.name}`
    mesh.castShadow = mesh.receiveShadow = true
    detail.add(mesh)
  }
  body.add(detail)
  // The moving ram keeps its parent, so existing animation and state logic still work.
  const ram = model.getObjectByName('slide')
  let paintedRam
  ram?.traverse((o) => { if (o.isMesh && o.material === darkGreen) paintedRam = o })
  if (paintedRam) {
    paintedRam.geometry = filletBox([0.4, 0.42, 0.32], paintedRam.material, 0.014)
    paintedRam.geometry.translate(0, 1.47, 0.24)
  }
  cache.set(source, model)
  return model
}
