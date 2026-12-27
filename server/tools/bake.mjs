/* Writes site/js/live/ways.js: the courses, the land that can be crossed and the places for gears, as plain data.
   The server reads that file, so it never has to work out the whole island (0.3 s of computing at every start).
   Run it again after a change to site/js/open/map.js, land-build.js, land-flora.js or play-data.js:  npm run bake
   test/ways.test.mjs fails when the file no longer fits the island. */
import { writeFileSync } from 'node:fs';
import * as map from '../../site/js/open/map.js';
import { COURSES } from '../../site/js/open/play-data.js';
import { deckAt } from '../../site/js/open/play-drive.js';
import { build } from '../../site/js/open/land-build.js';
import { plant } from '../../site/js/open/land-flora.js';

export const CELL = 4, SIDE = 264; /* 1056 m across, with the middle of the island in the middle */
const R = 0.75, r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;

export function solidsOf() {
  const made = build(false), { hits } = plant(made, false), grid = new Map();
  for (const s of hits) { const i0 = Math.floor((s.x - s.r) / 8), i1 = Math.floor((s.x + s.r) / 8), j0 = Math.floor((s.z - s.r) / 8), j1 = Math.floor((s.z + s.r) / 8); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 4096 + j; (grid.get(k) || grid.set(k, []).get(k)).push(s); } }
  /* is there something to bump into within r of a point */
  return (x, z, r) => { const y = map.heightAt(x, z) + 0.35; for (let i = Math.floor((x - r) / 8); i <= Math.floor((x + r) / 8); i++) for (let j = Math.floor((z - r) / 8); j <= Math.floor((z + r) / 8); j++) for (const s of grid.get(i * 4096 + j) || []) if ((s.top ?? 99) > y && Math.hypot(s.x - x, s.z - z) < s.r + r) return true; return false; };
}
function lineOf(c) { /* the middle of the way from gate 0 to the finish */
  const road = map.ROADS.find((r) => r.id === c.key), out = [];
  if (road) { const p = road.points, n = p.length, from = c.lap ? 7 : 9, to = c.lap ? n + 7 : n - 1; for (let i = from; i <= to; i++) out.push(p[i % n]); return out; }
  const g = c.gates.map((q) => [q.x, q.z]), n = g.length, at = (i) => g[Math.min(n - 1, Math.max(0, i))];
  for (let i = 0; i < n - 1; i++) { const a = at(i - 1), b = at(i), d = at(i + 1), e = at(i + 2), k = Math.ceil(Math.hypot(d[0] - b[0], d[1] - b[1]) / 5); for (let j = 0; j < k; j++) { const t = j / k; out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (d[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * d[q] - e[q]) * t * t + (3 * b[q] - a[q] - 3 * d[q] + e[q]) * t ** 3))); } }
  out.push(g[n - 1]); return out;
}
/* what the ground leaves of a robot's top speed, for each of the four drives, at a point: tarmac 0, track 1, sand 2, grass 3 */
const KIND = { asphalt: 0, paving: 0, dirt: 1, sand: 2 };
export function bake() {
  const hit = solidsOf(), free = new Uint8Array(SIDE * SIDE), mid = (i) => (i - SIDE / 2 + 0.5) * CELL;
  const open = (x, z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const X = x + a * 2, Z = z + b * 2; if (map.depthAt(X, Z) > -0.35 || map.slopeAt(X, Z) > 0.6) return false; } return deckAt(x, z) < -90 && !hit(x, z, CELL / 2 + R); };
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) free[j * SIDE + i] = open(mid(i), mid(j)) ? 1 : 0;
  /* only what can be reached from the plaza */
  const at = (x, z) => Math.floor(z / CELL + SIDE / 2) * SIDE + Math.floor(x / CELL + SIDE / 2), seen = new Uint8Array(SIDE * SIDE), todo = []; let start = 0, best = 1e9;
  for (let k = 0; k < free.length; k++) if (free[k]) { const d = Math.hypot(mid(k % SIDE), mid((k / SIDE) | 0) - 30); if (d < best) { best = d; start = k; } }
  todo.push(start); seen[start] = 1; while (todo.length) { const k = todo.pop(); for (const d of [1, -1, SIDE, -SIDE]) if (free[k + d] && !seen[k + d]) { seen[k + d] = 1; todo.push(k + d); } }
  /* places for gears: open ground all round, at least 62 m apart, spread over the whole island */
  let s = 7321; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }, cand = [];
  for (let j = 2; j < SIDE - 2; j++) for (let i = 2; i < SIDE - 2; i++) { const k = j * SIDE + i; if (![0, 1, -1, SIDE, -SIDE, SIDE + 1, SIDE - 1, -SIDE + 1, -SIDE - 1].every((d) => seen[k + d])) continue; const x = mid(i), z = mid(j); if (map.coast(x, z) < 14 || map.slopeAt(x, z) > 0.4 || Math.hypot(x, z) < 45) continue; cand.push([x, z, rnd()]); }
  cand.sort((a, b) => a[2] - b[2]); const places = []; for (const [x, z] of cand) if (places.every((p) => Math.hypot(p[0] - x, p[1] - z) >= 62)) places.push([x, z]);
  const bits = Buffer.alloc(SIDE * SIDE / 8); for (let k = 0; k < seen.length; k++) if (seen[k]) bits[k >> 3] |= 1 << (k & 7);
  const courses = COURSES.map((c) => ({ id: c.id, key: c.key, name: c.name, half: c.half, lap: !!c.lap, length: c.length, gates: c.gates.map((g) => [r3(g.x), r3(g.z), r3(g.ry)]), line: lineOf(c).map((p) => [r1(p[0]), r1(p[1]), KIND[map.surfaceAt(p[0], p[1])] ?? 3]) }));
  return { courses, places, side: SIDE, cell: CELL, land: bits.toString('base64'), stats: { free: seen.reduce((a, b) => a + b, 0), cand: cand.length, places: places.length } };
}
if (process.argv[1] === import.meta.filename) {
  const { stats, ...d } = bake();
  writeFileSync(new URL('../../site/js/live/ways.js', import.meta.url), `/* Made by server/tools/bake.mjs from the island itself. Do not edit by hand.\n   courses: gates [x, z, ry] and the middle of the way [x, z, ground]. places: open ground for gears [x, z].\n   land: one bit for each square of ${CELL} m, set where a robot can drive. */\nexport const WAYS = ${JSON.stringify(d)};\n`);
  console.log(stats);
}
