const radius = .053
const arc = Math.PI * radius
const length = 6 + 2 * arc
const pitch = length / 7
export const BELT_SPEED = .22

// Measure distance along both straight runs and around the drums. The UV seam
// falls at the start of the upper run, with an integer number of repeats.
export function unwrapBelt(geometry) {
  const {position, uv} = geometry.attributes
  for (let i = 0; i < position.count; i += 3) {
    const leftArc = [i,i+1,i+2].some(k => position.getX(k) < -1.5)
    for (let k = i; k < i + 3; k++) {
      const x = position.getX(k), y = position.getY(k) - .75
      const s = leftArc ? 6 + arc + radius * Math.atan2(Math.max(0, -1.5 - x), -y)
        : x > 1.5 ? 3 + radius * Math.atan2(x - 1.5, y)
        : y > 0 ? 1.5 + x : 3 + arc + 1.5 - x
      uv.setXY(k, s / pitch, 2 * position.getZ(k) + .5)
    }
  }
}

// The GLB cache is shared with other operating lines. Only this installation
// scrolls its texture transforms, and all three maps share the source pixels.
export function driveBelt(mesh) {
  const source = mesh.material
  const mat = source.clone()
  const layers = ['map','roughnessMap','bumpMap'].filter(key => source[key])
  for (const key of layers) mat[key] = source[key].clone()
  mesh.material = mat
  return {
    at(seconds) {
      for (const key of layers) mat[key].offset.x = -(seconds * BELT_SPEED / pitch % 1)
    },
    dispose() {
      mesh.material = source
      for (const key of layers) mat[key].dispose()
      mat.dispose()
    },
  }
}
