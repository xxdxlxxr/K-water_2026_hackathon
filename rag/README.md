# rag/ — 우리집 수질 도우미 RAG 데이터

| 파일 | 설명 |
|---|---|
| `kb.jsonl` | 지식 청크 49개 (JSON Lines). 필드: `id` `cat` `title` `text` `keywords[]` `sources[]` `trust` `updated` `applies` |
| `sources.json` | 출처 18건 (기관·자료명·URL·유형·신뢰도·확인일) |
| `eval_questions.jsonl` | 평가 질문 24문항 (`expected` 근거 청크, `must_include`, `must_not`, `type`) |
| `validate.js` | 데이터 검증 — `node rag/validate.js` |
| `retriever.js` | BM25 + 한글 2-gram + 동의어 확장 검색기 (`retrieve(query)`) — `server.js`가 사용 |
| `eval.js` | 검색 평가 — `node rag/eval.js` (Recall@4 100%, MRR 0.935, 무응답 0-hit 1/1) |

- 카테고리: `기준`(10) · `원인`(11) · `제도`(8) · `FAQ`(17) · `서비스`(3)
- `applies`: `전국` / `서울` / `가상`(시연 데이터 관련) / `서비스`(사이트 기능)
- `trust`: `high` / `medium-high` / `medium`(2차 정리)
- 사람이 읽는 보고서: 상위 폴더 `RAG_데이터_수집.md`, 구축 계획 `RAG_구축_계획.md`
- 파일을 수정한 뒤에는 항상 `node rag/validate.js`로 검증한다.
