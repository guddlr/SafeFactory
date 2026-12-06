import { Vector3 } from 'three'
import { gripTool, curlFingers } from './handGrip.js'
import { electricContactAt } from './electricContact.js'
import { lookAtWorkTarget } from './workerPose.js'

export const GRANULATOR_CONTACT = [.32,1.20,.78]
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
// Lift and feed a PP-board, then contact with the energized metal housing.
// Palms stop outside the chute; only released stock enters the cutter enclosure.
export function granulatorAt(t) {
  const cycle=t
  const lift=smooth(cycle/1.3),feed=smooth((cycle-1.5)/5.3),release=cycle>=6.8
  const swallow=smooth((cycle-6.8)/1.1),back=smooth((cycle-6.8)/.9)
  const active=t<8.1
  const center=.96-.25*feed-.68*swallow,front=Math.max(.415,center-.24),rear=center+.24
  const depth=Math.max(0,rear-front)
  const board=[0,1.03+.20*lift,(front+rear)/2]
  const hands=active?[0,1.03+.20*lift-.18*back,.96-.25*feed+.20*back]:[0,1.05,.91]
  return {board,depthScale:depth/.48,hands,visible:active&&depth>.001,held:active&&!release,contact:smooth((t-7.8)/3.4),running:t<11.2}
}
export function applyGranulatorPose(bones,frame,root,t) {
  const s=granulatorAt(t),shock=electricContactAt(t)
  bones.Spine?.rotateX(.08*(1-shock.fall));bones.Spine?.rotateZ(.009*shock.shiver)
  bones.LeftUpLeg?.rotateX(-.18*shock.sink);bones.RightUpLeg?.rotateX(-.18*shock.sink)
  bones.LeftLeg?.rotateX(.34*shock.sink);bones.RightLeg?.rotateX(.34*shock.sink)
  frame.updateWorldMatrix(true,true)
  if(t<11.42) lookAtWorkTarget(bones,frame.localToWorld(new Vector3(0,1.22,.38)))
    for(const [side,sign] of [['Right',1],['Left',-1]]) {
      const target=new Vector3(sign*.23,s.hands[1],s.hands[2])
      if(side==='Right')target.lerp(new Vector3(...GRANULATOR_CONTACT),s.contact)
      const worldTarget=frame.localToWorld(target)
      if(t>=11.42)worldTarget.lerp(root.localToWorld(new Vector3(-sign*.23,1.12,.22)),shock.withdraw)
      gripTool(bones,side,worldTarget,new Vector3(0,0,-1).transformDirection(frame.matrixWorld),new Vector3(0,-1,0),true)
      if(!s.held)curlFingers(bones,side,'open')
    }
  return s
}
