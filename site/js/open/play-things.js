/* The things of the game that stand on the island: robots ready for the road, start arches, gates, gears, bolts,
   signposts and the dust they all raise. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildRobot } from '../robot.js';
import * as map from './map.js';
export const SCALE = 1.9 / 2.6;
const AMBER = '#f2b648', WHITE = '#fbf8f0', INK = '#17140f', still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0), NIL = new THREE.Matrix4().makeScale(0, 0, 0);

/* paints a whole geometry one colour, so that several can share one material */
function tint(g, colour) { g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(colour), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; }
const coloured = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, ...o });

/* ---------- a robot with its fixed pieces welded together, so a phone draws a third of the parts ---------- */
const MOVES = new Set(['flame', 'screen', 'eye']);
export function roadRobot(recipe, small = false) {
  const bot = buildRobot(recipe, { detail: 'mid' }), made = [], groups = []; bot.root.traverse((o) => { if (!o.isMesh) groups.push(o); });
  for (const g of groups) {
    const by = new Map(); for (const c of g.children) if (c.isMesh && !c.isInstancedMesh && !c.children.length && !MOVES.has(c.name) && !Array.isArray(c.material)) { if (!by.has(c.material)) by.set(c.material, []); by.get(c.material).push(c); }
    for (const [mat, list] of by) { if (list.length < 2) continue;
      const parts = list.map((c) => { c.updateMatrix(); let q = c.geometry; q = q.index ? q.toNonIndexed() : q.clone(); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') q.deleteAttribute(k); if (!q.attributes.uv) q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2)); q.applyMatrix4(c.matrix); if (c.matrix.determinant() < 0) flip(q); return q; });
      const one = mergeGeometries(parts); parts.forEach((q) => q.dispose()); if (!one) continue; const m = new THREE.Mesh(one, mat); m.castShadow = list.some((c) => c.castShadow); m.receiveShadow = true; g.remove(...list); g.add(m); made.push(one); }
  }
  /* wheels inside a tread, and fingers on a phone, throw no shadow that anyone could see */
  bot.root.traverse((o) => { if (o.isMesh && (o.parent.name === 'wheel' && o.parent.parent?.name === 'tread' || small && o.parent.name === 'finger')) o.castShadow = false; });
  /* one plain shape per moving part throws the shadow for all its colours; it is drawn in the shadow pass only */
  const plain = new THREE.MeshBasicMaterial({ shadowSide: THREE.DoubleSide }), one = new THREE.Matrix4(); for (const g of groups) {
    const list = g.children.filter((c) => c.isMesh && !c.isInstancedMesh && c.castShadow && !c.children.length && !MOVES.has(c.name)); if (list.length < 2) continue;
    const parts = list.map((c) => { c.updateMatrix(); const q = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(), p = new THREE.BufferGeometry(); p.setAttribute('position', q.attributes.position); p.applyMatrix4(c.matrix); if (c.matrix.determinant() < 0) flip(p); c.castShadow = false; return p; }), m = new THREE.InstancedMesh(mergeGeometries(parts), plain, 1); m.setMatrixAt(0, one); m.count = 0; m.castShadow = true; m.frustumCulled = false; m.onBeforeShadow = () => { m.count = 1; }; m.onAfterShadow = () => { m.count = 0; }; g.add(m); made.push(m.geometry);
  }
  bot.root.traverse((o) => { if (o.isMesh && o.castShadow) for (const m of [o.material].flat()) m.shadowSide = THREE.DoubleSide; }); /* its near side throws the shadow too, so the shadow starts where it touches the ground */
  const holder = new THREE.Group(), tilt = new THREE.Group(); holder.add(tilt); tilt.add(bot.root); bot.root.scale.setScalar(SCALE);
  return { ...bot, holder, tilt, dispose() { made.forEach((g) => g.dispose()); bot.dispose(); } };
}
function flip(q) { for (const k of Object.keys(q.attributes)) { const a = q.attributes[k], n = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let j = 0; j < n; j++) { const v = a.array[i * n + j]; a.array[i * n + j] = a.array[(i + 2) * n + j]; a.array[(i + 2) * n + j] = v; } } }

/* a pale robot you can see through: its nearest surface only, never its insides */
export function ghostRobot(recipe) {
  const bot = roadRobot(recipe), pale = new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: '#dfeaf2', emissiveIntensity: 0.35, roughness: 0.6, transparent: true, opacity: 0.42, depthWrite: false }), mask = new THREE.MeshBasicMaterial({ colorWrite: false }), list = [];
  bot.root.traverse((o) => { if (o.isMesh) list.push(o); });
  for (const o of list) { o.castShadow = o.receiveShadow = false; o.renderOrder = 21; if (o.isInstancedMesh) { o.visible = false; continue; } o.material = pale; const c = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, mask) : new THREE.Mesh(o.geometry, mask); if (o.isSkinnedMesh) c.bind(o.skeleton, o.bindMatrix); c.frustumCulled = o.frustumCulled; c.renderOrder = 20; o.add(c); }
  bot.holder.visible = false; return { ...bot, dispose() { bot.dispose(); pale.dispose(); mask.dispose(); } };
}

/* ---------- words on cloth and wood ---------- */
export function board(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function fit(g, text, max, size, weight = 700) { do g.font = `${weight} ${size}px Hanken, system-ui, sans-serif`; while (g.measureText(text).width > max && (size -= 2) > 10); }

/* ---------- start arches ---------- */
export function startArch(course) {
  const g = course.gates[0], half = course.half, group = new THREE.Group(), top = 5.7, pts = [];
  const hL = map.heightAt(g.x + Math.cos(g.ry) * half, g.z - Math.sin(g.ry) * half), hR = map.heightAt(g.x - Math.cos(g.ry) * half, g.z + Math.sin(g.ry) * half), y = Math.max(hL, hR, map.heightAt(g.x, g.z));
  pts.push([-half, Math.min(hL, hR) - y - 0.6]); pts.push([-half, 1.4]); for (let i = 0; i <= 14; i++) { const a = Math.PI * (1 - i / 14); pts.push([Math.cos(a) * half, 2.6 + Math.sin(a) * (top - 2.6)]); } pts.push([half, 1.4]); pts.push([half, Math.min(hL, hR) - y - 0.6]);
  const curve = new THREE.CatmullRomCurve3(pts.map(([a, b]) => new THREE.Vector3(a, b, 0)), false, 'centripetal'), tube = new THREE.TubeGeometry(curve, 96, 0.4, 18).toNonIndexed(), n = tube.attributes.position.count, uv = tube.attributes.uv, col = new Float32Array(n * 3), A = new THREE.Color(AMBER), W = new THREE.Color(WHITE);
  for (let i = 0; i < n; i += 6) { const u = (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3, c = Math.floor(u * 24) % 4 === 1 ? W : A; for (let j = 0; j < 6 && i + j < n; j++) col.set([c.r, c.g, c.b], (i + j) * 3); }
  tube.setAttribute('color', new THREE.BufferAttribute(col, 3)); const arch = new THREE.Mesh(tube, coloured({ roughness: 0.42 })); arch.castShadow = arch.receiveShadow = true; group.add(arch);
  const w = Math.min(6.4, half * 1.15), h = w * 0.21, tex = board(1024, 215, (q, W0, H0) => { q.fillStyle = WHITE; q.fillRect(0, 0, W0, H0); q.fillStyle = AMBER; q.fillRect(0, 0, W0, 12); q.fillRect(0, H0 - 12, W0, 12); for (const x of [30, W0 - 30 - 88]) for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) { q.fillStyle = (i + j) % 2 ? INK : WHITE; q.fillRect(x + i * 22, 30 + j * 22, 22, 22); } q.fillStyle = INK; q.textAlign = 'center'; q.textBaseline = 'middle'; fit(q, course.name, 720, 128); q.fillText(course.name, W0 / 2, H0 / 2 + 6); });
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }), side = new THREE.MeshStandardMaterial({ color: WHITE, roughness: 0.8 }), sign = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.1), [side, side, side, side, face, face]); sign.position.y = top - 0.55 - h / 2; sign.castShadow = true; group.add(sign);
  group.position.set(g.x, y, g.z); group.rotation.y = g.ry + Math.PI; return group;
}
export const archFeet = (course) => { const g = course.gates[0]; return [-1, 1].map((s) => ({ x: g.x + Math.cos(g.ry) * course.half * s, z: g.z - Math.sin(g.ry) * course.half * s, r: 0.45, top: 99 })); };

/* ---------- gates of a course: striped poles with bunting, and a balloon over the next one ---------- */
const POLE = 4.7;
let poleGeo, balloonGeo;
export function gateSet(course) {
  poleGeo ||= mergeGeometries([...Array(7)].map((_, i) => tint(new THREE.CylinderGeometry(0.11, 0.11, POLE / 6, 14).translate(0, (i - 0.5) * POLE / 6, 0), i % 2 ? WHITE : '#e8942a')).concat(tint(new THREE.SphereGeometry(0.19, 16, 12).translate(0, POLE + 0.06, 0), AMBER)));
  const list = course.gates.slice(1), n = list.length, group = new THREE.Group(), half = course.half, poles = new THREE.InstancedMesh(poleGeo, coloured(), n * 2), tri = [], COL = ['#e8942a', '#fbf8f0', '#3f78d8', '#cf3a2b', '#fbf8f0', '#2f9c7f'];
  const wide = half * 2, count = Math.round(wide / 0.62); for (let i = 0; i < count; i++) { const a = -half + (i + 0.5) * wide / count, k = a / half, y = -0.55 * (1 - k * k), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([a - 0.24, y, 0, a, y - 0.52, 0.03, a + 0.24, y, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(6, 2)); g.computeVertexNormals(); tri.push(tint(g, COL[i % COL.length])); }
  const bunting = new THREE.InstancedMesh(mergeGeometries(tri), coloured({ side: THREE.DoubleSide, roughness: 0.8 }), n), spots = [];
  list.forEach((g, i) => { const c = Math.cos(g.ry), s = -Math.sin(g.ry), a = [g.x - c * half, g.z - s * half], b = [g.x + c * half, g.z + s * half], ya = map.heightAt(...a), yb = map.heightAt(...b); spots.push({ g, a, b, ya, yb, bare: course.lap && i === n - 1 }); });
  poles.castShadow = bunting.castShadow = true; poles.frustumCulled = bunting.frustumCulled = false; group.add(poles, bunting);
  balloonGeo ||= (() => { const b = new THREE.SphereGeometry(1.25, 32, 24), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0) { const k = 1 + y * 0.16; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); p.setY(i, y * 1.22); } } b.computeVertexNormals(); return mergeGeometries([tint(b, '#f0a62c'), tint(new THREE.ConeGeometry(0.16, 0.24, 12).translate(0, -1.6, 0), '#d98d18')]); })();
  const balloon = new THREE.Group(), ball = new THREE.Mesh(balloonGeo, coloured({ roughness: 0.28 })), string = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 5).translate(0, -0.5, 0), new THREE.MeshStandardMaterial({ color: '#6e675b' })); ball.castShadow = true; balloon.add(ball, string); group.add(balloon);
  let shown = -1;
  function next(i) { /* i counts course.gates, so 1 is the first to pass */
    if (i === shown) return; shown = i;
    spots.forEach((q, k) => { const on = k + 1 >= i && !q.bare; for (const [j, p, y] of [[0, q.a, q.ya], [1, q.b, q.yb]]) poles.setMatrixAt(k * 2 + j, on ? _m.makeTranslation(p[0], y, p[1]) : NIL);
      bunting.setMatrixAt(k, on ? _m.compose(_p.set(q.g.x, (q.ya + q.yb) / 2 + POLE - 0.1, q.g.z), _q.setFromEuler(_e.set(0, q.g.ry, Math.atan2(q.yb - q.ya, half * 2), 'YXZ')), _s.set(1, 1, 1)) : NIL); });
    poles.instanceMatrix.needsUpdate = bunting.instanceMatrix.needsUpdate = true; const q = spots[i - 1]; balloon.visible = !!q; if (q) balloon.position.set(q.g.x, (q.ya + q.yb) / 2 + POLE - 0.6, q.g.z);
  }
  function update(t) { const k = still ? 0 : 1, sway = Math.sin(t * 0.9) * 0.05 * k, h = 6 + Math.sin(t * 1.3) * 0.12 * k; ball.position.set(Math.sin(sway) * h, Math.cos(sway) * h, 0); string.scale.y = h - 1.6; string.position.copy(ball.position).multiplyScalar((h - 1.6) / h); string.rotation.z = -sway; }
  next(1); return { group, next, update, dispose() { poles.dispose(); bunting.geometry.dispose(); bunting.dispose(); poles.material.dispose(); bunting.material.dispose(); ball.material.dispose(); string.geometry.dispose(); string.material.dispose(); } };
}

/* ---------- golden gears ---------- */
export function gearSet(spots) {
  const S = new THREE.Shape(), n = 9; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, w = 6.2832 / n; for (const [k, r] of [[0, 0.5], [0.2, 0.52], [0.3, 0.72], [0.66, 0.72], [0.76, 0.52]]) { const q = a + k * w; if (!i && !k) S.moveTo(Math.cos(q) * r, Math.sin(q) * r); else S.lineTo(Math.cos(q) * r, Math.sin(q) * r); } } S.closePath(); const hole = new THREE.Path(); hole.absarc(0, 0, 0.2, 0, 6.2832, true); S.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(S, { depth: 0.16, bevelEnabled: true, bevelSize: 0.045, bevelThickness: 0.045, bevelSegments: 3, curveSegments: 20 }).translate(0, 0, -0.08), mat = new THREE.MeshStandardMaterial({ color: '#f0b23c', metalness: 0.85, roughness: 0.3, emissive: '#6a3f00', emissiveIntensity: 0.28 });
  const group = new THREE.Group(), list = spots.map((s) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.position.set(s.x, map.heightAt(s.x, s.z) + 1.15, s.z); m.userData.y = m.position.y; m.visible = false; group.add(m); return { ...s, m, got: false, fly: 0 }; });
  return { group, list, update(t, dt, x, z) { for (const g of list) { if (g.fly > 0) { g.fly -= dt * 1.5; g.m.visible = g.fly > 0; g.m.position.y += dt * 4; g.m.rotation.y += dt * 16; g.m.scale.setScalar(Math.max(0.01, g.fly)); continue; } const d = Math.hypot(g.x - x, g.z - z); g.m.visible = !g.got && d < 260; if (!g.m.visible) continue; g.m.scale.setScalar(1.15); g.m.rotation.y = t * 1.4 + g.id; g.m.position.y = g.m.userData.y + (still ? 0 : Math.sin(t * 2 + g.id) * 0.12); } } };
}

/* ---------- loose bolts ---------- */
export function boltSet(spots) {
  const geo = mergeGeometries([new THREE.CylinderGeometry(0.215, 0.24, 0.03, 6).translate(0, 0.325, 0), new THREE.CylinderGeometry(0.24, 0.24, 0.13, 6).translate(0, 0.245, 0), new THREE.CylinderGeometry(0.27, 0.27, 0.03, 20).translate(0, 0.165, 0), new THREE.CylinderGeometry(0.105, 0.105, 0.5, 12).translate(0, -0.08, 0), ...[...Array(8)].map((_, i) => new THREE.CylinderGeometry(0.105, 0.13, 0.024, 12, 1, true).translate(0, -0.318 + i * 0.048, 0)), ...[...Array(8)].map((_, i) => new THREE.CylinderGeometry(0.13, 0.105, 0.024, 12, 1, true).translate(0, -0.294 + i * 0.048, 0))].map((g) => { g = g.toNonIndexed(); return g; }));
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#dda94e', metalness: 0.88, roughness: 0.36, emissive: '#4a2c00', emissiveIntensity: 0.22 }), 48); mesh.frustumCulled = false; mesh.castShadow = true; mesh.count = 0; for (const b of spots) b.y = map.heightAt(b.x, b.z) + 0.75;
  return { mesh, update(t, now, x, z, eye) { let n = 0; for (const b of spots) { if (b.back > now || n >= 48 || Math.abs(b.x - eye.x) < 2.4 && Math.abs(b.z - eye.z) < 2.4 && Math.abs(b.y - eye.y) < 3) continue; const dx = b.x - x, dz = b.z - z; if (dx * dx + dz * dz > 14400) continue; const k = Math.min(1, (now - b.back) * 2); mesh.setMatrixAt(n++, _m.compose(_p.set(b.x, b.y + (still ? 0 : Math.sin(t * 2.4 + b.x) * 0.08), b.z), _q.setFromEuler(_e.set(0.35, t * 2 + b.z, 0)), _s.setScalar(b.back ? k : 1))); } mesh.count = n; mesh.instanceMatrix.needsUpdate = true; } };
}

/* ---------- signposts left by others ---------- */
const WOOD = '#b98a55';
export function postSet() {
  const group = new THREE.Group(), post = mergeGeometries([tint(new THREE.CylinderGeometry(0.085, 0.1, 2.5, 10).translate(0, 1.05, 0), '#8d6239'), tint(new THREE.ConeGeometry(0.13, 0.16, 10).translate(0, 2.38, 0), '#6f4b2a')]), postMat = coloured({ roughness: 0.85 }), wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.85 }), plank = new THREE.BoxGeometry(2.3, 0.98, 0.09), pool = []; let all = [], due = 0;
  const words = (g, text, max) => { const out = []; let line = ''; for (const w of text.split(' ')) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; } out.push(line); return out; };
  const paint = (text) => board(512, 218, (g, w, h) => { g.fillStyle = '#c99a63'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(90,56,22,.22)'; g.lineWidth = 2; for (let i = 0; i < 13; i++) { const y = 8 + i * 17; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(150, y + 9 * Math.sin(i * 3), 340, y - 9 * Math.cos(i * 2), w, y + 4); g.stroke(); } g.fillStyle = '#2a1a08'; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 58, l; do { g.font = `700 ${s}px Hanken, system-ui, sans-serif`; l = words(g, text, w - 56); } while ((l.length * s * 1.1 > h - 30 || l.some((x) => g.measureText(x).width > w - 40)) && (s -= 3) > 16); l.forEach((x, i) => g.fillText(x, w / 2, h / 2 + (i - (l.length - 1) / 2) * s * 1.1)); });
  function one() { const g = new THREE.Group(), p = new THREE.Mesh(post, postMat), face = new THREE.MeshStandardMaterial({ roughness: 0.8 }), b = new THREE.Mesh(plank, [wood, wood, wood, wood, face, face]); b.position.set(0, 1.72, 0.12); p.castShadow = b.castShadow = true; g.add(p, b); g.visible = false; group.add(g); const o = { g, face, of: null }; pool.push(o); return o; }
  return { group, set(list) { all = list; due = 0; for (const o of pool) { o.of = null; o.g.visible = false; } }, get list() { return all; }, solids: (x, z, r) => all.filter((b) => Math.abs(b.x - x) < r + 0.3 && Math.abs(b.z - z) < r + 0.3).map((b) => ({ x: b.x, z: b.z, r: 0.14, top: 99 })),
    update(now, x, z) { if (now < due || !group.visible) return; due = now + 0.5; const near = all.map((b) => ({ b, d: Math.hypot(b.x - x, b.z - z) })).filter((q) => q.d < 170).sort((p, q) => p.d - q.d).slice(0, 18).map((q) => q.b);
      for (const o of pool) if (o.of && !near.includes(o.of)) { o.of = null; o.g.visible = false; } for (const b of near) { if (pool.some((o) => o.of === b)) continue; const o = pool.find((q) => !q.of) || one(); o.of = b; o.face.map?.dispose(); o.face.map = paint(b.text); o.face.needsUpdate = true; o.g.position.set(b.x, map.heightAt(b.x, b.z), b.z); o.g.rotation.y = b.ry; o.g.visible = true; } } };
}

/* ---------- dust, sand, leaves and spray ---------- */
const DUST = { sand: '#e3c694', dirt: '#b99a72', grass: '#a9b27a', leaves: '#9a8a58', rock: '#b5afa3', paving: '#d9d3c6', asphalt: '#cfcac0', water: '#f4fbff', boost: '#fff1cf' };
export function dustSet(max = 170) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max), P = [], c = new THREE.Color(); for (const [k, a, n] of [['position', pos, 3], ['tone', col, 4], ['size', size, 1]]) g.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { high: { value: 600 }, sun: { value: new THREE.Color(1, 1, 1) } }, vertexShader: 'attribute vec4 tone;attribute float size;uniform float high;varying vec4 v;void main(){v=tone;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(256.,size*high*projectionMatrix[1][1]/max(.1,-p.z));}', fragmentShader: 'uniform vec3 sun;varying vec4 v;void main(){vec2 q=gl_PointCoord-.5;float d=length(q)*2.;float a=v.a*smoothstep(1.,.15,d);if(a<.004)discard;gl_FragColor=vec4(v.rgb*sun*(1.-.18*q.y),a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const points = new THREE.Points(g, mat); points.frustumCulled = false; points.renderOrder = 10;
  return { points, mat, get count() { return P.length; }, clear() { P.length = 0; }, puff(x, y, z, kind, { vx = 0, vy = 0.8, vz = 0, size: s = 0.5, life = 0.9, a = 0.5, spread = 0.4 } = {}) { if (P.length >= max) P.shift(); c.set(DUST[kind] || DUST.dirt); P.push({ x: x + (Math.random() - 0.5) * spread, y, z: z + (Math.random() - 0.5) * spread, vx: vx + (Math.random() - 0.5) * 0.9, vy: vy * (0.6 + Math.random() * 0.8), vz: vz + (Math.random() - 0.5) * 0.9, s: s * (0.7 + Math.random() * 0.6), t: 0, life: life * (0.75 + Math.random() * 0.5), a, r: c.r, g: c.g, b: c.b, wet: kind === 'water' }); },
    update(dt) { let n = 0; for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t > p.life) { P.splice(i, 1); continue; } const k = Math.exp(-2.2 * dt); p.vx *= k; p.vz *= k; p.vy = p.wet ? p.vy - 9 * dt : p.vy * k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; } for (const p of P) { const k = p.t / p.life; pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z; col[n * 4] = p.r; col[n * 4 + 1] = p.g; col[n * 4 + 2] = p.b; col[n * 4 + 3] = p.a * Math.min(1, k * 8) * (1 - k); size[n] = p.s * (p.wet ? 0.6 + k * 0.5 : 0.6 + k * 2); n++; } g.setDrawRange(0, n); for (const k in g.attributes) g.attributes[k].needsUpdate = true; } };
}
export { UP };
