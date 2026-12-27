/* The robot's workshop floor: shapes that a machine shop could make (turned, pressed, cut and bent), and the bake that
   finds their edges, seams and sheltered spots, so that paint can wear and dust can settle where it really would.
   A shape is { P: positions, I: triangles, N: normals, E: edges 0..1 }. Sizes are metres. */
import * as THREE from 'three';

/* ---------- profiles ---------- */
/* Rounds the corners of an open 2D line. A point is [a, b, f]: f sets its own radius, 0 leaves it as it is. A second pair
   of points beside each corner keeps the flat parts flat and holds the wear close to the edge. */
let need = 0.05, crude = 0;
/* how long a flat stretch must be to get that extra pair: near, on the road, far away */
export const care = (level) => { need = [0.05, 0.13, 9][level]; crude = [0, 0.004, 0.0165][level]; };
export function round(pts, f = 0.01, seg = 2, keep = true) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], a = pts[i - 1], b = pts[i + 1], fi = p[2] ?? f; let ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - p[0], by = b[1] - p[1]; const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    const sg = fi < 0.0075 ? 1 : seg; if (fi <= crude || la < 1e-6 || lb < 1e-6 || (ax * bx + ay * by) / la / lb < -0.96) { out.push(p); continue; }
    ax /= la; ay /= la; bx /= lb; by /= lb; const t = Math.min(fi, la * 0.45, lb * 0.45), far = t * 2.4 + 0.004;
    if (keep && la > need && la * 0.48 > far) out.push([p[0] + ax * far, p[1] + ay * far]);
    for (let k = 0; k <= sg; k++) { const u = k / sg, w = 1 - u; out.push([p[0] + ax * t * w * w + bx * t * u * u, p[1] + ay * t * w * w + by * t * u * u]); }
    if (keep && lb > need && lb * 0.48 > far) out.push([p[0] + bx * far, p[1] + by * far]);
  }
  out.push(pts.at(-1)); return out;
}

/* ---------- from points to a finished shape ---------- */
function finish(P, I, e) {
  const nv = P.length / 3, N = new Float32Array(P.length), E = new Float32Array(nv), nt = I.length / 3, F = new Float32Array(nt * 4), keep = [];
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); if (l < 1e-9) continue;
    const k = keep.length / 3; keep.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]); F[k * 4] = x / l; F[k * 4 + 1] = y / l; F[k * 4 + 2] = z / l; F[k * 4 + 3] = l;
    for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; }
  }
  for (let i = 0; i < nv; i++) { let l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); if (!l) l = N[i * 3 + 1] = 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l; }
  if (e != null) E.fill(e); else {
    /* how tightly the surface bends at each edge between two faces: a sharp outer edge wears, an inner one collects */
    const seen = new Map(), n = keep.length / 3;
    for (let t = 0; t < n; t++) for (let j = 0; j < 3; j++) {
      const a = keep[t * 3 + j], b = keep[t * 3 + (j + 1) % 3], k = a < b ? a * nv + b : b * nv + a, o = seen.get(k); if (o === undefined) { seen.set(k, t); continue; }
      const f = o * 4, g = t * 4, d = F[f] * F[g] + F[f + 1] * F[g + 1] + F[f + 2] * F[g + 2]; if (d > 0.9995) continue;
      const len = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) || 1e-6, w = Math.min(F[f + 3], F[g + 3]) / len, bend = Math.acos(Math.max(-1, d)) / Math.max(w, 0.003);
      /* the far corner of the other face lies below this one when the edge points outward */
      const c = keep[t * 3 + (j + 2) % 3], out = (P[c * 3] - P[a * 3]) * F[f] + (P[c * 3 + 1] - P[a * 3 + 1]) * F[f + 1] + (P[c * 3 + 2] - P[a * 3 + 2]) * F[f + 2] < 0, v = (out ? 1 : -1) * Math.max(0, Math.min(1, (bend - 10) / 45));
      for (const q of [a, b]) if (Math.abs(v) > Math.abs(E[q])) E[q] = v;
    }
  }
  return { P, I: new Uint32Array(keep), N, E };
}
function skin(rows, n, closed, join) { /* rows: arrays of n vertex numbers */
  for (let j = 0; j < rows.length - 1; j++) { const a = rows[j], b = rows[j + 1]; for (let i = 0; i < (closed ? n : n - 1); i++) { const k = (i + 1) % n; join.push(a[i], a[k], b[i], a[k], b[k], b[i]); } }
}

/* turned on a lathe round y: a profile [radius, height] from the bottom up. wobble(radius, height, angle) cuts knurls and flutes */
export function lathe(prof, n = 32, { wobble, from = 0, to = Math.PI * 2, e } = {}) {
  const P = [], I = [], full = to - from > 6.28, m = full ? n : n + 1, rows = prof.map(([r, y]) => {
    if (r < 1e-5) { P.push(0, y, 0); return new Array(m).fill(P.length / 3 - 1); }
    return Array.from({ length: m }, (_, i) => { const a = from + (i / n) * (to - from), q = wobble ? wobble(r, y, a) : r; P.push(Math.sin(a) * q, y, Math.cos(a) * q); return P.length / 3 - 1; });
  });
  skin(rows, m, full, I); return finish(new Float32Array(P), I, e);
}
export function cyl(top, bottom, h, n = 24, f = 0.008, seg = 2) { const y = h / 2; return lathe(round([[0, -y], [bottom, -y], [top, y], [0, y]], f, seg, n > 15), n); }
export function ball(r, n = 28, from = 0, to = Math.PI) { const k = Math.max(4, Math.round((n * (to - from)) / 6.2832)), p = []; for (let i = 0; i <= k; i++) { const a = from + (i / k) * (to - from); p.push([Math.sin(a) * r, -Math.cos(a) * r]); } return lathe(p, n); }
export function ring(R, r, n = 36, m = 10) { const p = []; for (let i = 0; i <= m; i++) { const a = (i / m) * Math.PI * 2 - Math.PI / 2; p.push([R + Math.cos(a) * r, Math.sin(a) * r]); } return lathe(p, n); }

/* a rounded rectangle carried along a profile [inset, z], from the back, round the outside, to the front. shape(p) bends it. */
export function panel(w, h, r, prof, { cs = 4, sx = 1, sy = 1, back = true, front = true, fill = 1, shape, e } = {}) {
  const P = [], I = [], spec = [], half = Math.min(w, h) / 2, rows = [];
  const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]]; for (let c = 0; c < 4; c++) { for (let i = 0; i <= cs; i++) spec.push([c, (c + i / cs) * Math.PI / 2, 0]); const s = c % 2 ? sy : sx; for (let i = 1; i < s; i++) spec.push([c, (c + 1) * Math.PI / 2, i / s]); }
  const loop = (ins, z) => { const a = w / 2 - ins, b = h / 2 - ins, q = Math.max(0, Math.min(r - ins, a, b)), row = []; for (const [c, t, f] of spec) { const at = (k) => [C[k][0] * (a - q) + Math.cos(t) * q, C[k][1] * (b - q) + Math.sin(t) * q], p = at(c); if (f) { const o = at((c + 1) % 4); p[0] += (o[0] - p[0]) * f; p[1] += (o[1] - p[1]) * f; } P.push(p[0], p[1], z); row.push(P.length / 3 - 1); } rows.push(row); };
  const lid = (from, z, out) => { const k = []; for (let i = 1; i <= fill; i++) k.push([from + (half - 1e-4 - from) * (i / fill), z]); return out ? k.reverse() : k; };
  const all = [...(back ? lid(prof[0][0], prof[0][1], true) : []), ...prof, ...(front ? lid(prof.at(-1)[0], prof.at(-1)[1]) : [])]; for (const [i, z] of all) loop(i, z);
  skin(rows, spec.length, true, I); const A = new Float32Array(P), flat = shape && P; if (shape) for (let i = 0; i < A.length; i += 3) { const q = shape(A[i], A[i + 1], A[i + 2]); A[i] = q[0]; A[i + 1] = q[1]; A[i + 2] = q[2]; } const g = finish(A, I, e);
  /* the open face of a bent sheet takes its light from the bend itself, not from its triangles */
  if (flat && front) for (let i = (rows.length - fill - 1) * spec.length * 3; i < P.length; i += 3) { const h = 1e-3, [x, y, z] = P.slice(i, i + 3), a = shape(x + h, y, z), b = shape(x - h, y, z), c = shape(x, y + h, z), d = shape(x, y - h, z), u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; for (let j = 0; j < 3; j++) g.N[i + j] = n[j] / l; }
  return g;
}
/* a solid block with its upright edges rounded by r and its front and back edges by f */
export function block(w, h, d, r = 0.03, f = 0.01, { cs = 4, seg = 2, ...o } = {}) { const z = d / 2, i = Math.min(0.03, Math.min(w, h) * 0.2) + f; return panel(w, h, r, round([[i, -z], [0, -z], [0, z], [i, z]], f, seg), { cs, ...o }); }
/* the plainest box, with a small bevel that shades as if it were round: 44 triangles */
export function box(w, h, d, b = 0.006, e = 0.12) {
  const P = [], N = [], I = [], s = [w / 2, h / 2, d / 2]; b = Math.min(b, s[0] * 0.8, s[1] * 0.8, s[2] * 0.8); const id = {};
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let a = 0; a < 3; a++) { const g = [x, y, z]; id[[x, y, z, a]] = P.length / 3; P.push(...g.map((v, k) => v * (s[k] - (k === a ? 0 : b)))); N.push(...g.map((v, k) => (k === a ? v : 0))); }
  const tri = (a, b2, c) => { const p = (i) => P.slice(i * 3, i * 3 + 3), A = p(a), B = p(b2), C = p(c), n = [(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])]; if (n[0] * (A[0] + B[0] + C[0]) + n[1] * (A[1] + B[1] + C[1]) + n[2] * (A[2] + B[2] + C[2]) < 0) I.push(a, c, b2); else I.push(a, b2, c); };
  const quad = (a, b2, c, q) => { tri(a, b2, c); tri(b2, q, c); }, g = (a, i, j, k) => { const v = [0, 0, 0]; v[a] = i; v[(a + 1) % 3] = j; v[(a + 2) % 3] = k; return v; };
  for (let a = 0; a < 3; a++) { for (const i of [-1, 1]) quad(id[[...g(a, i, -1, -1), a]], id[[...g(a, i, 1, -1), a]], id[[...g(a, i, -1, 1), a]], id[[...g(a, i, 1, 1), a]]); const u = (a + 1) % 3, v = (a + 2) % 3; for (const j of [-1, 1]) for (const k of [-1, 1]) quad(id[[...g(a, -1, j, k), u]], id[[...g(a, 1, j, k), u]], id[[...g(a, -1, j, k), v]], id[[...g(a, 1, j, k), v]]); }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(id[[x, y, z, 0]], id[[x, y, z, 1]], id[[x, y, z, 2]]);
  return { P: new Float32Array(P), I: new Uint32Array(I), N: new Float32Array(N), E: new Float32Array(P.length / 3).fill(e) };
}
/* 12 triangles, for things seen from far away */
export function cube(w, h, d, e = 0.1) { const P = [], N = [], I = [], s = [w / 2, h / 2, d / 2]; for (let a = 0; a < 3; a++) for (const i of [-1, 1]) { const o = P.length / 3; for (const [j, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; n[a] = i; p[a] = i * s[a]; p[(a + 1) % 3] = j * s[(a + 1) % 3]; p[(a + 2) % 3] = k * s[(a + 2) % 3]; P.push(...p); N.push(...n); } i > 0 ? I.push(o, o + 1, o + 2, o, o + 2, o + 3) : I.push(o, o + 2, o + 1, o, o + 3, o + 2); } return { P: new Float32Array(P), I: new Uint32Array(I), N: new Float32Array(N), E: new Float32Array(P.length / 3).fill(e) }; }
/* every face on its own, for nuts and other things with flat sides */
export function facet(g, e) { const n = g.I.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), E = new Float32Array(n); for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) P[i * 3 + j] = g.P[g.I[i] * 3 + j]; E[i] = e ?? g.E[g.I[i]]; } for (let t = 0; t < n; t += 3) { const a = t * 3, u = [P[a + 3] - P[a], P[a + 4] - P[a + 1], P[a + 5] - P[a + 2]], v = [P[a + 6] - P[a], P[a + 7] - P[a + 1], P[a + 8] - P[a + 2]], x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0], l = Math.hypot(x, y, z) || 1; for (let j = 0; j < 3; j++) { N[a + j * 3] = x / l; N[a + j * 3 + 1] = y / l; N[a + j * 3 + 2] = z / l; } } return { P, N, E, I: Uint32Array.from({ length: n }, (_, i) => i) }; }
/* cut from sheet: any outline (counter-clockwise [x, y]) with a profile [inset, z] like a panel's. holes: outlines that run clockwise. flat: the faces keep their own corners, so a bevel does not shade them */
export function sheet(line, prof, { e, holes = [], flat = false } = {}) {
  const P = [], I = [], loops = [line, ...holes].map((l) => edge(l, prof, P, I)), a = loops.flatMap((r) => r[0]), b = loops.flatMap((r) => r.at(-1)); const still = P.length / 3; if (flat) for (const l of [a, b]) l.forEach((v, i) => { P.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); l[i] = P.length / 3 - 1; }); const cut = (at) => THREE.ShapeUtils.triangulateShape(...((q) => [q[0], q.slice(1)])(loops.map((r, n) => (holes.length ? r.at(at).map((v) => P.slice(v * 3, v * 3 + 2)) : [line, ...holes][n]).map(V2))));
  const front = cut(-1); for (const [i, j, k] of front) I.push(b[i], b[j], b[k]); for (const [i, j, k] of holes.length ? cut(0) : front) I.push(a[i], a[k], a[j]); const g = finish(new Float32Array(P), I, e); if (flat) { g.still = still; g.E.fill(0, still); } return g;
}
const V2 = (p) => new THREE.Vector2(p[0], p[1]);
function edge(line, prof, P, I) {
  const n = line.length, nx = [], rows = []; for (let i = 0; i < n; i++) { const a = line[(i + n - 1) % n], p = line[i], b = line[(i + 1) % n]; let x = b[1] - p[1], y = p[0] - b[0], u = p[1] - a[1], v = a[0] - p[0]; const l = Math.hypot(x, y) || 1, m = Math.hypot(u, v) || 1; x = x / l + u / m; y = y / l + v / m; const q = (x * x + y * y) / 2 || 1; nx.push([x / Math.max(q, 0.35), y / Math.max(q, 0.35)]); }
  for (const [ins, z] of prof) rows.push(line.map((p, i) => { P.push(p[0] - nx[i][0] * ins, p[1] - nx[i][1] * ins, z); return P.length / 3 - 1; })); skin(rows, n, true, I); return rows;
}
/* bent tube, cable or hose through the points; thick(u) scales its radius along the way */
export function pipe(pts, r, seg = 20, m = 8, thick, e) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), f = c.computeFrenetFrames(seg, false), P = [], I = [], rows = [], v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { c.getPointAt(i / seg, v); const q = r * (thick ? thick(i / seg) : 1); rows.push(Array.from({ length: m }, (_, j) => { const a = (j / m) * Math.PI * 2, x = Math.cos(a) * q, y = Math.sin(a) * q, N = f.normals[i], B = f.binormals[i]; P.push(v.x + N.x * x + B.x * y, v.y + N.y * x + B.y * y, v.z + N.z * x + B.z * y); return P.length / 3 - 1; })); }
  for (const [row, sgn] of [[rows[0], 0], [rows[seg], 1]]) for (let j = 1; j < m - 1; j++) sgn ? I.push(row[0], row[j], row[j + 1]) : I.push(row[0], row[j + 1], row[j]);
  skin(rows, m, true, I); return finish(new Float32Array(P), I, e);
}

/* ---------- a part being put together ---------- */
export const KIND = { paint: 0, accent: 1, metal: 2, brass: 3, dark: 4, rubber: 5, glow: 6, track: 7, alu: 8, lens: 9, red: 10, blue: 11,
  /* only for robots that are not made from the parts bin */
  leaf: 12, moss: 13, plum: 14, coral: 15, ivory: 16, lime: 17, sky: 18, orange: 19, slate: 20, ink: 21 };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export class Part {
  constructor(name, x = 0, y = 0, z = 0, up = 0) { this.name = name; this.at = [x, y, z]; this.up = up + y; this.list = []; this.kids = []; this.data = {}; this.turn = [0, 0, 0]; }
  add(kind, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), typeof s === 'number' ? _s.setScalar(s) : _s.set(...s)); this.list.push({ k: KIND[kind], g, m: _m.toArray() }); return this; }
  /* puts a shape that points up (+y) so that it points along a direction */
  aim(kind, g, x, y, z, dx, dy, dz, spin = 0) { _p.set(dx, dy, dz).normalize(); _q.setFromUnitVectors(UP, _p); if (spin) _q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin)); _m.compose(_p.set(x, y, z), _q, _s.setScalar(1)); this.list.push({ k: KIND[kind], g, m: _m.toArray() }); return this; }
  node(name, x = 0, y = 0, z = 0, data = {}, turn = [0, 0, 0]) { const p = new Part(name, x, y, z, this.up); p.data = data; p.turn = turn; this.kids.push(p); return p; }
}
/* Joins what sits in one part of a robot and works out, corner by corner, how sheltered it is and how much dust it holds.
   Gives { P, N, W, K, I, groups }: W = edge, open sky, dust, kind; groups = one run of triangles per kind. */
const DIRS = (() => { const d = []; for (let i = 0; i < 18; i++) { const y = 1 - (i + 0.5) / 9, r = Math.sqrt(1 - y * y), a = i * 2.39996; d.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return d; })(), STEPS = [1.7, 2.9, 4.6, 7, 10.5];
export function join(part, { ground = -1e9, near = [], fine = true } = {}) {
  const list = [...part.list].sort((a, b) => a.k - b.k); let nv = 0, ni = 0; for (const { g } of list) { nv += g.P.length / 3; ni += g.I.length; } if (!nv) return null;
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), W = new Uint8Array(nv * 4), I = new Uint32Array(ni), groups = [], even = new Uint8Array(nv); let v = 0, t = 0;
  for (const { g, m, k } of list) {
    if (g.still) even.fill(1, v + g.still, v + g.P.length / 3); /* a flat face is lit evenly, whatever stands at its corners */
    const n = g.P.length / 3, flip = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0, sx = 1 / (m[0] * m[0] + m[1] * m[1] + m[2] * m[2]), sy = 1 / (m[4] * m[4] + m[5] * m[5] + m[6] * m[6]), sz = 1 / (m[8] * m[8] + m[9] * m[9] + m[10] * m[10]);
    for (let i = 0; i < n; i++) { const a = i * 3, o = (v + i) * 3, x = g.P[a], y = g.P[a + 1], z = g.P[a + 2], q = g.N[a] * sx, r = g.N[a + 1] * sy, s = g.N[a + 2] * sz; P[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; P[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; P[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; const nx = m[0] * q + m[4] * r + m[8] * s, ny = m[1] * q + m[5] * r + m[9] * s, nz = m[2] * q + m[6] * r + m[10] * s, l = Math.hypot(nx, ny, nz) || 1; N[o] = nx / l; N[o + 1] = ny / l; N[o + 2] = nz / l; W[(v + i) * 4] = Math.max(0, g.E[i]) * 255; W[(v + i) * 4 + 1] = Math.max(0, -g.E[i]) * 255; W[(v + i) * 4 + 3] = k; }
    for (let i = 0; i < g.I.length; i += 3) { I[t + i] = g.I[i] + v; I[t + i + 1] = g.I[i + (flip ? 2 : 1)] + v; I[t + i + 2] = g.I[i + (flip ? 1 : 2)] + v; }
    const last = groups.at(-1); if (last?.k === k) { last.n += g.I.length; last.v1 = v + n; } else groups.push({ k, i: t, n: g.I.length, v0: v, v1: v + n }); v += n; t += g.I.length;
  }
  /* a coarse grid of what is solid, then short looks in all directions from every corner */
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
  const c = Math.max(fine ? 0.02 : 0.034, Math.cbrt(((x1 - x0) * (y1 - y0) * (z1 - z0)) / 2e5)), gx = Math.ceil((x1 - x0) / c) + 2, gy = Math.ceil((y1 - y0) / c) + 2, gz = Math.ceil((z1 - z0) / c) + 2, S = new Uint8Array(gx * gy * gz); x0 -= c; y0 -= c; z0 -= c;
  for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, d = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[d] - P[a], wy = P[d + 1] - P[a + 1], wz = P[d + 2] - P[a + 2], n = Math.min(60, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(wx, wy, wz), Math.hypot(ux - wx, uy - wy, uz - wz)) / c)); for (let j = 0; j <= n; j++) for (let k = 0; k <= n - j; k++) { const f = j / n, g = k / n; S[((P[a] + ux * f + wx * g - x0) / c | 0) + gx * (((P[a + 1] + uy * f + wy * g - y0) / c | 0) + gy * ((P[a + 2] + uz * f + wz * g - z0) / c | 0))] = 1; } }
  for (let i = 0; i < nv; i++) {
    const o = i * 3, x = P[o], y = P[o + 1], z = P[o + 2], nx = N[o], ny = N[o + 1], nz = N[o + 2]; let hit = 0, all = 0;
    for (const [dx, dy, dz] of DIRS) { const f = dx * nx + dy * ny + dz * nz; if (f < 0.24) continue; all += f; for (let s = 0; s < 5; s++) { const l = STEPS[s] * c, px = x + nx * c * 0.75 + dx * l, py = y + ny * c * 0.75 + dy * l, pz = z + nz * c * 0.75 + dz * l; let solid = py < ground; if (!solid) { const ix = (px - x0) / c | 0, iy = (py - y0) / c | 0, iz = (pz - z0) / c | 0; solid = px > x0 && py > y0 && pz > z0 && ix < gx && iy < gy && iz < gz && S[ix + gx * (iy + gy * iz)] === 1; } if (!solid) for (const q of near) if ((px - q[0]) ** 2 / q[3] ** 2 + (py - q[1]) ** 2 / q[4] ** 2 + (pz - q[2]) ** 2 / q[5] ** 2 < 1) { solid = true; break; } if (solid) { hit += f * (1 - s * 0.16); break; } } }
    const w = i * 4, open = even[i] ? 0.94 : Math.max(0, 1 - (hit / (all || 1)) * 1.05 - W[w + 1] / 255 * 0.35), h = y + part.up, low = Math.max(0, 1 - h / 0.95); W[w + 1] = open * 255; W[w + 2] = Math.min(1, low * low * 0.75 + Math.max(0, ny) * 0.2 + (1 - open) * 0.3) * 255;
  }
  return { P, N, W, I, groups };
}
