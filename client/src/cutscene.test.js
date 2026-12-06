import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { BEATS, CUT, buildShots, cameraAt, fxLevel, tiltAt } from './cutscene.js'
import { applyCaseVariant } from './caseVariant.js'

const root = new URL('../../shared/', import.meta.url)
const scenarios = readdirSync(new URL('scenarios/', root)).map((f) => JSON.parse(readFileSync(new URL(`scenarios/${f}`, root), 'utf8')))
const scripts = JSON.parse(readFileSync(new URL('cutscenes.json', root), 'utf8'))
const { types } = JSON.parse(readFileSync(new URL('accident_types.json', root), 'utf8'))
const FX = new Set(['run', 'shake', 'impact', 'fall', 'tilt', 'tilt-fall', 'fire', 'tilt-fire', 'spark', 'gas', 'dark'])

test('모든 맵(24개)에 사고 장면 대본이 있다', () => {
  for (const sc of scenarios) {
    const s = scripts[sc.hazard.id]
    assert.ok(s, sc.id); assert.ok(s.c1 && s.c2 && s.title, sc.id); assert.ok(FX.has(s.fx), `${sc.id} ${s.fx}`)
  }
})

test('20초 타임라인: 상황 → 사고 순간 → 14.5초 암전 → 15초 결과 → 20초 버튼', () => {
  assert.deepEqual([CUT.moment, CUT.blackout, CUT.result, CUT.button], [9, 14.5, 15, 20])
  assert.equal(BEATS[0][1], CUT.moment); assert.equal(BEATS[1][1], CUT.blackout)
})

test('모든 맵·사례 변형에서 카메라 컷이 건물 안이고 암전까지 이어진다', () => {
  const cases = types.flatMap((t) => t.cases)
  for (const sc of scenarios) {
    const variants = [sc, ...cases.filter((c) => c.scenario === sc.id).slice(0, 8).map((c) => applyCaseVariant(sc, c))]
    for (const v of variants) {
      const shots = buildShots(v, scripts[v.hazard.id].fx)
      assert.equal(shots[0].from, 0); assert.ok(shots.at(-1).to >= CUT.blackout, v.id)
      for (let i = 1; i < shots.length; i++) assert.equal(shots[i].from, shots[i - 1].to, v.id)
      for (let t = 0; t < CUT.blackout; t += 0.25) {
        const c = cameraAt(shots, t, scripts[v.hazard.id].fx)
        assert.ok(Math.abs(c.pos[0]) < 11.4 && Math.abs(c.pos[2]) < 19.4 && c.pos[1] > 0.2 && c.pos[1] < 7.2, `${v.id} t=${t} ${c.pos}`)
        assert.ok(Math.hypot(c.pos[0] - c.look[0], c.pos[2] - c.look[2]) > 0.3 || Math.abs(c.pos[1] - c.look[1]) > 0.3, `${v.id} t=${t}`)
      }
    }
  }
})

test('사고 연출은 사고 순간(9초) 뒤에만, 암전 전에 정점', () => {
  for (const fx of FX) {
    assert.equal(tiltAt(fx, 8.9), 0); assert.equal(fxLevel(fx, 8.9), 0)
    if (fx.startsWith('tilt')) assert.ok(tiltAt(fx, 14.4) > 0.3, fx)
    if (fx.includes('fire') || fx === 'gas' || fx === 'dark') assert.ok(fxLevel(fx, 14.4) > 0.9, fx)
  }
})

import { IMPACT, VICTIM_SPAWN, victimAt } from './cutscene.js'
import {caughtHands} from './caughtMotion.js'
import {caseMotionAt} from './caseWorkMotion.js'
test('사고 순간 사람이 실제로 움직인다 (모든 맵에 당사자가 있음)', () => {
  for (const sc of scenarios) {
    const hasPerson = (sc.hazard.attach ?? []).some((a) => a.model.startsWith('characters/')) || VICTIM_SPAWN[sc.hazard.id]
    assert.ok(hasPerson, `${sc.id}: 사고 당사자 없음`)
    if(sc.hazard.program){
      const work=caseMotionAt(sc.hazard.program,8),accident=caseMotionAt(sc.hazard.program,14.45)
      assert.equal(work.hit,0);assert.equal(accident.hit,1)
      assert.notDeepEqual(work.position.concat(work.rotation,work.lean),accident.position.concat(accident.rotation,accident.lean),sc.id)
      continue
    }
    const fx = scripts[sc.hazard.id].fx, y0 = sc.hazard.attach?.[0]?.pos?.[1] ?? 0
    const a = victimAt(fx, sc.hazard.id, CUT.moment, y0), b = victimAt(fx, sc.hazard.id, CUT.blackout - 0.05, y0)
    // 적재물 붕괴: 9초에는 아직 박스를 들고 걸어오는 중(넘어지지 않음)
    if(sc.hazard.id==='H-COLL-01')assert.ok(a.rx===0&&a.rz===0&&a.y===0,sc.id)
    else assert.deepEqual(a, { x: 0, y: 0, z: 0, rx: 0, rz: 0 }, sc.id)
    if(['H-CAUGHT-01','H-CAUGHT-02'].includes(sc.hazard.id)){
      assert.equal(caughtHands(sc.hazard.id,CUT.moment).caught,0)
      assert.equal(caughtHands(sc.hazard.id,CUT.blackout-.05).caught,1)
      assert.ok(Math.abs(b.z)<.03&&b.rx===0,'caught hands must not pull the torso through the machine')
    }else assert.ok(Math.abs(b.x) + Math.abs(b.y) + Math.abs(b.z) + Math.abs(b.rx) + Math.abs(b.rz) > 0.3, `${sc.id}: 움직임 없음`)
  }
})
