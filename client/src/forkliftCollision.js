const ease = x => { x=Math.min(1,Math.max(0,x));return x*x*(3-2*x) }
export const FORKLIFT_HIT = 12.8
export function forkliftCollisionAt(t) {
  const approach=Math.min(1,Math.max(0,(t-9)/3.8))
  const fall=ease((t-FORKLIFT_HIT)/.7), settle=ease((t-13.5)/.35)
  return {
    vehicle:[1.25,0,3*(1-approach)-.22*ease((t-FORKLIFT_HIT)/.55)],
    person:[3.55-2.3*approach+.5*fall, .20*fall+.035*Math.sin(settle*Math.PI), -2.3-.65*fall],
    rotation:[.18*fall,0,-Math.PI/2*fall],
    walking:t>=9 && t<FORKLIFT_HIT,
    walkTime:Math.max(0,Math.min(t,FORKLIFT_HIT)-9)*.48,
    fall,
  }
}
