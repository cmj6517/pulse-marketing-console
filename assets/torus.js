/* ==========================================================================
   PULSE // 키워드 토러스 — 실시간 회전 3D 지오데식 토러스 (순수 Canvas 2D 3D 투영)
   ========================================================================== */
(function (global) {
  'use strict';

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function PulseTorus(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onSelect = opts.onSelect || function () {};
    this.nodes = opts.nodes || [];
    this.filter = 'all';
    this.selected = opts.selected || 0;
    this.hover = -1;

    this.rx = 0.58;
    this.ry = 0.35;
    this.vx = 0;
    this.vy = 0;
    this.drag = null;

    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.time = 0;
    this.last = 0;
    this.visible = true;
    this.destroyed = false;
    this.nodePos = [];
    this._meshN = '';

    this.R = 1;
    this.r = 0.36;

    this._buildMesh(true);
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

  PulseTorus.prototype._buildMesh = function (force) {
    var w = this.w || 420;
    var NU = w < 360 ? 30 : (w < 520 ? 38 : 44);
    var NV = w < 360 ? 12 : 16;
    var key = NU + 'x' + NV;
    if (!force && this._meshN === key) return;
    this._meshN = key;
    this.NU = NU;
    this.NV = NV;
    var n = NU * NV;
    this.bx = new Float32Array(n);
    this.by = new Float32Array(n);
    this.bz = new Float32Array(n);
    this.px = new Float32Array(n);
    this.py = new Float32Array(n);
    this.pz = new Float32Array(n);
    var k = 0;
    for (var i = 0; i < NU; i++) {
      var u = (i / NU) * Math.PI * 2;
      var cu = Math.cos(u), su = Math.sin(u);
      for (var j = 0; j < NV; j++) {
        var v = (j / NV) * Math.PI * 2;
        var rad = this.R + this.r * Math.cos(v);
        this.bx[k] = rad * cu;
        this.by[k] = this.r * Math.sin(v);
        this.bz[k] = rad * su;
        k++;
      }
    }
    var eCount = NU * NV * 2;
    var ea = new Int32Array(eCount);
    var eb = new Int32Array(eCount);
    var e = 0;
    for (var i2 = 0; i2 < NU; i2++) {
      for (var j2 = 0; j2 < NV; j2++) {
        var a = i2 * NV + j2;
        var bU = ((i2 + 1) % NU) * NV + j2;
        var bV = i2 * NV + ((j2 + 1) % NV);
        ea[e] = a; eb[e] = bU; e++;
        ea[e] = a; eb[e] = bV; e++;
      }
    }
    this.ea = ea;
    this.eb = eb;
    this.eCount = eCount;
  };

  PulseTorus.prototype._resize = function () {
    var c = this.canvas;
    var w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    this._buildMesh(false);
  };

  PulseTorus.prototype._bind = function () {
    var self = this;
    var c = this.canvas;
    c.style.touchAction = 'none';
    c.style.cursor = 'grab';

    this._onDown = function (e) {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      self.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
      self.vx = 0; self.vy = 0;
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      c.style.cursor = 'grabbing';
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
          self.ry += dx * 0.0085;
          self.rx = clamp(self.rx + dy * 0.0065, -1.25, 1.25);
          self.vx = clamp(dx * 0.0085 * 30, -7, 7);
          self.vy = clamp(dy * 0.0065 * 30, -5, 5);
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
        if (hit >= 0) self.select(hit, true);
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

  PulseTorus.prototype._hitNode = function (mx, my) {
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

  PulseTorus.prototype.select = function (i, notify) {
    if (i < 0 || i >= this.nodes.length) return;
    this.selected = i;
    if (notify) this.onSelect(i);
  };

  PulseTorus.prototype.setFilter = function (f) {
    this.filter = f;
  };

  PulseTorus.prototype._match = function (node) {
    if (!node) return false;
    if (this.filter === 'up') return node.dir > 0;
    if (this.filter === 'down') return node.dir < 0;
    if (this.filter === 'core') return !!node.core;
    return true;
  };

  PulseTorus.prototype.destroy = function () {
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

  PulseTorus.prototype._loop = function (ts) {
    if (this.destroyed || !this.canvas.isConnected) return;
    this._raf = requestAnimationFrame(this._loop);
    if (!this.visible || !this.w) return;
    var t = ts / 1000;
    var dt = this.last ? Math.min(0.05, t - this.last) : 0.016;
    this.last = t;
    this.time += dt;
    if (!this.drag) {
      if (this.vx || this.vy) {
        this.ry += this.vx * dt;
        this.rx = clamp(this.rx + this.vy * dt, -1.25, 1.25);
        var decay = Math.pow(0.02, dt);
        this.vx *= decay; this.vy *= decay;
        if (Math.abs(this.vx) < 0.02) this.vx = 0;
        if (Math.abs(this.vy) < 0.02) this.vy = 0;
      }
      this.ry += dt * 0.24;
    }
    this._draw();
  };

  PulseTorus.prototype._draw = function () {
    var ctx = this.ctx;
    var w = this.w, h = this.h;
    if (!w || !h) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    var cx = w / 2, cy = h / 2;
    var minDim = Math.min(w, h);
    var f = minDim * 1.22;
    var camD = 6.2;

    var cosX = Math.cos(this.rx), sinX = Math.sin(this.rx);
    var cosY = Math.cos(this.ry), sinY = Math.sin(this.ry);

    /* center glow */
    var glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, minDim * 0.36);
    glow.addColorStop(0, 'rgba(0,229,180,0.12)');
    glow.addColorStop(0.55, 'rgba(56,189,248,0.05)');
    glow.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.36, 0, Math.PI * 2);
    ctx.fill();

    /* project vertices */
    var n = this.NU * this.NV;
    var bx = this.bx, by = this.by, bz = this.bz;
    var px = this.px, py = this.py, pz = this.pz;
    for (var i = 0; i < n; i++) {
      var x = bx[i], y = by[i], z = bz[i];
      var y1 = y * cosX - z * sinX;
      var z1 = y * sinX + z * cosX;
      var x2 = x * cosY + z1 * sinY;
      var z2 = -x * sinY + z1 * cosY;
      var s = f / (camD - z2);
      px[i] = cx + x2 * s;
      py[i] = cy + y1 * s;
      pz[i] = z2;
    }

    /* selected ring index */
    var selNode = this.nodes[this.selected];
    var selIdx = -1;
    if (selNode) {
      var selAng = (this.nodePos[this.selected] && this.nodePos[this.selected].ang !== undefined)
        ? this.nodePos[this.selected].ang
        : (-Math.PI / 2 + this.selected * 2 * Math.PI / this.nodes.length);
      selIdx = Math.round(((selAng / (Math.PI * 2)) % 1 + 1) % 1 * this.NU) % this.NU;
    }

    /* edges bucketed by depth */
    var paths = [];
    for (var b = 0; b < 6; b++) paths.push(new Path2D());
    var ea = this.ea, eb = this.eb, eCount = this.eCount;
    for (var e = 0; e < eCount; e++) {
      var a = ea[e], c = eb[e];
      var zAvg = (pz[a] + pz[c]) * 0.5;
      var d = clamp((zAvg + 1.36) / 2.72, 0, 0.999);
      var buck = (d * 6) | 0;
      paths[buck].moveTo(px[a], py[a]);
      paths[buck].lineTo(px[c], py[c]);
    }
    ctx.lineCap = 'round';
    var strokeStyles = [
      ['rgba(56,189,248,0.06)', 0.7],
      ['rgba(56,189,248,0.10)', 0.7],
      ['rgba(56,189,248,0.16)', 0.8],
      ['rgba(56,189,248,0.26)', 0.85],
      ['rgba(0,229,180,0.42)', 0.95],
      ['rgba(125,251,227,0.74)', 1.05]
    ];
    for (var b2 = 0; b2 < 6; b2++) {
      ctx.strokeStyle = strokeStyles[b2][0];
      ctx.lineWidth = strokeStyles[b2][1];
      ctx.stroke(paths[b2]);
    }

    /* vertices bucketed by depth */
    var vPaths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    for (var v = 0; v < n; v++) {
      var dv = clamp((pz[v] + 1.36) / 2.72, 0, 0.999);
      var vb = (dv * 4) | 0;
      var rv = 0.55 + dv * 1.15;
      vPaths[vb].moveTo(px[v] + rv, py[v]);
      vPaths[vb].arc(px[v], py[v], rv, 0, Math.PI * 2);
    }
    var vFills = [
      'rgba(125,211,252,0.16)',
      'rgba(125,211,252,0.30)',
      'rgba(165,243,252,0.55)',
      'rgba(225,255,250,0.92)'
    ];
    for (var vb2 = 0; vb2 < 4; vb2++) {
      ctx.fillStyle = vFills[vb2];
      ctx.fill(vPaths[vb2]);
    }

    /* highlight selected ring band */
    if (selIdx >= 0) {
      ctx.save();
      ctx.beginPath();
      for (var j = 0; j <= this.NV; j++) {
        var idx = selIdx * this.NV + (j % this.NV);
        if (j === 0) ctx.moveTo(px[idx], py[idx]);
        else ctx.lineTo(px[idx], py[idx]);
      }
      ctx.strokeStyle = 'rgba(0,229,180,0.62)';
      ctx.lineWidth = 1.4;
      ctx.shadowColor = 'rgba(0,229,180,0.8)';
      ctx.shadowBlur = 6;
      ctx.stroke();
      ctx.restore();
    }

    /* node positions on ellipse */
    var nn = this.nodes.length;
    var erx = Math.min(w * 0.425, h * 0.64), ery = h * 0.425;
    this.nodePos = [];
    for (var i3 = 0; i3 < nn; i3++) {
      var ang = -Math.PI / 2 + i3 * 2 * Math.PI / nn;
      this.nodePos.push({
        x: cx + Math.cos(ang) * erx,
        y: cy + Math.sin(ang) * ery,
        ang: ang,
        dx: Math.cos(ang),
        dy: Math.sin(ang)
      });
    }

    /* spokes + travelling pulses */
    var tNow = this.time;
    for (var i4 = 0; i4 < nn; i4++) {
      var np = this.nodePos[i4];
      var node = this.nodes[i4];
      var isSel = i4 === this.selected;
      var isHov = i4 === this.hover;
      var matched = this._match(node);
      var baseA = matched ? (isSel ? 0.95 : isHov ? 0.75 : 0.36) : 0.08;

      /* torus anchor at u = ang, v = 0 */
      var rad = this.R + this.r;
      var ax0 = rad * Math.cos(np.ang), az0 = rad * Math.sin(np.ang);
      var ay1 = -az0 * sinX, az1 = az0 * cosX;
      var ax2 = ax0 * cosY + az1 * sinY, az2 = -ax0 * sinY + az1 * cosY;
      var as = f / (camD - az2);
      var ax = cx + ax2 * as, ay = cy + ay1 * as;

      var mx = (ax + np.x) / 2, my = (ay + np.y) / 2;
      var ddx = np.x - ax, ddy = np.y - ay;
      var len = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
      var nx2 = -ddy / len, ny2 = ddx / len;
      var curve = len * 0.16;
      var cpx = mx + nx2 * curve, cpy = my + ny2 * curve;

      var grad = ctx.createLinearGradient(ax, ay, np.x, np.y);
      grad.addColorStop(0, 'rgba(0,229,180,' + (baseA * 0.85) + ')');
      grad.addColorStop(0.6, 'rgba(56,189,248,' + (baseA * 0.45) + ')');
      grad.addColorStop(1, 'rgba(56,189,248,' + (baseA * 0.08) + ')');
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(cpx, cpy, np.x, np.y);
      ctx.strokeStyle = grad;
      ctx.lineWidth = isSel ? 1.8 : 1;
      if (isSel) { ctx.shadowColor = 'rgba(0,229,180,0.8)'; ctx.shadowBlur = 8; }
      ctx.stroke();
      ctx.restore();

      /* pulse */
      if (matched) {
        var tt = ((tNow * 0.32 + i4 * 0.173) % 1 + 1) % 1;
        var it = 1 - tt;
        var ppx = it * it * ax + 2 * it * tt * cpx + tt * tt * np.x;
        var ppy = it * it * ay + 2 * it * tt * cpy + tt * tt * np.y;
        var pa = Math.sin(Math.PI * tt) * (isSel ? 1 : 0.75);
        ctx.fillStyle = 'rgba(180,255,240,' + pa + ')';
        ctx.beginPath();
        ctx.arc(ppx, ppy, isSel ? 2.4 : 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    /* nodes + labels */
    for (var i5 = 0; i5 < nn; i5++) {
      var p = this.nodePos[i5];
      var nd = this.nodes[i5];
      var sel = i5 === this.selected;
      var hov = i5 === this.hover;
      var ok = this._match(nd);
      var alpha = ok ? 1 : 0.22;

      /* node dot */
      ctx.save();
      if (sel || hov) {
        var pulseR = sel ? 8 + Math.sin(tNow * 3.2) * 1.4 : 7;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pulseR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(0,229,180,' + (alpha * (sel ? 0.95 : 0.7)) + ')';
        ctx.lineWidth = 1.4;
        ctx.shadowColor = 'rgba(0,229,180,0.9)';
        ctx.shadowBlur = sel ? 12 : 6;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, sel ? 4 : 3, 0, Math.PI * 2);
      ctx.fillStyle = sel ? '#eafffb' : (hov ? '#9ff7e6' : 'rgba(125,251,227,' + (alpha * 0.85) + ')');
      ctx.shadowColor = 'rgba(0,229,180,0.9)';
      ctx.shadowBlur = sel ? 10 : 4;
      ctx.fill();
      ctx.restore();

      /* label */
      var label = nd.name;
      if (label.length > 11) label = label.slice(0, 10) + '…';
      var fs = sel ? 12 : 11;
      ctx.font = (sel ? '700 ' : '600 ') + fs + 'px Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
      var tw = ctx.measureText(label).width;
      var dxn = p.dx, dyn = p.dy;
      var tx, ty, align;
      if (dxn > 0.25) {
        align = 'left'; tx = p.x + 9; if (tx + tw > w - 4) tx = w - 4 - tw;
      } else if (dxn < -0.25) {
        align = 'right'; tx = p.x - 9; if (tx - tw < 4) tx = 4 + tw;
      } else {
        align = 'center'; tx = clamp(p.x, tw / 2 + 4, w - tw / 2 - 4);
      }
      if (dyn < -0.35) ty = p.y - 11;
      else if (dyn > 0.35) ty = p.y + 19;
      else ty = p.y + 4;
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = sel ? 'rgba(255,255,255,' + alpha + ')' : (hov ? 'rgba(220,250,245,' + alpha + ')' : 'rgba(196,226,242,' + (alpha * 0.86) + ')');
      ctx.fillText(label, tx, ty);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  };

  global.PulseTorus = PulseTorus;
})(window);
