# SafeBuild

AI 에이전트가 사고사례·법령을 근거로 비안전 3D 작업현장을 생성하고, 교육생이 현장을 안전하게 고치는 과정을 채점하는 안전교육 이수 시험.

- 기획서: https://claude.ai/artifact/Ex3i6ewUN5e2JnGUCVCADo
- 노션: https://app.notion.com/p/42827ac2712081c1a7acfbe38539ccb2

## 폴더 구조

| 경로 | 담당 | 내용 |
| --- | --- | --- |
| `client/` | A (3D) | 3D 클라이언트 (Vite + React Three Fiber). 사고 유형 선택·사례별 맵 변형(`src/caseVariant.js`)·10개 상황 시험·채점·해설 (`src/App.jsx`, `src/exam.js`) |
| `client/public/models/` | A (3D) | `.glb` 에셋: `env/` 공장 건물, `hazards/` 위험요소, `props/` 배경 소품, `characters/` 작업자 자세 |
| `tools/3d/` | A (3D) | 모든 `.glb`를 만드는 Python 생성 스크립트 (Blender 불필요) |
| `tools/maps/` | 공동 | 상황 24개 맵 배치 생성 (`build_scenarios.py` → `shared/scenarios/`), 사고 유형별 사례 색인 (`build_case_index.py` → `shared/accident_types.json`) |
| `client/public/{textures,sounds,hdri}/` | A (3D) | 텍스처, 경고음, 조명 |
| `agent/` | B | Python FastAPI 에이전트 서버 (출제·채점·커리큘럼) + 데이터 수집기 |
| `backend/` | B | 메인 백엔드 (Spring Boot로 갈 경우). 결정 전까지 비워 둠 |
| `shared/scenarios/` | 공동 | 상황 24개 맵 JSON (배치·문제·정답·해설; 1~10 이수 시험, 11~24 사고 유형 체험용 전용 장면). A·B 접점 |
| `shared/` | 공동 | 장면 명세 JSON 스키마와 이전 예시(week1/week2) |
| `docs/game-design.md` | 공동 | 게임 구성·채점 규칙 |
| `docs/scenarios.md` | 공동 | 기존 시나리오 설명 (현재 24개 구성: docs/scenarios-24.md) (문제·해야 할 행동 순서·버튼·사고 장면·법령) |
| `docs/checklist.md` | 공동 | 구현 체크리스트 (A·B·공동 담당, ⭐ 먼저) |
| `docs/real-workers.md` | A (3D) | 실사형 작업자(Mixamo)·동작·행동 |
| `assets-src/mixamo/` | A (3D) | Mixamo 원본 FBX (변환: `python tools/3d/convert_mixamo.py`) |
| `data/raw/` | B | 외부 API 원본 (git 제외) |
| `data/library/` | 공동 | 위험요소 라이브러리 |
| `docs/asset-rules.md` | A | 3D 에셋 규칙, 파일·노드 이름표 |

## 미정 사항 (1주차 결정)

- 3D 엔진: 이 뼈대는 **React Three Fiber** 기준. Unity로 가면 `client/`만 Unity 프로젝트로 바꾸고 `shared/` 스키마는 그대로 씁니다.
- 백엔드: FastAPI 단일 vs Spring Boot + FastAPI 분리

## 실행

필요한 것: Node.js 20+, Python 3.11+. 비밀 값은 `.env.example`을 `.env`로 복사해 채웁니다. `.env`는 커밋하지 않습니다.

### 한 번에 실행 (권장)

**`start.bat` 더블클릭.** 처음이면 필요한 것을 자동 설치하고, 3D 클라이언트와 에이전트 서버를 함께 띄운 뒤 브라우저를 엽니다. 끄려면 검은 창에서 Ctrl+C 또는 창 닫기.

터미널에서는 루트 폴더에서:

```powershell
npm run dev
```

처음 한 번은 `npm install` 후 `npm run setup`.

아래는 하나씩 따로 띄울 때의 방법입니다.

### 3D 클라이언트 → http://localhost:5173

처음 한 번:

```powershell
cd client
npm install
```

실행:

```powershell
npm run dev
```

시작 화면에서 **사고 유형**(기계·추락·운반·화재폭발·전기·화학)을 고르면 그 유형의 실제 사고사례 1건을 무작위로 뽑아 보여 주고,
각 유형에 선정한 4개, 총 24개 사례의 전용 현장에서 위험한 곳을 찾아 조치합니다. 사례마다 작업 동작·설비·사고 장면과 정답 조치를 연결합니다. 해결하면 해설 → 같은 유형 다른 사례 또는 유형 다시 고르기.
"전체 이수 시험" 버튼은 기존 방식(공장 구역 10곳 차례로, 잘못된 조치마다 -1점, 70점 이수). 규칙은 `docs/game-design.md`.
사고사례 색인 다시 만들기: `python tools/maps/build_case_index.py` → `shared/accident_types.json`.
개발용: `http://localhost:5173/?s=7` → (전체 이수 시험 모드로) 7번 상황부터 바로 시작.

모델이나 맵을 바꿨을 때:

```powershell
python tools/3d/build_props.py
```

```powershell
python tools/maps/build_scenarios.py
```

### 에이전트 서버 → http://localhost:8000/docs

처음 한 번:

```powershell
cd agent
pip install -r requirements.txt
```

실행 (`uvicorn`이 PATH에 없을 수 있어 `python -m`으로 실행):

```powershell
python -m uvicorn app.main:app --reload
```

| 주소 | 내용 |
| --- | --- |
| `/health` | 서버 확인 |
| `/scene` | 장면 명세 (지금은 `shared/examples/week1_manual.json`) |
| `/library` | 위험요소 라이브러리 |

### 데이터 다시 받기 (`agent/`에서)

```powershell
python -m app.collectors.accident_cases 제조업
python -m app.collectors.sif
python -m app.collectors.media
python -m app.collectors.msds
python -m app.collectors.law
python -m app.tools.build_law_mapping
```

법령 수집은 법령 API에 등록한 IP에서만 됩니다. 출처·건수는 `data/SOURCES.md`.

24개 전용 사례와 설비 참고 자료, 재생성 방법: [docs/scenarios-24.md](docs/scenarios-24.md).

관리자 직접 선택: 개발 서버의 `/?admin=1`에 접속하면 24개 시나리오를 유형·번호·작업명으로 검색하고, 각각 **사고 영상** 또는 **현장 체험**으로 들어갈 수 있습니다. 화면 하단의 **24개 목록**으로 돌아와 다른 장면을 선택하세요.
