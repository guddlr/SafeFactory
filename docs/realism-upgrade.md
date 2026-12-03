# 실사화 업그레이드 작업 메모 (2026-12-03)

공장 안전교육 3D 시뮬레이터를 더 실제처럼 보이게 하는 작업과, 그 과정에서 고친 버그·실행 환경 정리.
비교 스크린샷: `output/realism/`

## 원칙
- 안전교육 판단을 흐리는 표현은 넣지 않는다: 젖어 보이는 바닥·웅덩이·기름 광택, 바닥 위 잡동사니,
  소화기·표지판·황흑 줄무늬 같은 '정답/오답 요소'와 헷갈리는 배경물.
- 고품질/저사양 토글(`quality.js`, `?q=high|low`, localStorage)로 무거운 효과는 고품질에서만.

## 1. 실사화 기반
| 항목 | 파일 | 내용 |
|---|---|---|
| HDRI 조명 | `WorkshopLighting.jsx`, `public/hdri/factory_1k.hdr` | Poly Haven CC0 공장 HDRI 로 반사·환경광 |
| 스캔 PBR 텍스처 | `scannedMaps.js`, `public/textures/*` (`CREDITS.md`) | 바닥·벽·콘크리트. 색은 장면 색 유지, 명암 디테일만 사용 |
| 재질 | `visualMaterials.js` | 먼지·때(addWear), 주철, 바닥 거칠기 0.92 (젖은 바닥처럼 보이지 않게) |
| 후처리 | `PostFX.jsx` | N8AO(접촉 그림자) → Bloom → ACES 톤매핑 → LUT 그레이딩 → 비네팅 → 필름 노이즈 → SMAA |
| 분위기 | `Atmosphere.jsx` | 먼지 입자, 창으로 들어오는 빛줄기, 바닥 마모 |
| 컷신 | `Cutscene.jsx`, `cutscene.js` | 핸드헬드 흔들림, 초점(DOF), 플레이 화각 55° |
| 캐릭터 재질 | `characterMaterials.js` | 메시별 재질 분리: 피부 sheen, 직물, 코팅 안전모, 조끼 반사띠 |

## 2. 베벨(모서리 굴림)
- `bevel.js`: `filletBox`/`filletCylinder` — 재질별 모서리 반지름 규칙 (판금 2~6 mm, 주물 15~25 mm).
- 코드로 만드는 설비·소품 전부 적용 (`industrialDetail.js`, `pressDetail.js`, `referenceProps.js`, `caseMachines.js`, `WorkProps.jsx`, `fireEquipment.js`).
- 공장 철골·창틀·전등갓도 연결 성분 단위로 둥글게 (`bevelMeshes`).
- 삼각형 예산 테스트 유지 — 반지름이 작으면 분할 수를 줄임. `bevel.test.js`.

## 3. 라이트맵(간접광 굽기)
- 바닥·벽·천장 사이에서 튄 빛(간접광)만 Blender Cycles 로 굽고, 직접광·그림자는 실시간 유지.
- UV2 는 `lightmapUV.js` 로 굽기와 브라우저가 같은 값을 계산 → 원본 GLB 수정 없음 (`lightmapUV.test.js`).
- 단위 맞춤: Blender 값 × π = three 조도, three cd ↔ Cycles 4π·cd W.
- 천장 설비(스프링클러·덕트·트레이·배기팬)도 빛 가림 물체로 포함해 굽는다.
- 다시 굽기: `cd client && npm run bake:lightmap [-- 샘플수]` (기본 256, CPU 약 10분).
  Blender 경로는 환경변수 `BLENDER` 또는 `C:/Program Files/Blender Foundation` 의 최신 버전.
- 파일: `client/tools/export-lightmap-scene.mjs`, `client/tools/bake-lightmap.mjs`,
  `tools/3d/bake_factory_lightmap.py`, `client/src/factoryLightmap.js`, 결과 `client/public/lightmaps/`.

## 4. 컬러 그레이딩 · 모션블러 (`cinematicEffects.js`)
- LUT: 약한 S커브, 민트·초록 채도 ↓, 그림자 차갑게·하이라이트 따뜻하게.
  실제 카메라 LUT 를 쓰려면 `PostFX.jsx` 의 `CUSTOM_LUT` 에 `.cube` 경로 지정.
- 카메라 모션블러(컷신만): 깊이로 직전 프레임 위치를 계산. 컷 전환 순간은 번지지 않음.
  사람·설비 자체의 움직임은 대상 아님(물체별 속도 버퍼 필요).
- 주의: 깊이를 읽는 효과(DOF·모션블러)는 반드시 첫 패스(N8AO 앞)에 둘 것 — 뒤에 두면 피드백 루프로 화면이 하얗게 됨.

## 5. 벽·천장 설비 디테일 (`factoryServices.js`)
- 스프링클러 본관·가지관·헤드, 원형 공조 덕트(이음 띠·디퓨저), 사다리형 케이블 트레이+케이블,
  벽 전선관·정션박스, 기둥 번호판(A-1~B-7)·베이스 플레이트, 뒷벽 배기팬 2대(회전).
- 크레인(상단 5.37 m)·선반과 겹치지 않는 높이에만, 클릭 대상 아님. draw call 14, 삼각형 약 3.6만.

## 6. 캐릭터 품질 (`characterMaterials.js`, `RealWorker.jsx`)
- 피부 서브서피스 산란 근사(채널별 wrap 조명) — 명암 경계가 붉고 부드럽게, 하이라이트는 그대로.
- 작업복 오염: 발·정강이 뼈 가중치로 바짓단·신발 쪽이 먼지로 바램 (자세가 바뀌어도 위치 유지).
- 작업자별 피부톤 6·머리색 5·바지 색 5 (+기존 셔츠 색) 고정 랜덤.
- `cloneCharacterMaterial`: `Material.clone()` 은 onBeforeCompile 을 복사하지 않으므로 반드시 이것으로 복제.
- 다른 얼굴의 캐릭터 추가 예정: Mixamo(https://www.mixamo.com) 에서 FBX(T-pose) 받아 GLB 변환 → 같은 뼈대라 기존 애니메이션 그대로 사용.

## 7. 버그 수정
- **화면 전환 시 하얀 화면**: `<primitive dispose={null}>` 이 효과 객체의 `dispose` 메서드를 null 로 덮어써
  정리 시 크래시 → `PostFX.jsx` 에서 제거, 직접 정리.
- **끼임 사고(H-CAUGHT-01) 왼손이 기계에서 14 cm 뜸**: 끼인 뒤 몸이 숙여지는데 왼손 목표가 몸 쪽으로 당겨져
  팔이 닿지 않던 문제 → 베드를 짚고 버티는 위치로 (`caughtMotion.js`). 실패하던 테스트 통과 (88/88).

## 8. 실행 환경
- 3D 화면 포트 5175 고정 (`vite.config.js` strictPort, README·docs 갱신).
- `start.bat`: 실행 전 5175·8000 포트를 쓰는 프로세스를 종료하고 새로 실행.
- `start.bat` 줄바꿈이 LF 로 바뀌어 한글이 깨지던 문제 → CRLF 복구, `.gitattributes` 로 `*.bat`/`*.cmd` CRLF 고정.

## 검증
- `cd client && npm test` → 88/88 통과, `npx vite build` 성공.
- 브라우저 흐름 확인: 시작 → 24개 직접 선택 → 사고 영상 → 현장 체험 (콘솔 오류 없음).
