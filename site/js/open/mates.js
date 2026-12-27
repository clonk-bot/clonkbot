/* The robots of the other players: their own builds, moved from the positions the server passes on, with a name above each.
   They are shown a moment (150 ms) in the past, so that there is nearly always a place to move towards. */
import * as THREE from 'three';
import { buildRobot, decode, DEFAULT } from '../robot.js';
import * as map from './map.js';
import { clamp, mix, wrap, deckAt } from './play-drive.js';
import { SCALE } from './play-things.js';
import { shades } from './crew-kit.js';
const PAST = 150, AHEAD = 260, SNAP = 12, SIGHT = 260, MAX = 8, AIR = 1, BOOST = 2, WET = 4, LAID = 16, UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();

/* the ground under a robot at rest: like floor() in play-drive.js */
function ground(x, z, y, hover) { const h = map.heightAt(x, z), n = (h * 2 + map.heightAt(x + 0.4, z) + map.heightAt(x - 0.4, z) + map.heightAt(x, z + 0.4) + map.heightAt(x, z - 0.4)) / 6, d = deckAt(x, z); let g = Math.max(n, h - 0.02); if (hover) g = Math.max(g, map.waterAt(x, z)); return y > d - 0.55 ? Math.max(g, d) : g; }

export function createMates({ scene, camera, small, calm, me, puff = () => {}, limbs, view = () => [innerWidth, innerHeight] }) {
  const group = new THREE.Group(), list = [], under = shades(MAX), tags = createTags(); group.name = 'mates'; group.add(under, tags.mesh); scene.add(group);
  const C = { group, list, plates: true }; let now = 0, turn = 0, dead = false;
  const find = (id) => list.find((m) => m.id === id);

  /* ---------- who is there ---------- */
  function shed(m) { if (!m.robot) return; m.pale?.dispose(); m.pale = null; m.veiled = false; m.clear = 1; group.remove(m.holder); m.robot.dispose(); m.robot = m.holder = null; }
  C.set = (players) => {
    for (let i = list.length - 1; i >= 0; i--) if (!players.some((p) => p.id === list[i].id)) { tags.free(list[i].slot); shed(list[i]); list.splice(i, 1); }
    for (const p of players) {
      let m = find(p.id); if (!m) { if (list.length >= MAX - 1) continue; m = { id: p.id, S: [], slot: tags.take(), x: 0, y: 0, z: 0, ry: 0, v: 0, yr: 0, dist: 0, seen: false, ex: 0, ey: 0, ez: 0, up: new THREE.Vector3(0, 1, 0), wave: 0, hail: 0, squash: 0, air: 0, pitch: 0, lift: 0, alpha: 0, chat: 0, chatA: 0, wait: 0, t: Math.random() * 20 }; list.push(m); }
      if (m.name !== p.name || m.bot !== !!p.bot) { m.name = p.name; m.bot = !!p.bot; m.w = tags.name(m.slot, String(p.name ?? ''), m.bot); } if (m.build !== p.build) { shed(m); m.build = p.build; } m.on = p.on !== false;
    }
  };
  function body(m) {
    const robot = buildRobot(decode(m.build) || DEFAULT, { detail: 'low' }), holder = new THREE.Group(), tilt = new THREE.Group(); holder.add(tilt); tilt.add(robot.root); robot.root.scale.setScalar(SCALE); robot.root.traverse((o) => { if (o.isMesh) { o.castShadow = false; if (o.isSkinnedMesh) m.skin = o; } }); holder.visible = false; group.add(holder); Object.assign(m, { robot, holder, tilt }); m.kind = robot.recipe.drive;
  }

  /* ---------- where they are ---------- */
  C.push = (at, states) => {
    if (!Number.isFinite(at)) return; for (const s of states) {
      const m = Array.isArray(s) && find(s[0]); if (!m || !s.slice(1, 6).every(Number.isFinite)) continue; const S = m.S, a = S.at(-1), t = at - (s[7] > 0 ? Math.min(s[7], 5000) : 0), q = { t, x: s[1], y: s[2], z: s[3], ry: s[4], v: s[5], f: s[6] | 0, cut: false, mx: null, mz: 0 };
      if (a && t <= a.t + 15) continue; const was = a && now ? { ...place(m, now) } : null;
      if (a) { const d = Math.hypot(q.x - a.x, q.z - a.z); q.cut = d > SNAP && d / (t - a.t) > 0.036; } S.push(q); if (S.length > 24) S.shift();
      /* what the new place corrects is worked in softly, not in one frame */
      if (was && !q.cut) { const n = place(m, now); m.ex += was.x - n.x; m.ey += was.y - n.y; m.ez += was.z - n.z; if (Math.hypot(m.ex, m.ez) > SNAP) m.ex = m.ey = m.ez = 0; } else m.ex = m.ey = m.ez = 0;
    }
  };
  const P = { x: 0, y: 0, z: 0, ry: 0, v: 0, f: 0, cut: null };
  const slope = (S, i) => { const b = S[i]; if (b.mx != null) return b; const a = S[i - 1], c = S[i + 1], p = a && !b.cut ? a : b, q = c && !c.cut ? c : b, d = q.t - p.t; b.mx = d && d < 700 ? (q.x - p.x) / d : 0; b.mz = d && d < 700 ? (q.z - p.z) / d : 0; return b; };
  function place(m, t) {
    const S = m.S; let i = S.length - 1; while (i > 0 && S[i].t > t) i--; const a = S[i], b = S[i + 1]; P.cut = a;
    if (b && a.t <= t && !b.cut) { /* a smooth curve through the places, or the straight line when they are far apart in time */
      const d = b.t - a.t, k = (t - a.t) / d; P.y = mix(a.y, b.y, k); P.ry = a.ry + wrap(b.ry - a.ry) * k; P.v = mix(a.v, b.v, k); P.f = k < 0.5 ? a.f : b.f;
      if (d < 400) { slope(S, i); slope(S, i + 1); const k2 = k * k, k3 = k2 * k, h0 = 2 * k3 - 3 * k2 + 1, h1 = k3 - 2 * k2 + k, h2 = 1 - h0, h3 = k3 - k2; P.x = h0 * a.x + h1 * d * a.mx + h2 * b.x + h3 * d * b.mx; P.z = h0 * a.z + h1 * d * a.mz + h2 * b.z + h3 * d * b.mz; } else { P.x = mix(a.x, b.x, k); P.z = mix(a.z, b.z, k); }
      return P;
    }
    P.x = a.x; P.y = a.y; P.z = a.z; P.ry = a.ry; P.v = a.v; P.f = a.f; const late = t - a.t; if (b || late <= 0) return P;
    /* nothing newer yet: on along the last way for a moment, then it stands */
    const z = S[i - 1], d = z && !a.cut ? a.t - z.t : 0; if (d > 0 && d < 400 && Math.abs(a.v) > 0.3) { const g = Math.min(late, AHEAD), k = g / d * (1 - g / AHEAD * 0.35); P.x += (a.x - z.x) * k; P.z += (a.z - z.z) * k; P.ry += wrap(a.ry - z.ry) * k * 0.6; if (a.f & AIR) P.y += (a.y - z.y) * k; } if (late > AHEAD) { P.v *= Math.max(0, 1 - (late - AHEAD) / 200); P.f &= ~BOOST; } return P;
  }
  /* the newest place known, for counting who is ahead */
  C.latest = (id) => find(id)?.S.at(-1) || null;

  /* ---------- how they look ---------- */
  function move(m, dt) {
    const p = place(m, now), k = (r) => 1 - Math.exp(-r * dt), fade = Math.exp(-9 * dt); m.ex *= fade; m.ey *= fade; m.ez *= fade; const cut = m.last && m.last !== p.cut && p.cut.cut || !m.last; m.last = p.cut; if (cut) m.ex = m.ey = m.ez = 0;
    const x = p.x + m.ex, z = p.z + m.ez, air = !!(p.f & AIR), wet = !!(p.f & WET), hover = m.kind === 'hover', g = ground(x, z, p.f & LAID ? 0 : p.y, hover); let y = p.f & LAID ? g : p.y + m.ey; if (!air && !wet && Math.abs(y - g) < 1.1) y = g; else if (!wet) y = Math.max(y, g);
    if (m.air && !air && m.airT > 0.25) m.squash = clamp(m.airT * 0.9, 0.2, 1); m.airT = air ? (m.airT || 0) + dt : 0; m.air = air; m.y = cut || air || Math.abs(y - m.y) > 0.8 ? y : m.y + (y - m.y) * k(30); const yr = dt > 0 && !cut ? wrap(p.ry - m.ry) / dt : 0; m.yr += (clamp(yr, -5, 5) - m.yr) * k(9); const dv = clamp((p.v - m.v) / Math.max(dt, 0.004), -22, 22); m.x = x; m.z = z; m.ry = p.ry; m.v = p.v; m.dist += p.v * dt; m.boost = !!(p.f & BOOST); m.wet = wet; m.seen = true;
    m.pitch += (clamp(-dv * 0.006, -0.13, 0.11) * (calm ? 0.4 : 1) + (air ? -0.06 : 0) - m.pitch) * k(6); m.squash *= Math.exp(-7 * dt); m.hail = Math.max(0, m.hail - dt); m.wave += ((m.hail > 0 ? 1 : 0) - m.wave) * k(7);
    const e = 0.8; if (air || wet) _n.set(0, 1, 0); else _n.set(-(map.heightAt(x + e, z) - map.heightAt(x - e, z)) / (2 * e), 1, -(map.heightAt(x, z + e) - map.heightAt(x, z - e)) / (2 * e)).normalize(); if (deckAt(x, z) > -90) _n.set(0, 1, 0); if (m.kind === 'legs') _n.lerp(UP, 0.55).normalize(); m.up.lerp(_n, cut ? 1 : k(11)).normalize(); return cut;
  }
  function dress(m, dt) {
    const h = m.holder, v = Math.abs(m.v), s = m.squash * (calm ? 0.05 : 0.16) * Math.cos((1 - m.squash) * 5); m.t += dt; h.position.set(m.x, m.y - (m.kind === 'hover' ? 0.07 : 0), m.z); _q.setFromUnitVectors(UP, m.up); _q2.setFromAxisAngle(UP, m.ry); h.quaternion.copy(_q).multiply(_q2); m.tilt.rotation.set(-m.pitch, 0, -clamp(m.yr * v * 0.0085, -0.3, 0.3) * (calm ? 0.4 : 1)); m.tilt.scale.set(1 + s * 0.5, 1 - s, 1 + s * 0.5);
    limbs(m.robot, m.t, v, m.dist, m.yr / 2, m.wave, { face: m.wet || m.airT > 0.7 ? 'wide' : m.hail > 0 ? 'happy' : null });
  }
  /* a robot between the camera and the driver's own turns nearly clear, so the view stays free */
  function veil(m, dt) {
    const e = camera.position, ax = me.x - e.x, ay = me.y + 1 - e.y, az = me.z - e.z, l = ax * ax + ay * ay + az * az || 1, t = ((m.x - e.x) * ax + (m.y + 1 - e.y) * ay + (m.z - e.z) * az) / l, off = Math.hypot(m.x - e.x - ax * t, (m.y + 1 - e.y - ay * t) * 0.7, m.z - e.z - az * t), want = C.plates && t > 0 && t < 0.93 - 0.5 / Math.sqrt(l) && off < 1.25 && l < 400 ? 0.2 : 1;
    m.clear = (m.clear ?? 1) + (want - (m.clear ?? 1)) * (1 - Math.exp(-9 * dt)); const on = m.clear < 0.97; if (on && !m.pale) { m.solid = m.skin.material; m.pale = m.solid.clone(); m.pale.transparent = true; } if (on !== !!m.veiled) { m.veiled = on; m.skin.material = on ? m.pale : m.solid; m.robot.root.traverse((o) => { if (o.isMesh && o !== m.skin) o.visible = !on; }); } if (on) m.pale.opacity = m.clear;
  }
  function dust(m, dt, d) {
    if (d > 60 || m.air || m.wet || dt <= 0) return; const v = Math.abs(m.v), s = map.surfaceAt(m.x, m.z), loose = { sand: 1, dirt: 0.75, grass: 0.2, leaves: 0.4, rock: 0.2, water: 1.4 }[s] ?? 0; if (Math.random() > (loose * clamp((v - 2.5) / 12, 0, 1) * 0.45 + (m.boost ? 0.35 : 0)) * dt * 60) return;
    const f = Math.sin(m.ry), c = Math.cos(m.ry), o = Math.random() < 0.5 ? -0.42 : 0.42; puff(m.x - f * 0.5 + c * o, m.y + 0.14, m.z - c * 0.5 - f * o, s === 'water' ? 'water' : m.boost && !loose ? 'boost' : s, { vx: f * m.v * 0.16, vz: c * m.v * 0.16, vy: s === 'water' ? 2.2 : 0.7, size: 0.45 + v * 0.016, life: 0.8, a: 0.34 });
  }

  C.update = (dt, serverNow) => {
    if (dead) return; now = serverNow - PAST; turn++; let n = 0, built = false; const eye = camera.position;
    for (const m of list) {
      if (!m.robot) { if (built) continue; built = true; body(m); } if (!m.S.length) { m.holder.visible = false; continue; } move(m, dt); const d = m.d = Math.hypot(m.x - eye.x, m.y + 1 - eye.y, m.z - eye.z); m.holder.visible = d < SIGHT && d > 1.05; if (!m.holder.visible) continue;
      m.wait += dt; const every = d < 45 ? 1 : d < 100 ? 2 : 4; if (every === 1 || (turn + list.indexOf(m)) % every === 0) { dress(m, m.wait); m.wait = 0; } else m.holder.position.set(m.x, m.holder.position.y, m.z); veil(m, dt); m.skin.castShadow = !small && d < 34; dust(m, dt, d);
      if (d < 150) { _u.set(m.kind === 'legs' ? 0.95 : 1.35, 1, m.kind === 'legs' ? 1.05 : 1.35); const g = m.air ? ground(m.x, m.z, m.y, false) : m.y; _u.multiplyScalar(clamp(1 - (m.y - g) / 5, 0.3, 1)); _v.set(m.x, g + 0.035, m.z); _q.setFromUnitVectors(UP, m.up); _q2.setFromAxisAngle(UP, m.ry); if (!m.wet) under.setMatrixAt(n++, _m.compose(_v, _q.multiply(_q2), _u)); }
    }
    under.count = n; under.visible = n > 0; under.instanceMatrix.needsUpdate = true; label(dt);
  };

  /* ---------- names and phrases: measured in pixels of the screen, never on top of the driver's own robot ---------- */
  const mine = { slot: MAX - 1, chat: 0, chatA: 0, w: 0 }, boxes = [], spot = { x: 0, y: 0, on: false };
  function project(x, y, z, W, H) { _v.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); spot.on = _v.z < -0.4; spot.z = -_v.z; _v.applyMatrix4(camera.projectionMatrix); spot.x = (_v.x * 0.5 + 0.5) * W; spot.y = (0.5 - _v.y * 0.5) * H; return spot; }
  function label(dt) {
    tags.begin(); tags.mesh.visible = C.plates; if (!C.plates) return; camera.updateMatrixWorld(); /* the names go with this picture, not with the one before */ const [W, H] = view(), soft = 1 - Math.exp(-10 * dt); boxes.length = 0;
    const head = { ...project(me.x, me.y + 2.15, me.z, W, H) }, foot = { ...project(me.x, me.y, me.z, W, H) }, wide = Math.max(14, (foot.y - head.y) * 0.44), own = head.on ? { l: head.x - wide, r: head.x + wide, t: head.y - 3, b: foot.y + 6 } : null;
    if (mine.chat > 0) mine.chat -= dt; mine.chatA += ((mine.chat > 0 ? 1 : 0) - mine.chatA) * soft; if (own && mine.chatA > 0.02) { const w = mine.w * tags.CHAT, h = tags.CH * tags.CHAT, x = clamp(head.x, w / 2 + 4, W - w / 2 - 4), y = Math.max(h + 4, own.t - 2); tags.put('chat', mine.slot, x, y, tags.CHAT, mine.chatA, W, H); boxes.push({ l: x - w / 2, r: x + w / 2, t: y - h, b: y }); }
    const near = list.filter((m) => m.robot && m.S.length).sort((a, b) => a.d - b.d);
    for (const m of near) {
      if (m.chat > 0) m.chat -= dt; m.chatA += ((m.chat > 0 ? 1 : 0) - m.chatA) * soft; const p = project(m.x, m.y + 2.2, m.z, W, H), k = tags.NAME * mix(1, 0.86, clamp((m.d - 14) / 46, 0, 1)), w = m.w * k, h = tags.H * k, want = p.on && m.holder.visible ? 1 - clamp((m.d - 60) / 22, 0, 1) : 0; if (!p.on || p.x < -w || p.x > W + w || p.y < -20 || p.y > H + 40) { m.alpha = 0; m.lift = 0; continue; }
      const x = p.x; let y = p.y - 2; const chat = m.chatA > 0.02, cw = chat ? m.cw * tags.CHAT : 0, high = h + (chat ? tags.CH * tags.CHAT : 0), half = Math.max(w, cw) / 2 + 3, hit = (q, Y) => x + half > q.l && x - half < q.r && Y > q.t && Y - high < q.b; let need = 0, clearOf = true;
      if (own && hit(own, y)) { need = y - own.t; if (need > 90) clearOf = false; } for (let j = 0, go = true; go && j < 9; j++) { go = false; for (const q of boxes) if (hit(q, y - need)) { need = y - q.t + 2; go = true; } }
      m.lift = need > m.lift ? need : m.lift + (need - m.lift) * soft; if (m.lift > 150) clearOf = false; y -= m.lift; if (own && hit(own, y)) clearOf = false; m.alpha += ((clearOf ? want : 0) - m.alpha) * (clearOf ? soft : 1); if (m.alpha < 0.02) continue;
      m.box = { l: x - half, r: x + half, t: y - high, b: y }; boxes.push(m.box); tags.put('name', m.slot, x, y, k, m.alpha * (m.on ? 1 : 0.55), W, H); if (chat) tags.put('chat', m.slot, clamp(x, cw / 2 + 4, Math.max(cw / 2 + 4, W - cw / 2 - 4)), y - h + 1, tags.CHAT, m.chatA * m.alpha, W, H);
    }
    tags.end();
  }
  C.marks = (out) => { if (group.visible) for (const m of list) if (m.seen) out.push({ x: m.x, z: m.z, kind: 'mate', name: m.name, bot: m.bot }); };
  C.bubble = (id, text) => { const m = id == null ? mine : find(id); if (!m) return; m[m === mine ? 'w' : 'cw'] = tags.chat(m.slot, text); m.chat = 4.2; };
  C.shown = (id) => (find(id)?.alpha || 0) > 0.4; C.honk = (id) => { const m = find(id); if (m) m.hail = Math.max(m.hail, 1.4); return m || null; }; C.wave = (id) => { const m = find(id); if (m) m.hail = 2.6; return m || null; };
  C.clear = () => { for (const m of list) { m.S.length = 0; m.last = null; m.seen = false; } }; C.hide = (v) => { if (v) C.clear(); group.visible = !v; }; C.find = find;
  C.dispose = () => { if (dead) return; dead = true; for (const m of list) shed(m); list.length = 0; scene.remove(group); under.geometry.dispose(); under.material.dispose(); under.dispose(); tags.dispose(); };
  return C;
}

/* ---------- all names and phrases in one picture and one draw ---------- */
function createTags() {
  const W = 640, H = 68, CH = 86, ROWS = MAX, FONT = 'Hanken, system-ui, sans-serif', INK = '#17140f', c = document.createElement('canvas'); c.width = W; c.height = ROWS * (H + CH); const g = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.anisotropy = 2; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.premultiplyAlpha = true;
  const n = ROWS * 2, pos = new Float32Array(n * 8), uv = new Float32Array(n * 8), al = new Float32Array(n * 4), idx = [], width = {}, used = new Set([MAX - 1]); for (let i = 0; i < n; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('at', new THREE.BufferAttribute(pos, 2).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('al', new THREE.BufferAttribute(al, 1).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(idx); geo.setDrawRange(0, 0);
  /* drawn in the plain colours of the page: no light, no tone curve */
  const mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { pic: { value: tex } }, vertexShader: 'attribute vec2 at; attribute float al; varying vec2 v; varying float a; void main() { v = uv; a = al; gl_Position = vec4(at, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D pic; varying vec2 v; varying float a; void main() { gl_FragColor = texture2D(pic, v) * a; }' });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 1000; let q = 0;
  const top = (kind, slot) => (kind === 'name' ? slot * H : ROWS * H + slot * CH), size = (s, w) => { g.font = `${w} ${s}px ${FONT}`; };
  const clip = (t, max) => { t = [...t].slice(0, 40).join(''); if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '...').width > max) t = t.slice(0, -1); return t + '...'; };
  const T = { mesh, H, CH, NAME: 0.33, CHAT: 0.36,
    take() { for (let i = 0; i < ROWS; i++) if (!used.has(i)) { used.add(i); return i; } return 0; }, free: (i) => used.delete(i),
    name(slot, text, bot) { const y = top('name', slot); g.clearRect(0, y, W, H); g.textBaseline = 'middle'; g.textAlign = 'left'; size(27, 500); const side = bot ? g.measureText('computer').width + 14 : 0; size(38, 700); text = clip(text, W - 48 - side); const tw = g.measureText(text).width, w = Math.ceil(tw + side + 36); g.beginPath(); g.roundRect((W - w) / 2 + 2, y + 3, w - 4, H - 6, 16); g.fillStyle = '#fbf8f0'; g.fill(); g.strokeStyle = 'rgba(23,20,15,.28)'; g.lineWidth = 2.5; g.stroke(); g.fillStyle = INK; g.fillText(text, (W - w) / 2 + 18, y + H / 2 + 2); if (bot) { size(27, 500); g.fillStyle = '#5d564a'; g.fillText('computer', (W - w) / 2 + 18 + tw + 14, y + H / 2 + 3); } tex.needsUpdate = true; return w; },
    chat(slot, text) { const y = top('chat', slot); g.clearRect(0, y, W, CH); g.textBaseline = 'middle'; g.textAlign = 'center'; size(38, 600); text = clip(text, W - 60); const w = Math.ceil(g.measureText(text).width + 48), l = (W - w) / 2, h = CH - 18, r = 20; g.beginPath(); g.moveTo(l + r, y + 3); g.lineTo(l + w - r, y + 3); g.arcTo(l + w - 3, y + 3, l + w - 3, y + r, r); g.lineTo(l + w - 3, y + h - r); g.arcTo(l + w - 3, y + h, l + w - r, y + h, r); g.lineTo(W / 2 + 13, y + h); g.lineTo(W / 2, y + CH - 4); g.lineTo(W / 2 - 13, y + h); g.lineTo(l + r, y + h); g.arcTo(l + 3, y + h, l + 3, y + h - r, r); g.lineTo(l + 3, y + r); g.arcTo(l + 3, y + 3, l + r, y + 3, r); g.closePath(); g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.fillStyle = INK; g.fillText(text, W / 2, y + h / 2 + 4); width[slot] = w; tex.needsUpdate = true; return w; },
    begin() { q = 0; geo.setDrawRange(0, 0); },
    /* the whole row of the picture, its middle at x and its lower edge at y */
    put(kind, slot, x, y, k, a, VW, VH) { const h = kind === 'name' ? H : CH, t = top(kind, slot), l = (x - W * k / 2) / VW * 2 - 1, r = (x + W * k / 2) / VW * 2 - 1, u = 1 - (y - h * k) / VH * 2, b = 1 - y / VH * 2, i = q++; pos.set([l, u, l, b, r, u, r, b], i * 8); const v0 = 1 - t / c.height, v1 = 1 - (t + h) / c.height; uv.set([0, v0, 0, v1, 1, v0, 1, v1], i * 8); al.fill(a, i * 4, i * 4 + 4); },
    end() { geo.setDrawRange(0, q * 6); for (const k of ['at', 'uv', 'al']) geo.attributes[k].needsUpdate = true; },
    dispose() { geo.dispose(); mat.dispose(); tex.dispose(); c.width = c.height = 1; } };
  return T;
}
