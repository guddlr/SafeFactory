import { useRef } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Box3 } from 'three'

// 현장에 들어왔을 때 "어디로 가야 하는지" 알려 주는 떠 있는 화살표 + 이름표.
//  - anchor(설비 그룹 ref)가 있으면 그 높이를 재서 꼭대기 위에 띄운다.
//  - 플레이어가 목표 가까이(HIDE_NEAR m) 오면 숨긴다.
//  - 다른 설비에 가려도 보이도록 depthTest 를 끈다.
const HIDE_NEAR = 4
const box = new Box3()

export default function TargetMarker({ anchor, x, z, minTop = 2.2, kicker, label, color = '#ff6a00' }) {
  const group = useRef(), spin = useRef(), tag = useRef(), top = useRef(minTop), wait = useRef(0)
  useFrame(({ camera, clock }, dt) => {
    if (!group.current) return
    wait.current -= dt
    if (anchor?.current && wait.current <= 0) {
      wait.current = 1.5
      box.setFromObject(anchor.current)
      if (!box.isEmpty()) top.current = Math.min(7, Math.max(minTop, box.max.y))
    }
    const near = Math.hypot(camera.position.x - x, camera.position.z - z) < HIDE_NEAR
    group.current.visible = !near
    if (tag.current) tag.current.style.display = near ? 'none' : ''
    group.current.position.set(x, top.current + 0.45 + Math.sin(clock.elapsedTime * 3) * 0.15, z)
    if (spin.current) spin.current.rotation.y += dt * 1.6
  })
  return (
    <group ref={group} name="target_marker">
      <group ref={spin}>
        <mesh position={[0, 0.35, 0]} rotation-x={Math.PI} renderOrder={999}>
          <coneGeometry args={[0.34, 0.7, 4]} />
          <meshBasicMaterial color={color} depthTest={false} transparent opacity={0.95} />
        </mesh>
        <mesh position={[0, 0.95, 0]} renderOrder={999}>
          <boxGeometry args={[0.16, 0.55, 0.16]} />
          <meshBasicMaterial color={color} depthTest={false} transparent opacity={0.95} />
        </mesh>
      </group>
      <Html position={[0, 1.55, 0]} center zIndexRange={[40, 0]} style={{ pointerEvents: 'none' }}>
        <div ref={tag} className="target-marker-tag" style={{ borderColor: color }}>
          <small>{kicker}</small>
          <b>{label}</b>
        </div>
      </Html>
    </group>
  )
}
