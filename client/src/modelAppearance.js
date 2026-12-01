import { detailedPress } from './pressDetail.js'
import { detailedIndustrial } from './industrialDetail.js'
import { refineSurfaces } from './visualMaterials.js'
import { repairSafetyLabels } from './safetyLabels.js'

// One appearance path for every map, attached prop and the asset viewer.
// Return an instance: visibility/animation changes must never mutate the cache.
export function createModelInstance(source, url, detailed = true) {
  const name = url.split('/').pop().replace('.glb', '')
  const base = (detailed || name === 'fire_ext') ? (name === 'press' ? detailedPress(source) : detailedIndustrial(source, name)) : source
  const model = base.clone(true)
  if(name==='conveyor'){const lock=model.getObjectByName('isolated');if(lock)lock.visible=false}
  repairSafetyLabels(model, name)
  if (/^(press|cnc|weld|assy)_(raw|done)$/.test(name)) {
    const signs=[]
    model.traverse(o=>{if(o.isMesh && (/^tag_/.test(o.material.name) || (o.parent?.name==='body' && o.material.name==='white'))) signs.push(o)})
    signs.forEach(o=>o.removeFromParent())
  }
  model.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true })
  return detailed ? refineSurfaces(model) : model
}
