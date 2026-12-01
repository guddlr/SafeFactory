// Approved s12 visual effect. Both electrical scenes use this exact preset;
// only the contact position differs. Character motion is independent.
export const ELECTRIC_EFFECT = Object.freeze({
  duration:.22, decay:16, intensity:8, lightColor:'#bfe0ff',
  flash:'rgba(210,235,255,.10)', count:18, speed:.45,
  particleSize:[.025,.025,.07], colors:['#9fd4ff','#fff6c8','#fff6c8'],
})
export function electricEffectAt(elapsed) {
  return elapsed>=0&&elapsed<ELECTRIC_EFFECT.duration ? Math.exp(-elapsed*ELECTRIC_EFFECT.decay) : 0
}
