/* The computer racers of a room. In a race they follow the middle of the way from gate to gate; in a gear hunt they find a
   way over land that can be crossed. They speed up, slow down in bends and are never moved from one place to another. */
import { COURSES, LAND, driveOf, pace } from './rules.js';
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), round = (v) => Math.round(v * 100) / 100, ACC = 7, STOP = 11;

/* ---------- races ---------- */
/* per course: metres along the way for each point, how sharp it bends there, and where the gates are */
const LINES = COURSES.map((c) => {
  const p = c.line, s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)); const ry = p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)]; return Math.atan2(b.x - a.x, b.z - a.z); });
  const bend = p.map((_, i) => { const a = Math.max(0, i - 2), b = Math.min(p.length - 1, i + 2); return Math.abs(wrap(ry[b] - ry[a])) / Math.max(1, s[b] - s[a]); }), total = s.at(-1); let from = 0;
  const gates = c.gates.map((g, i) => { if (!i) return 0; if (i === c.gates.length - 1) return total; let b = 1e9, k = from; for (let j = from; j < p.length; j++) { const d = Math.hypot(p[j].x - g.x, p[j].z - g.z); if (d < b) { b = d; k = j; } } from = k; return s[k]; });
  return { p, s, ry, bend, total, gates, start: c.gates[0], end: c.gates.at(-1) };
});
function seat(L, d) { let lo = 0, hi = L.s.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L.s[m] <= d) lo = m; else hi = m; } return lo; }
/* where somebody is who has come d metres, `lane` metres beside the middle */
function spot(L, d, lane, out) {
  let x, z, ry; if (d <= 0) { ry = L.start.ry; x = L.start.x + Math.sin(ry) * d; z = L.start.z + Math.cos(ry) * d; } else if (d >= L.total) { ry = L.ry.at(-1); x = L.end.x + Math.sin(ry) * (d - L.total); z = L.end.z + Math.cos(ry) * (d - L.total); }
  else { const i = seat(L, d), k = (d - L.s[i]) / (L.s[i + 1] - L.s[i] || 1), a = L.p[i], b = L.p[i + 1]; x = a.x + (b.x - a.x) * k; z = a.z + (b.z - a.z) * k; ry = L.ry[i] + wrap(L.ry[i + 1] - L.ry[i]) * k; }
  out.x = round(x + Math.cos(ry) * lane); out.z = round(z - Math.sin(ry) * lane); out.ry = round(wrap(ry));
}
function go(p, L, people, t, dt) { /* one step along the way; t: ms since the start */
  if (p.d == null) { const g = L.start, dx = p.x - g.x, dz = p.z - g.z; p.d = dx * Math.sin(g.ry) + dz * Math.cos(g.ry); p.lane = dx * Math.cos(g.ry) - dz * Math.sin(g.ry); p.side = (p.beat / 6.28 * 2 - 1) * 1.5; p.v = 0; }
  if (t < p.late * 1000) return; const s = dt / 1000, i = seat(L, Math.max(0, p.d)); let want;
  if (p.d >= L.total) want = Math.sqrt(2 * 24 * Math.max(0, L.total + 4 + p.beat * 0.4 - p.d)) * 0.95;
  else { want = pace(driveOf(p.build), people, L.p[i].k, p.skill) * (1 + 0.03 * Math.sin(t / 5200 + p.beat) + 0.02 * Math.sin(t / 1900 + p.beat * 3)); for (let k = 0; k < 4 && i + k < L.bend.length; k++) want = Math.min(want, 1.25 / Math.max(0.02, L.bend[i + k])); }
  p.v = p.v < want ? Math.min(want, p.v + ACC * (1.1 - 0.8 * p.v / Math.max(want, 1)) * s) : Math.max(want, p.v - (p.d >= L.total ? 30 : STOP) * s); if (p.v < 0.05 && p.d >= L.total) p.v = 0; p.d += p.v * s; p.lane += (p.side - p.lane) * (1 - Math.exp(-p.v * s / 25));
}
export const raceBot = {
  /* moves it by dt and gives the gates it went through: [[gate, ms since the start]] */
  step(p, course, people, t, dt) {
    const L = LINES[course], was = p.d, out = []; go(p, L, people, t, dt); const from = was ?? p.d; let i = p.i + 1; while (p.fin == null && i < L.gates.length && p.d >= L.gates[i]) { out.push([i, t + dt * Math.min(1, Math.max(0, (L.gates[i] - from) / (p.d - from || 1)))]); i++; }
    spot(L, p.d, p.lane, p); p.v = round(p.v); return out;
  },
  /* ms since the start at which it will finish, if everything stays as it is */
  rest(p, course, people, t) { const L = LINES[course], q = { ...p }; let n = 6000; while (n-- && (q.d ?? -1) < L.total) { go(q, L, people, t, 100); t += 100; } return t; },
};

/* ---------- gear hunts ---------- */
const N = LAND.side, cost = new Float32Array(N * N), from = new Int32Array(N * N), stamp = new Uint32Array(N * N), shut = new Uint32Array(N * N); let round_ = 0;
function nearest(k) { if (LAND.free(k)) return k; const i0 = k % N, j0 = (k / N) | 0; let b = -1, d = 1e9; for (let r = 1; r < 14 && b < 0; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const q = (j0 + j) * N + i0 + i, e = Math.hypot(i, j); if (e < d && LAND.free(q)) { b = q; d = e; } } return b; }
/* squares between two points, all of them free? */
function straight(ax, az, bx, bz) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (LAND.cell / 16)); for (let i = 1; i < n; i++) if (!LAND.free(LAND.at(ax + (bx - ax) * i / n, az + (bz - az) * i / n))) return false; return true; }
/* the way from a to b as a few straight pieces, or null */
export function wayTo(ax, az, bx, bz) {
  const a = nearest(LAND.at(ax, az)), b = nearest(LAND.at(bx, bz)); if (a < 0 || b < 0) return null; const mark = ++round_, bi = b % N, bj = (b / N) | 0, heap = [], pri = [];
  const push = (k, v) => { let i = heap.length; heap.push(k); pri.push(v); while (i) { const q = (i - 1) >> 1; if (pri[q] <= v) break; heap[i] = heap[q]; pri[i] = pri[q]; i = q; } heap[i] = k; pri[i] = v; };
  const pop = () => { const k = heap[0], K = heap.pop(), P = pri.pop(), n = heap.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && pri[c + 1] < pri[c]) c++; if (pri[c] >= P) break; heap[i] = heap[c]; pri[i] = pri[c]; i = c; } heap[i] = K; pri[i] = P; } return k; };
  const guess = (k) => { const i = Math.abs(k % N - bi), j = Math.abs(((k / N) | 0) - bj); return Math.max(i, j) + 0.414 * Math.min(i, j); }; cost[a] = 0; from[a] = -1; stamp[a] = mark; push(a, 0); let hit = false;
  while (heap.length) { const k = pop(); if (k === b) { hit = true; break; } if (shut[k] === mark) continue; shut[k] = mark; for (let q = 0; q < 8; q++) { const u = [1, -1, 0, 0, 1, 1, -1, -1][q], v = [0, 0, 1, -1, 1, -1, 1, -1][q], m = k + v * N + u; if (shut[m] === mark || !LAND.free(m) || u && v && !(LAND.free(k + u) && LAND.free(k + v * N))) continue; const c = cost[k] + (u && v ? 1.414 : 1); if (stamp[m] !== mark || c < cost[m]) { stamp[m] = mark; cost[m] = c; from[m] = k; push(m, c + guess(m) * 1.001); } } }
  if (!hit) return null; const P = []; for (let k = b; k !== -1; k = from[k]) P.push([LAND.x(k), LAND.z(k)]); P.reverse(); const out = [[ax, az]]; let i = 0; if (LAND.free(LAND.at(ax, az))) P[0] = [ax, az]; else out.push(P[0]);
  while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 60); while (j > i + 1 && !straight(...P[i], ...P[j])) j--; out.push(P[j]); i = j; } if (Math.hypot(bx - out.at(-1)[0], bz - out.at(-1)[1]) > 0.5 && LAND.free(LAND.at(bx, bz))) out.push([bx, bz]); return out;
}
export const huntBot = {
  /* moves it by dt and gives the gear it reached, if any */
  step(p, gears, others, people, die, t, dt) {
    if (p.wait == null) p.wait = 200 + p.late * 1500; if (p.goal != null && !gears.some((g) => g.id === p.goal)) { p.goal = null; p.wait = 250 + die() * 500; p.way = null; }
    if (p.wait > 0) { p.wait -= dt; p.v = round(Math.max(0, p.v - STOP * dt / 1000)); if (p.v && p.way?.length) walk(p, p.v * dt / 1000); return null; }
    if (!p.way) { /* the nearest one that no other computer racer is closer to */
      const d = (q, g) => Math.hypot(q.x - g.x, q.z - g.z), list = [...gears].sort((a, b) => d(p, a) - d(p, b)), g = gears.find((q) => q.id === p.goal) || list.find((q) => !others.some((o) => o !== p && o.goal === q.id && d(o, q) < d(p, q))) || list[0];
      p.goal = g.id; const w = wayTo(p.x, p.z, g.x, g.z); if (!w) { p.goal = null; p.wait = 1000; return null; } p.way = w.slice(1);
    }
    const top = pace(driveOf(p.build), people, 3, p.skill) * 0.86, next = p.way[0]; let want = top; if (next) { const off = Math.abs(wrap(Math.atan2(next[0] - p.x, next[1] - p.z) - p.ry)); want = top * Math.max(0.3, 1 - off * 0.5); } const s = dt / 1000;
    p.v = round(p.v < want ? Math.min(want, p.v + ACC * (1.1 - 0.8 * p.v / want) * s) : Math.max(want, p.v - STOP * s)); walk(p, p.v * s); const g = gears.find((q) => q.id === p.goal); if (g && Math.hypot(g.x - p.x, g.z - p.z) < 1.6) { p.goal = null; p.way = null; p.wait = 200 + die() * 500; return g; } if (!p.way.length) p.way = null; return null;
  },
};
function walk(p, d) { while (d > 0 && p.way?.length) { const [x, z] = p.way[0], l = Math.hypot(x - p.x, z - p.z); if (l > 0.01) { const a = Math.atan2(x - p.x, z - p.z), turn = Math.min(0.45, Math.abs(wrap(a - p.ry))) * Math.sign(wrap(a - p.ry)); p.ry = round(wrap(p.ry + turn)); } if (l <= d) { p.x = x; p.z = z; d -= l; p.way.shift(); } else { p.x += (x - p.x) / l * d; p.z += (z - p.z) / l * d; d = 0; } } p.x = round(p.x); p.z = round(p.z); }
