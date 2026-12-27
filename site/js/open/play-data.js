/* What there is to do on the island: courses, golden gears, loose bolts, goals, and what this browser remembers. */
import * as map from './map.js';
const store = { get(k) { try { return localStorage.getItem('clonkbot.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('clonkbot.' + k, v); return true; } catch { return false; } } };
export { store };

/* ---------- courses: the gates of map.js, with the start moved a few metres clear of the junction it stands on ---------- */
const at = (r, i) => { const p = r.points, a = p[i], b = p[i + 1]; return { x: a[0], z: a[1], ry: Math.atan2(b[0] - a[0], b[1] - a[1]) }; };
export const COURSES = map.COURSES.map((c) => {
  const gates = c.gates.map((g) => ({ ...g })), last = gates.at(-1), road = map.ROADS.find((r) => r.id === c.key);
  if (road) gates[0] = at(road, c.lap ? 7 : 9);
  const kept = gates.filter((g, i) => i === 0 || g === last || Math.hypot(g.x - last.x, g.z - last.z) > 14 || c.lap);
  let length = 0; const all = c.lap ? [...kept, kept[0]] : kept; for (let i = 1; i < all.length; i++) length += Math.hypot(all[i].x - all[i - 1].x, all[i].z - all[i - 1].z);
  return { ...c, gates: all, half: c.key === 'ring' ? 6.6 : c.key === 'dunes' ? 6 : 4.8, length: { ring: 2217, dunes: 639, summit: 529 }[c.key] ?? Math.round(length) };
});

/* ---------- 24 golden gears ---------- */
export const GEARS = [
  [-26, 36], [52, -28], [-62, -48], // around the plaza
  [-205, -118], [-318, -38], [-212, 62], // meadow
  [-345, 150], [-262, 212], [-318, 262], // woods
  [-128, 128], [-72, 206], // garden
  [-176, -292], [-40, -392], [28, -282], // lake
  [100, -400], [354, -222], [196, -288], // hill
  [300, -40], [346, 150], [228, 128], [262, 8], // desert
  [-60, 424], [128, 418], // beach
  [372, 300], // harbour
].map(([x, z], id) => ({ id, x, z }));

/* ---------- loose bolts: rows along the roads ---------- */
export const BOLTS = (() => { const out = []; for (const r of map.ROADS) { let run = 18, side = 1; const p = r.points; for (let i = 1; i < p.length - 3; i++) { run += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (run < 74) continue; run = 0; side = -side; const off = side * r.width * 0.24; for (let q = 0; q < 4 && i + q < p.length - 1; q++) { const a = p[i + q], b = p[i + q + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; out.push({ x: a[0] - (b[1] - a[1]) / l * off, z: a[1] + (b[0] - a[0]) / l * off, back: 0 }); } } } return out; })();
export const BOLT_REST = 45;

/* ---------- goals ---------- */
const count = (s) => Object.values(s.runs).filter(Boolean).length;
export const GOALS = [
  { id: 'far', name: 'Stretch those bearings', text: 'Drive 10 kilometres', need: 10, now: (s) => s.metres / 1000, unit: 'km' },
  { id: 'nine', name: 'Seen it all', text: 'Visit all nine places', need: 9, now: (s) => s.places.length },
  { id: 'top', name: 'Room with a view', text: 'Stand on top of Lookout hill', need: 1, now: (s) => s.top },
  { id: 'air', name: 'Hang time', text: 'Stay in the air for 1.5 seconds', need: 1.5, now: (s) => s.air, unit: 's' },
  { id: 'bolts', name: 'Tidy roads', text: 'Pick up 100 loose bolts', need: 100, now: (s) => s.bolts },
  { id: 'eight', name: 'A few cogs', text: 'Find 8 golden gears', need: 8, now: (s) => s.gears.length },
  { id: 'all', name: 'Full gearbox', text: 'Find all 24 golden gears', need: 24, now: (s) => s.gears.length },
  { id: 'three', name: 'Three flags', text: 'Finish all three time trials', need: 3, now: count },
  { id: 'ghost', name: 'Faster than yesterday', text: 'Beat your own ghost', need: 1, now: (s) => s.ghost },
  { id: 'photo', name: 'Golden picture', text: 'Take a photo at golden hour', need: 1, now: (s) => s.golden },
];
export function loadSave() {
  const s = { metres: 0, places: [], top: 0, air: 0, bolts: 0, gears: [], met: [], runs: {}, ghost: 0, golden: 0, done: [], time: 'noon', sound: true, seen: 0 };
  try { const o = JSON.parse(store.get('island') || '{}'); for (const k in s) if (o && typeof o[k] === typeof s[k] && Array.isArray(o[k]) === Array.isArray(s[k]) && o[k] !== null) s[k] = o[k]; } catch { /* damaged save: begin again */ }
  s.gears = [...new Set(s.gears)].filter((i) => GEARS[i]); s.places = [...new Set(s.places)].filter((i) => map.ZONES.some((z) => z.id === i)); s.done = [...new Set(s.done)].filter((i) => GOALS.some((g) => g.id === i)); for (const k of ['metres', 'air', 'bolts']) if (!(s[k] >= 0)) s[k] = 0; if (!['morning', 'noon', 'golden'].includes(s.time)) s.time = 'noon'; return s;
}

/* ---------- a run on disk: ten samples a second, seven bytes each ---------- */
export const RATE = 6; /* ticks per sample */
export function packPath(a) { const n = a.length / 4, v = new DataView(new ArrayBuffer(n * 7)); for (let i = 0; i < n; i++) { v.setInt16(i * 7, Math.round(a[i * 4] * 40)); v.setInt16(i * 7 + 2, Math.round(a[i * 4 + 1] * 100)); v.setInt16(i * 7 + 4, Math.round(a[i * 4 + 2] * 40)); v.setInt8(i * 7 + 6, Math.max(-127, Math.min(127, Math.round(a[i * 4 + 3] * 40)))); } let s = ''; const u = new Uint8Array(v.buffer); for (let i = 0; i < u.length; i += 4096) s += String.fromCharCode(...u.subarray(i, i + 4096)); return btoa(s); }
export function openPath(t) { const s = atob(t), v = new DataView(Uint8Array.from(s, (c) => c.charCodeAt(0)).buffer), n = Math.floor(s.length / 7), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = v.getInt16(i * 7) / 40; a[i * 4 + 1] = v.getInt16(i * 7 + 2) / 100; a[i * 4 + 2] = v.getInt16(i * 7 + 4) / 40; a[i * 4 + 3] = v.getInt8(i * 7 + 6) / 40; } return a; }
export function bestRun(id) { try { const o = JSON.parse(store.get('run.' + id)); return o && o.ms > 0 && Array.isArray(o.splits) && typeof o.path === 'string' && typeof o.code === 'string' ? o : null; } catch { return null; } }
export const keepRun = (id, run) => store.set('run.' + id, JSON.stringify(run));
export const clock = (ms) => { const n = Math.max(0, Math.round(ms / 10)); return `${Math.floor(n / 6000)}:${String(Math.floor(n / 100) % 60).padStart(2, '0')}.${String(n % 100).padStart(2, '0')}`; };
