// Keep the whole pod outside the player's vertical cylinder, even at
// first-person scale (the pod extends up to 0.249 m from its origin).
const MAX_ELEVATION = .36

export function createPodSwim(random = Math.random) {
  let azimuth = .8
  let heightPhase = .4
  let heading = .65
  let steering = 0
  let targetSteering = 0
  let untilTurn = 0

  return function sample(dt, offset) {
    const step = Math.min(Math.max(dt, 0), .05)
    untilTurn -= step
    if (untilTurn <= 0) {
      targetSteering = (2 * random() - 1) * 1.5
      untilTurn = 1.3 * (.65 + .7 * random())
    }
    steering += (targetSteering - steering) * (1 - Math.exp(-4 * step))
    heading += steering * step
    heightPhase += Math.sin(heading) * .88 * step / MAX_ELEVATION
    const elevation = MAX_ELEVATION * Math.sin(heightPhase)
    const horizontal = Math.cos(elevation)
    azimuth += Math.cos(heading) * .88 * step / horizontal
    return offset.set(horizontal * Math.sin(azimuth), Math.sin(elevation), horizontal * Math.cos(azimuth))
  }
}
