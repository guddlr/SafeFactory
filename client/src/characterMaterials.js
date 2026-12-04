import { Color, MeshPhysicalMaterial, MeshStandardMaterial, ShaderChunk } from 'three'

// Mixamo Ch17 은 몸·옷·안전모·조끼 메시 6개가 재질 하나(Ch17_body)를 공유한다.
// 메시별로 복제해 표면 특성을 나눈다: 피부(살짝 붉은 sheen), 작업복(직물 sheen),
// 안전모(코팅 플라스틱), 안전화(가죽), 조끼(반사띠가 정면에서 은은하게 빛남).
const LOOKS = {
  Ch17_Body: { roughness: 0.78, sheen: 0.35, sheenColor: '#ff9f86', sheenRoughness: 0.55 },
  Ch17_Shirt: { roughness: 1, sheen: 0.7, sheenColor: '#8a8a8a', sheenRoughness: 0.85 },
  Ch17_Pants: { roughness: 1, sheen: 0.6, sheenColor: '#7a7a7a', sheenRoughness: 0.9 },
  Ch17_Helmet: { roughness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.22 },
  Ch17_Boots: { roughness: 0.72, clearcoat: 0.25, clearcoatRoughness: 0.5 },
  Ch17_Vest: { roughness: 0.9, sheen: 0.4, sheenColor: '#9a8a70', sheenRoughness: 0.8, retro: true },
}

function toPhysical(src) {
  const m = new MeshPhysicalMaterial()
  MeshStandardMaterial.prototype.copy.call(m, src)
  m.defines = { STANDARD: '', PHYSICAL: '' }
  return m
}

// 반사띠: 주황 바탕 위 노랑·은색 띠(초록 성분이 높음)만 골라 카메라를 향할수록 밝게
function addRetroReflective(m) {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
float retroMask = smoothstep(0.78, 0.9, diffuseColor.g / max(diffuseColor.r, 0.01)) * smoothstep(0.25, 0.45, diffuseColor.r);`)
      .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * retroMask * pow(max(dot(normal, normalize(vViewPosition)), 0.0), 3.0) * 0.45;
#include <opaque_fragment>`)
  }
}

// 피부: 빛이 살 속으로 퍼지는 효과(서브서피스 산란)를 근사.
// 채널별로 명암 경계를 다르게 감싸서(빨강이 가장 넓게) 그림자 경계가 붉고 부드러워진다 → 플라스틱 같은 피부 방지.
// 정반사(하이라이트)는 원래 식 그대로라 번들거림은 늘지 않는다.
const SKIN_WRAP = 'vec3(0.52, 0.22, 0.14)'
function addSkinScatter(m) {
  const prev = m.onBeforeCompile
  m.onBeforeCompile = (shader, r) => {
    prev?.call(m, shader, r)
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',
      ShaderChunk.lights_physical_pars_fragment.replace(
        'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
        `vec3 skinWrap = ${SKIN_WRAP};
	vec3 skinNL = clamp( ( dot( geometryNormal, directLight.direction ) + skinWrap ) / ( 1.0 + skinWrap ), 0.0, 1.0 );
	reflectedLight.directDiffuse += skinNL * directLight.color * BRDF_Lambert( material.diffuseColor );`))
  }
}

// 작업복 오염: 발·정강이 뼈에 붙은 정점일수록 먼지가 묻어 색이 바래고 거칠어진다.
// 뼈대 가중치로 정하므로 앉거나 쓰러져도 오염 위치(바짓단·신발)가 그대로 따라간다.
function addGrime(m, weights, amount) {
  const prev = m.onBeforeCompile
  const list = Object.entries(weights)
  const sum = list.map(([i, w]) => `g += float(abs(skinIndex.x - ${i}.0) < 0.5) * skinWeight.x * ${w.toFixed(2)};
  g += float(abs(skinIndex.y - ${i}.0) < 0.5) * skinWeight.y * ${w.toFixed(2)};
  g += float(abs(skinIndex.z - ${i}.0) < 0.5) * skinWeight.z * ${w.toFixed(2)};
  g += float(abs(skinIndex.w - ${i}.0) < 0.5) * skinWeight.w * ${w.toFixed(2)};`).join('\n  ')
  m.onBeforeCompile = (shader, r) => {
    prev?.call(m, shader, r)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vGrime;')
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
#ifdef USE_SKINNING
  { float g = 0.0;
  ${sum}
  vGrime = clamp(g, 0.0, 1.0); }
#else
  vGrime = 0.0;
#endif`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGrime;')
      .replace('#include <map_fragment>', `#include <map_fragment>
float grime = vGrime * ${amount.toFixed(2)};
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(1.06, 1.0, 0.9) * 0.9 + 0.05, grime);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 1.0, vGrime * ${amount.toFixed(2)});`)
  }
}

// 발끝 1 → 정강이 0.55 → 허벅지 0.1 (무릎 아래가 가장 더러움)
function legWeights(skeleton) {
  const W = { Foot: 1, ToeBase: 1, Toe_End: 1, Leg: 0.55, UpLeg: 0.1 }, out = {}
  skeleton.bones.forEach((b, i) => {
    const m = b.name.match(/(?:Left|Right)(Foot|ToeBase|Toe_End|UpLeg|Leg)$/)
    if (m) out[i] = W[m[1]]
  })
  return Object.keys(out).length ? out : null
}

/** 원본 GLTF 장면(캐시)에 한 번만 적용 — 이후 SkeletonUtils.clone 이 메시별 재질을 그대로 공유한다 */
export function upgradeCharacterMaterials(scene) {
  scene.traverse((o) => {
    if (!o.isMesh || o.material.userData.fixed) return
    // Mixamo Specular/Glossiness 변환으로 생긴 금속성 → 사람·옷은 비금속
    const look = LOOKS[o.name]
    const m = look ? toPhysical(o.material) : o.material
    m.metalness = 0
    m.metalnessMap = null
    m.roughness = look?.roughness ?? 1
    if (look) {
      for (const k of ['sheen', 'sheenRoughness', 'clearcoat', 'clearcoatRoughness']) if (look[k] != null) m[k] = look[k]
      if (look.sheenColor) m.sheenColor = new Color(look.sheenColor)
      m.envMapIntensity = 0.8
      if (look.retro) addRetroReflective(m)
      if (o.name === 'Ch17_Body') addSkinScatter(m)
      const legs = o.isSkinnedMesh ? legWeights(o.skeleton) : null
      if (legs && (o.name === 'Ch17_Pants' || o.name === 'Ch17_Boots')) addGrime(m, legs, o.name === 'Ch17_Pants' ? 0.42 : 0.3)
      m.customProgramCacheKey = () => o.name // 메시별 셰이더 변형(반사띠·피부·오염)이 섞이지 않게
    }
    m.userData.fixed = true
    m.needsUpdate = true
    o.material = m
  })
}

/** 작업자별 색 변형용 복제 — Material.clone() 은 onBeforeCompile(피부·오염·반사띠 셰이더)을 복사하지 않는다 */
export function cloneCharacterMaterial(m) {
  const c = m.clone()
  c.onBeforeCompile = m.onBeforeCompile
  c.customProgramCacheKey = m.customProgramCacheKey
  return c
}

// 작업자마다 다른 사람처럼: 피부톤·머리색·작업복 바지 색 (텍스처 색에 곱함, 흰색 = 원본)
const SKIN_TONES = ['#ffffff', '#f3ddd0', '#e8c9b2', '#ffe9dc', '#dcb79e', '#f6e2cf']
// 머리·수염 텍스처는 가닥이 회색으로 그려져 있다(원래 어두운 색을 곱해 쓰는 Phong 재질) → 검정~짙은 흑갈색만 곱한다
// 모두 검정 (갈색 기운이 보이지 않게 아주 어둡게)
const HAIR_TONES = ['#151413', '#121110', '#171514', '#131212', '#161413']
const PANTS_TONES = ['#ffffff', '#c9cfd8', '#a7b0bd', '#d8d0c0', '#8e959e']
/** r: 작업자별 고정 난수(0~1). 같은 작업자는 항상 같은 모습 */
export function varyCharacter(meshes, r) {
  const pick = (list, salt) => list[Math.floor(((r * 9301 + salt * 49297) % 1 + 1) % 1 * list.length)]
  const tint = (mesh, color) => {
    if (!mesh) return
    mesh.material = cloneCharacterMaterial(mesh.material)
    mesh.material.color.multiply(new Color(color))
  }
  tint(meshes.Ch17_Body, pick(SKIN_TONES, 1))
  tint(meshes.Ch17_Hair, pick(HAIR_TONES, 2))
  // 반짝이는 회색 광택 대신 머리카락다운 은은한 윤기
  if (meshes.Ch17_Hair) { meshes.Ch17_Hair.material.roughness = .78; meshes.Ch17_Hair.material.metalness = 0; meshes.Ch17_Hair.material.envMapIntensity = .25 }
  tint(meshes.Ch17_Pants, pick(PANTS_TONES, 3))
}
