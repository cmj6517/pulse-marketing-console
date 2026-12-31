/* ==========================================================================
   PULSE // 통합 마케팅 모니터링 — app.js
   라우터 · 뷰 렌더링 · 브랜드 전환 · 문서 검수 · AI 초안 · 동기화
   ========================================================================== */
(function () {
  'use strict';

  var D = window.PulseData;
  var PC = window.PulseCharts;

  /* ---------------- utils ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function fmt(n) { return Number(n).toLocaleString('ko-KR'); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function loadJSON(key, def) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? def : v; } catch (e) { return def; }
  }
  function saveJSON(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* ignore */ }
  }
  function pill(text, cls) { return '<span class="pill ' + (cls || 'muted') + '">' + esc(text) + '</span>'; }
  function dlt(d, digits) {
    d = Number(d) || 0;
    var up = d >= 0;
    return '<span class="dlt ' + (up ? 'up' : 'down') + '">' + (up ? '▲' : '▼') + ' ' + Math.abs(d).toFixed(digits == null ? 1 : digits) + '%</span>';
  }

  var LS_BRAND = 'pulse_console_brand_v1';
  var LS_DOCS = 'pulse_console_docs_v1';
  var LS_QUEUE = 'pulse_console_queue_v1';

  /* ---------------- state ---------------- */
  var state = {
    profiles: [],
    brands: {},
    brandId: 'deswan',
    view: 'monitoring',
    docStates: {},
    queueStates: {},
    selectedKw: 0,
    torusFilter: 'all',
    selectedEngine: 'chatgpt',
    heatSel: null,
    recOpen: null,
    noticeOpen: 0,
    docFilter: 'all',
    kwFilter: 'all',
    genOpts: { channel: 'blog', tone: '후기형', keyword: '' },
    genSalt: 0,
    genResult: null,
    torus: null,
    globe: null,
    chart: null,
    syncRunning: false,
    syncTimer: null,
    delArmed: false,
    toastTimer: null
  };

  var els = {};
  var mainEl, toastEl, sidebar, backdrop, menuBtn, brandSelect, brandAddBtn, brandDelBtn, topChips, tickerTrack, modal, modalForm;

  function brand() { return state.brands[state.brandId]; }
  function currentProfile() {
    for (var i = 0; i < state.profiles.length; i++) if (state.profiles[i].id === state.brandId) return state.profiles[i];
    return state.profiles[0];
  }

  /* ---------------- toast ---------------- */
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }

  /* ---------------- topbar ---------------- */
  function renderTopbar() {
    var p = currentProfile();
    var opts = state.profiles.map(function (pr) {
      return '<option value="' + esc(pr.id) + '">' + esc(pr.name) + ' (' + esc(pr.tag || '샘플') + ')</option>';
    }).join('');
    opts += '<option value="__new__">＋ 새 브랜드 등록…</option>';
    brandSelect.innerHTML = opts;
    brandSelect.value = state.brandId;
    brandDelBtn.classList.toggle('hidden', !p || p.tag !== '사용자');
    state.delArmed = false;
    brandDelBtn.textContent = '삭제';

    var b = brand();
    topChips.innerHTML = b.headerChips.map(function (c) {
      return '<div class="hchip"><span class="hchip-l">' + esc(c.label) + '</span>' +
        '<span class="hchip-v mono">' + esc(c.value) + '</span>' +
        '<span class="hchip-d ' + (c.delta >= 0 ? 'up' : 'down') + '">' + (c.delta >= 0 ? '▲' : '▼') + ' ' + Math.abs(c.delta).toFixed(1) + '%</span></div>';
    }).join('');
  }

  function renderTicker() {
    var b = brand();
    var items = b.ticker.map(function (t) {
      var cls = t.dir > 0 ? 'up' : (t.dir < 0 ? 'down' : 'flat');
      var arrow = t.dir > 0 ? '▲' : (t.dir < 0 ? '▼' : '–');
      var txt = t.dir === 0 ? '변동 없음' : (t.dir > 0 ? t.delta + '계단 상승' : t.delta + '계단 하락');
      return '<span class="tick-item"><b>' + esc(t.name) + '</b><span class="tick-d ' + cls + '">' + arrow + ' ' + txt + '</span></span>';
    }).join('');
    tickerTrack.innerHTML = '<div class="ticker-group">' + items + '</div><div class="ticker-group" aria-hidden="true">' + items + '</div>';
  }

  function updateSidebarActive() {
    $$('.nav-item').forEach(function (btn) {
      var on = btn.dataset.view === state.view;
      btn.classList.toggle('active', on);
      if (on) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
    });
  }

  function updateDocBadge() {
    var b = brand();
    var pending = 0;
    b.docs.forEach(function (d) {
      if (docStatus(b.id, d.id) === 'pending') pending++;
    });
    var badge = $('#docBadge');
    if (badge) {
      badge.textContent = pending ? String(pending) : '';
      badge.style.display = pending ? '' : 'none';
    }
  }

  /* ---------------- detail renderers (monitoring) ---------------- */
  function subSpark(seed, delta) {
    var rng = D.mulberry32(D.hashStr(seed));
    var arr = [];
    var v = 50;
    var slope = (delta >= 0 ? 1 : -1) * (0.4 + Math.abs(delta) * 0.08);
    for (var i = 0; i < 16; i++) {
      v += slope + (rng() - 0.5) * 4;
      arr.push(v);
    }
    return arr;
  }

  function renderKwDetail(root, b, kwNodes) {
    var panel = $('#kwDetail', root);
    if (!panel) return;
    var idx = clamp(state.selectedKw, 0, kwNodes.length - 1);
    state.selectedKw = idx;
    var k = kwNodes[idx];
    var dirCls = k.dir > 0 ? 'up' : (k.dir < 0 ? 'down' : 'flat');
    var dirTxt = k.dir > 0 ? ('▲ ' + k.delta + '계단 상승') : (k.dir < 0 ? ('▼ ' + k.delta + '계단 하락') : '– 변동 없음');
    var ranks = D.TORUS_CHANNELS.map(function (ch, i) {
      var r = k.ranks[i];
      var w = Math.max(10, 100 - (r - 1) * 6);
      var cls = r <= 3 ? 'q1' : (r <= 7 ? 'q2' : 'q3');
      return '<div class="rank-row"><span class="rc">' + esc(ch) + '</span>' +
        '<span class="rank-bar"><i class="' + cls + '" style="width:' + w + '%"></i></span>' +
        '<b>' + r + '위</b></div>';
    }).join('');
    panel.innerHTML =
      '<div class="dp-head"><span class="dp-dir ' + dirCls + '">' + dirTxt + '</span><span class="dp-vol mono">월 ' + fmt(k.volume) + '회</span></div>' +
      '<h3 class="kw-name">' + esc(k.name) + '</h3>' +
      '<div class="dp-meta"><span>' + (k.core ? '핵심 키워드' : '일반 키워드') + '</span><span>평균 <b class="mono">' + k.avgRank + '위</b></span></div>' +
      '<div class="dp-spark"><span class="dp-spark-label">30일 순위 추이 (위로 갈수록 상위)</span>' + PC.sparkSVG(k.sparkRank, '#00e5b4', 176, 34, { invert: true }) + '</div>' +
      '<div class="dp-sub">채널별 순위</div>' +
      '<div class="rank-list">' + ranks + '</div>' +
      '<div class="dp-foot"><span>AI 추천율</span><b>' + k.aiRate.toFixed(1) + '%</b></div>';
  }

  function renderHeatDetail(root, b) {
    var el = $('#heatDetail', root);
    if (!el) return;
    if (!state.heatSel) state.heatSel = { r: 0, c: 0 };
    var row = b.heatRows[state.heatSel.r];
    if (!row) { state.heatSel = { r: 0, c: 0 }; row = b.heatRows[0]; }
    var c = state.heatSel.c;
    var kw = b.keywords.filter(function (k) { return k.name === row.name; })[0] || b.keywords[0];
    var ch = D.CHANNELS[c];
    var rank = kw.ranks[c];
    var score = kw.scores[c];
    var chLabel = { Naver: '네이버', 'AI추천': 'AI 추천', Google: '구글', Place: '플레이스', Cafe: '카페', Insta: '인스타그램' }[ch];
    var action = rank <= 3 ? '상위권 유지 — 주 1회 신규 콘텐츠로 방어하세요.' : (rank <= 7 ? '중위권 — FAQ·후기 콘텐츠로 끌어올리세요.' : '하위권 — 대표 키워드로 정보성 글 2편을 발행하세요.');
    el.innerHTML = '<span class="hd-kw"><b>' + esc(row.name) + '</b> × ' + pill(chLabel, 'sky') + '</span>' +
      '<span>노출 지수 <b class="mono">' + score + '</b></span>' +
      '<span>순위 <b class="mono">' + rank + '위</b></span>' +
      '<span>월 검색 <b class="mono">' + fmt(kw.volume) + '회</b></span>' +
      '<span>AI 추천율 <b class="mono">' + kw.aiRate.toFixed(1) + '%</b></span>' +
      '<span class="hd-act">' + action + '</span>';
  }

  function renderEngineChips(root, b) {
    var wrap = $('#engineChips', root);
    if (!wrap) return;
    wrap.innerHTML = b.engines.map(function (e) {
      return '<button type="button" class="echip' + (e.id === state.selectedEngine ? ' active' : '') + '" data-engine="' + e.id + '" aria-pressed="' + (e.id === state.selectedEngine) + '">' +
        '<i style="background:' + e.color + '"></i>' + esc(e.name) + ' <b>' + e.rate.toFixed(1) + '%</b></button>';
    }).join('');
  }
  function syncEngineChips(root) {
    $$('#engineChips .echip', root).forEach(function (btn) {
      var on = btn.dataset.engine === state.selectedEngine;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  }

  function renderEngineDetail(root, b) {
    var panel = $('#engineDetail', root);
    if (!panel) return;
    var eng = b.engines.filter(function (e) { return e.id === state.selectedEngine; })[0] || b.engines[0];
    var tp = eng.trend[eng.trend.length - 1] >= eng.trend[0] ? '▲' : '▼';
    var td = Math.abs(eng.trend[eng.trend.length - 1] - eng.trend[0]).toFixed(1);
    panel.innerHTML =
      '<div class="eng-top">' +
        '<span class="eng-dot" style="background:' + eng.color + ';box-shadow:0 0 10px ' + eng.color + '"></span>' +
        '<h3>' + esc(eng.name) + '</h3>' +
        '<span class="eng-badge">AI 추천</span>' +
        '<div class="eng-rate mono" style="color:' + eng.color + '">' + eng.rate.toFixed(1) + '%</div>' +
      '</div>' +
      '<div class="eng-count">총 ' + fmt(eng.total) + '회 중 <b class="mono">' + fmt(eng.hits) + '회</b> 추천 · ' + eng.rate.toFixed(1) + '%</div>' +
      '<div class="meter"><i style="width:' + clamp(eng.rate, 3, 100) + '%;background:' + eng.color + '"></i></div>' +
      '<div class="eng-kpis">' +
        '<span class="eng-kpi">추천 문항 수<b>' + eng.qCount + '문항</b></span>' +
        '<span class="eng-kpi">추천 비중<b>' + eng.rate.toFixed(1) + '%</b></span>' +
        '<span class="eng-kpi">14일 추세<b>' + tp + ' ' + td + '%p</b></span>' +
      '</div>' +
      '<div class="eng-grid">' +
        '<div><div class="dp-sub">자주 추천되는 질문</div><ul class="q-list">' + eng.questions.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul></div>' +
        '<div><div class="dp-sub">개선 포인트</div><ul class="pt-list">' + eng.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>' +
      '</div>';
  }

  /* ---------------- monitoring view ---------------- */
  function kpiCardHTML(b) {
    var k = b.kpi;
    var up = k.delta >= 0;
    var subs = b.subKpis.map(function (s) {
      var big = s.value >= 10000;
      var num = big ? (s.value / 10000).toFixed(1) : fmt(s.value);
      var unit = big ? '만' : (s.unit || '');
      return '<div class="sub-kpi">' +
        '<span class="sl">' + esc(s.label) + '</span>' +
        '<span class="sv mono">' + num + '<small>' + unit + '</small></span>' +
        '<span class="sd ' + (s.delta >= 0 ? 'up' : 'down') + '">' + (s.delta >= 0 ? '▲' : '▼') + ' ' + Math.abs(s.delta).toFixed(1) + '%</span>' +
        PC.sparkSVG(subSpark(b.id + '|' + s.key, s.delta), s.delta >= 0 ? '#00e5b4' : '#fb7185', 84, 22) +
        '</div>';
    }).join('');
    return '<section class="card kpi-card" aria-label="성과 KPI">' +
      '<div class="card-top"><div><div class="eyebrow">내 브랜드 · 최근 30일</div><div class="kpi-label">' + esc(k.label) + '</div></div>' +
      '<span class="chip-live"><i></i>실시간 요약</span></div>' +
      '<div class="kpi-main">' +
        '<div class="kpi-num">' + fmt(k.value) + '<small>' + esc(k.unit) + '</small></div>' +
        '<div class="kpi-delta ' + (up ? 'up' : 'down') + '">' + (up ? '▲' : '▼') + ' ' + Math.abs(k.delta).toFixed(1) + '% <span>직전 30일 대비</span></div>' +
      '</div>' +
      '<div class="sub-kpis">' + subs + '</div>' +
    '</section>';
  }

  function heatTableHTML(b) {
    var chShort = D.CHANNELS;
    var head = '<thead><tr><th class="rowh">키워드 / 채널</th>' + chShort.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead>';
    var body = '<tbody>' + b.heatRows.map(function (k, r) {
      return '<tr><td class="kw-cell" title="' + esc(k.name) + '">' + esc(k.name) + '</td>' + k.scores.map(function (s, c) {
        var lv = s >= 70 ? 3 : (s >= 48 ? 2 : (s >= 28 ? 1 : 0));
        return '<td><button type="button" class="hcell lv' + lv + '" data-r="' + r + '" data-c="' + c + '" aria-label="' + esc(k.name) + ' ' + esc(chShort[c]) + ' 지수 ' + s + '">' + s + '</button></td>';
      }).join('') + '</tr>';
    }).join('') + '</tbody>';
    return '<table class="heat-table">' + head + body + '</table>';
  }

  function renderChartFoot(root, b) {
    var el = $('#chartFoot', root);
    if (!el) return;
    el.innerHTML = b.trend.series.map(function (s) {
      var v0 = s.values[0], v1 = s.values[s.values.length - 1];
      var g = (v1 - v0) / v0 * 100;
      return '<span><i class="lg-dot" style="background:' + s.color + '"></i>' + esc(s.name) + ' <b class="' + (g >= 0 ? 'up' : 'down') + '">' + (g >= 0 ? '▲' : '▼') + ' ' + Math.abs(g).toFixed(1) + '%</b></span>';
    }).join('');
  }

  function buildChartLegend(root, b, chart) {
    var legend = $('#chartLegend', root);
    legend.innerHTML = b.trend.series.map(function (s) {
      return '<button type="button" class="legend-chip" data-key="' + s.key + '" aria-pressed="true"><i style="background:' + s.color + '"></i>' + esc(s.name) + '</button>';
    }).join('');
    $$('.legend-chip', legend).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.dataset.key;
        var turningOff = !btn.classList.contains('off');
        var visCount = 0;
        Object.keys(chart.visibleKeys).forEach(function (k) { if (chart.visibleKeys[k]) visCount++; });
        if (turningOff && chart.visibleKeys[key] && visCount <= 1) { toast('최소 1개 시리즈는 표시해야 합니다'); return; }
        btn.classList.toggle('off', turningOff);
        btn.setAttribute('aria-pressed', String(!turningOff));
        chart.setVisible(key, !turningOff);
        updateChartTip(root, b, chart.hoverIndex);
      });
    });
  }

  function updateChartTip(root, b, idx) {
    var tip = $('#chartTip', root);
    var canvas = $('#chartCanvas', root);
    if (!tip || !canvas) return;
    if (idx < 0 || idx == null) { tip.classList.remove('show'); return; }
    var chart = state.chart;
    var rows = b.trend.series.filter(function (s) { return !chart || chart.visibleKeys[s.key]; }).map(function (s) {
      return '<div class="tt-row"><span><i class="lg-dot" style="background:' + s.color + '"></i>' + esc(s.name) + '</span><b>' + fmt(s.values[idx]) + '</b></div>';
    }).join('');
    tip.innerHTML = '<div class="tt-day">' + esc(b.trend.days[idx]) + ' · 30일 추이</div>' + rows;
    tip.classList.add('show');
    var n = b.trend.days.length, padL = 42, padR = 14;
    var w = canvas.clientWidth;
    var x = padL + (idx / (n - 1)) * (w - padL - padR);
    var tw = tip.offsetWidth || 160;
    var left = x + 14;
    if (left + tw > w - 4) left = x - tw - 14;
    if (left < 4) left = 4;
    tip.style.left = left + 'px';
    tip.style.top = '8px';
  }

  function viewHead(crumb, title, right, withBadge) {
    return '<div class="view-head"><div>' +
      '<div class="crumb">' + crumb + '</div>' +
      '<h1>' + title + (withBadge ? ' <span class="badge-demo">데모 · 시뮬레이션 데이터</span>' : '') + '</h1>' +
      '</div>' + (right ? '<div class="view-head-right">' + right + '</div>' : '') + '</div>';
  }

  var VIEWS = {};

  VIEWS.monitoring = {
    title: '마케팅 모니터링',
    html: function (b) {
      var right = '<span class="muted mono">최근 30일 · ' + esc(b.updatedAt) + ' 기준</span>';
      return viewHead('성과 분석 <span>/</span> 마케팅 모니터링', '통합 마케팅 모니터링', right, true) +
        '<div class="mon-grid">' +
          kpiCardHTML(b) +
          '<section class="card torus-card" aria-label="키워드 토러스">' +
            '<div class="card-top"><div><h2>키워드 토러스</h2><p class="sub">실시간 3D 키워드 메시 · 드래그로 회전 · 노드 클릭으로 상세</p></div>' +
            '<div class="chips" id="torusFilters" role="group" aria-label="키워드 필터">' +
              '<button type="button" class="fchip active" data-filter="all">전체</button>' +
              '<button type="button" class="fchip" data-filter="up">상승</button>' +
              '<button type="button" class="fchip" data-filter="down">하락</button>' +
              '<button type="button" class="fchip" data-filter="core">핵심 키워드</button>' +
            '</div></div>' +
            '<div class="split-wrap torus-wrap"><div class="split">' +
              '<div class="canvas-holder" id="torusHolder"><canvas id="torusCanvas" aria-label="3D 키워드 토러스 — 드래그하여 회전"></canvas></div>' +
              '<aside class="detail-panel" id="kwDetail" aria-live="polite"></aside>' +
            '</div></div>' +
          '</section>' +
          '<section class="card heat-card" aria-label="채널 히트맵 매트릭스">' +
            '<div class="card-top"><div><h2>채널 히트맵 매트릭스</h2><p class="sub">키워드 행 × 6개 채널 · 셀을 클릭하면 상세가 열립니다</p></div>' +
            '<div class="heat-legend"><span>낮음</span><i class="lg lg0"></i><i class="lg lg1"></i><i class="lg lg2"></i><i class="lg lg3"></i><span>높음</span></div></div>' +
            '<div class="table-scroll">' + heatTableHTML(b) + '</div>' +
            '<div class="heat-detail" id="heatDetail" aria-live="polite"></div>' +
          '</section>' +
          '<section class="card globe-card" aria-label="AI 추천 지도">' +
            '<div class="card-top"><div><h2>AI 추천 지도 <span class="tag-geo">GEO</span></h2><p class="sub">5개 AI 엔진 추천 네트워크 · 드래그로 회전 · 엔진을 선택하면 상세가 열립니다</p></div></div>' +
            '<div class="engine-chips" id="engineChips" role="group" aria-label="AI 엔진 선택"></div>' +
            '<div class="globe-canvas-holder" id="globeHolder"><canvas id="globeCanvas" aria-label="3D AI 추천 지구본 — 드래그하여 회전"></canvas></div>' +
            '<div class="eng-detail" id="engineDetail" aria-live="polite"></div>' +
          '</section>' +
          '<section class="card chart-card" aria-label="검색 노출 파동 및 채널 추세">' +
            '<div class="card-top"><div><h2>검색 노출 파동 &amp; 채널 추세</h2><p class="sub">최근 30일 · 일별 노출/유입 지수 (호버하면 상세)</p></div>' +
            '<div class="legend" id="chartLegend" role="group" aria-label="차트 시리즈 토글"></div></div>' +
            '<div class="chart-holder" id="chartHolder"><canvas id="chartCanvas" aria-label="30일 채널 추세 차트"></canvas><div class="chart-tip" id="chartTip"></div></div>' +
            '<div class="chart-foot" id="chartFoot"></div>' +
          '</section>' +
        '</div>';
    },
    mount: function (root, b) {
      var kwNodes = b.keywords.slice(0, 12);
      state.selectedKw = clamp(state.selectedKw, 0, kwNodes.length - 1);
      state.torusFilter = 'all';
      state.heatSel = { r: 0, c: 0 };

      /* --- torus --- */
      renderKwDetail(root, b, kwNodes);
      var torus = new window.PulseTorus($('#torusCanvas', root), {
        nodes: kwNodes,
        selected: state.selectedKw,
        onSelect: function (i) {
          state.selectedKw = i;
          renderKwDetail(root, b, kwNodes);
        }
      });
      state.torus = torus;
      $$('#torusFilters .fchip', root).forEach(function (btn) {
        btn.addEventListener('click', function () {
          $$('#torusFilters .fchip', root).forEach(function (x) { x.classList.remove('active'); x.setAttribute('aria-pressed', 'false'); });
          btn.classList.add('active');
          btn.setAttribute('aria-pressed', 'true');
          state.torusFilter = btn.dataset.filter;
          torus.setFilter(state.torusFilter);
        });
      });

      /* --- heatmap --- */
      renderHeatDetail(root, b);
      var first = $('.hcell[data-r="0"][data-c="0"]', root);
      if (first) first.classList.add('sel');
      $$('.hcell', root).forEach(function (cell) {
        cell.addEventListener('click', function () {
          $$('.hcell', root).forEach(function (x) { x.classList.remove('sel'); });
          cell.classList.add('sel');
          state.heatSel = { r: +cell.dataset.r, c: +cell.dataset.c };
          renderHeatDetail(root, b);
        });
      });

      /* --- globe --- */
      if (!b.engines.some(function (e) { return e.id === state.selectedEngine; })) state.selectedEngine = b.engines[0].id;
      renderEngineChips(root, b);
      renderEngineDetail(root, b);
      var globe = new window.PulseGlobe($('#globeCanvas', root), {
        engines: b.engines,
        selected: state.selectedEngine,
        onSelect: function (eng, id) {
          state.selectedEngine = id;
          syncEngineChips(root);
          renderEngineDetail(root, b);
        }
      });
      state.globe = globe;
      $$('#engineChips .echip', root).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.dataset.engine;
          state.selectedEngine = id;
          syncEngineChips(root);
          renderEngineDetail(root, b);
          globe.select(id, false);
        });
      });

      /* --- chart --- */
      var chart = new PC.PulseChart($('#chartCanvas', root), {
        days: b.trend.days,
        series: b.trend.series,
        onHover: function (idx) { updateChartTip(root, b, idx); }
      });
      state.chart = chart;
      buildChartLegend(root, b, chart);
      renderChartFoot(root, b);
      chart.draw();
    }
  };

  /* ---------------- dashboard ---------------- */
  function channelAverages(b) {
    return D.CHANNELS.map(function (ch, c) {
      var sum = 0;
      b.heatRows.forEach(function (k) { sum += k.scores[c]; });
      return { name: ch, avg: Math.round(sum / b.heatRows.length) };
    }).sort(function (a, b2) { return b2.avg - a.avg; });
  }

  VIEWS.dashboard = {
    title: '대시보드',
    html: function (b) {
      var k = b.kpi;
      var contentN = parseInt(b.headerChips[2].value, 10) || 0;
      var stats = [
        { lbl: k.label, val: fmt(k.value), unit: k.unit, delta: k.delta, cls: 'mint' },
        { lbl: 'AI 추천율', val: b.aiSummary.rate.toFixed(1), unit: '%', delta: b.headerChips[1].delta, cls: 'sky' },
        { lbl: '네이버 검색 노출', val: (b.subKpis[1].value / 10000).toFixed(1), unit: '만', delta: b.subKpis[1].delta, cls: 'amber' },
        { lbl: '이번 주 콘텐츠', val: String(contentN), unit: '건', delta: b.headerChips[2].delta, cls: 'purple' }
      ];
      var feed = [];
      b.recordings.slice(0, 2).forEach(function (r) { feed.push({ t: r.date, tag: '녹음', cls: 'sky', text: r.title + ' · ' + r.channel }); });
      b.campaigns.done.slice(0, 2).forEach(function (c) { feed.push({ t: c.date, tag: '발행', cls: 'mint', text: c.title + ' (' + c.channel + ') ' + c.result }); });
      b.docs.slice(0, 2).forEach(function (d) { feed.push({ t: '마감 ' + d.due, tag: '검수 대기', cls: 'amber', text: d.title }); });
      var chAvg = channelAverages(b);
      var maxAvg = chAvg[0].avg || 1;

      return viewHead('일반 <span>/</span> 대시보드', esc(b.name) + ' 대시보드',
        '<span class="muted mono">' + esc(b.industry) + ' · ' + esc(b.region) + '</span>', false) +
        '<div class="stat-grid">' + stats.map(function (s) {
          return '<div class="stat stat-' + s.cls + '"><span class="lbl">' + esc(s.lbl) + '</span>' +
            '<span class="val mono">' + s.val + '<small>' + esc(s.unit) + '</small></span>' +
            '<span class="dlt-wrap">' + dlt(s.delta) + '<span class="dlt-sub">직전 대비</span></span></div>';
        }).join('') + '</div>' +
        '<div class="two-col">' +
          '<section class="card"><div class="card-top"><div><h2>최근 활동</h2><p class="sub">녹음 · 발행 · 검수 대기 최신순 요약</p></div></div>' +
            '<ul class="timeline">' + feed.map(function (f) {
              return '<li><span class="tl-time mono">' + esc(f.t) + '</span>' + pill(f.tag, f.cls) + '<span class="tl-text">' + esc(f.text) + '</span></li>';
            }).join('') + '</ul>' +
          '</section>' +
          '<div class="stack-col">' +
            '<section class="card"><div class="card-top"><div><h2>빠른 실행</h2><p class="sub">자주 쓰는 작업으로 바로 이동</p></div></div>' +
              '<div class="quick-grid">' +
                '<button type="button" class="quick-btn" data-goto="gen"><b>✨ 글 AI 빠르게 제작</b><span>채널·키워드·톤 선택 → 초안 즉시 생성</span></button>' +
                '<button type="button" class="quick-btn" data-goto="docs"><b>📝 문서 검수</b><span>승인 / 반려로 대기열 정리</span></button>' +
                '<button type="button" class="quick-btn" data-goto="sync"><b>🔄 동기화</b><span>6개 소스 최신 지표 반영</span></button>' +
                '<button type="button" class="quick-btn" data-goto="monitoring"><b>📊 마케팅 모니터링</b><span>키워드 토러스 · AI 추천 지도</span></button>' +
              '</div>' +
            '</section>' +
            '<section class="card"><div class="card-top"><div><h2>채널별 반응 요약</h2><p class="sub">히트맵 평균 노출 지수</p></div></div>' +
              '<div class="ch-bars">' + chAvg.map(function (c) {
                return '<div class="ch-bar-row"><span class="ch-name">' + esc(c.name) + '</span><span class="ch-bar"><i style="width:' + Math.round(c.avg / maxAvg * 100) + '%"></i></span><b class="mono">' + c.avg + '</b></div>';
              }).join('') + '</div>' +
            '</section>' +
          '</div>' +
        '</div>';
    },
    mount: function () {}
  };

  /* ---------------- recordings ---------------- */
  VIEWS.recordings = {
    title: '녹음 기록',
    html: function (b) {
      var recs = b.recordings;
      var done = recs.filter(function (r) { return r.status === '완료'; }).length;
      var wait = recs.length - done;
      return viewHead('일반 <span>/</span> 녹음 기록', '녹음 기록', '<span class="muted mono">상담·문의 통화 자동 기록 (시뮬레이션)</span>', false) +
        '<div class="stat-grid stat-grid-3">' +
          '<div class="stat stat-mint"><span class="lbl">총 녹음</span><span class="val mono">' + recs.length + '<small>건</small></span></div>' +
          '<div class="stat stat-sky"><span class="lbl">요약 완료</span><span class="val mono">' + done + '<small>건</small></span></div>' +
          '<div class="stat stat-amber"><span class="lbl">검토중</span><span class="val mono">' + wait + '<small>건</small></span></div>' +
        '</div>' +
        '<section class="card"><div class="rec-list">' + recs.map(function (r, i) {
          var open = state.recOpen === i;
          return '<div class="rec-item' + (open ? ' open' : '') + '" data-i="' + i + '">' +
            '<button type="button" class="rec-head" aria-expanded="' + open + '">' +
              '<span class="rec-date mono">' + esc(r.date) + '</span>' +
              '<span class="rec-title">' + esc(r.title) + '</span>' +
              pill(r.channel, 'sky') +
              '<span class="rec-dur mono">' + esc(r.duration) + '</span>' +
              pill(r.status, r.status === '완료' ? 'mint' : 'amber') +
              '<span class="rec-caret" aria-hidden="true">▾</span>' +
            '</button>' +
            '<div class="rec-body"' + (open ? '' : ' hidden') + '>' +
              '<p>' + esc(r.summary) + '</p>' +
              '<div class="chip-row">' + r.keywords.map(function (k2) { return '<span class="kw-chip">#' + esc(k2) + '</span>'; }).join('') + '</div>' +
            '</div>' +
          '</div>';
        }).join('') + '</div></section>';
    },
    mount: function (root) {
      $$('.rec-head', root).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var item = btn.parentElement;
          var i = +item.dataset.i;
          state.recOpen = state.recOpen === i ? null : i;
          $$('.rec-item', root).forEach(function (it) {
            var on = +it.dataset.i === state.recOpen;
            it.classList.toggle('open', on);
            $('.rec-head', it).setAttribute('aria-expanded', String(on));
            $('.rec-body', it).hidden = !on;
          });
        });
      });
    }
  };

  /* ---------------- notices ---------------- */
  VIEWS.notices = {
    title: '공지사항',
    html: function () {
      return viewHead('일반 <span>/</span> 공지사항', '공지사항', '<span class="muted mono">업데이트 · 점검 · 안내</span>', false) +
        '<section class="card"><div class="acc-list">' + D.NOTICES.map(function (n, i) {
          var open = state.noticeOpen === i;
          return '<div class="acc-item' + (open ? ' open' : '') + '" data-i="' + i + '">' +
            '<button type="button" class="acc-head" aria-expanded="' + open + '">' +
              pill(n.tag, n.tag === '업데이트' ? 'mint' : (n.tag === '점검' ? 'amber' : 'sky')) +
              '<span class="acc-title">' + esc(n.title) + '</span>' +
              '<span class="acc-date mono">' + esc(n.date) + '</span>' +
              '<span class="rec-caret" aria-hidden="true">▾</span>' +
            '</button>' +
            '<div class="acc-body"' + (open ? '' : ' hidden') + '>' + esc(n.body) + '</div>' +
          '</div>';
        }).join('') + '</div></section>';
    },
    mount: function (root) {
      $$('.acc-head', root).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var item = btn.parentElement;
          var i = +item.dataset.i;
          state.noticeOpen = state.noticeOpen === i ? null : i;
          $$('.acc-item', root).forEach(function (it) {
            var on = +it.dataset.i === state.noticeOpen;
            it.classList.toggle('open', on);
            $('.acc-head', it).setAttribute('aria-expanded', String(on));
            $('.acc-body', it).hidden = !on;
          });
        });
      });
    }
  };

  /* ---------------- SEO ---------------- */
  VIEWS.seo = {
    title: 'SEO 분석',
    html: function (b) {
      var s = b.seo;
      var rows = s.rows.map(function (r) {
        var st = r.status === '개선' ? 'mint' : (r.status === '주의' ? 'red' : 'muted');
        var dTxt = r.dir > 0 ? ('▲ ' + r.delta + '계단') : (r.dir < 0 ? ('▼ ' + r.delta + '계단') : '–');
        return '<tr><td><b>' + esc(r.name) + '</b></td>' +
          '<td class="num">' + fmt(r.impressions) + '</td>' +
          '<td class="num">' + fmt(r.clicks) + '</td>' +
          '<td class="num">' + r.ctr.toFixed(1) + '%</td>' +
          '<td class="num">' + r.avgRank + '위</td>' +
          '<td>' + PC.sparkSVG(r.spark, r.dir >= 0 ? '#00e5b4' : '#fb7185', 86, 24, { invert: true }) + '</td>' +
          '<td><span class="dlt ' + (r.dir > 0 ? 'up' : r.dir < 0 ? 'down' : 'flat') + '">' + dTxt + '</span></td>' +
          '<td>' + pill(r.status, st) + '</td></tr>';
      }).join('');
      var lvlMap = { high: ['높음', 'red'], mid: ['보통', 'amber'], low: ['낮음', 'mint'] };
      return viewHead('성과 분석 <span>/</span> SEO 분석', 'SEO 분석', '<span class="muted mono">네이버 스마트블록 · 구글 서치콘솔 기준</span>', false) +
        '<div class="stat-grid">' +
          '<div class="stat stat-mint"><span class="lbl">평균 노출 순위</span><span class="val mono">' + s.avgPos + '<small>위</small></span><span class="dlt-wrap">' + dlt(s.avgPosDelta) + '</span></div>' +
          '<div class="stat stat-sky"><span class="lbl">총 노출</span><span class="val mono">' + fmt(s.totalImp) + '<small>회</small></span></div>' +
          '<div class="stat stat-amber"><span class="lbl">총 클릭</span><span class="val mono">' + fmt(s.totalClicks) + '<small>회</small></span></div>' +
          '<div class="stat stat-purple"><span class="lbl">평균 CTR</span><span class="val mono">' + s.avgCtr.toFixed(1) + '<small>%</small></span><span class="dlt-wrap"><span class="dlt-sub">색인 페이지 ' + s.indexed + '개 (+' + s.indexedDelta + ')</span></span></div>' +
        '</div>' +
        '<div class="two-col">' +
          '<section class="card"><div class="card-top"><div><h2>키워드별 SEO 성과</h2><p class="sub">노출 많은 순 · 순위가 낮을수록(숫자가 작을수록) 상위</p></div></div>' +
            '<div class="table-scroll"><table class="tbl"><thead><tr><th>키워드</th><th>노출</th><th>클릭</th><th>CTR</th><th>평균 순위</th><th>30일 추이</th><th>변동</th><th>상태</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
          '</section>' +
          '<section class="card"><div class="card-top"><div><h2>SEO 개선 체크리스트</h2><p class="sub">우선순위 높은 순</p></div></div>' +
            '<ul class="check-list">' + s.checklist.map(function (c) {
              var m = lvlMap[c.level];
              return '<li>' + pill(m[0], m[1]) + '<span>' + esc(c.text) + '</span></li>';
            }).join('') + '</ul>' +
          '</section>' +
        '</div>';
    },
    mount: function () {}
  };

  /* ---------------- GEO ---------------- */
  VIEWS.geo = {
    title: 'GEO 분석 (AI 추천)',
    html: function (b) {
      var a = b.aiSummary;
      var cards = b.engines.map(function (e) {
        return '<article class="geo-card" style="--ec:' + e.color + '">' +
          '<div class="geo-top"><span class="eng-dot" style="background:' + e.color + ';box-shadow:0 0 10px ' + e.color + '"></span><b>' + esc(e.name) + '</b>' +
          '<span class="geo-rate mono">' + e.rate.toFixed(1) + '%</span></div>' +
          '<div class="meter"><i style="width:' + clamp(e.rate, 3, 100) + '%;background:' + e.color + '"></i></div>' +
          '<div class="geo-count">총 ' + fmt(e.total) + '회 중 <b class="mono">' + fmt(e.hits) + '회</b> 추천 · ' + e.qCount + '문항</div>' +
          '<div class="dp-sub">추천 질문</div><p class="geo-q">“' + esc(e.questions[0]) + '”</p>' +
          '<div class="dp-sub">개선 포인트</div><p class="geo-p">' + esc(e.points[0]) + '</p>' +
        '</article>';
      }).join('');
      var logs = b.geoLogs.map(function (g) {
        return '<tr><td>' + esc(g.query) + '</td>' +
          '<td><span class="eng-inline"><i class="eng-dot" style="background:' + g.color + '"></i>' + esc(g.engine) + '</span></td>' +
          '<td>' + (g.recommended ? pill('추천됨', 'mint') : pill('미노출', 'muted')) + '</td>' +
          '<td class="num">' + (g.recommended ? g.rank + '위' : '–') + '</td>' +
          '<td class="num">' + esc(g.time) + '</td></tr>';
      }).join('');
      return viewHead('성과 분석 <span>/</span> GEO 분석 (AI 추천)', 'GEO 분석 <span class="h1-sub">AI 추천</span>', '<span class="muted mono">Generative Engine Optimization</span>', false) +
        '<div class="stat-grid">' +
          '<div class="stat stat-mint"><span class="lbl">전체 추천율</span><span class="val mono">' + a.rate.toFixed(1) + '<small>%</small></span></div>' +
          '<div class="stat stat-sky"><span class="lbl">총 질의 수</span><span class="val mono">' + fmt(a.total) + '<small>회</small></span></div>' +
          '<div class="stat stat-amber"><span class="lbl">추천 응답</span><span class="val mono">' + fmt(a.hits) + '<small>회</small></span></div>' +
          '<div class="stat stat-purple"><span class="lbl">추적 AI 엔진</span><span class="val mono">' + b.engines.length + '<small>개</small></span></div>' +
        '</div>' +
        '<div class="geo-grid">' + cards + '</div>' +
        '<section class="card"><div class="card-top"><div><h2>최근 AI 질의 로그</h2><p class="sub">엔진이 브랜드를 추천했는지 여부 (시뮬레이션)</p></div></div>' +
          '<div class="table-scroll"><table class="tbl"><thead><tr><th>질의문</th><th>엔진</th><th>결과</th><th>노출 순위</th><th>일시</th></tr></thead><tbody>' + logs + '</tbody></table></div>' +
        '</section>';
    },
    mount: function () {}
  };

  /* ---------------- keywords ---------------- */
  VIEWS.keywords = {
    title: '키워드 분석',
    html: function (b) {
      var kws = b.keywords;
      var up = kws.filter(function (k) { return k.dir > 0; }).length;
      var down = kws.filter(function (k) { return k.dir < 0; }).length;
      var core = kws.filter(function (k) { return k.core; }).length;
      var rows = kws.map(function (k, i) {
        var comp = k.volume >= 8000 ? ['높음', 'amber'] : (k.volume >= 3000 ? ['보통', 'sky'] : ['낮음', 'mint']);
        var cls = k.dir > 0 ? 'up' : (k.dir < 0 ? 'down' : 'flat');
        var dTxt = k.dir > 0 ? ('▲ ' + k.delta + '계단') : (k.dir < 0 ? ('▼ ' + k.delta + '계단') : '–');
        var f = state.kwFilter;
        var show = f === 'all' || (f === 'up' && k.dir > 0) || (f === 'down' && k.dir < 0) || (f === 'core' && k.core);
        return '<tr class="kw-row" data-dir="' + (k.dir > 0 ? 'up' : k.dir < 0 ? 'down' : 'flat') + '" data-core="' + (k.core ? '1' : '0') + '"' + (show ? '' : ' hidden') + '>' +
          '<td class="num muted">' + (i + 1) + '</td>' +
          '<td><b>' + esc(k.name) + '</b>' + (k.core ? ' <span class="core-mark">핵심</span>' : '') + '</td>' +
          '<td class="num">' + fmt(k.volume) + '</td>' +
          '<td>' + pill(comp[0], comp[1]) + '</td>' +
          '<td class="num">' + k.avgRank + '위</td>' +
          '<td><span class="dlt ' + cls + '">' + dTxt + '</span></td>' +
          '<td>' + PC.sparkSVG(k.sparkRank, k.dir >= 0 ? '#00e5b4' : '#fb7185', 86, 24, { invert: true }) + '</td>' +
          '<td class="num">' + k.aiRate.toFixed(1) + '%</td></tr>';
      }).join('');
      return viewHead('성과 분석 <span>/</span> 키워드 분석', '키워드 분석', '<span class="muted mono">월 검색량 · 경쟁도 · 채널별 순위</span>', false) +
        '<div class="stat-grid">' +
          '<div class="stat stat-mint"><span class="lbl">추적 키워드</span><span class="val mono">' + kws.length + '<small>개</small></span></div>' +
          '<div class="stat stat-sky"><span class="lbl">상승</span><span class="val mono">' + up + '<small>개</small></span></div>' +
          '<div class="stat stat-amber"><span class="lbl">하락</span><span class="val mono">' + down + '<small>개</small></span></div>' +
          '<div class="stat stat-purple"><span class="lbl">핵심 키워드</span><span class="val mono">' + core + '<small>개</small></span></div>' +
        '</div>' +
        '<section class="card"><div class="card-top"><div><h2>키워드 목록</h2><p class="sub">30일 순위 추이 · AI 추천율</p></div>' +
          '<div class="chips" id="kwFilters" role="group" aria-label="키워드 필터">' +
            '<button type="button" class="fchip' + (state.kwFilter === 'all' ? ' active' : '') + '" data-filter="all">전체</button>' +
            '<button type="button" class="fchip' + (state.kwFilter === 'up' ? ' active' : '') + '" data-filter="up">상승</button>' +
            '<button type="button" class="fchip' + (state.kwFilter === 'down' ? ' active' : '') + '" data-filter="down">하락</button>' +
            '<button type="button" class="fchip' + (state.kwFilter === 'core' ? ' active' : '') + '" data-filter="core">핵심 키워드</button>' +
          '</div></div>' +
          '<div class="table-scroll"><table class="tbl"><thead><tr><th>#</th><th>키워드</th><th>월 검색량</th><th>경쟁도</th><th>평균 순위</th><th>변동</th><th>30일 추이</th><th>AI 추천율</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '</section>';
    },
    mount: function (root) {
      $$('#kwFilters .fchip', root).forEach(function (btn) {
        btn.addEventListener('click', function () {
          $$('#kwFilters .fchip', root).forEach(function (x) { x.classList.remove('active'); });
          btn.classList.add('active');
          state.kwFilter = btn.dataset.filter;
          $$('.kw-row', root).forEach(function (tr) {
            var f = state.kwFilter;
            var dir = tr.dataset.dir, core = tr.dataset.core === '1';
            var show = f === 'all' || (f === 'up' && dir === 'up') || (f === 'down' && dir === 'down') || (f === 'core' && core);
            tr.hidden = !show;
          });
        });
      });
    }
  };

  /* ---------------- place ---------------- */
  VIEWS.place = {
    title: '네이버 플레이스',
    html: function (b) {
      var p = b.place;
      var rows = p.keywordRows.map(function (k) {
        var cls = k.dir > 0 ? 'up' : (k.dir < 0 ? 'down' : 'flat');
        var dTxt = k.dir > 0 ? ('▲ ' + k.delta + '계단') : (k.dir < 0 ? ('▼ ' + k.delta + '계단') : '–');
        return '<tr><td><b>' + esc(k.name) + '</b></td><td class="num">' + k.rank + '위</td><td><span class="dlt ' + cls + '">' + dTxt + '</span></td>' +
          '<td>' + pill(k.rank <= 3 ? '상위권' : k.rank <= 7 ? '중위권' : '하위권', k.rank <= 3 ? 'mint' : k.rank <= 7 ? 'amber' : 'red') + '</td></tr>';
      }).join('');
      var okCount = p.checklist.filter(function (c) { return c.ok; }).length;
      return viewHead('성과 분석 <span>/</span> 네이버 플레이스', '네이버 플레이스', '<span class="muted mono">플레이스 순위 · 저장 · 리뷰</span>', false) +
        '<div class="two-col">' +
          '<section class="card"><div class="card-top"><div><h2>플레이스 프로필</h2><p class="sub">' + esc(b.region) + ' · ' + esc(b.industry) + '</p></div></div>' +
            '<div class="place-head"><div><div class="place-name">' + esc(b.name) + '</div>' +
            '<div class="place-rating"><span class="star">★</span> <b class="mono">' + p.rating.toFixed(1) + '</b> <span class="muted">리뷰 ' + fmt(p.reviews) + '개</span></div></div>' +
            '<span class="pill mint">영업 중</span></div>' +
            '<div class="place-stats">' +
              '<div class="pstat"><span>저장</span><b class="mono">' + fmt(p.saves) + '</b></div>' +
              '<div class="pstat"><span>방문자 리뷰</span><b class="mono">' + fmt(p.visitors) + '</b></div>' +
              '<div class="pstat"><span>유입 방문</span><b class="mono">' + fmt(p.visits) + '</b></div>' +
              '<div class="pstat"><span>플레이스 순위 키워드</span><b class="mono">' + p.keywordRows.length + '</b></div>' +
            '</div>' +
          '</section>' +
          '<section class="card"><div class="card-top"><div><h2>플레이스 체크리스트</h2><p class="sub">' + okCount + ' / ' + p.checklist.length + ' 항목 충족</p></div></div>' +
            '<ul class="place-check">' + p.checklist.map(function (c) {
              return '<li class="' + (c.ok ? 'ok' : 'warn') + '"><span class="pc-ico">' + (c.ok ? '✓' : '!') + '</span><span>' + esc(c.text) + '</span></li>';
            }).join('') + '</ul>' +
          '</section>' +
        '</div>' +
        '<section class="card"><div class="card-top"><div><h2>플레이스 키워드 순위</h2><p class="sub">지역 검색 기준 (시뮬레이션)</p></div></div>' +
          '<div class="table-scroll"><table class="tbl"><thead><tr><th>키워드</th><th>플레이스 순위</th><th>변동</th><th>구간</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '</section>';
    },
    mount: function () {}
  };

  /* ---------------- cafe ---------------- */
  VIEWS.cafe = {
    title: '맘카페 분석',
    html: function (b) {
      var c = b.cafe;
      var posts = c.posts.map(function (p) {
        var sCls = p.sentiment === '긍정' ? 'mint' : (p.sentiment === '중립' ? 'sky' : 'red');
        return '<article class="cafe-post">' +
          '<div class="cafe-top"><span class="pill sky">' + esc(p.cafe) + '</span>' + pill(p.sentiment, sCls) + '<span class="muted mono">' + esc(p.time) + '</span></div>' +
          '<h3>' + esc(p.title) + '</h3>' +
          '<p>' + esc(p.excerpt) + '</p>' +
          '<div class="cafe-foot"><span class="kw-chip">#' + esc(p.keyword) + '</span><span class="muted">댓글 <b class="mono">' + p.comments + '</b></span></div>' +
        '</article>';
      }).join('');
      return viewHead('성과 분석 <span>/</span> 맘카페 분석', '맘카페 분석', '<span class="muted mono">카페 언급 · 감성 · 반응 주제</span>', false) +
        '<div class="stat-grid stat-grid-3">' +
          '<div class="stat stat-mint"><span class="lbl">언급 게시글 (30일)</span><span class="val mono">' + c.mentionCount + '<small>건</small></span></div>' +
          '<div class="stat stat-sky"><span class="lbl">긍정 비율</span><span class="val mono">' + c.positiveRate + '<small>%</small></span></div>' +
          '<div class="stat stat-amber"><span class="lbl">모니터링 카페</span><span class="val mono">' + c.cafes.length + '<small>곳</small></span></div>' +
        '</div>' +
        '<div class="two-col">' +
          '<section class="card"><div class="card-top"><div><h2>최근 언급 게시글</h2><p class="sub">카페별 반응이 좋은 글</p></div></div>' +
            '<div class="cafe-list">' + posts + '</div>' +
          '</section>' +
          '<div class="stack-col">' +
            '<section class="card"><div class="card-top"><div><h2>반응 좋은 주제</h2><p class="sub">댓글이 많이 달린 키워드</p></div></div>' +
              '<div class="chip-row">' + c.topics.map(function (t) { return '<span class="kw-chip big">#' + esc(t) + '</span>'; }).join('') + '</div>' +
            '</section>' +
            '<section class="card"><div class="card-top"><div><h2>모니터링 카페</h2><p class="sub">일별 언급 수집 중</p></div></div>' +
              '<ul class="check-list plain">' + c.cafes.map(function (n) { return '<li><span class="pill mint">수집중</span><span>' + esc(n) + '</span></li>'; }).join('') + '</ul>' +
            '</section>' +
          '</div>' +
        '</div>';
    },
    mount: function () {}
  };

  /* ---------------- campaigns ---------------- */
  VIEWS.campaigns = {
    title: '마케팅 현황',
    html: function (b) {
      var cp = b.campaigns;
      function card(c, stateKey) {
        var prog = '';
        if (stateKey === 'active') prog = '<div class="progress sm"><i style="width:' + c.progress + '%"></i></div><span class="muted mono">' + c.progress + '%</span>';
        if (stateKey === 'done') prog = '<span class="pill mint">' + esc(c.result) + '</span>';
        return '<article class="kan-card">' +
          '<div class="kan-top">' + pill(c.channel, 'sky') + '<span class="muted mono">' + esc(c.date) + '</span></div>' +
          '<h3>' + esc(c.title) + '</h3>' +
          '<div class="kan-foot"><span class="kw-chip">#' + esc(c.keyword) + '</span><span class="muted">' + esc(c.owner) + '</span></div>' +
          prog +
        '</article>';
      }
      return viewHead('바이럴 운영 <span>/</span> 마케팅 현황', '마케팅 현황', '<span class="muted mono">예약 · 진행 중 · 완료 캠페인</span>', false) +
        '<div class="stat-grid stat-grid-3">' +
          '<div class="stat stat-sky"><span class="lbl">발행 예약</span><span class="val mono">' + cp.planned.length + '<small>건</small></span></div>' +
          '<div class="stat stat-amber"><span class="lbl">진행 중</span><span class="val mono">' + cp.active.length + '<small>건</small></span></div>' +
          '<div class="stat stat-mint"><span class="lbl">완료</span><span class="val mono">' + cp.done.length + '<small>건</small></span></div>' +
        '</div>' +
        '<div class="kanban">' +
          '<section class="kan-col"><div class="kan-head"><span class="kan-dot sky"></span>예약<span class="mono">' + cp.planned.length + '</span></div>' + cp.planned.map(function (c) { return card(c, 'planned'); }).join('') + '</section>' +
          '<section class="kan-col"><div class="kan-head"><span class="kan-dot amber"></span>진행 중<span class="mono">' + cp.active.length + '</span></div>' + cp.active.map(function (c) { return card(c, 'active'); }).join('') + '</section>' +
          '<section class="kan-col"><div class="kan-head"><span class="kan-dot mint"></span>완료<span class="mono">' + cp.done.length + '</span></div>' + cp.done.map(function (c) { return card(c, 'done'); }).join('') + '</section>' +
        '</div>';
    },
    mount: function () {}
  };

  /* ---------------- docs (문서 검수) ---------------- */
  function docStatus(brandId, docId) { return state.docStates[brandId + ':' + docId] || 'pending'; }
  var DOC_STATUS_META = {
    pending: { label: '검수 대기', pill: 'amber' },
    approved: { label: '승인됨', pill: 'mint' },
    rejected: { label: '반려됨', pill: 'red' }
  };

  VIEWS.docs = {
    title: '문서 검수',
    html: function (b) {
      var counts = { pending: 0, approved: 0, rejected: 0 };
      b.docs.forEach(function (d) { counts[docStatus(b.id, d.id)]++; });
      var cards = b.docs.map(function (d) {
        var st = docStatus(b.id, d.id);
        var meta = DOC_STATUS_META[st];
        var f = state.docFilter;
        var show = f === 'all' || f === st;
        return '<article class="doc-card st-' + st + '" data-id="' + d.id + '" data-status="' + st + '"' + (show ? '' : ' hidden') + '>' +
          '<div class="doc-top">' + pill(d.channel, 'sky') + pill(d.tone, 'muted') +
            '<span class="doc-status pill ' + meta.pill + '">' + meta.label + '</span>' +
            '<span class="doc-due mono">마감 ' + esc(d.due) + '</span></div>' +
          '<h3>' + esc(d.title) + '</h3>' +
          '<p class="doc-body">' + esc(d.body) + '</p>' +
          '<div class="doc-foot"><span class="kw-chip">#' + esc(d.keyword) + '</span>' +
            '<div class="doc-actions">' +
              '<button type="button" class="btn btn-sm btn-approve' + (st === 'approved' ? ' on' : '') + '" data-act="approved" aria-pressed="' + (st === 'approved') + '">✓ 승인</button>' +
              '<button type="button" class="btn btn-sm btn-reject' + (st === 'rejected' ? ' on' : '') + '" data-act="rejected" aria-pressed="' + (st === 'rejected') + '">✕ 반려</button>' +
              '<button type="button" class="btn btn-sm" data-act="reset"' + (st === 'pending' ? ' disabled' : '') + '>대기로</button>' +
            '</div>' +
          '</div>' +
        '</article>';
      }).join('');
      return viewHead('바이럴 운영 <span>/</span> 문서 검수', '문서 검수', '<span class="muted mono">승인 · 반려 상태는 이 브라우저에 저장됩니다</span>', false) +
        '<div class="doc-summary">' +
          '<div class="doc-count"><span class="pill amber">검수 대기</span><b class="mono" id="dcPending">' + counts.pending + '</b></div>' +
          '<div class="doc-count"><span class="pill mint">승인됨</span><b class="mono" id="dcApproved">' + counts.approved + '</b></div>' +
          '<div class="doc-count"><span class="pill red">반려됨</span><b class="mono" id="dcRejected">' + counts.rejected + '</b></div>' +
          '<div class="chips doc-filters" id="docFilters" role="group" aria-label="문서 상태 필터">' +
            '<button type="button" class="fchip' + (state.docFilter === 'all' ? ' active' : '') + '" data-filter="all">전체</button>' +
            '<button type="button" class="fchip' + (state.docFilter === 'pending' ? ' active' : '') + '" data-filter="pending">대기</button>' +
            '<button type="button" class="fchip' + (state.docFilter === 'approved' ? ' active' : '') + '" data-filter="approved">승인</button>' +
            '<button type="button" class="fchip' + (state.docFilter === 'rejected' ? ' active' : '') + '" data-filter="rejected">반려</button>' +
          '</div>' +
        '</div>' +
        '<div class="doc-list" id="docList">' + cards + '</div>';
    },
    mount: function (root, b) {
      function refresh() {
        var counts = { pending: 0, approved: 0, rejected: 0 };
        $$('.doc-card', root).forEach(function (card) {
          var st = docStatus(b.id, card.dataset.id);
          counts[st]++;
          var meta = DOC_STATUS_META[st];
          card.dataset.status = st;
          card.className = 'doc-card st-' + st + ((state.docFilter === 'all' || state.docFilter === st) ? '' : ' hidden');
          var sp = $('.doc-status', card);
          sp.className = 'doc-status pill ' + meta.pill;
          sp.textContent = meta.label;
          var ap = $('[data-act="approved"]', card);
          var rj = $('[data-act="rejected"]', card);
          var rs = $('[data-act="reset"]', card);
          ap.classList.toggle('on', st === 'approved'); ap.setAttribute('aria-pressed', String(st === 'approved'));
          rj.classList.toggle('on', st === 'rejected'); rj.setAttribute('aria-pressed', String(st === 'rejected'));
          rs.disabled = st === 'pending';
        });
        var p = $('#dcPending', root), a = $('#dcApproved', root), r = $('#dcRejected', root);
        if (p) p.textContent = counts.pending;
        if (a) a.textContent = counts.approved;
        if (r) r.textContent = counts.rejected;
        updateDocBadge();
      }

      $$('#docFilters .fchip', root).forEach(function (btn) {
        btn.addEventListener('click', function () {
          $$('#docFilters .fchip', root).forEach(function (x) { x.classList.remove('active'); });
          btn.classList.add('active');
          state.docFilter = btn.dataset.filter;
          refresh();
        });
      });

      $$('.doc-card', root).forEach(function (card) {
        var docId = card.dataset.id;
        $$('[data-act]', card).forEach(function (btn) {
          btn.addEventListener('click', function () {
            var act = btn.dataset.act;
            var key = b.id + ':' + docId;
            var cur = state.docStates[key] || 'pending';
            var next = act === 'reset' ? 'pending' : (cur === act ? 'pending' : act);
            if (next === 'pending') delete state.docStates[key]; else state.docStates[key] = next;
            saveJSON(LS_DOCS, state.docStates);
            refresh();
            toast(next === 'approved' ? '문서를 승인했습니다 ✓' : next === 'rejected' ? '문서를 반려했습니다 ✕' : '검수 대기로 되돌렸습니다');
          });
        });
      });
    }
  };

  /* ---------------- gen (글 AI 빠르게 제작) ---------------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { legacyCopy(text); });
    }
    legacyCopy(text);
    return Promise.resolve();
  }
  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  function draftToText(d) {
    var parts = [];
    if (d.titles && d.titles.length > 1) parts.push('[제목 후보]\n' + d.titles.map(function (t, i) { return (i + 1) + '. ' + t; }).join('\n') + '\n\n[선택 제목]\n' + d.title);
    else parts.push(d.title);
    parts.push(d.body);
    if (d.hashtags) parts.push(d.hashtags);
    if (d.cta) parts.push(d.cta);
    return parts.join('\n\n');
  }

  function renderGenOut(root, b) {
    var out = $('#genOut', root);
    if (!out) return;
    var d = state.genResult;
    if (!d) {
      out.innerHTML = '<div class="empty-state"><div class="empty-ico">✨</div><h3>아직 생성된 초안이 없습니다</h3>' +
        '<p>왼쪽에서 채널 · 키워드 · 톤을 고르고 <b>초안 생성</b> 버튼을 누르면 즉시 초안이 만들어집니다.</p></div>';
      return;
    }
    var titles = d.titles.map(function (t, i) {
      return '<li' + (i === 0 ? ' class="on"' : '') + '><span>' + esc(t) + '</span>' + (i === 0 ? '<em>추천</em>' : '') + '</li>';
    }).join('');
    out.innerHTML = '<article class="draft" data-channel="' + esc(d.channelLabel) + '">' +
      '<div class="draft-meta">' + pill(d.channelLabel, 'sky') + pill(d.tone, 'muted') + pill('#' + d.keyword, 'mint') +
        '<span class="draft-chars mono">약 ' + fmt(d.chars) + '자</span></div>' +
      '<div class="draft-block"><div class="dp-sub">제목 후보</div><ol class="draft-titles">' + titles + '</ol></div>' +
      '<div class="draft-block"><div class="dp-sub">본문</div><div class="draft-body">' + esc(d.body) + '</div></div>' +
      (d.hashtags ? '<div class="draft-block"><div class="dp-sub">해시태그</div><div class="draft-tags">' + esc(d.hashtags) + '</div></div>' : '') +
      '<div class="draft-block"><div class="dp-sub">CTA</div><div class="draft-cta">' + esc(d.cta) + '</div></div>' +
      '<div class="draft-used"><span class="dp-sub">사용된 키워드</span> ' + d.keywordsUsed.map(function (k) { return '<span class="kw-chip">#' + esc(k) + '</span>'; }).join(' ') + '</div>' +
      '<div class="draft-actions">' +
        '<button type="button" class="btn btn-primary btn-sm" id="genCopy">📋 전체 복사</button>' +
        '<button type="button" class="btn btn-sm" id="genAgain">↻ 다른 제목으로 다시 생성</button>' +
      '</div>' +
      '<div class="copy-ok" id="copyOk" aria-live="polite"></div>' +
    '</article>';

    var copyBtn = $('#genCopy', out);
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        copyText(draftToText(d)).then(function () {
          var ok = $('#copyOk', out);
          if (ok) { ok.textContent = '✓ 클립보드에 복사되었습니다'; setTimeout(function () { if (ok) ok.textContent = ''; }, 2400); }
          toast('초안이 복사되었습니다');
        });
      });
    }
    var againBtn = $('#genAgain', out);
    if (againBtn) {
      againBtn.addEventListener('click', function () {
        state.genSalt = (state.genSalt || 0) + 1;
        state.genResult = D.generateDrafts(b, { channel: state.genOpts.channel, keyword: state.genOpts.keyword, tone: state.genOpts.tone, salt: state.genSalt });
        renderGenOut(root, b);
        toast('다른 제목 후보로 다시 생성했습니다');
      });
    }
  }

  VIEWS.gen = {
    title: '글 AI 빠르게 제작',
    html: function (b) {
      var o = state.genOpts;
      var channels = [
        { id: 'blog', label: '네이버 블로그', ico: '📝' },
        { id: 'place', label: '네이버 플레이스', ico: '📍' },
        { id: 'cafe', label: '맘카페', ico: '💬' },
        { id: 'geo', label: 'GEO FAQ', ico: '🤖' }
      ];
      var tones = ['후기형', '정보형', '전문가형'];
      return viewHead('바이럴 운영 <span>/</span> 글 AI 빠르게 제작', '글 AI 빠르게 제작', '<span class="muted mono">채널 · 키워드 · 톤 선택 → 초안 즉시 생성</span>', false) +
        '<div class="gen-layout">' +
          '<section class="card gen-form">' +
            '<div class="field"><label>채널</label><div class="seg" id="genChannels" role="group" aria-label="채널 선택">' +
              channels.map(function (c) { return '<button type="button" class="seg-btn' + (o.channel === c.id ? ' active' : '') + '" data-channel="' + c.id + '"><span>' + c.ico + '</span>' + c.label + '</button>'; }).join('') +
            '</div></div>' +
            '<div class="field"><label for="genKeyword">키워드</label><select id="genKeyword">' +
              b.keywords.map(function (k) { return '<option value="' + esc(k.name) + '">' + esc(k.name) + (k.core ? ' (핵심)' : '') + '</option>'; }).join('') +
            '</select></div>' +
            '<div class="field"><label>톤</label><div class="seg" id="genTones" role="group" aria-label="톤 선택">' +
              tones.map(function (t) { return '<button type="button" class="seg-btn' + (o.tone === t ? ' active' : '') + '" data-tone="' + t + '">' + t + '</button>'; }).join('') +
            '</div></div>' +
            '<button type="button" class="btn btn-primary gen-btn" id="genBtn">✨ 초안 생성</button>' +
            '<p class="gen-note">※ 데모 모드에서는 시뮬레이션 데이터 기반 템플릿으로 초안을 만듭니다. 실제 발행 전 사실관계 · 표현을 꼭 검수하세요.</p>' +
          '</section>' +
          '<section class="card gen-out-card" aria-live="polite"><div id="genOut"></div></section>' +
        '</div>';
    },
    mount: function (root, b) {
      var o = state.genOpts;
      if (!b.keywords.some(function (k) { return k.name === o.keyword; })) o.keyword = b.keywords[0].name;
      var kwSel = $('#genKeyword', root);
      kwSel.value = o.keyword;
      kwSel.addEventListener('change', function () { o.keyword = kwSel.value; });

      $$('#genChannels .seg-btn', root).forEach(function (btn) {
        btn.addEventListener('click', function () {
          $$('#genChannels .seg-btn', root).forEach(function (x) { x.classList.remove('active'); });
          btn.classList.add('active');
          o.channel = btn.dataset.channel;
        });
      });
      $$('#genTones .seg-btn', root).forEach(function (btn) {
        btn.addEventListener('click', function () {
          $$('#genTones .seg-btn', root).forEach(function (x) { x.classList.remove('active'); });
          btn.classList.add('active');
          o.tone = btn.dataset.tone;
        });
      });

      renderGenOut(root, b);

      $('#genBtn', root).addEventListener('click', function () {
        o.keyword = kwSel.value;
        state.genSalt = (state.genSalt || 0) + 1;
        state.genResult = D.generateDrafts(b, { channel: o.channel, keyword: o.keyword, tone: o.tone, salt: state.genSalt });
        renderGenOut(root, b);
        toast('초안을 생성했습니다 · ' + state.genResult.channelLabel + ' / ' + state.genResult.tone);
        var out = $('#genOut', root);
        if (out && out.scrollIntoView && window.innerWidth < 980) {
          try { out.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* ignore */ }
        }
      });
    }
  };

  /* ---------------- queue ---------------- */
  var QUEUE_META = {
    wait: { label: '대기', pill: 'amber' },
    doing: { label: '진행 중', pill: 'sky' },
    done: { label: '완료', pill: 'mint' }
  };
  function taskStatus(brandId, task) { return state.queueStates[brandId + ':' + task.id] || task.status; }

  VIEWS.queue = {
    title: '작업 대기열',
    html: function (b) {
      var counts = { wait: 0, doing: 0, done: 0 };
      b.tasks.forEach(function (t) { counts[taskStatus(b.id, t)]++; });
      var items = b.tasks.map(function (t) {
        var st = taskStatus(b.id, t);
        var meta = QUEUE_META[st] || QUEUE_META.wait;
        var prog = st === 'done' ? 100 : (st === 'doing' ? (t.progress || 45) : 0);
        return '<article class="task-item st-' + st + '" data-id="' + t.id + '">' +
          '<div class="task-main">' +
            '<div class="task-top">' + pill(t.priority + ' 우선순위', t.priority === '높음' ? 'red' : t.priority === '보통' ? 'amber' : 'muted') +
              pill(t.channel, 'sky') + '<span class="task-due mono">마감 ' + esc(t.due) + '</span></div>' +
            '<h3>' + esc(t.title) + '</h3>' +
            '<div class="task-meta"><span class="kw-chip">#' + esc(t.keyword) + '</span>' +
              '<div class="progress sm"><i style="width:' + prog + '%"></i></div>' +
              '<span class="muted mono">' + prog + '%</span></div>' +
          '</div>' +
          '<div class="task-side"><span class="pill ' + meta.pill + '">' + meta.label + '</span>' +
            (st === 'wait' ? '<button type="button" class="btn btn-sm btn-primary" data-act="doing">▶ 시작</button>' : '') +
            (st === 'doing' ? '<button type="button" class="btn btn-sm btn-primary" data-act="done">✓ 완료</button>' : '') +
            (st === 'done' ? '<button type="button" class="btn btn-sm" data-act="doing">↺ 다시 진행</button>' : '') +
          '</div>' +
        '</article>';
      }).join('');
      return viewHead('바이럴 운영 <span>/</span> 작업 대기열', '작업 대기열', '<span class="muted mono">대기 → 진행 중 → 완료</span>', false) +
        '<div class="stat-grid stat-grid-3">' +
          '<div class="stat stat-amber"><span class="lbl">대기</span><span class="val mono">' + counts.wait + '<small>건</small></span></div>' +
          '<div class="stat stat-sky"><span class="lbl">진행 중</span><span class="val mono">' + counts.doing + '<small>건</small></span></div>' +
          '<div class="stat stat-mint"><span class="lbl">완료</span><span class="val mono">' + counts.done + '<small>건</small></span></div>' +
        '</div>' +
        '<div class="task-list">' + items + '</div>';
    },
    mount: function (root, b) {
      $$('.task-item', root).forEach(function (item) {
        var taskId = item.dataset.id;
        $$('[data-act]', item).forEach(function (btn) {
          btn.addEventListener('click', function () {
            var key = b.id + ':' + taskId;
            state.queueStates[key] = btn.dataset.act;
            saveJSON(LS_QUEUE, state.queueStates);
            toast(btn.dataset.act === 'done' ? '작업을 완료 처리했습니다 ✓' : '작업을 진행 중으로 옮겼습니다');
            renderView();
          });
        });
      });
    }
  };

  /* ---------------- sync ---------------- */
  VIEWS.sync = {
    title: '동기화',
    html: function (b) {
      var lastTimes = ['오늘 15:10', '오늘 15:10', '오늘 14:40', '오늘 12:05', '오늘 09:30', '오늘 15:02'];
      var srcs = D.SYNC_SOURCES.map(function (s, i) {
        return '<label class="sync-src"><input type="checkbox" checked data-src="' + s.id + '">' +
          '<span class="sync-ico">' + esc(s.icon) + '</span>' +
          '<span class="sync-txt"><b>' + esc(s.name) + '</b><span>' + esc(s.desc) + '</span></span>' +
          '<span class="sync-time mono">' + lastTimes[i] + '</span></label>';
      }).join('');
      return viewHead('바이럴 운영 <span>/</span> 동기화', '동기화', '<span class="muted mono">6개 데이터 소스 · 시뮬레이션 동기화</span>', false) +
        '<div class="two-col sync-layout">' +
          '<section class="card"><div class="card-top"><div><h2>데이터 소스</h2><p class="sub">동기화할 소스를 선택하세요</p></div></div>' +
            '<div class="sync-srcs">' + srcs + '</div>' +
          '</section>' +
          '<section class="card sync-run"><div class="card-top"><div><h2>동기화 실행</h2><p class="sub" id="syncStatus">마지막 동기화: 오늘 15:10 · 6개 소스</p></div></div>' +
            '<div class="sync-progress"><div class="progress"><i id="syncBar" style="width:0%"></i></div><span class="mono" id="syncPct">0%</span></div>' +
            '<button type="button" class="btn btn-primary gen-btn" id="syncBtn">🔄 동기화 시작</button>' +
            '<div class="sync-log" id="syncLog" aria-live="polite"></div>' +
          '</section>' +
        '</div>';
    },
    mount: function (root, b) {
      var btn = $('#syncBtn', root);
      var bar = $('#syncBar', root);
      var pct = $('#syncPct', root);
      var statusEl = $('#syncStatus', root);
      var logEl = $('#syncLog', root);
      var steps = [
        { p: 12, msg: '네이버 검색광고 — 키워드 ' + b.keywords.length + '개 수집 중…' },
        { p: 28, msg: '네이버 플레이스 — 순위·저장·리뷰 확인 중…' },
        { p: 45, msg: '네이버 서치어드바이저 — 스마트블록 노출 집계 중…' },
        { p: 60, msg: '구글 서치콘솔 — 노출·클릭·평균 순위 동기화 중…' },
        { p: 74, msg: '네이버 카페 — 맘카페 언급 ' + b.cafe.mentionCount + '건 분석 중…' },
        { p: 88, msg: 'AI 엔진 추천 추적 — ' + fmt(b.aiSummary.total) + '개 질의 재평가 중…' },
        { p: 100, msg: '모든 소스 동기화 완료' }
      ];
      btn.addEventListener('click', function () {
        if (state.syncRunning) return;
        state.syncRunning = true;
        btn.disabled = true;
        btn.textContent = '동기화 중…';
        logEl.innerHTML = '';
        var p = 0, si = 0;
        statusEl.textContent = '동기화를 시작했습니다…';
        state.syncTimer = setInterval(function () {
          p = Math.min(100, p + 2 + Math.random() * 4.5);
          var v = Math.round(p);
          bar.style.width = v + '%';
          pct.textContent = v + '%';
          while (si < steps.length && v >= steps[si].p) {
            var div = document.createElement('div');
            div.className = 'sync-line' + (steps[si].p === 100 ? ' done' : '');
            var now = new Date();
            div.innerHTML = '<span class="mono">' + pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds()) + '</span> ' + esc(steps[si].msg);
            logEl.appendChild(div);
            logEl.scrollTop = logEl.scrollHeight;
            si++;
          }
          if (p >= 100) {
            clearInterval(state.syncTimer);
            state.syncTimer = null;
            state.syncRunning = false;
            btn.disabled = false;
            btn.textContent = '🔄 동기화 시작';
            statusEl.textContent = '마지막 동기화: 방금 전 · 6개 소스 · ' + fmt(1200 + Math.floor(Math.random() * 200)) + '건 갱신';
            toast('동기화 완료 — 모든 소스가 최신 상태입니다');
          }
        }, 90);
      });
    }
  };

  /* ---------------- view lifecycle ---------------- */
  function teardownView() {
    if (state.torus) { state.torus.destroy(); state.torus = null; }
    if (state.globe) { state.globe.destroy(); state.globe = null; }
    if (state.chart) { state.chart.destroy(); state.chart = null; }
    if (state.syncTimer) { clearInterval(state.syncTimer); state.syncTimer = null; state.syncRunning = false; }
  }

  function renderView() {
    var b = brand();
    var v = VIEWS[state.view] || VIEWS.monitoring;
    updateSidebarActive();
    document.title = 'PULSE · ' + v.title + ' // 통합 마케팅 모니터링';
    mainEl.innerHTML = v.html(b);
    if (v.mount) v.mount(mainEl, b);
    updateDocBadge();
  }

  function viewFromHash() {
    var h = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
    return VIEWS[h] ? h : null;
  }

  function go(view) {
    if (!VIEWS[view]) return;
    closeDrawer();
    if (state.view === view) { window.scrollTo(0, 0); return; }
    if (('#/' + view) === location.hash) {
      teardownView();
      state.view = view;
      renderView();
    } else {
      location.hash = '#/' + view;
    }
    window.scrollTo(0, 0);
  }

  function setBrand(id) {
    if (!state.brands[id]) return;
    state.brandId = id;
    saveJSON(LS_BRAND, id);
    state.selectedKw = 0;
    state.torusFilter = 'all';
    state.heatSel = null;
    state.recOpen = null;
    state.docFilter = 'all';
    state.kwFilter = 'all';
    state.genResult = null;
    state.genSalt = 0;
    if (!state.brands[id].engines.some(function (e) { return e.id === state.selectedEngine; })) state.selectedEngine = 'chatgpt';
    state.genOpts.keyword = state.brands[id].keywords[0].name;
    teardownView();
    renderTopbar();
    renderTicker();
    renderView();
    toast(state.brands[id].name + ' 콘솔로 전환했습니다');
  }

  /* ---------------- drawer / modal ---------------- */
  function openDrawer() {
    sidebar.classList.add('open');
    backdrop.classList.add('show');
    menuBtn.setAttribute('aria-expanded', 'true');
    document.body.classList.add('drawer-open');
  }
  function closeDrawer() {
    if (!sidebar) return;
    sidebar.classList.remove('open');
    backdrop.classList.remove('show');
    menuBtn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('drawer-open');
  }

  function openModal() {
    modal.classList.remove('hidden');
    $('#bmErr').textContent = '';
    modalForm.reset();
    setTimeout(function () { var n = $('#bmName'); if (n) n.focus(); }, 30);
  }
  function closeModal() {
    modal.classList.add('hidden');
  }

  function submitBrandForm(e) {
    e.preventDefault();
    var name = $('#bmName').value.trim();
    var err = $('#bmErr');
    if (!name) { err.textContent = '브랜드명을 입력해 주세요.'; $('#bmName').focus(); return; }
    var profile = D.makeCustomProfile({
      name: name,
      industry: $('#bmIndustry').value,
      region: $('#bmRegion').value,
      keywords: $('#bmKeywords').value
    });
    if (!profile) { err.textContent = '브랜드명을 입력해 주세요.'; return; }

    var custom = D.loadCustomProfiles();
    var existing = custom.filter(function (p) { return p.id === profile.id; })[0];
    if (existing) {
      closeModal();
      if (state.brands[profile.id]) { setBrand(profile.id); }
      else {
        state.profiles = D.PROFILES.concat(custom);
        state.brands[profile.id] = D.buildBrand(existing);
        setBrand(profile.id);
      }
      return;
    }
    custom.push(profile);
    D.saveCustomProfiles(custom);
    state.profiles = D.PROFILES.concat(custom);
    state.brands[profile.id] = D.buildBrand(profile);
    closeModal();
    setBrand(profile.id);
    toast('"' + profile.name + '" 브랜드가 등록되었습니다');
  }

  function onDeleteBrand() {
    var p = currentProfile();
    if (!p || p.tag !== '사용자') return;
    if (!state.delArmed) {
      state.delArmed = true;
      brandDelBtn.textContent = '정말 삭제?';
      setTimeout(function () {
        state.delArmed = false;
        if (brandDelBtn) brandDelBtn.textContent = '삭제';
      }, 3200);
      return;
    }
    var custom = D.loadCustomProfiles().filter(function (x) { return x.id !== p.id; });
    D.saveCustomProfiles(custom);
    delete state.brands[p.id];
    state.profiles = D.PROFILES.concat(custom);
    state.delArmed = false;
    var prevName = p.name;
    setBrand('deswan');
    toast('"' + prevName + '" 브랜드를 삭제했습니다');
  }

  /* ---------------- init ---------------- */
  function init() {
    mainEl = $('#main');
    toastEl = $('#toast');
    sidebar = $('#sidebar');
    backdrop = $('#drawerBackdrop');
    menuBtn = $('#menuBtn');
    brandSelect = $('#brandSelect');
    brandAddBtn = $('#brandAddBtn');
    brandDelBtn = $('#brandDelBtn');
    topChips = $('#topChips');
    tickerTrack = $('#tickerTrack');
    modal = $('#modalBackdrop');
    modalForm = $('#brandForm');

    var custom = D.loadCustomProfiles();
    state.profiles = D.PROFILES.concat(custom);
    state.docStates = loadJSON(LS_DOCS, {});
    state.queueStates = loadJSON(LS_QUEUE, {});
    state.profiles.forEach(function (p) { state.brands[p.id] = D.buildBrand(p); });

    var saved = loadJSON(LS_BRAND, 'deswan');
    if (state.brands[saved]) state.brandId = saved;
    else state.brandId = 'deswan';

    var hv = viewFromHash();
    state.view = hv || 'monitoring';

    /* nav */
    $$('.nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () { go(btn.dataset.view); });
    });
    $$('.sidefoot-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.dataset.foot === 'logout') toast('데모 모드에서는 로그아웃할 수 없습니다');
        else toast('권한: 관리자 (데모 모드 · 모두 보기/편집 가능)');
      });
    });

    menuBtn.addEventListener('click', function () {
      if (sidebar.classList.contains('open')) closeDrawer(); else openDrawer();
    });
    backdrop.addEventListener('click', closeDrawer);

    brandSelect.addEventListener('change', function () {
      var v = brandSelect.value;
      if (v === '__new__') {
        brandSelect.value = state.brandId;
        openModal();
        return;
      }
      if (v !== state.brandId) setBrand(v);
    });
    brandAddBtn.addEventListener('click', openModal);
    brandDelBtn.addEventListener('click', onDeleteBrand);
    $('#bmCancel').addEventListener('click', closeModal);
    modalForm.addEventListener('submit', submitBrandForm);
    modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeDrawer(); closeModal(); }
    });

    /* delegated data-goto */
    mainEl.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-goto]') : null;
      if (t) go(t.dataset.goto);
    });

    window.addEventListener('hashchange', function () {
      var v = viewFromHash();
      if (v && v !== state.view) {
        teardownView();
        state.view = v;
        renderView();
        window.scrollTo(0, 0);
      }
    });

    renderTopbar();
    renderTicker();
    renderView();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
