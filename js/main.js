/* Live animations for the Skills section, plus video handling.
   Each animation is drawn on a canvas in a 1280 x 720 coordinate space
   and loops without a visible jump. */
(function () {
  var INK = '#1d1d1f', BLUE = '#2b6cff', BG = '#f2f2f5', GREY = '#c3c3cc', LINE = '#d3d3db';
  var W = 1280, H = 720;
  var MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function rr(x, a, b, w, h, r) {
    x.beginPath();
    x.moveTo(a + r, b);
    x.arcTo(a + w, b, a + w, b + h, r);
    x.arcTo(a + w, b + h, a, b + h, r);
    x.arcTo(a, b + h, a, b, r);
    x.arcTo(a, b, a + w, b, r);
    x.closePath();
  }
  function clamp(v) { return Math.max(0, Math.min(1, v)); }
  function ease(v) { v = clamp(v); return v * v * (3 - 2 * v); }

  /* 1. Programming and data: code is typed, the result table fills in */
  var CODE = [
    ['import pandas as pd', BLUE],
    ['', INK],
    ['query = """', INK],
    ['  SELECT plan, COUNT(*) AS members,', BLUE],
    ['         SUM(amount) AS total', BLUE],
    ['  FROM   payments', BLUE],
    ['  GROUP  BY plan', BLUE],
    ['"""', INK],
    ['', INK],
    ['df = pd.read_sql(query, conn)', INK],
    ['summary = df.sort_values("total")', INK]
  ];
  var CODE_TOTAL = CODE.reduce(function (n, l) { return n + l[0].length + 1; }, 0);
  var ROWS = [[0.55, 0.35, 0.7], [0.75, 0.55, 0.4], [0.45, 0.7, 0.85], [0.65, 0.4, 0.55], [0.5, 0.6, 0.3]];

  function drawCode(x, t) {
    x.fillStyle = BG; x.fillRect(0, 0, W, H);
    var fade = t < 0.04 ? t / 0.04 : (t > 0.93 ? (1 - t) / 0.07 : 1);
    x.fillStyle = '#fff'; x.strokeStyle = LINE; x.lineWidth = 2;
    rr(x, 90, 70, 720, 580, 14); x.fill(); x.stroke();
    x.fillStyle = GREY;
    [0, 1, 2].forEach(function (i) { x.beginPath(); x.arc(122 + i * 24, 102, 6, 0, 7); x.fill(); });

    x.globalAlpha = clamp(fade);
    var typed = Math.floor(clamp(t / 0.6) * CODE_TOTAL), used = 0, cx = 120, cy = 160;
    x.font = '26px ' + MONO; x.textBaseline = 'middle';
    for (var i = 0; i < CODE.length; i++) {
      var s = CODE[i][0], n = Math.max(0, Math.min(s.length, typed - used));
      x.fillStyle = CODE[i][1];
      x.fillText(s.slice(0, n), 120, 160 + i * 40);
      if (typed >= used) { cx = 120 + x.measureText(s.slice(0, n)).width; cy = 160 + i * 40; }
      used += s.length + 1;
    }
    if (Math.floor(t * 28) % 2 === 0) { x.fillStyle = INK; x.fillRect(cx + 3, cy - 15, 3, 30); }

    /* table */
    var tx = 870, ty = 150, cw = 110, rh = 70;
    x.strokeStyle = LINE; x.lineWidth = 2;
    x.strokeRect(tx, ty, cw * 3, rh * 6);
    for (var c = 1; c < 3; c++) { x.beginPath(); x.moveTo(tx + c * cw, ty); x.lineTo(tx + c * cw, ty + rh * 6); x.stroke(); }
    for (var r = 1; r < 6; r++) { x.beginPath(); x.moveTo(tx, ty + r * rh); x.lineTo(tx + cw * 3, ty + r * rh); x.stroke(); }
    x.fillStyle = INK;
    for (c = 0; c < 3; c++) x.fillRect(tx + 16 + c * cw, ty + 29, 72, 12);
    for (r = 0; r < 5; r++) {
      var p = ease((t - 0.5 - r * 0.07) / 0.1);
      if (p <= 0) continue;
      for (c = 0; c < 3; c++) {
        x.fillStyle = c === 2 ? BLUE : GREY;
        x.fillRect(tx + 16 + c * cw, ty + (r + 1) * rh + 29, 78 * ROWS[r][c] * p, 12);
      }
    }
    x.globalAlpha = 1;
  }

  /* 2. Machine learning: signals moving through a small network */
  var LAYERS = [4, 6, 6, 3], LX = [300, 527, 753, 980];
  function nodeY(l, i) { return 345 + (i - (LAYERS[l] - 1) / 2) * 88; }
  function hash(a, b, c) { var v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); }

  function drawNN(x, t) {
    x.fillStyle = BG; x.fillRect(0, 0, W, H);
    var l, i, j;
    x.strokeStyle = GREY; x.lineWidth = 1.2;
    for (l = 0; l < 3; l++) for (i = 0; i < LAYERS[l]; i++) for (j = 0; j < LAYERS[l + 1]; j++) {
      x.beginPath(); x.moveTo(LX[l], nodeY(l, i)); x.lineTo(LX[l + 1], nodeY(l + 1, j)); x.stroke();
    }
    for (l = 0; l < 3; l++) for (i = 0; i < LAYERS[l]; i++) for (j = 0; j < LAYERS[l + 1]; j++) {
      var h = hash(l, i, j);
      if (h > 0.3) continue;
      var p = (t + hash(j, l, i)) % 1;
      x.globalAlpha = Math.sin(p * Math.PI);
      x.fillStyle = BLUE;
      x.beginPath();
      x.arc(LX[l] + (LX[l + 1] - LX[l]) * p, nodeY(l, i) + (nodeY(l + 1, j) - nodeY(l, i)) * p, 6, 0, 7);
      x.fill();
    }
    x.globalAlpha = 1;
    for (l = 0; l < 4; l++) for (i = 0; i < LAYERS[l]; i++) {
      var y = nodeY(l, i);
      x.fillStyle = '#fff'; x.strokeStyle = INK; x.lineWidth = 3;
      x.beginPath(); x.arc(LX[l], y, 19, 0, 7); x.fill(); x.stroke();
      x.globalAlpha = 0.5 + 0.5 * Math.sin(2 * Math.PI * (t - l * 0.18 + hash(l, i, 9)));
      x.fillStyle = BLUE;
      x.beginPath(); x.arc(LX[l], y, 10, 0, 7); x.fill();
      x.globalAlpha = 1;
    }
    x.fillStyle = INK; x.font = '22px ' + MONO; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('input', LX[0], 560);
    x.fillText('hidden layers', (LX[1] + LX[2]) / 2, 660);
    x.fillText('output', LX[3], 515);
    x.textAlign = 'left';
  }

  /* 3. Actuarial exams: probability as area under the normal curve */
  function pdf(z) { return Math.exp(-z * z / 2); }
  function cdf(z) {
    var s = z < 0 ? -1 : 1, a = Math.abs(z) / Math.SQRT2, k = 1 / (1 + 0.3275911 * a);
    var e = 1 - (((((1.061405429 * k - 1.453152027) * k) + 1.421413741) * k - 0.284496736) * k + 0.254829592) * k * Math.exp(-a * a);
    return 0.5 * (1 + s * e);
  }
  function drawAct(x, t) {
    x.fillStyle = BG; x.fillRect(0, 0, W, H);
    var ox = 160, oy = 570, mid = 640, sx = 135, sy = 390;
    function px(z) { return mid + z * sx; }
    function py(z) { return oy - pdf(z) * sy; }
    var z0 = 2.3 * Math.sin(2 * Math.PI * t), z;

    x.fillStyle = 'rgba(43,108,255,0.32)';
    x.beginPath(); x.moveTo(px(-3.55), oy);
    for (z = -3.55; z <= z0; z += 0.03) x.lineTo(px(z), py(z));
    x.lineTo(px(z0), py(z0)); x.lineTo(px(z0), oy); x.closePath(); x.fill();

    x.strokeStyle = BLUE; x.lineWidth = 2.5; x.setLineDash([8, 7]);
    x.beginPath(); x.moveTo(px(z0), oy); x.lineTo(px(z0), py(z0)); x.stroke(); x.setLineDash([]);

    x.strokeStyle = INK; x.lineWidth = 3.5; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(px(-3.55), py(-3.55));
    for (z = -3.55; z <= 3.56; z += 0.03) x.lineTo(px(z), py(z));
    x.stroke();
    x.beginPath(); x.moveTo(ox, 120); x.lineTo(ox, oy); x.lineTo(1130, oy); x.stroke();

    x.fillStyle = INK; x.font = '24px ' + MONO; x.textBaseline = 'middle';
    x.fillText('f(x)', ox + 18, 132);
    x.fillText('x', 1136, oy + 30);
    x.fillStyle = BLUE; x.font = '26px ' + MONO;
    x.fillText('P(X ≤ x) = ' + cdf(z0).toFixed(2), 850, 150);
  }

  var SCENES = { code: [drawCode, 10000], network: [drawNN, 6000], curve: [drawAct, 9000] };
  var items = [];

  function size(it) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = it.c.clientWidth || 640;
    it.c.width = Math.round(w * dpr);
    it.c.height = Math.round(w * 9 / 16 * dpr);
    it.x = it.c.getContext('2d');
    it.x.setTransform(it.c.width / W, 0, 0, it.c.height / H, 0, 0);
  }

  document.querySelectorAll('canvas[data-scene]').forEach(function (c) {
    var s = SCENES[c.getAttribute('data-scene')];
    if (!s) return;
    var it = { c: c, draw: s[0], dur: s[1], on: true };
    size(it); items.push(it);
  });

  if (items.length) {
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { items.forEach(function (it) { if (it.c === e.target) it.on = e.isIntersecting; }); });
      });
      items.forEach(function (it) { io.observe(it.c); });
    }
    var still = { code: 0.88, network: 0.3, curve: 0.04 };
    var frame = function (now) {
      items.forEach(function (it) {
        if (!it.on && !reduce) return;
        var t = reduce ? still[it.c.getAttribute('data-scene')] : (now % it.dur) / it.dur;
        it.draw(it.x, t);
      });
      if (!reduce) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    var timer;
    window.addEventListener('resize', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { items.forEach(size); if (reduce) frame(0); }, 150);
    });
  }

  /* Videos: play only when on screen, and not at all if motion is reduced */
  var vids = document.querySelectorAll('video[data-loop]');
  if (reduce) {
    vids.forEach(function (v) { v.removeAttribute('autoplay'); v.pause(); v.setAttribute('controls', ''); });
  } else if ('IntersectionObserver' in window) {
    var vo = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { var p = e.target.play(); if (p && p.catch) p.catch(function () {}); }
        else e.target.pause();
      });
    });
    vids.forEach(function (v) { vo.observe(v); });
  }
})();
