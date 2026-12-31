/* ==========================================================================
   PULSE // AI 추천 지도 — 실시간 회전 3D 와이어프레임 지구본 + 엔진 아크 네트워크
   ========================================================================== */
(function (global) {
  'use strict';

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function PulseGlobe(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engines = opts.engines || [];
    this.onSelect = opts.onSelect || function () {};
    this.selected = opts.selected || (this.engines[0] && this.engines[0].id) || 'chatgpt';
    this.hover = -1;

    this.yaw = -1.25;
    this.tilt = -0.34;
    this.vx = 0;
    this.vy = 0;
    this.drag = null;

    this.w = 0; this.h = 0; this.dpr = 1;
    this.time = 0; this.last = 0;
    this.visible = true;
    this.destroyed = false;
    this.nodePos = [];

    this.HUB = { lat: 37.5, lon: 127.0 };

    this._buildLand();
    this._bind();
    this._resize();

    var self = this;
    this._ro = new ResizeObserver(function () { self._resize(); });
    this._ro.observe(canvas);
    if ('IntersectionObserver' in window) {
      this._io = new IntersectionObserver(function (entries) {
        self.visible = entries[0].isIntersecting;
      }, { threshold: 0.01 });
      this._io.observe(canvas);
    }

    this._loop = this._loop.bind(this);
    this._raf = requestAnimationFrame(this._loop);
  }

  PulseGlobe.prototype._toXYZ = function (latDeg, lonDeg) {
    var lat = latDeg * Math.PI / 180;
    var lon = lonDeg * Math.PI / 180;
    var cl = Math.cos(lat);
    return [cl * Math.sin(lon), Math.sin(lat), cl * Math.cos(lon)];
  };

  PulseGlobe.prototype._buildLand = function () {
    var rng = global.PulseData ? global.PulseData.mulberry32(20261231) : (function () {
      var a = 1234567;
      return function () { a = (a * 16807) % 2147483647; return a / 2147483647; };
    })();
    function gauss() {
      var u = 1 - rng(), v = rng();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
    /* [centerLat, centerLon, spreadLat, spreadLon, count] */
    var clusters = [
      [48, -100, 11, 24, 42], [32, -95, 6, 9, 20], [60, -115, 6, 14, 18], [22, -102, 4, 6, 10],
      [-12, -60, 10, 10, 34], [-30, -65, 6, 5, 16],
      [50, 14, 6, 18, 42], [58, 32, 4, 12, 16],
      [6, 20, 15, 15, 50], [-18, 26, 7, 8, 16],
      [50, 95, 10, 30, 62], [32, 112, 7, 11, 24], [62, 110, 7, 34, 26],
      [21, 78, 5, 6, 20],
      [2, 112, 7, 11, 22],
      [-25, 133, 6, 11, 26],
      [71, -42, 5, 10, 14]
    ];
    var xs = [], ys = [], zs = [];
    for (var c = 0; c < clusters.length; c++) {
      var cl = clusters[c];
      for (var i = 0; i < cl[4]; i++) {
        var lat = cl[0] + gauss() * cl[2];
        var lon = cl[1] + gauss() * cl[3];
        if (lat > 82 || lat < -82) continue;
        if (rng() < 0.12) continue;
        var p = this._toXYZ(lat, lon);
        xs.push(p[0]); ys.push(p[1]); zs.push(p[2]);
      }
    }
    this.landX = new Float32Array(xs);
    this.landY = new Float32Array(ys);
    this.landZ = new Float32Array(zs);
    this.landN = xs.length;
    this.hubXYZ = this._toXYZ(this.HUB.lat, this.HUB.lon);
  };

  PulseGlobe.prototype._resize = function () {
    var c = this.canvas;
    var w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  };

  PulseGlobe.prototype._bind = function () {
    var self = this;
    var c = this.canvas;
    c.style.touchAction = 'none';
    c.style.cursor = 'grab';

    this._onDown = function (e) {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      self.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
      self.vx = 0; self.vy = 0;
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      e.preventDefault();
    };
    this._onMove = function (e) {
      var rect = c.getBoundingClientRect();
      var mx = e.clientX - rect.left, my = e.clientY - rect.top;
      if (self.drag && e.pointerId === self.drag.id) {
        var dx = e.clientX - self.drag.x;
        var dy = e.clientY - self.drag.y;
        self.drag.x = e.clientX; self.drag.y = e.clientY;
        self.drag.moved += Math.abs(dx) + Math.abs(dy);
        if (self.drag.moved > 3) {
          self.yaw += dx * 0.0075;
          self.tilt = clamp(self.tilt + dy * 0.005, -1.05, 0.55);
          self.vx = clamp(dx * 0.0075 * 30, -6, 6);
          self.vy = clamp(dy * 0.005 * 30, -4, 4);
          c.style.cursor = 'grabbing';
        }
        return;
      }
      var hit = self._hitNode(mx, my);
      if (hit !== self.hover) {
        self.hover = hit;
        c.style.cursor = hit >= 0 ? 'pointer' : 'grab';
      }
    };
    this._onUp = function (e) {
      if (!self.drag || e.pointerId !== self.drag.id) return;
      var moved = self.drag.moved;
      self.drag = null;
      try { c.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      c.style.cursor = 'grab';
      if (moved < 7) {
        var rect = c.getBoundingClientRect();
        var hit = self._hitNode(e.clientX - rect.left, e.clientY - rect.top);
        if (hit >= 0) self.select(self.engines[hit].id, true);
      }
    };
    this._onLeave = function () {
      if (!self.drag) { self.hover = -1; c.style.cursor = 'grab'; }
    };

    c.addEventListener('pointerdown', this._onDown);
    c.addEventListener('pointermove', this._onMove);
    c.addEventListener('pointerup', this._onUp);
    c.addEventListener('pointercancel', this._onUp);
    c.addEventListener('pointerleave', this._onLeave);
  };

  PulseGlobe.prototype._hitNode = function (mx, my) {
    var best = -1, bestD = 24 * 24;
    for (var i = 0; i < this.nodePos.length; i++) {
      var p = this.nodePos[i];
      if (!p) continue;
      var dx = mx - p.x, dy = my - p.y;
      var d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  };

  PulseGlobe.prototype.select = function (id, notify) {
    this.selected = id;
    if (notify) {
      var eng = null;
      for (var i = 0; i < this.engines.length; i++) if (this.engines[i].id === id) eng = this.engines[i];
      this.onSelect(eng, id);
    }
  };

  PulseGlobe.prototype.destroy = function () {
    this.destroyed = true;
    cancelAnimationFrame(this._raf);
    if (this._ro) this._ro.disconnect();
    if (this._io) this._io.disconnect();
    var c = this.canvas;
    c.removeEventListener('pointerdown', this._onDown);
    c.removeEventListener('pointermove', this._onMove);
    c.removeEventListener('pointerup', this._onUp);
    c.removeEventListener('pointercancel', this._onUp);
    c.removeEventListener('pointerleave', this._onLeave);
  };

  PulseGlobe.prototype._loop = function (ts) {
    if (this.destroyed || !this.canvas.isConnected) return;
    this._raf = requestAnimationFrame(this._loop);
    if (!this.visible || !this.w) return;
    var t = ts / 1000;
    var dt = this.last ? Math.min(0.05, t - this.last) : 0.016;
    this.last = t;
    this.time += dt;
    if (!this.drag) {
      if (this.vx || this.vy) {
        this.yaw += this.vx * dt;
        this.tilt = clamp(this.tilt + this.vy * dt, -1.05, 0.55);
        var decay = Math.pow(0.02, dt);
        this.vx *= decay; this.vy *= decay;
        if (Math.abs(this.vx) < 0.02) this.vx = 0;
        if (Math.abs(this.vy) < 0.02) this.vy = 0;
      }
      this.yaw += dt * 0.16;
    }
    this._draw();
  };

  PulseGlobe.prototype._draw = function () {
    var ctx = this.ctx;
    var w = this.w, h = this.h;
    if (!w || !h) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    var cx = w / 2, cy = h / 2;
    var minDim = Math.min(w, h);
    var camD = 5;
    var f = camD * minDim * 0.325;

    var cosY = Math.cos(this.yaw), sinY = Math.sin(this.yaw);
    var cosT = Math.cos(this.tilt), sinT = Math.sin(this.tilt);

    var self = this;
    function proj(x, y, z) {
      var x1 = x * cosY + z * sinY;
      var z1 = -x * sinY + z * cosY;
      var y2 = y * cosT - z1 * sinT;
      var z2 = y * sinT + z1 * cosT;
      var s = f / (camD - z2);
      return [cx + x1 * s, cy - y2 * s, z2];
    }

    /* outer halo */
    var halo = ctx.createRadialGradient(cx, cy, minDim * 0.05, cx, cy, minDim * 0.42);
    halo.addColorStop(0, 'rgba(56,189,248,0.10)');
    halo.addColorStop(0.6, 'rgba(56,189,248,0.035)');
    halo.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.42, 0, Math.PI * 2);
    ctx.fill();

    /* orbit ellipse connecting engine nodes */
    var nrx = Math.min(w * 0.40, h * 0.74), nry = h * 0.385;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, nrx, nry, 0, 0, Math.PI * 2);
    ctx.setLineDash([3, 6]);
    ctx.strokeStyle = 'rgba(56,189,248,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    /* globe wireframe — lat/lon lines bucketed by depth */
    var paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    function addSeg(p1, p2) {
      var zm = (p1[2] + p2[2]) * 0.5;
      var d = clamp((zm + 1) / 2, 0, 0.999);
      var b = (d * 4) | 0;
      paths[b].moveTo(p1[0], p1[1]);
      paths[b].lineTo(p2[0], p2[1]);
    }
    var lats = [-60, -30, 0, 30, 60];
    for (var li = 0; li < lats.length; li++) {
      var lat = lats[li] * Math.PI / 180;
      var cl = Math.cos(lat), sl = Math.sin(lat);
      var prev = null;
      for (var k = 0; k <= 48; k++) {
        var lon = (k / 48) * Math.PI * 2;
        var p = proj(cl * Math.sin(lon), sl, cl * Math.cos(lon));
        if (prev) addSeg(prev, p);
        prev = p;
      }
    }
    for (var lonDeg = 0; lonDeg < 360; lonDeg += 30) {
      var lo = lonDeg * Math.PI / 180;
      var slo = Math.sin(lo), clo = Math.cos(lo);
      var prev2 = null;
      for (var la = -80; la <= 80; la += 10) {
        var rr = la * Math.PI / 180;
        var c2 = Math.cos(rr);
        var p2 = proj(c2 * slo, Math.sin(rr), c2 * clo);
        if (prev2) addSeg(prev2, p2);
        prev2 = p2;
      }
    }
    var lineStyles = [
      ['rgba(56,189,248,0.05)', 0.6],
      ['rgba(56,189,248,0.11)', 0.65],
      ['rgba(56,189,248,0.24)', 0.75],
      ['rgba(0,229,180,0.48)', 0.85]
    ];
    for (var b = 0; b < 4; b++) {
      ctx.strokeStyle = lineStyles[b][0];
      ctx.lineWidth = lineStyles[b][1];
      ctx.stroke(paths[b]);
    }

    /* land dots */
    var dotPaths = [new Path2D(), new Path2D(), new Path2D()];
    var lx = this.landX, ly = this.landY, lz = this.landZ;
    for (var di = 0; di < this.landN; di++) {
      var x1 = lx[di] * cosY + lz[di] * sinY;
      var z1 = -lx[di] * sinY + lz[di] * cosY;
      var y2 = ly[di] * cosT - z1 * sinT;
      var z2 = ly[di] * sinT + z1 * cosT;
      var s = f / (camD - z2);
      var dx = cx + x1 * s, dy = cy - y2 * s;
      var db = z2 < -0.05 ? 0 : (z2 < 0.5 ? 1 : 2);
      var sz = db === 2 ? 1.5 : 1.1;
      dotPaths[db].rect(dx - sz / 2, dy - sz / 2, sz, sz);
    }
    var dotFills = ['rgba(56,189,248,0.12)', 'rgba(125,211,252,0.34)', 'rgba(125,251,227,0.78)'];
    for (var db2 = 0; db2 < 3; db2++) {
      ctx.fillStyle = dotFills[db2];
      ctx.fill(dotPaths[db2]);
    }

    /* hub on globe */
    var hub = proj(this.hubXYZ[0], this.hubXYZ[1], this.hubXYZ[2]);
    var hubVisible = hub[2] > -0.15;
    var hubA = clamp((hub[2] + 0.25) / 0.6, 0, 1);
    if (hubVisible) {
      var pr = 7 + Math.sin(this.time * 3) * 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(hub[0], hub[1], pr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0,229,180,' + (0.75 * hubA) + ')';
      ctx.lineWidth = 1.3;
      ctx.shadowColor = 'rgba(0,229,180,0.9)';
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hub[0], hub[1], 3.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(235,255,250,' + hubA + ')';
      ctx.fill();
      ctx.restore();
    }

    /* engine nodes (2D satellites) */
    var engines = this.engines;
    var ne = engines.length;
    this.nodePos = [];
    var startAng = -Math.PI * 0.3; /* -54° */
    for (var ei = 0; ei < ne; ei++) {
      var ang = startAng + ei * (Math.PI * 2 / ne);
      this.nodePos.push({
        x: cx + Math.cos(ang) * nrx,
        y: cy + Math.sin(ang) * nry,
        ang: ang,
        dx: Math.cos(ang),
        dy: Math.sin(ang)
      });
    }

    /* arcs from hub -> engine nodes */
    for (var ai = 0; ai < ne; ai++) {
      var eng = engines[ai];
      var np = this.nodePos[ai];
      var sel = eng.id === this.selected;
      var hov = ai === this.hover;
      var a = (sel ? 1 : hov ? 0.8 : 0.34) * (0.42 + 0.58 * hubA);

      var hx = hub[0], hy = hub[1];
      var mx = (hx + np.x) / 2, my = (hy + np.y) / 2;
      var ddx = np.x - hx, ddy = np.y - hy;
      var len = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
      var bend = len * 0.24;
      var cpx = mx, cpy = my - bend;
      /* side adjust for left/right nodes so arcs don't overlap globe center */
      if (np.dy > 0.5) cpy = my + bend * 0.25;

      var grad = ctx.createLinearGradient(hx, hy, np.x, np.y);
      grad.addColorStop(0, hexA(eng.color, 0.95 * a));
      grad.addColorStop(0.55, hexA(eng.color, 0.6 * a));
      grad.addColorStop(1, hexA(eng.color, 0.12 * a));
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.quadraticCurveTo(cpx, cpy, np.x, np.y);
      ctx.strokeStyle = grad;
      ctx.lineWidth = sel ? 2.2 : 1.2;
      if (sel) { ctx.shadowColor = hexA(eng.color, 0.9); ctx.shadowBlur = 10; }
      ctx.stroke();
      ctx.restore();

      /* travelling pulse */
      var tt = ((this.time * 0.42 + ai * 0.19) % 1 + 1) % 1;
      var it = 1 - tt;
      var px = it * it * hx + 2 * it * tt * cpx + tt * tt * np.x;
      var py = it * it * hy + 2 * it * tt * cpy + tt * tt * np.y;
      var pa = Math.sin(Math.PI * tt) * (sel ? 1 : 0.65) * (0.45 + 0.55 * hubA);
      ctx.fillStyle = hexA(eng.color, pa);
      ctx.beginPath();
      ctx.arc(px, py, sel ? 2.6 : 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    /* engine nodes + labels */
    for (var ni = 0; ni < ne; ni++) {
      var e2 = engines[ni];
      var p3 = this.nodePos[ni];
      var selected = e2.id === this.selected;
      var hovered = ni === this.hover;
      var ta = selected ? 1 : hovered ? 0.9 : 0.55;

      ctx.save();
      if (selected || hovered) {
        ctx.beginPath();
        ctx.arc(p3.x, p3.y, selected ? 12 + Math.sin(this.time * 3) * 1.2 : 11, 0, Math.PI * 2);
        ctx.strokeStyle = hexA(e2.color, selected ? 0.95 : 0.6);
        ctx.lineWidth = 1.5;
        ctx.shadowColor = hexA(e2.color, 0.9);
        ctx.shadowBlur = 12;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(p3.x, p3.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(6,15,28,0.95)';
      ctx.fill();
      ctx.strokeStyle = hexA(e2.color, ta);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p3.x, p3.y, 2.1, 0, Math.PI * 2);
      ctx.fillStyle = hexA(e2.color, ta);
      ctx.shadowColor = hexA(e2.color, 0.9);
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.restore();

      /* labels */
      var nameStr = e2.name;
      var rateStr = e2.rate.toFixed(1) + '%';
      ctx.font = (selected ? '700 ' : '600 ') + '11px Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
      var nw = ctx.measureText(nameStr).width;
      var lxText, lyText, align;
      if (Math.abs(p3.dy) < 0.5) {
        if (p3.dx > 0) { align = 'right'; lxText = p3.x - 15; }
        else { align = 'left'; lxText = p3.x + 15; }
        lyText = p3.y + 3;
      } else {
        align = 'center';
        lxText = clamp(p3.x, nw / 2 + 4, w - nw / 2 - 4);
        lyText = p3.dy > 0 ? p3.y + 16 : p3.y - 18;
      }
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = selected ? '#ffffff' : 'rgba(206,232,247,' + (0.55 + 0.35 * (hovered ? 1 : 0.5)) + ')';
      ctx.fillText(nameStr, lxText, lyText);

      ctx.font = '600 10px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = hexA(e2.color, selected ? 1 : 0.72);
      if (Math.abs(p3.dy) < 0.5) {
        ctx.fillText(rateStr, lxText, lyText + 13);
      } else {
        ctx.fillText(rateStr, lxText, lyText + (p3.dy > 0 ? 11.5 : -13));
      }
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  };

  function hexA(hex, a) {
    if (!hex) return 'rgba(0,229,180,' + a + ')';
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + clamp(a, 0, 1) + ')';
  }

  global.PulseGlobe = PulseGlobe;
  global.PulseHexA = hexA;
})(window);
