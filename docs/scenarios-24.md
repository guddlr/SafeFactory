# 24개 전용 사례 시나리오

2026-12-01 안전보건공단 국내재해사례 API를 다시 수집했다. 제조업 1,468건과 건설업 4,216건 중 제조업 사례 24건을 장면과 일대일로 연결했다. 유형별 4건이며 무관한 원문을 같은 영상에 무작위로 연결하지 않는다.

| 유형 | 장면 | 실제 사례 | API 게시번호 |
|---|---|---|---|
| 기계 사고 | s01 | 프레스 비정형 작업 중 끼임 | 20260413152319XKB88K |
| 기계 사고 | s02 | 컨베이어 청소작업 중 테일풀리 사이 끼임 | 20211229114001ZKOF59 |
| 기계 사고 | s14 | 선반 가공 작업 중 말림 | 20251012141009RW5066 |
| 기계 사고 | s15 | 롤러기 표면 청소 중 끼임 | 20260413161339UPOYOS |
| 추락 사고 | s04 | 작업발판 위에서 점검 중 추락 | 20260903134444M62KYD |
| 추락 사고 | s05 | 배관 밟고 이동중 개구부에서 추락 | 20260930132837YU4TVK |
| 추락 사고 | s06 | 천장조명 설치 작업 중 떨어짐 | 20260930132929IOOG53 |
| 추락 사고 | s16 | 태양광 설치작업중 지붕에서 추락 | 201910071912042CS24D |
| 운반 사고 | s03 | 지게차와 부딪힘 | 20241231142129LE9WC4 |
| 운반 사고 | s10 | 무너지는 하적단에 깔림 | 20260727105158BW86DW |
| 운반 사고 | s17 | 천장주행 크레인 인양물 낙하 | 20260428154744HJQQ22 |
| 운반 사고 | s18 | 설비에 코일 장착 작업 중 코일에 깔림 | 20251120112824D5H2F6 |
| 화재·폭발 사고 | s07 | 희석제 취급 중 화재발생 | 20260629201715BY3E43 |
| 화재·폭발 사고 | s11 | 공드럼통 용단작업 중 폭발 | 20260413153409B1XHN8 |
| 화재·폭발 사고 | s19 | 발포폴리스티렌(EPS) 코팅제 생산공정 사일로 청소작업 중 분진폭발 | 201110102332174OM8QH |
| 화재·폭발 사고 | s20 | 난방용 난로에 신너를 부어 화재발생 | 20041013175723TRD6QH |
| 전기 사고 | s09 | 수변전실 정비 중 감전 | 20240731162023AFG1U4 |
| 전기 사고 | s12 | 누전된 분쇄기에 접촉하여 감전 | 20140922203956HH2V2M |
| 전기 사고 | s21 | 용접기 1차측 접속단자 분리과정에서 감전 | 20111124141446O8LTIV |
| 전기 사고 | s22 | 고압세척기 누전으로 인한 감전 | 20130221184233HXMTKX |
| 화학 사고 | s08 | 용기 충전 작업 중 화학물질에 노출 | 20251028134051NJTDXE |
| 화학 사고 | s13 | 배관 내부에서 작업 중 질식 | 202604281549295LDUY4 |
| 화학 사고 | s23 | 화학설비 응축수에 의한 화상 | 20261105092812FIW2S7 |
| 화학 사고 | s24 | 이산화탄소 누출로 인한 질식 | 20210927143503SEC5XV |

## 구현 위치

- `shared/scenarios/`: 사례 원문·작업 순서·배치·정답 조치.
- `shared/cutscenes.json`: 작업과 사고 자막.
- `client/src/caseMachines.js`: 추가 설비의 공유 3D 형상.
- `client/src/caseWorkMotion.js`: 작업·사고·도구 낙하 타임라인.
- `client/src/anatomicalArm.js`: 손 접촉점과 낮은 팔꿈치 방향을 사용하는 양팔 IK.
- `client/src/CaseWorkplace.jsx`: 영상과 예방 체험에서 같은 설비·작업을 사용한다.
- 기존 전용 동작은 `electricContact.js`, `ladderFall.js`, `pipelineFall.js`, `forkliftCollision.js`, `stackCollapse.js`, `co2Cutting.js`, `granulatorMotion.js`에 유지한다.

## 재생성

수집기의 기존 환경변수를 사용한다. 키를 결과 파일·문서·로그에 쓰지 않는다. 원본 API JSON은 `data/raw/accident_cases/`에 보관하며 커밋하지 않는다.

```powershell
python tools/maps/build_curated_scenarios.py
node client/tools/export-case-machines.mjs
cd client
npm test
npm run build
```

`build_case_index.py`와 `build_scenarios.py`의 기본 실행도 검토된 24개 구성으로 연결된다. 기존 13개 템플릿으로 덮어쓰지 않는다. 이수 시험은 기존 10개 구역·100점 체계를 유지하며 24개는 유형별 사례 체험에 제공한다.

## 실물 형상 참고

참고 사진을 직접 게임 텍스처로 배포하지 않고 구조·재질·부품 배치 참고에 사용한다. 설비 치수와 작업 시간은 교육용 재구성이며 실제 사고 현장의 복제품이 아니다.

- [선반: Al Tabsh SP2121-II](https://altabsh.com/product/conventional-lathe-machine-sp2121-ii) — 3조 척, 베드, 이송축, 심압대.
- [롤러: Ouli 2-roll mill](https://oulimachine.en.made-in-china.com/product/AXVntvBdOQaT/China-Manual-Rubber-Open-Mixing-Two-Roll-Mill.html) — 한 쌍의 회전 롤러, 베어링 하우징, 구동기.
- [코일카: Bradbury](https://bradburygroup.com/Products/Coil-Cars) — 레일, 승강 받침대, 코일 안쪽 구멍과 겹침 단면.
- [호이스트: SLT components](https://www.sltcomponents.com/en/spring-cable-reel-energy-supply-gripping-device-used-overhead-crane) — 트롤리, 권상 드럼, 케이블, 훅 블록.
- [충전기: Takara TFM-300](https://www.takara-scale.co.jp/products/explosion-proof/fillingmachine/tfm300.htm) — 공압 노즐, 가이드봉, 연결 칼라, 계량 표시부.
- [흡착 용기: Aktio](https://www.aktio.co.jp/products/model/s/60133/) — 원통 몸체, 하부 플랜지, 분할 이음.
- [고압세척기: eSupply](https://www.esupplycanada.ca/Product/NO918/Hot-Cold-Water-Pressure-Washer-Pump-Pressure-500-psi-Flow-Rate-4-GPM-Engine-Power-1-5-HP-Hose-Length) — 전동기, 황동 펌프, 대차, 고압 호스.
- [CO₂ 소화설비: SRI](https://sri.com.my/fire-suppression-systems/co2-systems/) — 다중 용기, 집합관, 연결 호스와 밸브.
- [사일로 필터: ACMAN](https://www.acman-dustcollector.com/pid18397766/Vibrated-Silo-Venting-Filters-with-Vibration-Cleaning-Shaking-SiloTop-Dust-Collector.htm) — 맨홀, 원통 몸체, 필터·배관.

원문 출처: [안전보건공단 국내재해사례](https://www.data.go.kr/data/15163146/fileData.do). 개별 게시번호·수집일·요약은 각 시나리오의 `explain.case`에 있다.

## 검증 기준

- 유형마다 서로 다른 사례 4개, 전체 24개, 원문 ID와 시나리오 매핑 일치.
- 모든 정답 조치의 실행 가능성과 순서.
- 실스켈레톤의 손–도구 접촉, 감전 접촉 선행, 팔꿈치 굽힘 범위.
- 사고 전환 시 팔 회전 연속성, 착지 시 신체가 바닥 아래로 내려가지 않음.
- `?cut=s14&cine=5`로 개발용 정지 화면 확인. `review=1`은 배경 소품을 제외한 동작 검수용이며 일반 플레이에서는 동작하지 않는다.

## 추가 시각 자료와 동선 검증

- 선반 연마 작업대: [Grizzly G4003G](https://www.grizzly.com/products/grizzly-12-x-36-gunsmithing-metal-lathe-w-stand/g4003g) 실물 사진의 칩받이, 배면 가드, 이송 핸들, 심압대, 제어판과 하부 캐비닛을 참고했다.
- 목재 연마 작업대: [Sjöbergs Elite 2000](https://www.sjobergsworkbenches.com/products/sjobergs-elite-2000-33458) 실물 사진의 적층 목재 상판, 바이스, 가로 보강재와 고정 구멍을 참고했다. 사례의 수작업 사포질을 유지한다.
- 지붕: [S-5 금속 지붕 태양광](https://www.s-5.com/solar-metal-roof/) 및 설치 사진을 참고해 경사 금속판, 이음매·체결부, 용마루, 처마·배수관과 태양광 모듈을 구성했다. 중앙의 취약 채광창이 실제 사고 경위와 연결된다.
- 관리자 선택: `/?admin=1`. 유형별 4개, 총 24개의 영상과 현장을 각각 직접 선택한다.
- `tools/maps/route_clearance.py`: 설비의 회전된 바닥 점유 영역과 운반자의 몸·상자 여유 폭 0.72m를 사용해 이동 구간 전체를 검사한다. 픽업/하차 지점에는 추가 0.35m를 확보한다. 막힌 경로는 격자 탐색 후 충돌 없는 직선 구간으로 단순화하며, 복귀 시에도 우회점을 따라간다.
- 재생성: `python tools/maps/build_curated_scenarios.py`. 경로 검증: `python tools/maps/check_routes.py`.

검증 결과(2026-12-01): 클라이언트 테스트 70개 및 낙하 자재 바닥 관통 방지 추가 테스트 통과, 프로덕션 빌드 성공. 24개 맵의 배경 이동 경로 49개·구간 145개와 픽업/하차 받침대의 설비 간섭 검사 통과.
실제 브라우저에서도 24개 현장을 모두 진입해 런타임 오류 0건을 확인했다. 관리자 화면은 24개 표시·검색·현장/영상 선택을 확인했다.


## 2026-12-01 추가 장면 피드백 반영

- s02: 분리된 방호덮개와 렌치를 작업자 발 위치에서 옮김.
- s01: 오른손을 실제 상·하 금형 사이로 옮기고, 슬라이드 하강 시 손을 고정한 채 몸통이 반응하도록 조정. 접촉부 측면 카메라 추가.
- s14/s15: 선반 사포 감김과 롤러 물림점 진입, 고정된 오른손과 빠지는 왼손, 지연된 몸통 반응을 연결. 사고 접촉부를 내려다보는 카메라 적용.
- s04/s07/s20: 분쇄선별기 추락 및 두 화재 장면에 비대칭 무릎 굽힘, 팔의 방어 동작, 엎드린 착지와 진정 동작 적용. 회전 순서를 바로잡아 옆면으로 굳어지는 자세 방지.
- s21/s22: 공구와 연결된 호스/케이블을 동적으로 갱신. 곡선 보간으로 바닥 아래에 묻히던 부분을 튜브 반경까지 고려해 보정. 용접기 전원선은 차단기까지 연결.
- 검증: 74개 테스트 통과, 프로덕션 빌드 통과. 케이블의 전체 정점 높이와 공구 끝 연결을 작업/놓침/착지 시점에서 검사하고, 실제 골격의 팔 관절 연속성과 바닥 관통을 검사함.

- 롤러 팔뚝과 앞쪽 롤러 표면 사이의 여유를 0.1초 간격으로 검사하는 회귀 테스트 추가. 팔꿈치 경로를 롤러 위로 조정해 접촉점까지 팔이 설비를 통과하지 않도록 함.

- s17 천장크레인 추가 피드백: 낙하 충격 후 어깨 반응 → 버티는 동작 → 비대칭 무릎 굽힘 → 골반/등 착지 → 팔 내림 단계로 분리. 착지 위치를 낙하 작업대 밖으로 유지하고, 카메라가 착지 후 머리까지 포함하도록 조정. 골격 연속성·접촉·착지 정지 및 카메라 회귀 검사 통과.

- s07 추가 수정: 화재를 바라본 채 뒤로 걷는 하체 애니메이션을 이동 거리와 맞추고, 후퇴 종료 후 뒤로 넘어져 등으로 착지하도록 변경. 회전해 엎어지는 동작 제거. 모든 사고 영상 자막 크기를 clamp(15px, 1.6vw, 22px)에서 clamp(30px, 3.2vw, 44px)로 두 배 확대하고 줄바꿈/여백 적용.
