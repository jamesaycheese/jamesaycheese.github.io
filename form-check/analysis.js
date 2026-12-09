// Generic form analysis driven by the exercise definitions in exercises.js.
// Pure functions, no DOM. Input frames come from MediaPipe Pose:
// frame = { t: seconds, lm: [[xPx, yPx, visibility] x 33] | null }

export const P = {
  NOSE: 0, LSH: 11, RSH: 12, LEL: 13, REL: 14, LWR: 15, RWR: 16,
  LHIP: 23, RHIP: 24, LKN: 25, RKN: 26, LAN: 27, RAN: 28,
  LHE: 29, RHE: 30, LFI: 31, RFI: 32,
};
export const PTS = { good: 100, warn: 65, bad: 30 };
const G = 9.81;

const deg = (r) => (r * 180) / Math.PI;
export const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.min(a[2], b[2])];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const median = (arr) => {
  const s = arr.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return NaN;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const quantile = (arr, q) => {
  const s = arr.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))] : NaN;
};
// Signed angle of vector a->b from straight up (+ = toward +x).
const fromUp = (a, b) => deg(Math.atan2(b[0] - a[0], -(b[1] - a[1])));
// Angle of vector a->b from straight down, 0..180.
const fromDown = (a, b) => Math.abs(deg(Math.atan2(b[0] - a[0], b[1] - a[1])));
const jointAngle = (a, b, c) => {
  const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]];
  const d = Math.hypot(...v1) * Math.hypot(...v2);
  return d ? deg(Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / d)))) : NaN;
};

export function grade(v, spec) {
  if (!Number.isFinite(v)) return 'none';
  if (spec.band) {
    const [[gl, gh], [wl, wh]] = spec.band;
    return v >= gl && v <= gh ? 'good' : v >= wl && v <= wh ? 'warn' : 'bad';
  }
  const [good, warn] = spec.lim;
  if (good > warn) return v >= good ? 'good' : v >= warn ? 'warn' : 'bad';
  return v <= good ? 'good' : v <= warn ? 'warn' : 'bad';
}

// Fill gaps by interpolation, then smooth with a centred moving average.
export function cleanFrames(frames, win = 5) {
  const n = frames.length;
  if (frames.filter((f) => f.lm).length < 5) return null;
  const out = frames.map((f) => ({ t: f.t, lm: f.lm ? f.lm.map((p) => p.slice()) : null }));
  for (let i = 0; i < n; i++) {
    if (out[i].lm) continue;
    let a = -1, b = -1;
    for (let j = i - 1; j >= 0; j--) if (frames[j].lm) { a = j; break; }
    for (let j = i + 1; j < n; j++) if (frames[j].lm) { b = j; break; }
    if (a < 0) out[i].lm = frames[b].lm.map((p) => p.slice());
    else if (b < 0) out[i].lm = frames[a].lm.map((p) => p.slice());
    else {
      const w = (i - a) / (b - a);
      out[i].lm = frames[a].lm.map((p, k) => [p[0] + (frames[b].lm[k][0] - p[0]) * w, p[1] + (frames[b].lm[k][1] - p[1]) * w, Math.min(p[2], frames[b].lm[k][2])]);
    }
  }
  const half = Math.floor(win / 2);
  return out.map((f, i) => ({
    t: f.t,
    lm: f.lm.map((p, k) => {
      let sx = 0, sy = 0, c = 0;
      for (let j = Math.max(0, i - half); j <= Math.min(n - 1, i + half); j++) { sx += out[j].lm[k][0]; sy += out[j].lm[k][1]; c++; }
      return [sx / c, sy / c, p[2]];
    }),
  }));
}

function detectView(F) {
  const r = F.map((f) => {
    const torso = dist(mid(f.lm[P.LSH], f.lm[P.RSH]), mid(f.lm[P.LHIP], f.lm[P.RHIP]));
    return torso ? dist(f.lm[P.LSH], f.lm[P.RSH]) / torso : NaN;
  });
  return median(r) > 0.42 ? 'front' : 'side';
}

function bodyScale(F, heightCm) {
  // Standing with heels visible: the nose is about 90% of height above the heels.
  const vis = F.filter((f) => f.lm[P.LHE][2] > 0.5 && f.lm[P.RHE][2] > 0.5 && f.lm[P.NOSE][2] > 0.5);
  if (vis.length > F.length * 0.4) {
    const px = median(vis.map((f) => (f.lm[P.LHE][1] + f.lm[P.RHE][1]) / 2 - f.lm[P.NOSE][1]));
    const torso = median(vis.map((f) => dist(mid(f.lm[P.LSH], f.lm[P.RSH]), mid(f.lm[P.LHIP], f.lm[P.RHIP]))));
    // Only trust it if the person is upright (nose-to-heel span much bigger than the torso).
    if (px > torso * 2.4) return { cmPerPx: heightCm / (px / 0.9), approx: false };
  }
  // Otherwise use segment lengths, which do not depend on posture:
  // shoulder-hip ~0.30 H, hip-knee ~0.245 H, upper arm ~0.186 H.
  const est = F.map((f) => {
    const torso = dist(mid(f.lm[P.LSH], f.lm[P.RSH]), mid(f.lm[P.LHIP], f.lm[P.RHIP])) / 0.3;
    const thigh = Math.max(dist(f.lm[P.LHIP], f.lm[P.LKN]), dist(f.lm[P.RHIP], f.lm[P.RKN])) / 0.245;
    const arm = Math.max(dist(f.lm[P.LSH], f.lm[P.LEL]), dist(f.lm[P.RSH], f.lm[P.REL])) / 0.186;
    return Math.max(torso, thigh, arm);
  });
  return { cmPerPx: heightCm / quantile(est, 0.8), approx: true };
}

export function sidePoints(lm, side) {
  return side === 'L'
    ? { sh: lm[P.LSH], el: lm[P.LEL], wr: lm[P.LWR], hip: lm[P.LHIP], kn: lm[P.LKN], an: lm[P.LAN], he: lm[P.LHE], fi: lm[P.LFI] }
    : { sh: lm[P.RSH], el: lm[P.REL], wr: lm[P.RWR], hip: lm[P.RHIP], kn: lm[P.RKN], an: lm[P.RAN], he: lm[P.RHE], fi: lm[P.RFI] };
}

// Every measure an exercise can use, per frame.
function measureFrame(lm, ctx) {
  const { cmPerPx: k, torsoPx, shW, hipW, dir } = ctx;
  const shM = mid(lm[P.LSH], lm[P.RSH]), hipM = mid(lm[P.LHIP], lm[P.RHIP]);
  const m = {};
  if (ctx.view === 'side') {
    const s = sidePoints(lm, ctx.side);
    m.elbow = jointAngle(s.sh, s.el, s.wr);
    m.shoulder = jointAngle(s.hip, s.sh, s.el);
    m.hip = jointAngle(s.sh, s.hip, s.kn);
    m.knee = jointAngle(s.hip, s.kn, s.an);
    m.torso = fromUp(s.hip, s.sh) * dir;              // + = leaning forward
    m.forearm = fromUp(s.el, s.wr) * dir;             // + = wrist ahead of elbow
    m.forearmCm = (s.wr[0] - s.el[0]) * dir * k;
    m.armTop = fromUp(s.sh, s.wr) * dir;
    m.upperArm = -fromUp(s.el, s.sh) * dir;           // 0 = hanging straight down
    m.armRaise = fromDown(s.sh, s.wr);
    m.shin = fromUp(s.an, s.kn) * dir;
    m.bodyLine = jointAngle(s.sh, s.hip, s.an);
    m.midfootCm = (s.wr[0] - (s.he[0] + s.fi[0]) / 2) * dir * k;
    m.wristLegCm = (s.wr[0] - s.kn[0]) * dir * k;
    m.elbowDrop = (s.el[1] - s.sh[1]) / torsoPx;
    m.h = (s.sh[1] - s.wr[1]) * k;
    m.wx = s.wr[0]; m.wy = s.wr[1];
    m.hipY = s.hip[1] * k;
  } else {
    const arm = (sh, el, wr) => {
      const out = Math.sign(el[0] - shM[0]) || 1;
      return {
        elbow: jointAngle(sh, el, wr),
        forearm: fromUp(el, wr) * out,                  // + = flared out, - = toward centre
        forearmCm: (wr[0] - el[0]) * out * k,
        armTop: fromUp(sh, wr) * out,
        armRaise: fromDown(sh, wr),
        upperArm: fromDown(sh, el),
        elbowDrop: (el[1] - sh[1]) / torsoPx,
        h: (sh[1] - wr[1]) * k,
      };
    };
    const L = arm(lm[P.LSH], lm[P.LEL], lm[P.LWR]), R = arm(lm[P.RSH], lm[P.REL], lm[P.RWR]);
    const bigger = (a, b) => (Math.abs(a) >= Math.abs(b) ? a : b);
    Object.assign(m, {
      L, R,
      elbow: (L.elbow + R.elbow) / 2,
      forearm: bigger(L.forearm, R.forearm),
      forearmCm: Math.abs(L.forearm) >= Math.abs(R.forearm) ? L.forearmCm : R.forearmCm,
      armTop: bigger(L.armTop, R.armTop),
      armRaise: (L.armRaise + R.armRaise) / 2,
      symRaise: Math.abs(L.armRaise - R.armRaise),
      upperArm: (L.upperArm + R.upperArm) / 2,
      elbowDrop: (L.elbowDrop + R.elbowDrop) / 2,
      h: (L.h + R.h) / 2,
      level: Math.abs(lm[P.LWR][1] - lm[P.RWR][1]) * k,
      torso: fromUp(hipM, shM),
      knee: Math.min(jointAngle(lm[P.LHIP], lm[P.LKN], lm[P.LAN]), jointAngle(lm[P.RHIP], lm[P.RKN], lm[P.RAN])),
      hip: (jointAngle(lm[P.LSH], lm[P.LHIP], lm[P.LKN]) + jointAngle(lm[P.RSH], lm[P.RHIP], lm[P.RKN])) / 2,
      bodyLine: (jointAngle(lm[P.LSH], lm[P.LHIP], lm[P.LAN]) + jointAngle(lm[P.RSH], lm[P.RHIP], lm[P.RAN])) / 2,
      handsGap: Math.abs(lm[P.LWR][0] - lm[P.RWR][0]) / shW,
      kneeGap: Math.abs(lm[P.LKN][0] - lm[P.RKN][0]) / hipW,
      twist: ((lm[P.LWR][0] + lm[P.RWR][0]) / 2 - hipM[0]) / shW,
      hipY: hipM[1] * k,
      wx: (lm[P.LWR][0] + lm[P.RWR][0]) / 2, wy: (lm[P.LWR][1] + lm[P.RWR][1]) / 2,
    });
  }
  return m;
}

const UNIT_RANGE = { '°': 20, cm: 12, '×': 0.3 };
function findReps(sig, t, minRange) {
  const lo = quantile(sig, 0.08), hi = quantile(sig, 0.92);
  const range = hi - lo;
  if (!(range > minRange)) return [];
  const topT = lo + 0.7 * range, botT = lo + 0.35 * range;
  const reps = [];
  let state = 'down', lastBottom = 0, topIdx = -1;
  for (let i = 0; i < sig.length; i++) {
    if (state === 'down') {
      if (sig[i] < sig[lastBottom] || sig[lastBottom] > botT) lastBottom = i;
      if (sig[i] > topT && sig[lastBottom] <= botT) { state = 'up'; topIdx = i; }
    } else {
      if (sig[i] > sig[topIdx]) topIdx = i;
      if (sig[i] < botT) {
        let end = i;
        while (end + 1 < sig.length && sig[end + 1] <= sig[end]) end++;
        let start = lastBottom;
        while (start + 1 < topIdx && sig[start + 1] - sig[lastBottom] < 0.04 * range) start++;
        const plateau = [];
        for (let k = start; k <= end; k++) if (sig[k] >= sig[topIdx] - 0.06 * range) plateau.push(k);
        reps.push({ start, top: topIdx, end, lockStart: plateau[0], lockEnd: plateau[plateau.length - 1] });
        state = 'down'; lastBottom = end; i = end;
      }
    }
  }
  return reps.filter((r) => t[r.end] - t[r.start] >= 0.6);
}

export function applicableChecks(ex, view) {
  return ex.checks.filter((c) => !c.view || c.view === view);
}

function evalCheck(c, r, F) {
  const val = (i) => { const v = F[i].m[c.m]; return c.abs ? Math.abs(v) : v; };
  let value;
  if (c.at === 'start') {
    value = (val(r.start) + val(Math.min(r.end, r.start + 1))) / 2;
  } else if (c.at === 'peak') {
    const a = r.lockStart ?? r.top, b = r.lockEnd ?? r.top;
    const vals = []; for (let i = a; i <= b; i++) vals.push(val(i));
    value = median(vals);
  } else {
    const vals = []; for (let i = r.start; i <= r.end; i++) vals.push(F[i].m[c.m]);
    if (c.agg === 'min') value = Math.min(...vals);
    else if (c.agg === 'max') value = Math.max(...vals);
    else if (c.agg === 'absmax') value = Math.max(...vals.map(Math.abs));
    else if (c.agg === 'range') value = Math.max(...vals) - Math.min(...vals);
  }
  return { id: c.id, m: c.m, unit: c.unit, value, status: grade(value, c) };
}

function pressDepth(r, F) {
  const drop = Math.max(F[r.start].m.elbowDrop, F[Math.min(r.end, r.start + 1)].m.elbowDrop);
  let variant, status;
  if (drop < -0.08) { variant = 'shallow'; status = 'warn'; }
  else if (drop <= 0.15) { variant = 'A'; status = 'good'; }
  else if (drop <= 0.45) { variant = 'B'; status = 'good'; }
  else { variant = 'deep'; status = 'warn'; }
  return { id: 'pressDepth', value: drop, status, variant };
}

function evaluateRep(r, F, ex, ctx, opts) {
  const checks = applicableChecks(ex, ctx.view).map((c) => {
    if (c.id === 'pressDepth') return pressDepth(r, F);
    if (c.id === 'tempo') {
      const v = ex.ecc === 'toPeak' ? F[r.lockStart ?? r.top].t - F[r.start].t : F[r.end].t - F[r.lockEnd ?? r.top].t;
      return { id: 'tempo', unit: 's', value: v, status: grade(v, c) };
    }
    if (c.m === 'twistBalance') {
      const vals = []; for (let i = r.start; i <= r.end; i++) vals.push(F[i].m.twist);
      const mx = Math.max(...vals), mn = Math.min(...vals);
      const v = Math.abs(mx + mn) / Math.max(0.01, mx - mn);
      return { id: c.id, unit: '×', value: v, status: grade(v, c) };
    }
    if (c.m === 'hipDrop') {
      let v = 0; for (let i = r.start; i <= r.end; i++) v = Math.max(v, F[i].m.hipY - F[r.start].m.hipY);
      return { id: c.id, m: 'hipDrop', unit: 'cm', value: v, status: grade(v, c) };
    }
    return evalCheck(c, r, F);
  });
  // Working (concentric) and lowering (eccentric) phases.
  const pk = r.lockStart ?? r.top, pkEnd = r.lockEnd ?? r.top;
  const [c0, c1] = ex.ecc === 'toPeak' ? [pkEnd, r.end] : [r.start, pk];
  const upS = F[c1].t - F[c0].t;
  const downS = ex.ecc === 'toPeak' ? F[pk].t - F[r.start].t : F[r.end].t - F[pkEnd].t;
  const dy = Math.abs(F[c1].m.wy - F[c0].m.wy) * ctx.cmPerPx;
  let path = 0, peakV = 0;
  for (let i = c0 + 1; i <= c1; i++) {
    path += Math.hypot(F[i].m.wx - F[i - 1].m.wx, F[i].m.wy - F[i - 1].m.wy) * ctx.cmPerPx;
    peakV = Math.max(peakV, F[i].sp || 0);
  }
  const meanV = upS > 0 ? path / 100 / upS : 0;
  const mass = (opts.dumbbellKg || 0) * (opts.count || 1);
  const score = Math.round(checks.reduce((s, c) => s + (PTS[c.status] ?? 100), 0) / Math.max(1, checks.length));
  return {
    ...r, checks, score,
    tStart: F[r.start].t, tTop: F[r.top].t, tEnd: F[r.end].t,
    romCm: path, upS, downS, meanV, peakV,
    meanW: upS > 0 ? (mass * G * dy) / 100 / upS : 0,
  };
}

// Live status of each check at a frame (used to colour the skeleton).
function liveStatus(ex, ctx, F, i, rep, sig, peakT) {
  const out = {};
  const f = F[i];
  const base = rep ? F[rep.start].m : F[0].m;
  const nearPeak = sig[i] >= peakT;
  const nearStart = rep ? f.phase < 0.2 || f.phase > 0.9 : true;
  for (const c of applicableChecks(ex, ctx.view)) {
    if (!c.m || c.m === 'twistBalance') continue;
    let v = c.m === 'hipDrop' ? Math.max(0, f.m.hipY - base.hipY) : f.m[c.m];
    if (!Number.isFinite(v)) continue;
    const higherBetter = c.lim && c.lim[0] > c.lim[1];
    let st;
    if (c.at === 'start') st = nearStart ? grade(c.abs ? Math.abs(v) : v, c) : 'none';
    else if (c.at === 'peak') st = nearPeak ? grade(c.abs ? Math.abs(v) : v, c) : 'none';
    else if (c.at === 'all') st = grade(c.abs ? Math.abs(v) : v, c);
    else if (c.agg === 'range') st = grade(Math.abs(v - base[c.m]), c);
    else if (c.agg === 'absmax') st = grade(Math.abs(v), c);
    // "Reach at least X" checks only mean something near the end of the movement.
    else if (c.agg === 'max' && higherBetter) st = nearPeak ? grade(v, c) : 'none';
    else st = grade(v, c);
    out[c.id] = { st, m: c.m };
  }
  return out;
}

/**
 * Analyse one video for one exercise.
 * opts: { heightCm (optional), dumbbellKg, count, view: 'auto'|'front'|'side' }
 * result.metrics: true when distance, speed and power are trustworthy (height given, full body visible).
 */
export function analyse(rawFrames, ex, opts) {
  const detected = rawFrames.filter((f) => f.lm).length;
  if (detected < Math.max(8, rawFrames.length * 0.3)) return { error: 'noPerson' };
  const F = cleanFrames(rawFrames);
  if (!F) return { error: 'noPerson' };
  const view = opts.view && opts.view !== 'auto' ? opts.view : detectView(F);
  const vis = (s) => median(F.map((f) => (s === 'L'
    ? f.lm[P.LSH][2] + f.lm[P.LEL][2] + f.lm[P.LWR][2] + f.lm[P.LHIP][2] + f.lm[P.LKN][2]
    : f.lm[P.RSH][2] + f.lm[P.REL][2] + f.lm[P.RWR][2] + f.lm[P.RHIP][2] + f.lm[P.RKN][2])));
  const side = vis('L') >= vis('R') ? 'L' : 'R';
  // Facing direction: toes vs heels when clear, otherwise nose vs shoulders.
  const noseDir = median(F.map((f) => f.lm[P.NOSE][0] - mid(f.lm[P.LSH], f.lm[P.RSH])[0]));
  const toeDir = median(F.map((f) => (f.lm[P.LFI][0] + f.lm[P.RFI][0]) / 2 - (f.lm[P.LHE][0] + f.lm[P.RHE][0]) / 2));
  const dir = Math.sign(Math.abs(toeDir) > 5 ? toeDir : noseDir) || 1;
  // Height is optional. Without it, a typical height sets the scale so the cm-based
  // form checks still work, but distance, speed and power are not shown.
  const heightGiven = opts.heightCm > 100 && opts.heightCm < 240;
  const { cmPerPx, approx } = bodyScale(F, heightGiven ? opts.heightCm : 170);
  const torsoPx = median(F.map((f) => dist(mid(f.lm[P.LSH], f.lm[P.RSH]), mid(f.lm[P.LHIP], f.lm[P.RHIP]))));
  const shW = Math.max(1, quantile(F.map((f) => dist(f.lm[P.LSH], f.lm[P.RSH])), 0.8));
  const hipW = Math.max(1, quantile(F.map((f) => dist(f.lm[P.LHIP], f.lm[P.RHIP])), 0.8));
  const ctx = { view, side, dir, cmPerPx, torsoPx, shW, hipW };

  F.forEach((f) => { f.m = measureFrame(f.lm, ctx); });
  F.forEach((f, i) => {
    const a = F[Math.max(0, i - 1)], b = F[Math.min(F.length - 1, i + 1)];
    const dt = b.t - a.t;
    f.v = dt > 0 ? -((b.m.wy - a.m.wy) * cmPerPx) / 100 / dt : 0;
    f.sp = dt > 0 ? (Math.hypot(b.m.wx - a.m.wx, b.m.wy - a.m.wy) * cmPerPx) / 100 / dt : 0;
  });
  const t = F.map((f) => f.t);
  const used = applicableChecks(ex, view);
  let reps = [], sig;

  if (ex.hold) {
    // Holds: one block covering the clip; each check scored by share of time in the green.
    sig = F.map(() => 0);
    const step = F.length > 1 ? F[1].t - F[0].t : 0;
    const checks = used.map((c) => {
      const vals = F.map((f) => (c.abs ? Math.abs(f.m[c.m]) : f.m[c.m]));
      const st = vals.map((v) => grade(v, c));
      const share = (s) => st.filter((x) => x === s).length / st.length;
      const pts = share('good') * 100 + share('warn') * 65 + share('bad') * 30;
      return {
        id: c.id, m: c.m, unit: c.unit, value: median(vals), pctGood: Math.round(share('good') * 100), pts,
        status: share('good') >= 0.8 ? 'good' : share('bad') <= 0.3 ? 'warn' : 'bad',
      };
    });
    const line = used[0];
    const okFrames = F.filter((f) => grade(line.abs ? Math.abs(f.m[line.m]) : f.m[line.m], line) !== 'bad').length;
    const mid0 = Math.floor(F.length / 2);
    reps = [{
      n: 1, start: 0, top: mid0, end: F.length - 1, checks, hold: true,
      score: Math.round(checks.reduce((s, c) => s + c.pts, 0) / Math.max(1, checks.length)),
      tStart: 0, tTop: F[mid0].t, tEnd: F[F.length - 1].t,
      holdS: okFrames * step, romCm: 0, upS: 0, downS: 0, meanV: 0, peakV: 0, meanW: 0,
    }];
  } else {
    sig = F.map((f) => ex.driver.sign * f.m[ex.driver.m]);
    const unit = (ex.checks.find((c) => c.m === ex.driver.m) || {}).unit || '°';
    const minRange = ex.minRange ?? (ex.driver.m === 'h' ? 12 : UNIT_RANGE[unit] ?? 20);
    reps = findReps(sig, t, minRange).map((r) => evaluateRep(r, F, ex, ctx, opts));
    reps.forEach((r, i) => { r.n = i + 1; });
  }

  const lo = quantile(sig, 0.08), hi = quantile(sig, 0.92);
  const peakT = ex.hold ? Infinity : lo + 0.8 * (hi - lo);
  F.forEach((f, i) => {
    const rep = reps.find((r) => i >= r.start && i <= r.end);
    f.rep = rep ? rep.n : 0;
    f.phase = rep ? (i - rep.start) / Math.max(1, rep.end - rep.start) : 0;
    f.s = liveStatus(ex, ctx, F, i, rep && !rep.hold ? rep : null, sig, peakT);
  });

  const best = reps.length ? reps.reduce((a, b) => (b.score > a.score ? b : a)) : null;
  const worst = reps.length ? reps.reduce((a, b) => (b.score < a.score ? b : a)) : null;
  const score = reps.length ? Math.round(reps.reduce((s, r) => s + r.score, 0) / reps.length) : 0;
  const vBest = reps.length ? Math.max(...reps.map((r) => r.meanV)) : 0;
  const vLast = reps.length ? reps[reps.length - 1].meanV : 0;

  const tally = {};
  for (const r of reps) for (const c of r.checks) {
    tally[c.id] ??= { id: c.id, good: 0, warn: 0, bad: 0, n: 0 };
    tally[c.id][c.status] = (tally[c.id][c.status] || 0) + 1;
    tally[c.id].n++;
  }
  const summary = Object.values(tally).map((x) => ({
    ...x, status: x.bad / x.n >= 0.34 ? 'bad' : (x.bad + x.warn) / x.n >= 0.34 ? 'warn' : 'good',
  }));
  const variants = [...new Set(reps.map((r) => r.checks.find((c) => c.id === 'pressDepth')?.variant).filter(Boolean))];

  return {
    exercise: ex.id, view, side, dir, cmPerPx, scaleApprox: approx, metrics: heightGiven && !approx, frames: F, reps, hold: !!ex.hold,
    best: best?.n, worst: worst?.n, score, summary, variants,
    velocityLossPct: !ex.hold && vBest > 0 && reps.length > 2 ? Math.max(0, Math.round((1 - vLast / vBest) * 100)) : 0,
    duration: F[F.length - 1].t,
    error: reps.length ? null : 'noReps',
  };
}

// Ghost: the best rep's pose at the same phase, moved onto the current shoulders.
export function ghostPose(res, i) {
  const F = res.frames, f = F[i];
  if (!res.best || !f.rep || res.hold) return null;
  const b = res.reps[res.best - 1];
  const j = Math.round(b.start + f.phase * (b.end - b.start));
  const g = F[Math.min(F.length - 1, Math.max(0, j))].lm;
  const a1 = mid(f.lm[P.LSH], f.lm[P.RSH]), a2 = mid(g[P.LSH], g[P.RSH]);
  const h1 = mid(f.lm[P.LHIP], f.lm[P.RHIP]), h2 = mid(g[P.LHIP], g[P.RHIP]);
  const k = dist(a1, h1) / (dist(a2, h2) || 1);
  return g.map((p) => [a1[0] + (p[0] - a2[0]) * k, a1[1] + (p[1] - a2[1]) * k, p[2]]);
}
