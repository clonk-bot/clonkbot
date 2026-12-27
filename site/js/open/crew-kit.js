/* What the locals carry and work with: crates, logs, a watering can, a broom, a rod, a clipboard, parcels. All of it is
   one material with one small picture made from scans (ambientCG, CC0): boards, card, bark, chipped paint, straw,
   wicker, steel and paper. Each thing is one mesh, so it costs one draw. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const BASE = new URL('../../assets/land/', import.meta.url).href, WOOD = 0, CARD = 1, BARK = 2, PAINT = 3, STRAW = 4, STEEL = 6, PAPER = 7;
let mat = null, users = 0;
const picture = (file, colour) => { const t = new THREE.TextureLoader().load(BASE + file); t.flipY = false; t.anisotropy = 4; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t; };
export function kitMaterial() { users++; if (!mat) { const r = picture('crew-r.webp'); mat = new THREE.MeshStandardMaterial({ map: picture('crew.webp', true), roughnessMap: r, metalnessMap: r, roughness: 1, metalness: 1, vertexColors: true }); mat.shadowSide = THREE.DoubleSide; } return mat; }
export function freeKit() { if (--users > 0 || !mat) return; mat.map.dispose(); mat.roughnessMap.dispose(); mat.dispose(); mat = null; for (const g of Object.values(made)) g.dispose(); for (const k in made) delete made[k]; }

let seed = 9; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(1, 1, 1);
/* a shape cut from one square of the picture: part is how much of it one side of the shape uses */
function cut(g, cell, tone = '#ffffff', part = 1, turn = false) {
  g = g.index ? g.toNonIndexed() : g; const u = g.attributes.uv, n = u.count, c = new THREE.Color(tone), a = new Float32Array(n * 3), k = 0.94 * part, ox = rnd() * (0.94 - k), oy = rnd() * (0.94 - k), shade = 0.9 + rnd() * 0.2;
  for (let i = 0; i < n; i++) { let x = Math.min(1, Math.max(0, u.getX(i))), y = Math.min(1, Math.max(0, u.getY(i))); if (turn) [x, y] = [y, x]; u.setXY(i, ((cell % 4) + 0.03 + ox + x * k) / 4, (Math.floor(cell / 4) + 0.03 + oy + y * k) / 2); a[i * 3] = c.r * shade; a[i * 3 + 1] = c.g * shade; a[i * 3 + 2] = c.b * shade; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(m4.compose(p4.set(x, y, z), q4.setFromEuler(e4.set(rx, ry, rz)), s4));
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), tube = (r0, r1, l, n = 12, open = false) => new THREE.CylinderGeometry(r0, r1, l, n, 1, open), pipe = (pts, r, n = 14, k = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, k), lathe = (pts, n = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
const made = {}, once = (k, f) => (made[k] ??= f());

/* a slatted crate, 0.6 metres, in metres, standing round its own middle */
export const crate = () => once('crate', () => {
  const S = 0.6, h = S / 2, out = [], N = '#ffffff', D = '#d9c7ad'; const face = (f) => { for (let i = 0; i < 4; i++) out.push(f(cut(box(S - 0.03, S / 4 - 0.012, 0.018), WOOD, i % 2 ? N : D, 0.55).translate(0, -h + S / 8 + i * S / 4, h - 0.018))); for (const s of [-1, 1]) { out.push(f(cut(box(0.075, S, 0.022), WOOD, '#e6d2b4', 0.5, true).translate(s * (h - 0.04), 0, h))); for (const y of [-0.22, -0.075, 0.075, 0.22]) out.push(f(cut(new THREE.CircleGeometry(0.008, 6), STEEL, '#777777', 0.1).translate(s * (h - 0.04), y, h + 0.012))); } };
  face((g) => g); face((g) => g.rotateY(Math.PI / 2)); face((g) => g.rotateY(Math.PI)); face((g) => g.rotateY(-Math.PI / 2)); for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) out.push(cut(box(S, 0.018, S / 4 - 0.01), WOOD, i % 2 ? '#efe0c8' : N, 0.55).translate(0, s * (h - 0.004), -h + S / 8 + i * S / 4)); } out.push(cut(box(S - 0.06, S - 0.06, S - 0.06), WOOD, '#4a3a28', 0.4)); for (const s of [-1, 1]) out.push(cut(box(0.17, 0.04, 0.03), PAINT, '#3b4a52', 0.3).translate(0, 0.075, s * (h + 0.018)));
  return mergeGeometries(out);
});
/* a cut branch with pale ends */
export const log = () => once('log', () => { const g = tube(0.125, 0.14, 1.15, 14, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.06 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); const out = [cut(g, BARK, '#ffffff', 1)]; for (const s of [-1, 1]) out.push(cut(new THREE.CircleGeometry(s > 0 ? 0.122 : 0.137, 14), WOOD, '#fff2d8', 0.35).rotateX(s > 0 ? -Math.PI / 2 : Math.PI / 2).translate(0, s * 0.575, 0)); out.push(cut(at(tube(0.035, 0.045, 0.12, 8), 0.14, 0.2, 0.03, 0, 0, -1.1), BARK, '#e8dcc8', 0.3)); return mergeGeometries(out).rotateZ(Math.PI / 2); });

/* the things below hang on a robot and are measured in its own units (1 is 0.73 metres) */
const TOOLS = {
  /* in the right hand; the spout points forward */
  can() { const T = '#5f8f7b', out = [cut(lathe([[0.001, -0.2], [0.17, -0.2], [0.185, -0.17], [0.175, 0.1], [0.15, 0.13], [0.12, 0.13]], 22), PAINT, T, 0.9), cut(tube(0.12, 0.12, 0.004, 18), STEEL, '#39535a', 0.3).translate(0, 0.1, 0)]; for (const y of [-0.17, 0.09]) out.push(cut(at(new THREE.TorusGeometry(0.178, 0.009, 6, 24), 0, y, 0, Math.PI / 2), STEEL, '#c8ced0', 0.4)); out.push(cut(pipe([[0, -0.13, 0.14], [0, -0.03, 0.27], [0, 0.13, 0.42]], 0.026, 10), PAINT, T, 0.5), cut(at(tube(0.075, 0.03, 0.07, 16), 0, 0.155, 0.445, 0.85), STEEL, '#d6dadb', 0.4), cut(pipe([[0, 0.1, 0.13], [0, 0.26, 0.09], [0, 0.29, -0.06], [0, 0.17, -0.17], [0, -0.06, -0.18]], 0.016, 18), STEEL, '#cfd4d5', 0.6)); return mergeGeometries(out).translate(0, -0.42, 0.02); },
  /* held across the chest; it swings with the body */
  broom() { const out = [cut(tube(0.022, 0.025, 1.62, 10).translate(0, -0.19, 0), WOOD, '#f3dfbd', 0.9, true), cut(box(0.56, 0.075, 0.12), WOOD, '#caa77a', 0.6).translate(0, -1.02, 0), cut(at(new THREE.TorusGeometry(0.03, 0.012, 6, 14), 0, -0.96, 0, Math.PI / 2), STEEL, '#c9cdcf', 0.3)]; for (let i = 0; i < 16; i++) for (const s of [-1, 1]) out.push(cut(at(box(0.03, 0.2, 0.05), -0.26 + i * 0.0347, -1.14, s * 0.028, s * -0.12, 0, (i - 7.5) * 0.02), STRAW, i % 3 ? '#ffffff' : '#d8c296', 0.35)); return at(mergeGeometries(out), 0.315, -0.2, 0.6, -0.3, 0, -0.1); },
  /* an open-ended spanner, held by its shaft */
  spanner() { const out = [cut(box(0.035, 0.42, 0.06), STEEL, '#e4e7e8', 0.5), cut(at(new THREE.TorusGeometry(0.055, 0.02, 8, 16), 0, -0.24, 0, 0, Math.PI / 2, 0), STEEL, '#e4e7e8', 0.3)]; for (const s of [-1, 1]) out.push(cut(at(box(0.036, 0.13, 0.034), 0, 0.26, s * 0.043, s * 0.25, 0, 0), STEEL, '#e4e7e8', 0.3)); return at(mergeGeometries(out), 0, -0.2, 0.14, 1.35, 0, 0); },
  /* a clipboard in the left hand */
  pad() { const out = [cut(box(0.34, 0.014, 0.44), WOOD, '#a8794a', 0.6), cut(box(0.29, 0.008, 0.37), PAPER, '#fffdf6', 0.8).translate(0, 0.012, 0.015), cut(box(0.13, 0.026, 0.045), STEEL, '#d5d9da', 0.3).translate(0, 0.022, -0.195)]; for (let i = 0; i < 9; i++) out.push(cut(box(0.1 + rnd() * 0.12, 0.002, 0.006), PAINT, '#3c4148', 0.1).translate(-0.02, 0.018, -0.13 + i * 0.035)); return at(mergeGeometries(out), 0.05, -0.2, 0.1, 1.15, 0, 0); },
  /* a rod in the right hand, its line down to the water */
  rod() { const tip = [0, 1.45, 2.75], out = [cut(pipe([[0, -0.32, -0.42], [0, 0, 0], [0, 0.8, 1.2], tip], 0.016, 22, 6), PAINT, '#2f3b34', 0.9), cut(at(tube(0.03, 0.033, 0.36, 10), 0, -0.19, -0.25, 0.92), WOOD, '#8a6844', 0.5), cut(at(tube(0.065, 0.065, 0.06, 16), 0, -0.02, 0.08, 0, 0, Math.PI / 2), STEEL, '#dfe3e4', 0.4), cut(pipe([tip, [0, 0.2, 2.9], [0, -1.9, 2.95]], 0.0035, 8, 4), PAPER, '#ffffff', 0.2), cut(new THREE.SphereGeometry(0.045, 12, 10), PAINT, '#d8452e', 0.4).translate(0, -1.85, 2.95)]; return mergeGeometries(out).translate(0, -0.14, 0.02); },
  /* two parcels, held in front */
  parcel() { const out = [cut(box(0.62, 0.36, 0.44), CARD, '#ffffff', 0.9), cut(box(0.075, 0.364, 0.444), PAPER, '#c39a63', 0.5), cut(box(0.17, 0.003, 0.11), PAPER, '#fffdf6', 0.4).translate(0.17, 0.182, 0.06), cut(box(0.4, 0.2, 0.3), CARD, '#e9d3b4', 0.6).translate(-0.05, 0.281, -0.02), cut(box(0.404, 0.204, 0.05), PAPER, '#c39a63', 0.4).translate(-0.05, 0.281, -0.02)]; for (const s of [-1, 1]) out.push(cut(box(0.09, 0.002, 0.004), PAINT, '#333333', 0.1).translate(0.16, 0.185, 0.03 + s * 0.02)); return mergeGeometries(out).translate(0, -0.12, 0.76); },
};
export const tool = (name) => once(name, TOOLS[name]);

/* the soft dark under each of them: one quad per robot, all in one draw */
export function shades(n) {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: 'varying vec2 v; varying float a; void main() { v = uv * 2.0 - 1.0; vec4 p = viewMatrix * instanceMatrix * vec4(position, 1.0); a = 1.0 - smoothstep(60.0, 150.0, -p.z); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec2 v; varying float a; void main() { vec2 q = v * v; float d = sqrt(sqrt(q.x * q.x + q.y * q.y)); gl_FragColor = vec4(0.05, 0.04, 0.03, a * 0.62 * (1.0 - smoothstep(0.25, 1.0, d))); }' });
  const q = new THREE.InstancedMesh(g, m, n); q.frustumCulled = false; q.renderOrder = 2; q.count = 0; return q;
}
