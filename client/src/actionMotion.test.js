import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { ACTION_DURATION_MS, createActionMotion } from './actionMotion.js'
import { applyFix, isFixed, judge, scenarioScore } from './exam.js'
import { detailedIndustrial } from './industrialDetail.js'
import { detailedPress } from './pressDetail.js'
import { refineSurfaces } from './visualMaterials.js'

const duration = ACTION_DURATION_MS / 1000

function fixture(names) {
  const model = new Group()
  const material = new MeshStandardMaterial({ color: '#888888' })
  const geometry = new BoxGeometry()
  for (const name of names) {
    const group = new Group()
    group.name = name
    group.add(new Mesh(geometry, material))
    model.add(group)
  }
  return { model, material }
}

test('installation preserves shared materials, restores transforms and hit testing', () => {
  const { model, material } = fixture(['railing'])
  const node = model.getObjectByName('railing')
  const mesh = node.children[0]
  const raycast = mesh.raycast
  node.position.set(2, 3, 4)
  const motion = createActionMotion(model)
  motion.setState({ railing: false })
  assert.equal(motion.active, false)
  assert.equal(node.visible, false)
  motion.setState({ railing: true })
  assert.ok(node.position.y > 3)
  assert.notEqual(mesh.material, material)
  assert.notEqual(mesh.raycast, raycast)
  assert.equal(material.opacity, 1)
  let disposed = 0
  mesh.material.addEventListener('dispose', () => disposed++)
  motion.update(duration / 2)
  assert.ok(mesh.material.opacity > 0 && mesh.material.opacity < 1)
  motion.update(duration / 2)
  assert.deepEqual(node.position.toArray(), [2, 3, 4])
  assert.equal(node.visible, true)
  assert.equal(mesh.material, material)
  assert.equal(mesh.raycast, raycast)
  assert.equal(disposed, 1)
})

test('removal animates before hiding and cancellation releases temporary materials', () => {
  const { model, material } = fixture(['puddle'])
  const node = model.getObjectByName('puddle')
  const motion = createActionMotion(model)
  motion.setState({ puddle: true })
  motion.setState({ puddle: false })
  motion.update(duration / 2)
  assert.equal(node.visible, true)
  assert.ok(node.scale.x < 1)
  motion.dispose()
  assert.equal(node.visible, false)
  assert.deepEqual(node.scale.toArray(), [1, 1, 1])
  assert.equal(node.children[0].material, material)
  assert.equal(motion.active, false)
})

test('reduced motion switches directly to final state without cloning materials', () => {
  const { model, material } = fixture(['cover'])
  const motion = createActionMotion(model)
  motion.setState({ cover: false })
  motion.setState({ cover: true }, false)
  assert.equal(motion.active, false)
  assert.equal(model.getObjectByName('cover').visible, true)
  assert.equal(model.getObjectByName('cover').children[0].material, material)
})

test('closing a door interpolates around its original hinge without a duplicate door', () => {
  const { model } = fixture(['door', 'door_closed', 'lock'])
  const opened = model.getObjectByName('door')
  const closed = model.getObjectByName('door_closed')
  opened.rotation.y = -110 * Math.PI / 180
  opened.position.set(-0.3, 1, 0.25)
  closed.position.copy(opened.position)
  const motion = createActionMotion(model)
  motion.setState({ door: true, door_closed: false, lock: false })
  motion.setState({ door: false, door_closed: true, lock: true })
  assert.equal(opened.visible, false)
  assert.ok(closed.quaternion.angleTo(opened.quaternion) < 1e-6)
  motion.update(duration / 2)
  assert.ok(closed.rotation.y < 0 && closed.rotation.y > opened.rotation.y)
  motion.update(duration / 2)
  assert.ok(Math.abs(closed.rotation.y) < 1e-6)
  assert.deepEqual(closed.position.toArray(), [-0.3, 1, 0.25])
})

// Real asset integration: verify every scenario's primary and alternative solution
// against the actual GLB nodes, including fix.also, materials and original poses.
for (let i = 1; i <= 10; i++) {
  test(`scenario ${i}: actual GLB reaches the correct state for every solution`, async () => {
    const sc = JSON.parse(await readFile(new URL(`../../shared/scenarios/s${String(i).padStart(2, '0')}.json`, import.meta.url)))
    const bytes = await readFile(new URL(`../public/models/${sc.hazard.model}`, import.meta.url))
    const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    // Node has no image decoder. Keep real geometry/materials; verify rendered
    // label textures separately in the browser, not in this motion test.
    const loader = new GLTFLoader().register(() => ({ name: 'node-motion-test', loadTexture: () => Promise.resolve(new Texture()) }))
    const gltf = await loader.parseAsync(data, '')
    const solutions = sc.hazard.fix.reduce((paths, f) => paths.flatMap((path) => [f, ...(f.alt ?? [])].map((v) => [...path, v.action])), [[]])
    for (const highQuality of [false, true]) for (const actions of solutions) {
      const name = sc.hazard.model.split('/').pop().replace('.glb', '')
      const base = !highQuality || sc.hazard.model.startsWith('characters/') ? gltf.scene : name === 'press' ? detailedPress(gltf.scene) : detailedIndustrial(gltf.scene, name)
      const model = highQuality ? refineSurfaces(base.clone(true)) : base.clone(true)
      const motion = createActionMotion(model)
      let nodes = { ...sc.hazard.state }
      const originals = new Map()
      model.traverse((o) => originals.set(o.uuid, { pos: o.position.clone(), rot: o.quaternion.clone(), scale: o.scale.clone(), material: o.material }))
      motion.setState(nodes)
      for (const action of actions) {
        const result = judge({ kind: 'hazard' }, action, sc.hazard, nodes)
        assert.equal(result.result, 'ok')
        nodes = applyFix(nodes, result.fix)
        motion.setState(nodes)
        assert.ok(motion.active)
        motion.update(duration / 2)
        motion.update(duration / 2)
        for (const [name, expected] of Object.entries(nodes)) {
          const node = model.getObjectByName(name)
          assert.ok(node, `${sc.id} has node ${name}`)
          assert.equal(node.visible, expected)
        }
        model.traverse((o) => {
          const base = originals.get(o.uuid)
          assert.ok(o.position.equals(base.pos))
          assert.ok(o.quaternion.equals(base.rot))
          assert.ok(o.scale.equals(base.scale))
          assert.equal(o.material, base.material)
        })
      }
      assert.equal(isFixed(sc.hazard, nodes), true)
      assert.equal(scenarioScore(0, true), 10)
      motion.dispose()
    }
  })
}
