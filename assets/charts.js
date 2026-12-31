/* ==========================================================================
   PULSE // 차트 — 스파크라인 SVG 헬퍼 + 다중 추세 Canvas 차트
   ========================================================================== */
(function (global) {
  'use strict';

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---- SVG sparkline ---- */
  function sparkSVG(values, color, w, h, opts) {
    opts = opts || {};
    var arr = values && values.length ? values : [0, 0];
    if (arr.length < 2) arr = arr.concat(arr);
    w = w || 84; h = h || 26;
    var min = Math.min.apply(null, arr), max = Math.max.apply(null, arr);
    var invert = !!opts.invert; /* 순위 추이: 낮을수록(1위) 위로 */
    var padX = 2, padY = 3;
    var pts = arr.map(function (v, i) {
      var x = padX + (i / (arr.length - 1)) * (w - padX * 2);
      var t = max === min ? 0.5 : (v - min) / (max - min);
      if (invert) t = 1 - t;
      var y = h - padY - t * (h - padY * 2);
      return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    });
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join(' ');
    var area = d + ' L' + pts[pts.length - 1][0] + ' ' + h + ' L' + pts[0][0] + ' ' + h + ' Z';
    var last = pts[pts.length - 1];
    var stroke = color || '#00e5b4';
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" aria-hidden="true">' +
      '<path d="' + area + '" fill="' + stroke + '" fill-opacity="0.12"/>' +
      '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="2" fill="' + stroke + '"/>' +
      '</svg>';
  }

  /* ---- multi series trend chart ---- */
  function PulseChart(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.days = opts.days || [];
    this.series = opts.series || [];
    this.visibleKeys = {};
    for (var i = 0; i < this.series.length; i++) this.visibleKeys[this.series[i].key] = true;
    this.hoverIndex = -1;
    this.w = 0; this.h = 0; this.dpr = 1;
    this.pad = { l: 42, r: 14, t: 16, b: 26 };
    this.destroyed = false;

    var self = this;
    this._resize = function () { self._measure(); self.draw(); };
    this._ro = new ResizeObserver(this._resize);
    this._ro.observe(canvas);
    this._measure();

    this._onMove = function (e) {
      var rect = canvas.getBoundingClientRect();
      var x = e.clientX - rect.left;
      var plotW = self.w - self.pad.l - self.pad.r;
      var n = self.days.length;
      if (n < 2) return;
      var idx = Math.round((x - self.pad.l) / plotW * (n - 1));
      idx = clamp(idx, 0, n - 1);
      if (x < self.pad.l - 12 || x > self.w - self.pad.r + 12) idx = -1;
      if (idx !== self.hoverIndex) {
        self.hoverIndex = idx;
        self.draw();
        if (opts.onHover) opts.onHover(idx);
      }
    };
    this._onLeave = function () {
      if (self.hoverIndex !== -1) {
        self.hoverIndex = -1;
        self.draw();
        if (opts.onHover) opts.onHover(-1);
      }
    };
    canvas.addEventListener('pointermove', this._onMove);
    canvas.addEventListener('pointerleave', this._onLeave);
    canvas.style.touchAction = 'pan-y';
  }

  PulseChart.prototype._measure = function () {
    var c = this.canvas;
    var w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    this.w = w; this.h = h; this.dpr = dpr;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  };

  PulseChart.prototype.setVisible = function (key, on) {
    this.visibleKeys[key] = !!on;
    this.draw();
  };

  PulseChart.prototype.destroy = function () {
    this.destroyed = true;
    if (this._ro) this._ro.disconnect();
    this.canvas.removeEventListener('pointermove', this._onMove);
    this.canvas.removeEventListener('pointerleave', this._onLeave);
  };

  PulseChart.prototype.draw = function () {
    if (this.destroyed) return;
    var ctx = this.ctx;
    var w = this.w, h = this.h;
    if (!w || !h) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    var pad = this.pad;
    var plotW = w - pad.l - pad.r;
    var plotH = h - pad.t - pad.b;
    var n = this.days.length;
    if (n < 2 || plotW <= 0 || plotH <= 0) return;

    var vis = this.series.filter(function (s) { return this.visibleKeys[s.key]; }, this);
    if (!vis.length) vis = this.series.slice(0, 1);

    var maxV = 0;
    vis.forEach(function (s) {
      for (var i = 0; i < s.values.length; i++) if (s.values[i] > maxV) maxV = s.values[i];
    });
    maxV = maxV || 1;
    var mag = Math.pow(10, Math.floor(Math.log(maxV) / Math.LN10));
    var stepCandidates = [1, 2, 2.5, 5, 10];
    var niceMax = mag * 10;
    for (var ci = 0; ci < stepCandidates.length; ci++) {
      if (maxV <= mag * stepCandidates[ci]) { niceMax = mag * stepCandidates[ci]; break; }
    }
    if (niceMax < maxV) niceMax = mag * 10;

    function yOf(v) { return pad.t + plotH - (v / niceMax) * plotH; }
    function xOf(i) { return pad.l + (i / (n - 1)) * plotW; }

    /* grid + y labels */
    ctx.font = '10px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (var g = 0; g <= 4; g++) {
      var gv = niceMax * (g / 4);
      var gy = yOf(gv);
      ctx.strokeStyle = g === 0 ? 'rgba(56,189,248,0.22)' : 'rgba(56,189,248,0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.l, gy + 0.5);
      ctx.lineTo(w - pad.r, gy + 0.5);
      ctx.stroke();
      var lbl = gv >= 1000 ? (gv / 1000).toFixed(gv % 1000 === 0 ? 0 : 1) + 'k' : String(Math.round(gv));
      ctx.fillStyle = 'rgba(148,180,204,0.72)';
      ctx.fillText(lbl, pad.l - 7, gy);
    }

    /* x labels */
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    var tickEvery = 6;
    for (var xi = 0; xi < n; xi += tickEvery) {
      ctx.fillStyle = 'rgba(148,180,204,0.6)';
      ctx.fillText(this.days[xi], xOf(xi), h - pad.b + 7);
    }
    ctx.fillStyle = 'rgba(148,180,204,0.6)';
    ctx.fillText(this.days[n - 1], xOf(n - 1) - 6, h - pad.b + 7);

    /* series areas + lines */
    vis.forEach(function (s) {
      var vals = s.values;
      var grad = ctx.createLinearGradient(0, pad.t, 0, pad.t + plotH);
      grad.addColorStop(0, s.color + '3d');
      grad.addColorStop(1, s.color + '00');
      ctx.beginPath();
      for (var i = 0; i < n; i++) {
        var x = xOf(i), y = yOf(vals[i]);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.lineTo(xOf(n - 1), pad.t + plotH);
      ctx.lineTo(xOf(0), pad.t + plotH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      for (var j = 0; j < n; j++) {
        var x2 = xOf(j), y2 = yOf(vals[j]);
        if (j === 0) ctx.moveTo(x2, y2); else ctx.lineTo(x2, y2);
      }
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1.9;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 6;
      ctx.stroke();
      ctx.shadowBlur = 0;
    });

    /* hover guide + dots */
    if (this.hoverIndex >= 0 && this.hoverIndex < n) {
      var hx = xOf(this.hoverIndex);
      ctx.strokeStyle = 'rgba(160,220,245,0.35)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(hx, pad.t);
      ctx.lineTo(hx, pad.t + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
      vis.forEach(function (s) {
        var hy = yOf(s.values[this.hoverIndex]);
        ctx.beginPath();
        ctx.arc(hx, hy, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = '#07111f';
        ctx.fill();
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2;
        ctx.stroke();
      }, this);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  };

  global.PulseCharts = {
    sparkSVG: sparkSVG,
    PulseChart: PulseChart
  };
})(window);
