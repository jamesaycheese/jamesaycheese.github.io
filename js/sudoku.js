/* Sudoku solver and puzzle generator. The solver uses the same backtracking method as the
   Python version in the MATH-GAME repo: find the first empty cell, try 1 to 9, keep a digit
   that breaks no rule, and step back when no digit fits. Runs in the visitor's browser.

   Two modes:
   - free mode: the visitor types any puzzle and presses Solve.
   - puzzle mode: "New puzzle" makes a random puzzle with exactly one solution. The starting
     numbers are locked, the visitor fills in the rest, and "Check my answers" marks mistakes. */
(function () {
  var grid = document.getElementById('sudoku');
  if (!grid) return;
  var msg = document.getElementById('sudoku-msg');
  var EXAMPLE = '780400120600075009000601078007040260001050930904060005070300012120007400049206007';
  var STEP_CAP = 2000000, REC_CAP = 400000;
  var CLUES = { easy: 40, medium: 32, hard: 26 };
  var cells = [], given = [], timer = null;
  var puzzle = null, answer = null;   /* set only in puzzle mode */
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
  function locked(k) { return !!(puzzle && puzzle[k]); }
  function unlockAll() { cells.forEach(function (c, k) { c.readOnly = locked(k); }); }

  /* Put a board on the grid. asPuzzle locks the starting numbers. */
  function load(s, asPuzzle) {
    stop(); clearMarks();
    puzzle = asPuzzle ? s.split('').map(Number) : null;
    if (!asPuzzle) answer = null;
    cells.forEach(function (c, k) {
      c.value = s[k] === '0' ? '' : s[k];
      c.classList.toggle('is-given', locked(k));
      c.readOnly = locked(k);
    });
  }
  /* Drop anything the solver filled in */
  function unsolve() {
    stop();
    cells.forEach(function (c) { if (c.classList.contains('is-solved')) { c.value = ''; c.classList.remove('is-solved'); } });
    unlockAll();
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

  /* The empty cell with the fewest options. Used by the fallback solver and the generator. */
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

  /* ---------- puzzle generator ---------- */
  function shuffle(a) {
    for (var k = a.length - 1; k > 0; k--) { var j = Math.floor(Math.random() * (k + 1)), t = a[k]; a[k] = a[j]; a[j] = t; }
    return a;
  }
  /* A complete valid grid, built by backtracking with the digits tried in random order */
  function fullGrid() {
    var b = new Array(81).fill(0);
    (function go() {
      var pos = tightest(b);
      if (pos === -1) return true;
      var digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      for (var k = 0; k < 9; k++) {
        if (!ok(b, pos, digits[k])) continue;
        b[pos] = digits[k];
        if (go()) return true;
        b[pos] = 0;
      }
      return false;
    })();
    return b;
  }
  /* Counts solutions, stopping at two: one means the puzzle is fair */
  function countSolutions(b) {
    var found = 0;
    (function go() {
      var pos = tightest(b);
      if (pos === -1) { found++; return; }
      for (var n = 1; n <= 9 && found < 2; n++) {
        if (!ok(b, pos, n)) continue;
        b[pos] = n; go(); b[pos] = 0;
      }
    })();
    return found;
  }
  /* Remove numbers one at a time, keeping each removal only if the puzzle still has one solution */
  function generate(level) {
    var full = fullGrid(), b = full.slice(), left = 81, target = CLUES[level] || CLUES.medium;
    var order = shuffle(Array.from({ length: 81 }, function (_, k) { return k; }));
    for (var k = 0; k < 81 && left > target; k++) {
      var pos = order[k], keep = b[pos];
      b[pos] = 0;
      if (countSolutions(b.slice()) === 1) left--; else b[pos] = keep;
    }
    return { puzzle: b, answer: full, clues: left };
  }

  /* ---------- actions ---------- */
  function show(b) {
    cells.forEach(function (c, k) {
      if (!given[k]) { c.value = b[k] || ''; c.classList.toggle('is-solved', !!b[k]); }
    });
  }

  function run(watch) {
    unsolve(); clearMarks();
    /* In puzzle mode the solver starts from the locked numbers, not the visitor's guesses */
    var b = puzzle ? puzzle.slice() : read();
    given = b.map(function (v) { return v > 0; });
    if (puzzle) cells.forEach(function (c, k) { if (!given[k]) c.value = ''; });
    var bad = conflicts(b);
    if (bad.length) {
      bad.forEach(function (p) { cells[p].classList.add('is-conflict'); });
      say('The highlighted numbers repeat in a row, column or box. Change them and try again.', 'error');
      return;
    }
    var start = b.slice(), clues = given.filter(Boolean).length, rec = watch ? [] : null;
    var t0 = performance.now(), res = solve(b, rec), switched = false;
    if (res.capped) {
      b = start.slice(); if (rec) rec.length = 0; switched = true;
      res = solve(b, rec, true);
    }
    var ms = performance.now() - t0;
    if (res.capped) { say('The search was stopped after ' + (STEP_CAP / 1e6) + ' million tries without an answer. Check the numbers and try again.', 'error'); return; }
    if (!res.solved) { say('No solution exists for these numbers.', 'error'); return; }
    var done = 'Solved from ' + clues + ' given numbers in ' + res.steps.toLocaleString('en-US') + ' tries (' + (ms < 1 ? 'under 1' : Math.round(ms)) + ' ms).';
    if (switched) done += ' Plain backtracking passed ' + (STEP_CAP / 1e6) + ' million tries on this puzzle, so the solver switched to filling the most constrained cell first.';
    if (!watch || reduce || rec.length >= REC_CAP) { show(b); say(done + (watch && rec.length >= REC_CAP ? ' The search is too long to replay.' : ''), 'ok'); return; }

    /* Replay the search: digits appear as they are tried and vanish when the solver steps back */
    var work = start.slice(), idx = 0, per = Math.max(1, Math.ceil(rec.length / 420));
    cells.forEach(function (c) { c.readOnly = true; });
    say('Searching… watch digits disappear when the solver steps back.', '');
    (function frame() {
      for (var k = 0; k < per && idx < rec.length; k++, idx++) work[Math.floor(rec[idx] / 10)] = rec[idx] % 10;
      show(work);
      if (idx < rec.length) timer = requestAnimationFrame(frame);
      else { timer = null; unlockAll(); show(b); say(done, 'ok'); }
    })();
  }

  function newPuzzle() {
    var level = document.getElementById('sudoku-level').value, g = generate(level);
    load(g.puzzle.join(''), true);
    answer = g.answer;
    say('New ' + level + ' puzzle with ' + g.clues + ' starting numbers and exactly one solution. Fill in the empty cells, then press Check my answers.', '');
    var first = cells.filter(function (c) { return !c.readOnly; })[0];
    if (first) first.focus();
  }

  function check() {
    if (cells.some(function (c) { return c.classList.contains('is-solved'); })) {
      say('The solver\u2019s answer is showing. Press Hide answer to go back to playing.', '');
      return;
    }
    stop(); clearMarks();
    var b = read(), filled = b.filter(Boolean).length;
    if (!puzzle) {
      var bad = conflicts(b);
      bad.forEach(function (p) { cells[p].classList.add('is-conflict'); });
      say(bad.length ? 'The highlighted numbers repeat in a row, column or box.' : (filled === 81 ? 'Every row, column and box is complete. Solved.' : 'No repeats so far. Press New puzzle for a game with answers to check against.'), bad.length ? 'error' : 'ok');
      return;
    }
    var wrong = 0, empty = 0;
    for (var k = 0; k < 81; k++) {
      if (puzzle[k]) continue;
      if (!b[k]) empty++;
      else if (b[k] !== answer[k]) { wrong++; cells[k].classList.add('is-conflict'); }
    }
    if (!wrong && !empty) { say('Solved. Every number is correct.', 'ok'); return; }
    if (wrong) say(wrong + ' number' + (wrong > 1 ? 's are' : ' is') + ' wrong (highlighted)' + (empty ? ', and ' + empty + ' cell' + (empty > 1 ? 's are' : ' is') + ' still empty.' : '.'), 'error');
    else say('All correct so far. ' + empty + ' cell' + (empty > 1 ? 's' : '') + ' to go.', 'ok');
  }

  /* ---------- typing and keys ---------- */
  function step(from, dir) {
    for (var k = from + dir; k >= 0 && k < 81; k += dir) if (!cells[k].readOnly) return cells[k];
    return null;
  }
  grid.addEventListener('input', function (e) {
    var c = e.target;
    if (c.readOnly) return;
    var v = c.value.replace(/[^1-9]/g, '').slice(-1);
    c.value = v;
    c.classList.remove('is-solved', 'is-conflict');
    say('', '');
    if (v) { var next = step(+c.dataset.i, 1); if (next) next.focus(); }
  });
  grid.addEventListener('keydown', function (e) {
    var i = +e.target.dataset.i, to = null;
    if (e.key === 'ArrowRight') to = i + 1;
    else if (e.key === 'ArrowLeft') to = i - 1;
    else if (e.key === 'ArrowDown') to = i + 9;
    else if (e.key === 'ArrowUp') to = i - 9;
    else if (e.key === 'Backspace' && !e.target.value) { var prev = step(i, -1); if (prev) { e.preventDefault(); prev.focus(); } return; }
    if (to !== null && cells[to]) { e.preventDefault(); cells[to].focus(); }
  });
  grid.addEventListener('focusin', function (e) { if (e.target.select && !e.target.readOnly) e.target.select(); });

  document.getElementById('sudoku-solve').addEventListener('click', function () { run(false); });
  document.getElementById('sudoku-watch').addEventListener('click', function () { run(true); });
  document.getElementById('sudoku-new').addEventListener('click', newPuzzle);
  document.getElementById('sudoku-check').addEventListener('click', check);
  document.getElementById('sudoku-clear').addEventListener('click', function () { load('0'.repeat(81), false); say('Grid cleared. Type in the numbers from your own puzzle, then press Solve.', ''); cells[0].focus(); });
  document.getElementById('sudoku-example').addEventListener('click', function () { load(EXAMPLE, false); say('Example loaded. This is the board from the Python script.', ''); });
  document.getElementById('sudoku-undo').addEventListener('click', function () { unsolve(); say('', ''); });

  window.__sudoku = { generate: generate, countSolutions: countSolutions };
  load(EXAMPLE, false);
})();
