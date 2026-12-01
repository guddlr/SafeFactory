import { Quaternion, Vector3 } from 'three'

export const TRANSFER_SECONDS = 2.8
export const TRANSFER_EVENT = 1.4
export const CARRY_BOX = { width: .42, height: .30, depth: .32 }
const smooth = x => { x = Math.max(0, Math.min(1, x)); return x*x*(3-2*x) }

// Stations sit beside the route, never across the departing worker's path.
// Both grip and release share one waist-height, two-handed pose.
export function haulStations(spec, scale = 1) {
  const route = spec.route
  const station = (at, previous, next) => {
    const dx = next[0]-previous[0], dz = next[1]-previous[1], length = Math.hypot(dx,dz) || 1
    const side = spec.stationSide === -1 ? -1 : 1
    const fx = dz/length*side, fz = -dx/length*side, reach = .50*scale
    return { pos: new Vector3(at[0]+fx*reach, 1.05*scale, at[1]+fz*reach),
      yaw: Math.atan2(fx,fz), top: 1.05*scale-CARRY_BOX.height/2,
      face: [at[0]+fx,at[1]+fz], depth: .36 }
  }
  return { supply: station(route[0],route[0],route[1]),
    drop: station(route.at(-1),route.at(-2),route.at(-1)) }
}

export function transferBoxPosition(kind, time, scale = 1) {
  // Raise clear of the table before rotating away; release occurs at the table,
  // with no falling or teleporting box after the grip changes.
  const f = kind === 'pick' ? smooth((time-TRANSFER_EVENT)/1.05) : 1-smooth((time-.25)/1.15)
  return new Vector3(0, (1.05+.10*f)*scale, (.50-.20*f)*scale)
}

const a = new Vector3(), e = new Vector3(), h = new Vector3(), axis = new Vector3(), pole = new Vector3(), goal = new Vector3(), bend = new Vector3()
const from = new Vector3(), to = new Vector3(), q = new Quaternion(), world = new Quaternion(), inv = new Quaternion(), handQ = new Quaternion()
function rotate(bone, origin, current, target) {
  from.subVectors(current,origin).normalize(); to.subVectors(target,origin).normalize()
  q.setFromUnitVectors(from,to); bone.getWorldQuaternion(world); bone.parent.getWorldQuaternion(inv).invert()
  bone.quaternion.copy(inv.multiply(q.multiply(world))); bone.updateWorldMatrix(false,true)
}

// Two-bone IK keeps the palms on the carton while the original carry clip
// supplies breathing, fingers and legs. No one-handed bowing/arm swing clip.
export function reachHand(bones, side, worldTarget, strength = 1, elbowHint = null) {
    const sign = side === 'Left' ? 1 : -1
    const arm=bones[`${side}Arm`], fore=bones[`${side}ForeArm`], hand=bones[`${side}Hand`]
    if (!arm || !fore || !hand) return
    arm.getWorldPosition(a); fore.getWorldPosition(e); hand.getWorldPosition(h); hand.getWorldQuaternion(handQ)
    goal.copy(worldTarget).lerp(h,1-strength)
    const upper=a.distanceTo(e), lower=e.distanceTo(h), distance=Math.max(.001,Math.min(upper+lower-.0001,a.distanceTo(goal)))
    axis.subVectors(goal,a).normalize()
    pole.subVectors(elbowHint ?? e,a); pole.addScaledVector(axis,-pole.dot(axis))
    if (pole.lengthSq()<1e-8) pole.set(sign,0,0)
    pole.normalize()
    const along=(upper*upper-lower*lower+distance*distance)/(2*distance)
    bend.copy(a).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along)))
    goal.copy(a).addScaledVector(axis,distance)
    rotate(arm,a,e,bend); fore.getWorldPosition(e); hand.getWorldPosition(h); rotate(fore,e,h,goal)
    hand.parent.getWorldQuaternion(inv).invert(); hand.quaternion.copy(inv.multiply(handQ)); hand.updateWorldMatrix(false,true)
}
const gripTarget = new Vector3()
export function gripCarton(group, bones, center, scale = 1, strength = 1) {
  group.updateWorldMatrix(true,true)
  for (const [side, sign] of [['Left',1],['Right',-1]]) {
    gripTarget.copy(center).add(new Vector3(sign*(CARRY_BOX.width/2+.025),.025,-.08*scale))
    group.localToWorld(gripTarget); reachHand(bones,side,gripTarget,strength)
  }
}
