// 사례별 맵 변형 (docs/game-design.md "맵: 사고 유형별 '틀' + 사례별 변형")
// 맵 틀(상황 JSON)은 그대로 두고 사고사례에 맞게 바꾼다. 사례 id 를 시드로 써서 같은 사례는 항상 같은 모습.
//
// 사례 내용 반영 (tags 는 tools/maps/build_case_index.py 가 사고 경위 원문에서 뽑음 — 원문에 있는 것만)
//  night       : 야간(19~6시)·새벽 사고  → 조명을 어둡게 (sc.night)
//  maintenance : 정비·수리·점검·교체 중   → 위험 설비 옆에 공구함 + 작업 안내판
//  cleaning    : 청소·이물질 제거·세척 중 → 위험 설비 옆에 청소 대차 + 수거함
//  alone       : 혼자·단독 작업          → 주변 배경 작업자를 거의 다 뺌 (작업반장 + 1명만)
// 시드 변형 (모든 사례)
//  1) 위험 설비 위치: 같은 모델의 정상 설비와 자리(pos·yaw)를 맞바꾼다. 딸린 사람(attach)은 각자 설비를 따라간다.
//     컨베이어 라인 틀(s02)은 라인 전체가 한 덩어리라 바꾸지 않는다.
//  2) 작업자 배치: 설비에 딸리지 않은 배경 작업자 중 0~2명을 뺀다 (작업반장 제외, 최소 2명은 남김).

export { radius }

export function hashSeed(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

export function seededRandom(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const isWorker = (p) => p.model.startsWith('characters/')
const removableWorker = (p) => isWorker(p) && !p.foreman && !p.attach?.length

// 사례 상황에 맞춰 위험 설비 옆에 놓는 소품
const TAG_PROPS = {
  maintenance: [{ model: 'props/tool_cabinet.glb', name: '정비 공구함' }, { model: 'props/sign_stand.glb', name: '작업 안내판' }],
  cleaning: [{ model: 'props/hand_cart.glb', name: '청소 대차' }, { model: 'props/trash_bins.glb', name: '수거함' }],
}

// 바닥 차지 반지름(m, 모델 사각형의 반대각선 근사). 없으면 0.7, 사람은 0.5
const RADIUS = {
  press: 1.6, cnc: 1.9, conveyor: 1.7, welding_zone: 1.9, workbench: 1.0, stack: 0.85, pallet_rack: 1.55,
  die_rack: 0.9, drums_pallet: 0.95, chem_shelf: 1.0, electric_panel: 0.95, platform_edge: 3.8, forklift_aisle: 4.8,
  floor_opening: 0.75, pipeline_opening:2.2, ladder: 0.9, gas_cylinders: 0.85, co2_drum: 1.8, portable_tool: 1.45, confined_tank: 2.6, forklift: 2.4,
  partition: 1.0, weld_screen: 1.05, guard_fence: 1.0, hand_cart: 0.8, safety_board: 1.1, hydrant: 0.8,
  press_raw: 0.8, assy_done: 0.8, weld_raw: 0.85, cnc_raw: 0.8, pallet_jack: 0.9,
}
const radius = (p) => (p.model.startsWith('characters/') ? 0.5 : RADIUS[p.model.split('/').pop().replace('.glb', '')] ?? 0.7)

function clearSpot(sc, props, x, z, itemR = 0.7) {
  if (Math.abs(x) > 10.8 || Math.abs(z) > 18.6) return false
  for (const p of [sc.hazard, ...props]) {
    if (p.overhead || p.pos[1] > 2.5) continue
    const route = p.path ?? p.route
    if (route) {
      for (let i = 0; i < route.length; i++) {
        const [ax, az] = route[i], [bx, bz] = route[(i + 1) % route.length]
        const len = Math.hypot(bx - ax, bz - az) || 1
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (len * len)))
        if (Math.hypot(x - (ax + t * (bx - ax)), z - (az + t * (bz - az))) < 1.0) return false
      }
      continue
    }
    const near = Math.max(radius(p), itemR) + 0.6 + (p === sc.hazard ? 0.6 : 0)
    if (Math.hypot(x - p.pos[0], z - p.pos[2]) < near) return false
  }
  for (const a of sc.layout?.access ?? []) {
    const [x0, x1, z0, z1] = a.rect
    if (x > x0 - 0.6 && x < x1 + 0.6 && z > z0 - 0.6 && z < z1 + 0.6) return false
  }
  return true
}

// 위험 설비 둘레(2.3~4.1 m)에서 빈자리를 찾아 놓는다. 못 찾으면 놓지 않음.
function placeNear(sc, props, items, rand) {
  const [hx, , hz] = sc.hazard.pos
  const start = rand() * Math.PI * 2
  const placed = []
  for (const item of items) {
    let done = false
    for (const r of [2.3, 2.9, 3.5, 4.1]) {
      for (let k = 0; k < 16 && !done; k++) {
        const a = start + (k * Math.PI) / 8
        const x = +(hx + Math.cos(a) * r).toFixed(2), z = +(hz + Math.sin(a) * r).toFixed(2)
        if (!clearSpot(sc, props, x, z, radius(item))) continue
        const yaw = Math.round(((Math.atan2(hx - x, hz - z) * 180) / Math.PI) / 90) * 90 // 설비 쪽을 보게, 90° 단위
        props.push({ model: item.model, pos: [x, 0, z], yaw, nodes: {}, name: item.name, caseProp: true })
        placed.push(item.name)
        done = true
      }
      if (done) break
    }
  }
  return placed
}

/**
 * @param sc   상황 JSON (맵 틀)
 * @param c    사고사례 { id, tags?, hour? }
 */
export function applyCaseVariant(sc, c) {
  if(sc.curatedCase)return {...sc,variant:{caseId:typeof c==='string'?c:c.id,notes:[],reflected:[]}}
  const caseId = typeof c === 'string' ? c : c.id
  const tags = (typeof c === 'string' ? [] : c.tags) ?? []
  const rand = seededRandom(hashSeed(`${sc.id}:${caseId}`))
  let hazard = sc.hazard
  let props = sc.props.slice()
  const notes = []      // 시드 변형
  const reflected = []  // 사례 내용 반영

  // 1) 위험 설비 자리 바꾸기
  const twins = props.map((p, i) => (p.model === hazard.model ? i : -1)).filter((i) => i >= 0)
  if (!hazard.conveyorLine && twins.length) {
    const pick = Math.floor(rand() * (twins.length + 1)) - 1 // -1 = 원래 자리
    if (pick >= 0) {
      const i = twins[pick]
      const other = props[i]
      props[i] = { ...other, pos: hazard.pos, yaw: hazard.yaw }
      hazard = { ...hazard, pos: other.pos, yaw: other.yaw }
      notes.push('위험 설비 위치')
    }
  }

  // 2) 작업자: 혼자 작업한 사례면 거의 다 빼고, 아니면 0~2명 무작위로
  const workers = props.filter(isWorker).length
  const removable = props.map((p, i) => (removableWorker(p) ? i : -1)).filter((i) => i >= 0)
  const drawn = Math.floor(rand() * 3)
  const out = new Set()
  if (tags.includes('alone')) {
    removable.slice(1).forEach((i) => out.add(i))
    if (out.size) reflected.push({ tag: 'alone', text: '혼자 작업 → 주변 작업자 없음' })
  } else {
    const drop = Math.min(drawn, removable.length, Math.max(0, workers - 2))
    while (out.size < drop) out.add(removable[Math.floor(rand() * removable.length)])
    if (drop) notes.push(`작업자 수 (${drop}명 적음)`)
  }
  props = props.filter((_, i) => !out.has(i))

  // 3) 사례 상황 소품
  const varied = { ...sc, hazard }
  for (const tag of ['maintenance', 'cleaning']) {
    if (!tags.includes(tag)) continue
    const placed = placeNear(varied, props, TAG_PROPS[tag], rand)
    if (placed.length) reflected.push({ tag, text: `${tag === 'maintenance' ? '정비 중' : '청소 중'} → 위험 설비 옆에 ${placed.join('·')}` })
  }

  // 4) 야간
  const night = tags.includes('night')
  if (night) reflected.push({ tag: 'night', text: `야간 사고${c.hour != null ? `(${c.hour}시경)` : ''} → 조명 어둡게` })

  return { ...sc, hazard, props, night, variant: { caseId, notes, reflected } }
}
