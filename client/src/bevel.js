import { BoxGeometry, CylinderGeometry, LatheGeometry, Vector2 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// 실제 물체의 모서리는 칼날이 아니다: 판금은 2~6 mm, 주물·도장 설비 몸체는 15~25 mm 정도 굴려져 있고
// 그 곡면에 맺히는 하이라이트가 'CG 같은 날선 윤곽'을 없앤다.
// 모든 코드 생성 형상이 같은 기준을 쓰도록 반지름 규칙을 한곳에 둔다.

/** 재질 이름으로 고른 최대 모서리 반지름 (m) */
export function filletCap(material = '') {
  const name = typeof material === 'string' ? material : material?.name ?? ''
  if (/cast|enamel|press_green|machine_|housing|cabinet|body|panel_paint|yellow_paint|green_paint/.test(name)) return 0.02
  if (/wood|pallet|bench_top|cardboard|paper|carton|label|sign|tape/.test(name)) return 0.004
  if (/rubber|tire|foam|plastic|tote|bin/.test(name)) return 0.01
  if (/steel|metal|alu|chrome|stainless|rail|beam|frame|grate|checker|wire/.test(name)) return 0.006
  return 0.012
}

/** 박스 크기에 맞는 모서리 반지름 — 얇은 판은 두께의 30 %, 덩어리는 짧은 변의 14 % 까지 */
export function filletRadius(size, material) {
  const min = Math.min(...size)
  return Math.min(filletCap(material), min * (min < 0.03 ? 0.3 : 0.14))
}

/** 중심 원점의 모서리 둥근 박스. 반지름이 너무 작으면 일반 박스 (정점 절약) */
export function filletBox(size, material, radius = filletRadius(size, material)) {
  if (!(radius >= 0.0008)) return new BoxGeometry(...size)
  // 곡면 분할: 눈에 띄는 큰 곡면(≥20 mm, 주물 몸체)만 3단, 중간 2단, 작은 모서리는 1단 (법선이 둥글어 하이라이트는 생김)
  // 3단 박스 ≈ 590 삼각형, 1단 ≈ 110 — 모델당 삼각형 예산(visuals.test)을 지키기 위함
  return new RoundedBoxGeometry(...size, radius >= 0.02 ? 3 : radius >= 0.008 ? 2 : 1, radius)
}

/** Y 축 중심, 높이 중앙이 원점인 원기둥 — 위·아래 마개 모서리를 둥글게 (회전체 단면) */
export function filletCylinder(radius, height, material, radial = 32) {
  const f = Math.min(filletCap(material), radius * 0.2, height * 0.25)
  if (!(f >= 0.0008)) return new CylinderGeometry(radius, radius, height, radial)
  const steps = f >= 0.01 ? 4 : f >= 0.004 ? 2 : 1, h = height / 2, pts = []
  const push = (x, y) => {
    const last = pts[pts.length - 1]
    if (!last || Math.hypot(last.x - x, last.y - y) > 1e-7) pts.push(new Vector2(x, y))
  }
  push(0, -h)
  for (let i = 0; i <= steps; i++) { const a = -Math.PI / 2 + (i / steps) * Math.PI / 2; push(radius - f + Math.cos(a) * f, -h + f + Math.sin(a) * f) }
  for (let i = 0; i <= steps; i++) { const a = (i / steps) * Math.PI / 2; push(radius - f + Math.cos(a) * f, h - f + Math.sin(a) * f) }
  push(0, h)
  return new LatheGeometry(pts, radial)
}
