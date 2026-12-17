import { detailedPress } from './pressDetail.js'
import { addMachining } from './machining.js'
import { detailedIndustrial } from './industrialDetail.js'
import { refineSurfaces } from './visualMaterials.js'
import { repairSafetyLabels } from './safetyLabels.js'
import { Vector3 } from 'three'

const _scale = new Vector3()
const TINY_CASTER = 0.06 // m (경계 구 반경)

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
  // 지름 약 12 cm 미만 부품(볼트·버튼·공구 손잡이 등)은 그림자를 드리우지 않는다:
  // 그림자 맵 한 칸이 약 2.3 cm 라 거의 보이지 않는데, 그림자 패스 드로우콜만 늘린다. 접촉부 음영은 AO 가 맡는다.
  model.updateMatrixWorld(true)
  model.traverse(o => {
    if (!o.isMesh) return
    o.receiveShadow = true
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
    o.getWorldScale(_scale)
    o.castShadow = o.geometry.boundingSphere.radius * Math.max(_scale.x, _scale.y, _scale.z) >= TINY_CASTER
  })
  if (!detailed) return model
  refineSurfaces(model)
  // The case workstations have their own live procedural builders.
  if (!name.startsWith('case_') && !['co2_drum','pipeline_opening','portable_tool'].includes(name)) addMachining(model,name)
  return model
}
