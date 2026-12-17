import assert from 'node:assert/strict'
import test from 'node:test'
import { ShaderChunk, ShaderLib, UniformsUtils } from 'three'
import { installPhotoTone, photoLens } from './photoTone.js'
import { FACTORY_BOX, installBoxProjection, probeBoxMin, probeSH, probeTune, setProbeBox } from './reflectionProbe.js'

test('photo tone replaces the custom tone mapping hook once', () => {
  assert.equal(installPhotoTone(), true)
  assert.equal(installPhotoTone(), true)
  const chunk = ShaderChunk.tonemapping_pars_fragment
  assert.equal(chunk.split('vec3 CustomToneMapping').length, 2)
  assert.match(chunk, /color = NeutralToneMapping\( color \);/)
  assert.match(chunk, /return clamp\( photoLensEffect\( color \), 0\.0, 1\.0 \);/)
  // 렌즈 uniform 은 모든 내장 재질이 같은 객체를 본다. 값이 0 이면 효과가 꺼진다(직접 만든 ShaderMaterial 기본값)
  assert.match(chunk, /if \( photoLens\.x <= 0\.0 \) return color;/)
  for (const lib of [ShaderLib.basic, ShaderLib.standard, ShaderLib.physical, ShaderLib.lambert]) {
    assert.equal(UniformsUtils.clone(lib.uniforms).photoLens.value, photoLens)
  }
})

test('box projection patches the IBL chunk and shares uniforms with every material', () => {
  assert.equal(installBoxProjection(), true)
  const chunk = ShaderChunk.envmap_physical_pars_fragment
  assert.match(chunk, /uniform vec3 probeSH\[ 9 \];/)
  assert.match(chunk, /return probeShIrradiance\( worldNormal \)/)
  assert.match(chunk, /reflectVec = normalize\( mix\( boxed, reflectVec, roughness \* roughness \) \);/)
  // 재질을 만들 때마다 uniform 이 복제되어도 같은 객체를 가리켜야 값 변경이 바로 반영된다
  for (const lib of [ShaderLib.standard, ShaderLib.physical]) {
    const copy = UniformsUtils.clone(lib.uniforms)
    assert.equal(copy.probeBoxMin.value, probeBoxMin)
    assert.equal(copy.probeTune.value, probeTune)
    copy.probeSH.value.forEach((v, i) => assert.equal(v, probeSH[i]))
  }
  setProbeBox(true)
  assert.deepEqual([probeBoxMin.x, probeBoxMin.z, probeBoxMin.w], [FACTORY_BOX.min[0], FACTORY_BOX.min[2], 1])
  setProbeBox(false)
  assert.equal(probeBoxMin.w, 0)
})
