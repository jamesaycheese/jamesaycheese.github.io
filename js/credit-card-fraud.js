/* Charts for the credit card fraud page, drawn as SVG from data/credit-card-fraud.js.
   The AUC scores differ only in the third decimal, so these charts use dots on an
   axis that does not start at zero. Bars would need a zero baseline to be honest,
   and on that scale every model would look the same. */
(function () {
  var d = window.FRAUD;
  if (!d) return;
  var BLUE = '#2b6cff', LIGHT = '#9db9ff', INK = '#1d1d1f', MUTED = '#5f5f69', LINE = '#d3d3db';
  var W = 760;
  var state = { show: 'all' };
  function $(id) { return document.getElementById(id); }
  function byKey(k) { return d.rows.filter(function (r) { return r.key === k; })[0]; }
  function color(r) { return r.kind === 'final' ? INK : r.kind === 'blend' ? BLUE : LIGHT; }
  function open(h, title) { return '<svg class="chart" viewBox="0 0 ' + W + ' ' + h + '" width="100%" role="img" aria-label="' + title + '">'; }
  function axis(x0, x1, step, X, top, bottom) {
    var s = '';
    for (var g = x0; g <= x1 + 1e-9; g += step) {
      s += '<line x1="' + X(g) + '" x2="' + X(g) + '" y1="' + top + '" y2="' + bottom + '" stroke="' + LINE + '"/>';
      s += '<text x="' + X(g) + '" y="' + (bottom + 22) + '" text-anchor="middle" font-size="13" fill="' + MUTED + '">' + g.toFixed(3) + '</text>';
    }
    return s;
  }

  /* 1. One row per model or blend: cross-validated AUC */
  function drawModels() {
    var rows = d.rows.filter(function (r) {
      return state.show === 'all' || (state.show === 'models') === (r.kind === 'model');
    });
    var RH = 36, L = 250, R = 84, T = 8, B = 36, H = T + rows.length * RH + B, x0 = 0.945, x1 = 0.949;
    function X(v) { return L + (v - x0) / (x1 - x0) * (W - L - R); }
    var s = open(H, 'Cross-validated ROC AUC for each model and blend') + axis(x0, x1, 0.001, X, T, T + rows.length * RH);
    rows.forEach(function (r, i) {
      var y = T + i * RH + RH / 2, strong = r.kind !== 'model';
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '" stroke="' + LINE + '" stroke-dasharray="2 4"/>';
      s += '<text x="' + (L - 14) + '" y="' + (y + 4) + '" text-anchor="end" font-size="13"' + (strong ? ' font-weight="600"' : '') + ' fill="' + INK + '">' + r.label + '</text>';
      s += '<circle cx="' + X(r.cv) + '" cy="' + y + '" r="' + (strong ? 8 : 6.5) + '" fill="' + color(r) + '" stroke="#fff" stroke-width="2"><title>' + r.label + ': ' + r.cv.toFixed(5) + '</title></circle>';
      s += '<text x="' + (W - R + 14) + '" y="' + (y + 4) + '" font-size="13"' + (strong ? ' font-weight="600"' : '') + ' fill="' + INK + '">' + r.cv.toFixed(5) + '</text>';
    });
    $('models-chart').innerHTML = s + '</svg>';
    $('legend-model').hidden = state.show === 'blends';
    $('legend-blend').hidden = $('legend-final').hidden = state.show === 'models';
    var best = byKey('lgbT3'), old = byKey('blend2'), fin = byKey('blend3');
    $('models-note').textContent = state.show === 'models'
      ? 'The same three libraries score higher on the v3 features than on the raw ones. LightGBM gains the most, from ' + byKey('lgb').cv.toFixed(5) + ' to ' + best.cv.toFixed(5) + '.'
      : state.show === 'blends'
        ? 'Each blend beat the one before it: ' + byKey('blend1').cv.toFixed(5) + ', then ' + old.cv.toFixed(5) + ', then ' + fin.cv.toFixed(5) + '.'
        : 'Rows are in the order I built them. LightGBM on the v3 features (' + best.cv.toFixed(5) + ') scores about the same as the earlier four-model blend (' + old.cv.toFixed(5) + '), and the final blend reaches ' + fin.cv.toFixed(5) + '. The axis starts at 0.945, not zero.';
  }

  /* 2. Submissions: local CV score against the public leaderboard score */
  function drawLeaderboard() {
    var rows = d.rows.filter(function (r) { return r.lb != null; });
    var RH = 48, L = 250, R = 30, T = 8, B = 36, H = T + rows.length * RH + B, x0 = 0.9445, x1 = 0.9495;
    function X(v) { return L + (v - x0) / (x1 - x0) * (W - L - R); }
    var s = open(H, 'Cross-validated AUC and public leaderboard AUC for each submission');
    for (var g = 0.945; g <= x1 + 1e-9; g += 0.001) {
      s += '<line x1="' + X(g) + '" x2="' + X(g) + '" y1="' + T + '" y2="' + (T + rows.length * RH) + '" stroke="' + LINE + '"/>';
      s += '<text x="' + X(g) + '" y="' + (T + rows.length * RH + 22) + '" text-anchor="middle" font-size="13" fill="' + MUTED + '">' + g.toFixed(3) + '</text>';
    }
    rows.forEach(function (r, i) {
      var y = T + i * RH + RH / 2, a = X(r.cv), b = X(r.lb);
      s += '<text x="' + (L - 14) + '" y="' + (y + 4) + '" text-anchor="end" font-size="13" fill="' + INK + '">' + r.label + '</text>';
      s += '<line x1="' + a + '" x2="' + b + '" y1="' + y + '" y2="' + y + '" stroke="' + MUTED + '" stroke-width="1.5"/>';
      s += '<circle cx="' + a + '" cy="' + y + '" r="7.5" fill="' + BLUE + '" stroke="#fff" stroke-width="2"><title>' + r.label + ', cross-validation: ' + r.cv.toFixed(5) + '</title></circle>';
      s += '<rect x="' + (b - 6.5) + '" y="' + (y - 6.5) + '" width="13" height="13" transform="rotate(45 ' + b + ' ' + y + ')" fill="' + INK + '" stroke="#fff" stroke-width="2"><title>' + r.label + ', public leaderboard: ' + r.lb.toFixed(5) + '</title></rect>';
      s += '<text x="' + (Math.min(a, b) - 14) + '" y="' + (y + 4) + '" text-anchor="end" font-size="12" fill="' + MUTED + '">' + Math.min(r.cv, r.lb).toFixed(5) + '</text>';
      s += '<text x="' + (Math.max(a, b) + 14) + '" y="' + (y + 4) + '" font-size="12" fill="' + MUTED + '">' + Math.max(r.cv, r.lb).toFixed(5) + '</text>';
    });
    $('lb-chart').innerHTML = s + '</svg>';
  }

  /* 3. Fold by fold: baseline, earlier blend and final blend */
  function drawFolds() {
    var series = [byKey('lgb'), byKey('blend2'), byKey('blend3')];
    var H = 340, L = 64, R = 24, T = 16, B = 44, y0 = 0.938, y1 = 0.954, n = d.nFolds;
    function Y(v) { return T + (H - T - B) * (1 - (v - y0) / (y1 - y0)); }
    function X(i) { return L + (W - L - R) * (i + 0.5) / n; }
    var s = open(H, 'ROC AUC on each validation fold for the baseline, the earlier blend and the final blend');
    for (var g = y0; g <= y1 + 1e-9; g += 0.004) {
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(g) + '" y2="' + Y(g) + '" stroke="' + LINE + '"/>';
      s += '<text x="' + (L - 10) + '" y="' + (Y(g) + 4) + '" text-anchor="end" font-size="13" fill="' + MUTED + '">' + g.toFixed(3) + '</text>';
    }
    for (var i = 0; i < n; i++) {
      s += '<text x="' + X(i) + '" y="' + (H - B + 24) + '" text-anchor="middle" font-size="13" fill="' + INK + '">Fold ' + i + '</text>';
      series.forEach(function (r, j) {
        var x = X(i) + (j - 1) * 26;
        s += '<circle cx="' + x + '" cy="' + Y(r.folds[i]) + '" r="7" fill="' + color(r) + '" stroke="#fff" stroke-width="2"><title>Fold ' + i + ', ' + r.label + ': ' + r.folds[i].toFixed(5) + '</title></circle>';
      });
    }
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (H - B) + '" y2="' + (H - B) + '" stroke="' + INK + '" stroke-width="1.5"/>';
    $('fold-chart').innerHTML = s + '</svg>';
  }

  document.querySelectorAll('[data-show]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.show = b.getAttribute('data-show');
      document.querySelectorAll('[data-show]').forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
      drawModels();
    });
  });
  drawModels(); drawLeaderboard(); drawFolds();
})();
