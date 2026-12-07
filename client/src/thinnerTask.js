import {toWorld} from './cutscene.js'

// 신너 용기 격리: 현장에 놓인 신너 통을 직접 집어(클릭) 손에 들고, 화기 작업구역 밖의 인화성 물질 저장 캐비닛을 클릭해 넣는다.
// 좌표는 설비(hazard) 기준. 캐비닛 yaw 는 문이 향하는 방향(0 = 설비 +z).
//  s07: 컨베이어 작업대 위 신너 통 + 작업대 오른쪽 아래 바닥에 내려놓은 신너 통 → 용접 구역 반대편(설비 오른쪽 5.5 m) 캐비닛
//  s20: 연마 작업대 위 신너 통 + 난로 앞 바닥에 내려놓은 신너 통 → 난로에서 4.5 m 떨어진 캐비닛
export const THINNER_TASKS={
 s07:{cans:[{pos:[.8,.87,.12],yaw:0},{pos:[.85,0,.82],yaw:-.4}],cabinet:{pos:[5.6,0,-2.4],yaw:-Math.PI/2}},
 s20:{cans:[{pos:[-1.25,.845,-.12],yaw:.5},{pos:[.6,0,.55],yaw:-.2}],cabinet:{pos:[4.5,0,1.5],yaw:-Math.PI/2}},
}
export const THINNER_ITEM='신너 통'
// 캐비닛 충돌 상자(캐비닛 기준, 문 앞면 3 cm 포함)
export const CABINET_SIZE={w:1.09,d:.46,h:1.65}
export const CABINET_BOX={min:[-.545,0,-.23],max:[.545,1.7,.26]}
export const thinnerTask=sc=>sc.hazard.fix?.some(f=>f.action==='remove'&&f.node==='fuel_removed')?THINNER_TASKS[sc.id]??null:null

// 손 닿는 거리 판정에 쓰는 점(월드 좌표): 바닥의 통은 허리 높이로 올려 잡는다
export function thinnerPoints(sc,round){
 const task=thinnerTask(sc);if(!task)return []
 if(round.nodes?.fuel_removed)return [{id:'thinner:cabinet',pos:cabinetFront(sc,1)}]
 const state=round.thinner??{taken:[],stored:0}
 const cans=task.cans.map((can,i)=>({id:`thinner:${i}`,pos:toWorld(sc.hazard,[can.pos[0],Math.max(.5,can.pos[1]+.15),can.pos[2]])})).filter((_,i)=>!state.taken.includes(i))
 return [...cans,{id:'thinner:cabinet',pos:cabinetFront(sc,1)}]
}

// 캐비닛 문 앞(바닥에서 height 높이) 월드 좌표
export function cabinetFront(sc,height=1){
 const {cabinet}=thinnerTask(sc)
 return toWorld(sc.hazard,[cabinet.pos[0]+Math.sin(cabinet.yaw)*.3,height,cabinet.pos[2]+Math.cos(cabinet.yaw)*.3])
}
export function cabinetWorld(sc){
 const {cabinet}=thinnerTask(sc)
 return {pos:toWorld(sc.hazard,cabinet.pos),yaw:(sc.hazard.yaw??0)*Math.PI/180+cabinet.yaw}
}
