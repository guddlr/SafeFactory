import { useMemo } from 'react'

// 작업발판으로 올라가는 철제 계단 (climb.js 의 치수 그대로). 설비 기준 좌표에 놓인다.
function Ladder({ sc, ladder }) {
  const rungs = Math.floor((ladder.top + 0.9) / 0.3)
  const len = Math.hypot(ladder.top + 1, ladder.z1 - ladder.z0), tilt = Math.atan2(ladder.z1 - ladder.z0, ladder.top + 1)
  const mat = <meshStandardMaterial color="#d7a91a" metalness={0.35} roughness={0.55} />
  return (
    <group name="climb_ladder" position={sc.hazard.pos} rotation-y={sc.hazard.yaw * Math.PI / 180}>
      {/* 땅(z1)에서 처마(z0) 위 1 m 까지 기대 놓은 사다리 */}
      <group position={[ladder.x, 0, ladder.z1]} rotation-x={-tilt}>
        {[-0.22, 0.22].map(x => <mesh key={x} position={[x, len / 2, 0]} castShadow><boxGeometry args={[0.05, len, 0.07]} />{mat}</mesh>)}
        {Array.from({ length: rungs }, (_, i) => <mesh key={i} position={[0, 0.3 * (i + 1), 0]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.018, 0.018, 0.44, 8]} />{mat}</mesh>)}
      </group>
    </group>
  )
}

export default function Stairs({ sc, climb }) {
  if (climb.kind === 'ladder') return <Ladder sc={sc} ladder={climb.ladder} />
  const { deck, stair } = climb
  const steps = useMemo(() => Array.from({ length: stair.steps }, (_, i) => i), [stair.steps])
  const rise = deck / stair.steps, tread = stair.run / stair.steps
  const zMid = (stair.z0 + stair.z1) / 2, width = stair.z1 - stair.z0
  const len = Math.hypot(stair.run, deck), slope = Math.atan2(deck, stair.run)
  return (
    <group name="climb_stairs" position={sc.hazard.pos} rotation-y={sc.hazard.yaw * Math.PI / 180}>
      {steps.map(i => (
        <mesh key={i} position={[stair.x0 + stair.run - (i + 0.5) * tread, (i + 1) * rise - 0.02, zMid]} castShadow receiveShadow>
          <boxGeometry args={[tread + 0.02, 0.04, width]} />
          <meshStandardMaterial color="#7c858a" metalness={0.5} roughness={0.55} />
        </mesh>
      ))}
      {[stair.z0 - 0.03, stair.z1 + 0.03].map(z => (
        <group key={z}>
          {/* 옆판 */}
          <mesh position={[stair.x0 + stair.run / 2, deck / 2, z]} rotation-z={-slope}>
            <boxGeometry args={[len, 0.18, 0.05]} />
            <meshStandardMaterial color="#e0b21b" metalness={0.3} roughness={0.6} />
          </mesh>
          {/* 손잡이 */}
          <mesh position={[stair.x0 + stair.run / 2, deck / 2 + 0.95, z]} rotation-z={Math.PI / 2 - slope}>
            <cylinderGeometry args={[0.025, 0.025, len, 10]} />
            <meshStandardMaterial color="#e0b21b" metalness={0.3} roughness={0.5} />
          </mesh>
          {[0.1, 0.5, 0.9].map(t => (
            <mesh key={t} position={[stair.x0 + stair.run * (1 - t), deck * t + 0.48, z]}>
              <boxGeometry args={[0.04, 0.95, 0.04]} />
              <meshStandardMaterial color="#e0b21b" metalness={0.3} roughness={0.5} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}
