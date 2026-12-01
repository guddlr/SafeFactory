import { Vector3, Euler } from 'three'
import { gripTool } from './handGrip.js'

export const CHEMICAL = { walk: 7.6, stumble: 10.4, release: 10.8, land: 11.9 }
const clamp = x => Math.max(0, Math.min(1,x))
const smooth = x => { x=clamp(x); return x*x*(3-2*x) }
// All positions use the shelf's frame; liquid and container never inherit the falling body.
export function chemicalSpillAt(t) {
  const travel=clamp((t-7.6)/2.8), stumble=smooth((t-10.4)/.4), fall=smooth((t-10.9)/1)
  const air=clamp((t-CHEMICAL.release)/(CHEMICAL.land-CHEMICAL.release)), roll=smooth((t-11.9)/.45)
  const releaseZ=1.3+1.2+.48
  return {
    person:[.2*fall,0,1.3+1.2*travel+.42*fall],
    rotation:[Math.PI/2*fall,0,-.08*Math.sin(fall*Math.PI)],
    container:t<CHEMICAL.release ? [0,1.05-.12*stumble,1.3+1.2*travel+.48+.12*stumble] : [0,.93+ .15*air- .84*air*air,releaseZ+.12+1.9*(air+.7*air*(1-air))+.1*roll],
    containerRotation:[t<CHEMICAL.release ? .45*stumble : .45+1.12*smooth(air)+.12*Math.sin(roll*Math.PI),0,0],
    released:t>=CHEMICAL.release, spilling:t>=10.8, puddle:smooth((t-11.1)/2),
    distance:1.2*travel,
    walking:t>=7.6 && t<10.4,
  }
}
export function gripChemicalContainer(bones, frame, t) {
  const state=chemicalSpillAt(t), rotation=new Euler(...state.containerRotation)
  for(const [side,x] of [['Left',.19],['Right',-.19]]) {
    const target=new Vector3(x,.02,0).applyEuler(rotation).add(new Vector3(...state.container))
    gripTool(bones,side,frame.localToWorld(target),new Vector3(0,0,1).transformDirection(frame.matrixWorld))
  }
}
