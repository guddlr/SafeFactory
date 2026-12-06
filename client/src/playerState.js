// 1인칭 플레이어의 현재 움직임 (FreeControls 가 매 프레임 쓰고, PlayerBody 가 읽어 몸 동작을 맞춘다)
export const player = {
  active: false,   // 1인칭으로 걷는 중(조작 가능)인지
  feet: [0, 0, 0], // 발 위치 (월드)
  yaw: 0,          // 바라보는 방향 (라디안, +z 기준)
  speed: 0,        // 수평 이동 속도 (m/s)
  moveYaw: 0,      // 바라보는 방향 기준 이동 방향 (0 = 앞, ±π/2 = 옆, π = 뒤)
  air: 0,          // 땅에서 뜬 높이 (m)
  vy: 0,           // 위아래 속도 (m/s)
  jumpT: -1,       // 점프 시작 뒤 지난 시간 (s), 땅이면 -1
  landT: 9,        // 착지 뒤 지난 시간 (s)
  view: 'first',   // 'first' 1인칭 / 'third' 3인칭 (V 키로 바꿈)
  eye: null,       // 눈(머리) 위치 [x,y,z] — 3인칭이어도 거리·대화 판정은 여기서 잰다
}
// 1인칭 걷기·달리기 속도 (m/s): 실제 사람 걸음·뜀 속도에 맞춤
// 3인칭 카메라: 머리 뒤 거리(m)와 위로 올리는 높이(m)
export const THIRD_BACK = 2.4, THIRD_UP = 0.45
export const WALK_SPEED = 2.4, RUN_SPEED = 5.5
// 점프: 처음 위로 3.0 m/s → 약 0.46 m 뜀
export const JUMP_SPEED = 3.0, GRAVITY = 9.8
