import { Group, MeshStandardMaterial } from 'three'
import { detailBuilder } from './referenceProps.js'
import { refineSurfaces } from './visualMaterials.js'

// Compact industrial packing stand. Keep the measured carton contact height
// and route footprint while adding folded steel, fixings and levelling feet.
export function createTransferStand(top, depth = .36, detailed = true) {
  const root = new Group(); root.name = 'transfer_stand'
  const material = (name, color, metalness, roughness) => new MeshStandardMaterial({ name, color, metalness, roughness })
  const frame = material('paint_stand_blue', '#36566a', .4, .52)
  const wood = material('bench_top', '#b9a37e', 0, .72)
  const edge = material('wood_plywood_edge', '#8d7654', 0, .8)
  const steel = material('steel_stand_fixings', '#a8afb5', .8, .32)
  const rubber = material('rubber_stand_feet', '#252a2d', 0, .85)
  const b = detailBuilder(root, 'transfer_stand')
  if (top < .25) {
    for (const x of [-.4, 0, .4]) b.box(wood, [.1, .11, .9], [x, .055, 0])
    for (let i = 0; i < 6; i++) b.box(wood, [.9, .03, .13], [0, .125, -.375 + i * .15])
  } else {
    b.box(wood, [.62, .035, depth], [0, top - .0175, 0])
    if (detailed) for (const y of [top - .029, top - .019, top - .009]) {
      for (const z of [-1, 1]) b.box(edge, [.61, .0014, .001], [0, y, z * (depth / 2 + .0005)])
      for (const x of [-1, 1]) b.box(edge, [.001, .0014, depth], [x * .3105, y, 0])
    }
    const zLeg = depth / 2 - .04
    for (const x of [-.27, .27]) for (const z of [-zLeg, zLeg]) {
      b.box(frame, [.035, top - .10, .035], [x, (top - .10) / 2 + .065, z])
      b.cyl(steel, .008, .04, [x, .045, z])
      b.cyl(rubber, .024, .023, [x, .0115, z])
      if (detailed) {
        b.cyl(steel, .012, .007, [x, .047, z])
        for (const y of [.20, top - .07]) b.cyl(steel, .005, .004, [x, y, z + Math.sign(z) * .019], [Math.PI / 2, 0, 0])
        b.cyl(steel, .004, .0015, [x, top + .0005, z])
      }
    }
    for (const z of [-zLeg, zLeg]) b.box(frame, [.54, .065, .023], [0, top - .0675, z])
    for (const x of [-.27, .27]) b.box(frame, [.023, .065, depth - .08], [x, top - .0675, 0])
    // Folded shelf with upturned back/side lips, rather than a solid slab.
    b.box(frame, [.54, .004, depth - .08], [0, .19, 0])
    for (const x of [-.26, .26]) b.box(frame, [.012, .025, depth - .08], [x, .1795, 0])
    b.box(frame, [.54, .035, .012], [0, .2055, -zLeg])
    b.box(frame, [.028, top - .29, .012], [0, .19 + (top - .29) / 2, -zLeg])
  }
  b.finish()
  if (detailed) refineSurfaces(root)
  return root
}
