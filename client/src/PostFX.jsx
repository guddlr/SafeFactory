import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, DepthOfField, EffectComposer, N8AO, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { BlendFunction, LUT3DEffect, LUTCubeLoader, ToneMappingMode } from 'postprocessing'
// 주의: <primitive> 에 dispose={null} 을 주면 R3F 가 객체의 dispose 메서드를 null 로 덮어쓴다 → 화면 전환 시 크래시.
// primitive 는 R3F 가 자동 정리하지 않으므로 아래 useEffect 에서 직접 정리한다.
import { Vector3 } from 'three'
import { CameraMotionBlurEffect, gradeLUT } from './cinematicEffects.js'

/** 컷신 카메라가 매 프레임 바라보는 점 — CutsceneRig 가 갱신, DOF 가 초점으로 사용 */
export const cineFocus = new Vector3()

// 실제 카메라 LUT(.cube)를 쓰려면 public/luts/ 에 넣고 경로를 적는다. null 이면 코드 그레이딩.
const CUSTOM_LUT = null // 예: '/luts/grade.cube'

function CinematicDOF() {
  const dof = useRef()
  useFrame(() => { if (dof.current?.target) dof.current.target.copy(cineFocus) })
  // 50mm 급 화각에서 인물·설비에 초점, 배경은 은은하게 흐림
  return <DepthOfField ref={dof} target={[0, 0, 0]} focalLength={0.05} bokehScale={3.2} height={480} />
}

function MotionBlur() {
  const camera = useThree((s) => s.camera)
  const effect = useMemo(() => new CameraMotionBlurEffect(camera), [camera])
  useEffect(() => {
    if (import.meta.env.DEV) window.__motionBlur = effect // 개발용: 셔터·최대 번짐 조절 확인
    return () => effect.dispose()
  }, [effect])
  return <primitive object={effect} />
}

// @react-three/postprocessing 의 <LUT> 는 렌더마다 효과를 새로 만들어서 직접 한 번만 만든다
function Grade() {
  const [lut, setLut] = useState(() => gradeLUT())
  useEffect(() => {
    if (!CUSTOM_LUT) return
    let alive = true
    new LUTCubeLoader().loadAsync(CUSTOM_LUT).then((t) => { if (alive) setLut(t) }).catch(() => {})
    return () => { alive = false }
  }, [])
  const effect = useMemo(() => new LUT3DEffect(lut, { tetrahedralInterpolation: true }), [lut])
  useEffect(() => () => effect.dispose(), [effect])
  return <primitive object={effect} />
}

/**
 * 고품질 후처리 체인.
 *  MotionBlur·DOF : 컷신에서만. 깊이를 읽는 효과는 모두 '첫 패스'에 있어야 한다 (아니면 깊이 텍스처 피드백 루프로 화면이 하얗게 됨)
 *  N8AO       : 모서리·바닥 접촉부 차폐 (실사감의 핵심)
 *  Bloom      : 형광등·창·용접 불꽃 등 HDR 광원 번짐 (threshold 1 → 일반 표면은 영향 없음)
 *  ToneMapping(ACES) → LUT 그레이딩 → Vignette → 미세 필름 노이즈 → SMAA
 */
export default function PostFX({ cinematic = false, night = false }) {
  return (
    <EffectComposer key={cinematic ? 'cine' : 'play'} multisampling={0} enableNormalPass={false}>
      {cinematic && <MotionBlur />}
      {cinematic && <CinematicDOF />}
      <N8AO aoRadius={1.1} distanceFalloff={0.9} intensity={night ? 1.6 : 2.4} aoSamples={12} denoiseSamples={6} halfRes screenSpaceRadius={false} />
      <Bloom luminanceThreshold={1} luminanceSmoothing={0.25} intensity={night ? 0.9 : 0.55} mipmapBlur radius={0.7} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Grade />
      <Vignette offset={0.32} darkness={cinematic ? 0.55 : 0.38} />
      <Noise opacity={0.035} premultiply blendFunction={BlendFunction.NORMAL} />
      <SMAA />
    </EffectComposer>
  )
}
