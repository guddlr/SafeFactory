// Labels describe the selected physical action, including distractors.
// Action IDs remain stable for scoring; the chosen label is saved with the log.
const LABELS={
  press:{install:'프레스 방호장치 설치',power_off:'프레스 전원 차단',lock:'전원 차단장치 잠금',tag:'정비 중 조작 금지 표지 부착',instruct_worker:'프레스 정비 중지·위험구역 이탈 지시'},
  conveyor:{install:'컨베이어 방호덮개 설치',remove:'컨베이어 주변 적치물 제거',power_off:'컨베이어 전원 차단',lock:'컨베이어 전원 차단장치 잠금',tag:'컨베이어 조작 금지 표지 부착',instruct_worker:'컨베이어 작업 중지·위험구역 이탈 지시'},
  forklift_aisle:{install:'보행자 안전펜스 설치',tag:'보행 통로 구획선 표시',instruct_worker:'지게차 통로 보행 중지 지시'},
  platform_edge:{install:'작업발판 안전난간 설치',tag:'추락 위험 표지 부착',instruct_worker:'작업발판 위 작업 중지 지시'},
  floor_opening:{install:'바닥 개구부 덮개 설치',tag:'개구부 추락 위험 표지 부착'},
  pipeline_opening:{install:'배관 사이 개구부 덮개 설치·고정',tag:'배관 사이 개구부 추락 위험 표지 부착',instruct_worker:'배관 변경 작업·배관 위 이동 중지 지시'},
  ladder:{install:'적합한 작업발판 설치·전도 방지',replace:'양손 작업에 적합한 작업발판으로 교체',instruct_worker:'사다리 위 작업 중지 지시'},
  welding_zone:{install:'불티 비산 방지포 설치',remove:'용접 주변 인화성 물질 제거',power_off:'용접기 전원 차단',tag:'화기 사용 금지 표지 부착',instruct_worker:'용접 작업 중지·안전거리 확보 지시'},
  chem_shelf:{install:'물질안전보건자료(MSDS) 비치함 설치',remove:'약품 용기 작업구역 밖으로 이동',tag:'약품 용기 경고표지 부착'},
  electric_panel:{remove:'분전함 앞 바닥 물기 제거',power_off:'분전함 전원 차단',lock:'분전함 문 닫기·잠금',tag:'분전함 조작 금지 표지 부착'},
  stack:{remove:'불안정한 적재물 내려 안전하게 재적재',tag:'적재물 붕괴 위험 표지 부착'},
  gas_cylinders:{remove:'가스 용기를 보관구역 밖으로 이동',tag:'가스 용기 화기 금지 표지 부착'},
  co2_drum:{power_off:'CO₂ 용접기 전원 차단',clean_purge:'드럼통 잔류물 세척·유증기 제거',gas_check:'드럼통 내부 가스 측정·안전 확인',tag:'드럼통 화기작업 금지 표지 부착',instruct_worker:'드럼통 용단 작업 중지 지시'},
  portable_tool:{install:'전동공구 누전차단기 설치',replace:'손상된 전원 케이블 교체',power_off:'전동공구 전원 차단',instruct_worker:'전동공구 작업 중지·접촉 금지 지시'},
  confined_tank:{lock:'탱크 출입구 잠금',tag:'밀폐공간 출입금지 표지 설치',instruct_worker:'탱크 진입 중지·입구에서 대기 지시'},
  forklift:{instruct_worker:'지게차 운행 중지 지시'},
}
export function actionLabel(spec,id,nodes=spec.state??spec.nodes??{}){
  if(spec.program==='condensate'&&id==='gas_check')return '잔압 해소·안전 작업 온도 확인 후 분해 허가'
  if(spec.actionLabels?.[id])return spec.actionLabels[id]
  const stem=spec.model.split('/').pop().replace('.glb',''),name=spec.name??'선택한 설비'
  if(id==='not_hazard')return '위험요소가 아니라고 판단'
  if(id==='install'&&stem==='confined_tank')return nodes.gas_monitor&&!nodes.blower?'환기 송풍기 설치':'산소·유해가스 측정기 설치'
  if(id==='install'&&stem==='gas_cylinders')return nodes.chain&&!nodes.cap?'미사용 가스 용기 보호캡 씌우기':'가스 용기 전도 방지 체인 설치'
  if(id==='instruct_worker'&&spec.id==='H-PPE-01')return '작업자에게 안전모 착용 지시'
  if(LABELS[stem]?.[id])return LABELS[stem][id]
  if(id==='instruct_worker')return spec.path?.length?'이동·운반 작업 중지 지시':'현재 작업 중지 지시'
  return ({power_off:`${name} 전원 차단`,lock:`${name} 전원 차단장치 잠금`,tag:`${name} 접근·조작 금지 표지 부착`,remove:`${name} 작업구역 밖으로 이동`,replace:`${name} 새 제품으로 교체`,install:`${name} 방호장치 설치`,clean_purge:`${name} 잔류물 세척·유증기 제거`,gas_check:`${name} 가스 측정·안전 확인`})[id]??id
}
