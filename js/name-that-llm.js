/* Interactive charts for the Name That LLM page.
   The visitor picks an epoch (all, 1 or 2) and which runs to include,
   and every chart redraws from data/name-that-llm.js. */
(function () {
  var d = window.NTL;
  if (!d) return;
  function $(id) { return document.getElementById(id); }
  var FOLDS = ['fold0', 'fold1', 'fold2', 'fold3', 'fold4'];
  var state = { epoch: 'all', runs: { fold0: true, fold1: true, fold2: true, fold3: true, fold4: true, full: true } };
  var END = 5700;

  function mean(a) { return a.reduce(function (s, v) { return s + v; }, 0) / a.length; }
  function smooth(a, k) {
    return a.map(function (_, i) {
      var lo = Math.max(0, i - k), hi = Math.min(a.length - 1, i + k), s = 0;
      for (var j = lo; j <= hi; j++) s += a[j];
      return [(i + 1) * d.stepSize, s / (hi - lo + 1)];
    });
  }
  function range() {
    if (state.epoch === '1') return [0, d.epochSteps];
    if (state.epoch === '2') return [d.epochSteps, END];
    return [0, END];
  }
  function ticks(r) {
    var out = [], step = r[1] - r[0] > 3500 ? 1000 : 500;
    for (var v = Math.ceil(r[0] / step) * step; v <= r[1]; v += step) out.push([v, v.toLocaleString('en-US')]);
    return out;
  }
  function within(points, r) { return points.filter(function (p) { return p[0] >= r[0] && p[0] <= r[1]; }); }
  function empty(id, msg) { $(id).innerHTML = '<p class="chart-empty">' + msg + '</p>'; }

  function drawVal(sel) {
    var ep = state.epoch;
    if (!sel.length) { empty('fold-chart', 'Select at least one fold to see validation scores.'); $('val-summary').textContent = ''; return; }
    var bars = sel.map(function (f) {
      var label = 'Fold ' + f.slice(-1);
      if (ep === 'all') return { label: label, kind: 'fold', values: [{ v: d.val[f][0], light: true, name: 'epoch 1' }, { v: d.val[f][1], name: 'epoch 2' }] };
      return { label: label, kind: 'fold', value: d.val[f][ep === '1' ? 0 : 1] };
    });
    if (ep !== '1') bars.push({ label: 'Leaderboard', kind: 'final', value: d.leaderboard });
    var m1 = mean(sel.map(function (f) { return d.val[f][0]; })), m2 = mean(sel.map(function (f) { return d.val[f][1]; }));
    barChart('fold-chart', {
      title: 'Validation balanced accuracy for the selected folds',
      max: 0.6, step: 0.1, chance: d.chance, mean: ep === 'all' ? null : (ep === '1' ? m1 : m2), bars: bars
    });
    var who = sel.length === 5 ? 'all five folds' : sel.length + ' selected fold' + (sel.length > 1 ? 's' : '');
    $('val-summary').textContent = ep === 'all'
      ? 'Mean across ' + who + ': ' + m1.toFixed(3) + ' after epoch 1 and ' + m2.toFixed(3) + ' after epoch 2. Public leaderboard: ' + d.leaderboard.toFixed(3) + '.'
      : ep === '1'
        ? 'Mean across ' + who + ' after epoch 1: ' + m1.toFixed(3) + '. The leaderboard model was trained for two epochs, so it is not shown here.'
        : 'Mean across ' + who + ' after epoch 2: ' + m2.toFixed(3) + '. Public leaderboard: ' + d.leaderboard.toFixed(3) + '.';
    $('legend-ep1').hidden = ep !== 'all';
    $('legend-fold').textContent = ep === 'all' ? 'Epoch 2' : 'Validation fold';
    $('legend-mean').hidden = ep === 'all';
    $('legend-lb').hidden = ep === '1';
  }

  function drawLoss(sel) {
    var r = range(), series = sel.map(function (f) { return { color: '#2b6cff', width: 1.6, opacity: 0.6, points: within(smooth(d.loss[f], 2), r) }; });
    if (state.runs.full) series.push({ color: '#1d1d1f', width: 2.5, points: within(smooth(d.loss.full, 2), r) });
    if (!series.length) { empty('loss-chart', 'Select at least one run to see training loss.'); return; }
    var zoom = state.epoch === '2';
    lineChart('loss-chart', {
      title: 'Training loss by step for the selected runs', height: 340,
      xMin: r[0], xMax: r[1], yMin: zoom ? 0.5 : 0, yMax: zoom ? 2 : 3, yStep: 0.5, yDec: 1,
      xLabel: 'Training step', xTicks: ticks(r),
      vlines: state.epoch === 'all' ? [{ x: d.epochSteps, label: 'Epoch 2 starts' }] : [], series: series
    });
  }

  function drawSlope(sel) {
    $('slope-fig').hidden = state.epoch !== 'all';
    if (state.epoch !== 'all') return;
    if (!sel.length) { empty('val-chart', 'Select at least one fold.'); return; }
    lineChart('val-chart', {
      title: 'Validation balanced accuracy after epoch 1 and epoch 2 for each selected fold', height: 300,
      xMin: 0.7, xMax: 2.3, yMin: 0.4, yMax: 0.6, yStep: 0.05, yDec: 2, xTicks: [[1, 'Epoch 1'], [2, 'Epoch 2']],
      series: sel.map(function (f) { return { color: '#2b6cff', width: 2, dots: true, points: [[1, d.val[f][0]], [2, d.val[f][1]]] }; })
    });
  }

  function drawRecall(sel) {
    if (state.epoch === '1') { empty('recall-chart', 'Per-model recall was logged once, at the end of training, so there is no epoch 1 view. Choose Epoch 2 or All epochs.'); return; }
    if (!sel.length) { empty('recall-chart', 'Select at least one fold to see per-model recall.'); return; }
    var idx = sel.map(function (f) { return +f.slice(-1); });
    var rows = d.recall.map(function (m) {
      var v = idx.map(function (i) { return m.folds[i]; });
      return { label: m.label, value: mean(v), lo: Math.min.apply(null, v), hi: Math.max.apply(null, v) };
    }).sort(function (a, b) { return b.value - a.value; });
    hbarChart('recall-chart', { title: 'Recall per model, averaged over the selected folds', max: 1, rows: rows });
  }

  function drawLr() {
    var r = range();
    lineChart('lr-chart', {
      title: 'Learning rate by training step', height: 240,
      xMin: r[0], xMax: r[1], yMin: 0, yMax: 30, yStep: 10, yDec: 0,
      xLabel: 'Training step (learning rate in millionths)', xTicks: ticks(r),
      series: [{ color: '#2b6cff', width: 2.5, points: within(d.lr.map(function (v, i) { return [50 + i * d.lrStepSize, v]; }), r) }]
    });
  }

  function draw() {
    var sel = FOLDS.filter(function (f) { return state.runs[f]; });
    drawVal(sel); drawLoss(sel); drawSlope(sel); drawRecall(sel); drawLr();
  }

  document.querySelectorAll('[data-epoch]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.epoch = b.getAttribute('data-epoch');
      document.querySelectorAll('[data-epoch]').forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
      draw();
    });
  });
  document.querySelectorAll('[data-run]').forEach(function (c) {
    c.addEventListener('change', function () { state.runs[c.getAttribute('data-run')] = c.checked; draw(); });
  });
  $('runs-all').addEventListener('click', function () {
    document.querySelectorAll('[data-run]').forEach(function (c) { c.checked = true; state.runs[c.getAttribute('data-run')] = true; });
    draw();
  });
  draw();
})();
