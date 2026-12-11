import { thinnerTask } from './thinnerTask.js'
// 설비에서 직접 하는 조치(hazard.fix)를 "직접 조작" 미니 화면으로 바꾸는 정의. 24개 시나리오 공통.
// - target: 현장에서 가까이 가면 보이는 대상 이름 (예: "밸브")
// - item:   현장의 '안전용품 보관함'에서 가져와야 하는 물건 (없으면 맨손)
// - stages: 크게 보기 화면에서 차례로 하는 조작
//     press 버튼 누르기 · lever 레버 내리기 · turn 핸들 돌리기 · place 물건 끌어다 놓기 · snap 자물쇠 채우기
//     bolts 볼트 조이기 · unbolt 볼트 풀어 떼기 · scrub 문질러 닦기 · trace 선 긋기 · drag 물건 옮기기
//     hold 누르고 있기 · measure 측정기 대기 · check 확인 항목 체크·서명
import { toWorld } from './cutscene.js'

export const ITEMS = {
  '자물쇠': { icon: '🔒', shape: 'padlock', color: '#d33c2c', use: '전원·밸브 차단장치에 걸어 아무도 다시 켜지 못하게 잠급니다.' },
  '조작 금지 표지': { icon: '🚫', shape: 'sign', color: '#e33', use: '잠근 차단장치에 걸어 정비 중임을 알립니다.' },
  '추락 위험 표지': { icon: '⚠️', shape: 'sign', color: '#f2c200', use: '개구부 주변에 세워 추락 위험을 알립니다.' },
  '위험 표지': { icon: '⚠️', shape: 'sign', color: '#f2c200', use: '작업구역 경계에 세워 출입을 막습니다.' },
  '대걸레': { icon: '🧽', shape: 'mop', color: '#3a7bd5', use: '바닥 물기를 문질러 닦습니다.' },
  '빗자루': { icon: '🧹', shape: 'broom', color: '#b8893f', use: '마른 먼지를 쓸 때 씁니다. 물기는 닦이지 않습니다.' },
  '청테이프': { icon: '🩹', shape: 'tape', color: '#3466b0', use: '임시로 붙일 때 쓰는 테이프입니다. 안전 조치용이 아닙니다.' },
  '라인 테이프': { icon: '🟨', shape: 'tape', color: '#f5c400', use: '바닥에 보행 통로 구획선을 긋습니다.' },
  '방호덮개': { icon: '🛡️', shape: 'panel', color: '#f1c232', use: '회전부·물림점을 덮어 손이 들어가지 않게 합니다.' },
  '안전펜스': { icon: '🚧', shape: 'fence', color: '#f2c200', use: '보행자와 차량 동선을 나눕니다.' },
  '임시 작업발판': { icon: '🪵', shape: 'plank', color: '#8c9aa5', use: '해체 구간에 걸쳐 놓아 디딜 곳을 만듭니다.' },
  '작업통로 발판': { icon: '🪵', shape: 'plank', color: '#8c9aa5', use: '지붕 위에 깔아 하중을 지지하는 통로를 만듭니다.' },
  '안전대': { icon: '🦺', shape: 'harness', color: '#ff7a1a', use: '죔줄 고리를 독립 지지점에 걸어 추락을 막습니다.' },
  '개구부 덮개': { icon: '⬛', shape: 'panel', color: '#6f7c86', use: '개구부를 덮고 고정해 빠지지 않게 합니다.' },
  '이동식 작업대': { icon: '🪜', shape: 'platform', color: '#3c8d5a', use: '사다리 대신 난간이 있는 작업대에서 양손으로 작업합니다.' },
  '불티 차단막': { icon: '🟫', shape: 'panel', color: '#9b5a2b', use: '용접 불티가 인화물 쪽으로 튀지 않게 막습니다.' },
  '차폐 커버': { icon: '🛡️', shape: 'panel', color: '#5a8fbf', use: '충전부를 덮어 약품이 튀지 않게 합니다.' },
  '새 연결부': { icon: '🔩', shape: 'fitting', color: '#9aa7b0', use: '새는 연결부를 새 것으로 바꿉니다.' },
  '세척 호스': { icon: '🚿', shape: 'hose', color: '#2f8f6f', use: '드럼통 안 잔류물을 물로 씻어 냅니다.' },
  '가스 측정기': { icon: '📟', shape: 'meter', color: '#f0a020', use: '내부 가연성 가스 농도를 잽니다.' },
  '새 전원 케이블': { icon: '🔌', shape: 'cable', color: '#222', use: '손상된 케이블을 새 것으로 바꿉니다.' },
  '새 케이블': { icon: '🔌', shape: 'cable', color: '#222', use: '누전된 케이블을 새 것으로 바꿉니다.' },
  '누전차단기': { icon: '⚡', shape: 'breaker', color: '#e9e9e9', use: '누전되면 전기를 바로 끊어 줍니다.' },
  '신너 통': { icon: '🛢️', shape: 'can', color: '#c9cdd0', use: '인화성 물질 저장 캐비닛에 넣어 화기 작업구역 밖으로 격리합니다.' },
  '송풍기': { icon: '🌀', shape: 'fan', color: '#2c6eb5', use: '안쪽 공기를 강제로 바꿔 줍니다.' },
  '산소농도 측정기': { icon: '📟', shape: 'meter', color: '#1f9d55', use: '산소 농도가 18% 이상인지 잽니다.' },
  '산소·CO₂ 측정기': { icon: '📟', shape: 'meter', color: '#1f9d55', use: '산소·이산화탄소 농도를 잽니다.' },
  '전용 연마공구': { icon: '🛠️', shape: 'tool', color: '#c0392b', use: '손을 대지 않고 공작물을 연마합니다.' },
  '인증 줄걸이': { icon: '⛓️', shape: 'sling', color: '#2f8f3a', use: '하중에 맞는 인증 줄걸이로 인양물을 겁니다.' },
  '출입통제 펜스': { icon: '🚧', shape: 'fence', color: '#e74c3c', use: '인양물·코일 아래로 사람이 못 들어가게 막습니다.' },
  '전도 방지 지지대': { icon: '📐', shape: 'bracket', color: '#e67e22', use: '코일카가 넘어지지 않게 받칩니다.' },
  '방폭 집진청소기': { icon: '🧯', shape: 'vacuum', color: '#3b6e9e', use: '분진을 날리지 않고 빨아들입니다.' },
  '작업허가서': { icon: '📋', shape: 'paper', color: '#fafafa', use: '위험성 평가와 허가 조건을 확인하고 서명합니다.' },
  '안전 난방기': { icon: '♨️', shape: 'heater', color: '#c94a2f', use: '인화성 액체를 쓰지 않는 전기 난방기입니다.' },
  '검전기': { icon: '🔦', shape: 'meter', color: '#e8c41a', use: '단자에 대어 전압이 남아 있는지 확인합니다.' },
  '표면 온도계': { icon: '🌡️', shape: 'meter', color: '#d35400', use: '배관·탑 표면 온도를 잽니다.' },
  '안전핀': { icon: '📍', shape: 'pin', color: '#d33c2c', use: '용기 밸브에 꽂아 기동되지 않게 합니다.' },
}

const lever = (target, text) => ({ target, stages: [{ t: 'lever', text }] })
const press = (target, button = '정지') => ({ target, stages: [{ t: 'press', button }] })
const lock = (target, pre = []) => ({ target, item: '자물쇠', stages: [...pre, { t: 'place', slot: '걸쇠' }, { t: 'snap' }] })
const fit = (target, item, n = 4, more = []) => ({ target, item, stages: [{ t: 'place' }, { t: 'bolts', n }, ...more] })
const swap = (target, item, old, n = 2, more = []) => ({ target, item, stages: [{ t: 'unbolt', n, old }, { t: 'place' }, { t: 'bolts', n }, ...more] })
const sign = (target, item) => ({ target, item, stages: [{ t: 'place' }] })
const measure = (target, item, point, ok) => ({ target, item, stages: [{ t: 'measure', point, ok }] })
const harness = target => ({ target, item: '안전대', stages: [{ t: 'place', slot: '고리 거는 곳' }, { t: 'snap', text: '죔줄 고리(카라비너)를 클릭해 잠금 고리를 채우세요.' }] })
const valveLock = target => lock(target, [{ t: 'turn' }])

const SPEC = {
  s01: { power_off: lever('전원 스위치'), lock: lock('전원 차단장치'), tag: sign('표지 거는 곳', '조작 금지 표지') },
  s02: { power_off: press('정지 버튼'), lock: lock('전원 차단기', [{ t: 'lever' }]), install: fit('풀리 구동부', '방호덮개') },
  s03: { tag: { target: '보행자 통로 바닥 구획선', item: '라인 테이프', stages: [{ t: 'trace' }] }, install: fit('차량·보행자 분리펜스 설치선', '안전펜스', 2) },
  s04: { install: fit('해체 구간', '임시 작업발판'), lock: harness('독립 지지점') },
  s05: { install: fit('배관 사이 개구부', '개구부 덮개'), tag: sign('개구부 주변', '추락 위험 표지') },
  s06: { install: fit('사다리', '이동식 작업대', 2, []), replace: fit('사다리', '이동식 작업대', 2) },
  s07: { remove: { target: '인화성 물질 저장 보관함', stages: [{ t: 'drag', things: ['신너 통', '신너 통'], zone: '격리 보관함' }] }, install: fit('용접 구역', '불티 차단막', 2) },
  s08: { power_off: press('충전 설비 스위치'), install: fit('충전부', '차폐 커버'), replace: swap('누출 연결부', '새 연결부', '연결부', 4, [{ t: 'hold', button: '누설 시험', text: "'누설 시험' 버튼을 게이지가 다 찰 때까지 누르고 있어 새는 곳이 없는지 확인하세요." }]) },
  s09: { lock: lock('분전함 문', [{ t: 'press', button: '문 닫기', door: true }]), remove: { target: '바닥 물기', item: '대걸레', stages: [{ t: 'scrub' }] } },
  s10: { remove: { target: '불안정한 적재물', stages: [{ t: 'drag', things: ['상자', '상자', '상자'], zone: '바닥 팔레트' }] } },
  s11: { power_off: lever('용접기 스위치'), clean_purge: { target: '드럼통', item: '세척 호스', stages: [{ t: 'place', slot: '드럼통 주입구' }, { t: 'hold', button: '세척', text: "'세척' 버튼을 누르고 있어 잔류물과 유증기를 씻어 내세요." }] }, gas_check: measure('드럼통 입구', '가스 측정기', '드럼통 입구', '가연성 가스 0% LEL') },
  s12: { power_off: lever('분쇄기 전원 스위치'), replace: swap('손상된 전원 케이블', '새 전원 케이블', '손상된 케이블'), install: fit('분전반', '누전차단기', 2, [{ t: 'press', button: '시험(TEST)', text: "누전차단기의 '시험(TEST)' 버튼을 눌러 바로 끊기는지 확인하세요." }]) },
  s13: { lock: valveLock('아르곤 공급 밸브'), install: fit('배관 입구', '송풍기', 2, [{ t: 'press', button: '송풍 ON' }]), gas_check: measure('배관 측정구', '산소농도 측정기', '배관 측정구', '산소 20.9% · 정상') },
  s14: { power_off: lever('선반 주전원 스위치'), lock: lock('선반 차단기'), replace: { target: '연마 위치', item: '전용 연마공구', stages: [{ t: 'drag', things: ['손 사포'], zone: '공구함' }, { t: 'place', slot: '공구 홀더' }, { t: 'bolts', n: 2 }] } },
  s15: { power_off: press('롤러 정지 버튼'), lock: lock('롤러 차단기'), install: fit('롤러 물림점', '방호덮개') },
  s16: { install: fit('지붕 위 통로', '작업통로 발판'), lock: harness('독립 지지점') },
  s17: { replace: swap('인양물 연결 줄걸이', '인증 줄걸이', 'PP로프'), install: fit('인양물 아래 출입통제 경계', '출입통제 펜스', 2) },
  s18: { install: fit('코일카', '전도 방지 지지대'), tag: sign('언코일러 작업구역', '위험 표지') },
  s19: { power_off: lever('사일로 설비 스위치'), replace: { target: '청소 구역', item: '방폭 집진청소기', stages: [{ t: 'drag', things: ['압축공기 건'], zone: '공구함' }, { t: 'place', slot: '청소기 자리' }, { t: 'press', button: '집진 ON' }] }, gas_check: { target: '작업허가서 보드', item: '작업허가서', stages: [{ t: 'place', slot: '허가서 보드' }, { t: 'check', rows: ['분진 위험성 평가 완료', '점화원 차단 확인', '방폭 장비 사용'] }] } },
  s20: { remove: { target: '인화성 물질 저장 보관함', stages: [{ t: 'drag', things: ['신너 통', '신너 통'], zone: '격리 보관함' }] }, replace: swap('난로', '안전 난방기', '기름 난로', 2) },
  s21: { power_off: lever('용접기 1차측 스위치'), lock: lock('전원 차단장치'), gas_check: measure('용접기 단자', '검전기', '출력 단자', '전압 0 V · 무전압') },
  s22: { power_off: lever('세척기 전원 스위치'), replace: swap('손상된 케이블', '새 케이블', '누전 케이블'), install: fit('분전반', '누전차단기', 2, [{ t: 'press', button: '시험(TEST)', text: "누전차단기의 '시험(TEST)' 버튼을 눌러 바로 끊기는지 확인하세요." }]) },
  s23: { lock: valveLock('유입 밸브'), clean_purge: { target: '배출 밸브', stages: [{ t: 'turn', dir: -1, text: '배출 밸브 핸들을 반시계 방향으로 돌려 여세요.' }, { t: 'hold', button: '배출·냉각', text: "'배출·냉각' 버튼을 누르고 있어 압력이 0이 될 때까지 응축수를 빼세요." }] }, gas_check: measure('압력·온도계', '표면 온도계', '탑 표면', '압력 0 bar · 38 ℃ 안전') },
  s24: { lock: { target: '기동 장치', item: '안전핀', stages: [{ t: 'lever', text: '기동 격리 레버를 아래로 내려 자동 기동을 막으세요.' }, { t: 'place', slot: '용기 밸브 핀 구멍' }] }, install: fit('용기실 입구', '송풍기', 2, [{ t: 'press', button: '송풍 ON' }]), gas_check: measure('용기실', '산소·CO₂ 측정기', '용기실 안쪽', '산소 20.5% · CO₂ 0.1%') },
}

// 다른 맵·사례에도 쓰는 기본값 (정의가 없을 때)
const FALLBACK = {
  power_off: lever('전원 스위치'), lock: lock('차단장치'), tag: sign('차단장치', '위험 표지'),
  install: fit('설치 위치', '방호덮개'), remove: { target: '치울 물건', stages: [{ t: 'drag', things: ['물건'], zone: '보관함' }] },
  replace: swap('교체 부품', '새 연결부', '기존 부품'), clean_purge: { target: '세척 위치', stages: [{ t: 'hold', button: '세척' }] },
  gas_check: measure('측정 위치', '가스 측정기', '측정 위치', '정상'),
}

export function interactionFor(sc, action) {
  return SPEC[sc.id]?.[action] ?? FALLBACK[action] ?? press('조작 위치', '조작')
}

// 이 현장의 보관함에 놓을 물건: 필요한 것 + 헷갈리는 물건 1개
export function supplyItems(sc) {
  const need = [...new Set(sc.hazard.fix.map(f => interactionFor(sc, f.action).item).filter(Boolean))]
  if (!need.length) return []
  return [...need, sc.id === 's09' ? '빗자루' : '청테이프']
}

// 보관함 위치: 설비에서 3.5~4.5 m, 가구·동선·점검표·작업반장과 떨어진 빈 곳
export function supplySpot(sc, avoid = []) {
  const h = sc.hazard
  if (h.program === 'roof') { const p = toWorld(h, [1.8, 0, 5.5]); return { pos: [p[0], 0, p[2]], yaw: h.yaw * Math.PI / 180 } }
  const dx = sc.camera.pos[0] - h.pos[0], dz = sc.camera.pos[2] - h.pos[2], base = Math.atan2(dx, dz)
  const seg = (x, z, a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(x - a[0] - t * vx, z - a[1] - t * vz) }
  const free = p => Math.abs(p[0]) < 10 && Math.abs(p[2]) < 17.5
    && (h.program!=='grating'||(()=>{
      const angle=h.yaw*Math.PI/180,offsetX=p[0]-h.pos[0],offsetZ=p[2]-h.pos[2]
      const localX=offsetX*Math.cos(angle)-offsetZ*Math.sin(angle),localZ=offsetX*Math.sin(angle)+offsetZ*Math.cos(angle)
      return !(Math.abs(localX)<2.8&&Math.abs(localZ)<2.5)&&!(localX>.7&&localX<5.7&&localZ>-.6&&localZ<2.4)
    })())
    && avoid.every(a => Math.hypot(p[0] - a[0], p[2] - a[2]) > 2.8)
    && sc.props.every(o => {
      if (o.overhead) return true
      const clearance=h.program==='grating'?(o.model==='props/cnc.glb'?3.2:2):1.5
      if (Math.hypot(p[0] - o.pos[0], p[2] - o.pos[2]) < clearance) return false
      const path = o.path ?? o.route ?? []
      return !path.some((a, i) => seg(p[0], p[2], a, path[(i + 1) % path.length]) < 1.1)
    })
  for (const dist of [3.6, 4.4, 5.2])
    for (const off of [0.9, -0.9, 1.3, -1.3, 0.5, -0.5, 1.7, -1.7]) {
      const a = base + off, p = [h.pos[0] + Math.sin(a) * dist, 0, h.pos[2] + Math.cos(a) * dist]
      if (free(p)) return { pos: p, yaw: Math.atan2(h.pos[0] - p[0], h.pos[2] - p[2]) }
    }
  const a = base + 0.9
  return { pos: [h.pos[0] + Math.sin(a) * 3.6, 0, h.pos[2] + Math.cos(a) * 3.6], yaw: a + Math.PI }
}

export const SUPPLY_NAME = '안전용품 보관함'

export const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1); return w + ((c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28) ? a : b) }

// 크게 보기 화면 위에 띄우는 단계 설명 (힌트의 "방법"과 같은 문장)
export function stageText(s, spec) {
  if (s.text) return s.text
  const item = spec.item
  switch (s.t) {
    case 'press': return `'${s.button}' 버튼을 클릭해 누르세요.`
    case 'lever': return '레버를 마우스로 잡고 아래로 끌어 내려 OFF 위치에 두세요. (레버 클릭도 됩니다)'
    case 'turn': return `핸들을 마우스로 잡고 ${s.dir === -1 ? '반시계' : '시계'} 방향으로 원을 그리듯 2바퀴 돌리세요. (마우스 휠로도 돌아갑니다)`
    case 'place': return `손에 든 ${josa(item, '을', '를')} ${s.slot ? `'${s.slot}'` : '점선 자리'}에 끌어다 놓으세요. (물건 클릭 → 자리 클릭도 됩니다)`
    case 'snap': return '자물쇠 고리를 클릭해 "딸깍" 채우세요.'
    case 'bolts': return `볼트 ${s.n}개를 하나씩 클릭해 모두 조이세요.`
    case 'unbolt': return `기존 ${s.old}의 볼트 ${s.n}개를 하나씩 클릭해 풀어 떼어 내세요.`
    case 'scrub': return '마우스 버튼을 누른 채 물기 위를 문질러 젖은 곳을 모두 닦으세요.'
    case 'trace': return '마우스 버튼을 누른 채 노란 점선을 따라 끝까지 끌어 구획선을 그으세요.'
    case 'drag': return `${josa([...new Set(s.things)].join('·'), '을', '를')} 하나씩 끌어 '${s.zone}'에 옮기세요.`
    case 'hold': return `'${s.button}' 버튼을 게이지가 다 찰 때까지 누르고 계세요.`
    case 'measure': return `${josa(item, '을', '를')} '${s.point}'에 끌어다 대고, 수치가 나올 때까지 잠시 기다리세요.`
    case 'check': return '확인 항목을 모두 체크한 뒤 서명란을 클릭하세요.'
    default: return ''
  }
}

// 힌트(작업 수첩)에 쓰는 자세한 방법
export function fixGuide(sc, action) {
  const spec = interactionFor(sc, action)
  const steps = []
  if (action === 'remove' && thinnerTask(sc)) steps.push('현장의 신너 통을 클릭해 집은 뒤 보관함으로 가져가세요.')
  if (spec.item) steps.push(`현장의 노란색 '${SUPPLY_NAME}'에서 ${josa(spec.item, '을', '를')} 클릭해 집어 오세요.${sc.id === 's09' && spec.item === '대걸레' ? ' 빗자루로는 물기가 닦이지 않습니다.' : ''}`)
  steps.push(`${sc.hazard.name}의 '${spec.target}' 표시(주황색 점)로 가까이 가서 클릭하면 크게 보입니다.`)
  if(sc.id==='s04'&&action==='install')steps.push('발판 중앙의 직사각형 빈 구멍이 해체 구간입니다. 주황색 테두리 안쪽 표시를 선택하세요.')
  if(sc.id==='s04'&&action==='lock')steps.push('발판 뒤쪽의 별도 청색 기둥과 가로보에 달린 노란 고리가 독립 지지점입니다. 이동식 크레인 훅이나 해체할 발판에 연결하는 것이 아닙니다.')
  spec.stages.forEach(s => steps.push(stageText(s, spec)))
  return { target: spec.target, item: spec.item ?? null, itemUse: spec.item ? ITEMS[spec.item]?.use : null, steps }
}

// 물건 모양별 실제 크기(가로 x, 세로 z, m) — 보관함 트레이(안쪽 1.12 × 0.56 m)에 넘치지 않게 배치·축소하는 데 쓴다
const SHAPE_SIZE = {
  padlock: [.07, .06], sign: [.16, .15], tape: [.13, .12], panel: [.44, .34], plank: [.3, .5], fence: [.36, .1],
  harness: [.3, .22], platform: [.24, .2], fitting: [.17, .07], hose: [.26, .22], cable: [.26, .22], sling: [.25, .2],
  meter: [.15, .13], breaker: [.09, .08], fan: [.3, .14], tool: [.37, .14], bracket: [.35, .07], vacuum: [.3, .24],
  paper: [.23, .31], heater: [.24, .14], pin: [.17, .1],
}
const TRAY = { x: 1.08, z: 0.52 }
// 대걸레·빗자루처럼 긴 것은 트레이에 눕히면 밖으로 삐져나오므로 카트 옆 거치대에 세운다
export const UPRIGHT = new Set(['mop', 'broom'])

// 보관함 위 물건 자리 (월드 좌표). 집은 물건은 빠진다.
// 트레이 위 물건은 크기만큼 자리를 나눠 갖고, 다 못 들어가면 두 줄로 놓거나 함께 줄인다(scale).
export function supplyLayout(spot, names) {
  const c = Math.cos(spot.yaw), s = Math.sin(spot.yaw)
  const world = (lx, ly, lz) => [spot.pos[0] + lx * c + lz * s, spot.pos[1] + ly, spot.pos[2] - lx * s + lz * c]
  const flat = names.filter(n => !UPRIGHT.has(ITEMS[n]?.shape)), tall = names.filter(n => UPRIGHT.has(ITEMS[n]?.shape))
  const size = n => SHAPE_SIZE[ITEMS[n]?.shape] ?? [.13, .13], GAP = .04
  const fit = rows => {
    const per = Math.ceil(flat.length / rows), lines = Array.from({ length: rows }, (_, r) => flat.slice(r * per, (r + 1) * per))
    const depth = TRAY.z / rows
    let k = 1
    for (const line of lines) {
      const w = line.reduce((a, n) => a + size(n)[0], 0) + GAP * Math.max(0, line.length - 1)
      if (w > 0) k = Math.min(k, TRAY.x / w)
      for (const n of line) k = Math.min(k, depth / size(n)[1])
    }
    return { lines, depth, k }
  }
  let best = fit(1)
  if (flat.length > 1) { const two = fit(2); if (two.k > best.k + .05) best = two }
  const out = {}
  best.lines.forEach((line, r) => {
    const z = best.lines.length > 1 ? (r - (best.lines.length - 1) / 2) * best.depth : 0
    const w = line.reduce((a, n) => a + size(n)[0] * best.k, 0) + GAP * Math.max(0, line.length - 1)
    const spare = (TRAY.x - w) / (line.length + 1) // 남는 자리는 물건 사이에 고루 나눈다
    let x = -TRAY.x / 2 + spare
    for (const name of line) {
      const lx = x + size(name)[0] * best.k / 2; x += size(name)[0] * best.k + GAP + spare
      out[name] = { local: [lx, 0.86, z], scale: best.k, upright: false, pos: world(lx, 0.95, z) }
    }
  })
  tall.forEach((name, i) => {
    const lz = tall.length > 1 ? (i - (tall.length - 1) / 2) * 0.24 : 0
    out[name] = { local: [-0.66, 0, lz], scale: 1, upright: true, pos: world(-0.66, 0.9, lz) }
  })
  return names.map(name => ({ id: `item:${name}`, name, ...out[name] }))
}
