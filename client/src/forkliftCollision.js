const ease = x => { x=Math.min(1,Math.max(0,x));return x*x*(3-2*x) }
export const FORKLIFT_HIT = 12.8
// 영상 첫 장면(1.5초)부터 둘 다 움직인다: 지게차는 출하 대기 구역 쪽에서 통로를 따라 내려오고,
// 작업자는 안쪽 벽 옆 통로를 걸어 내려오다가 왼쪽으로 꺾어 지게차 통로를 가로지르다 포크에 치인다.
const MOVE_FROM = 1, VEHICLE_FROM = 8.3
// 작업자 경로(지게차 통로 좌표): 2차 베지에 시작 → 꺾는 점 → 치이는 점
const P0 = [4.4, 2.5], P1 = [4.4, -2.3], P2 = [1.25, -2.3]
const bezier = u => { const v = 1-u; return [v*v*P0[0]+2*v*u*P1[0]+u*u*P2[0], v*v*P0[1]+2*v*u*P1[1]+u*u*P2[1]] }
const PATH = (() => { const n = 96, len = [0]; let prev = bezier(0); for (let k = 1; k <= n; k++) { const p = bezier(k/n); len.push(len[k-1]+Math.hypot(p[0]-prev[0], p[1]-prev[1])); prev = p } return { n, len } })()
export const FORKLIFT_PATH_LENGTH = PATH.len[PATH.n]
function pathAt(d) {
  const { n, len } = PATH; let k = 1; while (k < n && len[k] < d) k++
  const u = (k-1+Math.max(0, Math.min(1, (d-len[k-1])/(len[k]-len[k-1] || 1))))/n
  const p = bezier(u), a = bezier(Math.max(0, u-.01)), b = bezier(Math.min(1, u+.01))
  // 작업자 모델은 -x 쪽을 보고 서 있으므로, 걷는 방향과의 각도만큼 y축으로 돌린다
  return { x: p[0], z: p[1], yaw: Math.atan2(b[1]-a[1], -(b[0]-a[0])) }
}
export function forkliftCollisionAt(t) {
  const approach = Math.min(1, Math.max(0, (t-MOVE_FROM)/(FORKLIFT_HIT-MOVE_FROM)))
  const fall = ease((t-FORKLIFT_HIT)/.7), settle = ease((t-13.5)/.35)
  // 실제로 걸어간 거리(m): 걷기 동작을 이 거리에 맞춰 반복해야 발이 미끄러지지 않는다
  const walkDistance = FORKLIFT_PATH_LENGTH*approach, p = pathAt(walkDistance)
  return {
    vehicle: [1.25, 0, VEHICLE_FROM*(1-approach)-.22*ease((t-FORKLIFT_HIT)/.55)],
    person: [p.x+.5*fall, .20*fall+.035*Math.sin(settle*Math.PI), p.z-.65*fall],
    rotation: [.18*fall, approach < 1 ? p.yaw : 0, -Math.PI/2*fall],
    walking: t >= MOVE_FROM && t < FORKLIFT_HIT,
    walkDistance,
    fall,
  }
}
