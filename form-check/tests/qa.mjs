// QA self-test for the analysis engine. Run: node tests/qa.mjs
// Feeds every exercise's own correct-form demo (and deliberately broken versions) through analyse().
import { analyse } from '../analysis.js';
import { EXERCISES, GROUPS } from '../exercises.js';
import { demoLandmarks, blendAt } from '../demo.js';
import { EX_TEXT } from '../i18n-ex.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('FAIL', msg); } };
const OPTS = { heightCm: 175, dumbbellKg: 10, count: 2 };

// Deterministic pseudo-random noise.
let seed = 42;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 - 0.5; };

function clip(ex, { fps = 15, dur = 21, mirror = false, noise = 0, drop = 0, scale = 4, kMax = 1, speed = 1 } = {}) {
  const frames = [];
  for (let t = 0; t < (ex.demo.hold ? 10 : dur); t += 1 / fps) {
    const k = blendAt(ex, t * speed) * kMax;
    let lm = demoLandmarks(ex, k, scale).map((p) => [p[0] + rnd() * noise, p[1] + rnd() * noise, p[2]]);
    if (mirror) lm = lm.map((p) => [200 * scale - p[0], p[1], p[2]]);
    frames.push({ t, lm: drop && Math.abs(rnd()) < drop / 2 ? null : lm });
  }
  return frames;
}
const run = (ex, o) => analyse(clip(ex, o), ex, { ...OPTS, view: ex.demo.view });
const expectedReps = (ex, dur = 21) => (ex.demo.twist ? null : Math.floor(dur / 4.0));

for (const ex of EXERCISES) {
  // 1. Correct form scores high, right rep count.
  const r = run(ex);
  ok(!r.error, `${ex.id}: error ${r.error}`);
  ok(r.score >= 95, `${ex.id}: clean demo scored ${r.score}`);
  if (!ex.hold && !ex.demo.twist) ok(r.reps.length === expectedReps(ex), `${ex.id}: ${r.reps.length} reps, expected ${expectedReps(ex)}`);
  ok(r.reps.every((x) => x.checks.every((c) => Number.isFinite(c.value) || c.variant)), `${ex.id}: non-finite check value`);

  // 1b. Height left blank: form score and reps still work; distance/speed/power are hidden.
  const nh = analyse(clip(ex), ex, { ...OPTS, heightCm: NaN, view: ex.demo.view });
  ok(!nh.error && nh.score >= 95 && nh.reps.length === r.reps.length, `${ex.id}: no height ${nh.score}/${nh.reps?.length} vs ${r.score}/${r.reps.length} (${nh.error || ''})`);
  ok(nh.metrics === false, `${ex.id}: metrics should be hidden without height`);

  // 2. Lifter facing the other way gives the same result.
  if (ex.demo.view === 'side') {
    const m = run(ex, { mirror: true });
    ok(!m.error && Math.abs(m.score - r.score) <= 3 && m.reps.length === r.reps.length, `${ex.id}: mirrored ${m.score}/${m.reps?.length} vs ${r.score}/${r.reps.length}`);
  }
  // 3. Realistic jitter (about 1 cm) and 10% missed frames must not break rep counting.
  const n = run(ex, { noise: 4, drop: 0.1 });
  ok(!n.error && n.reps.length === r.reps.length, `${ex.id}: noisy clip found ${n.reps?.length} reps vs ${r.reps.length} (${n.error || ''})`);
  ok(!n.error && n.score >= 80, `${ex.id}: noisy clip scored ${n.score}`);
  // 4. Other frame rates and a person filmed smaller in frame.
  const f = run(ex, { fps: 12, scale: 2.5 });
  ok(!f.error && f.reps.length === r.reps.length && f.score >= 90, `${ex.id}: 12fps/small ${f.score}/${f.reps?.length}`);
  // 5. Half range of motion must be penalised (or not counted as a rep at all).
  if (!ex.hold && !ex.demo.twist) {
    const h = run(ex, { kMax: 0.5 });
    ok(h.error === 'noReps' || h.score < r.score, `${ex.id}: half-range reps scored ${h.score} (clean ${r.score})`);
  }
  // 6. Rushed reps (3x speed) must flag tempo where tempo is checked.
  if (ex.checks.some((c) => c.id === 'tempo')) {
    const q = run(ex, { speed: 3, fps: 30, dur: 8 });
    const tempo = q.reps?.flatMap((x) => x.checks).filter((c) => c.id === 'tempo') || [];
    ok(tempo.length && tempo.every((c) => c.status !== 'good'), `${ex.id}: rushed reps not flagged (${tempo.map((c) => c.value.toFixed(2))})`);
  }
  // 7. Text exists in all four languages.
  for (const key of [`ex_${ex.id}`, ...ex.checks.flatMap((c) => [`ck_${c.id}`, `tip_${c.id}`])]) {
    ok(EX_TEXT[key]?.length === 4 && EX_TEXT[key].every(Boolean), `${ex.id}: missing text ${key}`);
  }
  ok(GROUPS.includes(ex.group), `${ex.id}: bad group`);
}

// 8. Swinging the upper body must be caught wherever "torso stays still" is checked (side view).
for (const ex of EXERCISES.filter((e) => e.demo.view === 'side' && e.checks.some((c) => c.id === 'torsoStill' && (!c.view || c.view === 'side')))) {
  const frames = clip(ex).map((f, i) => {
    const k = blendAt(ex, f.t), lm = f.lm.map((p) => p.slice());
    const a = (-25 * k * Math.PI) / 180, hx = lm[23][0], hy = lm[23][1];
    for (const j of [0, 11, 12, 13, 14, 15, 16]) {
      const dx = lm[j][0] - hx, dy = lm[j][1] - hy;
      lm[j][0] = hx + dx * Math.cos(a) - dy * Math.sin(a); lm[j][1] = hy + dx * Math.sin(a) + dy * Math.cos(a);
    }
    return { t: f.t, lm };
  });
  const r = analyse(frames, ex, { ...OPTS, view: 'side' });
  const st = r.reps?.flatMap((x) => x.checks).filter((c) => c.id === 'torsoStill') || [];
  ok(st.length && st.every((c) => c.status === 'bad'), `${ex.id}: 25° torso swing not flagged (${r.error || st.map((c) => c.status)})`);
}

// 9. Uneven arms must be caught in front-view exercises that check symmetry or level hands.
for (const ex of EXERCISES.filter((e) => e.demo.view === 'front' && e.checks.some((c) => ['symmetry', 'level'].includes(c.id)))) {
  const frames = clip(ex).map((f) => {
    const k = blendAt(ex, f.t), lm = f.lm.map((p) => p.slice());
    for (const j of [13, 15]) lm[j][1] += 60 * k; // left elbow and wrist lag 15 cm at the peak
    return { t: f.t, lm };
  });
  const r = analyse(frames, ex, { ...OPTS, view: 'front' });
  const st = r.reps?.flatMap((x) => x.checks).filter((c) => ['symmetry', 'level'].includes(c.id)) || [];
  ok(st.length && st.some((c) => c.status !== 'good'), `${ex.id}: uneven arms not flagged (${r.error || ''})`);
}

// Empty / unusable input.
const ex0 = EXERCISES[0];
ok(analyse([], ex0, OPTS).error === 'noPerson', 'empty video should be noPerson');
ok(analyse(Array.from({ length: 60 }, (_, i) => ({ t: i / 15, lm: null })), ex0, OPTS).error === 'noPerson', 'no detections should be noPerson');
const still = Array.from({ length: 90 }, (_, i) => ({ t: i / 15, lm: demoLandmarks(ex0, 0) }));
ok(analyse(still, ex0, { ...OPTS, view: 'side' }).error === 'noReps', 'standing still should be noReps');

// Exercise search box: names in all 4 languages, body parts and muscles.
const { searchExercises, missingKeys } = await import('../i18n.js');
const ids = (q) => searchExercises(EXERCISES, q).map((e) => e.id);
const armIds = EXERCISES.filter((e) => e.group === 'arms').map((e) => e.id);
for (const q of ['arm', '手臂', 'แขน']) ok(armIds.every((id, i) => ids(q)[i] === id), `search "${q}" should list the Arms section first: ${ids(q)}`);
ok(ids('biceps')[0] === 'barbellCurl', `search "biceps": ${ids('biceps')}`);
ok(ids('pull up').includes('assistedPullup') && ids('pullup').includes('assistedPullup'), 'search "pull up"');
ok(ids('哑铃侧平举')[0] === 'lateralRaise' && ids('啞鈴側平舉')[0] === 'lateralRaise', 'search Chinese name');
ok(ids('ก้น').includes('hipThrust'), 'search Thai glutes');
ok(ids('zzzz').length === 0 && ids('').length === EXERCISES.length, 'search empty / no match');
for (const ex of EXERCISES) ok(ids(EX_TEXT[`ex_${ex.id}`][0]).includes(ex.id), `search finds ${ex.id} by its own name`);
for (const [l, miss] of Object.entries(missingKeys())) ok(!miss.length, `${l} missing UI text: ${miss}`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
