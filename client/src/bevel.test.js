import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { filletBox, filletCylinder, filletRadius } from './bevel.js'

const near = (a, b, eps = 1e-5) => Math.abs(a - b) < eps

test('fillet boxes keep exact outer dimensions and scale radius by material', () => {
  for (const [size, mat] of [[[0.6, 1.2, 0.5], 'press_green'], [[2, 0.003, 0.4], 'steel'], [[0.42, 0.28, 0.32], 'shipping_cardboard']]) {
    const g = filletBox(size, mat)
    const b = new Box3().setFromBufferAttribute(g.attributes.position)
    size.forEach((s, i) => assert.ok(near(b.max.getComponent(i) - b.min.getComponent(i), s), `${mat} axis ${i}`))
  }
  assert.equal(filletRadius([0.6, 1.2, 0.5], 'press_green'), 0.02, 'cast/painted machine bodies get a visible 20 mm round')
  assert.ok(filletRadius([0.6, 1.2, 0.5], 'steel') <= 0.006, 'sheet/structural steel stays crisp')
  assert.ok(filletRadius([0.42, 0.28, 0.32], 'shipping_cardboard') <= 0.004)
  // too-thin parts fall back to a plain 24-vertex box
  assert.equal(filletBox([0.5, 0.002, 0.5], 'steel').attributes.position.count, 24)
})

test('fillet cylinders keep radius/height and face outward', () => {
  const r = 0.15, h = 0.4
  const g = filletCylinder(r, h, 'machine_enamel', 32)
  const b = new Box3().setFromBufferAttribute(g.attributes.position)
  assert.ok(near(b.max.y - b.min.y, h) && near(b.max.x, r, 1e-3) && near(b.min.x, -r, 1e-3))
  const p = g.attributes.position, n = g.attributes.normal, ix = g.index
  for (let i = 0; i < p.count; i++) assert.ok([p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)].every(Number.isFinite))
  // winding must agree with the stored normals, otherwise back-face culling hides the side
  const A = new Vector3(), B = new Vector3(), C = new Vector3(), face = new Vector3(), avg = new Vector3()
  let agree = 0, total = 0
  for (let t = 0; t < ix.count; t += 3) {
    const [a, b2, c] = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)]
    A.fromBufferAttribute(p, a); B.fromBufferAttribute(p, b2); C.fromBufferAttribute(p, c)
    face.subVectors(C, B).cross(A.clone().sub(B)) // three.js Triangle.getNormal 과 같은 순서
    if (face.lengthSq() < 1e-14) continue
    avg.fromBufferAttribute(n, a).add(new Vector3().fromBufferAttribute(n, b2)).add(new Vector3().fromBufferAttribute(n, c))
    total++; if (face.dot(avg) > 0) agree++
  }
  assert.ok(agree / total > 0.98, `winding agrees with normals: ${agree}/${total}`)
  // side normals point away from the axis
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i)) < h / 2 - 0.02 && Math.hypot(p.getX(i), p.getZ(i)) > r * 0.99)
    assert.ok(n.getX(i) * p.getX(i) + n.getZ(i) * p.getZ(i) > 0)
})
