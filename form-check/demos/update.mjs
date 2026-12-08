// Rebuilds clips.json from the video files in this folder.
// Usage: node form-check/demos/update.mjs
// A file named <exerciseId>.mp4 (or .webm) becomes the real-person demo for that exercise.
// Credits already written in clips.json are kept.
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXERCISES } from '../exercises.js';

const dir = dirname(fileURLToPath(import.meta.url));
const file = join(dir, 'clips.json');
const old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).clips || {} : {};
const ids = new Set(EXERCISES.map((e) => e.id));
const clips = {};
const MAX_MB = 3;
for (const name of readdirSync(dir).sort()) {
  const m = name.match(/^(.+)\.(mp4|webm)$/i);
  if (!m) continue;
  const id = m[1];
  if (!ids.has(id)) { console.warn(`skip ${name}: "${id}" is not an exercise id (see README.md)`); continue; }
  if (clips[id] && /\.mp4$/i.test(clips[id].src)) continue; // prefer mp4, it plays on every phone
  const mb = statSync(join(dir, name)).size / 1048576;
  if (mb > MAX_MB) console.warn(`warning ${name}: ${mb.toFixed(1)} MB, aim for under ${MAX_MB} MB`);
  const poster = ['jpg', 'webp'].map((x) => `${id}.${x}`).find((p) => existsSync(join(dir, p)));
  clips[id] = { ...(old[id] || {}), src: name, ...(poster ? { poster } : {}) };
  if (!poster) delete clips[id].poster;
}
writeFileSync(file, JSON.stringify({ clips }, null, 2) + '\n');
const missing = EXERCISES.filter((e) => !clips[e.id]).map((e) => e.id);
console.log(`${Object.keys(clips).length} of ${EXERCISES.length} exercises have a real video.`);
if (missing.length) console.log('Still using the animated form guide: ' + missing.join(', '));
