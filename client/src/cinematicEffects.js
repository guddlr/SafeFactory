import { Effect, EffectAttribute, LookupTexture } from 'postprocessing'
import { Matrix4, Uniform, Vector3 } from 'three'

// ── 컬러 그레이딩 LUT ─────────────────────────────────────────────
// 실제 촬영본처럼 보이게 하는 은은한 필름 톤 (sRGB 입력 → 출력).
// 외부 .cube 를 쓰려면 public/luts/grade.cube 를 넣으면 PostFX 가 그것을 우선 사용한다.
const smooth = (x) => x * x * (3 - 2 * x)
export function gradeColor(r, g, b) {
  // 1) 약한 S 커브 대비 + 검정을 아주 살짝 들어 올린 필름 바닥
  const curve = (x) => 0.012 + 0.976 * (x + (smooth(x) - x) * 0.22)
  r = curve(r); g = curve(g); b = curve(b)
  const l = r * 0.2126 + g * 0.7152 + b * 0.0722
  // 2) 전체 채도 8% ↓, CG 같은 민트·초록은 추가로 ↓ (바닥 에폭시가 장난감처럼 보이는 원인)
  const greenish = Math.max(0, g - Math.max(r, b)) * 2.2
  const sat = 0.92 - Math.min(0.12, greenish * 0.5)
  r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat
  // 3) 그림자는 약간 차갑게, 하이라이트는 약간 따뜻하게 (형광등 + 햇빛)
  const shadow = 1 - smooth(Math.min(1, l * 2)), high = smooth(Math.max(0, l * 2 - 1))
  r += -0.012 * shadow + 0.014 * high
  g += 0.002 * shadow + 0.004 * high
  b += 0.016 * shadow - 0.014 * high
  const c = (x) => Math.min(1, Math.max(0, x))
  return [c(r), c(g), c(b)]
}

let lut = null
export function gradeLUT(size = 32) {
  if (lut) return lut
  const t = LookupTexture.createNeutral(size)
  const d = t.image.data
  for (let i = 0; i < d.length; i += 4) [d[i], d[i + 1], d[i + 2]] = gradeColor(d[i], d[i + 1], d[i + 2])
  t.needsUpdate = true
  lut = t
  return t
}

// ── 카메라 모션블러 ───────────────────────────────────────────────
// 깊이로 각 픽셀의 월드 위치를 복원 → 직전 프레임 카메라로 다시 투영 → 그 차이 방향으로 번지게.
// 컷신 카메라 이동·흔들림(충격 순간)에 셔터 블러가 생긴다. 사람·설비 자체의 움직임은 대상이 아님
// (그건 물체별 속도 버퍼가 필요).
const FRAGMENT = /* glsl */`
uniform mat4 uInvViewProj;
uniform mat4 uPrevViewProj;
uniform float uScale;
uniform float uMaxBlur;
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec4 world = uInvViewProj * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  world /= world.w;
  vec4 prev = uPrevViewProj * world;
  vec2 prevUv = (prev.xy / prev.w) * 0.5 + 0.5;
  vec2 v = (uv - prevUv) * uScale;
  float len = length(v);
  if (len < 0.0005) { outputColor = inputColor; return; }
  v *= min(1.0, uMaxBlur / len);
  vec4 sum = inputColor;
  for (int i = 1; i <= 8; i++) {
    float t = float(i) / 8.0 - 0.5;
    sum += texture2D(inputBuffer, clamp(uv + v * t, 0.001, 0.999));
  }
  outputColor = sum / 9.0;
}`

export class CameraMotionBlurEffect extends Effect {
  /** shutter: 셔터각 비율 (180° = 0.5), maxBlur: 화면 폭 대비 최대 번짐 */
  constructor(camera, { shutter = 0.5, maxBlur = 0.035 } = {}) {
    super('CameraMotionBlurEffect', FRAGMENT, {
      // CONVOLUTION 을 달면 별도 패스가 되는데, postprocessing 은 깊이 텍스처를 핑퐁 버퍼에 붙여 두므로
      // 첫 패스가 아닌 곳에서 깊이를 읽으면 피드백 루프(화면 백색)가 난다 → DOF 와 같은 첫 패스에 합친다.
      // inputBuffer(장면 원본)를 직접 샘플링하므로 합쳐도 결과는 같다.
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map([
        ['uInvViewProj', new Uniform(new Matrix4())],
        ['uPrevViewProj', new Uniform(new Matrix4())],
        ['uScale', new Uniform(0)],
        ['uMaxBlur', new Uniform(maxBlur)],
      ]),
    })
    this.camera = camera
    this.shutter = shutter
    this.prev = new Matrix4()
    this.prevPos = new Vector3()
    this.started = false
  }

  update(renderer, inputBuffer, deltaTime) {
    const cam = this.camera, u = this.uniforms
    const viewProj = new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    const pos = new Vector3().setFromMatrixPosition(cam.matrixWorld)
    // 컷이 바뀌는 프레임(카메라가 순간 이동)은 번지지 않게 직전 값을 현재로 맞춘다
    const cut = !this.started || pos.distanceTo(this.prevPos) > 0.6
    u.get('uInvViewProj').value.copy(viewProj).invert()
    u.get('uPrevViewProj').value.copy(cut ? viewProj : this.prev)
    // 프레임레이트와 무관하게 '60fps 기준 셔터 시간' 만큼만 번지도록 정규화
    u.get('uScale').value = deltaTime > 0 ? this.shutter * Math.min(2, (1 / 60) / deltaTime) : 0
    this.prev.copy(viewProj)
    this.prevPos.copy(pos)
    this.started = true
  }
}
