// Animated stick-figure demos of correct form, drawn from the poses in exercises.js.
// Coordinates live in a 200 x 200 box; the figure faces right in side views.

const LEN = { T: 48, UA: 28, FA: 25, TH: 40, SH: 40, FOOT: 14 };
const GROUND = 188;
const v = (a, l) => { const r = (a * Math.PI) / 180; return [Math.sin(r) * l, -Math.cos(r) * l]; };
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));

// Blend factor (0 = pose A, 1 = pose B) at time t seconds.
export function blendAt(ex, t) {
  const d = ex.demo;
  if (d.hold) return 0.5 + 0.5 * Math.sin(t * 1.5);
  if (d.twist) return 0.5 + 0.5 * Math.sin(t * 2.4);
  // Pause, 1.2 s working phase, pause, 2 s controlled return.
  // (Squat-type moves lower first, so their slow half comes first.)
  const [a, b] = ex.ecc === 'toPeak' ? [2.0, 1.2] : [1.2, 2.0];
  const cyc = 0.8 + a + b, x = t % cyc;
  if (x < 0.4) return 0;
  if (x < 0.4 + a) return ease((x - 0.4) / a);
  if (x < 0.8 + a) return 1;
  return 1 - ease((x - 0.8 - a) / b);
}

function mix(A, B, k) {
  const o = {};
  for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) o[key] = lerp(A[key] ?? B[key], B[key] ?? A[key], k);
  return o;
}

// Side view pose -> points.
export function sidePose(d, k) {
  const p = mix(d.A, d.B, k);
  let hip, sh;
  if (d.root === 'ankle') {
    const an = d.rootPos || [100, GROUND - 2];
    hip = sub(sub(an, v(p.SH, LEN.SH)), v(p.TH, LEN.TH));
  } else if (d.root === 'wrist') {
    const wr = d.rootPos;
    sh = sub(sub(wr, v(p.FA, LEN.FA)), v(p.UA, LEN.UA));
    hip = sub(sh, v(p.T, LEN.T));
  } else {
    hip = d.rootPos || [95, 128];
  }
  sh = add(hip, v(p.T, LEN.T));
  const el = add(sh, v(p.UA, LEN.UA));
  const wr = add(el, v(p.FA, LEN.FA));
  const kn = add(hip, v(p.TH, LEN.TH));
  const an = add(kn, v(p.SH, LEN.SH));
  const footDir = p.SH - 90;
  const fi = add(an, v(footDir, LEN.FOOT));
  const he = add(an, v(footDir + 180, 4));
  const head = add(add(sh, v(p.T, 17)), v(p.T + 90, 3));
  return { sh, el, wr, hip, kn, an, fi, he, head, p };
}

// Front view pose -> points (person's left arm drawn on the image right).
export function frontPose(d, k) {
  const p = mix(d.A, d.B, k);
  const cx = 100;
  const seat = !!d.seat;
  const shY = seat ? 82 : 70, hipY = seat ? 130 : 118;
  const out = { head: [cx, shY - 20], L: {}, R: {} };
  for (const [s, sg] of [['L', 1], ['R', -1]]) {
    const sh = [cx + sg * 18, shY];
    const hip = [cx + sg * 11, hipY];
    let el, wr;
    if (p.fly != null) {
      wr = [cx + sg * p.fly, shY + 6];
      el = [(sh[0] + wr[0]) / 2 + sg * 4, shY + 10];
    } else if (p.twist != null) {
      wr = [cx + p.twist * 34 + sg * 4, hipY - 12];
      el = [(sh[0] + wr[0]) / 2 + sg * 10, (sh[1] + wr[1]) / 2 + 8];
    } else {
      const a = (p.UA * Math.PI) / 180, b = (p.FA * Math.PI) / 180;
      el = [sh[0] + sg * Math.sin(a) * LEN.UA, sh[1] + Math.cos(a) * LEN.UA];
      wr = [el[0] + sg * Math.sin(b) * LEN.FA, el[1] + Math.cos(b) * LEN.FA];
    }
    let kn, an;
    if (seat) {
      const kx = cx + sg * 11 * (p.knees ?? 1.1);
      kn = [kx, hipY + 14]; an = [kx - sg * 2, GROUND - 4];
    } else {
      kn = [cx + sg * 12, 152]; an = [cx + sg * 12, GROUND - 4];
    }
    Object.assign(out[s], { sh, el, wr, hip, kn, an, fi: [an[0] + sg * 5, GROUND], he: [an[0], GROUND] });
  }
  return out;
}

const C = { body: '#2b6cff', far: '#b7caff', torso: '#8fb0ff', joint: '#ffffff', prop: '#8a8f9c', propDark: '#3a3d46', ground: '#d6d8e0' };
// The far side of the body is drawn a little up and to the right, so side views read as a
// person with two arms and two legs instead of a single line.
const DEPTH = [9, -4];

function seg(ctx, a, b, w, color = C.body) {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
}
function circle(ctx, p, r, fill, stroke, w = 1.5) {
  ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke(); }
}
function rect(ctx, x, y, w, h, color = C.prop) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
function poly(ctx, pts, color) {
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p); ctx.closePath(); ctx.fill(); ctx.stroke();
}

function propsBehind(ctx, d, P, gy) {
  const props = d.props || [];
  const has = (n) => props.includes(n);
  if (has('smith')) { rect(ctx, 30, 20, 4, 168); rect(ctx, 166, 20, 4, 168); }
  if (has('pullBar')) { seg(ctx, [40, d.rootPos[1]], [160, d.rootPos[1]], 4, C.propDark); seg(ctx, [44, d.rootPos[1]], [44, gy], 3, C.prop); }
  if (has('kneePad')) { rect(ctx, P.an[0] - 4, P.kn[1] + 5, P.kn[0] - P.an[0] + 8, 6, C.propDark); seg(ctx, [44, P.kn[1] + 8], [P.an[0], P.kn[1] + 8], 3, C.prop); }
  if (has('cableHigh')) { rect(ctx, 150, 4, 30, 184, '#eceef3'); seg(ctx, [158, 10], P.wr, 1.2, C.propDark); }
  if (has('cable')) { rect(ctx, 178, 100, 18, 88, '#eceef3'); seg(ctx, [182, 150], P.wr, 1.2, C.propDark); }
  if (has('backrest')) seg(ctx, [P.hip[0] - 12, P.hip[1] + 4], [P.hip[0] - 12 + (P.sh[0] - P.hip[0]), P.sh[1] - 6], 6, C.prop);
  if (has('bench')) { rect(ctx, P.hip[0] - 22, P.hip[1] + 8, 44, 6); rect(ctx, P.hip[0] - 4, P.hip[1] + 14, 8, GROUND - P.hip[1] - 14); }
  if (has('flatBench')) { rect(ctx, P.hip[0] - 70, P.hip[1] + 9, 96, 7); rect(ctx, P.hip[0] - 60, P.hip[1] + 16, 6, GROUND - P.hip[1] - 16); rect(ctx, P.hip[0] + 12, P.hip[1] + 16, 6, GROUND - P.hip[1] - 16); }
  if (has('inclineBench')) {
    const back = [P.sh[0] - 8, P.sh[1] + 10];
    seg(ctx, [P.hip[0], P.hip[1] + 11], back, 7, C.prop);
    rect(ctx, P.hip[0] - 6, P.hip[1] + 9, 30, 6); rect(ctx, P.hip[0] + 4, P.hip[1] + 15, 6, GROUND - P.hip[1] - 15);
  }
  if (has('lowBench')) { rect(ctx, 128, 140, 64, 7); rect(ctx, 134, 147, 6, 41); rect(ctx, 180, 147, 6, 41); }
  if (has('thrustBench')) rect(ctx, 30, 138, 40, 50);
  if (has('dipBench')) rect(ctx, 20, d.rootPos[1] + 2, 50, GROUND - d.rootPos[1] - 2);
  if (has('floorSeat')) rect(ctx, P.hip[0] - 16, P.hip[1] + 8, 32, GROUND - P.hip[1] - 8);
  if (has('legPress')) {
    seg(ctx, [P.hip[0] - 8, P.hip[1] + 8], [P.hip[0] - 40, P.hip[1] - 42], 7, C.prop);
    rect(ctx, P.hip[0] - 20, P.hip[1] + 8, 30, GROUND - P.hip[1] - 8, '#eceef3');
  }
  if (has('preacherPad')) seg(ctx, add(P.sh, [8, 12]), add(P.el, [6, 10]), 7, C.prop);
}

// Hand-held equipment. `far` draws the far-side copy in a lighter tone.
function propsHand(ctx, d, wr, far) {
  const has = (n) => (d.props || []).includes(n);
  const dark = far ? '#9a9eaa' : C.propDark;
  if (has('dumbbell')) { seg(ctx, add(wr, [-6, 0]), add(wr, [6, 0]), 3, dark); circle(ctx, add(wr, [-6.5, 0]), 5, dark); circle(ctx, add(wr, [6.5, 0]), 5, dark); }
  if (has('barbell') && !far) { circle(ctx, wr, 11, '#4a4e59'); circle(ctx, wr, 3, '#c9ccd5'); }
  if (has('handles')) circle(ctx, wr, 4, dark);
}

function drawFront(ctx, d, k) {
  const P = frontPose(d, k);
  const has = (n) => (d.props || []).includes(n);
  if (d.seat) { rect(ctx, 76, 40, 48, 92, '#eceef3'); rect(ctx, 72, 134, 56, 7); rect(ctx, 96, 141, 8, GROUND - 141); }
  if (has('cableBar')) { seg(ctx, [100, 0], [100, (P.L.wr[1] + P.R.wr[1]) / 2], 1.2, C.propDark); seg(ctx, add(P.R.wr, [-10, 0]), add(P.L.wr, [10, 0]), 3, C.propDark); }
  for (const s of ['L', 'R']) { const Q = P[s]; seg(ctx, Q.hip, Q.kn, 8); seg(ctx, Q.kn, Q.an, 6.5); seg(ctx, Q.an, Q.fi, 5); }
  poly(ctx, [P.R.sh, P.L.sh, P.L.hip, P.R.hip], C.torso);
  seg(ctx, [100, P.L.sh[1]], [100, P.head[1] + 8], 6, C.torso);
  circle(ctx, P.head, 11, '#fff', C.body, 4);
  for (const s of ['L', 'R']) {
    const Q = P[s];
    seg(ctx, Q.sh, Q.el, 6.5); seg(ctx, Q.el, Q.wr, 5.5);
    for (const j of [Q.sh, Q.el, Q.hip, Q.kn, Q.an]) circle(ctx, j, 2.4, C.joint, C.body, 1.4);
    circle(ctx, Q.wr, 3.6, C.body);
    if (has('pads') && d.A.knees != null) rect(ctx, Q.kn[0] - (s === 'L' ? -1 : 7), Q.kn[1] - 10, 6, 18, C.prop);
    if (has('pads') && d.A.knees == null) rect(ctx, Q.el[0] - 3, Q.el[1] - 3, 7, 12, C.prop);
    propsHand(ctx, d, Q.wr, false);
  }
  if (has('ball')) circle(ctx, [(P.L.wr[0] + P.R.wr[0]) / 2, P.L.wr[1]], 9, '#4a4e59');
}

function drawSide(ctx, d, k, gy) {
  const P = sidePose(d, k);
  const has = (n) => (d.props || []).includes(n);
  const F = (p) => add(p, DEPTH);
  // The far arm can hold its own fixed pose (for example the hand resting on a bench in a row).
  let fEl = F(P.el), fWr = F(P.wr);
  if (d.farArm) { fEl = add(F(P.sh), v(d.farArm.UA, LEN.UA)); fWr = add(fEl, v(d.farArm.FA, LEN.FA)); }
  propsBehind(ctx, d, P, gy);
  // Far-side limbs.
  seg(ctx, F(P.hip), F(P.kn), 7, C.far); seg(ctx, F(P.kn), F(P.an), 6, C.far); seg(ctx, F(P.he), F(P.fi), 4.5, C.far);
  seg(ctx, F(P.sh), fEl, 6, C.far); seg(ctx, fEl, fWr, 5, C.far); circle(ctx, fWr, 3.4, C.far);
  if (!d.farArm) propsHand(ctx, d, fWr, true);
  // Torso with real width, neck and head.
  const back = v(P.p.T - 90, 1), w = 6;
  const B = (p, m) => add(p, [back[0] * m, back[1] * m]);
  poly(ctx, [B(P.sh, w), B(P.sh, -w), B(P.hip, -w + 1), B(P.hip, w - 1)], C.torso);
  seg(ctx, P.sh, P.head, 6, C.torso);
  circle(ctx, P.head, 11, '#fff', C.body, 4);
  const look = v(P.p.T + 90 * (d.face ?? 1), 5);
  circle(ctx, add(P.head, look), 1.7, C.body);
  // Near-side limbs on top.
  if (has('barOnBack')) { const c = add(P.sh, [-5, 0]); circle(ctx, c, 11, '#4a4e59'); circle(ctx, c, 3, '#c9ccd5'); }
  seg(ctx, P.hip, P.kn, 8); seg(ctx, P.kn, P.an, 6.5); seg(ctx, P.he, P.fi, 5);
  seg(ctx, P.sh, P.el, 6.5); seg(ctx, P.el, P.wr, 5.5);
  for (const j of [P.sh, P.el, P.hip, P.kn, P.an]) circle(ctx, j, 2.6, C.joint, C.body, 1.5);
  circle(ctx, P.wr, 3.8, C.body);
  propsHand(ctx, d, P.wr, false);
  if (has('legPress')) {
    const dir = v(P.p.SH, 1), n = [-dir[1], dir[0]];
    seg(ctx, add(P.an, [n[0] * 22, n[1] * 22]), add(P.an, [-n[0] * 22, -n[1] * 22]), 6, C.propDark);
  }
}

export function drawDemo(ctx, ex, t, size) {
  const d = ex.demo;
  const k = blendAt(ex, t);
  ctx.save();
  ctx.setTransform(size / 200, 0, 0, size / 200, 0, 0);
  ctx.clearRect(0, 0, 200, 200);
  ctx.fillStyle = '#f7f8fb'; ctx.fillRect(0, 0, 200, 200);
  seg(ctx, [0, GROUND + 2], [200, GROUND + 2], 3, C.ground);
  // `shrink` fits tall poses (hanging from a bar) inside the frame; gy is the ground in shrunk units.
  let gy = GROUND;
  if (d.shrink) { ctx.translate(100, 8); ctx.scale(d.shrink, d.shrink); ctx.translate(-100, -8); gy = 8 + (GROUND - 8) / d.shrink; }
  // `front` gives a front-view drawing for moves whose side view hides the arms behind the body.
  if (d.front) drawFront(ctx, { ...d, ...d.front }, k);
  else if (d.view === 'front') drawFront(ctx, d, k);
  else drawSide(ctx, d, k, gy);
  ctx.restore();
}

// Turn a demo pose into MediaPipe-style landmarks (used by the self-test).
export function demoLandmarks(ex, k, scale = 4) {
  const d = ex.demo;
  const lm = Array.from({ length: 33 }, () => [0, 0, 0.9]);
  const S = (p) => [p[0] * scale, p[1] * scale, 0.95];
  if (d.view === 'front') {
    const P = frontPose(d, k);
    lm[0] = S([100, P.head[1] + 4]);
    const map = { sh: [11, 12], el: [13, 14], wr: [15, 16], hip: [23, 24], kn: [25, 26], an: [27, 28], he: [29, 30], fi: [31, 32] };
    for (const [key, [l, r]] of Object.entries(map)) { lm[l] = S(P.L[key]); lm[r] = S(P.R[key]); }
  } else {
    const P = sidePose(d, k);
    lm[0] = S(add(P.head, [5, 2]));
    const map = { sh: [11, 12], el: [13, 14], wr: [15, 16], hip: [23, 24], kn: [25, 26], an: [27, 28], he: [29, 30], fi: [31, 32] };
    for (const [key, [l, r]] of Object.entries(map)) { lm[l] = S(P[key]); lm[r] = [P[key][0] * scale + 2, P[key][1] * scale, 0.3]; }
  }
  return lm;
}
