# PULSE // 통합 마케팅 모니터링

다크 사이버 텔레메트리 스타일의 **통합 마케팅 모니터링 콘솔** (순수 정적 HTML/CSS/JS · 외부 CDN 0).
모든 수치는 데모용 시뮬레이션 데이터이며, 상단에 `데모 · 시뮬레이션 데이터` 배지로 표시됩니다.

## 라이브

- Vercel: https://pulse-marketing-console.vercel.app/
- GitHub Pages: https://cmj6517.github.io/pulse-marketing-console/
- 저장소: https://github.com/cmj6517/pulse-marketing-console

## 핵심 기능

- **마케팅 모니터링 (메인)**
  - 성과 KPI + 6개 채널 히트맵 매트릭스 (셀 클릭 → 상세)
  - ⭐ **키워드 토러스**: Canvas 2D 3D 투영으로 직접 구현한 회전 지오데식 토러스 · 방사형 스포크 + 키워드 노드 · 드래그 회전 · 호버/클릭 → 채널별 순위 바 + 30일 스파크라인 · 필터(전체/상승/하락/핵심 키워드)
  - ⭐ **AI 추천 지도 (GEO)**: 회전 3D 와이어프레임 지구본(위경도 + 대륙 도트) · 5개 AI 엔진(ChatGPT/Gemini/Perplexity/Claude/Meta AI) ↔ 브랜드 허브 아크 애니메이션 · 엔진 칩/노드 클릭 → 추천율·문항 수·질문·개선 포인트
  - 검색 노출 파동 & 채널 추세 다중 차트 (30일 · 시리즈 토글 · 호버 툴팁)
- **사이드바 14개 뷰**: 대시보드, 녹음 기록, 공지사항 / 마케팅 모니터링, SEO 분석, GEO 분석 (AI 추천), 키워드 분석, 네이버 플레이스, 맘카페 분석 / 마케팅 현황, 문서 검수, 글 AI 빠르게 제작, 작업 대기열, 동기화
- **브랜드 전환**: 더스완성형외과 (샘플) · KAIST 창업원 (샘플) · RiderRap K-뷰티 (샘플) + `＋ 새 브랜드 등록`(localStorage 저장). 전환 시 모든 KPI·히트맵·토러스·지구본·차트·초안·검수 문서가 즉시 연동됩니다.
- **문서 검수**: 승인/반려/대기 토글 → localStorage 유지
- **글 AI 빠르게 제작**: 채널(블로그/플레이스/맘카페/GEO FAQ) · 키워드 · 톤(후기형/정보형/전문가형) → 초안 즉시 생성 + 복사
- **동기화**: 시뮬레이션 진행률 바 + 로그 + 완료 토스트
- 모바일(390px)에서는 사이드바가 햄버거 드로어로 바뀝니다.

## 구조

```
index.html
assets/
  styles.css      다크 콘솔 테마 · 반응형 레이아웃
  data.js         결정적 시뮬레이션 데이터 생성기 (브랜드 프로필 · 초안 템플릿)
  torus.js        3D 키워드 토러스 (Canvas 2D 3D 투영)
  globe.js        3D AI 추천 지구본 (위경도 와이어프레임 + 대륙 도트 + 아크)
  charts.js       스파크라인 SVG + 다중 추세 Canvas 차트
  app.js          해시 라우터 · 뷰 렌더링 · 브랜드/검수/AI 초안/동기화
  fonts/PretendardVariable.woff2
vercel.json
```

## 로컬 실행

```bash
python3 -m http.server 8000 -d projects/pulse-marketing-console
# http://localhost:8000
```

## 데이터 교체 메모

`assets/data.js`의 `PROFILES`(샘플 브랜드)와 `buildBrand()`가 유일한 데이터 원천입니다.
실측 API 연동 시 `buildBrand()` 반환 구조(`kpi`, `keywords[].ranks/scores/sparkRank`, `engines[]`, `trend.series[]`)만 채우면
모든 뷰가 그대로 동작합니다.
