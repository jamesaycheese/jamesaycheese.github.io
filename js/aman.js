/* Interactive results for the multi-asset strategy page.
   Data comes from data/aman.js, built from the term project's result files. */
(function () {
  var d = window.AMAN;
  if (!d) return;
  function $(id) { return document.getElementById(id); }

  var SERIES = [
    { id: 'aman', name: 'AMAN', net: 'AMAN_net', gross: 'AMAN_gross', color: '#2b6cff', width: 2.6 },
    { id: 'lstm', name: 'AMAN + LSTM overlay', net: 'AMAN_LSTM_net', color: '#0e9f8e', width: 1.8 },
    { id: 'xgb', name: 'AMAN + XGBoost overlay', net: 'AMAN_XGB_net', color: '#e07b00', width: 1.8 },
    { id: 'ens', name: 'AMAN + ensemble overlay', net: 'AMAN_ENS_net', color: '#7a4be0', width: 1.8 },
    { id: 'ew', name: 'Equal weight', net: 'EW_net', gross: 'EW_gross', color: '#1d1d1f', width: 1.8 },
    { id: 's6040', name: '60/40', net: '60_40_net', gross: '60_40_gross', color: '#8a8a94', width: 1.8 }
  ];
  var ASSET_COLORS = { SPY: '#2b6cff', EFA: '#7fa6ff', VNQ: '#7a4be0', IEF: '#8a8a94', GLD: '#e0a500' };
  var ASSET_NAMES = { SPY: 'US stocks (SPY)', EFA: 'International stocks (EFA)', VNQ: 'Real estate (VNQ)', IEF: 'Treasury bonds (IEF)', GLD: 'Gold (GLD)' };
  var ORDER = ['SPY', 'EFA', 'VNQ', 'IEF', 'GLD'];
  var state = { period: 'full', fees: 'net', on: { aman: true, lstm: false, xgb: false, ens: true, ew: true, s6040: true } };

  function pct(v, dp) { return (v * 100).toFixed(dp == null ? 1 : dp) + '%'; }
  function span(dates, period) {
    var p = d.periods[period], a = 0, b = dates.length - 1;
    while (a < dates.length - 1 && dates[a] < p[0]) a++;
    while (b > 0 && dates[b] > p[1]) b--;
    return [a, b];
  }
  function yearTicks(dates, a, b) {
    var years = +dates[b].slice(0, 4) - +dates[a].slice(0, 4), step = years > 12 ? 4 : years > 5 ? 2 : 1, out = [], last = null;
    for (var i = a; i <= b; i++) {
      var y = +dates[i].slice(0, 4);
      if (y !== last && i > a && y % step === 0) out.push([i - a, String(y)]);
      last = y;
    }
    return out;
  }
  function active() {
    return SERIES.filter(function (s) { return state.on[s.id] && s[state.fees]; });
  }
  function empty(id, msg) { $(id).innerHTML = '<p class="chart-empty">' + msg + '</p>'; }

  function drawCurves(list, r) {
    if (!list.length) { empty('growth-chart', 'Select at least one portfolio.'); empty('dd-chart', 'Select at least one portfolio.'); return; }
    var top = 1, low = 0, growth = [], dd = [];
    list.forEach(function (s) {
      var c = d.curves[s[state.fees]], base = c[r[0]], peak = 0, g = [], q = [];
      for (var i = r[0]; i <= r[1]; i++) {
        var v = c[i] / base;
        if (v > peak) peak = v;
        if (v > top) top = v;
        var x = v / peak - 1;
        if (x < low) low = x;
        g.push([i - r[0], v]); q.push([i - r[0], x]);
      }
      growth.push({ color: s.color, width: s.width, points: g });
      dd.push({ color: s.color, width: s.width, points: q });
    });
    var ticks = yearTicks(d.dates, r[0], r[1]), n = r[1] - r[0];
    var yMax = Math.ceil(top * 2) / 2, yStep = yMax > 4 ? 1 : 0.5;
    if (yMax % yStep) yMax += yStep - (yMax % yStep);
    lineChart('growth-chart', {
      title: 'Growth of one dollar for the selected portfolios', height: 380,
      xMax: n, yMin: 0, yMax: yMax, yStep: yStep, xTicks: ticks, series: growth,
      yFmt: function (v) { return '$' + v.toFixed(2); }
    });
    var floor = Math.floor(low * 10) / 10;
    lineChart('dd-chart', {
      title: 'Drawdown from the previous peak for the selected portfolios', height: 260,
      xMax: n, yMin: floor, yMax: 0, yStep: 0.1, xTicks: ticks, series: dd,
      yFmt: function (v) { return Math.round(v * 100) + '%'; }
    });
  }

  function drawTable(list) {
    var st = d.stats[state.period];
    $('stats-body').innerHTML = list.map(function (s) {
      var v = st[s[state.fees]];
      return '<tr><td><i class="swatch" style="background:' + s.color + '"></i> ' + s.name + '</td><td>' + pct(v[0]) + '</td><td>' + pct(v[1]) + '</td><td>' + v[2].toFixed(2) + '</td><td>' + pct(v[3]) + '</td><td>$' + v[4].toFixed(2) + '</td></tr>';
    }).join('') || '<tr><td colspan="6">Select at least one portfolio.</td></tr>';
    var p = d.periods[state.period];
    $('stats-note').textContent = 'Period: ' + p[0] + ' to ' + p[1] + ', ' + (state.fees === 'net' ? 'after' : 'before') + ' fund fees. The last column is what $1 grew to.';
  }

  function drawWeights() {
    var w = d.weights, r = span(w.dates, state.period);
    if (r[1] <= r[0]) { empty('weights-chart', 'The strategy had not started trading in this period.'); return; }
    var idx = ORDER.map(function (a) { return w.assets.indexOf(a); });
    stackedArea('weights-chart', {
      title: 'Share of the AMAN portfolio held in each asset at every rebalance', height: 320,
      xTicks: yearTicks(w.dates, r[0], r[1]),
      layers: ORDER.map(function (a, k) {
        return { name: ASSET_NAMES[a], color: ASSET_COLORS[a], values: w.rows.slice(r[0], r[1] + 1).map(function (row) { return row[idx[k]]; }) };
      })
    });
  }

  function draw() {
    var list = active(), r = span(d.dates, state.period);
    document.querySelectorAll('[data-series]').forEach(function (c) {
      var s = SERIES.filter(function (x) { return x.id === c.getAttribute('data-series'); })[0];
      c.disabled = !s[state.fees];
      c.parentNode.classList.toggle('is-off', c.disabled);
    });
    $('gross-note').hidden = state.fees !== 'gross';
    drawCurves(list, r); drawTable(list); drawWeights();
  }

  function seg(attr, key) {
    document.querySelectorAll('[' + attr + ']').forEach(function (b) {
      b.addEventListener('click', function () {
        state[key] = b.getAttribute(attr);
        document.querySelectorAll('[' + attr + ']').forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        draw();
      });
    });
  }
  seg('data-period', 'period');
  seg('data-fees', 'fees');
  document.querySelectorAll('[data-series]').forEach(function (c) {
    c.checked = !!state.on[c.getAttribute('data-series')];
    c.addEventListener('change', function () { state.on[c.getAttribute('data-series')] = c.checked; draw(); });
  });

  $('weights-legend').innerHTML = ORDER.map(function (a) { return '<span><i class="swatch" style="background:' + ASSET_COLORS[a] + '"></i>' + ASSET_NAMES[a] + '</span>'; }).join('');
  $('acc-body').innerHTML = ORDER.map(function (a) { return '<tr><td>' + ASSET_NAMES[a] + '</td><td>' + pct(d.xgbAccuracy[a]) + '</td></tr>'; }).join('');
  draw();
})();
