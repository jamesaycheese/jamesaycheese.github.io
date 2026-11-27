/* Sudoku solver. Same backtracking method as the Python version in the MATH-GAME repo:
   find the first empty cell, try 1 to 9, keep a digit that breaks no rule,
   and step back when no digit fits. Runs in the visitor's browser. */
(function () {
  var grid = document.getElementById('sudoku');
  if (!grid) return;
  var msg = document.getElementById('sudoku-msg');
  var EXAMPLE = '780400120600075009000601078007040260001050930904060005070300012120007400049206007';
  var STEP_CAP = 2000000, REC_CAP = 400000;
  var cells = [], given = [], timer = null;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  for (var i = 0; i < 81; i++) {
    var inp = document.createElement('input');
    inp.type = 'text';
    inp.inputMode = 'numeric';
    inp.maxLength = 1;
    inp.autocomplete = 'off';
    inp.setAttribute('aria-label', 'Row ' + (Math.floor(i / 9) + 1) + ', column ' + (i % 9 + 1));
    inp.dataset.i = i;
    grid.appendChild(inp);
    cells.push(inp);
  }

  function say(text, kind) { msg.textContent = text; msg.className = 'sudoku-msg' + (kind ? ' is-' + kind : ''); }
  function stop() { if (timer) { cancelAnimationFrame(timer); timer = null; } }
  function clearMarks() { cells.forEach(function (c) { c.classList.remove('is-solved', 'is-conflict'); }); }
  function load(s) {
    stop(); clearMarks();
    cells.forEach(function (c, k) { c.value = s[k] === '0' ? '' : s[k]; c.readOnly = false; });
  }
  /* Drop anything the solver filled in, keeping only what the visitor typed */
  function unsolve() {
    stop();
    cells.forEach(function (c) { if (c.classList.contains('is-solved')) { c.value = ''; c.classList.remove('is-solved'); } c.readOnly = false; });
  }
  function read() { return cells.map(function (c) { return /^[1-9]$/.test(c.value) ? +c.value : 0; }); }

  function ok(b, pos, n) {
    var r = Math.floor(pos / 9), c = pos % 9, br = r - r % 3, bc = c - c % 3, k;
    for (k = 0; k < 9; k++) {
      if (b[r * 9 + k] === n && k !== c) return false;
      if (b[k * 9 + c] === n && k !== r) return false;
    }
    for (var y = br; y < br + 3; y++) for (var x = bc; x < bc + 3; x++) {
      if (b[y * 9 + x] === n && y * 9 + x !== pos) return false;
    }
    return true;
  }

  function conflicts(b) {
    var bad = [];
    for (var p = 0; p < 81; p++) if (b[p] && !ok(b, p, b[p])) bad.push(p);
    return bad;
  }

  /* Used only when plain backtracking runs too long: pick the empty cell with the fewest options */
  function tightest(b) {
    var best = -1, bestN = 10;
    for (var p = 0; p < 81; p++) {
      if (b[p]) continue;
      var c = 0;
      for (var n = 1; n <= 9; n++) if (ok(b, p, n)) c++;
      if (c < bestN) { bestN = c; best = p; if (c <= 1) break; }
    }
    return best;
  }

  function solve(b, rec, smart) {
    var steps = 0, capped = false;
    function go() {
      var pos = smart ? tightest(b) : b.indexOf(0);
      if (pos === -1) return true;
      for (var n = 1; n <= 9; n++) {
        if (!ok(b, pos, n)) continue;
        if (++steps > STEP_CAP) { capped = true; return false; }
        b[pos] = n;
        if (rec && rec.length < REC_CAP) rec.push(pos * 10 + n);
        if (go()) return true;
        if (capped) return false;
        b[pos] = 0;
        if (rec && rec.length < REC_CAP) rec.push(pos * 10);
      }
      return false;
    }
    var solved = go();
    return { solved: solved, steps: steps, capped: capped };
  }

  function show(b) {
    cells.forEach(function (c, k) {
      if (!given[k]) { c.value = b[k] || ''; c.classList.toggle('is-solved', !!b[k]); }
    });
  }

  function run(watch) {
    unsolve(); clearMarks();
    var b = read();
    given = b.map(function (v) { return v > 0; });
    var bad = conflicts(b);
    if (bad.length) {
      bad.forEach(function (p) { cells[p].classList.add('is-conflict'); });
      say('The highlighted numbers repeat in a row, column or box. Change them and try again.', 'error');
      return;
    }
    var clues = given.filter(Boolean).length, rec = watch ? [] : null;
    var t0 = performance.now(), res = solve(b, rec), switched = false;
    if (res.capped) {
      b = read(); if (rec) rec.length = 0; switched = true;
      res = solve(b, rec, true);
    }
    var ms = performance.now() - t0;
    if (res.capped) { say('The search was stopped after ' + (STEP_CAP / 1e6) + ' million tries without an answer. Check the numbers and try again.', 'error'); return; }
    if (!res.solved) { say('No solution exists for these numbers.', 'error'); return; }
    var done = 'Solved from ' + clues + ' given numbers in ' + res.steps.toLocaleString('en-US') + ' tries (' + (ms < 1 ? 'under 1' : Math.round(ms)) + ' ms).';
    if (switched) done += ' Plain backtracking passed ' + (STEP_CAP / 1e6) + ' million tries on this puzzle, so the solver switched to filling the most constrained cell first.';
    if (!watch || reduce || rec.length >= REC_CAP) { show(b); say(done + (watch && rec.length >= REC_CAP ? ' The search is too long to replay.' : ''), 'ok'); return; }

    /* Replay the search: digits appear as they are tried and vanish when the solver steps back */
    var work = read(), idx = 0, per = Math.max(1, Math.ceil(rec.length / 420));
    cells.forEach(function (c) { c.readOnly = true; });
    say('Searching… watch digits disappear when the solver steps back.', '');
    (function frame() {
      for (var k = 0; k < per && idx < rec.length; k++, idx++) work[Math.floor(rec[idx] / 10)] = rec[idx] % 10;
      show(work);
      if (idx < rec.length) timer = requestAnimationFrame(frame);
      else { timer = null; cells.forEach(function (c) { c.readOnly = false; }); show(b); say(done, 'ok'); }
    })();
  }

  grid.addEventListener('input', function (e) {
    var c = e.target, v = c.value.replace(/[^1-9]/g, '').slice(-1);
    c.value = v;
    c.classList.remove('is-solved', 'is-conflict');
    say('', '');
    if (v) { var next = cells[+c.dataset.i + 1]; if (next) next.focus(); }
  });
  grid.addEventListener('keydown', function (e) {
    var i = +e.target.dataset.i, to = null;
    if (e.key === 'ArrowRight') to = i + 1;
    else if (e.key === 'ArrowLeft') to = i - 1;
    else if (e.key === 'ArrowDown') to = i + 9;
    else if (e.key === 'ArrowUp') to = i - 9;
    else if (e.key === 'Backspace' && !e.target.value) to = i - 1;
    if (to !== null && cells[to]) { e.preventDefault(); cells[to].focus(); }
  });
  grid.addEventListener('focusin', function (e) { if (e.target.select) e.target.select(); });

  document.getElementById('sudoku-solve').addEventListener('click', function () { run(false); });
  document.getElementById('sudoku-watch').addEventListener('click', function () { run(true); });
  document.getElementById('sudoku-clear').addEventListener('click', function () { load('0'.repeat(81)); say('Grid cleared. Type in the numbers from your puzzle.', ''); cells[0].focus(); });
  document.getElementById('sudoku-example').addEventListener('click', function () { load(EXAMPLE); say('Example loaded. This is the board from the Python script.', ''); });
  document.getElementById('sudoku-undo').addEventListener('click', function () { unsolve(); say('', ''); });

  load(EXAMPLE);
})();
