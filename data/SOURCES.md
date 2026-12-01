# 데이터 출처·이용조건

수집일: 2026-11-30. `data/raw/`는 git에 올리지 않으므로 받으려면 `agent/`에서 수집기를 다시 실행합니다.

| 데이터 | 저장 위치 | 건수 | 수집 방법 | 이용조건 |
| --- | --- | --- | --- | --- |
| 국내재해사례 (제조업) | `raw/accident_cases/제조업.json` | 1,468 | `python -m app.collectors.accident_cases 제조업` | 공공데이터포털 이용허락범위 제한 없음 |
| SIF 아카이브 | `raw/sif/sif.json` | 1,649 (키워드 35개 × 업종구분 2, 중복 제거) | `python -m app.collectors.sif` | 이용허락범위 제한 없음 |
| 안전보건자료 링크 (한국어) | `raw/media/media.json` | 7,922 | `python -m app.collectors.media` | API는 제한 없음. **자료 자체는 자료별 공공누리 유형을 따름** → 화면에는 링크로만 제공하고 내용을 복제·가공하지 않음 |
| MSDS (톨루엔·아세톤·황산) | `raw/msds/*.json` | 3종 × 16개 항목 | `python -m app.collectors.msds` | 이용허락범위 제한 없음 |
| 발생형태별 사고재해자수 | `raw/stats/*.csv` | 파일 1개 | 수동 다운로드 (연 1회 갱신) | 이용허락범위 제한 없음 |
| 산업안전보건법·시행령·시행규칙, 산업안전보건기준에 관한 규칙 | `raw/law/*.json` | 4개 법령 전문 + 별표 | `python -m app.collectors.law` (등록 IP에서만) | 법령은 저작권법 제7조에 따라 보호받지 않는 저작물 |
| 시행규칙 별표4 (교육시간) | `raw/law/별표4_안전보건교육_교육시간.txt` | 1 | 시행규칙 JSON에서 추출 | 위와 같음 |
| 안전보건교육규정 (고시) | `raw/law/안전보건교육규정.json` | 전문 + 별표 | `python -m app.collectors.law` | 위와 같음 |
| 교육규정 별표2 (인터넷 원격교육 기준) | `raw/law/안전보건교육규정_별표2_원격교육기준.txt` | 1 | 위 JSON에서 추출 | 위와 같음 |

## 주의

- 산업안전보건법 수집본은 2026-10-27 공포·시행분이며, 본문 기본정보에는 2027-04-28 시행 예정 조문이 섞여 있을 수 있습니다. 해설에 쓸 때 조문별 시행일을 확인합니다.
- 재해사례·SIF 텍스트는 해설용 요약 근거로만 쓰고, 피해자를 특정할 수 있는 표현은 화면에 그대로 내보내지 않습니다.

## 공장 내부 배치 참고 (2026-11-30)
- 산업단지 안전디자인 가이드북 (designdb.com): 보행자·지게차 통로 색 구분, 호이스트 구간 주의 사인, MSDS 현황판·비상구·소화전 표지 — https://designdb.com/usr/upload/board/zboardphotogallery176/20260316124855466_1095.0.pdf , https://designdb.com/usr/upload/board/zboardphotogallery176/20260721033453403_6904.0.pdf
- 바닥 표시·시각적 작업장(5S): https://resources.duralabel.com/articles/what-is-floor-marking , https://www.mscdirect.com/knowledge-center/articles/floor-marking-standards-that-improve-safety , https://ehstoday.com/safety/article/21920326/how-floor-markings-can-improve-safety-and-productivity-in-your-facility
