import { Euler, Quaternion, Vector3 } from 'three'

export const LADDER_FALL = { loseBalance: 12.35, release: 12.75, land: 13.5, settle: 13.95 }
const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x*x*(3-2*x) }
export function ladderFallAt(t, height = 1.213) {
  const lean = smooth((t - LADDER_FALL.loseBalance) / .4)
  const flight = Math.max(0, Math.min(1, (t - LADDER_FALL.release) / .75))
  const settle = smooth((t - LADDER_FALL.land) / .45)
  const turn = smooth(flight)
  return {
    x: .12 * lean + .42 * turn,
    y: -Math.max(0, height - .24) * flight * flight,
    z: .12 * lean + 1.4 * flight + .18 * settle,
    rx: .18 * lean + (Math.PI / 2 - .18) * turn,
    rz: -.12 * Math.sin(flight * Math.PI),
  }
}

// Bone-local pose keys: reach overhead → protect face → absorb impact → prone.
const AIR = { Spine:[.18,0,0],Head:[-.2,0,0],LeftArm:[-.6,0,-.6],RightArm:[-.8,0,.55],LeftForeArm:[-.9,0,0],RightForeArm:[-1.1,0,0],LeftUpLeg:[-.4,0,-.13],RightUpLeg:[-.2,0,.10],LeftLeg:[.75,0,0],RightLeg:[.45,0,0] }
const PRONE = { Spine:[0,0,0],Head:[0,.65,0],LeftArm:[-.15,0,-.95],RightArm:[-.2,0,.85],LeftForeArm:[-.9,0,0],RightForeArm:[-1.05,0,0],LeftUpLeg:[0,0,-.12],RightUpLeg:[0,0,.1],LeftLeg:[.08,0,0],RightLeg:[.16,0,0] }
const q = new Quaternion(), r = new Quaternion(), e = new Euler()
export function applyLadderFallPose(bones, workPose, neutralPose, t) {
  const release = smooth((t - LADDER_FALL.loseBalance) / .48)
  const land = smooth((t - (LADDER_FALL.land - .22)) / .62)
  for (const p of neutralPose ?? []) {
    const start = workPose.find(a => a.bone === p.bone)
    if (!start) continue
    const name = p.bone.name.replace(/^mixamorig\d*/, '')
    const air = AIR[name] ?? [0,0,0], prone = PRONE[name] ?? [0,0,0]
    q.copy(p.quaternion).multiply(r.setFromEuler(e.set(...air)))
    r.copy(p.quaternion).multiply(new Quaternion().setFromEuler(e.set(...prone)))
    q.slerp(r, land)
    p.bone.quaternion.copy(start.quaternion).slerp(q, release)
    p.bone.position.copy(start.position).lerp(p.position, release)
  }
}

// Lift the whole fallen actor by the deepest body contact, accounting for the
// actual scaled skeleton. The correction is world-up, not the rotated body axis.
const contact = new Vector3()
export function groundLadderVictim(bones, root, floor = 0) {
  root.updateWorldMatrix(true, true)
  let lowest = Infinity
  for (const [name, radius] of [['Head',.14],['Hips',.15],['Spine2',.17],['LeftHand',.05],['RightHand',.05],['LeftFoot',.07],['RightFoot',.07],['LeftLeg',.08],['RightLeg',.08]]) {
    if (bones[name]) lowest = Math.min(lowest, bones[name].getWorldPosition(contact).y - radius)
  }
  if (lowest < floor) { root.position.y += floor - lowest; root.updateWorldMatrix(true, true) }
}
