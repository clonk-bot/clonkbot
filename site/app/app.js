/* The clonkbot workshop: describe a robot, swap its parts, fuse it with another, take it to the island or with you. */
import * as THREE from 'three';
import { PARTS, BIN, KEYS, STARTERS, DEFAULT, HEX, clean, encode, decode, parsePrompt, buildRobot } from '../js/robot.js';
import { createWorld, WORLDS } from '../js/world.js';
import { calm } from '../js/site.js';
import { speak, voiceKey, voiceFacts, voiceWav } from '../js/voice.js';
import { createStamp } from '../js/stamp.js';
import { command } from '../js/commands.js';
import { SHAPES, pieces, borrow, giveBack, shoot, rest } from '../js/portraits.js';
import { createFusion } from '../js/fusion-view.js';
import { createHub } from '../js/base-hub.js';

const $ = (id) => document.getElementById(id), ws = $('ws'), stage = $('stage'), canvas = $('view');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const backOut = (t) => { const c = 1.5, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const store = { get(k) { try { return localStorage.getItem('clonkbot.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('clonkbot.' + k, v); } catch { /* private mode: the link still holds the build */ } } };

/* the phone keyboard should shrink the page, not cover the input */
document.querySelector('meta[name=viewport]').content += ', viewport-fit=cover, interactive-widget=resizes-content';

/* ---------- words ---------- */
const KEY_NAME = { starters: 'Starters', head: 'Head', body: 'Body', drive: 'Drive', arms: 'Arms', addon: 'Add-on', face: 'Face', paint: 'Paint', accent: 'Accent', glow: 'Glow' };
const LABEL = {
  tube: 'TV', dome: 'Dome', visor: 'Visor', bucket: 'Bucket', cyclops: 'One eye', frog: 'Frog', retro: 'Retro', barrel: 'Barrel', crate: 'Crate', capsule: 'Capsule', treads: 'Treads', legs: 'Legs', wheels: 'Wheels', hover: 'Hover',
  claw: 'Claws', hand: 'Hands', hammer: 'Hammers', drill: 'Drills', none: 'None', wings: 'Wings', jetpack: 'Jetpack', lightbar: 'Light bar', horns: 'Horns', dish: 'Radar dish', crown: 'Crown',
};
const label = (v) => LABEL[v] || v[0].toUpperCase() + v.slice(1), low = (v) => (v === 'tube' ? 'TV' : v === 'cyclops' ? 'one-eyed' : label(v).toLowerCase());
const CREW = { rivet: 'Rivet', dab: 'Dab', servo: 'Servo', chirp: 'Chirp' }, WHO = { head: 'rivet', body: 'rivet', addon: 'rivet', name: 'rivet', drive: 'servo', arms: 'servo', face: 'dab', paint: 'dab', accent: 'dab', glow: 'dab' };
const MOVES = { treads: 'It rolls on treads now', legs: 'It walks on legs now', wheels: 'It rolls on wheels now', hover: 'It hovers over the ground now', frog: 'It rolls on the frog treads now', retro: 'It rolls on the retro treads now' };
const PLACES = { road: 'Road', meadow: 'Meadow', beach: 'Beach', garden: 'Garden', desert: 'Desert', park: 'Park' };
const PLACE_WORDS = { road: 'road|street|highway', meadow: 'meadow|field', beach: 'beach|sea|seaside|ocean|shore', garden: 'garden', desert: 'desert', park: 'park' };
const EXAMPLES = ['A red tank robot with horns and blue eyes', 'Make it fly with wings', 'A pink helper on wheels, winking', 'Take it to the beach', 'Fuse it with ember_fox'];
const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1));

/* what one crew member says about the parts they changed, and nothing else */
function sentence(who, keys, from, to) {
  const has = (k) => keys.includes(k), out = [];
  if (who === 'rivet') {
    const fit = []; if (has('head')) fit.push(`the ${low(to.head)} head`); if (has('body')) fit.push(`the ${low(to.body)} body`); if (has('addon') && to.addon !== 'none') fit.push(`the ${low(to.addon)}`);
    if (fit.length) out.push(`Bolted on ${list(fit)}.`); if (has('addon') && from.addon !== 'none') out.push(`Took off the ${low(from.addon)}.`); if (has('name')) out.push(`The name plate reads ${to.name}.`);
  } else if (who === 'servo') { if (has('drive')) out.push(MOVES[to.drive] + '.'); if (has('arms')) out.push(to.arms === 'frog' || to.arms === 'retro' ? `It has the ${to.arms} arms now.` : `The arms end in ${low(to.arms)}.`); }
  else if (who === 'dab') { const c = []; if (has('paint')) c.push(`${to.paint} paint`); if (has('accent')) c.push(`${to.accent} accents`); if (has('glow')) c.push(`${to.glow} lights`); if (c.length) out.push(list(c).replace(/^./, (x) => x.toUpperCase()) + '.'); if (has('face')) out.push(`The face looks ${to.face === 'wink' ? 'cheeky, with a wink' : to.face === 'wide' ? 'wide awake' : to.face}.`); }
  return out.join(' ');
}

/* ---------- the log ---------- */
const log = $('log');
function toEnd() { while (log.childElementCount > 60) log.firstChild.remove(); log.scrollTop = log.scrollHeight; }
function mine(text) { log.append(el('p', { className: 'ws-me', textContent: text })); toEnd(); }
/* lines for one change stay together; fiddling with the same part again replaces its lines instead of filling the log */
function group(tag = '') { const last = log.lastElementChild; if (tag && last?.dataset.tag === tag) last.remove(); const g = el('div', { className: 'ws-group' }); g.dataset.tag = tag; log.append(g); return g; }
function line(g, who, text, action) {
  const box = el('div', {}, el('b', { textContent: CREW[who] }), text), row = el('div', { className: 'ws-line a-' + who }, el('i', { textContent: CREW[who][0], ariaHidden: 'true' }), box);
  if (action) box.append(el('br'), action); g.append(row); toEnd(); return row;
}
const playButton = () => el('button', { type: 'button', textContent: 'Play its voice', onclick: () => say() });
let toastTimer, lastUrl;
function toast(title, text = '', href = '', linkText = '', file = '') {
  const t = $('toast'); (document.querySelector('.ws-panel[open]') || ws).append(t); /* an open panel would cover it */ clearTimeout(toastTimer); t.replaceChildren(el('b', { textContent: title }), text);
  if (href) t.append(el('br'), el('a', { href, textContent: linkText, ...(file ? { download: file } : { target: '_blank', rel: 'noopener noreferrer' }) }));
  const x = el('button', { type: 'button', className: 'x', ariaLabel: 'Close this message', onclick: () => { t.hidden = true; } }); x.innerHTML = '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.500 3.500 9 9M12.500 3.500l-9 9"/></svg>'; t.append(x);
  t.hidden = false; toastTimer = setTimeout(() => { t.hidden = true; }, href ? 14000 : 5000);
}

/* ---------- state ---------- */
const S = { recipe: clean(DEFAULT), place: WORLDS[store.get('place')] ? store.get('place') : 'road', undo: [], redo: [], tab: 'starters' };
const same = (a, b) => encode(a) === encode(b);
function save() { const c = encode(S.recipe); store.set('last', c); if (location.hash !== '#' + c) history.replaceState(null, '', '#' + c); clearTimeout(resting); resting = setTimeout(remember, 2500); }
/* builds that stayed on the bench for a moment, newest first, up to 24, in this browser only */
let resting = 0; const RECENT = 24;
function recent() { let a = []; try { a = JSON.parse(store.get('recent')); } catch { /* start again */ } return (Array.isArray(a) ? a : []).slice(0, RECENT).map((c) => (typeof c === 'string' ? decode(c) : null)).filter(Boolean); }
function remember() { clearTimeout(resting); const c = encode(S.recipe); store.set('recent', JSON.stringify([c, ...recent().map(encode).filter((x) => x !== c)].slice(0, RECENT))); }
addEventListener('pagehide', remember);
/* the one way a build changes; kind is chat, pick, undo or load */
function apply(next, { kind = 'pick', tag = '', keep = true } = {}) {
  next = clean(next); const from = S.recipe; if (same(from, next)) return false;
  if (keep) { S.undo.push(from); if (S.undo.length > 100) S.undo.shift(); S.redo.length = 0; }
  S.recipe = next; save(); sync(); change(from, next, group(kind === 'chat' ? '' : tag || kind)); return true;
}
function step(a, b) { const r = S[a].pop(); if (!r) return; S[b].push(S.recipe); apply(r, { kind: 'undo', keep: false }); }
function sync() {
  if (document.activeElement !== $('name')) $('name').value = S.recipe.name; $('undo').disabled = !S.undo.length; $('redo').disabled = !S.redo.length; document.title = S.recipe.name + ' in the clonkbot workshop'; $('explore').href = '../world/index.html#' + encode(S.recipe); $('together').href = '../world/index.html?play#' + encode(S.recipe);
  for (const b of $('opts').children) b.setAttribute('aria-pressed', S.tab === 'starters' ? KEYS.every((k) => STARTERS.find((p) => p.name === b.dataset.v)[k] === S.recipe[k]) : S.recipe[S.tab] === b.dataset.v);
}

/* ---------- the view ---------- */
const strip = matchMedia('(max-width:860px) and (min-height:521px),(max-width:559px)'); /* the buttons have a strip of their own below the view, and sky above the robot makes room for it */
const crop = () => { opt.crop = !strip.matches ? 0 : S.place === 'beach' ? 0.06 : 0.14; stage.style.setProperty('--crop', opt.crop); };
const SIZE = 1.2, holder = new THREE.Group(), opt = { small: Math.min(innerWidth, innerHeight) < 520 }, FAR = { road: 14, meadow: 15, beach: 15, garden: 11, desert: 15, park: 15 };
let W = null, bots = [], bot = null, blob = null, time = 1.2, prev = 0, dirty = 2, trans = null, yaw = -0.28, spin = 0, zoom = 0.06, zoomNow = 0.06, look = 0, near = 8;
const bolts = { mesh: null, list: [] };
function limits() { const v = W.camera.fov / 2, p = WORLDS[S.place].pitch; near = 2.05 / Math.tan(((v * 0.87 - p) * Math.PI) / 180) + 0.62; }
const farZ = () => Math.max(near + 1, FAR[S.place]);

function start3d() {
  W = createWorld(canvas, S.place, opt); W.renderer.localClippingEnabled = true; W.scene.add(holder);
  blob = W.contact(2.6); W.scene.add(blob);
  /* loose bolts that hop off when a part lands, and drops of paint */
  const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 6), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.45 }), 90); m.frustumCulled = false; m.castShadow = true; m.count = 0; bolts.mesh = m; W.scene.add(m);
  bot = buildRobot(S.recipe); bots = [bot]; holder.add(bot.root); stat();
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); toast('The 3D view stopped', 'The browser took back its graphics memory. Reload the page, your build is in the link.'); });
  new ResizeObserver(() => { if (canvas.clientWidth) { crop(); W.resize(); limits(); dirty = 2; } }).observe(stage);
}
function stat() { const n = $('stat'); n.replaceChildren(el('b', { textContent: S.recipe.name }), ' ' + bot.tris.toLocaleString('en-US') + ' triangles'); }

async function go(place, first) {
  const old = S.place; S.place = place; for (const b of $('places').children) b.setAttribute('aria-pressed', b.dataset.v === place);
  const pic = `../assets/world/${place}${opt.small ? '-m' : ''}.webp`; $('back').src = pic; crop(); if (!first) canvas.classList.remove('on');
  try { await W.load(place); if (S.place !== place) return; store.set('place', place); limits(); prev = 0; dirty = 3; tick1(0); canvas.classList.add('on'); }
  catch { if (S.place !== place) return; S.place = old; if (first) return trouble('The place could not be loaded. Check your connection and reload the page.'); toast('That place could not be loaded', 'Check your connection and try again.'); if (old !== place) go(old); }
}
function trouble(text) { canvas.hidden = true; $('act').hidden = $('stat').hidden = $('tip').hidden = true; stage.append(el('p', { className: 'ws-err panel', textContent: text })); }

/* ---------- swapping parts ---------- */
const FROM = { head: [0, 1.5, 0], body: [0, 0.3, 1.5], drive: [0, 0.1, 1.4], arms: [0, 0.4, 0.3], addon: [0, 1.1, -1.1], face: [0, 0, 0] }, SPOT = { head: 2.0, body: 1.25, drive: 0.35, arms: 1.35, addon: 2.1, face: 1.9 };
const v3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), col = new THREE.Color();
function burst(y, n, colour, wide = 0.7) {
  for (let i = 0; i < n && bolts.list.length < 90; i++) { const a = Math.random() * 6.283; v3.set(Math.cos(a) * wide, y, Math.sin(a) * wide); holder.updateMatrixWorld(); holder.localToWorld(v3); bolts.list.push({ p: v3.clone(), v: new THREE.Vector3(Math.cos(a + holder.rotation.y) * (0.8 + Math.random() * 1.6), 1.4 + Math.random() * 2.4, Math.sin(a) * (0.8 + Math.random())), r: Math.random() * 6, w: 6 + Math.random() * 14, life: 0.9 + Math.random() * 0.5, c: colour }); }
}
function flyBolts(dt) {
  const m = bolts.mesh; bolts.list = bolts.list.filter((b) => (b.life -= dt) > 0); m.count = bolts.list.length;
  bolts.list.forEach((b, i) => { b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); if (b.p.y < 0.04) { b.p.y = 0.04; b.v.y *= -0.38; b.v.x *= 0.6; b.v.z *= 0.6; } b.r += b.w * dt; m.setMatrixAt(i, m4.compose(b.p, q4.setFromEuler(e3.set(b.r, b.r * 0.7, 0)), v3.setScalar(Math.min(1, b.life * 4)))); m.setColorAt(i, col.set(b.c)); });
  m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
}
/* crew cursors that point at what is being worked on */
const cursors = {};
function point(who, text, y, x = 0.6) {
  if (calm) return; const c = cursors[who] ||= (() => { const d = el('div', { className: 'ws-cur a-' + who }); d.innerHTML = '<svg viewBox="0 0 20 20"><path d="M3 2.500 17 9l-6 2-2.500 6z"/></svg><span></span>'; $('labels').append(d); return { d, t: 0 }; })();
  c.d.lastChild.textContent = text; Object.assign(c, { y, x, t: 1.5, px: c.t > 0 ? c.px : null }); c.d.classList.add('on');
}
function moveCursors(dt) {
  for (const c of Object.values(cursors)) { if (c.t <= 0) continue; if ((c.t -= dt) <= 0) { c.d.classList.remove('on'); continue; }
    v3.set(holder.position.x + c.x * SIZE, (c.yNow ?? c.y) * SIZE, holder.position.z + 0.5).project(W.camera); const x = ((v3.x + 1) / 2) * canvas.clientWidth, y = ((1 - v3.y) / 2) * canvas.clientHeight; if (c.px == null) { c.px = x + 120; c.py = y + 70; } const k = 1 - Math.exp(-9 * dt); c.px += (x - c.px) * k; c.py += (Math.min(y, ($('act').offsetTop || 9999) - c.d.offsetHeight - 8) - c.py) * k;
    c.d.style.transform = `translate(${Math.min(c.px, canvas.clientWidth - c.d.offsetWidth - 8).toFixed(1)}px,${c.py.toFixed(1)}px)`; }
}
function put(next) { bots.forEach((b) => b !== next && (holder.remove(b.root), b.dispose())); if (!next.root.parent) holder.add(next.root); bot = next; bots = [next]; }
/* copies a robot's materials so that a level plane can cut it, and gives back the undo */
function cut(b, plane) { const map = new Map(), was = []; b.root.traverse((o) => { if (!o.isMesh) return; was.push([o, o.material]); if (!map.has(o.material)) { const m = o.material.clone(); m.clippingPlanes = [plane]; map.set(o.material, m); } o.material = map.get(o.material); }); return () => { was.forEach(([o, m]) => { o.material = m; }); map.forEach((m) => m.dispose()); }; }
const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.014, 8, 72), new THREE.MeshBasicMaterial({ color: '#f2b648', toneMapped: false })); ring.rotation.x = Math.PI / 2;

const COLOURS = ['paint', 'accent', 'glow'];
function change(from, to, g) {
  trans?.finish(); const diff = [...KEYS, 'name'].filter((k) => from[k] !== to[k]), shapes = SHAPES.filter((k) => diff.includes(k)), colours = COLOURS.filter((k) => diff.includes(k)), steps = [];
  const tell = (who, keys) => { const k = keys.filter((x) => diff.includes(x) && WHO[x] === who), t = k.length && sentence(who, k, from, to); if (t) line(g, who, t); };
  if (!bot) { for (const w of ['rivet', 'servo', 'dab']) tell(w, diff); if (voiceKey(from) !== voiceKey(to)) line(g, 'chirp', 'It has a new voice.', playButton()); return; } /* no 3D in this browser: the build still changes */
  if (shapes.length) {
    const mid = { ...to, paint: from.paint, accent: from.accent, glow: from.glow }, old = bot; let next, items = [], gone = [];
    steps.push({ dur: 0.24, start() { gone = shapes.flatMap((k) => pieces(old, k).map((o) => ({ o, s: o.scale.clone(), y: o.position.y }))); }, update(k) { for (const { o, s, y } of gone) { o.scale.copy(s).multiplyScalar(Math.max(0.001, 1 - k * k)); o.position.y = y + k * 0.35; } }, end() { next = buildRobot(mid); next.animate(time, pose()); put(next); stat(); } });
    steps.push({
      dur: 0.62 + shapes.length * 0.16,
      start() { shapes.forEach((k, n) => { const p = pieces(next, k); p.forEach((o, i) => { const f = FROM[k], side = k === 'arms' ? (i ? 1.6 : -1.6) : o.position.x * 2.2 + (Math.random() - 0.5) * 0.5; items.push({ o, k, p: o.position.clone(), s: o.scale.clone(), f: [f[0] + side, f[1] + Math.random() * 0.3, f[2]], at: n * 0.16 + (i / Math.max(1, p.length)) * 0.2, hit: i === p.length - 1 }); }); });
        const r = shapes.filter((k) => WHO[k] === 'rivet'), s = shapes.filter((k) => WHO[k] === 'servo'); if (r.length) point('rivet', 'Fitting ' + list(r.map((k) => KEY_NAME[k].toLowerCase())), SPOT[r.at(-1)], 0.75); if (s.length) point('servo', 'Rigging ' + list(s.map((k) => KEY_NAME[k].toLowerCase())), SPOT[s[0]], -1.5); },
      update(_, t) { for (const i of items) { const k = clamp((t - i.at) / 0.42, 0, 1), e = i.k === 'face' ? 1 : backOut(k); i.o.position.set(i.p.x + i.f[0] * (1 - e), i.p.y + i.f[1] * (1 - e), i.p.z + i.f[2] * (1 - e)); i.o.scale.copy(i.s).multiplyScalar(Math.max(0.001, k < 1 ? smooth(k * 1.6) : 1)); if (i.hit && k > 0.62) { i.hit = false; burst(SPOT[i.k], i.k === 'face' ? 0 : 9, '#d9a13b'); } } },
      end() { for (const i of items) { i.o.position.copy(i.p); i.o.scale.copy(i.s); } tell('rivet', [...shapes, 'name']); tell('servo', shapes); if (!colours.length) tell('dab', shapes); },
    });
  }
  if (colours.length) {
    let old, next, undoA, undoB; const below = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), above = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), TOP = 3.35;
    steps.push({
      dur: 0.95,
      start() { old = bot; next = buildRobot(to); next.animate(time, pose()); holder.add(next.root); bots = [old, next]; undoA = cut(old, above); undoB = cut(next, below); holder.add(ring); point('dab', 'Painting ' + list(colours.map((k) => (k === 'accent' ? 'accents' : k === 'glow' ? 'lights' : to.paint))), 0, 0.95); this.n = 0; },
      update(k) { const h = smooth(k) * TOP; ring.position.y = h; below.constant = h * SIZE + holder.position.y; above.constant = -below.constant; if (cursors.dab) cursors.dab.yNow = h; if (k * 14 > this.n) { this.n++; burst(h, 2, colours.includes('paint') ? HEX.PAINT[to.paint] : colours.includes('accent') ? HEX.PAINT[to.accent] : HEX.GLOW[to.glow], 1.05); } },
      end() { undoA(); undoB(); holder.remove(ring); put(next); stat(); if (!shapes.length) tell('rivet', ['name']); tell('dab', [...shapes, ...colours]); },
    });
  }
  if (!steps.length) { bot.root.name = to.name; stat(); tell('rivet', diff); return; }
  if (voiceKey(from) !== voiceKey(to)) steps.push({ dur: 0.3, start() { point('chirp', 'New voice', 2.45, 0.55); }, update() {}, end() { const f = voiceFacts(to); line(g, 'chirp', `New voice: ${f.notes} notes from ${f.low} to ${f.high} Hz.`, playButton()); } });
  let i = 0, t = 0; steps[0].start(); const self = {
    update(dt) { t += dt; const s = steps[i]; s.update(Math.min(1, t / s.dur), t); if (t >= s.dur) { s.end(); t = 0; if (++i >= steps.length) { trans = null; return; } steps[i].start(); steps[i].update(0, 0); } },
    finish() { while (i < steps.length) { steps[i].end(); if (++i < steps.length) steps[i].start(); } trans = null; },
  };
  trans = self; dirty = 2; if (calm) self.finish();
}

/* ---------- each frame ---------- */
const pose = () => ({ look: clamp(look - yaw * 0.4, -0.55, 0.55), wave: calm ? 1 : smooth(Math.sin(time * 0.42 + 1) * 1.6 + 0.35) });
function tick1(dt) {
  if (!W || !W.sunDir) return; time += calm ? 0 : dt;
  if (!dragging) { yaw += spin * dt; spin *= Math.exp(-3.2 * dt); if (Math.abs(spin) < 0.01) spin = 0; } zoomNow = calm ? zoom : mix(zoomNow, zoom, 1 - Math.exp(-9 * dt)); if (Math.abs(zoom - zoomNow) > 0.0005) dirty = 2;
  holder.position.set(0, 0, -mix(near, farZ(), zoomNow)); holder.rotation.y = yaw; holder.scale.setScalar(SIZE); blob.scale.setScalar(SIZE); const p = pose(); bots.forEach((b) => b.animate(time, p)); W.aim(0, holder.position.z);
  trans?.update(dt); blob.position.set(holder.position.x, 0.006, holder.position.z); flyBolts(dt); moveCursors(dt); W.render();
}
let covered = false; /* true while a panel hides the view */ const speedo = { sum: 0, n: 0 };
function tick(now) {
  requestAnimationFrame(tick); const ms = prev ? now - prev : 16; prev = now; if (covered) return; if (calm && !dirty && !trans && !bolts.list.length && !spin) return; if (dirty) dirty--;
  tick1(Math.min(0.05, ms / 1000));
  /* a slow screen gets fewer pixels, but never fewer than the page itself has */
  if (ms < 400 && !trans) { speedo.sum += ms; if (++speedo.n === 50) { const dpr = W.renderer.getPixelRatio(); if (speedo.sum / 50 > 30 && dpr > 1) { opt.dpr = Math.max(1, dpr * 0.8); W.resize(); } speedo.sum = speedo.n = 0; } }
}

/* ---------- turning and moving it by hand ---------- */
const fingers = new Map(); let dragging = false, pinch = 0;
const seenTip = () => $('tip').classList.add('gone');
canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button) return; canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp }); dragging = true; spin = 0; pinch = 0; });
canvas.addEventListener('pointermove', (e) => {
  const b = canvas.getBoundingClientRect(); if (e.pointerType === 'mouse') { look = clamp((e.clientX - b.left - b.width / 2) / b.width, -0.5, 0.5); if (!calm) dirty = 2; } const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dt = Math.max(8, e.timeStamp - f.t); Object.assign(f, { x: e.clientX, y: e.clientY, t: e.timeStamp }); dirty = 2;
  if (fingers.size === 1) { yaw += dx * 0.0085; spin = mix(spin, ((dx * 0.0085) / dt) * 1000, 0.5); if (Math.abs(dx) > 2) seenTip(); }
  else { const [p, q] = [...fingers.values()], d = Math.hypot(p.x - q.x, p.y - q.y); if (pinch) { zoom = clamp(zoom - (d - pinch) * 0.004, 0, 1); seenTip(); } pinch = d; }
});
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => { const f = fingers.get(e.pointerId); fingers.delete(e.pointerId); pinch = 0; dragging = fingers.size > 0; spin = calm || !f || e.timeStamp - f.t > 70 ? 0 : clamp(spin, -9, 9); });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom = clamp(zoom + e.deltaY * (e.deltaMode ? 0.03 : 0.0009), 0, 1); dirty = 2; seenTip(); }, { passive: false });
canvas.addEventListener('keydown', (e) => { const k = { ArrowLeft: () => { yaw -= 0.18; }, ArrowRight: () => { yaw += 0.18; }, ArrowUp: () => { zoom = clamp(zoom + 0.07, 0, 1); }, ArrowDown: () => { zoom = clamp(zoom - 0.07, 0, 1); } }[e.key]; if (k) { e.preventDefault(); spin = 0; k(); dirty = 2; } });

const typing = (e) => e.target.closest?.('input,textarea,dialog');
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('menu').hidden) { menu(false); $('menu-btn').focus(); }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !typing(e)) { const k = e.key.toLowerCase(); if (k === 'z') { e.preventDefault(); e.shiftKey ? step('redo', 'undo') : step('undo', 'redo'); } else if (k === 'y') { e.preventDefault(); step('redo', 'undo'); } }
});
function say() { speak(S.recipe).then((s) => { if (!s) toast('No sound here', 'This browser cannot play audio.'); }).catch(() => toast('No sound here', 'This browser could not play the voice.')); }
$('hear').onclick = say;

/* ---------- fusion, the Base panel and the island ---------- */
const TO_ISLAND = () => { remember(); location.href = $('explore').href; };
let fusion = null, hub = null; const narrow = () => innerWidth <= 860;
const settle = () => { trans?.finish(); remember(); };
/* where focus goes back to: a button inside a closed menu cannot take it */
const from = (e) => (e?.closest?.('.ws-pop') ? $('menu-btn') : e && e !== document.body ? e : $('prompt'));
function openFusion(want, e) { settle(); fusion.open(want, from(e || document.activeElement)); }
function openHub(tab, o = {}, e) { settle(); hub.open(tab, { ...o, from: from(e || document.activeElement) }); }
$('explore').addEventListener('click', remember); $('fuse').onclick = (e) => openFusion({}, e.currentTarget); $('base').onclick = (e) => openHub(undefined, {}, e.currentTarget);
function obey(c) {
  const g = group();
  if (c.do === 'lobby') { line(g, 'servo', `Off to the lobby with ${S.recipe.name}.`); return setTimeout(() => $('together').click(), calm ? 0 : 500); }
  if (c.do === 'island') { line(g, 'servo', `Off to the island with ${S.recipe.name}.`); return setTimeout(TO_ISLAND, calm ? 0 : 500); }
  if (c.do === 'fuse') { if (c.unknown) return line(g, 'rivet', `We do not know a robot called ${c.unknown}. Pick the parents on the fusion bench.`, el('button', { type: 'button', textContent: 'Open fusion', onclick: (e) => openFusion({}, e.currentTarget) })); line(g, 'rivet', c.a ? `${c.a.name} and ${c.b.name} are on the fusion bench.` : c.b ? `${S.recipe.name} and ${c.b.name} are on the fusion bench.` : 'The fusion bench is open.'); return openFusion(c, $('prompt')); }
  if (c.do === 'stamp') { line(g, 'rivet', 'Here is the stamp. Your wallet asks you before anything is sent.'); return stamp.open(); }
  const say2 = { mint: 'Checking whether this build is still free to mint.', hangar: c.who ? `Looking into the hangar of ${c.who}.` : 'Here is the hangar.', board: 'Here is the weekly board.', checkin: 'Here is your daily check-in.', base: 'Here is the Base panel.' }[c.do]; line(g, 'rivet', say2);
  openHub({ mint: 'robot', base: 'robot' }[c.do] || c.do, { mint: c.do === 'mint', owner: c.who || '' }, $('prompt'));
}

/* ---------- talking to the crew ---------- */
function ask(text) {
  text = text.trim().slice(0, 240); if (!text) return; mine(text); const t = text.toLowerCase(), order = command(text, recent()); if (order) return obey(order);
  if (/^\W*undo\b/.test(t)) return S.undo.length ? step('undo', 'redo') : line(group(), 'rivet', 'There is nothing to undo yet.');
  if (/^\W*redo\b/.test(t)) return S.redo.length ? step('redo', 'undo') : line(group(), 'rivet', 'There is nothing to redo.');
  if (/\b(?:random|surprise me|shuffle)\b/.test(t)) return shuffle('chat');
  const place = Object.keys(PLACE_WORDS).find((k) => new RegExp(`\\b(?:${PLACE_WORDS[k]})\\b`).test(t)), res = parsePrompt(text, S.recipe), r = res.recipe;
  /* the parser keeps paint and accent apart; leave a chosen match alone when no colour was named */
  if (S.recipe.paint === S.recipe.accent && r.paint === S.recipe.paint && !/\b(?:cream|white|ivory|beige|amber|gold\w*|yellow|orange|red|crimson|scarlet|mint|green|teal|blue|navy|azure|violet|purple|lilac|pink|rose|black|dark|midnight|carbon)\b/.test(t)) r.accent = S.recipe.accent;
  const did = apply(r, { kind: 'chat' }), moved = place && place !== S.place; if (moved) { if (W) go(place); line(did ? log.lastElementChild : group(), 'servo', `Moved it to the ${place}.`); }
  if (!did && !moved) line(group(), 'rivet', place ? `It is at the ${place} already, and nothing else changed.` : 'Nothing changed. Either it has that already, or we did not catch a part. Try a part and a colour, like a dome head, black paint or a jetpack.');
}
$('say').addEventListener('submit', (e) => { e.preventDefault(); const p = $('prompt'), v = p.value; p.value = ''; ask(v); });
$('prompt').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('say').requestSubmit(); } });
$('try').append(...EXAMPLES.map((t) => el('button', { type: 'button', textContent: t, onclick: () => ask(t) })));

/* ---------- the parts bin ---------- */
const thumbs = new Map();
function options() {
  const box = $('opts'), k = S.tab; box.scrollLeft = 0; box.setAttribute('aria-labelledby', 'k-' + k);
  box.replaceChildren(...(k === 'starters' ? STARTERS.map((p) => { const b = el('button', { type: 'button', className: 'ws-opt preset', onclick: () => apply(p, { tag: 'starter' }) }, el('img', { src: `../assets/render/${p.name}.webp`, alt: '', loading: 'lazy', decoding: 'async' }), el('span', { textContent: p.name })); b.dataset.v = p.name; return b; })
    : BIN[k].map((v) => { const colour = COLOURS.includes(k), b = el('button', { type: 'button', className: 'ws-opt' + (colour ? ' swatch' + (k === 'glow' ? ' glow' : '') : ''), onclick: () => apply({ ...S.recipe, [k]: v }, { tag: k }) }); b.dataset.v = v; if (colour) { const i = el('i'); i.style.setProperty('--c', (k === 'glow' ? HEX.GLOW : HEX.PAINT)[v]); b.append(i); } else { const u = thumbs.get(k + v); b.append(u ? el('img', { src: u, alt: '' }) : el('span', { className: 'ph' })); } b.append(el('span', { textContent: label(v) })); return b; }))); sync();
}
function openTab(k, focus) { S.tab = k; for (const b of $('keys').children) { const on = b.dataset.k === k; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on) { if (focus) b.focus(); const p = $('keys'); p.scrollLeft += b.getBoundingClientRect().left - p.getBoundingClientRect().left - p.clientWidth / 2 + b.offsetWidth / 2; } } options(); }
$('keys').append(...Object.keys(KEY_NAME).map((k) => { const b = el('button', { type: 'button', id: 'k-' + k, textContent: KEY_NAME[k], onclick: () => openTab(k) }); b.dataset.k = k; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'opts'); return b; }));
function arrows(box) { box.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const a = [...box.children], n = a[(a.indexOf(document.activeElement) + d + a.length) % a.length]; e.preventDefault(); n.click(); n.focus(); }); }
arrows($('keys'));
function shuffle(kind) { const pick = (a) => a[(Math.random() * a.length) | 0], r = { name: S.recipe.name }; for (const k of KEYS) r[k] = pick(PARTS[k]); while (r.accent === r.paint) r.accent = pick(PARTS.accent); apply(r, { kind: kind === 'chat' ? 'chat' : 'pick', tag: 'shuffle' }); }
$('shuffle').onclick = () => shuffle();

/* small pictures of every shape, drawn once by the spare studio */
async function drawThumbs() {
  const S3 = await borrow(), c2 = document.createElement('canvas'), g2 = c2.getContext('2d'); c2.width = 272; c2.height = 208;
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 272 / 208, 0.1, 40), sun = new THREE.DirectionalLight('#fff3df', 2.3); sun.position.set(3, 5, 5); s.add(sun); s.environment = S3.env; s.environmentIntensity = 0.75;
  try { const TURN = { head: -0.45, body: -0.4, drive: -0.6, arms: -0.7, addon: -0.35, face: 0 };
  const order = [...SHAPES].sort((a, b) => (b === S.tab) - (a === S.tab));
  for (const k of order) for (const v of BIN[k]) {
    await rest(); while (trans || covered) await new Promise((q) => setTimeout(q, 300)); if (S3.lost) throw new Error('context lost');
    const b = buildRobot({ ...DEFAULT, [k]: v }, { detail: 'mid', loose: true }); b.animate(0, { wave: k === 'arms' ? 0.4 : 0, look: 0 }); const shown = k === 'face' ? pieces(b, 'head') : k === 'addon' ? [...pieces(b, 'head'), ...pieces(b, 'body'), ...pieces(b, 'addon')] : k === 'arms' ? [b.nodes.armR] : pieces(b, k), keep = new Set(); shown.forEach((o) => o.traverse((q) => keep.add(q))); b.root.traverse((o) => { if (o.isMesh && !keep.has(o)) o.visible = false; });
    b.root.rotation.y = k === 'addon' && v === 'jetpack' ? 2.55 : k === 'addon' && v === 'dish' ? 2.7 : TURN[k]; s.add(b.root); b.root.updateMatrixWorld(true); const bb = new THREE.Box3(); (k === 'face' ? shown.filter((o) => o.name !== 'antenna') : shown).forEach((o) => bb.expandByObject(o)); const c = bb.getCenter(new THREE.Vector3()), z = bb.getSize(new THREE.Vector3()), d = Math.max(z.y, z.x / (272 / 208)) / 2 / Math.tan((12 * Math.PI) / 180) * 1.08 + z.z / 2; cam.position.set(c.x, c.y + d * 0.15, c.z + d * 0.94); cam.lookAt(c); g2.clearRect(0, 0, 272, 208); shoot(S3, s, cam, 272, 208, g2);
    const url = c2.toDataURL('image/png'); thumbs.set(k + v, url); s.remove(b.root); b.dispose(); if (S.tab === k) [...$('opts').children].find((o) => o.dataset.v === v)?.querySelector('.ph')?.replaceWith(el('img', { src: url, alt: '' }));
  }
  } finally { giveBack(); }
}

/* ---------- places and the phone's tabs ---------- */
$('places').append(...Object.entries(PLACES).map(([k, n]) => { const b = el('button', { type: 'button', onclick: () => { if (W && S.place !== k) go(k); } }, el('img', { src: `../assets/world/${k}-m.webp`, alt: '', decoding: 'async' }), el('span', { textContent: n })); b.dataset.v = k; return b; }));
const tabs = document.querySelector('.ws-tabs'); function panel(k) { ws.dataset.panel = k; for (const b of tabs.children) { b.setAttribute('aria-selected', b.dataset.panel === k); b.tabIndex = b.dataset.panel === k ? 0 : -1; } if (k === 'chat') toEnd(); }
for (const b of tabs.children) b.onclick = () => panel(b.dataset.panel); arrows(tabs); panel('chat');

/* ---------- the top bar ---------- */
const nameBox = $('name'); nameBox.addEventListener('change', () => { apply({ ...S.recipe, name: nameBox.value || S.recipe.name }, { tag: 'name' }); nameBox.value = S.recipe.name; }); nameBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') nameBox.blur(); else if (e.key === 'Escape') { nameBox.value = S.recipe.name; nameBox.blur(); } }); nameBox.addEventListener('blur', () => { nameBox.value = S.recipe.name; });
$('undo').onclick = () => step('undo', 'redo'); $('redo').onclick = () => step('redo', 'undo');
function menu(open) { $('menu').hidden = !open; if (open) $('toast').hidden = true; /* it would lie over the menu */ $('menu-btn').setAttribute('aria-expanded', open); }
$('menu-btn').onclick = () => menu($('menu').hidden); addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.ws-menu')) menu(false); });
async function share() {
  try { await navigator.clipboard.writeText(location.href); toast('Link copied', 'The whole build is in the link. Nothing was uploaded.'); }
  catch { const d = $('dialog'), i = el('input', { value: location.href, readOnly: true, ariaLabel: 'Link to this build' }); d.replaceChildren(el('header', {}, el('h2', { id: 'dlg-h', textContent: 'Copy this link' })), el('p', { textContent: 'This browser does not let the page copy for you. The whole build is in the link.' }), i, el('div', { className: 'row' }, el('button', { type: 'button', className: 'btn btn-primary', textContent: 'Close', onclick: () => d.close() }))); d.showModal(); i.select(); }
}
const stamp = createStamp($('dialog'), {
  getCode: () => encode(S.recipe), say: toast, onState: (a) => hub?.wallet(a),
  onLoad: ({ recipe, hash, from }) => { const old = encode(S.recipe) === encode(recipe); apply(recipe, { kind: 'load' }); toast(old ? 'That is the build you have open' : recipe.name + ' is on the bench', from ? 'Stamped by ' + stamp.short(from) + '.' : '', 'https://basescan.org/tx/' + hash, 'See it on basescan.org'); },
});
$('share').onclick = share;
hub = createHub($('hub'), {
  getRecipe: () => S.recipe, say: toast, stamp, write: $('dialog'), onToggle: (on) => { if (!on) ws.append($('toast')); covered = on && narrow(); prev = 0; dirty = 3; }, onWallet: (a) => { $('base').title = a ? 'Connected: ' + a : ''; $('base').classList.toggle('is-in', !!a); },
  onOpen: (r, owner) => { const old = same(S.recipe, r); apply(r, { kind: 'load' }); toast(old ? 'That is the build you have open' : r.name + ' is on the bench', owner ? 'It came from ' + stamp.short(owner) + '. Your last build is one undo away.' : ''); },
});
fusion = createFusion($('fusion'), {
  getRecipe: () => S.recipe, getRecent: recent, names: { KEY_NAME, label }, hangar: (pick) => hub.hangar(pick), onToggle: (on) => { if (!on) ws.append($('toast')); covered = on; prev = 0; dirty = 3; },
  onTake: (r, a, b) => { if (apply(r, { kind: 'load' })) line(log.lastElementChild, 'rivet', `${r.name} is a child of ${a.name} and ${b.name}.`); remember(); toast(r.name + ' is on the bench', 'Undo brings back the robot you had.'); },
});

/* ---------- taking it with you ---------- */
function download(blobFile, file) {
  if (lastUrl) URL.revokeObjectURL(lastUrl); lastUrl = URL.createObjectURL(blobFile); const a = el('a', { href: lastUrl, download: file, hidden: true }); document.body.append(a); a.click(); a.remove();
  const kb = blobFile.size / 1024; toast(file, `${kb > 1000 ? (kb / 1024).toFixed(1) + ' MB' : Math.round(kb) + ' KB'}, on its way to your downloads.`, lastUrl, 'Nothing happened? Tap here to save it', file);
}
/* The robot as a plain glTF scene. The clips are recorded from the same animation that runs on this page; the tail of
   each one is blended into its start, so it loops. */
async function makeGlb(recipe) {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js'), b = buildRobot(recipe), root = b.root, FPS = 24, cleats = [], moving = [];
  root.traverse((o) => { if (o.isInstancedMesh) cleats.push({ src: o, parent: o.parent, own: [] }); });
  for (const c of cleats) { const g = new THREE.Group(); g.name = 'cleats'; for (let i = 0; i < c.src.count; i++) { const m = new THREE.Mesh(c.src.geometry, c.src.material); m.name = 'cleat'; g.add(m); c.own.push(m); } c.parent.remove(c.src); c.parent.add(g); }
  const place = () => { for (const c of cleats) c.own.forEach((m, i) => { c.src.getMatrixAt(i, m4); m4.decompose(m.position, m.quaternion, m.scale); }); };
  const chained = new Set(cleats.flatMap((c) => c.own)); root.traverse((o) => { if (o !== root) moving.push(o); });
  const snap = () => moving.map((o) => [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()]), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  function clip(name, dur, set) {
    const n = Math.round(dur * FPS), frames = [], times = []; for (let i = 0; i <= n; i++) { const t = (i / n) * dur, w = smooth((i / n - 0.7) / 0.3); set(t); place(); const a = snap(); if (w > 0) { set(t - dur); place(); const z = snap(); a.forEach((p, j) => { if (chained.has(moving[j])) return; for (const k of [0, 1, 2, 7, 8, 9]) p[k] = mix(p[k], z[j][k], w); qa.fromArray(p, 3); qb.fromArray(z[j], 3); qa.slerp(qb, w).toArray(p, 3); }); } frames.push(a); times.push(t); }
    const tracks = []; moving.forEach((o, j) => { for (const [prop, from, len, T] of [['position', 0, 3, THREE.VectorKeyframeTrack], ['quaternion', 3, 4, THREE.QuaternionKeyframeTrack], ['scale', 7, 3, THREE.VectorKeyframeTrack]]) { const f0 = frames[0][j]; if (!frames.some((f) => { for (let k = from; k < from + len; k++) if (Math.abs(f[j][k] - f0[k]) > 2e-4) return true; return false; })) continue; tracks.push(new T(`${o.uuid}.${prop}`, times, frames.flatMap((f) => f[j].slice(from, from + len)))); } });
    return new THREE.AnimationClip(name, dur, tracks);
  }
  /* one round of the drive clip ends with every wheel, foot and cleat where another one began */
  const round = { treads: 45 / 34 / 0.36, wheels: (4 * Math.PI) / 3.4, legs: (6 * Math.PI) / 5, hover: 4, frog: 45 / 34 / 0.36, retro: 45 / 34 / 0.36 }[recipe.drive], pace = 1.7, long = round / pace;
  const clips = [clip('Idle', 4, (t) => b.animate(t + 10, { wave: 0, look: Math.sin((t / 4) * 6.283) * 0.2 })), clip('Wave', 3, (t) => b.animate(t + 10, { wave: 1, look: 0 })), clip('Drive', long, (t) => b.animate(t + 10, { speed: pace, dist: t * pace + round, wave: 0, look: 0 }))];
  b.animate(0, { wave: 0, look: 0 }); place(); const names = {}; root.traverse((o) => { o.userData = {}; const n = o.name || (o.isMesh ? 'part' : 'group'); names[n] = (names[n] || 0) + 1; o.name = names[n] > 1 ? `${n}_${names[n]}` : n; });
  try { return new Blob([await new GLTFExporter().parseAsync(root, { binary: true, animations: clips, onlyVisible: true })], { type: 'model/gltf-binary' }); } finally { b.dispose(); }
}
async function makePng() {
  const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; const w = createWorld(c, S.place, { small: false, dpr: 1, preserve: true });
  try { await w.load(S.place); const b = buildRobot(S.recipe), g = new THREE.Group(), k = w.contact(2.6 * SIZE), p = WORLDS[S.place].pitch, n = 2.05 / Math.tan(((20 * 0.87 - p) * Math.PI) / 180) + 0.62; g.add(b.root); g.scale.setScalar(SIZE); g.rotation.y = yaw; g.position.z = k.position.z = -mix(n, Math.max(n + 1, FAR[S.place]), zoomNow); b.animate(1.9, { wave: 1, look: clamp(-yaw * 0.4, -0.5, 0.5) }); w.scene.add(g, k); w.aim(0, g.position.z); w.render(); const out = await new Promise((r) => c.toBlob(r, 'image/png')); b.dispose(); if (!out) throw 0; return out; } finally { w.dispose(); w.renderer.forceContextLoss(); c.width = c.height = 1; }
}
const MAKE = { glb: () => makeGlb(S.recipe), png: makePng, wav: () => voiceWav(S.recipe) }; let making = false;
$('menu').addEventListener('click', async (e) => {
  const d = e.target.closest('button')?.dataset.do; if (!d) return; menu(false); if (d === 'share') return share(); if (d === 'base') return openHub(undefined, {}, $('menu-btn')); if (d === 'load') return stamp.load(); if (making) return;
  making = true; const file = `${S.recipe.name}.${d}`; toast('Making ' + file, 'It is made in your browser.'); await new Promise((r) => setTimeout(r, 60)); try { trans?.finish(); download(await MAKE[d](), file); } catch (x) { console.error(x); toast(file + ' could not be made', d === 'wav' ? 'This browser cannot render audio.' : 'The browser may be short of memory. Close other tabs and try again.'); } finally { making = false; }
});

/* ---------- open the doors ---------- */
{
  const code = location.hash.slice(1), linked = decode(code), last = decode(store.get('last')); S.recipe = linked || last || clean(DEFAULT); const g = group();
  const home = /\/world\//.test(document.referrer) && linked; line(g, 'rivet', home ? `Back from the island. ${linked.name} is on the bench.` : code && !linked ? 'That link does not hold a build we can read, so ' + (last ? 'your last build is on the bench.' : 'bolt is on the bench instead.') : linked ? `${linked.name} is on the bench, straight from the link. Tell us what to change.` : last ? `Welcome back. ${last.name} is where you left it.` : 'This is bolt. Tell us what to build, and we change only what you name.');
  save(); openTab('starters'); sync();
  addEventListener('hashchange', () => { const r = decode(location.hash.slice(1)); if (r) apply(r, { kind: 'load' }); else { save(); toast('That link does not hold a build', 'Your robot has not changed.'); } });
  try { start3d(); } catch (x) { console.error(x); W = null; $('back').src = `../assets/world/${S.place}.webp`; trouble('This browser cannot show 3D here. Turn on hardware graphics or try another browser. The chat, the parts and the link still work.'); }
  if (W) { go(S.place, true).then(() => { requestAnimationFrame(tick); drawThumbs().catch((e) => console.warn('part pictures', e)); }); }
  if (W && matchMedia('(pointer:coarse)').matches) $('tip').textContent = 'Drag to turn, pinch to move';
  /* the menu on the other pages leads straight to a tool: ?wallet, ?mint, ?hangar, ?board, ?checkin, ?fuse */
  const want = new URLSearchParams(location.search), to = { wallet: 'hangar', mint: 'robot', hangar: 'hangar', board: 'board', checkin: 'checkin' }, door = Object.keys(to).find((k) => want.has(k));
  if (door || want.has('fuse')) { history.replaceState(null, '', location.pathname + location.hash); if (!door) openFusion({}, $('fuse')); else { openHub(to[door], {}, $('base')); if (door === 'wallet' && !hub.address) hub.connect(); } }
  setTimeout(seenTip, 9000); /* on a phone it lies over the robot's face */
}
globalThis.__clonkbot = Object.freeze({ state: () => ({ code: encode(S.recipe), place: S.place, recent: recent().map(encode), fusion: fusion.state, yaw, zoom, busy: !!trans, thumbs: thumbs.size }), glb: () => makeGlb(S.recipe), png: makePng, wav: () => voiceWav(S.recipe), ask });
