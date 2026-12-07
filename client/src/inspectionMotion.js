import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { curlFingers, gripTool, PALM_GRIP, pointAtControl } from './handGrip.js'
import { lookAtWorkTarget } from './workerPose.js'

export function inspectionProgram(spec) {
  if(spec.task==='panel_inspection')return [
    {do:'face',to:[0,.35]},
    {do:'play',clip:'idle',dur:4,inspection:'point',target:[0,1.35,.3],localTarget:true},
    {do:'play',clip:'idle',dur:5,inspection:'write'},
    {do:'play',clip:'idle',dur:3,inspection:'point',target:[.15,.8,.3],localTarget:true},
    {do:'play',clip:'idle',dur:4,inspection:'write'},
  ]
  if(spec.task==='stack_inspection')return [
    {do:'walk',to:[1.3,.7]}, {do:'face',to:[0,.2]},
    {do:'play',clip:'idle',dur:4,inspection:'point',target:[0,1.45,.2],localTarget:true},
    {do:'play',clip:'idle',dur:5,inspection:'write'},
    {do:'walk',to:[1.3,-.5]}, {do:'face',to:[0,0]},
    {do:'play',clip:'idle',dur:4,inspection:'point',target:[0,1.8,0],localTarget:true},
    {do:'play',clip:'idle',dur:5,inspection:'write'},
  ]
  const [x, , z] = spec.pos
  const steps = [{ do: 'play', clip: 'idle', dur: z < -5 ? 1 : 5 }]
  for (const dz of [0, 1.4]) {
    const target = [-5.3, 1.65, z + dz]
    steps.push(
      { do: 'walk', to: [-2.8, z + dz] },
      { do: 'face', to: [target[0], target[2]] },
      { do: 'play', clip: 'idle', dur: 4, inspection: 'point', target },
      { do: 'play', clip: 'idle', dur: 5.5, inspection: 'write', target },
    )
  }
  steps.push({ do: 'walk', to: [x, z] }, { do: 'face', to: [-5.3, z] })
  return steps
}

export function createInspectionTools() {
  const root = new Group()
  root.name = 'inspection_tools'
  const material = (color) => new MeshStandardMaterial({ color, roughness: .8 })
  const board = new Group(); board.name = 'inspection_notebook'
  const base = new Mesh(new BoxGeometry(.25, .018, .32), material('#314b57'))
  board.add(base)
  const paper = new Mesh(new BoxGeometry(.225, .005, .285), material('#fff9e7'))
  paper.position.y = .012; board.add(paper)
  for (let i = 0; i < 7; i++) {
    const line = new Mesh(new BoxGeometry(.16, .001, .002), material('#a5b0b1'))
    line.position.set(0, .015, -.10 + i * .03); board.add(line)
  }
  const clip = new Mesh(new BoxGeometry(.09, .012, .025), material('#a9b4b7'))
  clip.position.set(0, .018, -.14); board.add(clip)
  root.add(board)
  const pen = new Mesh(new CylinderGeometry(.006, .004, .14, 8), material('#244d91'))
  pen.name = 'inspection_pen'; root.add(pen)
  root.traverse(o => { if (o.isMesh) o.castShadow = true })
  return root
}

export function updateInspection(root, worker, bones, step, time, scale = 1) {
  const board = root.getObjectByName('inspection_notebook')
  const pen = root.getObjectByName('inspection_pen')
  const blend = Math.min(1, Math.max(0, time / .65), Math.max(0, ((step.dur ?? 1e6) - time) / .65))
  const writing = step.inspection === 'write' ? blend * blend * (3 - 2 * blend) : 0
  board.position.set(.15 * scale, (1.10 + .10 * writing) * scale, .28 * scale)
  board.rotation.x = -.15
  worker.updateWorldMatrix(true, true)
  const forward = new Vector3(0, 0, 1).transformDirection(worker.matrixWorld)
  const leftTarget = board.localToWorld(new Vector3(.105, 0, .03))
  gripTool(bones, 'Left', leftTarget, forward)
  const rest = worker.localToWorld(new Vector3(-.24 * scale, 1.05 * scale, .30 * scale))
  let look = worker.localToWorld(new Vector3(0, 1.5, 3))
  if (step.inspection === 'point') {
    const target = new Vector3(...step.target)
    if(step.localTarget)worker.parent.localToWorld(target)
    look = target
    const handTarget = worker.localToWorld(new Vector3(-.18 * scale, 1.45 * scale, .62 * scale))
    handTarget.lerp(rest, 1 - blend)
    pointAtControl(bones, 'Right', handTarget, forward, new Vector3(1, 0, 0).transformDirection(worker.matrixWorld))
  } else {
    const tip = board.localToWorld(new Vector3(-.05 + Math.sin(time * 6) * .035, .02, -.07 + (time % 2) * .045))
    const palm = tip.clone().add(new Vector3(0, .07, 0)).lerp(rest, 1 - writing)
    gripTool(bones, 'Right', palm, forward)
    if (writing > 0) look.lerp(tip, writing)
  }
  lookAtWorkTarget(bones, look)
  curlFingers(bones, 'Left')
  // Pen remains in the actual palm through pointing and writing transitions.
  const grip = bones.RightHand.localToWorld(PALM_GRIP.clone())
  pen.position.copy(root.worldToLocal(grip.clone()))
  pen.quaternion.copy(worker.getWorldQuaternion(pen.quaternion).invert())
  worker.updateWorldMatrix(true, true)
  return { leftTarget, grip }
}
