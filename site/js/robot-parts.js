/* Every part of a robot, built the way a small workshop would build it: a dark frame inside, pressed panels with gaps
   between them, bolts that hold them, bearings at the joints and hoses across. Each function fills a Part (robot-kit.js).
   q is the level of detail: 0 close up, 1 the robot you drive, 2 far away. */
import * as THREE from 'three';
import { Part, round, lathe, cyl, ball, ring, panel, block, box, cube, facet, sheet, pipe, care } from './robot-kit.js';

const HP = Math.PI / 2, TAU = Math.PI * 2, kept = new Map();
let q = 0;
const at = (a, b, c) => (q === 0 ? a : q === 1 ? b : c), memo = (k, f) => { k = q + k; if (!kept.has(k)) kept.set(k, f()); return kept.get(k); };
/* shapes that are used again and again */
const Cy = (a, b, h, n = 28, f = 0.008) => memo(`c${a},${b},${h},${n},${f}`, () => cyl(a, b, h, at(n, Math.max(7, Math.round(n * 0.48)), Math.max(6, Math.round(n * 0.43))), f, at(n > 18 ? 2 : 1, 1, 1)));
const Bl = (w, h, d, r = 0.03, f = 0.01, big = false) => memo(`b${w},${h},${d},${r},${f}`, () => (big ? block(w, h, d, r, f, { cs: at(4, 3, 1), seg: 1 }) : q === 2 && Math.max(w, h, d) < 0.17 ? cube(w, h, d) : q === 2 || (q === 1 && Math.max(w, h, d) < 0.16) ? box(w, h, d, Math.min(0.03, r), 0.08) : Math.max(w, h, d) < 0.08 ? block(w, h, d, r, f, { cs: 2, seg: 1 }) : block(w, h, d, r, f, { cs: at(4, 2, 1), seg: at(2, 1, 1) })));
const Bx = (w, h, d, b = 0.006) => memo(`x${w},${h},${d},${b}`, () => (q === 2 ? cube(w, h, d) : box(w, h, d, b)));
const Ri = (R, r, n = 40, m = 10) => memo(`r${R},${r},${n}`, () => ring(R, r, at(n, Math.round(n * 0.55), 14), at(m, 5, 3)));
const Ba = (r, n = 24) => memo(`s${r},${n}`, () => ball(r, at(n, Math.round(n * 0.6), 12)));
const Pi = (key, pts, r, seg = 18, m = 8, thick) => memo('p' + key, () => pipe(pts, r, at(seg, Math.min(seg, 12), 5), at(m, 5, 3), thick));
const La = (key, prof, n = 40, f = 0.01, o) => memo('l' + key, () => lathe(round(prof, f, at(2, 1, 1), q < 2), at(n, Math.max(8, Math.round(n * 0.46)), Math.max(8, Math.round(n * 0.42))), o));

/* a bolt head on its washer, pointing out along a direction */
function bolt(p, x, y, z, dx, dy, dz, r = 0.017, kind = 'metal') {
  if (q === 2 || (q === 1 && r < 0.0122)) return; const h = r * 0.95;
  if (q === 0) p.aim(kind, memo('wash' + r, () => lathe([[r * 1.5, 0], [r * 1.44, r * 0.26], [r * 0.9, r * 0.3]], 10)), x, y, z, dx, dy, dz);
  p.aim(kind, memo('hex' + r, () => facet(lathe([[r, 0], [r, h], [r * 0.8, h * 1.18], [0, h * 1.18]].slice(0), 6), 0.35)), x, y, z, dx, dy, dz, (x * 91 + y * 57 + z * 33) % TAU);
}
const bolts = (p, list, d, r, kind) => list.forEach(([x, y, z]) => bolt(p, x, y, z, ...d, r, kind));
const round8 = (p, n, R, y, r, kind, up = 1) => { for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU; bolt(p, Math.sin(a) * R, y, Math.cos(a) * R, 0, up, 0, r, kind); } };
/* a louvred opening that faces +z (turn it with ry) */
function vent(p, x, y, z, w, h, n, ry = 0, frame = 'dark', rx = 0) {
  const c = Math.cos(ry), s = Math.sin(ry), put = (k, g, dx, dy, dz, tilt = 0) => p.add(k, g, x + dx * c + dz * s, y + dy, z - dx * s + dz * c, rx + tilt, ry, 0);
  put('dark', Bx(w, h, 0.012), 0, 0, 0.002); if (q === 2) return;
  put(frame, memo(`vf${w},${h}`, () => panel(w + 0.034, h + 0.034, 0.018, round([[0, 0], [0, 0.017], [0.017, 0.017], [0.017, 0.002]], 0.004, 1), { cs: at(3, 1, 1), back: false, front: false })), 0, 0, 0);
  for (let i = 0; i < n; i++) put(frame, Bx(w, (h / n) * 0.86, 0.006, 0.002), 0, ((i + 0.5) / n - 0.5) * h, 0.012, -0.62);
}
/* a rubber gaiter: folds between two radii, standing on y = 0 */
const gaiter = (a, b, h, n, k = '') => memo(`g${a},${b},${h},${n}${k}`, () => { const m = at(n * 2, n * 2, 2), P = []; for (let i = 0; i <= m; i++) { const u = i / m; P.push([a + (b - a) * u + (i % 2 ? at(0.014, 0.012, 0) : 0), h * u]); } return lathe(P, at(24, 14, 8)); });
/* a hose with a ribbed skin and a clamp at both ends */
function hose(p, key, pts, r = 0.02, seg = 34, kind = 'rubber') {
  if (q === 2) return; p.add(kind, Pi('h' + key, pts, r, at(seg, Math.round(seg * 0.3)), at(7, 5), q === 0 ? (u) => 1 + (Math.round(u * seg) % 2 ? 0.1 : -0.06) : null));
  if (q === 0) for (const [a, b] of [[pts[0], pts[1]], [pts.at(-1), pts.at(-2)]]) p.aim('alu', memo('cl' + r, () => cyl(r * 1.35, r * 1.35, r * 1.5, 14, 0.003, 1)), ...a, b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}
const cable = (p, key, pts, r = 0.011, kind = 'rubber') => { if (q < 2) p.add(kind, Pi('w' + key, pts, r, 18, 6)); };
/* a joint seen end on, along +y: outer race, seal, cap and a ring of bolts. h = half its length */
function bearing(p, x, y, z, dx, dy, dz, R, h, body = 'accent', n = 6) {
  p.aim(body, La(`bj${R},${h}`, [[0, -h], [R * 0.9, -h], [R, -h + R * 0.12], [R, h - R * 0.12], [R * 0.9, h], [0, h]], 32, R * 0.09), x, y, z, dx, dy, dz); if (q === 2) return;
  const l = Math.hypot(dx, dy, dz), ux = dx / l, uy = dy / l, uz = dz / l;
  for (const s of [-1, 1]) {
    p.aim('dark', memo(`bs${R}`, () => lathe([[R * 0.76, -0.002], [R * 0.76, 0.004], [R * 0.6, 0.004]], at(28, 10))), x + ux * h * s, y + uy * h * s, z + uz * h * s, ux * s, uy * s, uz * s);
    if (q === 0 || s * (dx + dz) > 0 || dz) p.aim('alu', memo(`bc${R}`, () => lathe(round([[R * 0.62, 0], [R * 0.62, R * 0.12], [R * 0.4, R * 0.16], [R * 0.24, R * 0.16], [R * 0.24, R * 0.08], [0, R * 0.08]], q ? 0 : R * 0.03, 1), at(24, 10))), x + ux * h * s, y + uy * h * s, z + uz * h * s, ux * s, uy * s, uz * s);
    if (q === 0) { const g = memo(`bb${R}${n}`, () => { const t = new Part(''); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; bolt(t, Math.sin(a) * R * 0.51, R * 0.13, Math.cos(a) * R * 0.51, 0, 1, 0, R * 0.075); } return t.list; }); for (const it of g) stack(p, it, x + ux * h * s, y + uy * h * s, z + uz * h * s, ux * s, uy * s, uz * s); }
  }
}
/* puts one finished item of a small group somewhere else */
const _a = new THREE.Matrix4(), _b = new THREE.Matrix4(), _q = new THREE.Quaternion(), _u = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _o = new THREE.Vector3(1, 1, 1);
function stack(p, it, x, y, z, dx, dy, dz) { _q.setFromUnitVectors(_u, _d.set(dx, dy, dz)); _a.compose(_d.set(x, y, z), _q, _o).multiply(_b.fromArray(it.m)); p.list.push({ k: it.k, g: it.g, m: _a.toArray() }); }
/* a rod and cylinder between two points of one part */
function ram(p, a, b, r, fill = 0.55, body = 'dark') {
  const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), m = (t) => a.map((v, i) => v + d[i] * t); p.aim(body, Cy(r, r, +(l * fill).toFixed(3), 16, 0.004), ...m(fill / 2), ...d); p.aim('alu', Cy(r * 0.45, r * 0.45, +l.toFixed(3), 10, 0.002), ...m(0.5), ...d);
  if (q === 0) { p.aim('brass', Cy(r * 1.12, r * 1.12, r * 0.7, 16, 0.003), ...m(fill), ...d); p.aim('metal', Cy(r * 1.08, r * 1.08, r * 0.5, 16, 0.003), ...m(0.04), ...d); }
}

/* ---------- heads: they stand on y = 0, the face looks along +z ---------- */
/* a face behind glass: a deep bezel, its rubber seal and the screws that hold it */
function bezel(h, w, ht, r, z, y, deep = 0.05, kind = 'dark', inner = [0.86, 0.6], screws = true) {
  const iw = (w - inner[0]) / 2 - 0.004;
  h.add(kind, memo(`bz${w},${ht},${z}`, () => panel(w, ht, r, round([[0, -deep], [0, 0.028], [0.022, 0.034], [iw - 0.004, 0.026], [iw, -deep + 0.03]], 0.008, at(2, 1, 1)), { cs: at(6, 3, 1), back: false, front: false })), 0, y, z);
  if (q === 0) h.add('rubber', memo(`bs${w},${ht}`, () => panel(inner[0] + 0.012, inner[1] + 0.012, r * 0.8, round([[-0.004, -deep + 0.02], [-0.004, -deep + 0.045], [0.014, -deep + 0.045], [0.014, -deep + 0.02]], 0.006, 1), { cs: 5, back: false, front: false })), 0, y, z);
  if (screws) for (const sx of [-1, 1]) for (const sy of [-1, 1]) bolt(h, sx * (w / 2 - iw * 0.55 - 0.012), y + sy * (ht / 2 - iw * 0.55 - 0.012), z + 0.03, 0, 0, 1, 0.0115);
}
function antenna(h, x, y, z, k = 1) {
  const a = h.node('antenna', x, y - 0.03, z); a.add('metal', La('an0', [[0, 0], [0.1, 0], [0.1, 0.03], [0.07, 0.045], [0.07, 0.07], [0, 0.07]], 20, 0.006)); if (q < 2) a.add('rubber', gaiter(0.045, 0.028, 0.055, 3), 0, 0.066, 0);
  a.add('alu', Cy(0.013, 0.018, 0.34 * k, 10, 0.002), 0, 0.18 * k + 0.03, 0); if (q === 0) { a.add('dark', memo('spr' + k, () => { const P = []; for (let i = 0; i <= 60; i++) { const t = (i / 60) * TAU * 5; P.push([Math.cos(t) * 0.022, 0.12 + (i / 60) * 0.09 * k, Math.sin(t) * 0.022]); } return pipe(P, 0.005, 60, 4); })); }
  const b = 0.36 * k + 0.08; a.add('alu', La('an1' + k, [[0, -0.075], [0.05, -0.075], [0.074, -0.04], [0.074, -0.018], [0, -0.018]], 22, 0.006), 0, b, 0); a.add('glow', memo('anl', () => lathe(Array.from({ length: at(7, 5, 3) }, (_, i) => { const t = (i / at(6, 4, 2)) * HP; return [Math.cos(t) * 0.066 + 1e-7, Math.sin(t) * 0.078 - 0.018]; }).map((p, i, l) => (i === l.length - 1 ? [0, p[1]] : p)), at(22, 14, 8))), 0, b, 0);
  if (q === 0) for (let i = 0; i < 4; i++) a.add('metal', memo('cage', () => pipe([[0.074, -0.02, 0], [0.078, 0.03, 0], [0.05, 0.072, 0], [0, 0.084, 0]], 0.0045, 10, 5)), 0, b, 0, 0, i * HP);
}
const HEADS = {
  tube(h) {
    /* an old set: a front shell, a stepped back shell and a dark gap where they meet */
    h.add('dark', Bl(1.1, 0.82, 0.8, 0.14, 0.02), 0, 0.48, -0.01);
    h.add('accent', memo('tvf', () => panel(1.18, 0.9, 0.17, round([[0.07, -0.02], [0, -0.02], [0, 0.36, 0.05], [0.055, 0.405, 0.03], [0.1, 0.405], [0.1, 0.3]], 0.012, at(3, 1, 1)), { cs: at(7, 3, 2), back: false, front: false })), 0, 0.48, 0);
    h.add('accent', memo('tvb', () => panel(1.18, 0.9, 0.17, round([[0.2, -0.43], [0.09, -0.43, 0.05], [0.05, -0.27, 0.03], [0, -0.25, 0.02], [0, -0.034], [0.06, -0.034]], 0.012, at(3, 1, 1)), { cs: at(7, 3, 2), front: false })), 0, 0.48, 0);
    h.add('brass', memo('tvr', () => panel(1.04, 0.77, 0.13, round([[0, 0.36], [0, 0.428], [0.02, 0.428], [0.02, 0.37]], 0.006, at(2, 1, 1)), { cs: at(6, 3, 2), back: false, front: false })), 0, 0.48, 0);
    bezel(h, 1.0, 0.73, 0.11, 0.42, 0.48, 0.05);
    for (const s of [-1, 1]) {
      const x = s * 0.585; h.aim('brass', La('tk0', [[0, 0], [0.21, 0], [0.21, 0.03], [0.17, 0.05], [0, 0.05]], 36, 0.008), x, 0.48, 0, s, 0, 0); if (q === 0) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; bolt(h, x + s * 0.044, 0.48 + Math.sin(a) * 0.188, Math.cos(a) * 0.188, s, 0, 0, 0.0095); }
      h.aim('paint', La('tk1', [[0, 0.04], [0.15, 0.04], [0.142, 0.14], [0.1, 0.15], [0.1, 0.135], [0, 0.135]], at(60, 30, 24), 0.008, { wobble: q === 0 ? (r, y, a) => (y > 0.05 && y < 0.138 && r > 0.13 ? r * (1 + 0.035 * Math.sign(Math.sin(a * 15))) : r) : null }), x, 0.48, 0, s, 0, 0); h.aim('metal', Cy(0.055, 0.06, 0.05, 20), x + s * 0.15, 0.48, 0, s, 0, 0);
    }
    vent(h, 0, 0.45, -0.434, 0.6, 0.3, 7, Math.PI, 'accent'); if (q < 2) for (const sx of [-1, 1]) for (const sy of [-1, 1]) bolt(h, sx * 0.4, 0.45 + sy * 0.24, -0.43, 0, 0, -1, 0.013);
    cable(h, 'tv', [[0.3, 0.16, -0.4], [0.36, 0.06, -0.48], [0.2, -0.04, -0.4], [0.06, -0.04, -0.2]], 0.014);
    if (q < 2) for (const s of [-1, 1]) bolt(h, s * 0.4, 0.93, 0.2, 0, 1, 0, 0.012);
    antenna(h, 0.24, 0.93, -0.05);
  },
  dome(h) {
    const S = [1, 0.88, 0.95], arc = (a0, a1, r, n, inner) => { const p = [[Math.cos(a0) * inner, Math.sin(a0) * inner]]; for (let i = 0; i <= n; i++) { const t = a0 + ((a1 - a0) * i) / n; p.push([Math.max(0, Math.cos(t) * r), Math.sin(t) * r, 0]); } return p; };
    h.add('dark', Ba(0.585, 30), 0, 0.5, 0, 0, 0, 0, S);
    h.add('paint', memo('dm1', () => { const p = arc(0.045, HP - 1e-6, 0.6, at(16, 9, 5), 0.57); p[p.length - 1] = [0, 0.6]; return lathe(p, at(56, 32, 16)); }), 0, 0.5, 0, 0, 0, 0, S);
    h.add('paint', memo('dm2', () => { const p = arc(-0.62, -0.02, 0.6, at(9, 6, 3), 0.55); p.push([Math.cos(0.02) * 0.57, -0.012]); return lathe(p, at(56, 32, 16)); }), 0, 0.5, 0, 0, 0, 0, S);
    h.add('brass', La('dmc', [[0.34, 0], [0.45, 0], [0.47, 0.03], [0.47, 0.075], [0.44, 0.11], [0.36, 0.11]], 48, 0.01), 0, 0.035, 0); if (q === 0) for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; bolt(h, Math.sin(a) * 0.472, 0.09, Math.cos(a) * 0.472, Math.sin(a), 0, Math.cos(a), 0.012); }
    if (q < 2) for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU; if (Math.cos(a) > 0.5) continue; bolt(h, Math.sin(a) * 0.592, 0.585, Math.cos(a) * 0.562, Math.sin(a), 0.1, Math.cos(a), 0.0095); }
    h.add('accent', memo('dmf', () => panel(0.96, 0.68, 0.14, round([[0, -0.2], [0, 0.11, 0.03], [0.05, 0.135, 0.012], [0.08, 0.135], [0.08, 0.05]], 0.012, at(3, 1, 1)), { cs: at(7, 3, 2), back: false, front: false })), 0, 0.5, 0.42);
    if (!q) h.add('dark', cube(0.77, 0.49, 0.05), 0, 0.5, 0.515); /* what shows before the glass is in */
    bezel(h, 0.82, 0.54, 0.09, 0.555, 0.5, 0.05, 'dark', [0.78, 0.5], false); if (q < 2) for (const sx of [-1, 1]) for (const sy of [-1, 1]) bolt(h, sx * 0.392, 0.5 + sy * 0.252, 0.55, 0, 0, 1, 0.0125);
    for (const s of [-1, 1]) { h.aim('accent', La('dme', [[0, -0.1], [0.2, -0.1], [0.2, 0.03], [0.17, 0.07], [0.12, 0.07], [0.12, 0.045], [0, 0.045]], 36, 0.012), s * 0.6, 0.48, 0, s, 0, 0); if (q < 2) { h.aim('dark', memo('dmg', () => lathe([[0.115, 0], [0.06, 0.02], [0, 0.02]], at(24, 12))), s * 0.645, 0.48, 0, s, 0, 0); h.aim('metal', Ri(0.075, 0.008, 24, 6), s * 0.668, 0.48, 0, s, 0, 0); } if (q === 0) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; bolt(h, s * 0.668, 0.48 + Math.sin(a) * 0.146, Math.cos(a) * 0.146, s, 0, 0, 0.0095); } }
    vent(h, 0, 0.42, -0.565, 0.34, 0.14, 4, Math.PI, 'paint', 0.12); hose(h, 'dm', [[0.3, 0.24, -0.42], [0.36, 0.12, -0.5], [0.22, 0.0, -0.4], [0.08, -0.04, -0.2]], 0.02);
    antenna(h, 0, 1.0, -0.02, 0.7);
  },
  visor(h) {
    if (q < 2) h.add('dark', Bl(0.86, 0.88, 0.8, 0.2, 0.05), 0, 0.5, 0);
    const shell = (key, y0, y1, f0, f1) => h.add('paint', memo('vs' + key, () => panel(0.92, 0.86, 0.26, round([[0.05, y0], [f0, y0, f0 ? 0.05 : 0.012], [0, y0 + f0, f0 ? 0.08 : 0], [0, y1 - f1, f1 ? 0.12 : 0], [f1, y1, f1 ? 0.1 : 0.012], [f1 ? 0.3 : 0.05, y1]], 0.012, at(3, 2, 1)), { cs: at(8, 4, 2), front: f1 > 0, back: f0 > 0, fill: at(2, 1, 1) })), 0, 0.5, 0, -HP, 0, 0);
    shell('t', 0.268, 0.47, 0, 0.16); shell('b', -0.47, -0.19, 0.1, 0); h.add('paint', memo('vsk', () => panel(0.92, 0.86, 0.26, round([[0.05, -0.178], [0, -0.178], [0, 0.256], [0.05, 0.256]], 0.01, at(2, 1, 1)), { cs: at(8, 4, 2), front: false, back: false })), 0, 0.5, 0, -HP, 0, 0);
    h.add('dark', memo('vb', () => panel(1.0, 0.44, 0.15, round([[0.02, -0.3], [0, -0.28], [0, 0.29, 0.03], [0.045, 0.365, 0.02], [0.06, 0.365], [0.066, 0.33]], 0.012, at(3, 1, 1)), { cs: at(6, 3, 2), front: false })), 0, 0.54, 0.16);
    if (q === 0) h.add('rubber', memo('vr', () => panel(0.885, 0.325, 0.09, round([[0, 0.32], [0, 0.35], [0.014, 0.35], [0.014, 0.31]], 0.005, 1), { cs: 5, back: false, front: false })), 0, 0.54, 0.16);
    h.add('accent', memo('vc', () => panel(0.9, 0.42, 0.18, round([[0.02, -0.07], [0, -0.07], [0, 0.07], [0.02, 0.07]], 0.016, at(2, 1, 1)), { cs: at(7, 3, 2) })), 0, 0.86, -0.02, 0, HP, 0);
    if (q < 2) for (const z of [-0.3, 0, 0.26]) for (const s of [-1, 1]) bolt(h, s * 0.07, 0.97, z, s, 0, 0, 0.0105);
    h.add('accent', Bl(0.5, 0.17, 0.16, 0.05, 0.016), 0, 0.17, 0.4); for (let i = 0; i < 5; i++) h.add('dark', Bx(0.036, 0.095, 0.02, 0.004), (i - 2) * 0.072, 0.17, 0.476); for (const s of [-1, 1]) bolt(h, s * 0.215, 0.17, 0.48, 0, 0, 1, 0.0115);
    for (const s of [-1, 1]) { h.add('accent', memo('vp', () => panel(0.42, 0.5, 0.08, round([[0.02, -0.05], [0, -0.05], [0, 0.05], [0.03, 0.05]], 0.016, at(2, 1, 1)), { cs: at(5, 2, 1) })), s * 0.5, 0.48, -0.1, 0, HP, 0); if (q < 2) { bearing(h, s * 0.545, 0.54, -0.08, s, 0, 0, 0.085, 0.022, 'metal', 5); for (const [y, z] of [[0.28, -0.26], [0.28, 0.06], [0.68, -0.26], [0.68, 0.06]]) bolt(h, s * 0.55, y, z, s, 0, 0, 0.012); } }
    vent(h, 0, 0.36, -0.432, 0.42, 0.16, 5, Math.PI, 'paint'); hose(h, 'vs', [[-0.28, 0.2, -0.42], [-0.34, 0.08, -0.5], [-0.2, -0.02, -0.38], [-0.08, -0.05, -0.18]], 0.02);
  },
  bucket(h) {
    const R = (y) => 0.56 - ((y - 0.06) / 0.84) * 0.1; h.add('dark', Cy(0.44, 0.54, 0.8, 36), 0, 0.48, 0);
    h.add('paint', memo('bk1', () => lathe(round([[R(0.1) - 0.02, 0.1], [R(0.1), 0.1], [R(0.3), 0.3, 0], [R(0.33), 0.33], [R(0.34) - 0.013, 0.342], [R(0.36) - 0.013, 0.356], [R(0.37), 0.37], [R(0.7), 0.7], [R(0.71) - 0.013, 0.712], [R(0.73) - 0.013, 0.726], [R(0.74), 0.74], [R(0.89), 0.89]], 0.006, at(2, 1, 1)), at(64, 36, 18))));
    h.add('accent', La('bk2', [[0.5, 0.03], [0.6, 0.03], [0.612, 0.06], [0.612, 0.1], [0.585, 0.135], [0.52, 0.135]], 56, 0.012)); h.add('brass', La('bk3', [[0.42, 0.875], [0.49, 0.875], [0.505, 0.9], [0.49, 0.93], [0.42, 0.93]], 48, 0.012));
    h.add('metal', La('bk4', [[0, 0.9], [0.45, 0.9], [0.42, 0.945], [0.31, 0.985], [0, 0.985]], 48, 0.014)); if (q === 0) for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; bolt(h, Math.sin(a) * 0.365, 0.966, Math.cos(a) * 0.365, Math.sin(a) * 0.35, 1, Math.cos(a) * 0.35, 0.012); }
    if (q < 2) { /* the lap seam down the back, riveted */ h.add('paint', Bx(0.07, 0.72, 0.012, 0.004), 0.12, 0.5, -0.502, -0.119, 0, 0); for (let i = 0; i < 9; i++) { const y = 0.18 + i * 0.08; bolt(h, 0.12, y, -R(y) + 0.008, 0, 0.12, -1, 0.0095); } }
    h.add('accent', memo('bkf', () => panel(0.8, 0.52, 0.1, round([[0, -0.17], [0, 0.19, 0.02], [0.03, 0.22, 0.012], [0.055, 0.22], [0.055, 0.13]], 0.012, at(3, 1, 1)), { cs: at(6, 3, 2), back: false, front: false })), 0, 0.5, 0.36);
    if (!q) h.add('dark', cube(0.63, 0.39, 0.05), 0, 0.5, 0.52);
    bezel(h, 0.7, 0.42, 0.07, 0.555, 0.5, 0.045, 'dark', [0.64, 0.4], false); if (q < 2) for (const sx of [-1, 1]) for (const sy of [-1, 1]) bolt(h, sx * 0.341, 0.5 + sy * 0.201, 0.577, 0, 0, 1, 0.0105);
    if (q < 2) h.add('accent', Bx(0.78, 0.018, 0.09, 0.006), 0, 0.772, 0.57, 0.2);
    for (const s of [-1, 1]) { h.aim('brass', La('bkl', [[0, 0], [0.075, 0], [0.075, 0.022], [0.045, 0.034], [0.045, 0.06], [0, 0.066]], 20, 0.006), s * 0.5, 0.56, 0, s, 0.12, 0); }
    if (q < 2) { /* its wire handle, folded back */ h.add('metal', Pi('bkh', [[-0.56, 0.56, 0], [-0.56, 0.5, -0.2], [-0.42, 0.4, -0.47], [0, 0.34, -0.61], [0.42, 0.4, -0.47], [0.56, 0.5, -0.2], [0.56, 0.56, 0]], 0.014, 30, 7)); h.add('rubber', Pi('bkg', [[-0.16, 0.345, -0.603], [0, 0.337, -0.616], [0.16, 0.345, -0.603]], 0.026, 6, 10)); }
    antenna(h, -0.18, 0.96, 0, 0.7);
  },
  cyclops(h, face) {
    const S = [], g = 0.013; for (let i = 0; i <= at(26, 16, 9); i++) { const t = -HP + (i / at(26, 16, 9)) * Math.PI; S.push([Math.max(0, Math.cos(t) * 0.56), Math.sin(t) * 0.56, 0]); }
    if (q < 2) for (const a of [0.42, -0.42]) { const y = Math.sin(a) * 0.56, r = Math.cos(a) * 0.56, k = S.findIndex((p) => p[1] > y); S.splice(k, 0, [r + 0.003, y - 0.012, 0], [r - g, y - 0.006, 0], [r - g, y + 0.006, 0], [r - 0.002, y + 0.012, 0]); }
    h.add('paint', memo('cy', () => lathe(S, at(56, 32, 16))), 0, 0.5, 0);
    if (q < 2) for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; if (Math.cos(a) > 0.62) continue; for (const s of [-1, 1]) bolt(h, Math.sin(a) * 0.49, 0.5 + s * 0.275, Math.cos(a) * 0.49, Math.sin(a), s * 0.5, Math.cos(a), 0.0095); }
    h.add('accent', La('cyb', [[0.3, 0.27], [0.475, 0.27], [0.475, 0.33], [0.455, 0.35], [0.43, 0.57], [0.43, 0.595], [0.34, 0.595], [0.34, 0.5]], at(72, 40, 22), 0.01, { wobble: q === 0 ? (r, y, a) => (y > 0.36 && y < 0.55 && r > 0.4 ? r * (1 + 0.014 * Math.sign(Math.sin(a * 18))) : r) : null }), 0, 0.5, 0, HP);
    h.add('brass', La('cyr', [[0.36, 0.58], [0.44, 0.58], [0.452, 0.6], [0.44, 0.635], [0.38, 0.64], [0.36, 0.61]], 56, 0.008), 0, 0.5, 0, HP); if (q === 0) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; bolt(h, Math.sin(a) * 0.408, 0.5 + Math.cos(a) * 0.408, 0.637, 0, 0, 1, 0.0105); }
    h.add('dark', La('cyd', [[0.365, 0.625], [0.33, 0.605], [0.33, 0.585], [0.29, 0.58], [0.29, 0.566], [0, 0.566]], 48, 0.005), 0, 0.5, 0, HP); h.add('lens', memo('cyl', () => lathe(Array.from({ length: 7 }, (_, i) => [Math.max(0, 0.285 * (1 - i / 6)), 0.568 + 0.03 * (1 - (1 - i / 6) ** 2)]), at(40, 24, 14))), 0, 0.5, 0, HP);
    const eye = h.node('eye', 0, 0.5, 0.622, { round: true }); eye.add('glow', Ri(0.2, 0.026, 44, 8), 0, 0, 0.0, HP); eye.add('glow', Ba(0.09, 26), 0, 0, 0.0, 0, 0, 0, [1, 1, 0.45]); if (q === 0) eye.add('metal', Ri(0.236, 0.008, 44, 6), 0, 0, 0.004, HP);
    if (face !== 'happy' && face !== 'wide') { const tilt = face === 'angry' ? -0.16 : face === 'wink' ? 0.16 : 0; h.add('accent', memo('cyh', () => panel(0.8, 0.26, 0.06, round([[0.02, -0.1], [0, -0.1], [0, 0.1], [0.03, 0.1]], 0.02, at(2, 1, 1)), { cs: at(5, 2, 1), sx: at(8, 5, 3), shape: (x, y, z) => [x, y, z - x * x * 0.32] })), 0, 0.85, 0.53, 0.2, 0, tilt); for (const s of [-1, 1]) bolt(h, s * 0.31, 0.85 + s * 0.31 * tilt, 0.6, 0, -0.2, 1, 0.014); }
    for (const s of [-1, 1]) { h.aim('metal', La('cye', [[0, -0.08], [0.17, -0.08], [0.17, 0.02], [0.14, 0.05], [0.1, 0.05], [0.1, 0.03], [0, 0.03]], 30, 0.01), s * 0.55, 0.5, 0, s, 0, 0); if (q === 0) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; bolt(h, s * 0.598, 0.5 + Math.sin(a) * 0.12, Math.cos(a) * 0.12, s, 0, 0, 0.009); } }
    hose(h, 'cy', [[0.2, 0.22, -0.46], [0.24, 0.08, -0.52], [0.16, -0.02, -0.38], [0.06, -0.05, -0.18]], 0.02); vent(h, 0, 0.5, -0.552, 0.26, 0.12, 4, Math.PI, 'paint');
    antenna(h, 0.2, 0.98, -0.08, 0.8);
  },
};

/* ---------- bodies: centred on y = 0, about a metre tall ---------- */
/* the round boss an arm turns on */
function mount(b, x, y = 0.22, from = 0.4) { for (const s of [-1, 1]) { b.aim('metal', Cy(0.19, 0.205, 0.05, 32), s * (x - 0.13), y, 0, s, 0, 0); b.aim('dark', Cy(0.13, 0.15, +(x - from).toFixed(3), 24), s * (x + from) / 2 - s * 0.02, y, 0, s, 0, 0); if (q === 0) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; bolt(b, s * (x - 0.105), y + Math.sin(a) * 0.17, Math.cos(a) * 0.17, s, 0, 0, 0.0125); } } }
/* the little instrument on every chest */
function chest(b, y, z) {
  b.add('dark', memo('ch0', () => panel(0.4, 0.3, 0.05, round([[0.02, -0.06], [0, -0.06], [0, 0.034], [0.018, 0.04], [0.026, 0.04], [0.03, 0.026], [0.05, 0.026]], 0.006, at(2, 1, 1)), { cs: at(5, 2, 1) })), 0, y, z); for (const sx of [-1, 1]) for (const sy of [-1, 1]) bolt(b, sx * 0.158, y + sy * 0.108, z + 0.025, 0, 0, 1, 0.0095);
  b.add('alu', La('ch1', [[0.074, 0.02], [0.096, 0.02], [0.096, 0.052], [0.084, 0.06], [0.072, 0.052]], 32, 0.006), 0.075, y + 0.02, z, HP); b.add('glow', memo('ch2', () => lathe([[0.076, 0.03], [0.074, 0.05], [0.06, 0.06], [0.034, 0.067], [0, 0.069]], at(28, 16, 8))), 0.075, y + 0.02, z, HP);
  for (let i = 0; i < 3; i++) b.add('brass', Bx(0.12, 0.024, 0.02, 0.005), -0.085, y + 0.07 - i * 0.052, z + 0.034); if (q === 0) for (const s of [-1, 1]) { b.add('alu', Cy(0.014, 0.017, 0.022, 14, 0.003), -0.085 + s * 0.034, y - 0.096, z + 0.034, HP); b.add('red', Ba(0.0085, 10), 0.052 + s * 0.022, y - 0.096, z + 0.028); }
}
/* pressed panels on a round body whose radius at height y is R(y): each has a gap around it and a bolt in every corner */
function shells(b, R, y0, y1, n, turn, kind, { lift = 0, only, deep = 0.028, r = 0.04, rows = 3, gap = 0.016, fix = true, fill = at(3, 1) } = {}) {
  if (q === 2) { b.add(kind, memo(`sl${y0},${y1}`, () => lathe([0, 0.33, 0.67, 1].map((u) => { const y = y0 - 0.012 + (y1 - y0 + 0.024) * u; return [R(y), y]; }), 14))); return; }
  const ym = (y0 + y1) / 2, Rm = R(ym); for (let i = 0; i < n; i++) { if (only && !only.includes(i)) continue; const a0 = turn + (i / n) * TAU, w = (TAU / n) * Rm - gap;
    b.add(kind, memo(`sh${kind}${y0},${y1},${n},${lift},${Rm}`, () => panel(w, y1 - y0, r, round([[0.004, -deep], [0, -deep], [0, lift], [0.03, lift]], 0.007, at(2, 1, 1)), { cs: at(4, 2, 1), sx: at(9, 5), sy: at(rows * 2 - 1, rows), fill, back: false, shape: (x, y, z) => { const t = x / Rm, k = R(ym + y) + z; return [Math.sin(t) * k, ym + y, Math.cos(t) * k]; } })), 0, 0, 0, 0, a0, 0);
    if (fix && q < 2) for (const sx of [-1, 1]) for (const y of q ? [y1 - 0.045] : [y0 + 0.045, y1 - 0.045]) { const t = a0 + (sx * (w / 2 - 0.045)) / Rm, k = R(y) + lift - 0.001, e = (R(y - 0.02) - R(y + 0.02)) / 0.04; bolt(b, Math.sin(t) * k, y, Math.cos(t) * k, Math.sin(t), e, Math.cos(t), 0.0125); } }
}
const spline = (pts) => { const c = new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(p[0], p[1]))), T = c.getPoints(80); return (y) => { if (y <= T[0].y) return T[0].x; for (let i = 1; i < T.length; i++) if (T[i].y >= y) { const a = T[i - 1], b = T[i]; return a.x + (b.x - a.x) * ((y - a.y) / (b.y - a.y || 1)); } return T.at(-1).x; }; };
function neck(b) { b.add('metal', La('nk0', [[0, 0.4], [0.24, 0.4], [0.24, 0.475], [0.2, 0.5], [0, 0.5]], 32, 0.01)); b.add('rubber', gaiter(0.165, 0.13, 0.1, 4), 0, 0.485, 0); b.add('brass', La('nk1', [[0, 0.56], [0.17, 0.56], [0.185, 0.575], [0.17, 0.6], [0, 0.6]], 32, 0.008)); if (q === 0) for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; bolt(b, Math.sin(a) * 0.212, 0.484, Math.cos(a) * 0.212, Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5, 0.013); } }
/* on the back: a small power box with cooling slots, and hoses up to the head */
function pack(b, y, z, kind = 'paint') {
  b.add('dark', Bl(0.4, 0.3, 0.1, 0.03, 0.01), 0, y, z + 0.03); b.add(kind, Bl(0.44, 0.34, 0.07, 0.045, 0.016), 0, y, z - 0.02); vent(b, 0.055, y + 0.045, z - 0.056, 0.22, 0.16, 5, Math.PI, kind); for (const sx of [-1, 1]) for (const sy of [-1, 1]) bolt(b, sx * 0.192, y + sy * 0.143, z - 0.055, 0, 0, -1, 0.0115);
  if (q < 2) b.add('alu', Bx(0.205, 0.078, 0.006, 0.002), 0.055, y - 0.108, z - 0.057); /* the maker's plate: robot.js letters it */
  if (q < 2) { b.aim('brass', La('pk', [[0, 0], [0.034, 0], [0.034, 0.016], [0.026, 0.02], [0.026, 0.032], [0, 0.032]], 18, 0.003), -0.13, y + 0.06, z - 0.055, 0, 0, -1); b.aim('red', Cy(0.013, 0.013, 0.014, 12, 0.003), -0.13, y - 0.03, z - 0.058, 0, 0, -1); }
  hose(b, 'pk' + y + z, [[0.13, y + 0.16, z + 0.01], [0.14, y + 0.25, z - 0.005], [0.13, 0.495, -0.4], [0.09, 0.57, -0.13]], 0.021, 40); hose(b, 'pl' + y + z, [[-0.13, y + 0.16, z + 0.01], [-0.15, y + 0.24, z - 0.005], [-0.12, 0.5, -0.38], [-0.08, 0.57, -0.11]], 0.015, 40);
}
const BODIES = {
  barrel(b) {
    const R = spline([[0.34, -0.5], [0.47, -0.42], [0.57, -0.15], [0.58, 0.1], [0.5, 0.36], [0.36, 0.48]]), skin = []; for (let i = 0; i <= at(14, 9, 6); i++) { const y = -0.5 + (i / at(14, 9, 6)); skin.push([Math.max(0.3, R(y) - 0.026), y, 0]); }
    b.add('dark', memo('br0', () => lathe([[0, -0.5], ...skin, [0, 0.5]], at(40, 24, 14)))); shells(b, R, 0.0, 0.318, 4, 0, 'paint'); shells(b, R, -0.385, -0.12, 4, 0, 'paint');
    b.add('paint', memo('br1', () => lathe(round([[R(0.332) - 0.03, 0.332], [R(0.332), 0.332], [R(0.38), 0.38, 0], [R(0.42), 0.42, 0], [0.37, 0.475], [0.3, 0.49], [0, 0.49]], 0.012, at(2, 1, 1)), at(48, 28, 16)))); b.add('metal', La('br2', [[0, -0.52], [0.33, -0.52], [0.4, -0.49], [0.49, -0.42], [0.49, -0.395], [0.44, -0.395]], 48, 0.012));
    /* a strap round the middle, drawn tight with a latch */
    b.add('brass', La('br3', [[0.54, -0.105], [0.594, -0.105], [0.601, -0.09], [0.594, -0.075], [0.594, -0.045], [0.601, -0.03], [0.594, -0.015], [0.54, -0.015]], 64, 0.005)); if (q < 2) for (const a of [0.62, -0.62, 2.4, -2.4]) { const x = Math.sin(a), z = Math.cos(a); b.add('metal', Bx(0.075, 0.1, 0.022, 0.006), x * 0.606, -0.06, z * 0.606, 0, a, 0); bolt(b, x * 0.617, -0.035, z * 0.617, x, 0, z, 0.0105); bolt(b, x * 0.617, -0.085, z * 0.617, x, 0, z, 0.0105); }
    chest(b, 0.13, 0.565); b.add('accent', memo('br4', () => panel(0.46, 0.2, 0.045, round([[0, -0.03], [0, 0.03], [0.03, 0.034]], 0.01, at(2, 1, 1)), { cs: at(5, 2, 1), sx: at(8, 5, 3), sy: 2, fill: 2, back: false, shape: (x, y, z) => { const t = x / 0.53, k = R(y - 0.255) + z; return [Math.sin(t) * k, y - 0.255, Math.cos(t) * k]; } })));
    if (q < 2) { for (let i = 0; i < 5; i++) { const t = (i - 2) * 0.13, k = R(-0.255) + 0.034; b.add('dark', Bx(0.034, 0.11, 0.012, 0.004), Math.sin(t) * k, -0.255, Math.cos(t) * k, 0.2, t, 0); } for (const s of [-1, 1]) { const t = s * 0.375, k = R(-0.255) + 0.032; bolt(b, Math.sin(t) * k, -0.255, Math.cos(t) * k, Math.sin(t), -0.25, Math.cos(t), 0.0125); } }
    mount(b, 0.62); pack(b, 0.12, -0.585); neck(b);
  },
  crate(b) {
    b.add('dark', Bl(1.02, 0.92, 0.78, 0.05, 0.02)); const plate = (w, h) => memo(`cp${w},${h}`, () => panel(w, h, 0.035, round([[0.004, -0.03], [0, -0.03], [0, 0.0], [0.03, 0.0]], 0.008, at(2, 1, 1)), { cs: at(4, 2, 1), back: false }));
    const fix = (w, h, f) => { for (const x of [-1, 1]) for (const y of [-1, 1]) f(x * (w / 2 - 0.045), y * (h / 2 - 0.045)); };
    b.add('paint', plate(0.76, 0.5), 0, 0.215, 0.42); fix(0.76, 0.5, (x, y) => bolt(b, x, 0.215 + y, 0.42, 0, 0, 1, 0.014)); b.add('paint', plate(0.76, 0.38), 0, -0.24, 0.42); fix(0.76, 0.38, (x, y) => bolt(b, x, -0.24 + y, 0.42, 0, 0, 1, 0.014)); vent(b, 0, -0.25, 0.42, 0.58, 0.2, 5, 0, 'accent');
    b.add('paint', plate(0.76, 0.5), 0, 0.215, -0.42, 0, Math.PI); b.add('paint', plate(0.76, 0.38), 0, -0.24, -0.42, 0, Math.PI); fix(0.76, 0.38, (x, y) => bolt(b, x, -0.24 + y, -0.42, 0, 0, -1, 0.014)); b.add('paint', plate(0.76, 0.76), 0, 0.485, 0, -HP); b.add('metal', plate(0.76, 0.76), 0, -0.485, 0, HP);
    for (const s of [-1, 1]) {
      b.add('paint', plate(0.72, 0.88), s * 0.54, 0, 0, 0, s * HP); fix(0.72, 0.88, (z, y) => bolt(b, s * 0.54, y, z, s, 0, 0, 0.014)); if (q < 2) { b.add('dark', Bx(0.02, 0.02, 0.5, 0.004), s * 0.54, -0.3, 0); b.add('dark', Bx(0.02, 0.02, 0.5, 0.004), s * 0.54, -0.35, 0); }
      /* bent straps that hold the box together, with a stamped rib */
      b.add('accent', memo('cs', () => panel(0.88, 1.02, 0.05, round([[0.04, -0.06], [0, -0.06], [0, 0.06], [0.04, 0.06]], 0.014, at(2, 1, 1)), { cs: at(5, 2, 1) })), s * 0.46, 0, 0, 0, HP, 0);
      for (const z of [1, -1]) { for (const y of [-0.42, -0.14, 0.14, 0.42]) bolt(b, s * 0.46, y, z * 0.44, 0, 0, z, 0.019, 'brass'); if (q === 0) for (const y of [-0.28, 0, 0.28]) b.add('accent', Bl(0.05, 0.16, 0.016, 0.02, 0.006), s * 0.46, y, z * 0.441); } for (const z of [-0.26, 0.26]) bolt(b, s * 0.46, 0.51, z, 0, 1, 0, 0.017, 'brass');
      if (q < 2) { b.add('metal', Pi('ch' + s, [[s * 0.18, 0.485, -0.3], [s * 0.18, 0.55, -0.3], [s * 0.1, 0.56, -0.3], [0, 0.56, -0.3]], 0.013, 12, 7)); }
    }
    chest(b, 0.2, 0.425); mount(b, 0.66, 0.22, 0.5); pack(b, 0.2, -0.44); neck(b);
  },
  capsule(b) {
    const R = (y) => { const d = Math.max(0, Math.abs(y) - 0.13); return Math.sqrt(Math.max(0, 0.42 * 0.42 - d * d)); }, S = [1.08, 1, 0.95], t = new Part('', 0, 0, 0, b.up), dome = (y0, y1, m) => Array.from({ length: m + 1 }, (_, i) => { const y = y0 + ((y1 - y0) * i) / m; return [R(y), y, 0]; });
    t.add('dark', memo('cq0', () => lathe([[0, -0.5], ...dome(-0.49, 0.49, at(16, 10, 6)).map(([r, y]) => [Math.max(0.02, r - 0.028), y, 0]), [0, 0.5]], at(36, 22, 14))));
    shells(t, R, -0.105, 0.335, 4, 0, 'paint', { rows: 4, r: 0.05 }); t.add('paint', memo('cq1', () => { const p = dome(0.35, 0.549, at(8, 5, 3)); p.push([0, 0.55]); return lathe([[R(0.35) - 0.03, 0.35], ...p], at(48, 28, 16)); })); t.add('paint', memo('cq2', () => { const p = dome(-0.549, -0.285, at(9, 6, 3)); return lathe([[0, -0.55], ...p, [R(0.285) - 0.03, -0.285]], at(48, 28, 16)); }));
    t.add('accent', La('cq3', [[0.4, -0.272], [0.462, -0.272], [0.474, -0.255], [0.474, -0.145], [0.462, -0.128], [0.4, -0.128]], 56, 0.01)); if (q < 2) for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; bolt(t, Math.sin(a) * 0.474, -0.2, Math.cos(a) * 0.474, Math.sin(a), 0, Math.cos(a), 0.015, 'brass'); }
    if (q === 0) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; bolt(t, Math.sin(a) * R(-0.36), -0.36, Math.cos(a) * R(-0.36), Math.sin(a), -0.6, Math.cos(a), 0.0105); }
    _a.makeScale(...S); for (const it of t.list) b.list.push({ k: it.k, g: it.g, m: new THREE.Matrix4().multiplyMatrices(_a, _b.fromArray(it.m)).toArray() });
    chest(b, 0.13, 0.4); mount(b, 0.56, 0.22, 0.34); pack(b, 0.12, -0.43); neck(b);
  },
};

/* ---------- drives: they stand on y = 0 and carry the body at about 0.8 ---------- */
/* the loop a track runs round: three wheels wrapped tightly. Points are [forward, up]. */
export const TRACK = (() => {
  const wheels = [[0.44, -0.085, 0.2], [-0.44, -0.085, 0.2], [0, 0.15, 0.2]], P = []; for (let i = 0; i < 360; i++) { const a = (i / 360) * TAU - HP, x = Math.cos(a), y = Math.sin(a); let best = -1e9, w; for (const c of wheels) { const d = c[0] * x + c[1] * y + c[2]; if (d > best) { best = d; w = c; } } P.push([w[0] + x * w[2], w[1] + y * w[2]]); }
  const L = [0]; for (let i = 1; i <= P.length; i++) { const a = P[i - 1], b = P[i % P.length]; L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); } const all = L.at(-1), out = []; let k = 0; for (let i = 0; i <= 204; i++) { const d = (i / 204) * all; while (k < P.length - 1 && L[k + 1] < d) k++; const f = (d - L[k]) / (L[k + 1] - L[k] || 1), a = P[k], b = P[(k + 1) % P.length]; out.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f }); } return out;
})();
export const LINKS = 34;
/* one link of the track: a cast shoe with a bar that bites, two pin bosses and a guide horn. Its outside is -y. */
export function link(level, rubber) {
  const was = q; q = level; care(level); const p = new Part('link', 0, 0, 0, 0.12), w = 0.4; p.add('track', q ? cube(w, 0.02, 0.066, 0.3) : box(w, 0.018, 0.066, 0.004, 0.3), 0, -0.004, 0); p.add('track', q ? cube(w * 0.96, 0.026, 0.02, 0.7) : box(w * 0.96, 0.026, 0.02, 0.005, 0.7), 0, -0.012, 0.012);
  if (q === 0) { for (const s of [-1, 1]) { p.add('track', cube(0.055, 0.024, 0.076, 0.4), s * 0.12, 0.008, 0); p.add('track', Bx(0.04, 0.032, 0.05, 0.006), s * 0.178, -0.004, 0); p.add('track', facet(lathe([[0.012, -0.01], [0.012, 0.008], [0, 0.01]], 6), 0.4), s * 0.204, 0.004, 0.028, 0, 0, -s * HP); } p.add('track', cube(0.03, 0.05, 0.034, 0.4), 0, 0.028, 0); }
  if (rubber) p.list.forEach((i) => { i.k = 5; }); q = was; care(was); return p;
}
/* a wheel that a track runs on, along x: rim, spokes with holes between them, hub and nuts */
function roller(w, R, wide, kind, s, spokes = 5) {
  const h = wide / 2; w.aim('rubber', La(`ro${R}${wide}`, [[R * 0.8, -h], [R, -h], [R, h], [R * 0.8, h]], 32, 0.008), 0, 0, 0, 1, 0, 0); if (q === 2) { w.aim(kind, Cy(R * 0.8, R * 0.8, +(wide + 0.01).toFixed(3), 30, 0.01), 0, 0, 0, 1, 0, 0); return; }
  w.aim(kind, La(`rp${R}${wide}`, [[0, -h * 0.95], [R * 0.82, -h * 0.95], [R * 0.82, h * 0.95], [R * 0.7, h * 0.95], [R * 0.62, h * 0.35], [R * 0.3, h * 0.2]], 30, 0.006), 0, 0, 0, s, 0, 0); w.aim(kind, La(`rh${R}${wide}`, [[R * 0.34, 0], [R * 0.34, h * 0.9], [R * 0.26, h * 1.12], [0, h * 1.12]], 20, 0.006), 0, 0, 0, s, 0, 0);
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * TAU, y = Math.cos(a), z = Math.sin(a); if (R > 0.12) w.add('dark', Cy(+(R * 0.11).toFixed(4), +(R * 0.11).toFixed(4), 0.012, 14, 0.003), s * h * 0.34, Math.cos(a + 0.628) * R * 0.48, Math.sin(a + 0.628) * R * 0.48, 0, 0, HP); bolt(w, s * h * 0.96, y * R * 0.255, z * R * 0.255, s, 0, 0, Math.max(0.009, R * 0.062), 'brass'); }
}
const DRIVES = {
  treads(d) {
    d.add('metal', La('tr0', [[0, 0.6], [0.3, 0.6], [0.3, 0.655], [0.24, 0.68], [0.22, 0.8], [0.25, 0.815], [0.25, 0.85], [0, 0.85]], 36, 0.01)); if (q < 2) round8(d, 8, 0.27, 0.66, 0.016); d.add('dark', Bl(0.94, 0.17, 0.34, 0.05, 0.016), 0, 0.55, 0); d.add('metal', Bl(0.5, 0.05, 0.44, 0.04, 0.012), 0, 0.62, 0, HP);
    d.add('accent', Bl(0.52, 0.12, 0.08, 0.03, 0.012), 0, 0.54, 0.19); d.add('accent', Bl(0.52, 0.12, 0.08, 0.03, 0.012), 0, 0.54, -0.19); for (const z of [1, -1]) for (const x of [-0.2, 0.2]) bolt(d, x, 0.54, z * 0.23, 0, 0, z, 0.016); hose(d, 'tr', [[0.16, 0.6, 0.2], [0.22, 0.68, 0.26], [0.18, 0.78, 0.22], [0.1, 0.82, 0.14]], 0.018);
    for (const s of [-1, 1]) {
      const t = d.node('tread', s * 0.52, 0.31, 0, { track: true });
      /* the frame the wheels hang on: a welded box between them, painted, with its suspension arms */
      const hull = memo('hull', () => { const c = [[0.36, -0.13, 0.055], [-0.36, -0.13, 0.055], [0, 0.09, 0.1]], P = [], n = at(40, 24, 14); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, x = Math.cos(a), y = Math.sin(a); let b = -1e9, w; for (const k of c) { const e = k[0] * x + k[1] * y + k[2]; if (e > b) { b = e; w = k; } } P.push([w[0] + x * w[2], w[1] + y * w[2]]); } return P; });
      t.add('paint', memo('hullp', () => sheet(hull, round([[0.012, -0.1], [0, -0.1], [0, 0.1], [0.012, 0.1]], 0.012, at(2, 1, 1)))), 0, 0, 0, 0, HP, 0); t.add('dark', memo('hulld', () => sheet(hull.map(([x, y]) => [x * 0.94, y * 1.12 - 0.005]), [[0, -0.135], [0, 0.135]])), 0, 0, 0, 0, HP, 0);
      const g = q === 2 ? null : t; if (g) { for (const z of [-0.2, 0, 0.2]) { g.add('metal', Bx(0.03, 0.05, 0.16, 0.008), s * 0.145, -0.15, z - 0.03, 0.4); } ram(g, [s * 0.15, 0.05, 0.16], [s * 0.15, -0.09, 0.34], 0.02); ram(g, [s * 0.15, 0.05, -0.16], [s * 0.15, -0.09, -0.34], 0.02); }
      for (const [z, y, R, k] of [[-0.44, -0.085, 0.178, 17], [0.44, -0.085, 0.178, 17], [0, 0.15, 0.17, 18], ...(q === 2 ? [] : [[-0.21, -0.2, 0.082, 37], [0, -0.2, 0.082, 37], [0.21, -0.2, 0.082, 37]])]) {
        const w = t.node('wheel', 0, y, z, { k: k * 0.3419 }); if (R === 0.17 && q < 2) { /* the sprocket that pulls the track */ const tooth = at(16, 12), pr = memo('spk', () => { const P = []; for (let i = 0; i < tooth; i++) { const a = (i / tooth) * TAU, st = TAU / tooth; for (const [f, r] of [[-0.28, 0.166], [-0.12, 0.2], [0.12, 0.2], [0.28, 0.166]]) P.push([Math.cos(a + f * st) * r, Math.sin(a + f * st) * r]); } return sheet(P, [[0.004, -0.016], [0, -0.012], [0, 0.012], [0.004, 0.016]]); }); for (const x of [-0.1, 0.1]) w.add('metal', pr, x, 0, 0, 0, HP, 0); roller(w, 0.15, 0.31, 'accent', s); } else { roller(w, R, R > 0.1 ? 0.31 : 0.33, R > 0.1 ? 'accent' : 'metal', s); }
      }
      /* the guard over it, with a grip strip on top */
      t.add('accent', memo('gd', () => panel(0.44, 0.56, 0.06, round([[0.012, -0.05], [0, -0.05], [0, 0.03, 0.03], [0.03, 0.055, 0.02], [0.05, 0.055]], 0.012, at(3, 1, 1)), { cs: at(5, 2, 1), fill: 1 })), 0, 0.435, 0, -HP); if (q < 2) for (let i = 0; i < 6; i++) t.add('dark', Bx(0.3, 0.012, 0.03, 0.004), 0, 0.492, (i - 2.5) * 0.062); for (const x of [-0.17, 0.17]) for (const z of [-0.22, 0.22]) bolt(t, x, 0.488, z, 0, 1, 0, 0.0135);
      for (const f of [-1, 1]) if (q < 2) t.add('metal', Bx(0.05, 0.1, 0.035, 0.008), 0, 0.37, f * 0.23);
      if (q === 2) for (let i = 0; i < 26; i++) { const a = TRACK[Math.floor((i / 26) * 204)], b = TRACK[Math.floor((i / 26) * 204) + 2], g2 = Math.atan2(b.y - a.y, b.x - a.x); t.add('track', Bx(0.4, 0.034, 0.072), 0, a.y, -a.x, g2); }
    }
  },
  legs(d) {
    d.add('metal', Bl(0.62, 0.2, 0.4, 0.07, 0.02), 0, 0.74, 0); d.add('accent', Bl(0.5, 0.13, 0.05, 0.03, 0.012), 0, 0.74, 0.2); d.add('accent', Bl(0.5, 0.13, 0.05, 0.03, 0.012), 0, 0.74, -0.2); for (const z of [1, -1]) for (const x of [-0.2, 0.2]) bolt(d, x, 0.74, z * 0.225, 0, 0, z, 0.016); d.add('dark', Cy(0.21, 0.25, 0.1, 30), 0, 0.85, 0); if (q < 2) round8(d, 8, 0.205, 0.898, 0.0125);
    for (const s of [-1, 1]) {
      const l = d.node(s < 0 ? 'legL' : 'legR', s * 0.3, 0.7, 0); bearing(l, 0, 0, 0, 1, 0, 0, 0.13, 0.085, 'brass');
      l.add('metal', Bl(0.1, 0.24, 0.13, 0.03, 0.012), 0, -0.17, 0); if (q < 2) { l.add('paint', Bl(0.13, 0.15, 0.05, 0.02, 0.01), 0, -0.17, 0.06); for (const y of [-0.12, -0.22]) bolt(l, 0, y, 0.085, 0, 0, 1, 0.011); } ram(l, [s * 0.075, -0.06, -0.05], [s * 0.075, -0.3, -0.06], 0.022); hose(l, 'lg' + s, [[-s * 0.07, 0.02, -0.11], [-s * 0.09, -0.12, -0.13], [-s * 0.08, -0.26, -0.11], [-s * 0.06, -0.35, -0.08]], 0.013, 30);
      const k = l.node('shin', 0, -0.31, 0); bearing(k, 0, 0, 0, 1, 0, 0, 0.1, 0.095, 'accent'); k.add('dark', Bl(0.17, 0.2, 0.18, 0.03, 0.01), 0, -0.13, 0);
      if (q === 2) k.add('paint', box(0.24, 0.24, 0.25, 0.045, 0.05), 0, -0.13, 0); else for (const z of [-1, 1]) k.add('paint', memo('sn', () => panel(0.24, 0.24, 0.06, round([[0.012, -0.055], [0, -0.055], [0, 0.03, 0.03], [0.04, 0.06, 0.02], [0.06, 0.06]], 0.01, at(3, 1, 1)), { cs: at(5, 2, 1) })), 0, -0.13, z * 0.066, 0, z < 0 ? Math.PI : 0, 0); for (const x of [-0.07, 0.07]) for (const y of [-0.08, -0.18]) bolt(k, x, y, 0.127, 0, 0, 1, 0.011);
      if (q < 2) k.add('accent', Bl(0.12, 0.05, 0.02, 0.012, 0.005), 0, -0.13, 0.126);
      const f = k.node('foot', 0, -0.25, 0); bearing(f, 0, 0, 0, 1, 0, 0, 0.075, 0.1, 'metal', 5);
      f.add('accent', memo('ft', () => panel(0.34, 0.56, 0.1, round([[0.01, -0.06], [0, -0.06], [0, 0.03, 0.03], [0.05, 0.085, 0.03], [0.1, 0.085]], 0.012, at(3, 1, 1)), { cs: at(6, 3, 2), fill: at(2, 1, 1) })), 0, -0.045, 0.08, -HP); f.add('metal', memo('fc', () => panel(0.348, 0.13, 0.05, round([[0.01, -0.05], [0, -0.05], [0, 0.05], [0.02, 0.05]], 0.012, at(2, 1, 1)), { cs: at(4, 2, 1), shape: (x, y, z) => [x, z * 0.72, y + 0.30 - x * x * 1.1] })), 0, -0.065, 0);
      f.add('rubber', Bl(0.36, 0.6, 0.04, 0.12, 0.008, true), 0, -0.118, 0.08, -HP); if (q === 0) for (let i = 0; i < 8; i++) f.add('rubber', Bx(0.37, 0.026, 0.026, 0.005), 0, -0.122, -0.17 + i * 0.07); for (const x of [-0.11, 0.11]) for (const z of [0.02, 0.18]) bolt(f, x, 0.036, z, 0, 1, 0, 0.0125); ram(f, [0, 0.0, 0.05], [0, 0.028, 0.16], 0.018);
    }
  },
  wheels(d) {
    d.add('metal', La('wh0', [[0, 0.62], [0.3, 0.62], [0.3, 0.675], [0.24, 0.7], [0.22, 0.8], [0.25, 0.815], [0.25, 0.85], [0, 0.85]], 36, 0.01)); if (q < 2) round8(d, 8, 0.27, 0.68, 0.016); d.add('dark', Bl(0.68, 0.74, 0.12, 0.08, 0.02), 0, 0.5, 0, -HP);
    d.add('accent', memo('wh1', () => panel(0.8, 0.84, 0.12, round([[0.02, -0.07], [0, -0.07], [0, 0.04, 0.03], [0.05, 0.085, 0.03], [0.08, 0.085]], 0.014, at(3, 1, 1)), { cs: at(6, 3, 2) })), 0, 0.56, 0, -HP);
    for (const z of [1, -1]) { d.add('dark', Bl(0.56, 0.085, 0.05, 0.02, 0.01), 0, 0.5, z * 0.42); for (const x of [-0.22, 0.22]) { d.aim(z > 0 ? 'alu' : 'red', La('lm' + z, [[0, 0], [0.034, 0], [0.034, 0.018], [0.026, 0.024], [0, 0.026]], 20, 0.004), x, 0.5, z * 0.445, 0, 0, z); bolt(d, x * 0.55, 0.5, z * 0.445, 0, 0, z, 0.0125); } if (q < 2) d.add('metal', Pi('tow' + z, [[-0.045, 0.49, z * 0.44], [-0.045, 0.47, z * 0.5], [0, 0.465, z * 0.515], [0.045, 0.47, z * 0.5], [0.045, 0.49, z * 0.44]], 0.012, 14, 7)); } for (const x of [-0.31, 0.31]) for (const z of [-0.33, 0, 0.33]) bolt(d, x, 0.644, z, 0, 1, 0, 0.0145);
    for (const s of [-1, 1]) for (const z of [-0.36, 0.36]) {
      const f = Math.sign(z); d.add('metal', Bl(0.3, 0.05, 0.09, 0.02, 0.01), s * 0.33, 0.37, z, 0, 0, s * -0.55); ram(d, [s * 0.26, 0.57, z + f * 0.05], [s * 0.41, 0.33, z + f * 0.05], 0.024, 0.5, 'dark'); d.aim('metal', Cy(0.055, 0.065, 0.1, 22), s * 0.4, 0.29, z, 1, 0, 0);
      if (q === 0) d.add('accent', memo('coil', () => { const P = []; for (let i = 0; i <= 72; i++) { const t = (i / 72) * TAU * 6; P.push([Math.cos(t) * 0.036, (i / 72 - 0.5) * 0.17, Math.sin(t) * 0.036]); } return pipe(P, 0.0065, 84, 5); }), s * 0.335, 0.45, z + f * 0.05, 0, 0, s * 0.56);
      const w = d.node('wheel', s * 0.52, 0.29, z, { k: 3.4 }); w.aim('rubber', q === 2 ? memo('tyl', () => lathe([[0.17, -0.08], [0.24, -0.1], [0.288, -0.07], [0.288, 0.07], [0.24, 0.1], [0.17, 0.08]], 12)) : La('ty', [[0.17, -0.075], [0.2, -0.098], [0.245, -0.1], [0.27, -0.085, 0.012], [0.278, 0, 0], [0.27, 0.085, 0.012], [0.245, 0.1], [0.2, 0.098], [0.17, 0.075]], 42, 0.014), 0, 0, 0, s, 0, 0);
      /* the tread: blocks cut at an angle, one row each side and ribs between */
      const n = at(20, 14, 0); for (let i = 0; i < n; i++) for (const c of [-1, 1]) { const a = ((i + (c > 0 ? 0.5 : 0)) / n) * TAU; w.add('rubber', cube(0.086, 0.026, 0.056, 0.35), c * 0.052, Math.cos(a) * 0.275, Math.sin(a) * 0.275, a); if (q === 0) w.add('rubber', cube(0.024, 0.014, 0.03, 0.4), c * 0.1, Math.cos(a) * 0.258, Math.sin(a) * 0.258, a); }
      w.aim('paint', q === 2 ? memo('rml', () => lathe([[0.19, 0.07], [0.165, 0.08], [0.11, 0.03], [0, 0.05]], 10)) : La('rm', [[0.18, -0.08], [0.185, 0.07], [0.172, 0.086], [0.16, 0.07], [0.15, 0.03], [0.11, 0.02], [0.095, 0.045], [0, 0.045]], 44, 0.007), 0, 0, 0, s, 0, 0); if (q === 2) { w.aim('brass', Cy(0.06, 0.07, 0.05, 20), s * 0.06, 0, 0, s, 0, 0); continue; }
      w.aim('brass', La('hb', [[0.062, 0.04], [0.062, 0.07], [0.05, 0.095], [0.02, 0.1], [0, 0.1]], 26, 0.006), 0, 0, 0, s, 0, 0); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; bolt(w, s * 0.045, Math.cos(a) * 0.079, Math.sin(a) * 0.079, s, 0, 0, 0.0125); w.aim('dark', Cy(0.016, 0.016, 0.01, 12, 0.003), s * 0.025, Math.cos(a + 0.628) * 0.129, Math.sin(a + 0.628) * 0.129, 1, 0, 0); }
      w.aim('dark', Cy(0.186, 0.186, 0.02, 30, 0.004), -s * 0.058, 0, 0, 1, 0, 0); w.aim('metal', La('dr', [[0.03, 0.05], [0.12, 0.05], [0.135, 0.062], [0.135, 0.08], [0.05, 0.088], [0, 0.088]], 26, 0.006), 0, 0, 0, -s, 0, 0);
    }
  },
  hover(d) {
    d.add('metal', La('hv0', [[0, 0.6], [0.42, 0.6], [0.42, 0.64], [0.3, 0.72], [0.23, 0.8], [0.26, 0.815], [0.26, 0.85], [0, 0.85]], 44, 0.012)); d.add('paint', La('hv1', [[0.36, 0.42], [0.4, 0.42], [0.55, 0.585], [0.57, 0.62], [0.54, 0.65], [0.44, 0.655], [0.44, 0.63]], 64, 0.012)); d.add('dark', La('hv2', [[0, 0.44], [0.41, 0.44], [0.5, 0.58], [0.46, 0.62], [0, 0.62]], 40, 0.01));
    d.add('accent', La('hv3', [[0.54, 0.555], [0.59, 0.555], [0.605, 0.58], [0.59, 0.606], [0.54, 0.606]], 64, 0.01)); if (q < 2) for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, x = Math.sin(a), z = Math.cos(a); bolt(d, x * 0.505, 0.654, z * 0.505, 0, 1, 0, 0.0125); if (i % 2) { d.add('dark', Bx(0.085, 0.05, 0.016, 0.005), x * 0.488, 0.51, z * 0.488, 0.72, a, 0); d.add('paint', Bx(0.085, 0.008, 0.02, 0.002), x * 0.494, 0.51, z * 0.494, 0.72, a, 0); } }
    d.add('dark', La('hv4', [[0.2, 0.33], [0.3, 0.33], [0.35, 0.4], [0.35, 0.43], [0.2, 0.43]], 40, 0.008)); d.add('metal', La('hv5', [[0, 0.3], [0.07, 0.33], [0.09, 0.42], [0, 0.42]], 24, 0.01)); if (q < 2) for (let i = 0; i < 9; i++) d.add('alu', Bx(0.02, 0.05, 0.15, 0.004), Math.sin((i / 9) * TAU) * 0.15, 0.385, Math.cos((i / 9) * TAU) * 0.15, 0, (i / 9) * TAU, 0.6);
    for (const a of [0.8, 2.35, 3.93, 5.5]) if (q < 2) { const x = Math.sin(a), z = Math.cos(a); d.add('metal', Bl(0.07, 0.1, 0.05, 0.015, 0.008), x * 0.6, 0.58, z * 0.6, 0, a, 0); d.aim('brass', Cy(0.015, 0.015, 0.09, 12, 0.003), x * 0.625, 0.58, z * 0.625, z, 0, -x); } hose(d, 'hv', [[0.3, 0.64, 0.24], [0.34, 0.74, 0.26], [0.26, 0.82, 0.22], [0.14, 0.84, 0.14]], 0.02);
    const g = d.node('thrust', 0, 0.33, 0); g.add('glow', Ri(0.24, 0.024, 44, 8)); g.add('glow', Ri(0.13, 0.018, 32, 8), 0, -0.02, 0); if (q === 0) for (let i = 0; i < 3; i++) g.add('metal', Bx(0.012, 0.012, 0.5, 0.003), 0, 0.0, 0, 0, i * 1.047, 0);
  },
};

/* ---------- arms ---------- */
const ENDS = {
  hand(e) {
    e.add('dark', Cy(0.07, 0.075, 0.03, 20), 0, -0.012, 0); e.add('paint', Bl(0.2, 0.16, 0.12, 0.04, 0.02), 0, -0.1, 0); e.add('metal', Bl(0.215, 0.04, 0.09, 0.015, 0.008), 0, -0.17, 0); if (q < 2) { e.add('rubber', Bl(0.13, 0.1, 0.02, 0.025, 0.007), 0, -0.1, -0.06); e.add('accent', Bl(0.12, 0.08, 0.02, 0.02, 0.007), 0, -0.095, 0.062); for (const x of [-0.04, 0.04]) bolt(e, x, -0.095, 0.071, 0, 0, 1, 0.009); }
    const digit = (x, y, turn, k) => { const f = e.node('finger', x, y, 0, {}, [0, 0, turn]); if (q === 2) { f.add('metal', Bx(0.05, 0.13 * k, 0.055), 0, -0.07 * k, 0); return; }
      f.add('metal', Cy(0.026, 0.026, 0.062, 14, 0.004), 0, -0.002, 0, HP); f.add('metal', Bl(0.04, 0.07 * k, 0.046, 0.012, 0.007), 0, -0.042 * k, 0); f.add('dark', Cy(0.023, 0.023, 0.06, 14, 0.004), 0, -0.084 * k, 0.002, HP); bolt(f, 0, -0.084 * k, 0.031, 0, 0, 1, 0.0085); f.add('accent', Bl(0.05, 0.06 * k, 0.052, 0.016, 0.009), 0, -0.118 * k, 0.006, -0.16); f.add('rubber', Bl(0.044, 0.05, 0.05, 0.02, 0.014), 0, -0.158 * k, 0.012, -0.16); };
    for (let i = 0; i < 3; i++) digit((i - 1) * 0.075, -0.18, (i - 1) * 0.24, 1); digit(0.11, -0.1, 1.05, 0.88);
  },
  claw(e) {
    e.add('metal', La('cw0', [[0, -0.13], [0.08, -0.13], [0.115, -0.09], [0.115, -0.03], [0.09, 0], [0, 0]], 28, 0.008), 0, 0, 0); e.add('dark', Bl(0.17, 0.09, 0.09, 0.025, 0.01), 0, -0.12, 0); if (q === 0) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; bolt(e, Math.sin(a) * 0.115, -0.06, Math.cos(a) * 0.115, Math.sin(a), 0, Math.cos(a), 0.0115); }
    const jaw = memo('jaw', () => { const S = new THREE.Shape(); S.moveTo(0.0, 0.03); S.quadraticCurveTo(0.22, -0.06, 0.05, -0.33); S.lineTo(0.03, -0.325); S.quadraticCurveTo(0.1, -0.15, -0.03, -0.07); S.lineTo(-0.035, 0.0); const P = S.getPoints(at(9, 5, 3)).map((p) => [p.x, p.y]); if (THREE.ShapeUtils.area(P.map((p) => ({ x: p[0], y: p[1] }))) < 0) P.reverse(); return sheet(P, round([[0.012, -0.05], [0, -0.05], [0, 0.05], [0.012, 0.05]], 0.012, at(2, 1, 1))); });
    for (const s of [-1, 1]) { const f = e.node('jaw', s * 0.03, -0.1, 0, { s }); f.add('accent', jaw, 0, 0, 0, 0, s < 0 ? Math.PI : 0, 0); if (q === 2) continue; f.add('metal', Cy(0.03, 0.03, 0.124, 18, 0.005), s * 0.01, -0.012, 0, HP); for (const z of [-1, 1]) { bolt(f, s * 0.01, -0.012, z * 0.062, 0, 0, z, 0.014); f.add('dark', Cy(0.016, 0.016, 0.006, 12, 0.002), s * 0.085, -0.09, z * 0.051, HP); f.add('dark', Cy(0.012, 0.012, 0.006, 12, 0.002), s * 0.088, -0.15, z * 0.051, HP); } for (let i = 0; i < 4; i++) f.add('rubber', Bx(0.022, 0.026, 0.088, 0.006), s * (0.062 - i * 0.004 - (i === 0 ? 0.012 : 0)), -0.155 - i * 0.042, 0, 0, 0, s * 0.12); }
  },
  hammer(e) {
    if (q === 2) { e.add('metal', Cy(0.05, 0.05, 0.2, 18), 0, -0.1, 0); e.add('accent', memo('hl1', () => lathe([[0.17, -0.15], [0.17, 0.15]], 10)), 0, -0.22, 0, HP); for (const s of [-1, 1]) { e.add('brass', memo('hl2', () => lathe([[0.17, 0.14], [0.184, 0.155], [0.17, 0.17]], 10)), 0, -0.22, 0, s * HP); e.add('metal', memo('hl3', () => lathe([[0.18, 0.165], [0.19, 0.19], [0.17, 0.226], [0, 0.234]], 10)), 0, -0.22, 0, s * HP); } return; }
    e.add('dark', gaiter(0.05, 0.062, 0.07, 3), 0, -0.07, 0); e.add('metal', Cy(0.05, 0.05, 0.2, 18), 0, -0.1, 0); e.add('accent', La('hm0', [[0, -0.16], [0.155, -0.16], [0.17, -0.13], [0.17, 0.13], [0.155, 0.16], [0, 0.16]], 40, 0.012), 0, -0.22, 0, HP); e.add('metal', La('hm3', [[0.16, -0.026], [0.182, -0.026], [0.182, 0.026], [0.16, 0.026]], 36, 0.007), 0, -0.22, 0, HP);
    for (const s of [-1, 1]) { e.add('brass', La('hm1', [[0.12, 0.14], [0.176, 0.14], [0.184, 0.155], [0.176, 0.17], [0.12, 0.17]], 36, 0.006), 0, -0.22, 0, s * HP); e.add('metal', La('hm2', [[0.1, 0.16], [0.185, 0.165], [0.192, 0.185], [0.18, 0.222], [0.15, 0.232], [0, 0.236]], 40, 0.01), 0, -0.22, 0, s * HP); }
    if (q < 2) for (let i = 0; i < 4; i++) { const a = i * HP + HP / 2; bolt(e, Math.sin(a) * 0.182, -0.22 + Math.cos(a) * 0.182, 0, Math.sin(a), Math.cos(a), 0, 0.0135); } for (const x of [-1, 1]) bolt(e, x * 0.05, -0.05, 0, x, 0, 0, 0.012);
  },
  drill(e) {
    e.add('brass', La('dr0', [[0, -0.09], [0.12, -0.09], [0.15, -0.05], [0.15, -0.01], [0.13, 0.01], [0, 0.01]], at(48, 28, 18), 0.008, { wobble: q === 0 ? (r, y, a) => (r > 0.14 ? r * (1 + 0.012 * Math.sign(Math.sin(a * 16))) : r) : null })); e.add('dark', Cy(0.1, 0.11, 0.05, 24), 0, 0.03, 0);
    const g = e.node('drill', 0, -0.08, 0), H = 0.4, m = at(40, 24, 9), n = at(40, 22, 10); g.add('metal', memo('bit', () => { const P = []; for (let i = 0; i <= m; i++) { const u = i / m; P.push([i === 0 ? 0 : 0.012 + 0.128 * u ** 0.9, -H + u * H]); } P.push([0.1, 0.004], [0, 0.004]); return lathe(P, n, { wobble: (r, y, a) => { if (y > 0) return r; const t = ((a * 2 + y * 42) / TAU) % 1, f = (t + 1) % 1; return r * (0.8 + 0.24 * (f < 0.42 ? 1 : f < 0.52 ? 1 - (f - 0.42) * 10 : f < 0.9 ? 0 : (f - 0.9) * 10)); } }); })); g.add('accent', La('drc', [[0.09, -0.016], [0.146, -0.016], [0.15, -0.004], [0.14, 0.006], [0.09, 0.006]], 32, 0.005));
  },
};
function arm(s, kind) {
  const a = new Part(s < 0 ? 'armL' : 'armR', 0, 0.22, 0, 1.3), X = s * 0.06;
  bearing(a, s * 0.035, 0, 0, 1, 0, 0, 0.165, 0.105, 'accent'); if (q < 2) { a.aim('brass', La('sh0', [[0.05, 0], [0.05, 0.03], [0.036, 0.042], [0, 0.042]], 22, 0.005), s * 0.14, 0, 0, s, 0, 0); a.add('accent', memo('sh1', () => panel(0.17, 0.2, 0.05, round([[0.01, -0.02], [0, -0.02], [0, 0.018], [0.03, 0.026]], 0.008, at(2, 1, 1)), { cs: at(4, 2, 1), sy: at(7, 4, 2), fill: 2, shape: (x, y, z) => { const t = y / 0.17, r = 0.172 + z; return [x, Math.cos(t) * r, Math.sin(t) * r]; } })), s * 0.035, 0, 0); bolt(a, s * -0.02, 0.196, 0, 0, 1, 0, 0.0105); bolt(a, s * 0.09, 0.196, 0, 0, 1, 0, 0.0105); }
  /* the upper arm: a square tube with a damper beside it and a loom of hoses */
  a.add('metal', Bl(0.085, 0.22, 0.095, 0.022, 0.01), X, -0.22, 0); ram(a, [X, -0.12, -0.075], [X, -0.35, -0.07], 0.024, 0.55, 'dark'); if (q < 2) { a.add('dark', Bl(0.1, 0.05, 0.11, 0.02, 0.006), X, -0.2, 0); bolt(a, X, -0.17, 0.047, 0, 0, 1, 0.0115); bolt(a, X, -0.26, 0.047, 0, 0, 1, 0.0115); }
  hose(a, 'ar' + s, [[s * 0.15, -0.09, 0.05], [s * 0.18, -0.2, 0.06], [s * 0.17, -0.3, 0.05], [s * 0.13, -0.4, 0.05]], 0.0155, 32); cable(a, 'aw' + s, [[s * 0.15, -0.08, 0.0], [s * 0.2, -0.2, 0.01], [s * 0.18, -0.31, 0.0], [s * 0.13, -0.4, 0.0]], 0.01, 'accent');
  for (const z of [-1, 1]) a.add('metal', Bl(0.1, 0.13, 0.02, 0.045, 0.005), X, -0.33, z * 0.105);
  const f = a.node('fore', X, -0.36, 0); bearing(f, 0, 0, 0, 0, 0, 1, 0.09, 0.092, 'brass'); bolt(f, 0, 0, 0.122, 0, 0, 1, 0.016); bolt(f, 0, 0, -0.122, 0, 0, -1, 0.016); f.add('dark', Bl(0.18, 0.31, 0.17, 0.04, 0.012), 0, -0.2, 0);
  const half = memo('fa', () => panel(0.24, 0.3, 0.07, round([[0.014, -0.055], [0, -0.055], [0, 0.03, 0.03], [0.04, 0.062, 0.02], [0.07, 0.062]], 0.01, at(3, 1, 1)), { cs: at(6, 3, 2) })); if (q === 2) f.add('paint', box(0.24, 0.3, 0.25, 0.045, 0.05), 0, -0.2, 0); else { f.add('paint', half, 0, -0.2, 0.062); f.add('paint', half, 0, -0.2, -0.062, 0, Math.PI); }
  f.add('accent', Bl(0.15, 0.17, 0.02, 0.03, 0.008), 0, -0.2, 0.128); for (const x of [-0.052, 0.052]) for (const y of [-0.137, -0.263]) bolt(f, x, y, 0.137, 0, 0, 1, 0.0105); if (q === 0) { vent(f, 0, -0.2, -0.126, 0.12, 0.12, 4, Math.PI, 'paint'); f.add('brass', Bx(0.07, 0.03, 0.006, 0.002), 0, -0.2, 0.14); }
  f.add('metal', La('wr0', [[0, -0.375], [0.085, -0.375], [0.095, -0.36], [0.095, -0.34], [0, -0.34]], 26, 0.006)); f.add('rubber', gaiter(0.062, 0.075, 0.05, 2), 0, -0.418, 0); if (q === 0) for (let i = 0; i < 6; i++) { const t = (i / 6) * TAU; bolt(f, Math.sin(t) * 0.094, -0.358, Math.cos(t) * 0.094, Math.sin(t), 0, Math.cos(t), 0.0085); }
  hose(f, 'fw' + s, [[s * 0.075, 0.02, 0.05], [s * 0.15, -0.06, 0.05], [s * 0.145, -0.28, 0.03], [s * 0.085, -0.36, 0.01]], 0.0135, 36);
  ENDS[kind](f.node('end', 0, -0.4, 0)); return a;
}

/* ---------- add-ons: b sits on the body, h on the head ---------- */
const ADDONS = {
  none() {},
  wings(b) {
    b.add('metal', Bl(0.5, 0.16, 0.08, 0.03, 0.012), 0, 0.18, -0.5); const S = [[0, 0], [0.12, -0.24], [0.6, -0.16], [0.62, 0.02], [0.98, 0.1], [0.9, 0.3], [1.12, 0.62], [0.5, 0.52]], skin = [[0.09, 0.0], [0.17, -0.17], [0.55, -0.11], [0.575, 0.06], [0.91, 0.145], [0.835, 0.3], [1.01, 0.56], [0.51, 0.455]];
    for (const s of [-1, 1]) {
      const w = b.node('wing', s * 0.2, 0.18, -0.46, { s }), M = (l) => (s < 0 ? l.map(([x, y]) => [-x, y]).reverse() : l); w.add('accent', memo('wn' + s, () => sheet(M(S), round([[0.012, -0.016], [0, -0.016], [0, 0.016], [0.012, 0.016]], 0.007, at(2, 1, 1)))), 0, 0, -0.02); if (q < 2) for (const f of [1, -1]) w.add('paint', memo('ws' + s, () => sheet(M(skin), round([[0.01, -0.002], [0, -0.002], [0, 0.008], [0.01, 0.008]], 0.003, 1))), 0, 0, -0.02 + f * 0.016, 0, 0, 0, [1, 1, f]);
      const spar = (x0, y0, x1, y1, r, k) => w.aim(k, Cy(r, r, +Math.hypot(x1 - x0, y1 - y0).toFixed(3), 14, 0.004), s * (x0 + x1) / 2, (y0 + y1) / 2, 0.014, s * (x1 - x0), y1 - y0, 0); spar(0.02, -0.02, 0.98, 0.52, 0.02, 'brass'); if (q < 2) { spar(0.12, -0.12, 0.9, 0.12, 0.013, 'brass'); spar(0.3, -0.16, 0.5, 0.46, 0.011, 'metal'); spar(0.6, 0.04, 0.8, 0.52, 0.011, 'metal'); for (const [x, y] of [[0.2, -0.13], [0.36, -0.1], [0.52, -0.08], [0.62, 0.1], [0.74, 0.13], [0.86, 0.17], [0.82, 0.32], [0.9, 0.46], [0.66, 0.44], [0.4, 0.3], [0.24, 0.14]]) for (const f of [1, -1]) bolt(w, s * x, y, -0.02 + f * 0.024, 0, 0, f, 0.0095); }
      w.add('metal', Cy(0.045, 0.045, 0.3, 20), 0, -0.04, 0); if (q < 2) { for (const y of [-0.15, 0.07]) w.add('dark', Cy(0.055, 0.055, 0.045, 20), 0, y, 0); ram(w, [s * 0.04, -0.13, 0.05], [s * 0.42, -0.02, 0.03], 0.021); }
    }
  },
  jetpack(b) {
    b.add('metal', Bl(0.44, 0.34, 0.07, 0.04, 0.012), 0, 0.06, -0.47); b.add('brass', Bl(0.34, 0.12, 0.16, 0.03, 0.012), 0, 0.1, -0.53);
    for (const s of [-1, 1]) {
      const x = s * 0.24, z = -0.6; b.add('accent', La('jp0', [[0, -0.24], [0.13, -0.24], [0.17, -0.2], [0.17, 0.33], [0, 0.33]], 36, 0.012), x, 0, z); b.add('paint', memo('jp1', () => lathe([...Array.from({ length: at(9, 6, 4) }, (_, i) => { const t = (i / at(8, 5, 3)) * HP; return [Math.max(0, Math.cos(t) * 0.168), 0.337 + Math.sin(t) * 0.17]; })], at(36, 22, 12))), x, 0, z); if (q < 2) { b.add('brass', La('jp6', [[0, 0.49], [0.034, 0.49], [0.034, 0.52], [0.022, 0.53], [0.022, 0.55], [0, 0.55]], 18, 0.004), x, 0, z); }
      for (const y of [-0.1, 0.22]) { b.add('metal', La('jp2', [[0.16, -0.018], [0.179, -0.018], [0.179, 0.018], [0.16, 0.018]], 36, 0.004), x, y, z); if (q < 2) { b.add('metal', Bx(0.05, 0.05, 0.03, 0.006), x, y, z - 0.186); bolt(b, x, y, z - 0.2, 0, 0, -1, 0.0125); } }
      b.add('metal', La('jp3', [[0.05, -0.42], [0.175, -0.42], [0.182, -0.41], [0.1, -0.27], [0.1, -0.23], [0, -0.23]], 36, 0.006), x, 0, z); b.add('dark', La('jp4', [[0, -0.33], [0.1, -0.33], [0.168, -0.415], [0.05, -0.425]], 32, 0.004), x, 0, z); if (q < 2) { b.add('dark', La('jp5', [[0, -0.31], [0.13, -0.41], [0.15, -0.413], [0.172, -0.415]], 28, 0.003), x, 0, z); hose(b, 'jp' + s, [[x, 0.54, z], [x - s * 0.04, 0.6, z + 0.03], [s * 0.1, 0.42, z + 0.03], [s * 0.08, 0.16, -0.58]], 0.016, 40); ram(b, [s * 0.1, -0.02, -0.5], [x * 0.95, -0.3, -0.56], 0.016); }
      b.node('flame', x, -0.42, z);
    }
  },
  lightbar(b, h) {
    const g = h.node('lightbar', 0, 1.0, 0.06); for (const s of [-1, 1]) { g.add('metal', Bl(0.05, 0.1, 0.16, 0.012, 0.006), s * 0.28, -0.06, 0); bolt(g, s * 0.306, -0.06, 0.04, s, 0, 0, 0.012); } g.add('dark', Bl(0.8, 0.075, 0.26, 0.025, 0.012), 0, 0, 0); g.add('alu', Bl(0.06, 0.15, 0.2, 0.02, 0.01), 0, 0.09, 0);
    for (const s of [-1, 1]) { g.add(s < 0 ? 'red' : 'blue', memo('lb', () => panel(0.33, 0.205, 0.07, round([[0.01, 0], [0, 0], [0, 0.09, 0.02], [0.03, 0.128, 0.03], [0.05, 0.13]], 0.01, at(3, 2, 1)), { cs: at(6, 3, 1), })), s * 0.205, 0.036, 0, -HP); if (q === 0) { for (let i = 0; i < 9; i++) for (const z of [-1, 1]) g.add(s < 0 ? 'red' : 'blue', Bx(0.01, 0.082, 0.01, 0.003), s * (0.085 + i * 0.03), 0.082, z * 0.103); } g.add('dark', Bl(0.03, 0.09, 0.215, 0.02, 0.008), s * 0.385, 0.06, 0); for (const z of [-0.09, 0.09]) bolt(g, s * 0.402, 0.03, z, s, 0, 0, 0.0095); }
    cable(g, 'lb', [[0.1, -0.02, -0.13], [0.14, -0.08, -0.2], [0.1, -0.16, -0.26], [0.04, -0.22, -0.3]], 0.011);
  },
  horns(b, h) {
    for (const s of [-1, 1]) { h.add('brass', memo('hr' + s, () => { const n = at(44, 24, 9); return pipe([[0, 0, 0], [0.24 * s, 0.05, 0], [0.38 * s, 0.24, 0.02], [0.32 * s, 0.52, 0.08]], 0.1, n, at(18, 12, 7), (u) => (1 - u * 0.94) * (1 + (q < 2 && u < 0.62 ? 0.035 * Math.sin(u * 72) * (1 - u) : 0))); }), s * 0.42, 0.78, 0); h.aim('metal', La('hc', [[0, -0.05], [0.14, -0.05], [0.14, 0.0], [0.125, 0.05], [0.09, 0.055]], 28, 0.008), s * 0.44, 0.782, 0, s, 0.05, 0); if (q < 2) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; bolt(h, s * 0.442, 0.782 + Math.sin(a) * 0.13, Math.cos(a) * 0.13, 0, Math.sin(a), Math.cos(a), 0.0125); } }
  },
  dish(b) {
    b.add('metal', Bl(0.16, 0.14, 0.12, 0.025, 0.01), 0.36, 0.3, -0.45); const g = b.node('dish', 0.36, 0.62, -0.5); g.add('dark', La('ds0', [[0, -0.34], [0.07, -0.34], [0.07, -0.28], [0.045, -0.26], [0.045, -0.06], [0.075, -0.045], [0.075, 0.02], [0, 0.02]], 26, 0.006)); if (q < 2) g.add('brass', La('ds1', [[0.06, -0.05], [0.09, -0.05], [0.09, -0.02], [0.06, -0.02]], at(48, 28, 12), 0.003, { wobble: q === 0 ? (r, y, a) => (r > 0.08 ? r * (1 + 0.04 * Math.sign(Math.sin(a * 18))) : r) : null }));
    for (const s of [-1, 1]) g.add('metal', Bx(0.018, 0.14, 0.07, 0.006), s * 0.06, 0.07, 0.01); g.aim('metal', Cy(0.02, 0.02, 0.16, 14, 0.003), 0, 0.12, 0.01, 1, 0, 0); if (q < 2) cable(g, 'ds', [[0.03, -0.22, -0.05], [0.09, -0.1, -0.08], [0.06, 0.05, -0.08], [0.02, 0.12, -0.03]], 0.009);
    const d = g.node('plate', 0, 0.12, 0, {}, [0.9, 0, 0]); d.add('accent', memo('ds2', () => { const P = [[0, -0.02], [0.06, -0.02], [0.08, -0.005]], n = at(9, 6, 3); for (let i = 1; i <= n; i++) { const r = 0.08 + (0.375 - 0.08) * (i / n); P.push([r, 1.35 * r * r - 0.012]); } P.push([0.388, 0.185], [0.386, 0.2], [0.372, 0.2]); for (let i = n; i >= 1; i--) { const r = 0.372 * (i / n); P.push([r, 1.35 * r * r + 0.004]); } P.push([0, 0.004]); return lathe(P, at(56, 32, 16)); }));
    if (q < 2) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; d.add('accent', memo('ds4', () => pipe([[0, -0.018, 0.07], [0, 0.03, 0.19], [0, 0.1, 0.285], [0, 0.17, 0.36]], 0.009, 10, 5)), 0, 0, 0, 0, a, 0); } for (let i = 0; i < (q === 2 ? 1 : 3); i++) { const a = (i / 3) * TAU; d.aim('metal', Cy(0.007, 0.007, 0.36, 8, 0.002), Math.sin(a) * 0.15, 0.17, Math.cos(a) * 0.15, -Math.sin(a) * 0.3, 0.18, -Math.cos(a) * 0.3); }
    d.add('alu', La('ds3', [[0, 0.2], [0.03, 0.2], [0.045, 0.225], [0.045, 0.27], [0, 0.27]], 20, 0.005)); d.add('glow', Ba(0.034, 16), 0, 0.28, 0);
  },
  crown(b, h) {
    const g = h.node('crown', 0, 0.99, 0); g.add('brass', La('cr0', [[0.25, -0.07], [0.31, -0.07], [0.315, -0.05], [0.3, -0.035], [0.32, 0.035], [0.342, 0.05], [0.34, 0.068], [0.27, 0.068]], 56, 0.007)); g.add('dark', La('cr1', [[0, -0.05], [0.285, -0.05], [0.285, 0.02], [0, 0.05]], 36, 0.01));
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, x = Math.sin(a), z = Math.cos(a); g.add('brass', memo('cr2', () => { const P = [[-0.115, 0], [0.115, 0], [0.075, 0.09], [0.022, 0.22], [-0.022, 0.22], [-0.075, 0.09]], g2 = sheet(P, round([[0.008, -0.012], [0, -0.012], [0, 0.012], [0.008, 0.012]], 0.005, at(2, 1, 1))); return g2; }), x * 0.312, 0.05, z * 0.312, 0.1, a, 0); g.add('glow', q === 2 ? cube(0.05, 0.05, 0.05) : Ba(0.03, 14), x * 0.334, 0.285, z * 0.334); if (q < 2) { g.add('brass', Cy(0.026, 0.032, 0.02, 14, 0.004), x * 0.332, 0.262, z * 0.332); const c = a + Math.PI / 7; bolt(g, Math.sin(c) * 0.312, 0.0, Math.cos(c) * 0.312, Math.sin(c), 0, Math.cos(c), 0.0145); } }
  },
};

/* ---------- the frog: a head cut from thick plate, in steps like a drawing on squared paper ---------- */
const U = 0.09, G = (x, y) => [(x - 8) * U, y * U + 0.05]; /* the squares it is drawn on: 16 across, 14 up */
/* an outline whose corners are broken a little */
const eased = (line, r) => { const n = at(3, 1, 0); return !n ? line : line.flatMap((p, i) => { const a = line[(i + line.length - 1) % line.length], b = line[(i + 1) % line.length], to = (o) => { const l = Math.hypot(o[0] - p[0], o[1] - p[1]); return [(o[0] - p[0]) / l * r, (o[1] - p[1]) / l * r]; }, u = to(a), v = to(b); return Array.from({ length: n + 1 }, (_, k) => { const t = k / n, e = (1 - t) ** 2, f = t * t; return [p[0] + u[0] * e + v[0] * f, p[1] + u[1] * e + v[1] * f]; }); }); };
const FROG = [[1, 0], [15, 0], [15, 1], [16, 1], [16, 4], [15, 4], [15, 12], [14, 12], [14, 13.1], [13, 13.1], [13, 14.2], [9.4, 14.2], [9.4, 13.1], [8.6, 13.1], [8.6, 12], [7.4, 12], [7.4, 13.1], [6.6, 13.1], [6.6, 14.2], [3, 14.2], [3, 13.1], [2, 13.1], [2, 12], [1, 12], [1, 4], [0, 4], [0, 1], [1, 1]];
const tile = (p, kind, x0, y0, x1, y1, z, d = 0.012) => { const [a, b] = G((x0 + x1) / 2, (y0 + y1) / 2); p.add(kind, Bx((x1 - x0) * U, (y1 - y0) * U, d, 0.003), a, b, z); };
HEADS.frog = (h) => {
  const Z = 0.4, out = (k, f = 0.024) => { const c = [0, 0.05 + 7 * U]; return eased(FROG.map((p) => { const q = G(...p); return [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k]; }), f); }, mouth = [[1.9, 1.35], [1.9, 2.3], [14.1, 2.3], [14.1, 1.35]].map((p) => G(...p));
  /* two pressed shells, a dark gap between them, and a slot for a mouth */
  h.add('leaf', memo('fg0', () => sheet(out(1), round([[0.05, 0.02], [0, 0.02], [0, Z], [0.034, Z]], 0.022, at(3, 1, 1)), { holes: [eased(mouth, 0.012)], flat: true, e: at(undefined, undefined, 0.2) })), 0, 0, 0);
  h.add('dark', memo('fg1', () => sheet(out(0.965), [[0, -0.03], [0, 0.03]])), 0, 0, 0); h.add('leaf', memo('fg2', () => sheet(out(0.985), round([[0.07, -0.38], [0.02, -0.36], [0, -0.3], [0, -0.006], [0.04, -0.006]], 0.018, at(3, 1, 1)), { flat: true, e: at(undefined, undefined, 0.2) })), 0, 0, 0);
  tile(h, 'moss', 1.6, 1.1, 14.4, 2.6, Z - 0.03); if (q < 2) tile(h, 'moss', 0.5, 3.97, 15.5, 4.07, Z - 0.0035, 0.012);
  tile(h, 'moss', 4.4, 10.2, 6.4, 12.1, Z); tile(h, 'moss', 12.6, 8.6, 14.6, 10.3, Z); tile(h, 'moss', 1.25, 4.5, 3, 6.5, Z);
  for (const [x, y] of [[3.4, 13.8], [6.2, 13.8], [9.8, 13.8], [12.6, 13.8], [1.5, 11.5], [14.5, 11.5], [0.7, 1.7], [15.3, 1.7]]) bolt(h, ...G(x, y), Z, 0, 0, 1, 0.0165, 'brass');
  for (const s of [-1, 1]) for (const [y, z] of [[10.9, 0.3], [10.9, -0.24], [7.9, -0.3], [7.9, 0.32]]) bolt(h, s * 7 * U * (z < 0 ? 0.985 : 1), G(0, y)[1], z, s, 0, 0, 0.0145, 'brass');
  /* the glasses: two square frames, the bar between them and one arm that steps down to the ear */
  for (const [x, w] of [[5.45, 5.7], [11.95, 5.7]]) {
    const [cx, cy] = G(x, 6.5), W = w * U, H = 6 * U; if (q === 2) for (const d of [-1, 1]) { h.add('coral', Bx(W, U, 0.075, 0.01), cx, cy + d * (H - U) / 2, Z + 0.0375); h.add('coral', Bx(U, H - 2 * U, 0.075, 0.01), cx + d * (W - U) / 2, cy, Z + 0.0375); } else h.add('coral', memo('gl0', () => panel(W, H, 0.028, round([[0, -0.01], [0, 0.075], [0.028, 0.075, 0], [0.066, 0.075, 0], [1.02 * U, 0.075], [1.02 * U, 0.01]], 0.013, at(3, 1, 1)), { cs: at(4, 2, 1), back: false, front: false })), cx, cy, Z);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) bolt(h, cx + sx * (W / 2 - 0.048), cy + sy * (H / 2 - 0.048), Z + 0.075, 0, 0, 1, 0.0145, 'brass');
    const iw = W - 1.96 * U, ih = H - 1.96 * U, e = h.node('eyes', cx, cy, Z + 0.024); e.add('ivory', Bx(iw, ih, 0.02, 0.003)); const p = e.node('pupil', iw / 4, 0, 0.0105, { x: iw / 4 }); p.add('ink', Bx(iw / 2, ih, 0.012, 0.002)); const l = e.node('lid', 0, 0, 0.022); l.add('leaf', Bx(iw, ih, 0.012, 0.003));
  }
  const bar = (x0, y0, x1, y1) => { const [a, b] = G((x0 + x1) / 2, (y0 + y1) / 2); h.add('coral', Bl((x1 - x0) * U, (y1 - y0) * U, 0.062, 0.012, 0.01), a, b, Z + 0.024); };
  bar(8.2, 6.4, 9.2, 7.5); h.add('coral', memo('gl1', () => sheet(eased([[2.75, 6.5], [2.75, 7.6], [-0.35, 7.6], [-0.35, 4.3], [0.95, 4.3], [0.95, 6.5]].map((p) => G(...p)), 0.018), round([[0.02, -0.01], [0, -0.01], [0, 0.055], [0.026, 0.055]], 0.012, at(3, 1, 1)), { flat: true })), 0, 0, Z); bolt(h, ...G(0.35, 7.05), Z + 0.055, 0, 0, 1, 0.0145, 'brass'); bolt(h, ...G(8.7, 6.95), Z + 0.055, 0, 0, 1, 0.01, 'brass');
  h.add('coral', Bl(0.05, 1.1 * U, 0.36, 0.012, 0.01), G(-0.35, 0)[0] + 0.012, G(0, 7.05)[1], Z - 0.14);
  /* ears: a cream cup and a turned brass knob */
  for (const s of [-1, 1]) {
    const y = G(0, 5.4)[1]; h.aim('dark', Cy(0.2, 0.2, 0.14, 30), s * 0.64, y, -0.02, s, 0, 0); h.aim('paint', La('fe0', [[0, 0], [0.25, 0], [0.262, 0.03], [0.25, 0.075], [0.2, 0.11], [0, 0.11]], 48, 0.014), s * 0.665, y, -0.02, s, 0, 0);
    h.aim('brass', La('fe1', [[0, 0.1], [0.175, 0.1], [0.182, 0.13], [0.175, 0.15], [0.155, 0.155], [0.15, 0.185], [0.14, 0.195], [0.1, 0.195], [0.095, 0.18], [0.075, 0.18], [0.07, 0.2], [0.03, 0.205], [0.025, 0.195], [0, 0.195]], 48, 0.005), s * 0.665, y, -0.02, s, 0, 0);
    if (q === 0) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; h.aim('dark', Cy(0.011, 0.011, 0.02, 10, 0.003), s * 0.755, y + Math.sin(a) * 0.222, -0.02 + Math.cos(a) * 0.222, s, Math.sin(a) * 0.8, Math.cos(a) * 0.8); }
  }
  const [ax, ay] = G(1.6, 12), a = h.node('antenna', ax, ay - 0.02, -0.12); a.add('brass', La('fa0', [[0, 0], [0.066, 0], [0.066, 0.035], [0.05, 0.045], [0.05, 0.08], [0.036, 0.09], [0, 0.09]], 24, 0.006)); a.add('brass', Cy(0.013, 0.018, 0.26, 12, 0.002), -0.025, 0.2, 0, 0, 0, 0.2); a.add('brass', Cy(0.03, 0.03, 0.02, 16, 0.004), -0.047, 0.31, 0, 0, 0, 0.2); a.add('accent', Ba(0.084, 28), -0.064, 0.39, 0);
  vent(h, 0, 0.55, -0.378, 0.62, 0.3, 7, Math.PI, 'leaf'); if (q < 2) for (const x of [-0.5, 0.5]) for (const y of [0.2, 0.95]) bolt(h, x, y, -0.375, 0, 0, -1, 0.014, 'brass');
};
/* its body: a rounded box, with the emblem set into the front plate square by square */
const EMBLEM = ['..O....', '..OO...', '.WKLWK.', '.LLLLL.', '.LLSLL.', 'BBBBBBB', '.S...S.'], SQUARE = { O: 'orange', W: 'ivory', K: 'ink', L: 'lime', S: 'slate', B: 'sky' };
BODIES.frog = (b) => {
  const R = spline([[0.3, -0.52], [0.43, -0.44], [0.5, -0.24], [0.52, 0.04], [0.5, 0.26], [0.42, 0.42], [0.3, 0.48]]), E = 3.6, sq = (a) => 1 / (Math.abs(Math.cos(a)) ** E + Math.abs(Math.sin(a)) ** E) ** (1 / E), skin = [], m = at(20, 11, 7); for (let i = 0; i <= m; i++) { const y = -0.52 + i / m; skin.push([R(y), y, 0]); }
  const F = (x, y) => Math.max(0, R(y) ** E - Math.abs(x) ** E) ** (1 / E), on = (dy, lift = 0) => (x, y, z) => [x, y + dy, F(x, y + dy) + z + lift], out = (a, y) => { const k = R(y) * sq(a); return [Math.sin(a) * k, y, Math.cos(a) * k]; };
  b.add('plum', memo('fb0', () => lathe([[0, -0.52], ...skin, [0, 0.48]], at(80, 44, 20), { wobble: (r, y, a) => r * sq(a) })));
  b.add('plum', memo('fb1', () => panel(0.74, 0.56, 0.05, round([[0.004, -0.02], [0, -0.02], [0, 0.016], [0.03, 0.016]], 0.007, at(2, 1, 1)), { cs: at(4, 2, 1), sx: at(12, 7, 4), sy: at(8, 5, 3), fill: at(4, 2, 1), back: false, shape: on(0.06), e: at(undefined, undefined, 0.2) }))); for (const x of [-0.32, 0.32]) for (const y of [-0.17, 0.29]) bolt(b, x, y, F(x, y) + 0.016, x, 0.1, 0.7, 0.0165, 'brass');
  const s = 0.062; EMBLEM.forEach((row, j) => { for (let i = 0; i < 7; i++) { const k = SQUARE[row[i]]; if (!k) continue; let n = 1; while (row[i + n] === row[i]) n++; const x = (i + n / 2 - 3.5) * s, y = 0.28 - (j + 0.5) * s, z = Math.min(F(x - n * s / 2, y), F(x + n * s / 2, y)); b.add(k, Bx(n * s, s, 0.034, 0.0012), x, y, z + 0.021); i += n - 1; } });
  /* the cream plate below, with a slot in it */
  b.add('paint', memo('fb2', () => panel(0.44, 0.2, 0.05, round([[0, -0.03], [0, 0.026], [0.034, 0.032]], 0.012, at(3, 1, 1)), { cs: at(5, 2, 1), sx: at(8, 5, 3), sy: at(5, 3, 2), fill: at(3, 2, 1), back: false, shape: (x, y, z) => on(-0.345)(x * (0.94 - y * 1.5), y, z) }))); b.add('dark', memo('fb3', () => panel(0.17, 0.046, 0.022, [[0, 0], [0, 0.036]], { cs: at(5, 2, 1), sx: 3, back: false, shape: on(-0.33) })));
  if (q === 0) b.add('brass', memo('fb4', () => panel(0.196, 0.07, 0.034, round([[0, 0.02], [0, 0.04], [0.012, 0.04], [0.012, 0.02]], 0.003, 1), { cs: 6, sx: 3, back: false, front: false, shape: on(-0.33) }))); for (const x of [-0.165, 0.165]) bolt(b, x, -0.31, F(x, -0.31) + 0.03, x * 0.4, -0.2, 1, 0.013, 'brass');
  if (q < 2) for (const d of [-1, 1]) for (let i = 0; i < 5; i++) { const a = d * (0.86 + i * 0.115), [x, y, z] = out(a, -0.22); b.add('dark', Bl(0.024, 0.13, 0.03, 0.01, 0.004), x, y, z, 0, a, 0); }
  if (q < 2) for (const d of [-1, 1]) for (const [a, y] of [[0.84, 0.32], [0.84, -0.09], [2.3, 0.3], [2.3, -0.32]]) { const [x, , z] = out(a, y); bolt(b, d * x, y, z, d * x, 0, z, 0.0145, 'brass'); }
  b.add('metal', La('fb5', [[0, -0.55], [0.3, -0.55], [0.36, -0.52], [0.36, -0.49], [0, -0.49]], 40, 0.01)); mount(b, 0.62, 0.22, 0.42); pack(b, 0.12, -0.53, 'plum'); neck(b); b.list.forEach((i) => { if (i.g === kept.get(q + 'lnk1')) i.k = 2; });
};
/* the usual treads and arms, in its colours and with covers of its own */
const dye = (p, to) => { for (const i of p.list) if (to[i.k] !== undefined) i.k = to[i.k]; for (const c of p.kids) dye(c, to); };
function over() {
  /* the cover follows the track from behind the top wheel down to the front one */
  const N = TRACK.length - 1, way = []; for (let i = 0; i <= N; i++) way.push([-TRACK[i].x, TRACK[i].y]); let top = 0; way.forEach((p, i) => { if (p[1] > way[top][1]) top = i; }); const dir = way[(top + 3) % N][0] > way[top][0] ? 1 : -1, len = [0]; const path = [way[top]]; for (let i = 1; len.at(-1) < 0.62; i++) { const p = way[(top + dir * i + N * 4) % N], o = path.at(-1); path.push(p); len.push(len.at(-1) + Math.hypot(p[0] - o[0], p[1] - o[1])); }
  const spot = (s) => { if (s <= 0) { const m = spot(-s + 1e-6); return s === 0 ? [path[0], [0, 1]] : [[2 * path[0][0] - m[0][0], m[0][1]], [-m[1][0], m[1][1]]]; } let i = 1; while (i < len.length - 1 && len[i] < s) i++; const f = Math.min(1, (s - len[i - 1]) / (len[i] - len[i - 1] || 1)), a = path[i - 1], c = path[i], g = [c[0] - a[0], c[1] - a[1]], l = Math.hypot(...g) || 1; return [[a[0] + g[0] * f, a[1] + g[1] * f], [-g[1] / l, g[0] / l].map((v) => v * (g[0] < 0 ? -1 : 1))]; };
  const bend = (mid) => (x, y, z) => { const [p, n] = spot(mid + y), a = spot(mid + y - 0.03)[1], c = spot(mid + y + 0.03)[1], m = [a[0] + c[0] + n[0], a[1] + c[1] + n[1]], l = Math.hypot(...m) || 1, u = 0.05 + z; return [-x, p[1] + m[1] / l * u, p[0] + m[0] / l * u]; };
  return bend;
}
DRIVES.frog = (d) => {
  DRIVES.treads(d); dye(d, { 1: 3 }); d.list.forEach((i) => { if (i.k === 3) i.k = 14; }); const bend = over();
  for (const t of d.kids) { if (t.name !== 'tread') continue; t.list = t.list.filter((i) => i.m[13] < 0.36); for (const i of t.list) if (i.k === 3) i.k = 0;
    t.add('paint', memo('fc0', () => panel(0.47, 0.86, 0.07, round([[0.05, -0.005], [0.012, -0.03], [0, -0.03], [0, 0.028, 0.02], [0.03, 0.05, 0.02], [0.05, 0.05]], 0.01, at(3, 1, 1)), { cs: at(5, 2, 1), sy: at(20, 12, 7), sx: 2, fill: at(3, 2, 1), shape: bend(0.09) })));
    t.add('accent', memo('fc1', () => panel(0.27, 0.25, 0.05, round([[0, 0.03], [0, 0.062], [0.02, 0.068]], 0.008, at(3, 1, 1)), { cs: at(5, 2, 1), sy: at(8, 5, 3), fill: at(3, 2, 1), back: false, shape: bend(0.3) }))); for (const x of [-0.105, 0.105]) for (const y of [-0.095, 0.095]) { const p = bend(0.3)(x, y, 0.066), o = bend(0.3)(x, y, 0.166); bolt(t, ...p, o[0] - p[0], o[1] - p[1], o[2] - p[2], 0.0125, 'brass'); }
    for (const x of [-0.19, 0.19]) for (const y of [-0.3, 0.38]) { const p = bend(0.09)(x, y, 0.049), o = bend(0.09)(x, y, 0.149); bolt(t, ...p, o[0] - p[0], o[1] - p[1], o[2] - p[2], 0.0135, 'brass'); }
  }
};
ENDS.frog = (e) => {
  e.add('dark', Cy(0.075, 0.08, 0.04, 20), 0, -0.012, 0); e.add('paint', Bl(0.25, 0.19, 0.15, 0.055, 0.03), 0, -0.115, 0); for (const z of [-1, 1]) if (q < 2 || z > 0) e.add('accent', Bl(0.15, 0.1, 0.02, 0.026, 0.008), 0, -0.11, z * 0.076); if (q === 0) for (const x of [-0.053, 0.053]) for (const y of [-0.08, -0.14]) bolt(e, x, y, 0.086, 0, 0, 1, 0.008, 'brass');
  const digit = (x, y, turn, k) => { const f = e.node('finger', x, y, 0, {}, [0, 0, turn]); if (q < 2) f.add('dark', Cy(0.03, 0.03, 0.07, 14, 0.006), 0, -0.02, 0); f.add(q === 2 ? 'ivory' : 'paint', La('fd0', [[0, -0.105], [0.04, -0.105], [0.044, -0.095], [0.044, -0.045], [0.04, -0.035], [0, -0.035]], 20, 0.006), 0, 0, 0, 0, 0, 0, [1, k, 1]); if (q < 2) f.add('dark', Cy(0.032, 0.032, 0.014, 14, 0.002), 0, -0.108 * k, 0);
    f.add('accent', memo('fd1', () => { const n = at(8, 5, 2), P = [[0, -0.185]]; for (let i = 1; i <= n; i++) { const t = (i / n) * HP; P.push([Math.sin(t) * 0.043, -0.142 - Math.cos(t) * 0.043]); } P.push([0.04, -0.112], [0, -0.112]); return lathe(P, at(20, 12, 7)); }), 0, 0.105 * (1 - k), 0); };
  for (let i = 0; i < 3; i++) digit((i - 1) * 0.088, -0.2, (i - 1) * 0.26, 1); digit(0.125, -0.12, 1.05, 0.9);
};
function frogArm(s) {
  const a = arm(s, 'frog'), X = s * 0.06; a.list.forEach((i) => { if (i.k === 1) i.k = 2; }); a.list = a.list.filter((i) => i.g !== kept.get(q + 'sh1') && i.m[13] !== 0.196);
  /* a rounded cap over the shoulder and the upper arm */
  a.add('paint', memo('fs0', () => panel(0.27, 0.4, 0.13, round([[0.06, -0.15], [0.03, -0.145], [0, -0.11], [0, 0.11], [0.03, 0.145], [0.06, 0.15]], 0.02, at(3, 1, 1)), { cs: at(8, 4, 2), fill: at(3, 2, 1) })), X + s * 0.05, -0.06, 0); a.add('accent', Bl(0.15, 0.17, 0.03, 0.035, 0.01), X + s * 0.05, -0.05, 0.148); a.add('accent', Bl(0.17, 0.2, 0.03, 0.04, 0.01), X + s * 0.185, -0.05, 0, 0, HP, 0);
  if (q < 2) { for (const z of [-0.06, 0.06]) for (const y of [-0.125, 0.025]) bolt(a, X + s * 0.2, y, z, s, 0, 0, 0.0115, 'brass'); bolt(a, X + s * 0.05, -0.2, 0.15, 0, 0, 1, 0.0135, 'brass'); } return a;
}

/* ---------- the retro set: an old television with soft corners, on a round body ---------- */
HEADS.retro = (h) => {
  /* the shell swells between its corners and tightens towards the glass */
  const W = 1.38, H = 1.02, Y = 0.54, puff = (x, y, z) => { const k = Math.min(1, Math.max(0, (0.4 - z) / 0.42)), u = (2 * x) / W, v = (2 * y) / H; return [x * (1 + 0.045 * k * (1 - v * v)), y * (1 + 0.05 * k * (1 - u * u)), z - (z < -0.3 ? 0.05 * (1 - u * u) * (1 - v * v) : 0)]; };
  h.add('dark', Bl(1.16, 0.8, 0.74, 0.16, 0.02), 0, Y, -0.03);
  h.add('accent', memo('rt0', () => panel(W, H, 0.25, round([[0.03, 0.0], [0, 0.0], [0, 0.2, 0.05], [0.028, 0.34, 0.08], [0.07, 0.405, 0.04], [0.105, 0.41], [0.115, 0.33]], 0.012, at(4, 2, 1)), { cs: at(10, 5, 3), sx: at(8, 4, 2), sy: at(8, 4, 2), back: false, front: false, shape: puff })), 0, Y, 0);
  h.add('accent', memo('rt1', () => panel(W, H, 0.25, round([[0.3, -0.5], [0.17, -0.5, 0.1], [0.05, -0.4, 0.12], [0.004, -0.2, 0.08], [0, -0.012], [0.03, -0.012]], 0.012, at(5, 2, 1)), { cs: at(10, 5, 3), sx: at(8, 4, 2), sy: at(8, 4, 2), fill: at(3, 2, 1), front: false, shape: puff })), 0, Y, 0);
  h.add('brass', memo('rt6', () => panel(1.165, 0.805, 0.16, round([[0, -0.05], [0, 0.026], [0.018, 0.034], [0.044, 0.026], [0.054, -0.02]], 0.008, at(2, 1, 1)), { cs: at(8, 4, 3), back: false, front: false, e: 0.2 })), 0, Y, 0.405);
  for (const s of [-1, 1]) {
    /* the dials: a cream cup and a turned brass knob */
    const x = s * 0.7, y = 0.52, z = -0.1; h.aim('dark', Cy(0.24, 0.24, 0.1, 40), s * 0.67, y, z, s, 0, 0);
    h.aim('paint', La('rt2', [[0, 0], [0.265, 0], [0.275, 0.02], [0.262, 0.08, 0.02], [0.205, 0.135, 0.02], [0, 0.135]], 56, 0.014), x, y, z, s, 0, 0);
    h.aim('brass', La('rt3', [[0, 0.12], [0.182, 0.12], [0.188, 0.15], [0.18, 0.165], [0.165, 0.17], [0.158, 0.2], [0.14, 0.225, 0.012], [0.11, 0.24], [0.1, 0.228], [0.08, 0.228], [0.072, 0.25], [0.032, 0.262], [0.026, 0.25], [0, 0.25]], 52, 0.005), x, y, z, s, 0, 0);
    if (q === 0) for (let i = 0; i < 4; i++) { const a = -0.24 + i * 0.16, p = [x + s * 0.108, y + Math.sin(a) * 0.234, z + Math.cos(a) * 0.234]; h.add('dark', Bx(0.05, 0.014, 0.018, 0.003), ...p, -a, s * -0.85, 0); }
    /* a brass plate with a switch and a knob, and three cooling slots below it */
    const px = s * 0.708, pz = 0.255; h.aim('brass', memo('rt4', () => panel(0.088, 0.3, 0.042, round([[0, -0.03], [0, 0.012], [0.01, 0.016]], 0.004, at(2, 1, 1)), { cs: at(6, 3, 1), back: false, shape: (a, b, c) => [a, c, -b] })), px, 0.62, pz, s, 0, 0, s * HP);
    if (q < 2) { h.aim('dark', Cy(0.026, 0.028, 0.022, 20, 0.004), px + s * 0.02, 0.69, pz, s, 0, 0); h.aim('metal', La('rt5', [[0, 0], [0.032, 0], [0.032, 0.022], [0.024, 0.032], [0.01, 0.034], [0, 0.03]], 22, 0.004), px + s * 0.012, 0.565, pz, s, 0, 0); }
    if (q < 2) for (let i = 0; i < 3; i++) h.add('dark', Bl(0.03, 0.09, 0.016, 0.007, 0.004), s * 0.704, 0.25, 0.1 + i * 0.045, -0.16, 0, 0);
    if (q < 2) for (const [xx, yy, zz, up, to] of [[0.674, 0.9, 0.2, 0.42, 0], [0.663, 0.9, -0.26, 0.42, -0.12], [0.673, 0.2, -0.26, -0.34, -0.12]]) bolt(h, s * xx, yy, zz, s, up, to, 0.013, 'brass');
  }
  const a = h.node('antenna', -0.4, 1.045, -0.1); a.add('brass', La('fa0', [[0, 0], [0.066, 0], [0.066, 0.035], [0.05, 0.045], [0.05, 0.08], [0.036, 0.09], [0, 0.09]], 24, 0.006)); a.add('metal', Cy(0.014, 0.02, 0.24, 12, 0.002), -0.025, 0.19, 0, 0, 0, 0.2); a.add('metal', Cy(0.032, 0.036, 0.03, 16, 0.004), -0.047, 0.295, 0, 0, 0, 0.2); a.add('accent', Ba(0.088, 28), -0.064, 0.38, 0);
  vent(h, 0, 0.6, -0.545, 0.6, 0.26, 6, Math.PI, 'accent'); if (q < 2) for (const x of [-0.42, 0.42]) for (const y of [0.24, 0.84]) bolt(h, x, y, -0.508, 0, 0, -1, 0.014, 'brass');
};
/* its body: an egg in cream plates, with a small level meter on the chest */
BODIES.retro = (b) => {
  const R = spline([[0.2, -0.54], [0.36, -0.47], [0.5, -0.3], [0.575, -0.06], [0.57, 0.14], [0.49, 0.33], [0.36, 0.45], [0.25, 0.49]]), skin = [], m = at(18, 11, 7); for (let i = 0; i <= m; i++) { const y = -0.535 + (i / m) * 1.02; skin.push([Math.max(0.16, R(y) - 0.03), y, 0]); }
  b.add('dark', memo('rb0', () => lathe([[0, -0.535], ...skin, [0, 0.485]], at(44, 26, 14))));
  const o = { gap: 0.009, r: 0.018, deep: 0.02, fix: false, rows: 6, fill: at(9, 5) }; shells(b, R, -0.1, 0.44, 4, 0, 'paint', o); shells(b, R, -0.485, -0.109, 4, 0, 'paint', { ...o, rows: 4 });
  const on = (dx, dy, lift = 0) => (x, y, z) => { const t = (x + dx) / 0.57, k = R(y + dy) + z + lift; return [Math.sin(t) * k, y + dy, Math.cos(t) * k]; }, set = (key, kind, w, h, r, x, y, up, back = 0) => { b.add(kind, memo(key, () => panel(w, h, r, round([[0, -0.012], [0, up], [0.012, up + 0.004]], 0.005, at(2, 1, 1)), { cs: at(5, 2, 1), sx: at(8, 4, 2), sy: at(8, 4, 2), fill: at(3, 2, 1), back: false, shape: on(x, y), e: 0.16 })), 0, 0, 0, 0, back, 0); };
  const pin = (x, y, r = 0.0125, up = 0) => { const [X, , Z] = on(x, y, up)(0, 0, 0), e = (R(y - 0.02) - R(y + 0.02)) / 0.04; bolt(b, X, y, Z, X, e * 0.5, Z, r, 'brass'); };
  /* the meter: a dark glass with three bars, and two slots beside it */
  set('rb1', 'brass', 0.25, 0.235, 0.045, 0.1, 0.2, 0.008); set('rb2', 'plum', 0.22, 0.205, 0.034, 0.1, 0.2, 0.013);
  for (let i = 0; i < 3; i++) { const h = 0.036 + i * 0.036; set('rb3' + i, 'glow', 0.032, h, 0.003, 0.054 + i * 0.047, 0.148 + h / 2, 0.02); }
  if (q < 2) for (const x of [-0.1, -0.062]) set('rb4' + x, 'dark', 0.018, 0.09, 0.008, x, 0.225, 0.006);
  /* the violet plate over the belly, one more on each flank and the slot under it */
  set('rb5', 'brass', 0.5, 0.232, 0.05, 0.02, -0.155, 0.01); set('rb6', 'accent', 0.474, 0.206, 0.04, 0.02, -0.155, 0.017);
  for (const s of [-1, 1]) set('rb7' + s, 'accent', 0.2, 0.2, 0.04, s * 0.72, -0.2, 0.012);
  if (q < 2) { set('rb8', 'brass', 0.176, 0.07, 0.034, 0.02, -0.345, 0.01); set('rb9', 'dark', 0.142, 0.038, 0.018, 0.02, -0.345, 0.016); }
  for (const [x, y] of [[-0.3, 0.3], [0.36, 0.3], [-0.38, 0.02], [0.38, 0.02], [-0.38, -0.3], [0.38, -0.3], [-0.22, -0.42], [0.24, -0.42]]) pin(x, y);
  b.add('metal', La('fb5', [[0, -0.55], [0.3, -0.55], [0.36, -0.52], [0.36, -0.49], [0, -0.49]], 40, 0.01)); mount(b, 0.62, 0.22, 0.4); if (q < 2) for (const s of [-1, 1]) b.aim('rubber', gaiter(0.16, 0.15, 0.1, 3, 'r'), s * 0.44, 0.22, 0, s, 0, 0);
  pack(b, 0.12, -0.585); neck(b);
};
/* its treads: a cream cover from the back over the top and down the front, and a plate on the inner side */
DRIVES.retro = (d) => {
  DRIVES.treads(d); dye(d, { 1: 3 }); d.list.forEach((i) => { if (i.k === 3) i.k = 2; }); const bend = over();
  for (const t of d.kids) { if (t.name !== 'tread') continue; const s = Math.sign(t.at[0]); t.data.rubber = true; t.list = t.list.filter((i) => i.m[13] < 0.36); for (const i of t.list) if (i.k === 3) i.k = 0;
    t.add('paint', memo('rc0', () => panel(0.5, 1.06, 0.1, round([[0.05, -0.01], [0.012, -0.045], [0, -0.045], [0, 0.03, 0.03], [0.045, 0.058, 0.03], [0.07, 0.06]], 0.012, at(4, 1, 1)), { cs: at(8, 3, 2), sy: at(24, 14, 8), sx: 2, fill: at(3, 2, 1), shape: bend(0.13) })));
    t.add('brass', memo('rc1', () => panel(0.31, 0.29, 0.06, round([[0, 0.03], [0, 0.063], [0.01, 0.066]], 0.005, at(2, 1, 1)), { cs: at(6, 2, 1), sy: at(8, 5, 3), fill: at(3, 2, 1), back: false, shape: bend(0.42) }))); t.add('accent', memo('rc2', () => panel(0.284, 0.264, 0.05, round([[0, 0.04], [0, 0.071], [0.014, 0.076]], 0.006, at(2, 1, 1)), { cs: at(6, 2, 1), sy: at(8, 5, 3), fill: at(3, 2, 1), back: false, shape: bend(0.42), e: 0.16 })));
    t.add('accent', memo('rc3', () => panel(0.22, 0.17, 0.045, round([[0, 0.04], [0, 0.066], [0.014, 0.07]], 0.006, at(2, 1, 1)), { cs: at(5, 2, 1), sy: at(8, 5, 3), fill: at(3, 2, 1), back: false, shape: bend(-0.2), e: 0.16 })));
    for (const x of [-0.19, 0.19]) for (const y of [-0.32, 0.08]) { const p = bend(0.13)(x, y, 0.056), o = bend(0.13)(x, y, 0.156); bolt(t, ...p, o[0] - p[0], o[1] - p[1], o[2] - p[2], 0.0135, 'brass'); }
    if (q < 2) { t.add('paint', Bl(0.05, 0.27, 0.34, 0.07, 0.016), -s * 0.215, 0.0, -0.17); for (const [y, z] of [[0.08, -0.29], [0.08, -0.05], [-0.08, -0.05]]) bolt(t, -s * 0.24, y, z, -s, 0, 0, 0.016, 'brass'); t.aim('dark', Cy(0.036, 0.036, 0.012, 22, 0.004), -s * 0.24, -0.075, -0.28, -s, 0, 0); }
  }
};
/* its arms: turned shells with a plate let into each, and round fingertips */
const pod = (key, prof) => memo(key, () => lathe(round(prof, 0.02, at(3, 1, 1)), at(40, 20, 12)));
const slip = (key, w, h, R, up) => memo(key, () => panel(w, h, 0.034, round([[0, -0.02], [0, up], [0.012, up + 0.004]], 0.005, at(2, 1, 1)), { cs: at(5, 2, 1), sx: at(8, 4, 2), sy: at(8, 4, 2), fill: at(5, 3, 1), e: 0.16, back: false, shape: (x, y, z) => { const k = R(y) + z, t = x / R(0); return [Math.sin(t) * k, y, Math.cos(t) * k]; } }));
ENDS.retro = (e) => {
  e.add('dark', Cy(0.082, 0.086, 0.05, 24), 0, -0.01, 0); e.add('paint', memo('rh0', () => panel(0.25, 0.2, 0.075, round([[0.06, -0.08], [0.025, -0.075], [0, -0.045], [0, 0.045], [0.025, 0.075], [0.06, 0.08]], 0.02, at(3, 1, 1)), { cs: at(8, 3, 1), fill: at(2, 1, 1), e: 0.25, shape: (x, y, z) => [x * (1 + y * 0.9), y, z] })), 0, -0.12, 0);
  for (const z of [-1, 1]) if (q < 2 || z > 0) e.add('accent', Bl(0.145, 0.105, 0.02, 0.03, 0.008), 0, -0.115, z * 0.081);
  const digit = (x, y, turn, k) => { const f = e.node('finger', x, y, 0, {}, [0, 0, turn]); if (q < 2) { f.add('dark', Cy(0.034, 0.034, 0.074, 16, 0.006), 0, -0.018, 0); f.add('rubber', gaiter(0.03, 0.03, 0.03, 2, 'd'), 0, -0.058, 0); }
    f.add('paint', La('rh1', [[0, -0.115], [0.041, -0.115], [0.046, -0.1], [0.044, -0.055], [0.038, -0.045], [0, -0.045]], 22, 0.007, { e: 0.2 }), 0, 0, 0, 0, 0, 0, [1, k, 1]);
    f.add('accent', memo('rh2', () => { const n = at(8, 5, 2), P = [[0, -0.2]]; for (let i = 1; i <= n; i++) { const t = (i / n) * HP; P.push([Math.sin(t) * 0.05, -0.15 - Math.cos(t) * 0.05]); } P.push([0.048, -0.122], [0.04, -0.114], [0, -0.114]); return lathe(P, at(22, 12, 7), { e: 0.1 }); }), 0, 0.115 * (1 - k), 0); };
  for (let i = 0; i < 3; i++) digit((i - 1) * 0.09, -0.2, (i - 1) * 0.3, i === 1 ? 1.08 : 1); digit(0.125, -0.115, 1.05, 0.92);
};
function retroArm(s) {
  const a = arm(s, 'retro'), X = s * 0.06, f = a.kids.find((k) => k.name === 'fore'); a.list.forEach((i) => { if (i.k === 1) i.k = 4; }); a.list = a.list.filter((i) => i.g !== kept.get(q + 'sh1') && i.m[13] !== 0.196);
  const U = spline([[0.09, -0.19], [0.15, -0.13], [0.178, -0.02], [0.165, 0.09], [0.1, 0.165]]), F = spline([[0.1, -0.16], [0.128, -0.12], [0.146, 0], [0.13, 0.1], [0.095, 0.15]]), n = at(12, 7, 4), run = (S, h) => Array.from({ length: n + 1 }, (_, i) => { const y = -h + (2 * h * i) / n; return [S(y), y, 0]; });
  a.add('paint', memo('ra0', () => lathe([[0, -0.19], ...run(U, 0.175), [0, 0.175]], at(44, 22, 12), { e: 0.3 })), X + s * 0.05, -0.05, 0);
  for (const [t, k] of [[0, 0], [s * HP, 1]]) a.add('accent', slip('ra1', 0.17, 0.18, U, 0.006), X + s * 0.05, -0.05, 0, 0, t + s * 0.0 * k, 0); if (q < 2) for (const t of [s * 0.78, s * 2.35]) bolt(a, X + s * 0.05 + Math.sin(t) * 0.158, -0.155, Math.cos(t) * 0.158, Math.sin(t), -0.3, Math.cos(t), 0.0135, 'brass');
  /* the forearm loses its flat panels and gets a turned shell */
  f.list = f.list.filter((i) => i.k !== 0 && i.k !== 1 && !(Math.abs(i.m[14]) > 0.115 && i.m[13] < -0.1 && i.m[13] > -0.3));
  f.add('paint', memo('ra2', () => lathe([[0, -0.16], ...run(F, 0.15), [0, 0.15]], at(44, 22, 12), { e: 0.3 })), 0, -0.21, 0); for (const t of [0, s * HP]) f.add('accent', slip('ra3', 0.14, 0.17, F, 0.006), 0, -0.21, 0, 0, t, 0);
  if (q < 2) for (const t of [s * 0.8, s * 2.4]) bolt(f, Math.sin(t) * 0.134, -0.31, Math.cos(t) * 0.134, Math.sin(t), -0.3, Math.cos(t), 0.0125, 'brass'); return a;
}

/* ---------- finished, and kept: colours never change a shape ---------- */
const parts = new Map();
/* level 0, 1 or 2; key is part and variant. Gives a list of Parts, in the order they are bolted on. */
export function make(key, variant, level, face) {
  const id = [key, variant, level, face].join(); if (parts.has(id)) return parts.get(id); q = level; care(level); const p = new Part(''); let out;
  if (key === 'head') { p.up = 1.86; HEADS[variant](p, face); out = [p]; } else if (key === 'body') { p.up = 1.3; BODIES[variant](p); out = [p]; } else if (key === 'drive') { DRIVES[variant](p); out = [p]; }
  else if (key === 'arms') out = [-1, 1].map((s) => (variant === 'frog' ? frogArm(s) : variant === 'retro' ? retroArm(s) : arm(s, variant))); else { const h = new Part('', 0, 0, 0, 1.86); p.up = 1.3; ADDONS[variant](p, h); out = [p, h]; }
  parts.set(id, out); return out;
}
/* the screen of each head: width, height, where it sits and how far its glass bulges */
export const SCREEN = { tube: [0.86, 0.6, 0.48, 0.412, 0.05], dome: [0.78, 0.5, 0.5, 0.545, 0.045], visor: [0.86, 0.3, 0.54, 0.478, 0.035], bucket: [0.64, 0.4, 0.5, 0.55, 0.035], retro: [1.05, 0.69, 0.54, 0.397, 0.055] };
/* where the maker's plate sits on the back of each body: height and depth */
export const PLATE = { barrel: [0.012, -0.6465], crate: [0.092, -0.5015], capsule: [0.012, -0.4915], frog: [0.012, -0.5915], retro: [0.012, -0.6465] };
