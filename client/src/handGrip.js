import { Matrix4, Quaternion, Vector3 } from 'three'
import { reachHand } from './carryMotion.js'

// Ch17 hand coordinates: +Y runs from wrist to knuckles, +Z is the palm
// side, and X crosses the four fingers. Grip at the palm, never the wrist.
export const PALM_GRIP = new Vector3(0, .105, .025)
const rotation = new Quaternion(), inverse = new Quaternion(), matrix = new Matrix4()
const x = new Vector3(), y = new Vector3(), z = new Vector3(), wrist = new Vector3(), offset = new Vector3(), scale = new Vector3()
export function curlFingers(bones, side, mode = 'grip') {
  for (const finger of ['Index', 'Middle', 'Ring', 'Pinky']) {
    const angles = mode === 'point' && finger === 'Index' ? [.02,.02,.02] : mode === 'open' ? [.12,.12,.08] : mode === 'flat' ? [.10,.10,.06] : mode === 'relaxed' ? [.32+.06*['Index','Middle','Ring','Pinky'].indexOf(finger),.42,.28] : [1.05,1.30,.72]
    for (let i = 1; i <= 3; i++) bones[`${side}Hand${finger}${i}`]?.rotation.set(angles[i-1],0,0)
  }
  const sign = side === 'Right' ? 1 : -1
  // flat: 손바닥으로 천을 누를 때. 엄지는 밑으로 늘어지지 않고 검지 옆에 붙여 같이 편다
  if (mode === 'flat') {
    bones[`${side}HandThumb1`]?.rotation.set(.12, -.15*sign, -.25*sign)
    bones[`${side}HandThumb2`]?.rotation.set(.12,0,0)
    bones[`${side}HandThumb3`]?.rotation.set(.08,0,0)
    return
  }
  bones[`${side}HandThumb1`]?.rotation.set(.45, -.3*sign, -.75*sign)
  bones[`${side}HandThumb2`]?.rotation.set(.5,0,-.2*sign)
  bones[`${side}HandThumb3`]?.rotation.set(.4,0,0)
}
function handRotation(hand, across, fingers, limit = .60) {
  x.copy(across).normalize(); y.copy(fingers).addScaledVector(x,-fingers.dot(x))
  if(y.lengthSq()<.001)y.set(1,0,0).addScaledVector(x,-x.x)
  y.normalize();z.crossVectors(x,y).normalize();y.crossVectors(z,x)
  rotation.setFromRotationMatrix(matrix.makeBasis(x,y,z))
  hand.parent.getWorldQuaternion(inverse).invert()
  hand.quaternion.copy(inverse.multiply(rotation))
  const angle=2*Math.acos(Math.min(1,Math.abs(hand.quaternion.w)))
  if(angle>limit)hand.quaternion.slerp(new Quaternion(),1-limit/angle)
  hand.updateWorldMatrix(false,true)
}
// limit: 손목이 꺾일 수 있는 최대 각도(rad). 손잡이가 손가락 사이로 빠지지 않고 손바닥을 가로지르게 하려면 넓힌다
export function gripTool(bones, side, desiredPalm, forward, fingers = new Vector3(0,-1,0), neutral = false, limit = .60, curl = 'grip') {
  const hand = bones[`${side}Hand`]
  const across=forward.clone().multiplyScalar(side==='Right'?-1:1)
  // Preserve the animation's anatomical elbow plane. Solve the grip position
  // iteratively while limiting wrist flexion; never spin the forearm at its elbow.
  const orient=()=>{if(neutral){hand.quaternion.identity();hand.updateWorldMatrix(false,true)}else handRotation(hand,across,fingers,limit)}
  for(let i=0;i<(neutral?48:24);i++){
    orient()
    const palm=hand.localToWorld(PALM_GRIP.clone())
    if(palm.distanceToSquared(desiredPalm)<.00000025)break
    const goal=hand.getWorldPosition(new Vector3()).add(desiredPalm).sub(palm)
    reachHand(bones,side,goal,.35)
  }
  orient();curlFingers(bones,side,curl)
  hand.updateWorldMatrix(false,true)
  return hand.localToWorld(PALM_GRIP.clone())
}

// The index fingertip contacts a control; the other fingers are folded clear.
export function pointAtControl(bones,side,target,forward,across){
  const hand=bones[`${side}Hand`],tip=bones[`${side}HandIndex4`]
  handRotation(hand,across,forward);curlFingers(bones,side,'point');hand.updateWorldMatrix(false,true)
  const delta=tip.getWorldPosition(new Vector3()).sub(hand.getWorldPosition(new Vector3()))
  reachHand(bones,side,target.clone().sub(delta))
  handRotation(hand,across,forward);curlFingers(bones,side,'point');hand.updateWorldMatrix(false,true)
}
