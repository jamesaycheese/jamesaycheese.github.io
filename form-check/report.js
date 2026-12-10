// Printable multi-page report. The browser's "Save as PDF" turns it into a PDF,
// which keeps Chinese and Thai text sharp without bundling fonts.
import { t } from './i18n.js';
import { drawChart, mainChartTitle } from './overlay.js';
import { drawDemo } from './demo.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (v, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : '–');
const statusOfScore = (s) => (s >= 85 ? 'good' : s >= 65 ? 'warn' : 'bad');

function chartImg(res, ex, kind) {
  const c = document.createElement('canvas');
  drawChart(c, res, ex, kind, null, 760);
  return c.toDataURL('image/png');
}
function demoImg(ex, tt) {
  const c = document.createElement('canvas');
  c.width = c.height = 300;
  drawDemo(c.getContext('2d'), ex, tt, 300);
  return c.toDataURL('image/png');
}

export function buildReport(results, ex, d, { checkName, checkValue, coachItems, lang }) {
  const locale = { yue: 'zh-HK', zh: 'zh-CN', th: 'th-TH' }[lang] || 'en-GB';
  const date = new Date().toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });
  const views = Object.keys(results);
  const overall = Math.round(views.reduce((s, v) => s + results[v].score, 0) / (views.length || 1));
  const exName = t(`ex_${ex.id}`);
  const head = (sub) => `
    <div class="r-head">
      <div><h1>${t('rpTitle')}</h1><div>${esc(exName)}${sub ? ` · ${sub}` : ''}</div></div>
      <div style="text-align:right">${t('rpDate')}: ${esc(date)}${d.name ? `<br>${t('rpAthlete')}: <b>${esc(d.name)}</b>` : ''}</div>
    </div>`;
  const load = d.dumbbellKg > 0 ? `${d.count} × ${fmt(d.dumbbellKg, 1)} kg` : '–';

  let html = `<section>${head('')}
    <div class="r-grid">
      <div class="r-box"><b>${overall}/100</b>${t('rpOverall')}</div>
      ${views.map((v) => `<div class="r-box"><b>${results[v].score}/100</b>${t(`View_${v}`)} · ${results[v].hold ? `${fmt(results[v].reps[0].holdS, 1)} s` : t('repsFound', { n: results[v].reps.length })}</div>`).join('')}
      <div class="r-box"><b>${load}</b>${t('rpLoad')}</div>
      ${d.heightCm > 100 && d.heightCm < 240 ? `<div class="r-box"><b>${fmt(d.heightCm, 1)} cm</b>${t('rpHeight')}</div>` : ''}
    </div>
    <h2>${t('coachTitle')}</h2>
    <ul class="coach">${views.flatMap((v) => coachItems(results[v]).map((c) =>
      `<li class="${c.status}"><b>${t(`View_${v}`)} · ${esc(c.title)}</b>${esc(c.text)}${c.rate ? `<br><span class="small">${esc(c.rate)}</span>` : ''}</li>`)).join('')}</ul>
    <h2>${t('stepDemo')}</h2>
    <div class="r-shots" style="grid-template-columns:repeat(3,1fr)">
      <figure><img src="${demoImg(ex, 0.2)}" alt=""></figure>
      <figure><img src="${demoImg(ex, ex.ecc === 'toPeak' ? 1.4 : 1.0)}" alt=""></figure>
      <figure><img src="${demoImg(ex, ex.ecc === 'toPeak' ? 2.6 : 1.8)}" alt=""></figure>
    </div>
    <h2>${t('rpHow')}</h2>
    <p>${t('rpHowText')}</p>
    <h2>${t('legalTitle')}</h2>
    <ol class="small">${[1, 2, 3, 4, 5, 6].map((i) => `<li>${t(`legal${i}`)}</li>`).join('')}</ol>
  </section>`;

  for (const v of views) {
    const res = results[v];
    const reps = res.reps;
    const avg = (k) => (reps.length ? reps.reduce((s, r) => s + r[k], 0) / reps.length : NaN);
    const cols = reps[0]?.checks || [];
    html += `<section>${head(t(`View_${v}`))}
      <div class="r-grid">
        <div class="r-box"><b>${res.score}/100</b>${t('score')}</div>
        ${res.hold ? `<div class="r-box"><b>${fmt(reps[0].holdS, 1)} s</b>${t('holdTime')}</div>` : `
        ${res.metrics ? `<div class="r-box"><b>${fmt(avg('meanV'), 2)} m/s</b>${t('stAvgV')}</div>
        <div class="r-box"><b>${fmt(avg('romCm'))} cm</b>${t('stRom')}</div>` : ''}
        <div class="r-box"><b>${res.velocityLossPct}%</b>${t('stLoss')}</div>`}
      </div>
      <h2>${t('rpChecks')}</h2>
      <table><thead><tr>${res.hold ? '' : `<th>${t('thRep')}</th>`}<th>${t('thScore')}</th>${cols.map((c) => `<th style="white-space:normal">${checkName(c)}</th>`).join('')}</tr></thead>
      <tbody>${reps.map((r) => `<tr>${res.hold ? '' : `<td>${r.n}</td>`}<td><span class="pill ${statusOfScore(r.score)}">${r.score}</span></td>
        ${r.checks.map((c) => `<td style="white-space:normal"><i class="dot ${c.status}"></i>${esc(checkValue(c))}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <p class="small">${t('rpLegend')}${res.variants.length ? ' ' + t('bothValid') : ''}</p>
      ${res.hold || !res.metrics ? (res.hold ? '' : `<p class="small">${t('metricsHidden')}</p>`) : `<h2>${t('repTable')}</h2>
      <table><thead><tr>${['thRep', 'thRom', 'thUp', 'thDown', 'thMeanV', 'thPeakV'].map((h) => `<th>${t(h)}</th>`).join('')}${d.dumbbellKg > 0 ? `<th>${t('thPower')}</th>` : ''}</tr></thead>
      <tbody>${reps.map((r) => `<tr><td>${r.n}</td><td>${fmt(r.romCm)} cm</td><td>${fmt(r.upS, 1)} s</td><td>${fmt(r.downS, 1)} s</td>
        <td>${fmt(r.meanV, 2)} m/s</td><td>${fmt(r.peakV, 2)} m/s</td>${d.dumbbellKg > 0 ? `<td>${fmt(r.meanW)} W</td>` : ''}</tr>`).join('')}</tbody></table>`}
      <h2>${esc(mainChartTitle(res, ex))}</h2><img class="chart" src="${chartImg(res, ex, 'main')}" alt="">
      ${res.hold || !res.metrics ? '' : `<h2>${t('chartSpeed')}</h2><img class="chart" src="${chartImg(res, ex, 'v')}" alt="">`}
    </section>`;
    if (res.shots?.length) {
      html += `<section>${head(t(`View_${v}`))}
        <h2>${t('rpShots')}</h2>
        <div class="r-shots">${res.shots.map((s) => `<figure><img src="${s.src}" alt=""><figcaption>${t(s.key)}${res.hold ? '' : ` · #${s.rep}`}</figcaption></figure>`).join('')}</div>
        <p class="small">${t('rpMadeWith')}</p>
      </section>`;
    }
  }
  return html;
}
