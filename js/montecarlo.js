/* Monte Carlo portfolio simulator, driven by the term project's own return history.
   Each simulated month is drawn at random from the real months in data/aman.js
   (Dec 2005 to Oct 2025). All five ETFs are taken from the same real month, so the way
   they moved together is preserved. Money moves in or out at the end of each year.
   Runs entirely in the visitor's browser. */
(function () {
  function $(id) { return document.getElementById(id); }
  var form = $('sim-form'), d = window.AMAN;
  if (!form || !d) return;

  var BLUE = '#2b6cff', INK = '#1d1d1f', MUTED = '#5f5f69', LINE = '#d3d3db';
  var ETFS = ['SPY', 'EFA', 'IEF', 'VNQ', 'GLD'], M = d.monthly, N = M.SPY.length;
  var PRESETS = { ew: [20, 20, 20, 20, 20], s6040: [20, 20, 40, 20, 0] };
  var seed = 20261127;

  function rng(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function clampNum(id, lo, hi, fallback) {
    var v = parseFloat($(id).value);
    if (!isFinite(v)) v = fallback;
    return Math.max(lo, Math.min(hi, v));
  }
  function money(v) {
    var a = Math.abs(v);
    if (a >= 1e9) return '$' + (v / 1e9).toFixed(a >= 1e10 ? 0 : 1) + 'B';
    if (a >= 1e6) return '$' + (v / 1e6).toFixed(a >= 1e7 ? 1 : 2) + 'M';
    if (a >= 1e4) return '$' + Math.round(v / 1e3) + 'K';
    return '$' + Math.round(v).toLocaleString('en-US');
  }

  /* Monthly return series for the chosen portfolio, or null if custom weights are invalid */
  function portfolio() {
    var kind = $('portfolio').value;
    $('custom-mix').hidden = kind !== 'custom';
    $('mix-error').textContent = '';
    if (kind === 'aman_net') return M.AMAN_net;
    if (kind === 'aman_gross') return M.AMAN_gross;
    if (kind === 'ens_net') return M.AMAN_ENS_net;
    var w = PRESETS[kind];
    if (!w) {
      w = ETFS.map(function (e) { var v = parseFloat($('w-' + e).value); return isFinite(v) && v > 0 ? v : 0; });
      var total = w.reduce(function (s, v) { return s + v; }, 0);
      $('mix-total').textContent = 'Total: ' + (Math.round(total * 10) / 10) + '%';
      if (Math.abs(total - 100) > 0.05) { $('mix-error').textContent = 'The five weights add up to ' + (Math.round(total * 10) / 10) + '%. Change them so they total 100%.'; return null; }
    }
    var out = new Array(N);
    for (var m = 0; m < N; m++) {
      var r = 0;
      for (var k = 0; k < 5; k++) r += w[k] / 100 * M[ETFS[k]][m];
      out[m] = r;
    }
    return out;
  }

  function read() {
    var mode = $('cash-mode').value, amt = clampNum('cash', 0, 1e9, 0);
    return {
      start: clampNum('start', 0, 1e10, 500000),
      years: Math.round(clampNum('years', 1, 60, 30)),
      cash: mode === 'add' ? amt : (mode === 'take' ? -amt : 0),
      mode: mode,
      inflAdj: $('infl-adj').checked,
      infl: clampNum('infl', 0, 20, 2.5) / 100,
      real: $('real').checked,
      sims: parseInt($('sims').value, 10) || 5000
    };
  }

  function simulate(p, rets) {
    var rand = rng(seed), n = p.sims, Y = p.years, by = [], y, i, failed = 0;
    for (y = 0; y <= Y; y++) by.push(new Float64Array(n));
    for (i = 0; i < n; i++) {
      var bal = p.start, cf = p.cash, out = false;
      by[0][i] = bal;
      for (y = 1; y <= Y; y++) {
        if (!out) {
          var g = 1;
          for (var m = 0; m < 12; m++) g *= 1 + rets[(rand() * N) | 0];
          bal = bal * g + cf;
          if (bal <= 0) { bal = 0; if (cf < 0) out = true; }
        }
        if (p.inflAdj) cf *= 1 + p.infl;
        by[y][i] = p.real ? bal / Math.pow(1 + p.infl, y) : bal;
      }
      if (out) failed++;
    }
    var qs = [0.1, 0.25, 0.5, 0.75, 0.9], pct = [], final;
    for (y = 0; y <= Y; y++) {
      var s = Array.prototype.slice.call(by[y]).sort(function (a, b) { return a - b; });
      pct.push(qs.map(function (q) { return s[Math.min(n - 1, Math.floor(q * n))]; }));
      if (y === Y) final = s;
    }
    var below = 0;
    for (i = 0; i < n; i++) if (final[i] < p.start) below++;
    return { pct: pct, final: final, failed: failed, below: below, n: n };
  }

  function niceMax(v) {
    if (v <= 0) return 1;
    var e = Math.pow(10, Math.floor(Math.log10(v))), m = v / e;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * e;
  }

  function fan(res, p) {
    var W = 760, H = 380, L = 70, R = 20, T = 16, B = 50, pw = W - L - R, ph = H - T - B, Y = p.years;
    var top = niceMax(Math.max(p.start, Math.max.apply(null, res.pct.map(function (r) { return r[4]; }))));
    function X(y) { return L + y / Y * pw; }
    function Yv(v) { return T + ph - Math.min(v, top) / top * ph; }
    function band(lo, hi) {
      var a = [], y;
      for (y = 0; y <= Y; y++) a.push(X(y).toFixed(1) + ',' + Yv(res.pct[y][hi]).toFixed(1));
      for (y = Y; y >= 0; y--) a.push(X(y).toFixed(1) + ',' + Yv(res.pct[y][lo]).toFixed(1));
      return a.join(' ');
    }
    var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Range of simulated portfolio balances by year">';
    for (var g = 0; g <= 4; g++) {
      var v = top * g / 4;
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Yv(v) + '" y2="' + Yv(v) + '" stroke="' + LINE + '"/>';
      s += '<text x="' + (L - 10) + '" y="' + (Yv(v) + 4) + '" text-anchor="end" font-size="13" fill="' + MUTED + '">' + money(v) + '</text>';
    }
    var step = Y <= 10 ? 1 : Y <= 20 ? 2 : Y <= 40 ? 5 : 10;
    for (var y = 0; y <= Y; y += step) s += '<text x="' + X(y) + '" y="' + (T + ph + 22) + '" text-anchor="middle" font-size="13" fill="' + INK + '">' + y + '</text>';
    s += '<polygon points="' + band(0, 4) + '" fill="' + BLUE + '" fill-opacity="0.14"/>';
    s += '<polygon points="' + band(1, 3) + '" fill="' + BLUE + '" fill-opacity="0.26"/>';
    s += '<polyline points="' + res.pct.map(function (r, y) { return X(y).toFixed(1) + ',' + Yv(r[2]).toFixed(1); }).join(' ') + '" fill="none" stroke="' + BLUE + '" stroke-width="3" stroke-linejoin="round"/>';
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (T + ph) + '" y2="' + (T + ph) + '" stroke="' + INK + '" stroke-width="1.5"/>';
    s += '<text x="' + (L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="13" fill="' + MUTED + '">Year</text>';
    $('fan-chart').innerHTML = s + '</svg>';
  }

  function hist(res) {
    var W = 760, H = 300, L = 20, R = 20, T = 16, B = 46, pw = W - L - R, ph = H - T - B, n = res.n, bins = 30;
    var cap = res.final[Math.min(n - 1, Math.floor(0.975 * n))] || 1;
    var counts = new Array(bins).fill(0), i;
    for (i = res.failed; i < n; i++) counts[Math.min(bins - 1, Math.floor(res.final[i] / cap * bins))]++;
    var hasOut = res.failed > 0, slots = bins + (hasOut ? 2 : 0), bw = pw / slots;
    var peak = Math.max(res.failed, Math.max.apply(null, counts)) || 1;
    var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Distribution of ending balances across all simulations">';
    var x0 = L + (hasOut ? 2 * bw : 0);
    if (hasOut) {
      var hh = res.failed / peak * ph;
      s += '<rect x="' + L + '" y="' + (T + ph - hh) + '" width="' + (bw - 2) + '" height="' + hh + '" fill="' + INK + '"><title>Ran out: ' + res.failed + ' of ' + n + '</title></rect>';
      s += '<text x="' + L + '" y="' + (T + ph + 22) + '" font-size="13" fill="' + INK + '">Ran out</text>';
    }
    for (i = 0; i < bins; i++) {
      var h = counts[i] / peak * ph;
      s += '<rect x="' + (x0 + i * bw) + '" y="' + (T + ph - h) + '" width="' + (bw - 2) + '" height="' + h + '" fill="' + BLUE + '"><title>' + counts[i] + ' simulations</title></rect>';
    }
    [0, 0.5, 1].forEach(function (f) {
      if (hasOut && f === 0) return;
      s += '<text x="' + (x0 + f * bins * bw) + '" y="' + (T + ph + 22) + '" text-anchor="' + (f === 1 ? 'end' : f === 0 ? 'start' : 'middle') + '" font-size="13" fill="' + INK + '">' + money(cap * f) + (f === 1 ? ' or more' : '') + '</text>';
    });
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (T + ph) + '" y2="' + (T + ph) + '" stroke="' + INK + '" stroke-width="1.5"/>';
    $('hist-chart').innerHTML = s + '</svg>';
  }

  function table(res, p) {
    var Y = p.years, rows = [], y;
    for (y = 5; y < Y; y += 5) rows.push(y);
    rows.push(Y);
    $('pct-body').innerHTML = rows.map(function (yr) {
      return '<tr><td>Year ' + yr + '</td>' + res.pct[yr].map(function (v) { return '<td>' + money(v) + '</td>'; }).join('') + '</tr>';
    }).join('');
  }

  function run() {
    var p = read(), rets = portfolio();
    $('years-out').textContent = p.years + ' years';
    $('cash-field').hidden = p.mode === 'none';
    $('start-error').textContent = parseFloat($('start').value) >= 0 ? '' : 'Enter a starting balance of 0 or more.';
    if (!rets) { $('mix-note').textContent = ''; return; }

    var growth = 1, mean = 0, k;
    for (k = 0; k < N; k++) { growth *= 1 + rets[k]; mean += rets[k]; }
    mean /= N;
    var varc = 0;
    for (k = 0; k < N; k++) varc += (rets[k] - mean) * (rets[k] - mean);
    $('mix-note').textContent = 'In the data (Dec 2005 to Oct 2025) this portfolio grew ' + ((Math.pow(growth, 12 / N) - 1) * 100).toFixed(1) + '% a year with ' + (Math.sqrt(varc / (N - 1) * 12) * 100).toFixed(1) + '% volatility.';

    var res = simulate(p, rets), Y = p.years;
    if (p.mode === 'take') {
      $('main-value').textContent = ((1 - res.failed / res.n) * 100).toFixed(1) + '%';
      $('main-label').textContent = 'of simulations still had money after ' + Y + ' years';
    } else {
      $('main-value').textContent = (res.below / res.n * 100).toFixed(1) + '%';
      $('main-label').textContent = 'of simulations ended below the starting balance';
    }
    $('p50').textContent = money(res.pct[Y][2]);
    $('p10').textContent = money(res.pct[Y][0]);
    $('p90').textContent = money(res.pct[Y][4]);
    $('terms').textContent = (p.real ? 'Balances are in today’s dollars, adjusted for ' + (p.infl * 100).toFixed(1) + '% inflation.' : 'Balances are in future dollars, not adjusted for inflation.') + ' ' + res.n.toLocaleString('en-US') + ' simulations.';
    fan(res, p); hist(res); table(res, p);
  }

  var timer;
  form.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 120); });
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  $('rerun').addEventListener('click', function () { seed = (Math.random() * 1e9) | 0; run(); });
  $('reset-btn').addEventListener('click', function () { form.reset(); seed = 20261127; run(); });
  run();
})();
