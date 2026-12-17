// 공장 라이트맵 굽기 1단계: factory_01.glb → Blender 가 읽을 OBJ + 조명 설정 JSON.
// uv1 은 클라이언트와 같은 src/lightmapUV.js 로 만든다 (브라우저에서 같은 값으로 다시 계산됨).
//   node tools/export-lightmap-scene.mjs <작업폴더>
// 이어서: blender -b --python ../tools/3d/bake_factory_lightmap.py -- <작업폴더> public/lightmaps
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { Color, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { FACTORY_LIGHTMAP, factoryLightmapLayout } from '../src/lightmapUV.js'
import { createFactoryServices, lampProfile } from '../src/factoryServices.js'

const out = process.argv[2]
if (!out) { console.error('usage: node tools/export-lightmap-scene.mjs <workdir>'); process.exit(1) }
await mkdir(out, { recursive: true })

const bytes = await readFile(new URL('../public/models/env/factory_01.glb', import.meta.url))
const loader = new GLTFLoader().register(() => ({ name: 'no-images', loadTexture: () => Promise.resolve(new Texture()) }))
const scene = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene
scene.updateMatrixWorld(true)

// three(Y-up) → Blender(Z-up): (x, y, z) → (x, -z, y)  (회전이므로 면 방향 유지)
const toB = (v) => [v.x, -v.z, v.y]
// 장면에서 실제로 보이는 색 (visualMaterials 의 보정 색, sRGB) — 바운스 색을 맞추기 위함
const ALBEDO = { floor: '#788c83', walls: '#d3d2c8', roof: '#babdb7', steel: '#5a5f64', window_frame: '#d8d8d4', lamp_shade: '#8f9396', outside_light: '#ffffff' }
const OCCLUDERS = ['steel', 'window_frame', 'lamp_shade', 'outside_light']

// 천장·벽 설비(스프링클러·덕트·트레이·전선관·배기팬)도 빛을 가리는 물체로 넣는다 — 천장에 은은한 그늘이 생김
const services = createFactoryServices().group
services.updateMatrixWorld(true)
const serviceMeshes = []
services.traverse((o) => { if (o.isMesh && o.material.name !== 'column_label') serviceMeshes.push(o) })
serviceMeshes.forEach((m, i) => { m.name = `svc_${i}_${m.material.name}` })

let obj = '', vOffset = 1, vtOffset = 1
const objects = []
for (const name of [...Object.keys(FACTORY_LIGHTMAP.meshes), ...OCCLUDERS, ...serviceMeshes.map((m) => m.name)]) {
  const mesh = scene.getObjectByName(name) ?? services.getObjectByName(name)
  if (!mesh?.isMesh) throw new Error(`factory mesh missing: ${name}`)
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
  g.applyMatrix4(mesh.matrixWorld)
  const p = g.attributes.position.array
  const bake = name in FACTORY_LIGHTMAP.meshes
  const layout = bake ? factoryLightmapLayout(name, p) : null, uv = layout?.uv
  obj += `o ${name}\n`
  const v = new Vector3()
  for (let i = 0; i < p.length; i += 3) obj += `v ${toB(v.set(p[i], p[i + 1], p[i + 2])).map((n) => n.toFixed(5)).join(' ')}\n`
  if (uv) for (let i = 0; i < uv.length; i += 2) obj += `vt ${uv[i].toFixed(6)} ${uv[i + 1].toFixed(6)}\n`
  const count = p.length / 3
  for (let i = 0; i < count; i += 3) {
    const f = [0, 1, 2].map((k) => uv ? `${vOffset + i + k}/${vtOffset + i + k}` : `${vOffset + i + k}`)
    obj += `f ${f.join(' ')}\n`
  }
  vOffset += count; if (uv) vtOffset += count
  const c = name in ALBEDO ? new Color(ALBEDO[name]) : mesh.material.color // three 는 sRGB 입력을 선형으로 바꿔 저장
  objects.push({ name, bake: bake ? FACTORY_LIGHTMAP.meshes[name] : 0, rects: layout?.rects ?? [], albedo: [c.r, c.g, c.b], emission: name === 'outside_light' ? 1.5 : 0 })
}

const lamps = []
scene.traverse((o) => { if (/^lamp_\d+$/.test(o.name)) lamps.push(toB(o.getWorldPosition(new Vector3()))) })
const config = {
  // WorkshopLighting 과 같은 값 (three 단위: 태양 = 조도, 천장 등 = cd)
  sun: { direction: toB(new Vector3(-10, -8, -5).normalize()), strength: 1.65, color: new Color('#fff0d9').toArray() },
  lamps: { positions: lamps, profiles: lamps.map((_,i) => {
    const {candela,color} = lampProfile(i)
    return {candela, color:new Color(color).toArray()}
  }) },
  sky: { color: [0.82, 0.86, 0.9], strength: 1.2 },
  objects,
}
await writeFile(`${out}/factory_lightmap.obj`, obj)
await writeFile(`${out}/factory_lightmap.json`, JSON.stringify(config, null, 2))
console.log(`wrote ${objects.length} objects, ${lamps.length} lamps → ${out}`)
