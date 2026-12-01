# 3D 에셋 규칙

- 포맷: `.glb` (glTF 2.0), 1 unit = 1 m, Y-up, 원점 = 바닥 중앙
- 주요 설비는 에셋당 5천~2만 삼각형을 목표로 하고, 작은 반복 소품은 더 적게 유지한다. 재질·실제 치수·모서리 가공을 통일해 현실감을 높인다.
- 현재 고품질 그래픽은 256~512px 생성형 표면 맵과 실내 반사를 사용한다. 외부 사진 기반 PBR 텍스처를 도입하면 출처·라이선스·해상도를 기록한다. 적용 범위와 검증은 [그래픽 개선 기록](visual-upgrade.md)을 참고한다.
- `props/` 33종·`hazards/` 10종은 클라이언트에서 원본을 복제해 상세화한다. `industrialDetail.js`의 추가 부품은 원래 상태 노드 아래에 둔다. 소화전·소화기는 `fireEquipment.js` 전용 모델을 사용한다. `/review.html`에서 전체 목록을 확인할 수 있다. 여러 가공품·박스를 합친 대차와 적재물은 2만 삼각형 목표의 예외이며 현재 최대는 플랜지 대차 33,048개다.
- 비안전/안전 모델을 따로 만들지 않고 **상태가 바뀌는 부품을 별도 노드로 분리**, 노드 이름은 아래 표와 정확히 일치
- 장면 템플릿에는 위험요소 자리를 빈 오브젝트(Empty)로 둠: `slot_<태그>_<번호>` (예: `slot_floor_opening_01`)
- Blender 내보내기: glTF Binary, +Y Up, Apply Modifiers, 빈 오브젝트 포함(Include → Custom Properties 체크)

## 열림/닫힘처럼 모양이 바뀌는 부품

보임/숨김만으로는 "열린 문 → 닫힌 문"을 표현할 수 없으므로 두 모습을 각각 노드로 만든다 (예: `door` = 열린 문, `door_closed` = 닫힌 문).
장면 명세의 정답 조치에서 `also`로 함께 바꾼다: `{ "node": "lock", "to": true, "action": "lock", "also": { "door": false, "door_closed": true } }`.
위험요소 목록(`data/library/hazards.json`)에는 `unsafe_state`·`safe_state`를 적어 두면 미끼(안전한 모습)로도 쓸 수 있다.

## 새 모델을 화면에 연결하기

`client/src/App.jsx`의 `READY_MODELS`에 파일 경로를 추가하면 그 위험요소는 상자 대신 모델로 나온다.
특정 위치를 바로 보려면 주소에 `?cam=카메라x,y,z,바라볼x,y,z` (예: `?cam=-9.7,1.6,-3.6,-11.6,1.35,-4.8` = 왼쪽 벽 분전함).

## 위험요소 파일 ↔ 토글 노드

| 위험요소 ID | 파일 (`client/public/models/`) | 토글 노드 | 슬롯 태그 |
| --- | --- | --- | --- |
| H-FALL-01 ✅ | `hazards/floor_opening.glb` (코드 생성: `tools/3d/build_floor_opening.py`) | `cover`, `sign` (표지판은 덮개 위 → 덮개 먼저, 순서 채점) | floor_opening |
| H-FALL-02 ✅ | `hazards/platform_edge.glb` (`tools/3d/build_platform_edge.py`, 발판 2 m + 계단) | `railing` (제13조 치수: 상부 1.1 m·중간 0.55 m·발끝막이판 0.12 m) | edge |
| H-FALL-03 ✅ | `hazards/ladder.glb` (`tools/3d/build_ladder.py`, A형 6단 1.8 m) | `outrigger` (설치 또는 교체 둘 다 정답) | ladder |
| H-CAUGHT-01 ✅ | `hazards/conveyor.glb` (코드 생성: `tools/3d/build_conveyor.py`) | `guard`(구동부 덮개), `guard_removed`(바닥에 떼어 둔 덮개) | machine |
| H-CAUGHT-02 ✅ | `hazards/press.glb` (코드 생성: `tools/3d/build_press.py`, 옆 전원 스위치함 포함) | `maintenance`(정비 중 표시), `power_on`/`power_off`(레버 위·아래), `lock`, `tag` — 순서 채점 | machine |
| H-CAUGHT-03 ✅ | `hazards/conveyor.glb` (같은 모델) | `blocking_box` (비상정지는 조작함에 항상 있음) | machine |
| H-HIT-01 ✅ | `hazards/forklift_aisle.glb` (코드 생성: `tools/3d/build_forklift_aisle.py`, 지게차 포함) / 지게차 단독 `props/forklift.glb` (`tools/3d/build_forklift.py`) | `walkway_line`(노란 선 + 보행자 통로 글씨), `fence` | aisle |
| H-ELEC-01 ✅ | `hazards/electric_panel.glb` (코드 생성: `tools/3d/build_electric_panel.py`) | `door`(열린 문), `door_closed`, `lock`, `puddle` | panel |
| H-FIRE-01 ✅ | `hazards/welding_zone.glb` (`tools/3d/build_welding_zone.py`) | `flammable`, `fire_blanket` (치우기 또는 방화포 — `alt`로 둘 중 하나만 해도 정답) | work_zone |
| H-CHEM-01 ✅ | `hazards/chem_shelf.glb` (`tools/3d/build_chem_shelf.py`) | `label`(GHS 경고표지), `msds_box` | chem_shelf |
| H-PPE-01 ✅ | `characters/worker.glb` (`tools/3d/build_worker.py`) | `hair`(맨머리), `helmet`, `harness`(높은 곳 작업자용, 기본 꺼짐) | worker |
| H-COLL-01 ✅ | `hazards/stack.glb` (`tools/3d/build_stack.py`, 근거: 안전보건규칙 제393조) | `stack_bad`(6단·한쪽 치우침), `stack_good`(3단·랩) | storage |

모든 위험요소의 정답 조치(기계가 읽는 형식)는 `data/library/hazards.json`의 `fixes`에 있다.

## 배경 소품·작업자 (맵을 공장처럼 채우는 정상 물체)

- `props/*.glb` 15종 — `python tools/3d/build_props.py` (작업대, 공구함, 팔레트 랙, 부품 상자, 평대차, 소화기, 분리수거함, 드럼 팔레트, 가공기, 금형 랙, 칸막이, 용접 차광막, 입간판, 벽 표지판, 조명 박스) + `props/forklift.glb`
- **실사형 작업자**: `characters/real/ch17.glb` + `characters/real/anim/*.glb` (Mixamo, `python tools/3d/convert_mixamo.py`). 맵의 `characters/*` 작업자는 모두 이 모델로 그려진다. 자세한 내용 `docs/real-workers.md`
- (이전) `characters/worker*.glb` 블록형 자세 5종 — `python tools/3d/build_worker.py`. 맵 JSON 에서 자세를 고르는 키로만 쓰임 (worker, worker_reach, worker_walk, worker_overhead, worker_weld). 노드 `hair`/`helmet`/`harness` 공통, 관절 노드 `arm_l`·`arm_r`(원점 = 어깨)·`leg_l`·`leg_r`(원점 = 엉덩이), 용접 자세는 `spark`

## 움직이는 부품 노드 (클라이언트 `src/anim.js`가 움직임)

| 모델 | 노드 | 움직임 |
| --- | --- | --- |
| `hazards/press.glb` | `slide`, `flywheel`(원점 = 회전축, X축) | 가동 중이면 위아래 / 회전 |
| `hazards/conveyor.glb` | `cargo_1`, `cargo_2`(원점 = 박스 바닥) | +X 방향으로 흘러감 |
| `props/cnc.glb` | `spindle`(원점 = 회전축, Y축) | 회전 |
| `characters/worker*.glb` | `arm_*`, `leg_*`, `spark` | 걷기·작업·용접 |

새 기계에 움직임을 넣으려면: 움직이는 부품을 별도 노드로 만들고(회전하면 원점을 축에) `anim.js`의 `PARTS`·`machineKind`에 추가.
- 위험요소 모델도 라이브러리의 `safe_state`로 두면 배경 설비로 쓴다 (예: 정상 가동 프레스)
- 맵(상황) 배치는 `tools/maps/build_scenarios.py` → `shared/scenarios/*.json`. 게임 구성은 `docs/game-design.md`

## 장면 템플릿

- `env/factory_01.glb` — MVP. **코드로 생성**: `python tools/3d/build_factory.py` (Blender 불필요).
  철골조 24 m × 40 m, 처마 6 m·용마루 8.5 m. 슬롯 24개(`slot_*`), 조명 위치 18개(`lamp_*`, 클라이언트가 광원을 붙임), 시작 위치 `player_start`.
  슬롯 위치·개수를 바꾸려면 스크립트의 `SLOTS` 목록을 고치고 다시 실행.
- `env/construction_01.glb` — 3주차 여유 있을 때만

- 글자 들어간 표지(입간판·벽 표지판 등, `tools/3d/build_props.py` 의 `text_tex`): 글자가 테두리 안쪽 폭·줄 높이를 넘지 않게 자동으로 크기를 줄인다 (2026-11-30, 안전제일 글자 넘침 수정).
- 안전제일 입간판(`sign_stand`)은 양면: 판(2 cm) 앞뒤에 같은 글자 (2026-11-30, 한쪽에서만 보이던 문제 수정).
- 2026-11-30 추가 소품 (`tools/3d/build_props.py`): crane_runway·crane_bridge(천장크레인), hydrant(옥내소화전), exit_sign·exit_sign_l(비상구 유도등), safety_board(안전보건 게시판), bollard(볼라드), guard_fence(보행자 안전펜스 2 m), pallet_jack(핸드 파레트 트럭). 벽 부착물은 원점 = 벽 안쪽 면, 정면 +Z.
- 2026-11-30 가공 전·후 물품: press_raw/press_done, cnc_raw/cnc_done, weld_raw/weld_done, assy_raw/assy_done (상태 표찰 양면 포함).
