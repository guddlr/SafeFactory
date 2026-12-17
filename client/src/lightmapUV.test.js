import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Texture } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { FACTORY_LIGHTMAP, factoryLightmapLayout } from './lightmapUV.js'
import { applyFactoryLightmap } from './factoryLightmap.js'
import { refineSurfaces } from './visualMaterials.js'

const bytes = await readFile(new URL('../public/models/env/factory_01.glb', import.meta.url))
const scene = (await new GLTFLoader().register(() => ({ name: 't', loadTexture: () => Promise.resolve(new Texture()) }))
  .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene
scene.updateMatrixWorld(true)

test('the local indirect-light material keeps the wall base wear shader', () => {
  const env = refineSurfaces(scene.clone(true))
  const wall = env.getObjectByName('walls')
  const surface = wall.material
  assert.ok(surface.userData.wear?.[1] > 0)
  applyFactoryLightmap(env)
  assert.notEqual(wall.material,surface)
  assert.equal(wall.material.onBeforeCompile,surface.onBeforeCompile)
  assert.equal(wall.material.customProgramCacheKey(),surface.customProgramCacheKey())
  assert.ok(wall.geometry.attributes.uv1)
})

for (const [name, size] of Object.entries(FACTORY_LIGHTMAP.meshes)) {
  test(`factory ${name} lightmap UVs are in range, non-overlapping and deterministic`, () => {
    const mesh = scene.getObjectByName(name)
    const positions = mesh.geometry.toNonIndexed().applyMatrix4(mesh.matrixWorld).attributes.position.array
    const a = factoryLightmapLayout(name, positions), b = factoryLightmapLayout(name, positions)
    assert.deepEqual(a.uv, b.uv, 'browser and bake export must compute identical uv1')
    assert.equal(a.uv.length, positions.length / 3 * 2)
    assert.ok(a.uv.every((v) => v >= 0 && v <= 1), 'uv inside atlas')
    for (const r of a.rects) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= size && r.y + r.h <= size, 'rect inside atlas')
    for (let i = 0; i < a.rects.length; i++) for (let j = i + 1; j < a.rects.length; j++) {
      const p = a.rects[i], q = a.rects[j]
      assert.ok(p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y, `charts ${i}/${j} overlap`)
    }
  })
}
