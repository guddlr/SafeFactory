import { Box3, CatmullRomCurve3, DoubleSide, Group, Mesh, MeshStandardMaterial, Shape, ShapeGeometry, TubeGeometry, Vector3 } from 'three'

const lensMaterial = new MeshStandardMaterial({ name: 'clear_safety_lens', color: '#e3f2f5', metalness: 0, roughness: 0.12, transparent: true, opacity: 0.17, depthWrite: false, side: DoubleSide })
const frameMaterial = new MeshStandardMaterial({ name: 'safety_glasses_frame', color: '#424a50', roughness: 0.48 })
const padMaterial = new MeshStandardMaterial({ name: 'clear_nose_pad', color: '#dbe1de', transparent: true, opacity: 0.4, roughness: 0.6, depthWrite: false })

// Fit in HEAD space using the actual skinned eyelash vertices, not an offset
// guessed from the neck joint. All instances then follow the animated head bone.
export function createSafetyGlasses(model, head, eyelashes) {
  model.updateMatrixWorld(true)
  const inverse = head.matrixWorld.clone().invert()
  const bounds = new Box3()
  if (eyelashes) {
    eyelashes.skeleton?.update()
    for (let i = 0; i < eyelashes.geometry.attributes.position.count; i++) {
      const p = new Vector3()
      eyelashes.getVertexPosition(i, p)
      bounds.expandByPoint(p.applyMatrix4(eyelashes.matrixWorld).applyMatrix4(inverse))
    }
  }
  const eye = bounds.isEmpty() ? new Vector3(0, 0.0995, 0.1165) : bounds.getCenter(new Vector3())
  const front = bounds.isEmpty() ? 0.135 : bounds.max.z + 0.009
  const scale = bounds.isEmpty() ? 1 : (bounds.max.x - bounds.min.x) / 0.11024
  const group = new Group(); group.name = 'glasses'
  group.position.set(eye.x, eye.y, front)
  group.scale.setScalar(scale)
  const curveZ = (x) => 0.004 - 0.027 * (Math.abs(x) / 0.08) ** 2
  const tube = (points, radius, material = frameMaterial) => {
    const g = new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 16, radius, 6, false)
    const m = new Mesh(g, material); m.raycast = () => {}; group.add(m)
  }
  for (const s of [-1, 1]) {
    const outline = [[0.012, 0.017], [0.036, 0.021], [0.066, 0.017], [0.076, 0.007], [0.070, -0.016], [0.036, -0.022], [0.014, -0.013], [0.008, 0.004]]
    const shape = new Shape()
    outline.forEach(([x, y], i) => i ? shape.lineTo(s * x, y) : shape.moveTo(s * x, y))
    shape.closePath()
    const geometry = new ShapeGeometry(shape, 8), pos = geometry.attributes.position
    for (let i = 0; i < pos.count; i++) pos.setZ(i, curveZ(pos.getX(i)))
    geometry.computeVertexNormals()
    const lens = new Mesh(geometry, lensMaterial); lens.name = s < 0 ? 'left_lens' : 'right_lens'; lens.raycast = () => {}; group.add(lens)
    tube([[s * 0.012, 0.017, curveZ(0.012)], [s * 0.036, 0.022, curveZ(0.036)], [s * 0.064, 0.018, curveZ(0.064)], [s * 0.077, 0.009, curveZ(0.077)]], 0.0017)
    // Temple arms wrap around the sides, then curve down behind the ears.
    tube([[s * 0.077, 0.009, curveZ(0.077)], [s * 0.085, 0.011, -0.045], [s * 0.088, 0.008, -0.088], [s * 0.084, -0.004, -0.118]], 0.0022)
    tube([[s * 0.01, 0.005, 0.009], [s * 0.011, -0.003, 0.014], [s * 0.014, -0.009, 0.012]], 0.0023, padMaterial)
  }
  tube([[-0.012, 0.017, 0.004], [0, 0.02, 0.014], [0.012, 0.017, 0.004]], 0.0017)
  group.userData.fit = { eye: eye.toArray(), lensFront: front, scale }
  head.add(group)
  return group
}
