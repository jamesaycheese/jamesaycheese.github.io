// Drawing: skeleton overlay on the video (coloured by the exercise's checks), and the charts.
import { P, ghostPose, sidePoints } from './analysis.js';
import { t } from './i18n.js';

export const COLORS = {
  good: '#1fa35b', warn: '#e7a700', bad: '#e0393e', none: 'rgba(255,255,255,0.9)',
  ghost: 'rgba(90,169,255,0.55)', accent: '#2b6cff', plumb: 'rgba(255,255,255,0.75)',
};
const RANK = { none: 0, good: 1, warn: 2, bad: 3 };

// Which body segments each measure colours.
const SEGS = {
  elbow: ['UA', 'FA'], forearm: ['FA'], armTop: ['UA', 'FA'], upperArm: ['UA'], armRaise: ['UA', 'FA'],
  shoulder: ['UA', 'TO'], torso: ['TO'], hip: ['TO', 'TH'], knee: ['TH', 'SH'], shin: ['SH'],
  bodyLine: ['TO', 'TH', 'SH'], midfootCm: ['FA'], wristLegCm: ['FA'], elbowDrop: ['UA'], hipDrop: ['TH'],
  h: ['FA'], level: ['WR'], handsGap: ['FA'], kneeGap: ['TH'], twist: ['FA'], symRaise: ['UA'],
};
// Where each measure's label sits.
const ANCHOR = {
  elbow: 'el', forearm: 'el', armTop: 'wr', upperArm: 'sh', armRaise: 'wr', shoulder: 'sh', torso: 'tm', hip: 'hip',
  knee: 'kn', shin: 'an', bodyLine: 'hip', midfootCm: 'wr', wristLegCm: 'wr', elbowDrop: 'el', hipDrop: 'hip',
  h: 'wr', level: 'wr', handsGap: 'wr', kneeGap: 'kn', twist: 'wr', symRaise: 'sh',
};
const CM = new Set(['midfootCm', 'wristLegCm', 'hipDrop', 'level', 'h']);
const RATIO = new Set(['handsGap', 'kneeGap', 'twist', 'elbowDrop']);
export function fmtMeasure(m, v) {
  if (!Number.isFinite(v)) return '–';
  if (CM.has(m)) return `${v.toFixed(1)} cm`;
  if (RATIO.has(m)) return `${v.toFixed(2)}×`;
  return `${Math.round(v)}°`;
}

function line(ctx, a, b, color, w, dash) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  ctx.restore();
}
function dot(ctx, p, r, color) {
  ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
  ctx.fillStyle = '#fff'; ctx.fill();
  ctx.lineWidth = r * 0.45; ctx.strokeStyle = color; ctx.stroke();
}
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}
function label(ctx, p, text, status, u, W) {
  ctx.save();
  ctx.font = `600 ${Math.round(u * 5.2)}px "Public Sans", "Noto Sans SC", "Noto Sans TC", "Noto Sans Thai", sans-serif`;
  const w = ctx.measureText(text).width + u * 5, h = u * 8.5;
  let x = p[0] + u * 4;
  if (x + w > W - 2) x = p[0] - w - u * 4;
  x = Math.max(2, x);
  const y = p[1] - h / 2;
  ctx.fillStyle = 'rgba(15,17,24,0.78)';
  ctx.strokeStyle = COLORS[status] || COLORS.none; ctx.lineWidth = u * 0.6;
  rrect(ctx, x, y, w, h, u * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + u * 2.5, y + h / 2 + u * 0.3);
  ctx.restore();
}

function segStatus(f) {
  const s = {};
  for (const { st, m } of Object.values(f.s || {})) {
    for (const seg of SEGS[m] || []) if (RANK[st] > RANK[s[seg] || 'none']) s[seg] = st;
  }
  return s;
}

export function drawOverlay(ctx, res, ex, i, opts = {}) {
  const f = res.frames[i];
  if (!f) return;
  const W = res.W, H = res.H;
  const u = Math.max(W, H) / 400;
  const lm = f.lm;
  const ss = segStatus(f);
  const c = (seg) => COLORS[ss[seg]] || COLORS.none;
  const checkIds = new Set(ex.checks.map((k) => k.id));

  if (opts.ghost) {
    const g = ghostPose(res, i);
    if (g) {
      const gs = [[P.LSH, P.RSH], [P.LSH, P.LEL], [P.LEL, P.LWR], [P.RSH, P.REL], [P.REL, P.RWR],
        [P.LSH, P.LHIP], [P.RSH, P.RHIP], [P.LHIP, P.RHIP], [P.LHIP, P.LKN], [P.LKN, P.LAN], [P.RHIP, P.RKN], [P.RKN, P.RAN]];
      for (const [a, b] of gs) line(ctx, g[a], g[b], COLORS.ghost, u * 6);
    }
  }

  // Hand path for the current rep.
  if (f.rep && !res.hold) {
    const rep = res.reps[f.rep - 1];
    ctx.fillStyle = 'rgba(43,108,255,0.85)';
    for (let k = rep.start; k <= i; k++) {
      const q = res.frames[k];
      const pts = res.view === 'side' ? [sidePoints(q.lm, res.side).wr] : [q.lm[P.LWR], q.lm[P.RWR]];
      for (const p of pts) { ctx.beginPath(); ctx.arc(p[0], p[1], u * 1.1, 0, 7); ctx.fill(); }
    }
  }

  const anchors = {};
  if (res.view === 'side') {
    const S = sidePoints(lm, res.side);
    Object.assign(anchors, S, { tm: [(S.sh[0] + S.hip[0]) / 2, (S.sh[1] + S.hip[1]) / 2] });
    if (checkIds.has('midfoot') || checkIds.has('barClose')) {
      const mf = [(S.he[0] + S.fi[0]) / 2, (S.he[1] + S.fi[1]) / 2];
      line(ctx, mf, [mf[0], Math.min(S.wr[1], lm[P.NOSE][1]) - u * 20], COLORS.plumb, u * 0.9, [u * 4, u * 3]);
    }
    if (checkIds.has('forearmVertical')) {
      const fl = Math.hypot(S.wr[0] - S.el[0], S.wr[1] - S.el[1]);
      line(ctx, S.el, [S.el[0], S.el[1] - fl], 'rgba(255,255,255,0.6)', u * 0.8, [u * 2, u * 2]);
    }
    line(ctx, lm[P.NOSE], S.sh, COLORS.none, u * 1.2);
    line(ctx, S.sh, S.el, c('UA'), u * 2.4); line(ctx, S.el, S.wr, c('FA'), u * 3);
    line(ctx, S.sh, S.hip, c('TO'), u * 3);
    line(ctx, S.hip, S.kn, c('TH'), u * 2.4); line(ctx, S.kn, S.an, c('SH'), u * 2.4);
    line(ctx, S.he, S.fi, COLORS.none, u * 1.4);
    for (const k of [S.sh, S.el, S.wr, S.hip, S.kn, S.an]) dot(ctx, k, u * 1.8, COLORS.accent);
  } else {
    const shM = [(lm[P.LSH][0] + lm[P.RSH][0]) / 2, (lm[P.LSH][1] + lm[P.RSH][1]) / 2];
    const hipM = [(lm[P.LHIP][0] + lm[P.RHIP][0]) / 2, (lm[P.LHIP][1] + lm[P.RHIP][1]) / 2];
    const right = lm[P.LSH][0] > lm[P.RSH][0] ? 'L' : 'R'; // arm on the image right
    const pick = (s) => (s === 'L'
      ? { sh: lm[P.LSH], el: lm[P.LEL], wr: lm[P.LWR], hip: lm[P.LHIP], kn: lm[P.LKN], an: lm[P.LAN] }
      : { sh: lm[P.RSH], el: lm[P.REL], wr: lm[P.RWR], hip: lm[P.RHIP], kn: lm[P.RKN], an: lm[P.RAN] });
    Object.assign(anchors, pick(right), { tm: [(shM[0] + hipM[0]) / 2, (shM[1] + hipM[1]) / 2] });
    if (checkIds.has('forearmVertical')) {
      for (const s of ['L', 'R']) {
        const q = pick(s); const fl = Math.hypot(q.wr[0] - q.el[0], q.wr[1] - q.el[1]);
        line(ctx, q.el, [q.el[0], q.el[1] - fl], 'rgba(255,255,255,0.6)', u * 0.8, [u * 2, u * 2]);
      }
    }
    line(ctx, lm[P.LSH], lm[P.RSH], COLORS.none, u * 1.6); line(ctx, lm[P.LHIP], lm[P.RHIP], COLORS.none, u * 1.6);
    line(ctx, hipM, shM, c('TO'), u * 3);
    for (const s of ['L', 'R']) {
      const q = pick(s);
      line(ctx, q.sh, q.el, c('UA'), u * 2.4); line(ctx, q.el, q.wr, c('FA'), u * 3);
      line(ctx, q.hip, q.kn, c('TH'), u * 2.4); line(ctx, q.kn, q.an, c('SH'), u * 2.4);
      for (const k of [q.sh, q.el, q.wr, q.hip, q.kn, q.an]) dot(ctx, k, u * 1.6, COLORS.accent);
    }
    if (ss.WR) line(ctx, lm[P.LWR], lm[P.RWR], c('WR'), u * 1.2, [u * 3, u * 2]);
  }

  if (opts.labels) {
    // One label per measured quantity, coloured by its live status.
    const shown = new Map();
    for (const { st, m } of Object.values(f.s || {})) {
      if (!shown.has(m) || RANK[st] > RANK[shown.get(m)]) shown.set(m, st);
    }
    const used = [];
    let n = 0;
    for (const [m, st] of shown) {
      if (n++ >= 5) break;
      let p = anchors[ANCHOR[m]] || anchors.hip;
      for (const q of used) if (Math.abs(q[0] - p[0]) < u * 40 && Math.abs(q[1] - p[1]) < u * 9) p = [p[0], q[1] + u * 10];
      used.push(p);
      const repStart = res.reps[(f.rep || 1) - 1]?.start ?? 0;
      const v = m === 'hipDrop' ? Math.max(0, f.m.hipY - res.frames[repStart].m.hipY) : f.m[m];
      label(ctx, p, `${t(`ms_${m}`)} ${fmtMeasure(m, v)}`, st, u, W);
    }
    const v = f.v || 0;
    const txt = `${t('lbSpeed')} ${v >= 0 ? '↑' : '↓'} ${Math.abs(v).toFixed(2)} m/s`;
    ctx.save();
    ctx.font = `700 ${Math.round(u * 7)}px "Public Sans", sans-serif`;
    const w = ctx.measureText(txt).width + u * 8;
    ctx.fillStyle = 'rgba(15,17,24,0.8)';
    rrect(ctx, u * 4, H - u * 18, w, u * 13, u * 3); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, u * 8, H - u * 11.2);
    ctx.restore();
  }
}

// ---------- Charts ----------
export function chartMeasure(res, ex) { return res.hold ? (ex.checks[0]?.m || 'bodyLine') : ex.driver.m; }
export function mainChartTitle(res, ex) {
  const m = chartMeasure(res, ex);
  return `${t(`ms_${m}`)} (${CM.has(m) ? 'cm' : RATIO.has(m) ? '×' : '°'})`;
}
export function drawChart(canvas, res, ex, kind, playT, widthCss) {
  const dpr = window.devicePixelRatio || 1;
  const W = widthCss || canvas.clientWidth || 600, H = 160;
  canvas.width = W * dpr; canvas.height = H * dpr;
  if (!widthCss) canvas.style.height = H + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  const F = res.frames;
  const m = chartMeasure(res, ex);
  const vals = F.map((f) => (kind === 'main' ? f.m[m] : f.v || 0));
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (kind === 'v') { const a = Math.max(Math.abs(lo), Math.abs(hi), 0.3); lo = -a; hi = a; }
  const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
  const L = 40, R = 8, T = 8, B = 20;
  const x = (tt) => L + ((W - L - R) * tt) / (res.duration || 1);
  const y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  ctx.font = '11px "Public Sans", sans-serif';
  if (!res.hold) for (const r of res.reps) {
    const st = r.score >= 85 ? 'good' : r.score >= 65 ? 'warn' : 'bad';
    ctx.fillStyle = { good: 'rgba(31,163,91,0.10)', warn: 'rgba(231,167,0,0.13)', bad: 'rgba(224,57,62,0.12)' }[st];
    ctx.fillRect(x(r.tStart), T, x(r.tEnd) - x(r.tStart), H - T - B);
    ctx.fillStyle = '#6e6e73'; ctx.fillText(String(r.n), x(r.tTop) - 3, T + 11);
  }
  ctx.strokeStyle = '#e3e3e8'; ctx.lineWidth = 1;
  for (let k = 0; k <= 4; k++) {
    const v = lo + ((hi - lo) * k) / 4;
    ctx.beginPath(); ctx.moveTo(L, y(v)); ctx.lineTo(W - R, y(v)); ctx.stroke();
    ctx.fillStyle = '#6e6e73';
    ctx.fillText(kind === 'v' || RATIO.has(m) ? v.toFixed(1) : String(Math.round(v)), 2, y(v) + 4);
  }
  if (kind === 'v') { ctx.strokeStyle = '#b8b8c0'; ctx.beginPath(); ctx.moveTo(L, y(0)); ctx.lineTo(W - R, y(0)); ctx.stroke(); }
  for (let s = 0; s <= res.duration; s += res.duration > 30 ? 10 : 5) ctx.fillText(`${s}s`, x(s) - 6, H - 5);
  ctx.strokeStyle = kind === 'main' ? '#2b6cff' : '#1d1d1f'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
  ctx.beginPath();
  F.forEach((f, k) => { const px = x(f.t), py = y(vals[k]); k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
  ctx.stroke();
  if (playT != null) {
    ctx.strokeStyle = '#e0393e'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x(playT), T); ctx.lineTo(x(playT), H - B); ctx.stroke();
  }
}
