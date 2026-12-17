import { ShaderChunk, ShaderLib } from 'three'

// ── 플레이 화면용 사진 톤 ─────────────────────────────────────────
// 플레이 중에는 후처리(EffectComposer)를 끄므로 LUT 그레이딩이 없다. 대신 three 의 CustomToneMapping 자리에
// Neutral(Khronos) 톤 매핑 + 그레이딩을 넣어, 재질 셰이더가 톤 매핑할 때 함께 계산되게 한다 (추가 패스 없음).
//  1) Neutral : 중간 밝기의 대비를 유지하고 밝은 형광등·창만 흰색 쪽으로 누른다 (ACES 는 노랗고 진하게 뜸)
//  2) 선형 공간 채도 32% ↓ (sRGB 화면 기준으로 ACES 와 비슷한 채도가 되는 값), 초록이 다른 채널보다 강한 색(에폭시 바닥의 민트색)은 추가로 ↓
//  3) 그림자는 약간 차갑게, 하이라이트는 약간 따뜻하게 (형광등 + 햇빛)
// PostFX.jsx 의 ToneMapping(NEUTRAL) + gradeColor LUT 와 같은 방향의 톤이다.
//  4) 렌즈: 화면 가장자리가 조금 어두워지고(비네트) 아주 옅은 필름 입자(그레인)가 움직인다.
//     화면 좌표는 gl_FragCoord 로 바로 알 수 있어 별도 패스가 필요 없다. photoLens 가 0 이면(값을 안 넣은 셰이더) 꺼진다.
export const PHOTO_TONE_GLSL = /* glsl */`
uniform vec4 photoLens;  // 1/폭, 1/높이, 비네트 세기, 그레인 세기
uniform vec4 photoClock; // x: 시간(초)
vec3 photoLensEffect( vec3 color ) {
	if ( photoLens.x <= 0.0 ) return color;
	vec2 uv = gl_FragCoord.xy * photoLens.xy;
	vec2 c = ( uv - 0.5 ) * 2.0;
	color *= 1.0 - photoLens.z * pow( dot( c, c ) * 0.5, 1.5 ); // 구석 -20 %, 변 가운데 -7 %
	vec2 g = gl_FragCoord.xy + fract( photoClock.x * vec2( 12.9898, 78.233 ) ) * 517.0;
	float n = fract( sin( dot( g, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) + fract( sin( dot( g, vec2( 39.3468, 11.1353 ) ) ) * 24634.6345 ) - 1.0;
	return color * ( 1.0 + n * photoLens.w );
}
vec3 CustomToneMapping( vec3 color ) {
	color = NeutralToneMapping( color );
	float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
	float greenish = max( 0.0, color.g - max( color.r, color.b ) ) * 2.2;
	float sat = 0.68 - min( 0.12, greenish * 0.5 );
	color = mix( vec3( l ), color, sat );
	float shadow = 1.0 - smoothstep( 0.0, 0.25, l );
	float high = smoothstep( 0.35, 0.9, l );
	color += vec3( -0.006, 0.001, 0.008 ) * shadow + vec3( 0.010, 0.003, -0.010 ) * high;
	return clamp( photoLensEffect( color ), 0.0, 1.0 );
}`

const DEFAULT_CUSTOM = 'vec3 CustomToneMapping( vec3 color ) { return color; }'

// 모든 재질이 같은 객체를 보게 ShaderLib 에 넣는다 (reflectionProbe.js 와 같은 방식)
export const photoLens = { x: 0, y: 0, z: 0, w: 0 }
export const photoClock = { x: 0, y: 0, z: 0, w: 0 }
export const LENS = { on: true, vignette: 0.2, grain: 0.035 }

/** 매 프레임 화면 크기·시간을 넣는다. gl 이 null 이면 끈다 */
export function setPhotoLens(gl, time = 0) {
  if (!gl || !LENS.on) { photoLens.x = 0; return }
  const c = gl.domElement
  photoLens.x = 1 / Math.max(1, c.width); photoLens.y = 1 / Math.max(1, c.height)
  photoLens.z = LENS.vignette; photoLens.w = LENS.grain
  photoClock.x = time % 1000
}

/** 앱 시작 시 한 번 호출. 셰이더가 컴파일되기 전에 불러야 한다 */
export function installPhotoTone() {
  const chunk = ShaderChunk.tonemapping_pars_fragment
  if (chunk.includes(DEFAULT_CUSTOM)) {
    ShaderChunk.tonemapping_pars_fragment = chunk.replace(DEFAULT_CUSTOM, PHOTO_TONE_GLSL)
    for (const lib of Object.values(ShaderLib)) {
      lib.uniforms.photoLens = { value: photoLens }
      lib.uniforms.photoClock = { value: photoClock }
    }
  }
  return ShaderChunk.tonemapping_pars_fragment.includes('NeutralToneMapping( color );\n\tfloat l')
}
