// Run the web app's own analysis on landmark files and write every rep's check values.
// Usage: node training/measure.mjs data/ > training/measurements.csv
// Also writes training/specs.json (the current thresholds) for calibrate.py.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { analyse } from '../analysis.js';
import { byId, EXERCISES } from '../exercises.js';

const dir = process.argv[2] || 'data';
const here = path.dirname(fileURLToPath(import.meta.url));
const specs = {};
for (const ex of EXERCISES) {
  specs[ex.id] = {};
  for (const c of ex.checks) if (c.lim || c.band) specs[ex.id][c.id] = { lim: c.lim, band: c.band };
}
fs.writeFileSync(path.join(here, 'specs.json'), JSON.stringify(specs, null, 1));

console.log('file,exercise,view,rep,check_id,value,status');
for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
  const ex = byId[d.exercise];
  if (!ex) { console.error(`${name}: unknown exercise "${d.exercise}"`); continue; }
  const r = analyse(d.frames, ex, { heightCm: d.heightCm || 170, view: d.view || 'auto', dumbbellKg: 0, count: 1 });
  if (r.error) { console.error(`${name}: ${r.error}`); continue; }
  for (const rep of r.reps) for (const c of rep.checks) {
    if (!Number.isFinite(c.value)) continue;
    console.log([name, ex.id, r.view, rep.n, c.id, c.value.toFixed(3), c.status].join(','));
  }
  console.error(`${name}: ${r.reps.length} reps, score ${r.score}`);
}
