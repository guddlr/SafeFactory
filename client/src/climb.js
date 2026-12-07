// 높은 작업발판(S04 분쇄선별기 발판 등)에 1인칭으로 올라갈 수 있게 하는 계단.
// climbFor(sc) 가 계단 위치(설비 기준 좌표)와 floorAt(x, z, 지금 발 높이) 를 돌려준다.
import {pipelineClimb} from './pipelineAccess.js'
import {roofWalkwayHeight} from './roofSafety.js'
import {GRATING_DECK} from './gratingSafety.js'
export function climbFor(sc,nodes={}) {
  const h = sc.hazard
  if(h.model==='hazards/pipeline_opening.glb')return pipelineClimb(h,nodes)
  if (h.program === 'roof') return roofClimb(h,nodes)
  if (h.program !== 'grating') return null
  const deck = 2.1                       // 발판 높이 (caseMachines.js grating y)
  const half = { x: 1.75, z: 1.55 }      // 발판 크기의 절반
  const stair = { x0: 1.75, run: 2.9, z0: 0.45, z1: 1.35, steps: 12 } // 발판 오른쪽 끝에서 바깥으로 내려가는 계단
  const a = (h.yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  const toLocal = (x, z) => { const dx = x - h.pos[0], dz = z - h.pos[2]; return [dx * c - dz * s, dx * s + dz * c] }
  const floorAt = (x, z, feet = 0) => {
    const [lx, lz] = toLocal(x, z)
    if (lz >= stair.z0 && lz <= stair.z1 && lx >= stair.x0 && lx <= stair.x0 + stair.run)
      return deck * (1 - (lx - stair.x0) / stair.run)
    // 발판 위: 계단으로 올라왔을 때만 (발판 밑을 지나갈 때는 바닥)
    if (Math.abs(lx) <= half.x && Math.abs(lz) <= half.z && feet > deck - 0.6) return nodes.walkway&&Math.abs(lx)<=GRATING_DECK.width/2&&Math.abs(lz)<=1.4?GRATING_DECK.top:deck
    return 0
  }
  return { kind: 'stairs', deck, half, stair, floorAt }
}

// S16 지붕: 지붕 면 위를 걷고, 앞 처마에 기대 놓은 사다리로 땅과 오르내린다.
// 지붕 면 높이는 caseMachines.js roof 와 같은 식 (앞 경사 2.4-0.14z, 뒤 경사 2.68+0.14(z+6)).
function roofClimb(h,nodes) {
  const eaveZ = 4.0, eaveY = 2.4 - 0.14 * eaveZ, halfX = 5.9, backZ = -8
  const ladder = { x: 3.8, half: 0.35, z0: eaveZ, z1: eaveZ + 0.8, top: eaveY }
  const roofAt = lz => lz >= -4 ? 2.4 - 0.14 * lz : 2.68 + 0.14 * (lz + 6)
  const a = (h.yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  const toLocal = (x, z) => { const dx = x - h.pos[0], dz = z - h.pos[2]; return [dx * c - dz * s, dx * s + dz * c] }
  const toWorld = (lx, y, lz) => [h.pos[0] + lx * c + lz * s, y, h.pos[2] - lx * s + lz * c]
  const floorAt = (x, z, feet = 0) => {
    const [lx, lz] = toLocal(x, z)
    if (Math.abs(lx - ladder.x) <= ladder.half && lz >= ladder.z0 && lz <= ladder.z1) return ladder.top * (1 - (lz - ladder.z0) / (ladder.z1 - ladder.z0))
    if (Math.abs(lx) <= halfX && lz >= backZ && lz <= eaveZ && feet > 1) return (nodes.walkway?roofWalkwayHeight(lx,lz):null)??roofAt(lz)
    return 0
  }
  // 시작: 지붕 위 오른쪽 앞, 자재를 옮기는 작업자 쪽을 바라봄
  const startXZ = toWorld(3.5, 0, 3.3)
  return { kind: 'ladder', ladder, floorAt, start: { pos: startXZ, look: toWorld(0, roofAt(1) + 1.3, 1), feet: roofAt(3.3) } }
}
