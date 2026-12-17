import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { AnimationMixer, Box3, Group, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { createSafetyGlasses } from './SafetyGlasses.js'
import { detailedPress } from './pressDetail.js'
import { blinkAt } from './characterMaterials.js'
import { lampProfile } from './factoryServices.js'
import { buildCaseMachine } from './caseMachines.js'
import { addMachining } from './machining.js'
import recipes from './machining.json' with { type: 'json' }
import { detailedIndustrial } from './industrialDetail.js'
import { refineSurfaces } from './visualMaterials.js'
import { createModelInstance } from './modelAppearance.js'
import { driveBelt } from './sortingLine.js'
import { ACTION_DURATION_MS, createActionMotion } from './actionMotion.js'
import { applyFix, isFixed } from './exam.js'
import { createWorkstation, updateWorkstationMouse } from './workstation.js'

test('office mouse rests on desk, follows mocap palm, and stays put while typing under scaled rotated workers', async () => {
  const model = await asset('characters/real/ch17.glb')
  const bytes = await readFile(new URL('../public/models/characters/real/anim/typing.glb', import.meta.url))
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
  const bones = {}; model.traverse(o => { if (o.isBone) bones[o.name.replace(/^mixamorig\d*/, '')] = o })
  const mixer = new AnimationMixer(model); mixer.clipAction(gltf.animations[0]).play(); mixer.setTime(0); model.updateMatrixWorld(true)
  const hips = bones.Hips.getWorldPosition(new Vector3()), l = bones.LeftHand.getWorldPosition(new Vector3()), r = bones.RightHand.getWorldPosition(new Vector3())
  const typing = { l, r, mid: l.clone().add(r).multiplyScalar(.5) }
  const desk = createWorkstation(hips, typing), parent = new Group()
  assert.equal(desk.getObjectByName('office_cursor').material.bumpMap, undefined, 'unlit cursor must not receive unsupported PBR uniforms')
  parent.add(model, desk); parent.position.set(5, .2, -7); parent.rotation.y = 1.1; parent.scale.setScalar(1.04)
  let triangles = 0
  desk.traverse(o => { if (!o.isMesh) return; triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; for (const n of o.geometry.attributes.position.array) assert.ok(Number.isFinite(n)) })
  assert.ok(triangles < 60000, `office complexity ${triangles}`)
  const mouse = desk.getObjectByName('office_mouse'), fixedY = mouse.position.y
  let used = 0, typed = 0, previous = mouse.position.clone(), maxTravel = 0
  const a = new Vector3(), b = new Vector3()
  for (let t = 0; t < gltf.animations[0].duration; t += .10) {
    mixer.setTime(t); parent.updateMatrixWorld(true)
    const before = mouse.position.clone()
    if (updateWorkstationMouse(desk, bones)) {
      used++
      const wrist = desk.worldToLocal(bones.RightHand.getWorldPosition(a)), knuckle = desk.worldToLocal(bones.RightHandMiddle1.getWorldPosition(b))
      assert.ok(Math.abs(mouse.position.x - (wrist.x + (knuckle.x - wrist.x) * .76)) < .002)
      assert.ok(Math.abs(mouse.position.z - (wrist.z + (knuckle.z - wrist.z) * .76)) < .002, `t=${t} mouse=${mouse.position.toArray()} wrist=${wrist.toArray()} knuckle=${knuckle.toArray()}`)
      if (desk.userData.mouseContact === 1) {
        const palmY = wrist.y + (knuckle.y - wrist.y) * .76
        assert.ok(Math.abs(palmY - (fixedY + .040 + .014)) < .002, `palm rests above mouse crown at ${t}: ${palmY} expected ${fixedY + .054}, wrist x ${wrist.x}`)
      }
      maxTravel = Math.max(maxTravel, previous.distanceTo(mouse.position)); previous.copy(mouse.position)
    } else { typed++; assert.ok(mouse.position.distanceTo(before) < 1e-8, 'mouse stays on pad while hand returns to keyboard') }
    assert.equal(mouse.position.y, fixedY, 'mouse never floats with the hand')
  }
  assert.ok(used > 10 && typed > 10 && maxTravel > .001, `${used} mouse samples, ${typed} typing samples`)
  console.log(`workstation: ${triangles} triangles, ${used} mouse samples, ${typed} typing samples`)
})

async function asset(path) {
  const bytes = await readFile(new URL(`../public/models/${path}`, import.meta.url))
  // Image decoding is browser-only; keep actual asset geometry and material names.
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({ name: 'test-textures', loadTexture: () => Promise.resolve(new Texture()) }))
  return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene
}
const scenarios = await Promise.all(Array.from({ length: 10 }, (_, i) => readFile(new URL(`../../shared/scenarios/s${String(i + 1).padStart(2, '0')}.json`, import.meta.url), 'utf8').then(JSON.parse)))

test('safety glasses fit actual eye height and follow head movement without opaque eye cover', async () => {
  const model = await asset('characters/real/ch17.glb')
  let head, eyes
  model.traverse((o) => { if (o.isBone && o.name.endsWith('Head')) head = o; if (o.name === 'Ch17_Eyelashes') eyes = o })
  const glasses = createSafetyGlasses(model, head, eyes)
  assert.equal(glasses.parent, head)
  assert.ok(Math.abs(glasses.position.y - 0.09955) < 0.001, 'lenses centered at eyes, not cheeks')
  assert.ok(glasses.position.z > 0.1257 && glasses.position.z < 0.14)
  for (const name of ['left_lens', 'right_lens']) {
    const lens = glasses.getObjectByName(name)
    assert.ok(lens.material.opacity < 0.2)
    assert.equal(lens.material.depthWrite, false)
  }
  model.updateMatrixWorld(true)
  const before = glasses.getWorldPosition(new Vector3())
  head.rotation.y += 0.5; model.updateMatrixWorld(true)
  assert.ok(glasses.getWorldPosition(new Vector3()).distanceTo(before) > 0.02)
  const local = head.worldToLocal(glasses.getWorldPosition(new Vector3()))
  assert.ok(local.distanceTo(glasses.position) < 1e-6)
})

test('all scenario surfaces support real imported GLBs without changing source or labels', async () => {
  const paths = new Set(['env/factory_01.glb'])
  function collect(spec) {
    if (spec.model && !spec.model.startsWith('characters/')) paths.add(spec.model)
    spec.attach?.forEach(collect)
  }
  scenarios.forEach((s) => { collect(s.hazard); s.props.forEach(collect) })
  let changed = 0
  for (const path of paths) {
    const source = await asset(path)
    const originals = new Map()
    source.traverse((o) => { if (o.isMesh) originals.set(o.name, { material: o.material, geometry: o.geometry }) })
    const refined = refineSurfaces(source.clone(true))
    refined.traverse((o) => {
      if (!o.isMesh) return
      const original = originals.get(o.name)
      if (original.material.map) assert.equal(o.material, original.material, `${path}: preserve labels`)
      if (o.material !== original.material) {
        changed++
        assert.notEqual(o.geometry, original.geometry)
        for (const key of ['position', 'normal', 'uv']) {
          assert.ok(o.geometry.attributes[key], `${path}: missing ${key}`)
          assert.ok(o.geometry.attributes[key].array.every(Number.isFinite), `${path}: invalid ${key}`)
        }
      }
    })
    source.traverse((o) => { if (o.isMesh) { assert.equal(o.material, originals.get(o.name).material); assert.equal(o.geometry, originals.get(o.name).geometry) } })
    const again = refineSurfaces(source.clone(true))
    const materials = [], geometries = []
    refined.traverse((o) => { if (o.isMesh) { materials.push(o.material); geometries.push(o.geometry) } })
    let at = 0
    again.traverse((o) => { if (o.isMesh) { assert.equal(o.material, materials[at]); assert.equal(o.geometry, geometries[at++]) } })
  }
  assert.ok(changed > 10)
})

test('all 64 props and hazards preserve bounds, state parents and label textures after detailing', async (t) => {
  const coverage = []
  for (const dir of ['props', 'hazards']) for (const file of await readdir(new URL(`../public/models/${dir}/`, import.meta.url))) {
    if (!file.endsWith('.glb')) continue
    const source = await asset(`${dir}/${file}`), name = file.replace('.glb', '')
    const before = new Box3().setFromObject(source)
    const sourceMeshes = []
    source.traverse((o) => { if (o.isMesh) sourceMeshes.push([o, o.geometry, o.material]) })
    const detailed = name === 'press' ? detailedPress(source) : detailedIndustrial(source, name)
    if (name !== 'press') assert.equal(detailedIndustrial(source, name), detailed)
    const model = refineSurfaces(detailed.clone(true))
    const after = new Box3().setFromObject(model)
    for (const axis of ['x', 'y', 'z']) {
      if(name==='cnc_raw'&&axis==='z'){assert.ok(after.min.z>=before.min.z&&after.max.z<=before.max.z);continue}
      assert.ok(Math.abs(before.min[axis] - after.min[axis]) < 0.08, `${file}: min ${axis}`)
      // The reference cabinet places its indicator in the faceplate, removing
      // the old 13 cm protruding beacon; its footprint/door envelope stay fixed.
      if(name==='conveyor'&&axis==='y'){assert.ok(after.max.y>.85&&after.max.y<1.5);continue}
      if(name==='assy_done'&&axis==='y'){assert.ok(after.max.y<.8&&after.max.y>.48);continue}
      if (name === 'cnc_raw' && axis === 'y') { assert.ok(after.max.y > .75 && after.max.y < .78); continue }
      if (name === 'fire_ext' && axis === 'y') { assert.ok(after.max.y < .70 && after.max.y > .40); continue }
      assert.ok(Math.abs(before.max[axis] - after.max[axis]) < (name === 'hydrant' && axis === 'y' ? 0.15 : 0.08), `${file}: max ${axis}`)
    }
    let triangles = 0, meshCount = 0
    model.traverse((o) => {
      if (!o.isMesh) return
      meshCount++
      triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
      for (const attr of Object.values(o.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite), `${file}: finite attributes`)
    })
    assert.ok(triangles < 90000, `${file}: excessive triangles ${triangles}`)
    for (const [mesh, geometry, material] of sourceMeshes) {
      assert.equal(mesh.geometry, geometry); assert.equal(mesh.material, material)
      const replacedLabel = (name==='cnc_raw'&&material.name.startsWith('tag_')) || name === 'safety_board' || (name === 'fire_ext' && material.name === 'sign_fire') || (name === 'hydrant' && material.name === 'hydrant_text') || (name.startsWith('exit_sign') && material.name.startsWith('exit_face'))
      if (material.map && !replacedLabel) {
        const label = model.getObjectByName(mesh.name)
        assert.ok(label, `${file}: label preserved`)
        assert.equal(label.material, material); assert.equal(label.geometry, geometry)
      }
    }
    source.traverse((o) => {
      if (o.isMesh || !/^(body|fill_\d+|slot_\d+|cargo_\d+|spindle|forklift|door|door_closed|stack_bad|stack_good|railing|cover|outrigger|guard|guard_removed|flammable|fire_blanket|label|msds_box|chain|cap|cable_damaged|cable_ok|elcb|gas_monitor|blower|sign)$/.test(o.name)) return
      const node = model.getObjectByName(o.name)
      assert.ok(node, `${file}: retained parent ${o.name}`)
      assert.ok(node.position.equals(o.position)); assert.ok(node.quaternion.equals(o.quaternion))
      const motion = createActionMotion(model)
      motion.setState({ [o.name]: true }); motion.setState({ [o.name]: false }, false)
      assert.equal(node.visible, false)
      node.traverse((child) => { if (child.isMesh) { const hits = []; child.raycast({}, hits); assert.equal(hits.length, 0) } })
      motion.dispose(); node.visible = true
    })
    coverage.push({ model: `${dir}/${file}`, triangles, meshes: meshCount, ...detailed.userData.detailStats })
  }
  assert.equal(coverage.length, 64)
  const largest = coverage.reduce((a, b) => a.triangles > b.triangles ? a : b)
  t.diagnostic(`${coverage.length} assets checked; largest ${largest.model}: ${largest.triangles} triangles`)
})

test('all ten maps use detailed shared assets and retain independent state', async (t) => {
  const sources = new Map(), uses = new Map()
  async function check(spec, mapId) {
    if (spec.model && !spec.model.startsWith('characters/')) {
      if (!sources.has(spec.model)) sources.set(spec.model, await asset(spec.model))
      const source=sources.get(spec.model), a=createModelInstance(source,spec.model), b=createModelInstance(source,spec.model)
      const body=a.getObjectByName('body') ?? a.getObjectByName('forklift')
      assert.ok(body, `${mapId}/${spec.model}: rendered body`)
      assert.notEqual(body,b.getObjectByName(body.name))
      body.visible=false
      assert.equal(b.getObjectByName(body.name).visible,true, 'state cannot leak to another map')
      const name=spec.model.split('/').pop().replace('.glb','')
      if (['die_rack','conveyor','exit_sign','exit_sign_l'].includes(name)) {
        assert.ok(a.userData.referenceDetail, `${mapId}: new reference geometry applied`)
        uses.set(name,(uses.get(name) ?? 0)+1)
      }
      if (['trash_bins','press_raw','press_done','cnc_raw','cnc_done','weld_raw','weld_done','assy_raw','assy_done'].includes(name)) {
        assert.equal(a.userData.stockDetail,name,`${mapId}: stock detail applied`)
        uses.set(name,(uses.get(name) ?? 0)+1)
      }
    }
    for(const attachment of spec.attach ?? []) await check(attachment,mapId)
  }
  for(const s of scenarios) { await check(s.hazard,s.id); for(const p of s.props) await check(p,s.id) }
  assert.equal(uses.get('exit_sign'),20)
  assert.equal(uses.get('exit_sign_l'),10)
  assert.ok(uses.get('die_rack')>0); assert.ok(uses.get('conveyor')>0)
  for(const [name,direction] of [['exit_sign','right'],['exit_sign_l','left']]) {
    const instance=createModelInstance(sources.get(`props/${name}.glb`),name)
    assert.equal(instance.getObjectByName('exit_pictogram').material.userData.direction,direction)
  }
  t.diagnostic(`10 maps: ${JSON.stringify(Object.fromEntries(uses))}; ${sources.size} unique non-character assets`)
})

test('recycling openings, hollow stock and flange bores are real geometry', async () => {
  const trash=createModelInstance(await asset('props/trash_bins.glb'),'trash_bins.glb')
  trash.updateMatrixWorld(true)
  const opening=new Raycaster(new Vector3(-.412,1,0),new Vector3(0,-1,0)).intersectObject(trash,true)
  assert.ok(opening.length>0)
  assert.ok(opening[0].point.y<.04,'recycling hole looks through to the container floor')
  const tube=createModelInstance(await asset('props/weld_raw.glb'),'weld_raw.glb')
  tube.updateMatrixWorld(true)
  const through=new Raycaster(new Vector3(1,.22,-.2),new Vector3(-1,0,0)).intersectObject(tube.getObjectByName('fill_3'),true)
  assert.equal(through.length,0,'square tube bore must remain open end to end')
  const wall=new Raycaster(new Vector3(1,.2485,-.2),new Vector3(-1,0,0)).intersectObject(tube.getObjectByName('fill_3'),true)
  assert.ok(wall.length>0,'tube must retain actual wall thickness')
  const flange=createModelInstance(await asset('props/cnc_done.glb'),'cnc_done.glb')
  flange.updateMatrixWorld(true)
  for(const x of [-.25,-.193]) {
    const holes=new Raycaster(new Vector3(x,1,-.12),new Vector3(0,-1,0)).intersectObject(flange.getObjectByName('fill_1'),true)
    assert.equal(holes.length,0,'central and bolt holes stay open after adding the raised face')
  }
})

test('sorting station exports distinct finishes, floor contact and a clear belt passage', async () => {
  const station=await asset('props/sorting_station.glb')
  const bounds=new Box3().setFromObject(station)
  assert.ok(Math.abs(bounds.min.y)<.001)
  assert.ok(Math.abs(bounds.max.y-1.30)<.005)
  const slate=station.getObjectByName('slate_paint').material
  assert.ok(slate.color.b>slate.color.r*2)
  assert.ok(station.getObjectByName('brushed_steel').material.metalness>.7)
  const exit=new Raycaster(new Vector3(-1.34,.805,0),new Vector3(1,0,0),0,.3)
  assert.equal(exit.intersectObject(station,true).length,0)
})

test('sorting belt scrolls independently at the scrap speed and restores its shared material', async () => {
  const source=await asset('hazards/conveyor.glb')
  const belt=()=>createModelInstance(source,'conveyor.glb').getObjectByName('conveyor_detail_belt_green')
  const a=belt(), b=belt(), shared=a.material
  const drive=driveBelt(a)
  drive.at(1)
  const offset=a.material.map.offset.x
  assert.ok(Math.abs(offset*(6+2*Math.PI*.053)/7+.22)<1e-6)
  assert.equal(a.material.bumpMap.offset.x,offset)
  assert.equal(a.material.roughnessMap.offset.x,offset)
  assert.equal(b.material.map.offset.x,0)
  drive.dispose()
  assert.equal(a.material,shared)
})

test('continuous conveyor belt has upper/return runs and an open interior', async () => {
  const model=createModelInstance(await asset('hazards/conveyor.glb'),'conveyor.glb')
  const belt=model.getObjectByName('conveyor_detail_belt_green')
  assert.ok(belt)
  model.updateMatrixWorld(true)
  const top=new Raycaster(new Vector3(0,1,0),new Vector3(0,-1,0)).intersectObject(belt)
  assert.ok(top.some(h=>Math.abs(h.point.y-.803)<.001), 'continuous top surface')
  const bottom=new Raycaster(new Vector3(0,.6,0),new Vector3(0,1,0)).intersectObject(belt)
  assert.ok(bottom.some(h=>Math.abs(h.point.y-.697)<.001), 'lower return surface')
  const gap=new Raycaster(new Vector3(0,.75,1),new Vector3(0,0,-1)).intersectObject(belt)
  assert.equal(gap.length,0,'hollow loop must not become a solid extrusion')
})

test('worker eyelids close quickly and reopen with individually phased motion', () => {
  assert.equal(blinkAt(.07,0),1)
  assert.equal(blinkAt(.07,.4),0)
  assert.equal(blinkAt(.19,0),0)
  for (let t=0;t<12;t+=.01) assert.ok(blinkAt(t,.73)>=0 && blinkAt(t,.73)<=1)
})

test('factory light circuits retain a warm and cool mix and repeatable power', () => {
  const profiles = Array.from({length:18},(_,i)=>lampProfile(i))
  assert.equal(new Set(profiles.map(p=>p.color)).size,2)
  assert.equal(new Set(profiles.map(p=>p.candela)).size,6)
  assert.ok(profiles.every((p,i)=>p.candela>0 && p===lampProfile(i+6)))
})

test('the 64 machining recipes match the equipment library and fit the two local atlases', async () => {
  const names = new Set()
  for (const dir of ['props','hazards']) {
    const files = await readdir(new URL('../public/models/'+dir+'/',import.meta.url))
    for (const file of files) if(file.endsWith('.glb')) names.add(file.slice(0,-4))
  }
  assert.equal(recipes.length,64)
  assert.deepEqual(new Set(recipes.map(row=>row[0])),names)
  for (const suffix of ['normal','shading']) {
    const data = await readFile(new URL('../public/textures/equipment-'+suffix+'.png',import.meta.url))
    assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[1792,1792])
  }
  const stations = new Set(['co2_drum','pipeline_opening','portable_tool'])
  for (const [index,[key,,,,,parent]] of recipes.entries()) {
    let model
    if (key.startsWith('case_')) {
      // The solvent line paints its existing warning stickers onto a canvas.
      const previous = globalThis.document
      globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fillText(){},ellipse(){},fill(){}})})}
      try { model=buildCaseMachine(key.slice(5)) } finally {
        if (previous===undefined) delete globalThis.document
        else globalThis.document=previous
      }
    }
    else if (stations.has(key)) model=addMachining(new Group(),key)
    else {
      const dir = index<30 ? 'hazards' : 'props'
      const url = dir+'/'+key+'.glb'
      model = createModelInstance(await asset(url),url)
    }
    const detail=model.getObjectByName('finish_'+key)
    assert.ok(detail?.isMesh,key)
    if (parent) assert.equal(detail.parent.parent.name,parent,key)
    assert.ok(detail.parent.isLOD && detail.parent.levels.length===2)
    assert.equal(detail.parent.getObjectForDistance(0),detail)
    assert.notEqual(detail.parent.getObjectForDistance(100),detail)
    assert.equal(detail.userData.noCollide,true)
    const geom=detail.geometry
    for (const attr of Object.values(geom.attributes)) assert.ok(attr.array.every(Number.isFinite),key)
    const uv=geom.attributes.uv
    for (let i=0;i<uv.count;i++) {
      assert.equal(Math.floor(uv.getX(i)*8)+8*Math.floor(uv.getY(i)*8),index,key)
    }
    const again=addMachining(model,key)
    assert.equal(again.getObjectsByProperty('name','finish_'+key).length,1)
  }
})

test('local Cycles hatch normal map has the baked resolution', async () => {
  const png = await readFile(new URL('../public/textures/press-cover-normal.png',import.meta.url))
  assert.equal(png.toString('ascii',1,4),'PNG')
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[960,576])
})

test('detailed press preserves functional nodes and animated LOTO solution', async () => {
  const source = await asset('hazards/press.glb')
  const originalCount = source.getObjectByName('body').children.length
  const detailed = detailedPress(source)
  const lid = detailed.getObjectByName('press_inspection_lid')
  assert.equal(lid.geometry.index.count,6)
  assert.equal(lid.geometry.attributes.uv.count,4)
  assert.equal(detailedPress(source), detailed)
  assert.equal(source.getObjectByName('press_detail'), undefined)
  assert.equal(source.getObjectByName('body').children.length, originalCount)
  for (const name of ['body', 'slide', 'flywheel', 'maintenance', 'power_on', 'power_off', 'lock', 'tag']) {
    assert.ok(detailed.getObjectByName(name), name)
  }
  const model = refineSurfaces(detailed.clone(true))
  let triangles = 0
  model.traverse((o) => { if (o.isMesh) triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 })
  assert.ok(triangles < 20000, `press triangle budget: ${triangles}`)
  const hazard = scenarios[0].hazard
  let state = { ...hazard.state }
  const motion = createActionMotion(model)
  motion.setState(state)
  for (const fix of hazard.fix) {
    state = applyFix(state, fix)
    motion.setState(state)
    motion.update(ACTION_DURATION_MS / 1000)
    for (const [name, visible] of Object.entries(state)) assert.equal(model.getObjectByName(name).visible, visible)
  }
  assert.ok(isFixed(hazard, state))
  motion.dispose()
})
