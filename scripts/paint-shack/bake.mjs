// Paints the shack's rooms into src/art/shack. Usage: node scripts/paint-shack/bake.mjs [room ...] [--hour morning|evening] [--draft dir]
// Each room is baked for the morning and the evening, four frames each, for the flicker and the swell.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { H, png, render, Scene, up, W } from './engine.mjs';
import { hour } from './props.mjs';

const ROOMS = ['main', 'main-open', 'loft', 'workshop', 'jetty', 'cellar'], HOURS = ['morning', 'evening'], FLICK = [1, .94, 1.05, .97];
const out = fileURLToPath(new URL('../../src/art/shack/', import.meta.url));

if (isMainThread) {
  const args = process.argv.slice(2), option = flag => { const i = args.indexOf(flag); return i < 0 ? null : args.splice(i, 2)[1]; };
  const draft = option('--draft'), only = option('--hour'), areasFile = path.join(out, 'areas.json'), areas = {};
  try { Object.assign(areas, JSON.parse(readFileSync(areasFile, 'utf8'))); } catch { /* The first bake. */ }
  const jobs = []; mkdirSync(out, { recursive: true });
  for (const room of args.length ? args : ROOMS) for (const time of only ? [only] : HOURS) for (let f = 0; f < (draft ? 1 : 4); f++) jobs.push({ room, time, f, draft });
  const next = () => { const job = jobs.shift(); if (!job) return; new Worker(new URL(import.meta.url), { workerData: job }).on('message', box => { areas[job.room] = box; }).on('error', e => { console.error(job.room, e.stack); process.exitCode = 1; }).on('exit', next); };
  for (let i = 0; i < Math.max(1, cpus().length - 4); i++) next();
  process.on('exit', () => { if (!draft) writeFileSync(areasFile, JSON.stringify(Object.fromEntries(ROOMS.filter(r => areas[r]).map(r => [r, areas[r]])), null, 2) + '\n'); });
} else {
  const { room, time, f, draft } = workerData; hour.morning = time === 'morning';
  const made = await import(`./rooms/${room.split('-')[0]}.mjs`), s = new Scene(); made.default(s, room.endsWith('-open'));
  if (hour.morning) { // daylight: more of it everywhere, and the sun in place of the last of the sunset
    s.ambient *= made.daylight?.ambient ?? 2; s.coolAmbient = made.daylight?.cool ?? .3;
    for (const l of s.lights) if (l.dir) { l.I = made.daylight?.sun ?? 3.2; l.warm = 1; }
    if (made.daylight?.window) { s.light({ p: made.daylight.window, I: 1.5, r: 2.3, near: .3, wrap: 1 }); s.light({ p: [0, 2.1, -1.9], I: .55, r: 3.4, wrap: 1 }); }
  }
  const g = render(s, made.cam, { time: f, flick: FLICK[f] });
  if (draft) png(path.join(draft, `${room}-${time}.png`), up(g.rgba, 2), W * 2, H * 2); else png(path.join(out, `${room}-${time}-${f}.png`), g.rgba);
  if (!f && time === 'evening') { // outlines and click areas for everything named
    const box = {}, is = (n, x, y) => x >= 0 && y >= 0 && x < W && y < H && g.groups[g.ob[y * W + x]] === n;
    for (let i = 0; i < W * H; i++) { const n = g.groups[g.ob[i]]; if (!n) continue; const x = i % W, y = i / W | 0, b = box[n] ??= [x, y, x, y]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
    if (!draft) for (const n in box) { const o = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!is(n, x, y) && (is(n, x + 1, y) || is(n, x - 1, y) || is(n, x, y + 1) || is(n, x, y - 1))) o.set([255, 240, 160, 255], (y * W + x) * 4); png(path.join(out, `${room}-to-${n}.png`), o); }
    parentPort.postMessage(box); }
}
