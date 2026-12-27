/* The paper map: the whole island painted once from the same numbers as the ground, then shown round and turning in
   the corner, or whole and still when it is opened. */
import * as map from './map.js';
const S = 400, pic = document.createElement('canvas'); let ready = null;
const TONE = { sand: [240, 217, 166], grass: [168, 196, 112], leaves: [112, 156, 84], rock: [178, 170, 154], water: [120, 184, 214], paving: [226, 220, 206], asphalt: [168, 196, 112], dirt: [168, 196, 112] };
/* the opened map leaves out most of the open sea */
const WIDE = 1120;
export const toMap = (x, z, size) => [(x / WIDE + 0.5) * size, (z / WIDE + 0.5) * size];
const line = (g, r, k) => { g.beginPath(); r.points.forEach(([x, z], i) => { const X = (x + map.HALF) * k, Y = (z + map.HALF) * k; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); if (r.closed) g.closePath(); };
/* painted a few rows at a time so that the page stays awake */
export function paintMap() {
  return ready ||= (async () => {
    const base = document.createElement('canvas'); base.width = base.height = S; const b = base.getContext('2d'), im = b.createImageData(S, S), d = im.data, q = map.SIZE / S; let t = performance.now();
    for (let j = 0, k = 0; j < S; j++) { for (let i = 0; i < S; i++, k += 4) { const x = (i + 0.5) * q - map.HALF, z = (j + 0.5) * q - map.HALF, h = map.heightAt(x, z), deep = map.waterAt(x, z) - h; let c; if (deep > 0) { const s = Math.min(1, deep / 9); c = [150 - 46 * s, 206 - 40 * s, 226 - 22 * s]; } else { let s = map.surfaceAt(x, z); if (s === 'dirt' || s === 'asphalt') s = map.desertAt(x, z) > 0.5 || h < 3.4 ? 'sand' : map.forestAt(x, z) > 0.55 ? 'leaves' : 'grass'; const l = Math.max(0.72, Math.min(1.2, 1 + (map.heightAt(x - 2.5, z - 2.5) - map.heightAt(x + 2.5, z + 2.5)) * -0.055)); c = TONE[s].map((v) => v * l); } d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; } if (performance.now() - t > 14) { await new Promise((r) => setTimeout(r, 0)); t = performance.now(); } }
    b.putImageData(im, 0, 0); const N = 1200, k = N / map.SIZE; pic.width = pic.height = N; const g = pic.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(base, 0, 0, N, N); g.lineJoin = g.lineCap = 'round';
    for (const r of [...map.ROADS].reverse()) { line(g, r, k); g.strokeStyle = r.kind === 'dirt' ? '#a07b4b' : '#6b655b'; g.lineWidth = r.kind === 'dirt' ? 7 : 12; g.stroke(); } for (const r of [...map.ROADS].reverse()) { line(g, r, k); g.strokeStyle = r.kind === 'dirt' ? '#f3e2bd' : '#fffdf8'; g.lineWidth = r.kind === 'dirt' ? 4 : 7.5; g.stroke(); }
    return pic;
  })();
}
const sea = '#68a6c8';
function dot(g, x, y, r, fill, edge = '#fff') { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = Math.max(1, r * 0.4); g.strokeStyle = edge; g.stroke(); }
export function drawArrow(g, x, y, a, r) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -r * 1.25); g.lineTo(r * 0.85, r); g.lineTo(0, r * 0.55); g.lineTo(-r * 0.85, r); g.closePath(); g.fillStyle = '#17140f'; g.strokeStyle = '#fff'; g.lineWidth = r * 0.38; g.lineJoin = 'round'; g.stroke(); g.fill(); g.restore(); }
/* marks: [{x, z, kind}] kinds: gear, start, gate, next, post, local, mate (with name and bot) */
const MARK = { gear: ['#f0a62c', 3.4], start: ['#0f8d79', 4.2], gate: ['#ffffff', 2.6, '#9a5b00'], next: ['#e2703f', 5], post: ['#8d6239', 3], local: ['#3f6fb5', 2.8], mate: ['#cf3a2b', 3.6], comp: ['#7a7265', 3], me: ['#17140f', 4] }, markOf = (m) => MARK[m.bot ? 'comp' : m.kind];
export function drawRound(c, x, z, yaw, ry, marks, reach = 135) {
  const w = c.width, g = c.getContext('2d'), k = w / 2 / reach, dpr = w / 104; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = sea; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); g.rotate(yaw - Math.PI); const s = (map.SIZE / pic.width) * k; if (pic.width > 300) g.drawImage(pic, -(x + map.HALF) * k, -(z + map.HALF) * k, pic.width * s, pic.height * s);
  g.setTransform(1, 0, 0, 1, 0, 0); const a = yaw - Math.PI, ca = Math.cos(a), sa = Math.sin(a), R = w / 2 - 7 * dpr;
  for (const m of marks) { let dx = (m.x - x) * k, dz = (m.z - z) * k, X = dx * ca - dz * sa, Y = dx * sa + dz * ca; const l = Math.hypot(X, Y); if (l > R) { if (m.kind !== 'next') continue; X *= R / l; Y *= R / l; } const q = markOf(m); dot(g, w / 2 + X, w / 2 + Y, q[1] * dpr, q[0], q[2]); }
  const r = w / 2 - 9 * dpr, X = w / 2 + Math.sin(a) * r, Y = w / 2 - Math.cos(a) * r; g.fillStyle = '#fff'; g.beginPath(); g.arc(X, Y, 7 * dpr, 0, 7); g.fill(); g.fillStyle = '#b5451a'; g.font = `700 ${10 * dpr}px Hanken, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', X, Y + dpr * 0.5);
  drawArrow(g, w / 2, w / 2, yaw - ry, 7.5 * dpr);
}
export function drawWhole(c, x, z, ry, marks, course) {
  const w = c.width, g = c.getContext('2d'), k = w / WIDE, dpr = w / 380, o = w / 2 - map.HALF * k, big = map.SIZE * k; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = sea; g.fillRect(0, 0, w, w); if (pic.width > 300) g.drawImage(pic, o, o, big, big);
  if (course) { g.beginPath(); course.gates.forEach((p, i) => { const [X, Y] = toMap(p.x, p.z, w); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.setLineDash([5 * dpr, 4 * dpr]); g.strokeStyle = '#e2703f'; g.lineWidth = 2.4 * dpr; g.stroke(); g.setLineDash([]); }
  for (const m of marks) { const q = markOf(m), [X, Y] = toMap(m.x, m.z, w); dot(g, X, Y, q[1] * dpr, q[0], q[2]); }
  drawMates(g, marks, w, dpr);
  drawArrow(g, ...toMap(x, z, w), Math.PI - ry, 8 * dpr);
}
/* the others alone, on a clear canvas that lies over the names of the places */
export function drawOver(c, x, z, ry, marks) { const w = c.width, g = c.getContext('2d'), dpr = w / 380; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, w); for (const m of marks) { const q = markOf(m), [X, Y] = toMap(m.x, m.z, w); dot(g, X, Y, q[1] * dpr, q[0], q[2]); } drawMates(g, marks, w, dpr); drawArrow(g, ...toMap(x, z, w), Math.PI - ry, 8 * dpr); }
/* names beside the robots of others, on the side that has room */
function drawMates(g, marks, w, dpr) {
  g.font = `700 ${11.5 * dpr}px Hanken, system-ui, sans-serif`; g.textBaseline = 'middle'; g.lineJoin = 'round'; for (const m of marks) if (m.name) { const [X, Y] = toMap(m.x, m.z, w), l = X > w * 0.62; g.textAlign = l ? 'right' : 'left'; const T = X + (l ? -7 : 7) * dpr; g.strokeStyle = 'rgba(251,248,240,.92)'; g.lineWidth = 3.4 * dpr; g.strokeText(m.name, T, Y); g.fillStyle = '#17140f'; g.fillText(m.name, T, Y); } g.textAlign = 'left';
}
