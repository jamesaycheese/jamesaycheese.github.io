/* Small bar chart drawn as SVG, no libraries.
   Usage: barChart('element-id', { bars: [{label, value, kind}], max, mean, chance, yLabel })
   kind: 'fold' (blue) or 'final' (dark). To chart another project, copy the call
   on the project page and change the numbers. */
function barChart(id, cfg) {
  var el = document.getElementById(id);
  if (!el) return;
  var W = 760, H = 400, L = 64, R = 20, T = 20, B = 56;
  var plotW = W - L - R, plotH = H - T - B, max = cfg.max;
  var BLUE = '#2b6cff', LIGHT = '#9db9ff', INK = '#1d1d1f', MUTED = '#5f5f69', LINE = '#d3d3db';
  function y(v) { return T + plotH - (v / max) * plotH; }
  var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + cfg.title + '">';

  for (var g = 0; g <= max + 1e-9; g += cfg.step) {
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(g) + '" y2="' + y(g) + '" stroke="' + LINE + '" stroke-width="1"/>';
    s += '<text x="' + (L - 10) + '" y="' + (y(g) + 4) + '" text-anchor="end" font-size="13" fill="' + MUTED + '">' + g.toFixed(1) + '</text>';
  }

  var n = cfg.bars.length, slot = plotW / (Math.max(n, 3) + 0.5), bw = Math.min(72, slot * 0.66), foldEnd = L;
  cfg.bars.forEach(function (b, i) {
    var vals = b.values || [{ v: b.value }];
    var off = b.kind === 'final' ? slot * 0.5 : 0;
    var cx = L + slot * (i + 0.5) + off, sw = bw / vals.length;
    if (b.kind !== 'final') foldEnd = cx + bw / 2 + 10;
    vals.forEach(function (o, j) {
      var x = cx - bw / 2 + j * sw, top = y(o.v), fill = b.kind === 'final' ? INK : (o.light ? LIGHT : BLUE);
      s += '<rect x="' + x + '" y="' + top + '" width="' + (sw - (vals.length > 1 ? 2 : 0)) + '" height="' + (T + plotH - top) + '" fill="' + fill + '"><title>' + b.label + (o.name ? ', ' + o.name : '') + ': ' + o.v + '</title></rect>';
      if (vals.length > 1) s += '<text x="' + (x + sw / 2 - 1) + '" y="' + (top - 7) + '" text-anchor="middle" font-size="12" font-weight="600" fill="' + INK + '">' + o.v.toFixed(3).slice(1) + '</text>';
      else s += '<text x="' + cx + '" y="' + (top + 38) + '" text-anchor="middle" font-size="14" font-weight="600" fill="#fff">' + o.v.toFixed(3) + '</text>';
    });
    s += '<text x="' + cx + '" y="' + (H - B + 24) + '" text-anchor="middle" font-size="13" fill="' + INK + '">' + b.label + '</text>';
  });

  if (cfg.mean) s += '<line x1="' + L + '" x2="' + foldEnd + '" y1="' + y(cfg.mean) + '" y2="' + y(cfg.mean) + '" stroke="' + INK + '" stroke-width="1.5"/>';
  if (cfg.chance) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(cfg.chance) + '" y2="' + y(cfg.chance) + '" stroke="' + INK + '" stroke-width="2" stroke-dasharray="7 6"/>';
  s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (T + plotH) + '" y2="' + (T + plotH) + '" stroke="' + INK + '" stroke-width="1.5"/>';
  s += '</svg>';
  el.innerHTML = s;
}

/* Line chart. cfg: { title, xMax, xMin, yMin, yMax, yStep, yDec, xTicks: [[value, label]],
   xLabel, vlines: [{x, label}], series: [{color, width, opacity, dots, points: [[x, y]]}] } */
function lineChart(id, cfg) {
  var el = document.getElementById(id);
  if (!el) return;
  var W = 760, H = cfg.height || 360, L = 64, R = 24, T = 24, B = 56;
  var pw = W - L - R, ph = H - T - B, x0 = cfg.xMin || 0, x1 = cfg.xMax, y0 = cfg.yMin || 0, y1 = cfg.yMax;
  var INK = '#1d1d1f', MUTED = '#5f5f69', LINE = '#d3d3db';
  function X(v) { return L + (v - x0) / (x1 - x0) * pw; }
  function Y(v) { return T + ph - (v - y0) / (y1 - y0) * ph; }
  var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + cfg.title + '">';
  for (var g = y0; g <= y1 + 1e-9; g += cfg.yStep) {
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(g) + '" y2="' + Y(g) + '" stroke="' + LINE + '"/>';
    s += '<text x="' + (L - 10) + '" y="' + (Y(g) + 4) + '" text-anchor="end" font-size="13" fill="' + MUTED + '">' + (cfg.yFmt ? cfg.yFmt(g) : g.toFixed(cfg.yDec == null ? 1 : cfg.yDec)) + '</text>';
  }
  (cfg.vlines || []).forEach(function (v) {
    s += '<line x1="' + X(v.x) + '" x2="' + X(v.x) + '" y1="' + T + '" y2="' + (T + ph) + '" stroke="' + INK + '" stroke-dasharray="5 5"/>';
    s += '<text x="' + (X(v.x) + 8) + '" y="' + (T + 14) + '" font-size="13" fill="' + INK + '">' + v.label + '</text>';
  });
  (cfg.xTicks || []).forEach(function (t) {
    s += '<line x1="' + X(t[0]) + '" x2="' + X(t[0]) + '" y1="' + (T + ph) + '" y2="' + (T + ph + 6) + '" stroke="' + INK + '"/>';
    s += '<text x="' + X(t[0]) + '" y="' + (T + ph + 24) + '" text-anchor="middle" font-size="13" fill="' + INK + '">' + t[1] + '</text>';
  });
  cfg.series.forEach(function (se) {
    var pts = se.points.map(function (p) { return X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1); }).join(' ');
    s += '<polyline points="' + pts + '" fill="none" stroke="' + se.color + '" stroke-width="' + (se.width || 2) + '" stroke-opacity="' + (se.opacity || 1) + '" stroke-linejoin="round" stroke-linecap="round"/>';
    if (se.dots) se.points.forEach(function (p) {
      s += '<circle cx="' + X(p[0]) + '" cy="' + Y(p[1]) + '" r="5" fill="' + se.color + '"><title>' + p[1] + '</title></circle>';
    });
  });
  s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (T + ph) + '" y2="' + (T + ph) + '" stroke="' + INK + '" stroke-width="1.5"/>';
  if (cfg.xLabel) s += '<text x="' + (L + pw / 2) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="13" fill="' + MUTED + '">' + cfg.xLabel + '</text>';
  el.innerHTML = s + '</svg>';
}

/* Horizontal bars with a low-to-high range marker.
   cfg: { title, max, rows: [{label, value, lo, hi}] } */
function hbarChart(id, cfg) {
  var el = document.getElementById(id);
  if (!el) return;
  var W = 760, RH = 28, L = 190, R = 60, T = 8, B = 34, n = cfg.rows.length, H = T + n * RH + B, pw = W - L - R;
  var BLUE = '#2b6cff', INK = '#1d1d1f', MUTED = '#5f5f69', LINE = '#d3d3db';
  function X(v) { return L + v / cfg.max * pw; }
  var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + cfg.title + '">';
  for (var g = 0; g <= cfg.max + 1e-9; g += 0.25) {
    s += '<line x1="' + X(g) + '" x2="' + X(g) + '" y1="' + T + '" y2="' + (T + n * RH) + '" stroke="' + LINE + '"/>';
    s += '<text x="' + X(g) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="13" fill="' + MUTED + '">' + g.toFixed(2) + '</text>';
  }
  cfg.rows.forEach(function (r, i) {
    var y = T + i * RH, mid = y + RH / 2;
    s += '<text x="' + (L - 10) + '" y="' + (mid + 4) + '" text-anchor="end" font-size="13" fill="' + INK + '">' + r.label + '</text>';
    s += '<rect x="' + L + '" y="' + (y + 6) + '" width="' + (X(r.value) - L) + '" height="' + (RH - 12) + '" fill="' + BLUE + '"><title>' + r.label + ': ' + r.value + '</title></rect>';
    s += '<line x1="' + X(r.lo) + '" x2="' + X(r.hi) + '" y1="' + mid + '" y2="' + mid + '" stroke="' + INK + '" stroke-width="2"/>';
    s += '<line x1="' + X(r.lo) + '" x2="' + X(r.lo) + '" y1="' + (mid - 5) + '" y2="' + (mid + 5) + '" stroke="' + INK + '" stroke-width="2"/>';
    s += '<line x1="' + X(r.hi) + '" x2="' + X(r.hi) + '" y1="' + (mid - 5) + '" y2="' + (mid + 5) + '" stroke="' + INK + '" stroke-width="2"/>';
    s += '<text x="' + (W - R + 12) + '" y="' + (mid + 4) + '" font-size="13" font-weight="600" fill="' + INK + '">' + r.value.toFixed(2) + '</text>';
  });
  s += '<line x1="' + L + '" x2="' + L + '" y1="' + T + '" y2="' + (T + n * RH) + '" stroke="' + INK + '" stroke-width="1.5"/>';
  el.innerHTML = s + '</svg>';
}

/* Stacked area chart for shares that add up to 1.
   cfg: { title, height, xTicks: [[index, label]], layers: [{name, color, values: [..]}] } */
function stackedArea(id, cfg) {
  var el = document.getElementById(id);
  if (!el) return;
  var W = 760, H = cfg.height || 320, L = 64, R = 24, T = 16, B = 40, pw = W - L - R, ph = H - T - B;
  var n = cfg.layers[0].values.length, INK = '#1d1d1f', MUTED = '#5f5f69';
  function X(i) { return L + (n > 1 ? i / (n - 1) : 0) * pw; }
  function Y(v) { return T + ph - v * ph; }
  var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + cfg.title + '">';
  var base = new Array(n).fill(0);
  cfg.layers.forEach(function (ly) {
    var top = ly.values.map(function (v, i) { return base[i] + v; }), pts = [], i;
    /* stepped edges: a weight holds until the next rebalance */
    for (i = 0; i < n; i++) { pts.push(X(i).toFixed(1) + ',' + Y(top[i]).toFixed(1)); if (i < n - 1) pts.push(X(i + 1).toFixed(1) + ',' + Y(top[i]).toFixed(1)); }
    for (i = n - 1; i >= 0; i--) { if (i < n - 1) pts.push(X(i + 1).toFixed(1) + ',' + Y(base[i]).toFixed(1)); pts.push(X(i).toFixed(1) + ',' + Y(base[i]).toFixed(1)); }
    s += '<polygon points="' + pts.join(' ') + '" fill="' + ly.color + '"><title>' + ly.name + '</title></polygon>';
    base = top;
  });
  [0, 0.25, 0.5, 0.75, 1].forEach(function (g) {
    s += '<line x1="' + (L - 5) + '" x2="' + L + '" y1="' + Y(g) + '" y2="' + Y(g) + '" stroke="' + INK + '"/>';
    s += '<text x="' + (L - 10) + '" y="' + (Y(g) + 4) + '" text-anchor="end" font-size="13" fill="' + MUTED + '">' + Math.round(g * 100) + '%</text>';
  });
  (cfg.xTicks || []).forEach(function (t) {
    s += '<line x1="' + X(t[0]) + '" x2="' + X(t[0]) + '" y1="' + (T + ph) + '" y2="' + (T + ph + 6) + '" stroke="' + INK + '"/>';
    s += '<text x="' + X(t[0]) + '" y="' + (T + ph + 24) + '" text-anchor="middle" font-size="13" fill="' + INK + '">' + t[1] + '</text>';
  });
  el.innerHTML = s + '</svg>';
}
