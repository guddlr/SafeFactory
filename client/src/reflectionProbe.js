import { CubeCamera, DataUtils, HalfFloatType, LinearMipmapLinearFilter, Scene, ShaderChunk, ShaderLib, Vector3, WebGLCubeRenderTarget } from 'three'
import { LightProbeGenerator } from 'three/examples/jsm/lights/LightProbeGenerator.js'

// ── 공장 반사 프로브 ──────────────────────────────────────────────
// 금속·유광 표면이 실제 공장 내부를 비추도록, 장면을 다 불러온 뒤 공장 가운데에서 큐브맵을 한 번 찍어
// scene.environment 로 쓴다. 한 점에서 찍은 반사는 위치가 어긋나므로 공장 내부 상자(벽·바닥·지붕)에
// 반사선을 맞춰 방향을 고치는 '박스 투영'을 재질 셰이더에 넣는다 (Unity/Unreal 반사 프로브와 같은 방식).
// 확산광(irradiance)은 프로브로 바꾸지 않는다. 기존 HDRI 를 구면 조화(SH) 9계수로 줄여 계속 쓰므로
// 장면 밝기와 빛의 방향은 그대로이고, 금속·유광 표면에 비치는 모습만 실제 공장으로 바뀐다.
//
// 재질마다 uniform 을 달면 모든 셰이더를 다시 컴파일해야 하므로, ShaderLib 의 표준·물리 재질 uniform 에
// 공유 객체를 넣는다. cloneUniforms 는 Vector 가 아닌 일반 객체를 복사하지 않고 그대로 넘기므로
// 모든 재질이 같은 객체를 보고, 값을 바꾸면 다음 프레임에 그대로 반영된다.

// 공장 내부 (factory_01.glb 벽 ±12 × ±20 m, 처마 5.41 m · 용마루 7.83 m 의 중간 높이)
export const FACTORY_BOX = { min: [-11.9, 0, -19.9], max: [11.9, 7.3, 19.9] }
// 사람 머리 위, 천장 등 아래. 플레이어 손이나 작업자가 큐브 한 면을 가리지 않게 높이 둔다
export const PROBE_POSITION = [0, 3.2, 0]

// w: 1 이면 박스 투영 사용
export const probeBoxMin = { x: 0, y: 0, z: 0, w: 0 }
export const probeBoxMax = { x: 0, y: 0, z: 0, w: 0 }
export const probeCenter = { x: 0, y: 0, z: 0 }
// x: 프로브를 쓰는 동안 HDRI 확산광(SH)에 곱하는 배율 = HDRI 세기 ÷ 프로브 세기
export const probeTune = { x: 1, y: 0, z: 0, w: 0 }
// HDRI 의 확산광 SH 9계수 (월드 좌표, 환경맵 회전 반영). 배열은 cloneUniforms 가 얕게 복사하므로 Vector3 를 공유한다
export const probeSH = Array.from({ length: 9 }, () => new Vector3())

const IRRADIANCE = 'vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );'
// three 의 shGetIrradianceAt 과 같은 식 (lights_pars_begin 이 이 청크보다 뒤에 들어가서 따로 둔다)
const SH_GLSL = /* glsl */`
	uniform vec4 probeBoxMin;
	uniform vec4 probeBoxMax;
	uniform vec3 probeCenter;
	uniform vec4 probeTune;
	uniform vec3 probeSH[ 9 ];
	vec3 probeShIrradiance( in vec3 n ) {
		float x = n.x, y = n.y, z = n.z;
		vec3 r = probeSH[ 0 ] * 0.886227;
		r += probeSH[ 1 ] * 2.0 * 0.511664 * y;
		r += probeSH[ 2 ] * 2.0 * 0.511664 * z;
		r += probeSH[ 3 ] * 2.0 * 0.511664 * x;
		r += probeSH[ 4 ] * 2.0 * 0.429043 * x * y;
		r += probeSH[ 5 ] * 2.0 * 0.429043 * y * z;
		r += probeSH[ 6 ] * ( 0.743125 * z * z - 0.247708 );
		r += probeSH[ 7 ] * 2.0 * 0.429043 * x * z;
		r += probeSH[ 8 ] * 0.429043 * ( x * x - y * y );
		return max( r, vec3( 0.0 ) );
	}`
const SEARCH = 'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );'
const BOX_GLSL = /* glsl */`${SEARCH}
			if ( probeBoxMin.w > 0.5 ) {
				// 화면 픽셀의 월드 위치 (뷰 행렬 회전의 전치로 되돌림)
				vec3 probeWorld = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
				if ( all( greaterThan( probeWorld, probeBoxMin.xyz - 0.25 ) ) && all( lessThan( probeWorld, probeBoxMax.xyz + 0.25 ) ) ) {
					vec3 safeDir = reflectVec + vec3( equal( reflectVec, vec3( 0.0 ) ) ) * 1e-5;
					vec3 toMax = ( probeBoxMax.xyz - probeWorld ) / safeDir;
					vec3 toMin = ( probeBoxMin.xyz - probeWorld ) / safeDir;
					vec3 far = max( toMax, toMin );
					float hit = max( 0.0, min( min( far.x, far.y ), far.z ) );
					vec3 boxed = normalize( probeWorld + reflectVec * hit - probeCenter );
					// 거친 표면은 넓은 범위를 평균하므로 투영 효과를 줄인다
					reflectVec = normalize( mix( boxed, reflectVec, roughness * roughness ) );
				}
			}`

let installed = false
/** 앱 시작 시 한 번, 셰이더가 컴파일되기 전에 부른다 */
export function installBoxProjection() {
  if (installed) return true
  const chunk = ShaderChunk.envmap_physical_pars_fragment
  if (!chunk.includes(SEARCH) || !chunk.includes(IRRADIANCE)) return false
  ShaderChunk.envmap_physical_pars_fragment = chunk
    .replace('#ifdef USE_ENVMAP', '#ifdef USE_ENVMAP\n' + SH_GLSL)
    .replace(IRRADIANCE, IRRADIANCE + '\n\t\t\tif ( probeBoxMin.w > 0.5 ) return probeShIrradiance( worldNormal ) * envMapIntensity * probeTune.x;')
    .replace(SEARCH, BOX_GLSL)
  for (const lib of [ShaderLib.standard, ShaderLib.physical]) {
    lib.uniforms.probeBoxMin = { value: probeBoxMin }
    lib.uniforms.probeBoxMax = { value: probeBoxMax }
    lib.uniforms.probeCenter = { value: probeCenter }
    lib.uniforms.probeTune = { value: probeTune }
    lib.uniforms.probeSH = { value: probeSH }
  }
  installed = true
  return true
}

export function setProbeBox(on, box = FACTORY_BOX, center = PROBE_POSITION) {
  Object.assign(probeBoxMin, { x: box.min[0], y: box.min[1], z: box.min[2], w: on ? 1 : 0 })
  Object.assign(probeBoxMax, { x: box.max[0], y: box.max[1], z: box.max[2], w: on ? 1 : 0 })
  Object.assign(probeCenter, { x: center[0], y: center[1], z: center[2] })
}

/**
 * 공장 내부를 큐브맵으로 찍어 PMREM 텍스처를 돌려준다 (렌더 타깃은 호출한 쪽에서 dispose).
 * 찍는 동안에는 기존 환경맵(HDRI)으로 그려지고, 톤 매핑 없이 선형 HDR 로 저장된다.
 * 장면이 아직 안개·배경만 보이는 상태(불러오는 중)라면 null 을 돌려준다.
 */
export function captureProbe(gl, scene, generator, { size = 256, position = PROBE_POSITION } = {}) {
  const cubeTarget = new WebGLCubeRenderTarget(size, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
  const camera = new CubeCamera(0.5, 80, cubeTarget)
  camera.position.set(...position)
  camera.updateMatrixWorld(true)
  const wasBox = probeBoxMin.w
  setProbeBox(false) // 찍는 동안에는 이전 환경맵이 박스 투영되지 않게
  camera.update(gl, scene)
  probeBoxMin.w = probeBoxMax.w = wasBox
  const ok = hasDetail(gl, cubeTarget)
  const pmrem = ok ? generator.fromCubemap(cubeTarget.texture) : null
  cubeTarget.dispose()
  return pmrem
}

const SAMPLE = 32
const _half = new Uint16Array(SAMPLE * SAMPLE * 4)
/** 옆면 네 장의 가운데를 읽어 밝기 차이가 거의 없으면(배경·안개만 찍힘) false */
function hasDetail(gl, target) {
  const lum = []
  for (const face of [0, 1, 4, 5]) {
    gl.readRenderTargetPixels(target, (target.width - SAMPLE) / 2, (target.height - SAMPLE) / 2, SAMPLE, SAMPLE, _half, face)
    for (let i = 0; i < _half.length; i += 4) lum.push(DataUtils.fromHalfFloat(_half[i]) * 0.3 + DataUtils.fromHalfFloat(_half[i + 1]) * 0.6 + DataUtils.fromHalfFloat(_half[i + 2]) * 0.1)
  }
  const mean = lum.reduce((a, b) => a + b, 0) / lum.length
  const std = Math.sqrt(lum.reduce((a, b) => a + (b - mean) ** 2, 0) / lum.length)
  return std > mean * 0.04
}

/**
 * 등장방형 HDRI 를 환경맵과 같은 회전으로 작은 큐브에 그려 확산광 SH 9계수를 구해 probeSH 에 넣는다.
 * scene.backgroundRotation 과 environmentRotation 은 three 안에서 같은 방식으로 돌리므로 방향이 맞는다.
 */
export async function setHdriIrradiance(gl, hdr, rotationY = 0) {
  const scene = new Scene()
  scene.background = hdr
  scene.backgroundRotation.y = rotationY
  const target = new WebGLCubeRenderTarget(32, { type: HalfFloatType })
  new CubeCamera(0.1, 10, target).update(gl, scene)
  try {
    const probe = await LightProbeGenerator.fromCubeRenderTarget(gl, target)
    probe.sh.coefficients.forEach((c, i) => probeSH[i].copy(c))
    return true
  } finally {
    target.dispose()
  }
}
