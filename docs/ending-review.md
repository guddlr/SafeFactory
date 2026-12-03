# 엔딩 복기와 출처 카드

2026-12-02 구현. 체험 결과 화면에 행동으로 확인한 점 한 가지와 다음에 개선할 행동 한 가지를 표시한다. AI는 확정된 엔딩과 점수를 변경하지 않는다.

## 실행

`start.bat` 또는 프로젝트 루트에서 `npm run dev`. 프런트는 5173, FastAPI는 8000 포트를 사용한다. Vite가 `/api`를 FastAPI로 전달한다. 배포 시에도 같은 경로의 역방향 프록시가 필요하다.

Python 실행은 `tools/python.mjs`가 프로젝트 `.venv`를 우선한다. `agent/requirements.txt`는 Windows Python 3.14용 바이너리 설치를 확인한 버전이다. 설치는 `npm run setup`; 바이너리만 허용해 pydantic-core의 Rust/C++ 소스 빌드로 넘어가지 않는다.

루트 `.env`의 기존 `OPENAI_API_KEY`를 서버에서만 읽는다. 기본 모델은 `gpt-4o-mini`, 변경 시 `OPENAI_REVIEW_MODEL`을 사용한다. 클라이언트 번들에는 키를 포함하지 않는다.

## 기록과 복기

- `POST /api/reviews`: `attemptId`, `scenarioId`, `caseId`, `solved`, `seconds`, `log[{target,action}]`를 받는다.
- 서버가 시나리오의 조치·순서 규칙으로 로그를 재생한다. 클라이언트가 보낸 설명문이나 성공 판정을 AI 근거로 신뢰하지 않는다.
- 행동 기록과 확정 엔딩을 `data/reviews/attempts.sqlite3`에 저장한 뒤 AI를 요청한다. SQLite 파일은 Git에서 제외된다. 같은 시도 ID의 완료 응답은 재사용하며 다른 내용을 덮어쓰지 않는다.
- AI는 근거 두 문장을 다듬는 역할만 맡는다. 무전·표지·증거노트 열람은 현재 수집하지 않으므로 확인한 단서로 만들어내지 않는다.
- 화면은 기본 복기를 즉시 표시한다. AI 실패·시간 초과·불완전 응답에는 기본 복기를 유지한다. API 서버 자체가 꺼져 있어도 결과 화면과 같은 사례 재도전은 작동한다. 저장 실패는 화면에 별도로 표시한다.
- 같은 사례 재도전은 사례와 맵을 유지하고 조치·감점·시간을 초기화한다. 새 결과에는 새 시도 ID가 부여된다. 시험 모드의 다음 구역 흐름은 유지한다.

## 출처 검수

기존 `app.collectors.accident_cases` 수집기를 사용한다. `agent`에서 다음 명령으로 갱신·검수한다.

```powershell
..\.venv\Scripts\python.exe -m app.tools.review_cases --refresh
```

제조업 1,468건과 건설업 4,216건을 수집했고, 현재 24개 카드의 게시번호·제목·사고 경위·사망자 수·장면 연결·출처 URL을 원문과 대조했다. 불일치 카드는 `shared/reviewed_cases.json`에서 제외된다. 이는 수집 원문과의 데이터 대조이며 안전전문가의 교육 내용 감수를 의미하지 않는다.

현재 사례와 같은 사고 유형의 다른 사례를 카드로 제공한다. 출처 링크는 개별 게시물이 아닌 공공데이터 제공 페이지임을 표시한다. 원문 기록은 `data/raw/accident_cases`에 보관하며 Git에서 제외된다.

## 검증

`npm run test:review`: 행동별 복기 차이, 무행동, 재도전 초기화, 오류·저장 실패, 캐시, ID 충돌, 24개 시나리오의 조치 완료 및 출처 카드를 확인한다.

기존 키로 실제 Responses API 응답 1건을 검증했다. 재검증이 필요한 경우 `agent`에서 `..\.venv\Scripts\python.exe -m app.tools.check_review_live`를 실행한다. 이 명령은 유료 API 요청을 보낸다.
