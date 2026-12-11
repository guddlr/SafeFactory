import { CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, RepeatWrapping, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, Texture, Vector3 } from 'three'
import { detailBuilder } from './referenceProps.js'
import { refineSurfaces } from './visualMaterials.js'

// Reference proportions: Dell P series, Logitech office peripherals, IKEA
// FLINTAN/TROTTEN. Adapted to the existing mocap, not branded product replicas.
const material = (name, color, roughness = .6, metalness = 0) => new MeshStandardMaterial({ name, color, roughness, metalness })
const M = {
  black: material('office_plastic', '#24282b'), key: material('key_plastic', '#42484d'),
  steel: material('office_steel', '#939b9f', .35, .8), frame: material('office_paint', '#d0d1ca'),
  rubber: material('office_rubber', '#171b1d', .85), fabric: material('office_fabric', '#30383d', .9),
  top: material('desk_laminate', '#d8d2c4', .65), edge: material('edge_plastic', '#b6b0a2'),
  light: new MeshStandardMaterial({ name: 'power_light', color: '#9ae8cf', emissive: '#54bda5', emissiveIntensity: .5 }),
}
function paintedTexture(w, h, draw) {
  if (typeof document === 'undefined') return new Texture()
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4
  return t
}
let screenMaterial, keysMaterial, meshMaterial
const specialKeys = ['Esc', ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`), 'Tab', 'Caps', 'Shift', 'Ctrl', 'Alt', 'Enter', 'Ins', 'Home', 'PgUp', 'Del', 'End', 'PgDn', 'Num', '↑', '↓', '←', '→']
function textures() {
  if (!screenMaterial) {
    const screen = paintedTexture(1024, 640, (c, w, h) => {
      c.fillStyle = '#e9eef2'; c.fillRect(0, 0, w, h)
      c.fillStyle = '#253d4a'; c.fillRect(0, 0, w, 64); c.fillRect(0, 64, 172, h)
      c.fillStyle = '#ffffff'; c.font = 'bold 25px sans-serif'; c.fillText('슬기로운 현장생활  |  Production', 24, 42)
      c.font = '18px sans-serif'; ['Overview', 'Work orders', 'Equipment', 'Inspection'].forEach((s, i) => c.fillText(s, 20, 120 + i * 62))
      c.fillStyle = '#263e4a'; c.font = 'bold 28px sans-serif'; c.fillText('Daily production', 204, 112)
      for (let i = 0; i < 3; i++) {
        c.fillStyle = '#ffffff'; c.fillRect(204 + i * 264, 142, 244, 100)
        c.fillStyle = '#63777f'; c.font = '17px sans-serif'; c.fillText(['Completed', 'In progress', 'Inspection'][i], 224 + i * 264, 172)
        c.fillStyle = '#227e76'; c.font = 'bold 32px sans-serif'; c.fillText(['248', '36', '12'][i], 224 + i * 264, 216)
      }
      c.fillStyle = '#ffffff'; c.fillRect(204, 265, 772, 322)
      for (let row = 0; row < 8; row++) {
        c.fillStyle = row % 2 ? '#f0f4f6' : '#e1e9ed'; c.fillRect(220, 282 + row * 36, 738, 30)
        c.fillStyle = '#415863'; c.font = '16px monospace'; c.fillText(`JOB-${1024 + row}       LINE 0${row % 4 + 1}        ${row < 5 ? 'COMPLETE' : 'RUNNING'}`, 238, 303 + row * 36)
        c.fillStyle = row < 5 ? '#499884' : '#c99748'; c.fillRect(859, 290 + row * 36, 76, 12)
      }
      c.fillStyle = '#c5d0d8'; c.fillRect(0, 608, w, 32)
    })
    screenMaterial = new MeshBasicMaterial({ name: 'office_screen', map: screen, toneMapped: false })
    const legends = paintedTexture(1024, 2048, (c) => {
      c.clearRect(0, 0, 1024, 2048); c.fillStyle = '#e3e7e9'; c.font = '24px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'
      for (let i = 0; i < 128; i++) c.fillText(String.fromCharCode(i), i % 16 * 64 + 32, Math.floor(i / 16) * 128 + 64)
      c.font = '17px sans-serif'
      specialKeys.forEach((label, i) => c.fillText(label, (i + 128) % 16 * 64 + 32, Math.floor((i + 128) / 16) * 128 + 64))
    })
    keysMaterial = new MeshBasicMaterial({ name: 'key_legend', map: legends, transparent: true, depthWrite: false })
    const net = paintedTexture(64, 64, (c) => {
      c.clearRect(0, 0, 64, 64); c.strokeStyle = '#4a5154'; c.lineWidth = 3
      for (let i = 0; i < 64; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 64); c.moveTo(0, i); c.lineTo(64, i); c.stroke() }
    })
    meshMaterial = new MeshStandardMaterial({ name: 'chair_mesh', map: net, side: DoubleSide, alphaTest: .4, roughness: .95 })
  }
}

export function workstationLayout(hips, typing) {
  const top = typing.mid.y - .055, keyZ = typing.l.z + .11
  return { top, keyZ, keyX: typing.l.x - .13, deskZ: keyZ + .18, seatTop: hips.y - .1 }
}

export function createWorkstation(hips, typing, detailed = true) {
  textures()
  const root = new Group(); root.name = 'computer_workstation'
  const layout = workstationLayout(hips, typing), { top, keyZ, keyX, deskZ, seatTop } = layout
  root.userData.layout = layout
  const b = detailBuilder(root, 'office')
  // Rounded laminate top with a separate edge band; paired steel legs and feet.
  b.box(M.edge, [1.1, .028, .64], [0, top - .016, deskZ])
  b.box(M.top, [1.094, .004, .634], [0, top, deskZ])
  for (const x of [-.47, .47]) {
    b.box(M.frame, [.06, top - .075, .06], [x, (top - .075) / 2 + .045, deskZ])
    b.box(M.frame, [.075, .035, .56], [x, .035, deskZ])
    for (const z of [-.25, .25]) b.cyl(M.rubber, .025, .018, [x, .009, deskZ + z])
    b.box(M.steel, [.09, .025, .48], [x, top - .047, deskZ])
  }
  b.box(M.frame, [.94, .06, .05], [0, top - .075, deskZ + .13])
  b.box(M.black, [.65, .035, .12], [0, top - .065, deskZ + .23])
  b.cyl(M.black, .025, .004, [.39, top + .004, deskZ + .24])

  // Chair: upholstered seat, curved mesh back, lumbar support and five twin casters.
  const chair = new Group(); chair.name = 'office_chair'; chair.position.set(hips.x, 0, hips.z - .025); root.add(chair)
  const c = detailBuilder(chair, 'chair')
  c.add(M.fabric, new SphereGeometry(1, 32, 16).scale(.24, .046, .235).translate(0, seatTop - .04, .01))
  c.box(M.black, [.40, .028, .36], [0, seatTop - .082, .005])
  c.cyl(M.black, .048, .12, [0, .2, 0]); c.cyl(M.steel, .023, Math.max(.1, seatTop - .19), [0, (seatTop + .07) / 2, 0])
  c.tube(M.black, [[0, seatTop - .08, -.08], [0, seatTop - .09, -.25], [0, seatTop + .19, -.29]], .022)
  c.tube(M.black, [[-.19, seatTop + .04, -.25], [-.22, seatTop + .30, -.285], [-.19, seatTop + .52, -.30], [0, seatTop + .55, -.31], [.19, seatTop + .52, -.30], [.22, seatTop + .30, -.285], [.19, seatTop + .04, -.25], [0, seatTop + .035, -.25], [-.19, seatTop + .04, -.25]], .017)
  const back = new PlaneGeometry(.40, .48, 16, 20), p = back.attributes.position, uv = back.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i)
    p.setXYZ(i, x * (1 - .12 * Math.abs(y) / .24), seatTop + .285 + y, -.28 - y * .09 + .028 * (x / .2) ** 2)
    uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 10)
  }
  // Repeat wrapping is applied to this texture only, preserving screen/legends.
  meshMaterial.map.wrapS = meshMaterial.map.wrapT = RepeatWrapping; back.computeVertexNormals()
  c.add(meshMaterial, back)
  c.box(M.black, [.31, .045, .016], [0, seatTop + .17, -.291])
  c.tube(M.steel, [[0, seatTop - .09, 0], [-.20, seatTop - .09, 0], [-.24, seatTop - .06, .05]], .006)
  c.box(M.black, [.06, .018, .035], [-.25, seatTop - .06, .05])
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a)
    c.tube(M.black, [[0, .15, 0], [sx * .17, .11, sz * .17], [sx * .29, .09, sz * .29]], .024)
    c.cyl(M.steel, .009, .04, [sx * .29, .075, sz * .29])
    for (const offset of [-.017, .017]) c.cyl(M.rubber, .031, .019, [sx * .29 + offset, .031, sz * .29], [0, 0, Math.PI / 2])
  }
  c.finish()

  // Full keyboard: staggered alphanumeric rows, wide modifiers, navigation cluster and numpad.
  const keyboard = new Group(); keyboard.name = 'office_keyboard'; keyboard.position.set(keyX, top + .003, keyZ); root.add(keyboard)
  const k = detailBuilder(keyboard, 'keyboard')
  k.box(M.black, [.435, .017, .145], [0, .0085, 0])
  function key(x, z, w, label = '') {
    k.box(M.key, [w, .006, .019], [x, .020, z])
    if (!label) return
    const g = new PlaneGeometry(Math.min(w - .003, .014), .014).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(x, .0232, z)
    const special = specialKeys.indexOf(label), code = special >= 0 ? 128 + special : label.charCodeAt(0)
    const attr = g.attributes.uv, col = code % 16, row = Math.floor(code / 16)
    for (let i = 0; i < attr.count; i++) attr.setXY(i, (col + attr.getX(i)) / 16, 1 - (row + 1 - attr.getY(i)) / 16)
    k.add(keysMaterial, g)
  }
  const rows = ['1234567890-=', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']
  rows.forEach((row, r) => {
    [...row].forEach((ch, col) => key(.176 - col * .019 - r * .004, .037 - r * .023, .016, ch))
    if (r > 0) key(.196 - r * .002, .037 - r * .023, .022, ['Tab', 'Caps', 'Shift'][r - 1])
  })
  key(.078, -.055, .115); key(.174, -.055, .035, 'Ctrl'); key(-.005, -.055, .035, 'Alt')
  key(.194, .061, .014, 'Esc')
  for (let i = 0; i < 12; i++) key(.17 - i * .020, .061, .014, `F${i + 1}`)
  for (let row = 0; row < 5; row++) for (let col = 0; col < 4; col++) key(-.133 - col * .021, .045 - row * .023, .017, ['789/', '456*', '123-', '000+', '0..='][row][col])
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) key(-.066 - col * .019, .034 - row * .035, .015, [['PgUp', 'Home', 'Ins'], ['PgDn', 'End', 'Del'], ['→', '↑', '←']][row][col])
  k.finish()
  b.tube(M.rubber, [[keyX, top + .013, keyZ + .073], [keyX, top + .009, deskZ + .1], [.3, top + .009, deskZ + .22], [.39, top + .004, deskZ + .24]], .002)

  // LCD front faces the seated worker (-Z); rear vents, stand, ports and a small desktop tower.
  const monitorZ = deskZ + .20
  b.box(M.steel, [.24, .014, .18], [0, top + .01, monitorZ - .02])
  b.box(M.steel, [.045, .25, .035], [0, top + .14, monitorZ + .02])
  b.box(M.black, [.536, .315, .028], [0, top + .365, monitorZ])
  b.box(M.black, [.20, .17, .025], [0, top + .35, monitorZ + .024])
  const screen = new Mesh(new PlaneGeometry(.516, .290), screenMaterial)
  screen.name = 'office_display'; screen.rotation.y = Math.PI; screen.position.set(0, top + .37, monitorZ - .0145); root.add(screen)
  const arrow = new Shape(); arrow.moveTo(0, 0); arrow.lineTo(.013, -.016); arrow.lineTo(.006, -.015); arrow.lineTo(.003, -.022); arrow.lineTo(0, 0)
  const cursor = new Mesh(new ShapeGeometry(arrow), new MeshBasicMaterial({ color: '#203643', side: DoubleSide, toneMapped: false }))
  cursor.name = 'office_cursor'; cursor.position.set(.10, top + .36, monitorZ - .015); root.add(cursor)
  b.cyl(M.light, .002, .002, [-.244, top + .215, monitorZ - .015], [Math.PI / 2, 0, 0])
  for (let i = 0; i < 18; i++) b.box(M.rubber, [.004, .034, .002], [-.079 + i * .009, top + .40, monitorZ + .038])
  b.tube(M.rubber, [[.035, top + .30, monitorZ + .04], [.065, top + .17, monitorZ + .05], [.065, top + .025, monitorZ + .06], [.39, top + .01, deskZ + .24], [.40, top - .16, deskZ + .22]], .003)
  const towerX = .39, towerY = .225, towerZ = deskZ + .04
  b.box(M.black, [.145, .39, .31], [towerX, towerY, towerZ])
  b.box(M.key, [.138, .375, .008], [towerX, towerY, towerZ - .157])
  for (let i = 0; i < 15; i++) b.box(M.rubber, [.111, .004, .003], [towerX, .09 + i * .013, towerZ - .162])
  b.cyl(M.steel, .009, .003, [towerX - .04, .39, towerZ - .163], [Math.PI / 2, 0, 0])
  for (const x of [-.025, .005]) b.box(M.rubber, [.018, .007, .004], [towerX + x, .35, towerZ - .162])
  for (const x of [-.05, .05]) for (const z of [-.12, .12]) b.box(M.rubber, [.025, .025, .035], [towerX + x, .018, towerZ + z])
  b.tube(M.rubber, [[towerX, .32, towerZ + .16], [towerX, .22, towerZ + .24], [.40, top - .16, deskZ + .22]], .003)

  b.box(M.rubber, [.28, .003, .23], [-.32, top + .004, keyZ + .06])
  b.finish()
  const mouse = new Group(); mouse.name = 'office_mouse'; mouse.position.set(-.30, top + .006, keyZ + .045); root.add(mouse)
  const mb = detailBuilder(mouse, 'mouse')
  mb.add(M.black, new SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(.034, .035, .058).translate(0, .005, 0))
  mb.add(M.rubber, new SphereGeometry(1, 32, 8).scale(.033, .005, .057).translate(0, .005, 0))
  const seam = []
  for (let i = 0; i <= 8; i++) { const z = .009 + i * .0058; seam.push([0, .0055 + .035 * Math.sqrt(Math.max(0, 1 - (z / .058) ** 2)), z]) }
  mb.tube(M.rubber, seam, .0008)
  mb.cyl(M.rubber, .009, .01, [0, .035, .032], [0, 0, Math.PI / 2])
  mb.cyl(M.steel, .006, .0105, [0, .035, .032], [0, 0, Math.PI / 2])
  mb.finish()
  // A wireless office mouse avoids a cable stretching rigidly with the hand.
  if (detailed) refineSurfaces(root)
  return root
}

// Evaluate after the mixer: palm horizontal position controls mouse motion only
// outside the keyboard. Releasing it to type leaves the mouse on the desk.
const wrist = new Vector3(), knuckle = new Vector3(), direction = new Vector3()
const shoulder = new Vector3(), elbow = new Vector3(), end = new Vector3(), target = new Vector3()
const axis = new Vector3(), pole = new Vector3(), elbowTarget = new Vector3(), from = new Vector3(), to = new Vector3()
const rotation = new Quaternion(), worldRotation = new Quaternion(), inverseParent = new Quaternion(), handRotation = new Quaternion()
function rotateBoneToward(bone, origin, current, desired) {
  from.subVectors(current, origin).normalize(); to.subVectors(desired, origin).normalize()
  rotation.setFromUnitVectors(from, to)
  bone.getWorldQuaternion(worldRotation); bone.parent.getWorldQuaternion(inverseParent).invert()
  bone.quaternion.copy(inverseParent.multiply(rotation.multiply(worldRotation)))
  bone.updateWorldMatrix(false, true)
}
function restPalmOnMouse(root, bones, strength) {
  const arm = bones.RightArm, forearm = bones.RightForeArm, hand = bones.RightHand
  if (!arm || !forearm) return
  // Move the wrist only vertically, preserving mocap finger orientation and the
  // elbow bend plane. The mouse remains flat on the pad, never attached in midair.
  const palmY = wrist.y + (knuckle.y - wrist.y) * .76
  const desiredPalmY = root.userData.layout.top + .006 + .040 + .014
  target.copy(wrist); target.y += Math.max(-.10, Math.min(.10, desiredPalmY - palmY)) * strength
  root.localToWorld(target)
  arm.getWorldPosition(shoulder); forearm.getWorldPosition(elbow); hand.getWorldPosition(end); hand.getWorldQuaternion(handRotation)
  const a = shoulder.distanceTo(elbow), b = elbow.distanceTo(end)
  // At a nearly straight arm, lowering the wrist can exceed reach. Retract
  // horizontally by a few millimetres rather than leaving a gap above the mouse.
  const horizontal = Math.hypot(target.x - shoulder.x, target.z - shoulder.z)
  const reachable = Math.sqrt(Math.max(0, (a + b - .001) ** 2 - (target.y - shoulder.y) ** 2))
  if (horizontal > reachable && horizontal > 0) {
    target.x = shoulder.x + (target.x - shoulder.x) * reachable / horizontal
    target.z = shoulder.z + (target.z - shoulder.z) * reachable / horizontal
  }
  const distance = Math.max(.001, Math.min(a + b - .0001, shoulder.distanceTo(target)))
  axis.subVectors(target, shoulder).normalize()
  pole.subVectors(elbow, shoulder).addScaledVector(axis, -pole.dot(axis)).normalize()
  const along = (a * a - b * b + distance * distance) / (2 * distance)
  elbowTarget.copy(shoulder).addScaledVector(axis, along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)))
  rotateBoneToward(arm, shoulder, elbow, elbowTarget)
  forearm.getWorldPosition(elbow); hand.getWorldPosition(end)
  rotateBoneToward(forearm, elbow, end, target)
  hand.parent.getWorldQuaternion(inverseParent).invert(); hand.quaternion.copy(inverseParent.multiply(handRotation)); hand.updateWorldMatrix(false, true)
}
export function updateWorkstationMouse(root, bones) {
  const mouse = root.getObjectByName('office_mouse'), hand = bones.RightHand, finger = bones.RightHandMiddle1
  if (!mouse || !hand || !finger) return false
  root.updateWorldMatrix(true, false)
  root.worldToLocal(hand.getWorldPosition(wrist)); root.worldToLocal(finger.getWorldPosition(knuckle))
  const boundary = root.userData.layout.keyX - .34
  const was = root.userData.mouseEngaged === true
  const engaged = wrist.x < boundary + (was ? .015 : 0)
  root.userData.mouseEngaged = engaged
  if (!engaged) return false
  const strength = Math.max(0, Math.min(1, (boundary + .015 - wrist.x) / .035))
  root.userData.mouseContact = strength
  restPalmOnMouse(root, bones, strength)
  root.worldToLocal(hand.getWorldPosition(wrist)); root.worldToLocal(finger.getWorldPosition(knuckle))
  direction.subVectors(knuckle, wrist)
  mouse.position.x = wrist.x + direction.x * .76
  mouse.position.z = wrist.z + direction.z * .76
  mouse.rotation.y = Math.atan2(direction.x, direction.z)
  const cursor = root.getObjectByName('office_cursor')
  if (cursor) {
    cursor.position.x = Math.max(-.23, Math.min(.23, -(mouse.position.x + .30) * 2.8))
    cursor.position.y = root.userData.layout.top + .37 + Math.max(-.12, Math.min(.12, (mouse.position.z - root.userData.layout.keyZ - .04) * 2.2))
  }
  return true
}
