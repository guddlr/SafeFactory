import { Color } from 'three'

export const ACTION_DURATION_MS = 1100
const NO_RAYCAST = () => {}
const HIGHLIGHT = new Color('#42b883')
const ATTACHMENTS = new Set(['lock', 'tag', 'sign', 'label', 'msds_box'])
const INDICATORS = new Set(['power_on', 'power_off', 'walkway_line'])

// Only the selected object's changing parts get temporary materials. GLTF materials
// are shared by other machines, so restore references and dispose clones afterward.
export function createActionMotion(model) {
  const parts = new Map()
  let previous = null
  let tracks = []
  let elapsed = 0

  function part(name) {
    if (parts.has(name)) return parts.get(name)
    const node = model.getObjectByName(name)
    if (!node) return null
    const meshes = []
    node.traverse((mesh) => {
      if (mesh.isMesh) meshes.push({ mesh, raycast: mesh.raycast })
    })
    const p = { node, meshes, position: node.position.clone(), quaternion: node.quaternion.clone(), scale: node.scale.clone() }
    parts.set(name, p)
    return p
  }

  function visible(p, value) {
    p.node.visible = value
    p.meshes.forEach(({ mesh, raycast }) => { mesh.raycast = value ? raycast : NO_RAYCAST })
  }

  function restore(track) {
    const { p } = track
    p.node.position.copy(p.position)
    p.node.quaternion.copy(p.quaternion)
    p.node.scale.copy(p.scale)
    visible(p, track.to)
    track.materials.forEach(({ mesh, original, copies }) => {
      mesh.material = original
      copies.forEach((m) => m.dispose())
    })
  }

  function finish() {
    tracks.forEach(restore)
    tracks = []
  }

  function setState(next, animate = true) {
    finish()
    const changed = previous && Object.keys(next).filter((name) => previous[name] !== next[name])
    // Cache rest transforms before any transition changes them (door pair included).
    Object.keys(next).forEach(part)
    for (const [name, to] of Object.entries(next)) {
      const p = part(name)
      if (!p) continue
      if (!animate || !changed?.includes(name)) { visible(p, to); continue }

      // Both door nodes have the same geometry and hinge in the shipped model.
      // Animate the closed copy from the open copy's rest pose, avoiding overlap.
      const closesDoor = name === 'door_closed' && to && previous.door && next.door === false
      if (name === 'door' && !to && next.door_closed) { visible(p, false); continue }
      const source = closesDoor ? part('door') : null
      const materials = p.meshes.map(({ mesh }) => {
        const original = mesh.material
        const copies = (Array.isArray(original) ? original : [original]).map((m) => m.clone())
        mesh.material = Array.isArray(original) ? copies : copies[0]
        return { mesh, original, copies }
      })
      tracks.push({ p, name, to, source, materials })
      visible(p, true)
      // Transitional geometry must not intercept another selection.
      p.meshes.forEach(({ mesh }) => { mesh.raycast = NO_RAYCAST })
    }
    previous = { ...next }
    elapsed = 0
    update(0)
  }

  function update(seconds) {
    if (!tracks.length) return false
    elapsed += seconds
    const t = Math.min(1, elapsed * 1000 / ACTION_DURATION_MS)
    const ease = t * t * (3 - 2 * t)
    for (const { p, name, to, source, materials } of tracks) {
      let alpha = to ? ease : 1 - ease
      if (source) {
        p.node.position.lerpVectors(source.position, p.position, ease)
        p.node.quaternion.slerpQuaternions(source.quaternion, p.quaternion, ease)
        alpha = 1
      } else if (name === 'puddle') {
        const size = to ? ease : 1 - ease
        p.node.scale.set(p.scale.x * Math.max(0.02, size), p.scale.y, p.scale.z * Math.max(0.02, size))
      } else if (!INDICATORS.has(name)) {
        p.node.position.copy(p.position)
        if (ATTACHMENTS.has(name)) p.node.position.z += 0.35 * (to ? 1 - ease : ease)
        else p.node.position.y += (to ? 0.65 * (1 - ease) : 0.35 * ease)
      }
      for (const { original, copies } of materials) {
        const originals = Array.isArray(original) ? original : [original]
        copies.forEach((m, i) => {
          m.transparent = true
          m.opacity = originals[i].opacity * alpha
          m.depthWrite = alpha > 0.9 && originals[i].depthWrite
          if (m.emissive) m.emissive.copy(originals[i].emissive).lerp(HIGHLIGHT, 0.25 * Math.sin(Math.PI * t))
        })
      }
    }
    if (t === 1) finish()
    return tracks.length > 0
  }

  return { setState, update, dispose: finish, get active() { return tracks.length > 0 } }
}
