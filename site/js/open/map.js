/* The island: where everything is, and how high the ground stands. Plain numbers with no three.js, so the ground you
   see, the ground a robot drives on and the little map all come from the same place.
   Metres. x grows to the east, z to the south, the sea is at y 0. */
export const SIZE = 1280, HALF = SIZE / 2, CELL = 2, N = SIZE / CELL + 1, SEA = 0;
export const ZONES = [
  { id: 'plaza', name: 'Workshop plaza', x: 0, z: 0, r: 52 },
  { id: 'meadow', name: 'Long meadow', x: -250, z: -70, r: 150 },
  { id: 'forest', name: 'Rustle woods', x: -300, z: 190, r: 140 },
  { id: 'garden', name: 'Clipped garden', x: -95, z: 165, r: 58 },
  { id: 'lake', name: 'Mirror lake', x: -75, z: -270, r: 92 },
  { id: 'hill', name: 'Lookout hill', x: 215, z: -285, r: 150 },
  { id: 'desert', name: 'Copper desert', x: 320, z: 75, r: 185 },
  { id: 'beach', name: 'South beach', x: 40, z: 430, r: 170 },
  { id: 'harbour', name: 'Tin harbour', x: 330, z: 330, r: 70 },
];
export const zoneAt = (x, z) => { let best = null, d = 1; for (const q of ZONES) { const k = Math.hypot(x - q.x, z - q.z) / q.r; if (k < d) { d = k; best = q; } } return best; };

/* ---------- roads: closed or open curves through these points ---------- */
const RING = [[0, -62], [-120, -95], [-235, -165], [-345, -80], [-395, 60], [-390, 205], [-285, 300], [-140, 335], [10, 345], [150, 350], [270, 300], [375, 215], [440, 90], [420, -60], [335, -150], [215, -155], [105, -100]];
const catmull = (P, closed, step = 4) => {
  const n = P.length, out = [], at = (i) => (closed ? P[(i + n) % n] : P[Math.min(n - 1, Math.max(0, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), k = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); } }
  if (!closed) out.push([...P[n - 1]]); return out;
};
export const ROADS = [
  { id: 'ring', kind: 'asphalt', width: 9, closed: true, points: catmull(RING, true) },
  { id: 'north', kind: 'asphalt', width: 7, closed: false, points: catmull([[0, -30], [0, -62]], false) },
  { id: 'south', kind: 'asphalt', width: 7, closed: false, points: catmull([[0, 34], [6, 110], [-10, 220], [10, 345]], false) },
  { id: 'west', kind: 'dirt', width: 5, closed: false, points: catmull([[-36, 0], [-130, 20], [-230, 10], [-320, -10], [-395, 60]], false) },
  { id: 'garden', kind: 'dirt', width: 5, closed: false, points: catmull([[2, 165], [-45, 165]], false) },
  { id: 'summit', kind: 'dirt', width: 5.5, closed: false, points: catmull([[215, -155], [285, -205], [300, -290], [245, -350], [165, -330], [150, -265], [205, -235], [240, -275], [215, -300]], false) },
  { id: 'desert', kind: 'dirt', width: 5, closed: false, points: catmull([[36, 0], [130, 25], [220, 60], [310, 40], [375, 95], [440, 90]], false) },
  { id: 'harbour', kind: 'asphalt', width: 7, closed: false, points: catmull([[270, 300], [325, 335], [360, 372]], false) },
  { id: 'beach', kind: 'dirt', width: 5, closed: false, points: catmull([[10, 345], [30, 395], [40, 428]], false) },
];

/* ---------- the ground ---------- */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return mix(mix(hash(i, j), hash(i + 1, j), a), mix(hash(i, j + 1), hash(i + 1, j + 1), a), b) * 2 - 1; }
export const fbm = (x, y, o = 4) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= 0.5; } return s; };
const zone = Object.fromEntries(ZONES.map((q) => [q.id, q])), from = (id, x, z) => Math.hypot(x - zone[id].x, z - zone[id].z);
/* metres to the coast, positive on land */
export function coast(x, z) { const a = Math.atan2(z, x), r = 505 + 38 * noise(Math.cos(a) * 2.1 + 5, Math.sin(a) * 2.1 + 3) + 14 * noise(Math.cos(a) * 7, Math.sin(a) * 7 + 9); return r - Math.hypot(x, z * 1.02); }
function wild(x, z) {
  const c = coast(x, z), south = ease(-0.1, 0.65, z / (Math.hypot(x, z) + 1)), shore = mix(70, 150, south);
  let h = c < 0 ? Math.max(-14, c * 0.16) : 11 * ease(0, shore, c) + 1.2 * ease(0, 14, c); const land = ease(20, 120, c);
  h += land * (fbm(x / 170, z / 170) * 11 + fbm(x / 46 + 40, z / 46, 3) * 1.6);
  const d = from('hill', x, z); h += 74 * Math.exp(-(d * d) / (2 * 74 * 74)) * (1 + 0.1 * fbm(x / 38, z / 38, 4)) * ease(-6, 40, c);
  const s = ease(1.05, 0.7, from('desert', x, z) / zone.desert.r); if (s > 0) { const w = Math.sin((x * 0.8 + z * 0.45 + 26 * noise(x / 80, z / 80)) / 15); h = mix(h, 11 + (1 - Math.abs(w)) ** 1.6 * 6.5 + fbm(x / 60, z / 60) * 4, s * land); }
  const l = from('lake', x, z) * (1 + 0.16 * noise(x / 50 + 9, z / 50)); h = mix(h, 7.5, ease(150, 96, l)); if (l < 100) h = mix(h, 0.5, ease(98, 40, l));
  h = mix(h, 12, ease(78, 44, Math.hypot(x, z))); h = mix(h, 11, ease(82, 54, from('garden', x, z))); h = mix(h, 2.6, ease(80, 40, from('harbour', x, z)));
  return h;
}
export const LAKE = { x: zone.lake.x, z: zone.lake.z, r: 100, level: 6.2 };

const H = new Float32Array(N * N), ROAD = new Float32Array(N * N).fill(99), KIND = new Uint8Array(N * N);
for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) H[k] = wild(i * CELL - HALF, j * CELL - HALF);
{ /* roads are laid at a gentle grade, and the ground is cut or filled to meet them */
  const raw = H.slice(), lift = new Float32Array(N * N), sum = new Float32Array(N * N), REACH = 22, look = (x, z) => raw[clamp(Math.round((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.round((x + HALF) / CELL), 0, N - 1)];
  for (const r of ROADS) {
    let y = r.points.map(([x, z]) => Math.max(2, look(x, z))); const n = y.length;
    for (let s = 0; s < 60; s++) y = y.map((v, i) => (!r.closed && (i === 0 || i === n - 1) ? v : (y[(i - 1 + n) % n] + v * 2 + y[(i + 1) % n]) / 4)); r.heights = y;
  }
  const ring = ROADS[0]; for (const r of ROADS.slice(1)) for (const e of [0, r.points.length - 1]) { const [x, z] = r.points[e]; let b = 1e9, q = 0; ring.points.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < b) { b = d; q = i; } }); if (b < 8) { const dy = ring.heights[q] - r.heights[e]; r.heights = r.heights.map((v, i) => v + dy * Math.max(0, 1 - Math.abs(i - e) / 18)); } }
  for (const r of ROADS) for (let i = 0; i < r.points.length; i++) { const [x, z] = r.points[i], ci = Math.round((x + HALF) / CELL), cj = Math.round((z + HALF) / CELL), R = Math.ceil((REACH + 6) / CELL);
    for (let j = cj - R; j <= cj + R; j++) for (let q = ci - R; q <= ci + R; q++) { if (j < 0 || q < 0 || j >= N || q >= N) continue; const k = j * N + q, d = Math.hypot(q * CELL - HALF - x, j * CELL - HALF - z), e = d - r.width / 2; if (e < ROAD[k]) { ROAD[k] = e; KIND[k] = r.kind === 'asphalt' ? 1 : 2; } const w = 1 / (d * d * d + 1); lift[k] += r.heights[i] * w; sum[k] += w; } }
  for (let k = 0; k < H.length; k++) if (sum[k] && ROAD[k] < REACH) H[k] = mix(lift[k] / sum[k], raw[k], ease(1.5, REACH, ROAD[k]));
}
const grid = (A, x, z) => { const u = clamp((x + HALF) / CELL, 0, N - 1.001), v = clamp((z + HALF) / CELL, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + N] * (1 - a) + A[k + N + 1] * a) * b; };
export const heightAt = (x, z) => grid(H, x, z);
/* metres from the nearest road's edge, negative on the road, 99 when far */
export const roadAt = (x, z) => grid(ROAD, x, z);
export const roadKind = (x, z) => ['none', 'asphalt', 'dirt'][KIND[clamp(Math.round((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.round((x + HALF) / CELL), 0, N - 1)]];
export const slopeAt = (x, z) => Math.hypot(heightAt(x + 1.5, z) - heightAt(x - 1.5, z), heightAt(x, z + 1.5) - heightAt(x, z - 1.5)) / 3;
export const waterAt = (x, z) => (Math.hypot(x - LAKE.x, z - LAKE.z) < 118 && heightAt(x, z) < LAKE.level ? LAKE.level : SEA);
export const depthAt = (x, z) => waterAt(x, z) - heightAt(x, z);
const inside = (id, x, z, soft = 0.18) => ease(1 + soft, 1 - soft, from(id, x, z) / zone[id].r + 0.12 * noise(x / 34, z / 34));
export const desertAt = (x, z) => inside('desert', x, z), forestAt = (x, z) => inside('forest', x, z), meadowAt = (x, z) => inside('meadow', x, z);
/* what the ground is made of under a point */
export function surfaceAt(x, z) {
  if (depthAt(x, z) > 0.05) return 'water'; if (roadAt(x, z) < 0) return roadKind(x, z); if (Math.hypot(x, z) < 38) return 'paving';
  const h = heightAt(x, z); if (slopeAt(x, z) > 0.75) return 'rock'; if (desertAt(x, z) > 0.5) return 'sand'; if (h < 3.4 && waterAt(x, z) === SEA) return 'sand'; return forestAt(x, z) > 0.55 ? 'leaves' : 'grass';
}
export const heights = H, SPAWN = { x: 0, z: 14, ry: Math.PI };

/* ---------- time trials: gates in driving order, each {x, z, ry} ---------- */
const along = (pts, gap, closed) => { const out = []; let run = gap; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if (!closed && i === pts.length - 1) { out.push({ x: a[0], z: a[1], ry: out.at(-1).ry }); break; } if (run >= gap) { out.push({ x: a[0], z: a[1], ry: Math.atan2(b[0] - a[0], b[1] - a[1]) }); run = 0; } run += Math.hypot(b[0] - a[0], b[1] - a[1]); } return out; };
const dunes = catmull([[150, 32], [215, 5], [275, -25], [340, 0], [395, 45], [385, 120], [325, 165], [255, 150], [215, 105], [150, 60]], false);
export const COURSES = [
  { id: 0, key: 'ring', name: 'Ring road', text: 'One lap of the island on asphalt', gates: along(ROADS[0].points, 130, true), lap: true },
  { id: 1, key: 'dunes', name: 'Dune dash', text: 'Off the road through the copper desert', gates: along(dunes, 70, false) },
  { id: 2, key: 'summit', name: 'Summit climb', text: 'From the ring road to the lookout', gates: along(ROADS[5].points, 80, false) },
];
