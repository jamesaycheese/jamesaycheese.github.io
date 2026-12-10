import { analyse, applicableChecks } from './analysis.js';
import { EXERCISES, GROUPS, byId } from './exercises.js';
import { drawOverlay, drawChart, mainChartTitle, fmtMeasure } from './overlay.js';
import { drawDemo } from './demo.js';
import { t, setLang, initialLang, getLang, searchExercises } from './i18n.js';
import { buildReport } from './report.js';

// MediaPipe Tasks Vision, loaded from a CDN on first use and cached by the service worker.
const MP_VER = '1.3.0';
const MP_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task';
const MAX_SECONDS = 60;          // only the first 60 s of a clip are analysed
const MAX_MB = 300;              // larger files are refused; fits about 45 s of iPhone 4K 60 fps video
const DETECT_PX = 720;           // frames are shrunk to this before pose detection

const $ = (id) => document.getElementById(id);
const state = {
  group: 'shoulders',
  ex: null,           // selected exercise definition
  files: {},          // view -> { file, url }
  results: {},        // view -> analysis result
  active: null,
  landmarker: null,
  ts: 0,
};

// ---------------- Optional tuned thresholds (from training/calibrate.py) ----------------
async function loadTuning() {
  try {
    const r = await fetch('model/thresholds.json', { cache: 'no-cache' });
    if (!r.ok) return;
    const tuned = await r.json();
    for (const [exId, checks] of Object.entries(tuned.exercises || {})) {
      const ex = byId[exId];
      if (!ex) continue;
      for (const c of ex.checks) {
        const k = checks[c.id];
        if (!k) continue;
        if (k.lim && c.lim) c.lim = k.lim;
        if (k.band && c.band) c.band = k.band;
      }
    }
    console.info('Loaded tuned thresholds', tuned.version || '');
  } catch { /* no tuning file: use defaults */ }
}
loadTuning();

// Optional real-person demo clips: demos/clips.json maps an exercise id to a file in demos/.
// Exercises without a clip keep the animated form guide.
let CLIPS = {};
let demoMode = 'video';
async function loadClips() {
  try {
    const r = await fetch('demos/clips.json', { cache: 'no-cache' });
    if (r.ok) CLIPS = (await r.json()).clips || {};
  } catch {}
  if (state.ex) renderDemoMedia();
}
function renderDemoMedia() {
  const ex = state.ex, clip = ex && CLIPS[ex.id];
  const v = $('demoVideo'), c = $('demoCanvas'), credit = $('demoCredit');
  const showVideo = !!clip && demoMode === 'video';
  $('demoSwitch').hidden = !clip;
  for (const b of $('demoSwitch').querySelectorAll('button')) b.classList.toggle('on', b.dataset.mode === demoMode);
  v.hidden = !showVideo; c.hidden = showVideo;
  credit.hidden = true; credit.textContent = '';
  if (!showVideo) { v.pause(); return; }
  const src = 'demos/' + clip.src;
  if (v.dataset.src !== src) {
    v.dataset.src = src; v.src = src;
    if (clip.poster) v.poster = 'demos/' + clip.poster; else v.removeAttribute('poster');
  }
  v.muted = true;
  v.play().catch(() => {});
  if (clip.credit) {
    credit.hidden = false;
    const label = t('demoCredit', { who: clip.credit });
    if (clip.url && /^https:\/\//.test(clip.url)) {
      const a = document.createElement('a'); a.href = clip.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = label;
      credit.appendChild(a);
    } else credit.textContent = label;
  }
}
// A clip that fails to load falls back to the form guide.
$('demoVideo').addEventListener('error', () => { if (state.ex) { delete CLIPS[state.ex.id]; renderDemoMedia(); } });
$('demoSwitch').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  demoMode = b.dataset.mode; renderDemoMedia();
});
loadClips();

// ---------------- Language ----------------
const langSel = $('langSelect');
langSel.value = setLang(initialLang());
langSel.addEventListener('change', () => {
  setLang(langSel.value);
  updateConversions();
  renderPicker();
  if (state.ex) { renderDemoInfo(); renderSlots(false); }
  if (state.active) renderResults();
});

// ---------------- Step 1: exercise picker ----------------
const thumbs = [];
const search = $('exSearch');
function renderPicker() {
  const q = search ? search.value.trim() : '';
  if (search) { search.placeholder = t('searchEx'); search.setAttribute('aria-label', t('searchEx')); }
  $('stepExercise').classList.toggle('searching', !!q);
  const tabs = $('groupTabs');
  tabs.innerHTML = '';
  for (const g of GROUPS) {
    const n = EXERCISES.filter((e) => e.group === g).length;
    const b = document.createElement('button');
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(!q && g === state.group));
    b.innerHTML = `${t(`grp_${g}`)}<small>${n}</small>`;
    b.onclick = () => { state.group = g; if (search) search.value = ''; renderPicker(); };
    tabs.appendChild(b);
  }
  const grid = $('exGrid');
  grid.innerHTML = '';
  thumbs.length = 0;
  // While searching, show matches from every body part.
  const list = q ? searchExercises(EXERCISES, q) : EXERCISES.filter((e) => e.group === state.group);
  for (const ex of list) {
    const b = document.createElement('button');
    b.className = 'ex-card';
    b.setAttribute('aria-pressed', String(state.ex?.id === ex.id));
    const c = document.createElement('canvas');
    c.width = c.height = 240;
    const span = document.createElement('span');
    span.textContent = t(`ex_${ex.id}`);
    if (q) {
      const grp = document.createElement('small');
      grp.textContent = t(`grp_${ex.group}`);
      span.append(grp);
    }
    b.append(c, span);
    b.onclick = () => selectExercise(ex);
    grid.appendChild(b);
    thumbs.push({ c, ex });
  }
  if (q && !list.length) {
    const p = document.createElement('p');
    p.className = 'muted ex-none';
    p.textContent = t('searchNone', { q });
    grid.appendChild(p);
  }
}
if (search) {
  search.addEventListener('input', renderPicker);
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { search.value = ''; renderPicker(); }
    // Enter picks the only (or first) match.
    if (e.key === 'Enter' && search.value.trim()) {
      const first = searchExercises(EXERCISES, search.value)[0];
      if (first) { search.blur(); selectExercise(first); }
    }
  });
}
// Thumbnails animate gently; the big demo animates at full speed.
let demoStart = performance.now();
function animate(now) {
  const tt = (now - demoStart) / 1000;
  for (const { c, ex } of thumbs) drawDemo(c.getContext('2d'), ex, tt, c.width);
  if (state.ex && !$('stepDemo').hidden) drawDemo($('demoCanvas').getContext('2d'), state.ex, tt, $('demoCanvas').width);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

function clearResults() {
  state.results = {}; state.active = null;
  $('results').hidden = true;
  player.pause(); player.removeAttribute('src'); delete player.dataset.url; player.load();
}
function selectExercise(ex) {
  // Results belong to the exercise they were analysed as; drop them when it changes.
  if (state.ex && state.ex.id !== ex.id && state.active) clearResults();
  state.ex = ex;
  try { localStorage.setItem('formcheck.ex', ex.id); } catch {}
  renderPicker();
  renderDemoInfo();
  $('stepDemo').hidden = false;
  $('stepVideos').hidden = true;
  demoStart = performance.now();
  $('stepDemo').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function renderDemoInfo() {
  const ex = state.ex;
  $('demoTitle').textContent = t(`ex_${ex.id}`);
  $('demoChecks').innerHTML = ex.checks
    .filter((c, i, arr) => arr.findIndex((d) => d.id === c.id) === i)
    .map((c) => `<li><i class="dot good"></i><span class="name">${t(`ck_${c.id}`)}</span></li>`).join('');
  $('demoAngle').textContent = '📷 ' + t('bestAngle', { view: ex.views.map((v) => t(`View_${v}`)).join(' / ') });
  $('uploadEx').textContent = t(`ex_${ex.id}`);
  renderDemoMedia();
}
$('changeEx').addEventListener('click', () => { $('stepDemo').hidden = true; $('demoVideo').pause(); $('stepExercise').scrollIntoView({ behavior: 'smooth' }); });
$('toUpload').addEventListener('click', () => {
  // Start with empty slots for a new exercise; keep chosen videos when returning to the same one.
  renderSlots(state.slotsFor !== state.ex.id);
  state.slotsFor = state.ex.id;
  $('stepVideos').hidden = false;
  $('stepVideos').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

// ---------------- Details & units ----------------
const LB = 0.45359237;
function heightCm() {
  const v = parseFloat($('height').value);
  if ($('heightUnit').value === 'ft') return Number.isFinite(v) ? (v * 12 + (parseFloat($('heightIn').value) || 0)) * 2.54 : NaN;
  return v;
}
const kgOf = (input, unit) => { const v = parseFloat($(input).value); return $(unit).value === 'lb' ? v * LB : v; };
function details() {
  return {
    heightCm: heightCm(),
    dumbbellKg: kgOf('dbWeight', 'dbUnit') || 0,
    count: parseInt($('dbCount').value, 10),
    name: $('lifterName').value.trim(),
  };
}
const DETAIL_IDS = ['height', 'heightIn', 'heightUnit', 'dbWeight', 'dbUnit', 'dbCount', 'lifterName'];
function updateConversions() {
  const h = heightCm();
  $('heightConv').textContent = Number.isFinite(h)
    ? ($('heightUnit').value === 'ft' ? `= ${h.toFixed(1)} cm` : `= ${Math.floor(h / 30.48)} ft ${((h / 2.54) % 12).toFixed(1)} in`) : '';
  for (const [inp, unit, out] of [['dbWeight', 'dbUnit', 'dbConv']]) {
    const v = parseFloat($(inp).value);
    $(out).textContent = Number.isFinite(v) ? ($(unit).value === 'lb' ? `= ${(v * LB).toFixed(1)} kg` : `= ${(v / LB).toFixed(1)} lb`) : '';
  }
  $('heightIn').hidden = $('heightUnit').value !== 'ft';
  $('height').placeholder = $('heightUnit').value === 'ft' ? 'ft' : '175';
  try { localStorage.setItem('formcheck.details', JSON.stringify(Object.fromEntries(DETAIL_IDS.map((k) => [k, $(k).value])))); } catch {}
}
try {
  const d = JSON.parse(localStorage.getItem('formcheck.details') || '{}');
  for (const k of DETAIL_IDS) if (d[k] != null && $(k)) $(k).value = d[k];
} catch {}
DETAIL_IDS.forEach((k) => { if (!$(k)) return; $(k).addEventListener('input', updateConversions); $(k).addEventListener('change', updateConversions); });
updateConversions();

// ---------------- Video slots (one per supported camera angle) ----------------
function renderSlots(reset) {
  const ex = state.ex;
  if (reset) {
    for (const f of Object.values(state.files)) if (f?.url) URL.revokeObjectURL(f.url);
    state.files = {};
  }
  const box = $('slots');
  box.innerHTML = '';
  $('limitNote').textContent = t('limitNote', { max: MAX_MB, sec: MAX_SECONDS });
  ex.views.forEach((view, idx) => {
    const zone = document.createElement('label');
    zone.className = 'drop';
    zone.innerHTML = `
      <input type="file" accept="video/*,.mov,.mp4,.m4v" hidden>
      <span class="drop-title">${t(`View_${view}`)}</span>
      ${idx === 0 ? `<span class="chip">${t('recommended')}</span>` : ''}
      <span class="drop-hint">${t('dropHint')}</span>
      <video class="thumb" muted playsinline hidden></video>
      <span class="drop-name"></span>
      <button class="btn ghost small remove" type="button" hidden>${t('remove')}</button>`;
    const input = zone.querySelector('input'), thumb = zone.querySelector('video');
    // keep = redraw the slot for a file that is already loaded (e.g. after a language switch),
    // without replacing its URL, which the results player may still be using.
    const set = (file, keep = false) => {
      if (!keep) {
        if (state.files[view]?.url) URL.revokeObjectURL(state.files[view].url);
        state.files[view] = file ? { file, url: URL.createObjectURL(file) } : null;
      }
      zone.classList.toggle('has', !!file);
      thumb.hidden = !file; zone.querySelector('.remove').hidden = !file;
      zone.querySelector('.drop-hint').hidden = !!file;
      zone.querySelector('.drop-name').textContent = file ? file.name : '';
      if (file) thumb.src = state.files[view].url + '#t=0.5'; else { thumb.removeAttribute('src'); input.value = ''; }
    };
    if (state.files[view]) set(state.files[view].file, true);
    const pick = (file) => {
      if (file && file.size > MAX_MB * 1024 * 1024) {
        input.value = '';
        showError(t('errTooBig', { mb: Math.round(file.size / 1048576), max: MAX_MB }));
        $('errorBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      showError('');
      set(file);
    };
    input.addEventListener('change', () => pick(input.files[0] || null));
    zone.querySelector('.remove').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); set(null); });
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('over'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault(); zone.classList.remove('over');
      const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(x.name));
      if (f) pick(f);
    });
    box.appendChild(zone);
  });
}

// ---------------- Pose model ----------------
async function getLandmarker() {
  if (state.landmarker) return state.landmarker;
  const { FilesetResolver, PoseLandmarker } = await import(`${MP_URL}/vision_bundle.mjs`);
  const fileset = await FilesetResolver.forVisionTasks(`${MP_URL}/wasm`);
  const make = (delegate) => PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO', numPoses: 1,
    minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  try { state.landmarker = await make('GPU'); } catch { state.landmarker = await make('CPU'); }
  return state.landmarker;
}

// ---------------- Video processing ----------------
// Safari on iPhone does not preload video data, so wait for metadata only and then
// nudge it with a muted inline play/pause. A timeout stops an undecodable file from hanging.
function loadVideo(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none';
    document.body.appendChild(v);
    const fail = () => { clearTimeout(timer); v.remove(); reject(new Error('video')); };
    const timer = setTimeout(fail, 20000);
    v.onloadedmetadata = async () => {
      try { await v.play(); v.pause(); } catch { /* autoplay refused: seeking still decodes frames */ }
      if (!v.videoWidth || !Number.isFinite(v.duration)) return fail();
      clearTimeout(timer);
      resolve(v);
    };
    v.onerror = fail;
    v.src = url;
    v.load();
  });
}
function seek(v, time) {
  return new Promise((resolve) => {
    if (Math.abs(v.currentTime - time) < 1e-4 && v.readyState >= 2) { resolve(); return; }
    let timer;
    const done = () => { clearTimeout(timer); v.removeEventListener('seeked', done); resolve(); };
    timer = setTimeout(done, 4000); // never hang on a frame that will not decode
    v.addEventListener('seeked', done);
    v.currentTime = time;
  });
}

// Pose landmarks for every sampled frame (also used by the training data exporter).
export async function extractFrames(url, onProgress) {
  const lmk = await getLandmarker();
  const v = await loadVideo(url);
  const W = v.videoWidth, H = v.videoHeight;
  // Frames are drawn to a canvas at most 720 px on the long side before pose detection.
  // That keeps 4K iPhone clips fast and light on memory, and respects the clip's rotation.
  const k = Math.min(1, DETECT_PX / Math.max(W, H));
  const work = document.createElement('canvas');
  work.width = Math.max(2, Math.round(W * k)); work.height = Math.max(2, Math.round(H * k));
  const wctx = work.getContext('2d', { willReadFrequently: false });
  const dur = Math.min(v.duration || 0, MAX_SECONDS);
  const fps = dur > 30 ? 12 : 15, step = 1 / fps;
  const frames = [];
  for (let tt = 0; tt <= dur - step / 2; tt += step) {
    await seek(v, tt);
    state.ts += 1000 / fps;
    let lm = null;
    try {
      wctx.drawImage(v, 0, 0, work.width, work.height);
      const r = lmk.detectForVideo(work, Math.round(state.ts));
      if (r.landmarks && r.landmarks[0]) lm = r.landmarks[0].map((p) => [p.x * W, p.y * H, p.visibility ?? 1]);
    } catch (e) { console.warn(e); }
    frames.push({ t: tt, lm });
    onProgress?.(Math.min(99, Math.round((tt / dur) * 100)));
  }
  return { v, frames, W, H, step, tooLong: (v.duration || 0) > MAX_SECONDS };
}

async function processVideo(view, onProgress) {
  const { v, frames, W, H, step, tooLong } = await extractFrames(state.files[view].url, onProgress);
  const res = analyse(frames, state.ex, { ...details(), view });
  Object.assign(res, { W, H, step, url: state.files[view].url, tooLong, rawFrames: frames, fileName: state.files[view].file.name });
  if (!res.error) res.shots = await snapshots(v, res);
  v.remove();
  return res;
}

async function snapshots(v, res) {
  if (!res.reps.length) return [];
  const best = res.reps[res.best - 1], worst = res.reps[res.worst - 1];
  const list = res.hold
    ? [{ key: 'rpShotStart', i: Math.floor(res.frames.length * 0.15) }, { key: 'rpShotEnd', i: Math.floor(res.frames.length * 0.85) }]
    : [{ key: 'rpBestBottom', i: best.start }, { key: 'rpBestTop', i: best.lockStart ?? best.top }];
  if (!res.hold && worst && worst.n !== best.n) list.push({ key: 'rpWorstBottom', i: worst.start }, { key: 'rpWorstTop', i: worst.lockStart ?? worst.top });
  const k = Math.min(1, 720 / Math.max(res.W, res.H));
  const c = document.createElement('canvas');
  c.width = Math.round(res.W * k); c.height = Math.round(res.H * k);
  const ctx = c.getContext('2d');
  const out = [];
  for (const s of list) {
    await seek(v, res.frames[s.i].t);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(v, 0, 0, c.width, c.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    drawOverlay(ctx, res, state.ex, s.i, { ghost: false, labels: true });
    out.push({ key: s.key, src: c.toDataURL('image/jpeg', 0.82), rep: res.frames[s.i].rep });
  }
  return out;
}

// ---------------- Analyse ----------------
function showError(msg) { $('errorBox').hidden = !msg; $('errorBox').textContent = msg || ''; }
function progress(text, pct) {
  $('progress').hidden = text == null;
  $('progressText').textContent = text || '';
  $('progressBar').style.width = `${pct || 0}%`;
}
// Safety notice: the visitor ticks it once; it is remembered on this device.
const AGREE_KEY = 'formcheck.safetyAgreed';
try { $('agreeChk').checked = localStorage.getItem(AGREE_KEY) === '1'; } catch {}
$('agreeChk').addEventListener('change', () => {
  $('agreeChk').closest('.agree').classList.remove('need');
  try { localStorage.setItem(AGREE_KEY, $('agreeChk').checked ? '1' : '0'); } catch {}
});
$('legalLink').addEventListener('click', () => { $('legal').open = true; });
$('analyseBtn').addEventListener('click', async () => {
  showError('');
  if (!$('agreeChk').checked) {
    $('agreeChk').closest('.agree').classList.add('need');
    return showError(t('safetyNeedAgree'));
  }
  const views = state.ex.views.filter((v) => state.files[v]);
  if (!views.length) return showError(t('errNoVideo'));
  const d = details();
  $('analyseBtn').disabled = true;
  const errors = [];
  state.results = {};
  try {
    progress(t('loadingModel'), 2);
    try { await getLandmarker(); } catch (e) { console.error(e); throw new Error(t('errLoad')); }
    for (const view of views) {
      let res;
      try {
        res = await processVideo(view, (p) => progress(t('analysing', { view: t(`view_${view}`), pct: p }), p));
      } catch (e) { console.error(e); errors.push(t('errVideo')); continue; }
      if (res.error === 'noPerson') errors.push(t('errNoPerson', { view: t(`View_${view}`) }));
      else if (res.error === 'noReps') errors.push(t('errNoReps', { view: t(`View_${view}`) }));
      else state.results[view] = res;
      if (res.tooLong) errors.push(t('errTooLong'));
    }
    progress(t('finishing'), 100);
    const shown = Object.keys(state.results);
    if (shown.length) {
      state.active = shown[0];
      $('results').hidden = false;
      renderResults();
      $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    showError(errors.join(' '));
  } catch (e) {
    showError(e.message);
  } finally {
    $('analyseBtn').disabled = false;
    progress(null);
  }
});

// ---------------- Results ----------------
const player = $('player');
const overlay = $('overlay');
const fmt = (v, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : '–');
const statusOfScore = (s) => (s >= 85 ? 'good' : s >= 65 ? 'warn' : 'bad');

export function checkName(c) { return t(`ck_${c.id}`); }
export function checkValue(c) {
  if (c.id === 'pressDepth') return t(`var_${c.variant}`);
  if (c.id === 'tempo') return `${fmt(c.value, 1)} s`;
  const unit = c.unit === 'cm' ? 'cm' : c.unit === '×' ? '×' : '°';
  const base = unit === 'cm' ? `${fmt(c.value, 1)} cm` : unit === '×' ? `${fmt(c.value, 2)}×` : `${fmt(c.value)}°`;
  return c.pctGood != null ? `${base} · ${t('pctGood', { pct: c.pctGood })}` : base;
}
const frameIndex = (res, time) => Math.max(0, Math.min(res.frames.length - 1, Math.round(time / res.step)));

function renderResults() {
  const res = state.results[state.active];
  if (!res) return;
  const ex = state.ex;
  const tabs = $('viewTabs'); tabs.innerHTML = '';
  for (const view of Object.keys(state.results)) {
    const b = document.createElement('button');
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(view === state.active));
    b.textContent = `${t(`View_${view}`)} · ${state.results[view].score || '–'}`;
    b.onclick = () => { state.active = view; renderResults(); };
    tabs.appendChild(b);
  }
  const holdTxt = res.hold ? `<span class="chip">${t('holdTime')}: ${fmt(res.reps[0].holdS, 1)} s</span>` : `<span class="chip">${t('repsFound', { n: res.reps.length })}</span>`;
  $('scoreline').innerHTML = `
    <span class="big">${res.reps.length ? res.score : '–'}</span><span>/ 100 ${t('score')}</span>
    <span class="chip">${t(`ex_${ex.id}`)}</span>${holdTxt}
    <span class="chip">${t('detected', { view: t(`view_${res.view}`) })}</span>
    ${res.hold || res.metrics ? '' : `<span>${t('metricsHidden')}</span>`}`;
  if (player.dataset.view !== state.active || player.dataset.url !== res.url) {
    player.src = res.url; player.dataset.view = state.active; player.dataset.url = res.url;
    player.playbackRate = parseFloat($('speedSel').value);
  }
  overlay.width = res.W; overlay.height = res.H;
  $('chartMainTitle').textContent = mainChartTitle(res, ex);
  $('chartV').parentElement.hidden = res.hold || !res.metrics;
  renderStats(res); renderTable(res); renderCoach(res);
  redraw();
}

function currentIndex() {
  const res = state.results[state.active];
  return res ? frameIndex(res, player.currentTime || 0) : 0;
}

function redraw() {
  const res = state.results[state.active];
  if (!res) return;
  const i = currentIndex();
  const ctx = overlay.getContext('2d');
  ctx.clearRect(0, 0, overlay.width, overlay.height);
  drawOverlay(ctx, res, state.ex, i, { ghost: $('ghostToggle').checked, labels: $('labelToggle').checked });
  const f = res.frames[i];
  $('repLabel').textContent = res.hold ? '' : f.rep ? t('repOf', { n: f.rep, total: res.reps.length }) : t('betweenReps');
  $('seek').value = Math.round((player.currentTime / (res.duration || 1)) * 1000);
  renderLive(res, f);
  renderRepCard(res, res.reps[(f.rep || res.best || 1) - 1]);
  drawChart($('chartH'), res, state.ex, 'main', player.currentTime);
  if (res.metrics) drawChart($('chartV'), res, state.ex, 'v', player.currentTime);
}

function li(status, name, val) {
  return `<li><i class="dot ${status}"></i><span class="name">${name}</span><span class="val">${val}</span></li>`;
}
function renderLive(res, f) {
  const rows = [];
  const seen = new Set();
  for (const [id, { st, m }] of Object.entries(f.s || {})) {
    if (seen.has(m)) continue;
    seen.add(m);
    const repStart = res.reps[(f.rep || 1) - 1]?.start ?? 0;
    const v = m === 'hipDrop' ? Math.max(0, f.m.hipY - res.frames[repStart].m.hipY) : f.m[m];
    rows.push(li(st, t(`ck_${id}`), fmtMeasure(m, v)));
  }
  if (res.metrics) rows.push(li('none', t('lvSpeed'), `${fmt(f.v, 2)} m/s`));
  $('liveList').innerHTML = rows.join('');
}
function renderRepCard(res, rep) {
  if (!rep) { $('repCardTitle').textContent = t('repScoreNone'); $('repChecks').innerHTML = ''; return; }
  $('repCardTitle').textContent = res.hold ? `${t('score')} ${rep.score}` : t('repScore', { n: rep.n, score: rep.score });
  $('repChecks').innerHTML = rep.checks.map((c) => li(c.status, checkName(c), checkValue(c))).join('');
}

function renderStats(res) {
  const d = details();
  const reps = res.reps;
  const avg = (k) => (reps.length ? reps.reduce((s, r) => s + r[k], 0) / reps.length : NaN);
  const tiles = res.hold
    ? [[`${fmt(reps[0].holdS, 1)} s`, t('holdTime')], [`${fmt(res.duration, 1)} s`, t('thHold')]]
    : [
      ...(res.metrics ? [[`${fmt(avg('meanV'), 2)} m/s`, t('stAvgV')], [`${fmt(avg('romCm'))} cm`, t('stRom')]] : []),
      [`#${res.best ?? '–'} · ${reps[res.best - 1]?.score ?? '–'}`, t('stBest')],
      [`#${res.worst ?? '–'} · ${reps[res.worst - 1]?.score ?? '–'}`, t('stWorst')],
      [`${res.velocityLossPct}%`, t('stLoss')],
    ];
  if (!res.hold && d.dumbbellKg > 0) {
    if (res.metrics) tiles.push([`${fmt(avg('meanW'))} W`, t('stPower')]);
    tiles.push([`${d.count} × ${fmt(d.dumbbellKg, 1)} kg`, t('stLoad')]);
  }
  if (res.variants.length) tiles.push([res.variants.map((v) => (v === 'A' || v === 'B' ? v : '!')).join(' / '), t('stVariant')]);
  $('stats').innerHTML = tiles.map(([b, s]) => `<div class="stat"><b>${b}</b><span>${s}</span></div>`).join('');
}

function renderTable(res) {
  if (res.hold) {
    $('repTable').innerHTML = `<thead><tr><th>${t('score')}</th>${res.reps[0].checks.map((c) => `<th style="white-space:normal">${checkName(c)}</th>`).join('')}</tr></thead>
      <tbody><tr><td><span class="pill ${statusOfScore(res.score)}">${res.score}</span></td>${res.reps[0].checks.map((c) => `<td style="white-space:normal"><i class="dot ${c.status}"></i>${checkValue(c)}</td>`).join('')}</tr></tbody>`;
    return;
  }
  const M = res.metrics;
  const head = M ? ['thRep', 'thScore', 'thRom', 'thUp', 'thDown', 'thMeanV', 'thPeakV', 'thIssues'] : ['thRep', 'thScore', 'thUp', 'thDown', 'thIssues'];
  const rows = res.reps.map((r) => {
    const flags = r.checks.filter((c) => c.status === 'bad' || c.status === 'warn')
      .map((c) => `<i class="dot ${c.status}"></i>${checkName(c)}`).join('<br>');
    return `<tr data-t="${r.tStart}"><td>${r.n}</td><td><span class="pill ${statusOfScore(r.score)}">${r.score}</span></td>
      ${M ? `<td>${fmt(r.romCm)} cm</td>` : ''}<td>${fmt(r.upS, 1)} s</td><td>${fmt(r.downS, 1)} s</td>
      ${M ? `<td>${fmt(r.meanV, 2)} m/s</td><td>${fmt(r.peakV, 2)} m/s</td>` : ''}<td style="white-space:normal">${flags || '✓'}</td></tr>`;
  }).join('');
  $('repTable').innerHTML = `<thead><tr>${head.map((h) => `<th>${t(h)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody>`;
  $('repTable').querySelectorAll('tbody tr').forEach((tr) => tr.addEventListener('click', () => {
    player.currentTime = parseFloat(tr.dataset.t) + 0.01; player.pause(); setPlayLabel();
    $('stage').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));
}

export function coachItems(res) {
  const items = res.summary
    .filter((s) => s.status !== 'good')
    .sort((a, b) => (b.bad * 2 + b.warn) - (a.bad * 2 + a.warn))
    .map((s) => ({
      status: s.status, title: checkName(s), text: t(`tip_${s.id}`),
      rate: res.hold ? '' : t('coachRate', { n: s.n, bad: s.bad, warn: s.warn }),
    }));
  if (res.velocityLossPct >= 20) items.push({ status: 'warn', title: t('stLoss'), text: t('speedLossNote', { pct: res.velocityLossPct }), rate: '' });
  if (!items.length && res.reps.length) items.push({ status: 'good', title: '✓', text: t('allGood'), rate: '' });
  if (res.variants.some((v) => v === 'A' || v === 'B')) {
    items.push({ status: 'good', title: t('ck_pressDepth'), text: t('bothValid'), rate: res.variants.filter((v) => v === 'A' || v === 'B').map((v) => t(`var_${v}`)).join(' · ') });
  }
  return items;
}
function renderCoach(res) {
  $('coachList').innerHTML = coachItems(res)
    .map((c) => `<li class="${c.status}"><b>${c.title}</b>${c.text}${c.rate ? `<br><small>${c.rate}</small>` : ''}</li>`).join('');
}

// ---------------- Player controls ----------------
function setPlayLabel() { $('playBtn').textContent = player.paused ? t('play') : t('pause'); }
$('playBtn').addEventListener('click', () => { if (player.paused) player.play().catch(() => {}); else player.pause(); });
player.addEventListener('play', () => { setPlayLabel(); loop(); });
player.addEventListener('pause', setPlayLabel);
player.addEventListener('seeked', redraw);
player.addEventListener('loadeddata', redraw);
player.addEventListener('ended', setPlayLabel);
function loop() { redraw(); if (!player.paused && !player.ended) requestAnimationFrame(loop); }
$('speedSel').addEventListener('change', () => { player.playbackRate = parseFloat($('speedSel').value); });
$('ghostToggle').addEventListener('change', redraw);
$('labelToggle').addEventListener('change', redraw);
$('seek').addEventListener('input', () => {
  const res = state.results[state.active];
  if (res) player.currentTime = (parseInt($('seek').value, 10) / 1000) * res.duration;
});
function jumpRep(dir) {
  const res = state.results[state.active];
  if (!res || !res.reps.length || res.hold) return;
  const cur = res.frames[currentIndex()].rep;
  let n;
  if (cur) n = cur + dir;
  else n = dir > 0 ? (res.reps.find((r) => r.tStart > player.currentTime)?.n ?? res.reps.length) : ([...res.reps].reverse().find((r) => r.tEnd < player.currentTime)?.n ?? 1);
  n = Math.max(1, Math.min(res.reps.length, n));
  player.pause();
  player.currentTime = res.reps[n - 1].tStart + 0.01;
}
$('prevRep').addEventListener('click', () => jumpRep(-1));
$('nextRep').addEventListener('click', () => jumpRep(1));
window.addEventListener('resize', () => { if (state.active) redraw(); });
$('againBtn').addEventListener('click', () => $('stepExercise').scrollIntoView({ behavior: 'smooth' }));

// ---------------- Downloads ----------------
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$('csvBtn').addEventListener('click', () => {
  const lines = [];
  for (const [view, res] of Object.entries(state.results)) {
    const ids = res.reps[0]?.checks.map((c) => c.id) || [];
    lines.push(`# ${state.ex.id} - ${view} view - reps`);
    lines.push(['rep', 'score', 'rom_cm', 'up_s', 'down_s', 'mean_v_ms', 'peak_v_ms', 'mean_power_w', ...ids].join(','));
    for (const r of res.reps) {
      const fm = (v, n) => (res.metrics ? fmt(v, n) : '');
      lines.push([r.n, r.score, fm(r.romCm, 1), fmt(r.upS, 2), fmt(r.downS, 2), fm(r.meanV, 3), fm(r.peakV, 3), fm(r.meanW, 1),
        ...r.checks.map((c) => (c.variant ? c.variant : `${fmt(c.value, 2)}:${c.status}`))].join(','));
    }
    const keys = [...new Set(state.ex.checks.map((c) => c.m).filter((m) => m && res.frames[0].m[m] !== undefined))];
    lines.push(`# ${view} view - frames`);
    lines.push(['t_s', 'rep', ...keys, 'speed_ms'].join(','));
    for (const f of res.frames) lines.push([fmt(f.t, 3), f.rep, ...keys.map((k) => fmt(f.m[k], 2)), res.metrics ? fmt(f.v, 3) : ''].join(','));
    lines.push('');
  }
  download(`form-check-${state.ex.id}-${new Date().toISOString().slice(0, 10)}.csv`, lines.join('\n'), 'text/csv');
});
// Raw landmarks for training (see training/README.md). Hold Shift when clicking CSV, or add ?export to the URL.
function exportLandmarks() {
  for (const [view, res] of Object.entries(state.results)) {
    const data = { exercise: state.ex.id, view, W: res.W, H: res.H, heightCm: details().heightCm, frames: res.rawFrames };
    download(`landmarks-${state.ex.id}-${view}-${Date.now()}.json`, JSON.stringify(data), 'application/json');
  }
}
$('csvBtn').addEventListener('click', (e) => { if (e.shiftKey || location.search.includes('export')) exportLandmarks(); });

$('pdfBtn').addEventListener('click', async () => {
  const el = $('report');
  el.innerHTML = buildReport(state.results, state.ex, details(), { checkName, checkValue, coachItems, lang: getLang() });
  await Promise.all([...el.querySelectorAll('img')].map((img) => (img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))));
  if (document.fonts?.ready) await document.fonts.ready;
  window.print();
});

// ---------------- App install (PWA) ----------------
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
}
// The app is not launched yet: the button shows "App coming soon" and cannot be clicked.
// Set APP_LIVE to true to turn installing on.
const APP_LIVE = false;
const installBtn = $('installBtn');
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  if (!APP_LIVE) return;
  installEvt = e; installBtn.hidden = false;
});
if (APP_LIVE) {
  installBtn.addEventListener('click', async () => {
    if (!installEvt) return;
    installEvt.prompt(); await installEvt.userChoice; installEvt = null; installBtn.hidden = true;
  });
  $('installHint').hidden = !(isIOS && !standalone);
} else {
  installBtn.hidden = !!standalone;
  installBtn.disabled = true;
  installBtn.setAttribute('aria-disabled', 'true');
  installBtn.dataset.i18n = 'installSoon';
  installBtn.textContent = t('installSoon');
  $('installHint').hidden = true;
}

// ---------------- Start ----------------
const params = new URLSearchParams(location.search);
const startEx = byId[params.get('exercise')] || null;
if (startEx) state.group = startEx.group;
renderPicker();
if (startEx) selectExercise(startEx);

window.__formcheck = { state, render: renderResults, selectExercise, byId };
