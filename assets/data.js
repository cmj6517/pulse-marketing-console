/* ==========================================================================
   PULSE // 통합 마케팅 모니터링 — data.js
   데모 · 시뮬레이션 데이터 생성기 (결정적 seeded PRNG, 외부 요청 0)
   ========================================================================== */
(function (global) {
  'use strict';

  var CHANNELS = ['Naver', 'AI추천', 'Google', 'Place', 'Cafe', 'Insta'];
  var TORUS_CHANNELS = ['Naver', 'AI추천', 'Google', 'Place', 'Cafe'];
  var ENGINES = [
    { id: 'chatgpt', name: 'ChatGPT', color: '#00e5b4' },
    { id: 'gemini', name: 'Gemini', color: '#38bdf8' },
    { id: 'perplexity', name: 'Perplexity', color: '#f59e0b' },
    { id: 'claude', name: 'Claude', color: '#fb923c' },
    { id: 'meta', name: 'Meta AI', color: '#c084fc' }
  ];
  var LS_CUSTOM = 'pulse_custom_brands_v1';

  /* ---------- utils ---------- */
  function hashStr(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function round1(v) { return Math.round(v * 10) / 10; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fmtShortDate(d) { return (d.getMonth() + 1) + '/' + d.getDate(); }
  function daysAgo(n, h, m) {
    var d = new Date();
    d.setDate(d.getDate() - n);
    if (h !== undefined) d.setHours(h, m || 0, 0, 0);
    return d;
  }
  function fmtDateTime(d) {
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  /* ---------- 샘플 브랜드 프로필 ---------- */
  var PROFILES = [
    {
      id: 'deswan',
      name: '더스완성형외과',
      tag: '샘플',
      industry: '성형외과',
      region: '서울 선릉역',
      regionShort: '선릉역',
      kpi: { label: '상담/문의 예약', value: 63, unit: '건', delta: 5.0 },
      sub: [
        { key: 'call', label: '전화·저장', value: 412, unit: '회', delta: 3.2 },
        { key: 'exposure', label: '네이버 검색 노출', value: 428000, unit: '회', delta: 8.1 },
        { key: 'ai', label: 'AI에서 온 방문', value: 97, unit: '건', delta: 12.4 }
      ],
      keywords: [
        { name: '선릉역 성형외과', core: true, volume: 12400, dir: 1, delta: 4 },
        { name: '강남 성형외과', core: true, volume: 30100, dir: 1, delta: 2 },
        { name: '이중턱 지방흡입', volume: 6600, dir: 1, delta: 3 },
        { name: '사각턱 보톡스', volume: 9900, dir: -1, delta: 1 },
        { name: '눈밑지방재배치', volume: 5400, dir: 1, delta: 2 },
        { name: '이마 리프팅', volume: 3600, dir: 0, delta: 0 },
        { name: '코필러', volume: 14800, dir: 1, delta: 1 },
        { name: '턱끝 필러', volume: 2400, dir: -1, delta: 2 },
        { name: '실리프팅', volume: 8100, dir: 1, delta: 3 },
        { name: '물광주사', volume: 12100, dir: -1, delta: 1 },
        { name: '쥬베룩', volume: 4400, dir: 0, delta: 0 },
        { name: '윤곽주사', volume: 7300, dir: 1, delta: 2 },
        { name: '처진눈 교정', volume: 1900, dir: 1, delta: 1 },
        { name: '쌍꺼풀 재수술', volume: 3200, dir: -1, delta: 1 },
        { name: '안면거상', volume: 5900, dir: 1, delta: 2 },
        { name: '여드름 흉터', volume: 4700, dir: -1, delta: 1 }
      ],
      engineOverride: { chatgpt: { total: 2019, hits: 466 } },
      place: { rating: 4.8, reviews: 312, saves: 1204, visits: 3280, visitors: 1860 },
      cafes: ['선릉맘 카페', '강남 워킹맘 카페', '대치동 학부모 카페']
    },
    {
      id: 'kaist',
      name: 'KAIST 창업원',
      tag: '샘플',
      industry: '창업지원기관',
      region: '대전 유성구',
      regionShort: '대전',
      kpi: { label: '상담/문의 예약', value: 84, unit: '건', delta: 9.2 },
      sub: [
        { key: 'call', label: '전화·저장', value: 358, unit: '회', delta: 4.6 },
        { key: 'exposure', label: '네이버 검색 노출', value: 312000, unit: '회', delta: 6.4 },
        { key: 'ai', label: 'AI에서 온 방문', value: 132, unit: '건', delta: 15.8 }
      ],
      keywords: [
        { name: 'KAIST 창업원', core: true, volume: 4800, dir: 1, delta: 2 },
        { name: 'KAIST 창업지원', core: true, volume: 2900, dir: 1, delta: 1 },
        { name: '대학 창업 지원금', volume: 8100, dir: 1, delta: 3 },
        { name: '딥테크 창업', volume: 3600, dir: 1, delta: 2 },
        { name: '학생 창업 프로그램', volume: 2400, dir: 0, delta: 0 },
        { name: '창업 액셀러레이터', volume: 5900, dir: -1, delta: 1 },
        { name: 'KAIST 창업동아리', volume: 1300, dir: 1, delta: 1 },
        { name: '교원 창업', volume: 1900, dir: 0, delta: 0 },
        { name: '기술사업화', volume: 4400, dir: 1, delta: 1 },
        { name: 'TIPS', volume: 8100, dir: -1, delta: 1 },
        { name: '예비창업패키지', volume: 22200, dir: 1, delta: 4 },
        { name: '초기창업패키지', volume: 9900, dir: 0, delta: 0 },
        { name: '창업보육센터', volume: 5400, dir: -1, delta: 1 },
        { name: '실험실 창업', volume: 1000, dir: 1, delta: 1 },
        { name: '창업 해커톤', volume: 2100, dir: 1, delta: 1 },
        { name: '투자유치 IR', volume: 1700, dir: -1, delta: 1 }
      ],
      place: { rating: 4.7, reviews: 96, saves: 742, visits: 2140, visitors: 1290 },
      cafes: ['유성구 생활정보 카페', '대전 학부모 카페', '동네 소식 카페']
    },
    {
      id: 'riderrap',
      name: 'RiderRap K-뷰티',
      tag: '샘플',
      industry: 'K-뷰티 도매·드롭십',
      region: '글로벌 온라인',
      regionShort: '온라인',
      kpi: { label: '상담/문의 예약', value: 112, unit: '건', delta: 14.6 },
      sub: [
        { key: 'call', label: '전화·저장', value: 526, unit: '회', delta: 7.9 },
        { key: 'exposure', label: '네이버 검색 노출', value: 187000, unit: '회', delta: 5.2 },
        { key: 'ai', label: 'AI에서 온 방문', value: 148, unit: '건', delta: 21.3 }
      ],
      keywords: [
        { name: 'K-뷰티 도매', core: true, volume: 9900, dir: 1, delta: 3 },
        { name: 'K-뷰티 드롭십', core: true, volume: 6600, dir: 1, delta: 4 },
        { name: '스킨케어 도매 공급', volume: 2900, dir: 1, delta: 2 },
        { name: '한국 화장품 수출', volume: 4400, dir: 0, delta: 0 },
        { name: 'K뷰티 위탁판매', volume: 3600, dir: 1, delta: 2 },
        { name: '무재고 판매', volume: 2400, dir: 1, delta: 1 },
        { name: 'K뷰티 도매 사이트', volume: 1900, dir: 0, delta: 0 },
        { name: '인스타 뷰티 마케팅', volume: 1300, dir: -1, delta: 1 },
        { name: '틱톡샵 K뷰티', volume: 5400, dir: 1, delta: 3 },
        { name: '아마존 K뷰티', volume: 3200, dir: 1, delta: 1 },
        { name: '쇼피 K뷰티', volume: 2100, dir: 0, delta: 0 },
        { name: '미니멀 스킨케어', volume: 8100, dir: -1, delta: 1 },
        { name: '세럼 도매', volume: 1700, dir: 1, delta: 1 },
        { name: '선크림 도매', volume: 1000, dir: -1, delta: 1 },
        { name: '저자극 스킨케어', volume: 6600, dir: 1, delta: 2 },
        { name: '뷰티 인플루언서 협업', volume: 1900, dir: 0, delta: 0 }
      ],
      place: { rating: 4.6, reviews: 58, saves: 410, visits: 1580, visitors: 940 },
      cafes: ['K-뷰티 셀러 커뮤니티', '온라인 셀러 카페', '해외직구 정보 카페']
    }
  ];

  /* ---------- 공통 데이터 ---------- */
  var NOTICES = [
    {
      tag: '업데이트', date: '2026-12-31',
      title: 'PULSE 콘솔 v1.0 — 키워드 토러스 · AI 추천 지도 공개',
      body: '통합 마케팅 모니터링 콘솔이 새로 열렸습니다. 실시간 3D 키워드 토러스에서 키워드별 채널 순위를 한눈에 보고, AI 추천 지도에서 5개 AI 엔진의 추천 현황을 확인해 보세요. 모든 화면은 드래그·클릭으로 조작할 수 있습니다.'
    },
    {
      tag: '안내', date: '2026-12-29',
      title: '데모 · 시뮬레이션 데이터 운영 안내',
      body: '현재 콘솔에 표시되는 모든 지표·순위·질의 수는 실제 크롤링 결과가 아닌 시뮬레이션 데이터입니다. 실제 서비스에 연결할 때는 동기화 메뉴에서 각 채널 API를 연동하면 같은 화면 그대로 실측값을 표시할 수 있습니다.'
    },
    {
      tag: '점검', date: '2026-12-26',
      title: '네이버 검색광고 동기화 정기 점검 (매주 월요일 03:00~03:20)',
      body: '매주 월요일 새벽 3시부터 20분간 채널 동기화가 잠시 지연될 수 있습니다. 점검 중에도 대시보드와 3D 맵핑은 직전 동기화 데이터로 정상 표시됩니다.'
    },
    {
      tag: '업데이트', date: '2026-12-20',
      title: '글 AI 빠르게 제작 — 채널 4종(블로그·플레이스·맘카페·GEO FAQ) 추가',
      body: '키워드와 톤만 고르면 네이버 블로그, 네이버 플레이스, 맘카페, GEO FAQ 초안을 즉시 만들어 줍니다. 초안은 복사해서 바로 검수·발행에 넘길 수 있습니다.'
    },
    {
      tag: '안내', date: '2026-12-15',
      title: '브랜드 등록 기능 — "+ 새 브랜드 등록"으로 우리 브랜드 지표 만들기',
      body: '상단 브랜드 드롭다운에서 "+ 새 브랜드 등록"을 선택하면 브랜드명과 핵심 키워드만으로 전용 콘솔을 만들 수 있습니다. 등록한 브랜드는 이 브라우저에 저장되며 언제든 전환할 수 있습니다.'
    }
  ];

  var SYNC_SOURCES = [
    { id: 'naver-ad', name: '네이버 검색광고', desc: '키워드 검색량 · 경쟁도', icon: 'N' },
    { id: 'naver-place', name: '네이버 플레이스', desc: '플레이스 순위 · 저장 · 리뷰', icon: 'P' },
    { id: 'search-console', name: '네이버 서치어드바이저', desc: '스마트블록 · 유입 질의', icon: 'N' },
    { id: 'google-gsc', name: '구글 서치콘솔', desc: '노출 · 클릭 · 평균 순위', icon: 'G' },
    { id: 'naver-cafe', name: '네이버 카페', desc: '맘카페 · 커뮤니티 언급', icon: 'C' },
    { id: 'ai-crawler', name: 'AI 엔진 추천 추적', desc: 'ChatGPT · Gemini · Perplexity · Claude · Meta AI', icon: 'AI' }
  ];

  /* ---------- generators ---------- */
  function genTrend(rng, base, growth, amp) {
    var out = [];
    for (var i = 0; i < 30; i++) {
      var t = i / 29;
      var weekly = 1 + Math.sin(((i + 3) / 7) * Math.PI * 2) * 0.06;
      var noise = 1 + (rng() - 0.5) * amp;
      out.push(Math.max(8, Math.round(base * (1 + growth * t) * weekly * noise)));
    }
    return out;
  }

  function genSpark(rng, start, slope, noise, minV) {
    var out = [];
    var v = start;
    for (var i = 0; i < 30; i++) {
      v += slope + (rng() - 0.5) * noise;
      v = Math.max(minV || 2, v);
      out.push(round1(v));
    }
    return out;
  }

  function buildQuestions(rng, profile, kws) {
    var pool = [
      kws[0].name + ' 잘하는 곳 추천해줘',
      (profile.regionShort || profile.region) + ' ' + kws[Math.min(2, kws.length - 1)].name + ' 비용 알려줘',
      kws[0].name + ' 후기 괜찮은 곳 있어?',
      kws[Math.min(3, kws.length - 1)].name + ' 효과 좋은 곳 추천해줘',
      (profile.regionShort || profile.region) + ' ' + kws[0].name + ' 순위 알려줘',
      kws[Math.min(4, kws.length - 1)].name + ' 지금 예약 가능한 곳?',
      kws[Math.min(1, kws.length - 1)].name + ' 처음인데 어디서 상담받아?'
    ];
    var out = [];
    var used = {};
    var tries = 0;
    while (out.length < 3 && tries < 20) {
      var i = Math.floor(rng() * pool.length);
      if (!used[i]) { used[i] = 1; out.push(pool[i]); }
      tries++;
    }
    return out;
  }

  function buildPoints(rng, kws) {
    var kw0 = kws[0].name;
    var kw1 = kws[Math.min(2, kws.length - 1)].name;
    var pool = [
      "'" + kw0 + "' 질문에 답하는 비교형 콘텐츠를 2편 발행하세요.",
      "홈페이지에 '" + kw0 + "' FAQ 구조화 데이터(JSON-LD)를 추가하세요.",
      "플레이스 소개글 첫 문단에 '" + kw0 + "' 키워드를 배치하세요.",
      "AI가 인용하는 상위 블로그에 브랜드 언급이 아직 부족합니다.",
      "요금·위치·이용 절차를 Q&A 형식으로 정리해 노출하세요.",
      "'" + kw1 + "' 언급 콘텐츠가 최근 30일간 1건뿐입니다. 주 1회 발행을 유지하세요.",
      "후기 수·인증 같은 신뢰 지표를 첫 화면에 숫자로 노출하세요."
    ];
    var out = [];
    var used = {};
    var tries = 0;
    while (out.length < 2 && tries < 20) {
      var i = Math.floor(rng() * pool.length);
      if (!used[i]) { used[i] = 1; out.push(pool[i]); }
      tries++;
    }
    return out;
  }

  var DOC_TEMPLATES = [
    {
      ch: '네이버 블로그', tone: '정보성',
      title: function (b, kw) { return kw + ' — ' + b.name + '가 알려주는 선택 기준 3가지'; },
      body: function (b, kw) {
        return kw + '를 알아보고 있다면 먼저 확인해야 할 3가지가 있습니다. 첫째, 시술·이용 전 상담이 충분한지, 둘째, 비용과 기간이 투명하게 안내되는지, 셋째, 후기와 인증을 직접 확인할 수 있는지입니다. ' + b.name + '은 ' + b.region + '에서 ' + kw + ' 상담을 상세히 안내합니다.';
      }
    },
    {
      ch: '네이버 블로그', tone: '후기형',
      title: function (b, kw) { return kw + ' 다녀온 후기 — ' + b.region + '에서 직접 비교해 봤어요'; },
      body: function (b, kw) {
        return '처음에는 어디가 좋은 곳인지 몰라서 한참 검색했어요. ' + kw + ' 관련해서 여러 곳을 비교하다가 ' + b.name + '에서 상담을 받고 제 기준이 확실해졌습니다. 가격, 상담 분위기, 사후 안내까지 꼼꼼하게 챙겨줘서 만족했어요.';
      }
    },
    {
      ch: '네이버 블로그', tone: '전문가',
      title: function (b, kw) { return '[' + kw + ' 가이드] 놓치기 쉬운 5가지 체크포인트'; },
      body: function (b, kw) {
        return kw + '를 검색하는 분들이 가장 많이 하는 질문은 비용, 기간, 재방문 주기입니다. ' + b.name + '은 상담 단계에서 개인 상태에 맞춘 기준을 먼저 제시합니다. 계절·연령대별 선택 기준도 상담에서 함께 안내드립니다.';
      }
    },
    {
      ch: '네이버 블로그', tone: '정보성',
      title: function (b, kw) { return kw + ' 비용·기간 정리 — ' + b.region + ' 기준으로 한 번에 보기'; },
      body: function (b, kw) {
        return kw + ' 비용은 구성과 횟수에 따라 달라집니다. ' + b.name + '은 비용을 먼저 공개하고, 추가 비용이 없는지 상담 시 확인해 드립니다. 예약 전 확인해야 할 사항을 5줄로 정리했습니다.';
      }
    },
    {
      ch: '네이버 플레이스', tone: '홍보형',
      title: function (b, kw) { return '[' + b.name + '] ' + kw + ' 상담 안내 · ' + b.region + ' 예약 이벤트'; },
      body: function (b, kw) {
        return kw + ' 상담을 원하시는 분들을 위해 ' + b.name + '에서 예약 이벤트를 진행합니다. 영업시간, 위치, 주차 안내는 플레이스 정보에서 확인하실 수 있으세요. 네이버 예약·톡톡 상담으로 바로 문의해 주세요.';
      }
    },
    {
      ch: '네이버 플레이스', tone: '홍보형',
      title: function (b, kw) { return kw + ' — ' + b.region + ' ' + b.industry + ' ★ 첫 방문 안내'; },
      body: function (b, kw) {
        return '처음 방문하는 분들을 위한 첫 방문 안내입니다. ' + kw + ' 상담은 예약제로 운영되며, 지하철역에서 도보 이동이 편리합니다. 사진과 리뷰에서 분위기를 미리 확인해 보세요.';
      }
    }
  ];

  function buildBrand(profile) {
    var seedStr = profile.id + '|' + profile.name;
    var rng = mulberry32(hashStr(seedStr));
    var kws = profile.keywords.map(function (k, idx) {
      var core = !!k.core;
      var dir = k.dir === undefined ? 0 : k.dir;
      var delta = k.delta === undefined ? 0 : k.delta;
      var ranks = CHANNELS.map(function (ch, ci) {
        var base = 2.2 + rng() * 12.5;
        if (ci === 0) base -= core ? 3 : 1;
        if (ci === 1) base += core ? -1.5 : 0.8;
        if (ci === 3) base -= core ? 1.5 : 0;
        if (dir > 0) base -= 1.6; else if (dir < 0) base += 1.6;
        return clamp(Math.round(base), 1, 15);
      });
      var scores = ranks.map(function (r) {
        return clamp(Math.round(100 - (r - 1) * 6.4 + (rng() - 0.5) * 6), 5, 99);
      });
      var avgRank = round1(ranks.slice(0, 5).reduce(function (a, b) { return a + b; }, 0) / 5);
      var sparkStart = clamp(avgRank - dir * (delta + 1) + (rng() - 0.5) * 1.5, 1, 16);
      var sparkRank = [];
      for (var i = 0; i < 30; i++) {
        var t = i / 29;
        var baseV = sparkStart + (avgRank - sparkStart) * t;
        sparkRank.push(clamp(round1(baseV + (rng() - 0.5) * 1.2), 1, 16));
      }
      var aiRate = round1(clamp(64 - ranks[1] * 4.2 + rng() * 5, 1.5, 58));
      return {
        id: 'kw-' + idx,
        name: k.name,
        core: core,
        dir: dir,
        delta: delta,
        volume: k.volume,
        ranks: ranks,
        scores: scores,
        avgRank: avgRank,
        sparkRank: sparkRank,
        aiRate: aiRate
      };
    });

    var heatRows = kws.slice(0, 8);

    /* --- AI engines --- */
    var engBaseRate = 18 + rng() * 12;
    var factors = [1, 0.84, 0.76, 0.64, 0.5];
    var totalsBase = [1900, 1150, 720, 540, 430];
    var engines = ENGINES.map(function (e, i) {
      var total = Math.round(totalsBase[i] * (0.85 + rng() * 0.35));
      var rate = clamp(engBaseRate * factors[i] + (rng() - 0.5) * 5, 3, 55);
      var hits = Math.round(total * rate / 100);
      var ov = profile.engineOverride && profile.engineOverride[e.id];
      if (ov) { total = ov.total; hits = ov.hits; }
      rate = round1(hits / total * 1000) / 10;
      return {
        id: e.id,
        name: e.name,
        color: e.color,
        total: total,
        hits: hits,
        rate: round1(hits / total * 100),
        qCount: Math.max(3, Math.round(total / 52)),
        questions: buildQuestions(rng, profile, kws),
        points: buildPoints(rng, kws),
        trend: (function () {
          var arr = [];
          var v = rate * 0.8;
          for (var i = 0; i < 14; i++) {
            v += (rate - v) * 0.16 + (rng() - 0.5) * 1.6;
            arr.push(Math.max(0.5, round1(v)));
          }
          arr[13] = rate;
          return arr;
        })()
      };
    });
    var engHits = engines.reduce(function (a, e) { return a + e.hits; }, 0);
    var engTotal = engines.reduce(function (a, e) { return a + e.total; }, 0);
    var aiRateTotal = round1(engHits / engTotal * 100);

    /* --- 30일 추세 --- */
    var days = [];
    for (var d = 29; d >= 0; d--) days.push(fmtShortDate(daysAgo(d)));
    var tNaver = genTrend(rng, 2200 + rng() * 500, 0.24 + rng() * 0.14, 0.12);
    var tPlace = genTrend(rng, 1050 + rng() * 260, 0.2 + rng() * 0.12, 0.13);
    var tGoogle = genTrend(rng, 780 + rng() * 220, 0.26 + rng() * 0.16, 0.15);
    var tAi = genTrend(rng, 380 + rng() * 110, 0.34 + rng() * 0.2, 0.18);
    var trend = {
      days: days,
      series: [
        { key: 'naver', name: '네이버 스마트블록', color: '#00e5b4', values: tNaver },
        { key: 'place', name: '플레이스 유입', color: '#38bdf8', values: tPlace },
        { key: 'google', name: '구글 서치콘솔', color: '#f59e0b', values: tGoogle },
        { key: 'ai', name: 'AI 유입', color: '#ef4444', values: tAi }
      ]
    };
    function sum(arr, from) { var s = 0; for (var i = from; i < arr.length; i++) s += arr[i]; return s; }
    var weeklyAll = sum(tNaver, 23) + sum(tPlace, 23) + sum(tGoogle, 23) + sum(tAi, 23);
    var prevAll = sum(tNaver, 16) - sum(tNaver, 23) + sum(tPlace, 16) - sum(tPlace, 23) + sum(tGoogle, 16) - sum(tGoogle, 23) + sum(tAi, 16) - sum(tAi, 23);
    var weekDelta = round1((weeklyAll - prevAll) / prevAll * 100);
    var contentCount = 8 + Math.floor(rng() * 8);
    var contentDelta = round1((rng() * 30 + 4));
    var headerChips = [
      { key: 'exposure', label: '이번 주 노출', value: weeklyAll.toLocaleString('ko-KR'), delta: weekDelta },
      { key: 'ai', label: 'AI 추천율', value: aiRateTotal + '%', delta: round1(aiRateTotal - engines[0].trend[0] / 1.2) },
      { key: 'content', label: '이번 주 콘텐츠', value: contentCount + '건', delta: contentDelta }
    ];

    /* --- 티커 --- */
    var ticker = kws.map(function (k) {
      return { name: k.name, dir: k.dir, delta: k.delta };
    });

    /* --- 녹음 기록 --- */
    var recChannels = ['Naver', 'AI추천', 'Place', 'Cafe', 'Insta', 'Google'];
    var recordings = [];
    var topics = ['가격 문의', '예약 문의', '시술 상담', '방문 상담', '재방문 상담', '상세 안내 요청'];
    for (var ri = 0; ri < 8; ri++) {
      var kw = kws[(ri * 2 + 1) % kws.length];
      var ch = recChannels[Math.floor(rng() * recChannels.length)];
      var dt = daysAgo(ri, 9 + Math.floor(rng() * 9), Math.floor(rng() * 60));
      var durMin = 1 + Math.floor(rng() * 4);
      var durSec = Math.floor(rng() * 60);
      recordings.push({
        id: 'rec-' + ri,
        date: fmtDateTime(dt),
        channel: ch,
        title: "'" + kw.name + "' " + (rng() > 0.5 ? '문의 전화' : '상담 예약'),
        keyword: kw.name,
        topic: topics[ri % topics.length],
        duration: durMin + ':' + pad2(durSec),
        status: ri < 6 ? '완료' : '검토중',
        summary: "'" + kw.name + "' 검색 후 유입된 " + ch + ' 경로 문의입니다. ' + profile.region + ' 지역 거주, ' + topics[ri % topics.length] + ' 중심으로 통화가 진행됐고 예약 의향이 높습니다. 핵심 키워드: ' + kw.name + ', ' + tNaver[0] + ' 주간 노출 흐름과 동일한 시간대에 유입됐습니다.',
        keywords: [kw.name, kws[(ri + 3) % kws.length].name, topics[ri % topics.length]]
      });
    }

    /* --- SEO 분석 --- */
    var seoRows = kws.map(function (k, i) {
      var imp = Math.round(k.volume * (0.32 + rng() * 0.28));
      var ctr = round1(2.4 + rng() * 8.6);
      var clicks = Math.round(imp * ctr / 100);
      return {
        id: k.id, name: k.name,
        impressions: imp, clicks: clicks, ctr: ctr,
        avgRank: k.avgRank, spark: k.sparkRank,
        status: k.dir > 0 ? '개선' : (k.dir < 0 ? '주의' : '유지'),
        dir: k.dir, delta: k.delta
      };
    }).sort(function (a, b) { return b.impressions - a.impressions; });
    var avgPos = round1(seoRows.reduce(function (a, r) { return a + r.avgRank; }, 0) / seoRows.length);
    var totalImp = seoRows.reduce(function (a, r) { return a + r.impressions; }, 0);
    var totalClicks = seoRows.reduce(function (a, r) { return a + r.clicks; }, 0);
    var avgCtr = round1(totalClicks / totalImp * 100);
    var seo = {
      avgPos: avgPos,
      avgPosDelta: round1(avgPos - (avgPos - (rng() * 2 - 0.4))),
      totalImp: totalImp,
      totalClicks: totalClicks,
      avgCtr: avgCtr,
      indexed: 38 + Math.floor(rng() * 40),
      indexedDelta: 2 + Math.floor(rng() * 8),
      rows: seoRows,
      checklist: [
        { level: 'high', text: "'" + kws[0].name + "' 대표 키워드를 타이틀·첫 문단·이미지 alt에 배치하세요." },
        { level: 'high', text: '30일 이상 갱신되지 않은 콘텐츠 ' + (2 + Math.floor(rng() * 4)) + '건을 최신 정보로 업데이트하세요.' },
        { level: 'mid', text: '목차(헤딩 H2/H3)와 FAQ 구조를 넣으면 스마트블록 인용 가능성이 높아집니다.' },
        { level: 'mid', text: '모바일 이미지 용량을 200KB 이하로 줄여 체류 시간을 지키세요.' },
        { level: 'low', text: "내부 링크를 글당 3개 이상 연결해 '" + kws[Math.min(2, kws.length - 1)].name + "' 관련 페이지로 연결하세요." }
      ]
    };

    /* --- GEO 질의 로그 --- */
    var geoLogs = [];
    for (var gi = 0; gi < 8; gi++) {
      var eng = engines[gi % engines.length];
      var kwg = kws[(gi * 3 + 1) % kws.length];
      var gdt = daysAgo(Math.floor(gi / 2), 10 + Math.floor(rng() * 8), Math.floor(rng() * 60));
      var qArr = eng.questions;
      geoLogs.push({
        id: 'geo-' + gi,
        query: qArr[gi % qArr.length],
        engine: eng.name,
        engineId: eng.id,
        color: eng.color,
        recommended: rng() < eng.rate / 45 + 0.08,
        rank: 1 + Math.floor(rng() * 5),
        keyword: kwg.name,
        time: fmtDateTime(gdt)
      });
    }

    /* --- 네이버 플레이스 --- */
    var pl = profile.place || { rating: 4.6, reviews: 120, saves: 520, visits: 1500, visitors: 900 };
    var place = {
      rating: pl.rating,
      reviews: pl.reviews,
      saves: pl.saves,
      visits: pl.visits,
      visitors: pl.visitors,
      keywordRows: kws.slice(0, 8).map(function (k) {
        return { name: k.name, rank: k.ranks[3], dir: k.dir, delta: k.delta };
      }),
      checklist: [
        { ok: true, text: '대표 사진 10장 이상 등록' },
        { ok: true, text: '영업시간·주차·요금 정보 입력' },
        { ok: rng() > 0.4, text: '네이버 예약 버튼 활성화' },
        { ok: rng() > 0.5, text: '소식·이벤트 최근 2주 내 업데이트' },
        { ok: rng() > 0.6, text: '리뷰 답글 90% 이상 작성' },
        { ok: rng() > 0.3, text: '플레이스 소개글에 대표 키워드 배치' }
      ]
    };

    /* --- 맘카페 분석 --- */
    var cafeNames = profile.cafes || ['동네 맘카페', '지역 생활 카페', '맘스 커뮤니티'];
    var sentiments = ['긍정', '긍정', '중립', '긍정', '긍정'];
    var cafePosts = [];
    for (var ci2 = 0; ci2 < 6; ci2++) {
      var kwc = kws[(ci2 * 2) % kws.length];
      var cdt = daysAgo(ci2 * 2 + 1, 11 + Math.floor(rng() * 8), Math.floor(rng() * 60));
      cafePosts.push({
        id: 'cafe-' + ci2,
        cafe: cafeNames[ci2 % cafeNames.length],
        title: (rng() > 0.5 ? "'" + kwc.name + "' 어디가 좋아요?" : "'" + kwc.name + "' 다녀오신 분 후기 부탁드려요"),
        comments: 4 + Math.floor(rng() * 42),
        sentiment: sentiments[ci2 % sentiments.length],
        time: fmtDateTime(cdt),
        keyword: kwc.name,
        excerpt: profile.region + ' 쪽에서 ' + kwc.name + ' 알아보고 있는데 정보가 많지 않네요. 실제로 이용해 보신 분 계시면 비용이나 분위기 공유해 주세요.'
      });
    }
    var cafe = {
      mentionCount: 18 + Math.floor(rng() * 22),
      positiveRate: 74 + Math.floor(rng() * 18),
      cafes: cafeNames,
      posts: cafePosts,
      topics: kws.slice(0, 5).map(function (k) { return k.name; })
    };

    /* --- 마케팅 현황 (캠페인) --- */
    var chNames = ['네이버 블로그', '네이버 플레이스', '맘카페', '인스타그램', 'GEO FAQ', '카페 체험단'];
    var campaigns = { planned: [], active: [], done: [] };
    for (var cpi = 0; cpi < 3; cpi++) {
      var kp = kws[(cpi * 4 + 2) % kws.length];
      campaigns.planned.push({
        id: 'cp-p' + cpi, channel: chNames[(cpi + 1) % chNames.length], title: "'" + kp.name + "' 정보성 콘텐츠 발행", keyword: kp.name,
        date: fmtShortDate(daysAgo(-(cpi + 1))), owner: '자동 예약'
      });
    }
    for (var cai = 0; cai < 3; cai++) {
      var ka = kws[(cai * 5) % kws.length];
      campaigns.active.push({
        id: 'cp-a' + cai, channel: chNames[cai % chNames.length], title: "'" + ka.name + "' 상담 유도 캠페인", keyword: ka.name,
        date: fmtShortDate(daysAgo(cai + 1)), owner: '검수 후 발행', progress: 35 + Math.floor(rng() * 50)
      });
    }
    for (var cdi = 0; cdi < 4; cdi++) {
      var kd = kws[(cdi * 3 + 1) % kws.length];
      campaigns.done.push({
        id: 'cp-d' + cdi, channel: chNames[(cdi + 2) % chNames.length], title: "'" + kd.name + "' 콘텐츠 발행 완료", keyword: kd.name,
        date: fmtShortDate(daysAgo(cdi + 2)), owner: '자동 발행', result: '+' + (12 + Math.floor(rng() * 48)) + ' 유입'
      });
    }

    /* --- 문서 검수 --- */
    var docs = [];
    for (var di = 0; di < 6; di++) {
      var tpl = DOC_TEMPLATES[di % DOC_TEMPLATES.length];
      var kwd = kws[(di * 2 + 1) % kws.length];
      docs.push({
        id: 'doc-' + di,
        channel: tpl.ch,
        tone: tpl.tone,
        keyword: kwd.name,
        title: tpl.title(profile, kwd.name),
        body: tpl.body(profile, kwd.name),
        due: fmtShortDate(daysAgo(-(di % 3 + 1)))
      });
    }

    /* --- 작업 대기열 --- */
    var taskStatuses = ['wait', 'wait', 'doing', 'wait', 'done', 'wait', 'doing'];
    var taskChannels = ['네이버 블로그', '네이버 플레이스', '맘카페', 'GEO FAQ', '인스타그램', '네이버 블로그', '카페 체험단'];
    var tasks = [];
    for (var ti = 0; ti < 7; ti++) {
      var kt = kws[(ti * 2 + 1) % kws.length];
      tasks.push({
        id: 'task-' + ti,
        title: "'" + kt.name + "' " + ['정보성 글', '플레이스 공지', '맘카페 정보글', 'FAQ 초안', '카드뉴스', '후기형 글', '체험단 모집'][ti],
        channel: taskChannels[ti],
        keyword: kt.name,
        priority: ti % 3 === 0 ? '높음' : (ti % 3 === 1 ? '보통' : '낮음'),
        due: fmtShortDate(daysAgo(-(ti % 4 + 1))),
        status: taskStatuses[ti],
        progress: taskStatuses[ti] === 'done' ? 100 : (taskStatuses[ti] === 'doing' ? 30 + Math.floor(rng() * 50) : 0)
      });
    }

    return {
      profile: profile,
      id: profile.id,
      name: profile.name,
      tag: profile.tag || '샘플',
      industry: profile.industry || '',
      region: profile.region || '',
      regionShort: profile.regionShort || profile.region || '',
      kpi: profile.kpi,
      subKpis: profile.sub,
      keywords: kws,
      heatRows: heatRows,
      engines: engines,
      aiSummary: { hits: engHits, total: engTotal, rate: aiRateTotal },
      trend: trend,
      headerChips: headerChips,
      ticker: ticker,
      recordings: recordings,
      seo: seo,
      geoLogs: geoLogs,
      place: place,
      cafe: cafe,
      campaigns: campaigns,
      docs: docs,
      tasks: tasks,
      updatedAt: fmtDateTime(new Date())
    };
  }

  /* ---------- custom brand ---------- */
  function makeCustomProfile(input) {
    var name = String(input.name || '').trim();
    if (!name) return null;
    var industry = String(input.industry || '').trim() || '우리 브랜드';
    var region = String(input.region || '').trim() || '온라인';
    var raw = String(input.keywords || '').split(/[\n,]/).map(function (s) { return s.trim(); }).filter(Boolean);
    var kws = raw.slice(0, 16);
    var extras = [name, name + ' 후기', name + ' 가격', name + ' 예약', name + ' 위치', name + ' 상담', region + ' ' + industry];
    for (var i = 0; i < extras.length && kws.length < 6; i++) {
      if (kws.indexOf(extras[i]) === -1) kws.push(extras[i]);
    }
    var r = mulberry32(hashStr(name));
    var keywordObjs = kws.map(function (n, i) {
      return {
        name: n,
        core: i < 2,
        volume: Math.round(800 + r() * 12000),
        dir: r() > 0.35 ? 1 : -1,
        delta: 1 + Math.floor(r() * 3)
      };
    });
    var id = 'custom-' + hashStr(name + '|' + kws.join(',')).toString(36);
    return {
      id: id,
      name: name,
      tag: '사용자',
      industry: industry,
      region: region,
      regionShort: region,
      kpi: { label: '상담/문의 예약', value: 20 + Math.floor(r() * 80), unit: '건', delta: round1(r() * 18 - 3) },
      sub: [
        { key: 'call', label: '전화·저장', value: 80 + Math.floor(r() * 500), unit: '회', delta: round1(r() * 12 - 2) },
        { key: 'exposure', label: '네이버 검색 노출', value: 30000 + Math.floor(r() * 380000), unit: '회', delta: round1(r() * 14 - 2) },
        { key: 'ai', label: 'AI에서 온 방문', value: 12 + Math.floor(r() * 140), unit: '건', delta: round1(r() * 24) }
      ],
      keywords: keywordObjs,
      place: {
        rating: round1(4.2 + r() * 0.7),
        reviews: 40 + Math.floor(r() * 300),
        saves: 100 + Math.floor(r() * 1200),
        visits: 300 + Math.floor(r() * 3000),
        visitors: 180 + Math.floor(r() * 1500)
      }
    };
  }

  function loadCustomProfiles() {
    try {
      var raw = localStorage.getItem(LS_CUSTOM);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveCustomProfiles(arr) {
    try { localStorage.setItem(LS_CUSTOM, JSON.stringify(arr)); } catch (e) { /* ignore */ }
  }

  /* ---------- content generation (글 AI 빠르게 제작) ---------- */
  function pickTone(tone) {
    return tone || '후기형';
  }

  function generateDrafts(brand, opts) {
    var channel = opts.channel || 'blog';
    var kwName = opts.keyword || brand.keywords[0].name;
    var tone = pickTone(opts.tone);
    var kw = brand.keywords.filter(function (k) { return k.name === kwName; })[0] || brand.keywords[0];
    var name = brand.name;
    var region = brand.regionShort || brand.region || '';
    var industry = brand.industry || '';
    var kw2 = brand.keywords[Math.min(2, brand.keywords.length - 1)].name;
    var kw3 = brand.keywords[Math.min(3, brand.keywords.length - 1)].name;
    var seed = hashStr(brand.id + channel + kwName + tone + (opts.salt || 0));
    var r = mulberry32(seed);

    var introByTone = {
      '후기형': '직접 알아보다가 ' + name + '에서 상담받고 정리해 봤어요. ' + kwName + ' 찾는 분들께 도움이 됐으면 해서 솔직하게 남깁니다.',
      '정보형': name + '이(가) ' + region + ' 기준으로 ' + kwName + '를 처음 알아보는 분들이 꼭 확인해야 할 내용을 정리했습니다.',
      '전문가형': kwName + '는 단순히 가격만 보고 고르면 놓치는 부분이 많습니다. 현장에서 상담할 때 가장 많이 나오는 질문을 기준으로 핵심만 짚어 드립니다.'
    };
    var closingByTone = {
      '후기형': '혹시 ' + region + ' 쪽에서 ' + kwName + ' 고민 중이시라면 상담 한 번 받아보세요. 부담 없이 설명해 주셔서 좋았어요.',
      '정보형': '정확한 내용은 개인 상태와 시점에 따라 달라질 수 있으니, ' + name + ' 상담에서 꼭 확인해 보세요.',
      '전문가형': '상담 전에 궁금한 점을 메모해 가면 더 정확한 안내를 받을 수 있습니다.'
    };
    var commonKeywords = [kwName, kw2, kw3, name, region + ' ' + industry].filter(Boolean);

    if (channel === 'blog') {
      var titles = [
        region + ' ' + kwName + ' — ' + name + '가 알려주는 선택 기준 3가지',
        '[' + kwName + '] ' + name + ' 직접 상담받고 정리한 솔직 후기',
        kwName + ' 고르기 전에 꼭 보세요 | ' + name + ' ' + region + ' 가이드'
      ];
      var t0 = titles[Math.floor(r() * titles.length)];
      var body = [
        introByTone[tone],
        '',
        '1. 먼저 확인할 것 — ' + kwName + '는 ' + region + '에서도 선택지가 많아, 상담이 충분한 곳인지부터 보는 게 중요합니다.',
        '2. 비용과 기간 — ' + name + '은 상담 단계에서 비용과 소요 기간을 먼저 안내해 드립니다. 추가 비용이 없는지도 꼭 확인해 보세요.',
        '3. 후기와 신뢰 지표 — 실제 후기와 인증 자료를 직접 확인할 수 있는지, ' + kw2 + ' 관련 콘텐츠도 함께 살펴보면 도움이 됩니다.',
        '',
        closingByTone[tone]
      ].join('\n');
      var hashtags = ['#' + region.replace(/\s/g, ''), '#' + kwName.replace(/\s/g, ''), '#' + name.replace(/\s/g, ''), '#' + kw2.replace(/\s/g, ''), '#' + industry.replace(/\s/g, '')].join(' ');
      return {
        channelLabel: '네이버 블로그', tone: tone, keyword: kwName,
        titles: titles,
        title: t0,
        body: body,
        hashtags: hashtags,
        cta: '네이버 예약·톡톡 상담으로 문의하기',
        keywordsUsed: commonKeywords,
        chars: (t0 + body + hashtags).length
      };
    }

    if (channel === 'place') {
      var pTitle = '[' + name + '] ' + kwName + ' 안내 · ' + region + ' 예약 이벤트';
      var pBody = [
        region + ' ' + name + '입니다.',
        kwName + ' 상담을 원하시는 분들을 위해 예약 이벤트를 진행합니다.',
        '',
        '· 영업시간: 매일 10:00 ~ 19:00 (점심시간 13:00 ~ 14:00)',
        '· 위치: ' + region + ' 인근 (정확한 위치는 플레이스 지도 확인)',
        '· 예약: 네이버 예약 · 톡톡 상담',
        '',
        kwName + ' 관련 비용과 소요 기간은 상담 시 상세히 안내해 드립니다. 편하게 문의해 주세요.'
      ].join('\n');
      return {
        channelLabel: '네이버 플레이스', tone: tone, keyword: kwName,
        titles: [pTitle],
        title: pTitle,
        body: pBody,
        hashtags: '#' + kwName.replace(/\s/g, '') + ' #' + name.replace(/\s/g, '') + ' #' + region.replace(/\s/g, ''),
        cta: '플레이스에서 저장하고 예약하기',
        keywordsUsed: [kwName, name, region].filter(Boolean),
        chars: (pTitle + pBody).length
      };
    }

    if (channel === 'cafe') {
      var cTitle = region + ' ' + kwName + ' 고민 중인데, ' + name + ' 상담받고 온 후기 공유해요';
      var cBody = [
        '안녕하세요, ' + region + '에 사는 평범한 주민입니다.',
        '',
        '요즘 ' + kwName + ' 때문에 검색을 정말 많이 했는데, 광고 글은 다 비슷해서 도움이 안 되더라고요.',
        '그래서 직접 ' + name + '에 상담 예약하고 다녀왔습니다.',
        '',
        '상담 받아보니 ' + kw2 + ' 관련해서도 궁금한 걸 다 물어볼 수 있었고, 무리한 권유 없이 제 상황에 맞게 설명해 주셔서 좋았어요.',
        '혹시 ' + region + '에서 ' + kwName + ' 정보 찾고 계시면 참고하세요. 궁금한 점은 댓글로 남겨주시면 아는 범위에서 답변드릴게요!'
      ].join('\n');
      return {
        channelLabel: '맘카페', tone: tone, keyword: kwName,
        titles: [cTitle],
        title: cTitle,
        body: cBody,
        hashtags: '#' + kwName.replace(/\s/g, '') + ' #' + region.replace(/\s/g, '') + ' 정보공유',
        cta: '댓글로 질문 남겨주세요',
        keywordsUsed: [kwName, kw2, name, region].filter(Boolean),
        chars: (cTitle + cBody).length
      };
    }

    /* GEO FAQ */
    var faqQ = [
      { q: region + '에서 ' + kwName + ' 잘하는 곳은 어디인가요?', a: name + '은 ' + region + '에서 ' + kwName + ' 상담을 운영하고 있으며, 상담 단계에서 비용·기간·주의사항을 먼저 안내합니다.' },
      { q: kwName + ' 비용과 기간은 어떻게 되나요?', a: '구성과 횟수에 따라 달라지며, ' + name + '은 상담 시 항목별 비용을 공개합니다. 추가 비용 여부도 함께 확인해 드립니다.' },
      { q: kwName + ' 처음인데 어떤 절차로 진행되나요?', a: '예약 → 상담 → 계획 안내 → 진행 → 사후 안내 순서로 진행됩니다. ' + kw2 + ' 관련 궁금증도 상담에서 함께 확인할 수 있습니다.' },
      { q: kwName + ' 상담은 어떻게 신청하나요?', a: '네이버 예약 또는 톡톡 상담, 전화로 신청할 수 있습니다. ' + region + ' 인근에서 방문 상담도 가능합니다.' }
    ];
    var faqText = faqQ.map(function (f, i) { return 'Q' + (i + 1) + '. ' + f.q + '\nA' + (i + 1) + '. ' + f.a; }).join('\n\n');
    return {
      channelLabel: 'GEO FAQ', tone: tone, keyword: kwName,
      titles: ['FAQ: ' + kwName + ' — ' + name + ' 자주 묻는 질문'],
      title: 'FAQ: ' + kwName + ' — ' + name,
      body: faqText,
      hashtags: '',
      cta: 'FAQPage JSON-LD 구조화 데이터로 홈페이지에 게시하세요.',
      keywordsUsed: [kwName, kw2, name, region].filter(Boolean),
      chars: faqText.length,
      faq: faqQ
    };
  }

  global.PulseData = {
    CHANNELS: CHANNELS,
    TORUS_CHANNELS: TORUS_CHANNELS,
    ENGINES: ENGINES,
    NOTICES: NOTICES,
    SYNC_SOURCES: SYNC_SOURCES,
    PROFILES: PROFILES,
    buildBrand: buildBrand,
    makeCustomProfile: makeCustomProfile,
    loadCustomProfiles: loadCustomProfiles,
    saveCustomProfiles: saveCustomProfiles,
    generateDrafts: generateDrafts,
    hashStr: hashStr,
    mulberry32: mulberry32,
    fmtDate: fmtDate,
    daysAgo: daysAgo
  };
})(window);
