# collectors

외부 API 배치 수집. 결과는 `data/raw/<소스>/`에 원본 그대로 저장합니다. 출처·이용조건·건수는 `data/SOURCES.md`.

`agent/` 폴더에서 실행:

```powershell
python -m app.collectors.accident_cases 제조업
python -m app.collectors.sif
python -m app.collectors.media
python -m app.collectors.msds
python -m app.collectors.law
```

| 스크립트 | 엔드포인트 | 비고 |
| --- | --- | --- |
| `accident_cases.py` | `B552468/disaster_api02/getdisaster_api02` | callApiId=1060 |
| `sif.py` | `B552468/sifArchive/view` | callApiId=1170, 검색어 필수라 키워드별 수집 |
| `media.py` | `B552468/selectMediaList01/getselectMediaList01` | callApiId=1030, 일 1,000건 제한 |
| `msds.py` | `B552468/msdschem1/getChemList001`, `getChemDetail011`~`161` | XML 응답 |
| `law.py` | `law.go.kr/DRF/lawSearch.do`, `lawService.do` | 등록 IP에서만 호출 가능 |

근거 조문 매핑 초안: `python -m app.tools.build_law_mapping` → `data/library/law_mapping.json`

시험 중에는 외부 API를 부르지 않고 자체 DB만 읽습니다.
