/* The fusion bench: pick two parents, watch their parts fly together, choose one of up to three children. */
import * as THREE from 'three';
import { KEYS, STARTERS, HEX, clean, encode, buildRobot } from './robot.js';
import { fuse, differ } from './fusion.js';
import { findBuild } from './commands.js';
import { SHAPES, pieces, borrow, giveBack, daylight, portrait } from './portraits.js';
import { calm } from './site.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const backOut = (t) => { const c = 1.9, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const X = '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.500 3.500 9 9M12.500 3.500l-9 9"/></svg>';

/* ---------- the stage ---------- */
/* Two parents left and right, one child in the middle. mix(child) plays the fusion and resolves when it is over. */
async function createStage(box) {
  const S = await borrow(), light = daylight(S, { half: 4.6 }), { scene, sun } = light, cam = new THREE.PerspectiveCamera(26, 1.6, 0.5, 80), GAP = 1.72;
  sun.shadow.mapSize.setScalar(Math.min(innerWidth, innerHeight) < 700 ? 1024 : 2048);
  const cv = S.r.domElement; cv.className = 'fuse-view'; cv.tabIndex = 0; cv.setAttribute('role', 'img'); box.prepend(cv);
  const spot = { a: new THREE.Group(), b: new THREE.Group(), c: new THREE.Group() }, bot = { a: null, b: null, c: null }; spot.a.position.x = -GAP; spot.b.position.x = GAP; scene.add(spot.a, spot.b, spot.c);
  const sparks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.055, 6), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.45 }), 120); sparks.frustumCulled = false; sparks.castShadow = true; sparks.count = 0; scene.add(sparks);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.018, 8, 80), new THREE.MeshBasicMaterial({ color: '#f2b648', transparent: true, toneMapped: false })); halo.rotation.x = Math.PI / 2; halo.visible = false; scene.add(halo);
  let live = [], time = 1.4, prev = 0, near = 0, nearTo = 0, play = null, turn = 0, spin = 0, dirty = 2, raf = 0, dead = false;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), C = new THREE.Color();
  function fit() {
    const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; S.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); S.r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = 2;
  }
  function aim() {
    const t = Math.tan((13 * Math.PI) / 180), two = Math.max(3.9 / 2 / t, 6.9 / 2 / t / cam.aspect), one = Math.max(3.75 / 2 / t, 3.4 / 2 / t / cam.aspect), d = mix(two, one, smooth(near)) + 0.6; cam.position.set(0, 1.45 + d * 0.085, d); cam.lookAt(0, 1.5, 0);
  }
  function burst(x, y, n, colour) { for (let i = 0; i < n && live.length < 120; i++) { const a = Math.random() * 6.283; live.push({ p: new THREE.Vector3(x + Math.cos(a) * 0.5, y, Math.sin(a) * 0.5), v: new THREE.Vector3(Math.cos(a) * (0.8 + Math.random() * 2), 1.2 + Math.random() * 2.6, Math.sin(a) * (0.8 + Math.random() * 1.6)), r: Math.random() * 6, w: 6 + Math.random() * 14, life: 0.8 + Math.random() * 0.6, c: colour }); } }
  function fly(dt) {
    live = live.filter((b) => (b.life -= dt) > 0); sparks.count = live.length;
    live.forEach((b, i) => { b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); if (b.p.y < 0.04) { b.p.y = 0.04; b.v.y *= -0.38; b.v.x *= 0.6; b.v.z *= 0.6; } b.r += b.w * dt; sparks.setMatrixAt(i, M.compose(b.p, Q.setFromEuler(E.set(b.r, b.r * 0.7, 0)), V.setScalar(Math.min(1, b.life * 4)))); sparks.setColorAt(i, C.set(b.c)); });
    sparks.instanceMatrix.needsUpdate = true; if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
  }
  function put(k, recipe) { const old = bot[k]; if (old) { spot[k].remove(old.root); old.dispose(); } bot[k] = recipe ? buildRobot(recipe, { detail: matchMedia('(max-width:820px)').matches ? 'mid' : 'high', loose: true }) : null; if (bot[k]) { bot[k].animate(time, { wave: 0, look: 0 }); spot[k].add(bot[k].root); } dirty = 2; }
  const still = { wave: 0, look: 0 };
  function frame(dt) {
    if (!calm) time += dt; if (!drag) { turn += spin * dt; spin *= Math.exp(-3.2 * dt); if (Math.abs(spin) < 0.01) spin = 0; } near = calm ? nearTo : mix(near, nearTo, 1 - Math.exp(-5 * dt)); if (Math.abs(near - nearTo) > 0.001) dirty = 2;
    if (play) play.update(dt); else { for (const [k, dir] of [['a', 0.32], ['b', -0.32], ['c', -0.24]]) if (bot[k]) { spot[k].rotation.y = dir + turn; bot[k].animate(time + (k === 'b' ? 1.7 : 0), { wave: k === 'c' && !calm ? smooth(Math.sin(time * 0.42 + 1) * 1.6 + 0.35) : k === 'c' ? 1 : 0, look: 0 }); } }
    fly(dt); aim(); S.r.render(scene, cam);
  }
  function tick(now) { raf = requestAnimationFrame(tick); if (S.lost) return; const dt = prev ? (now - prev) / 1000 : 0.016; prev = now; if (calm && !dirty && !play && !spin) return; if (dirty) dirty--; frame(Math.min(play ? 0.1 : 0.05, dt)); }
  /* turning by hand */
  let drag = false, lx = 0, lt = 0;
  const on = { pointerdown(e) { if (play) return play.skip(); drag = true; lx = e.clientX; lt = e.timeStamp; spin = 0; cv.setPointerCapture(e.pointerId); }, pointermove(e) { if (!drag) return; const d = (e.clientX - lx) * 0.0085, dt = Math.max(8, e.timeStamp - lt); lx = e.clientX; lt = e.timeStamp; turn += d; spin = mix(spin, (d / dt) * 1000, 0.5); dirty = 2; }, pointerup(e) { drag = false; if (calm || e.timeStamp - lt > 70) spin = 0; spin = clamp(spin, -9, 9); }, pointercancel() { drag = false; spin = 0; }, keydown(e) { const k = { ArrowLeft: -0.18, ArrowRight: 0.18 }[e.key]; if (k) { e.preventDefault(); turn += k; spin = 0; dirty = 2; } } };
  for (const k in on) cv.addEventListener(k, on[k]);
  const ro = new ResizeObserver(() => { fit(); if (!dead && !S.lost) frame(0); }); ro.observe(box); fit(); aim(); S.redraw = () => { if (!dead) frame(0); }; raf = requestAnimationFrame(tick);

  function mixInto(kid) {
    play?.skip(); turn = spin = 0; const from = kid.from, r = kid.recipe; put('c', r); const c = bot.c, late = [], flights = [];
    spot.c.rotation.y = 0; spot.a.visible = spot.b.visible = true; spot.a.scale.setScalar(1); spot.b.scale.setScalar(1);
    return new Promise((over) => {
      const LEAD = 0.42, STEP = 0.27, AIR = 0.62; let t = 0, end = LEAD + SHAPES.length * STEP + AIR + 0.1, closing = false;
      for (const k of ['a', 'b']) bot[k].animate(0, still); c.animate(0, still); const face = (b) => new Set(pieces(b, 'face')), own = (b, k) => { const f = face(b); return pieces(b, k).filter((o) => k === 'face' || !f.has(o)); };
      SHAPES.forEach((k, n) => {
        const at = LEAD + n * STEP, land = own(c, k).map((o) => ({ o, s: o.scale.clone(), p: o.position.clone() })); land.forEach(({ o }) => { o.visible = false; });
        for (const w of from[k] === 'both' ? ['a', 'b'] : from[k] === 'new' ? [] : [from[k]]) own(bot[w], k).forEach((o, i) => flights.push({ o, p: o.position.clone(), s: o.scale.clone(), dx: w === 'a' ? GAP : -GAP, at: at + Math.min(i, 8) * 0.012, gone: false }));
        late.push({ k, at: at + AIR, land, hit: false, fall: from[k] === 'new', y: { drive: 0.4, body: 1.25, arms: 1.3, head: 2.1, addon: 2.2, face: 2 }[k] });
      });
      const settle = () => { for (const f of flights) { f.o.position.copy(f.p); f.o.scale.copy(f.s); f.o.visible = true; } for (const l of late) for (const q of l.land) { q.o.position.copy(q.p); q.o.scale.copy(q.s); q.o.visible = true; } halo.visible = false; spot.a.visible = spot.b.visible = false; spot.a.scale.setScalar(1); spot.b.scale.setScalar(1); };
      play = {
        update(dt) {
          t += dt; const turnIn = 1 - smooth(t / LEAD); spot.a.rotation.y = 0.32 * turnIn; spot.b.rotation.y = -0.32 * turnIn; halo.visible = t > 0.1; halo.position.y = 0.05 + (Math.sin(t * 2.4 - 1.2) * 0.5 + 0.5) * 2.7; halo.material.opacity = Math.min(1, t * 3) * (1 - smooth((t - end + 0.3) / 0.4));
          for (const f of flights) { const k = clamp((t - f.at) / AIR, 0, 1), e = smooth(k); if (k <= 0) continue; f.o.position.set(f.p.x + f.dx * e, f.p.y + Math.sin(e * Math.PI) * 0.75, f.p.z + Math.sin(e * Math.PI) * 0.9); f.o.scale.copy(f.s).multiplyScalar(k >= 1 ? 0.001 : 1 - Math.sin(k * Math.PI) * 0.12); if (k >= 1) f.o.visible = false; }
          for (const l of late) {
            const k = clamp((t - l.at) / 0.3, 0, 1), drop = l.fall ? clamp((t - l.at + 0.45) / 0.45, 0, 1) : 1; if (!l.fall && t < l.at) continue; if (l.fall && drop <= 0) continue;
            if (!l.hit && t >= l.at) { l.hit = true; burst(0, l.y, l.fall ? 22 : l.k === 'face' ? 0 : 9, l.fall ? HEX.GLOW[r.glow] : HEX.PAINT[l.k === 'arms' ? r.accent : r.paint]); }
            for (const q of l.land) { q.o.visible = true; q.o.position.set(q.p.x, q.p.y + (1 - drop * drop) * 3, q.p.z); q.o.scale.copy(q.s).multiplyScalar(k < 1 ? 1 + 0.16 * Math.sin(k * Math.PI) : 1); }
          }
          if (t > end) { if (!closing) { closing = true; nearTo = 1; burst(0, 0.3, 14, '#f2b648'); } const k = smooth((t - end) / 0.55); for (const w of ['a', 'b']) spot[w].scale.setScalar(Math.max(0.001, 1 - k)); spot.c.rotation.y = -0.24 * k; if (k >= 1) play.skip(); }
        },
        skip() { settle(); play = null; nearTo = 1; dirty = 3; over(); },
      };
      if (calm) play.skip();
    });
  }
  return {
    parents(a, b) { play?.skip(); put('a', a); put('b', b); put('c', null); spot.a.visible = spot.b.visible = true; nearTo = 0; turn = spin = 0; dirty = 3; }, mix: mixInto,
    show(kid) { play?.skip(); put('c', kid.recipe); if (!calm) burst(0, 0.4, 10, HEX.PAINT[kid.recipe.paint]); spot.a.visible = spot.b.visible = false; nearTo = 1; },
    skip() { play?.skip(); }, get playing() { return !!play; }, label(t) { cv.setAttribute('aria-label', t); }, onLost(f) { S.gone = f; },
    dispose() { if (dead) return; play?.skip(); dead = true; cancelAnimationFrame(raf); ro.disconnect(); for (const k in on) cv.removeEventListener(k, on[k]); S.redraw = S.gone = null; for (const k in bot) bot[k]?.dispose(); for (const m of [sparks, halo]) { m.geometry.dispose(); m.material.dispose(); } sparks.dispose(); light.dispose(); cv.remove(); cv.removeAttribute('tabindex'); giveBack(); },
  };
}

/* ---------- the dialog ---------- */
/* getRecipe(): the build on the bench. getRecent(): recent builds, newest first. onTake(recipe): put a child on the bench.
   names: { KEY_NAME, label }. hangar(onPick): an element that lists the robots of an address. */
export function createFusion(dialog, { getRecipe, getRecent, onTake, names, hangar, onToggle = () => {} }) {
  let stage = null, loading = null, a, b, slot = 'b', source = 'starters', kids = [], pick = 0, step = 'pick', run = 0, link = '', opener = null;
  const h = el('h2', { id: 'fuse-h', textContent: 'Fusion' }), x = el('button', { type: 'button', className: 'x', onclick: () => dialog.close() }); x.setAttribute('aria-label', 'Close fusion'); x.innerHTML = X;
  const view = el('div', { className: 'fuse-stage' }), tagA = el('p', { className: 'fuse-tag is-a' }), tagB = el('p', { className: 'fuse-tag is-b' }), wait = el('p', { className: 'fuse-wait', textContent: 'Setting up the bench' }), side = el('div', { className: 'fuse-side' }), foot = el('footer', { className: 'fuse-foot' }), said = el('p', { className: 'sr' }); said.setAttribute('role', 'status'); view.append(tagA, tagB, wait);
  dialog.append(el('header', { className: 'fuse-top' }, h, x), view, side, foot, said); dialog.setAttribute('aria-labelledby', 'fuse-h');
  dialog.addEventListener('close', () => { run++; stage?.dispose(); stage = null; side.replaceChildren(); onToggle(false); if (opener?.isConnected) opener.focus({ preventScroll: true }); });
  const card = (r, on, tag, extra = '') => { const c = el('button', { type: 'button', className: 'shot-card' + extra, onclick: on }, portrait(r), el('span', { textContent: r.name })); if (tag) c.append(el('small', { textContent: tag })); return c; };
  const same = (p, q) => encode(p) === encode(q);

  function choose(r) { if (slot === 'a') a = clean(r); else b = clean(r); stage?.parents(a, b); paintPick(); }
  function paintPick() {
    step = 'pick'; dialog.dataset.step = step; tagA.textContent = a.name; tagB.textContent = b.name; stage?.label(`${a.name} on the left and ${b.name} on the right`);
    const held = side.querySelector('.fuse-pair [aria-pressed=true]') && dialog.contains(document.activeElement) ? document.activeElement.dataset.keep : null, top = side.querySelector('.fuse-list')?.scrollTop || 0;
    const who = (k, r, t) => { const e = el('button', { type: 'button', onclick: () => { slot = k; paintPick(); } }, portrait(r), el('span', {}, el('small', { textContent: t }), el('b', { textContent: r.name }))); e.setAttribute('aria-pressed', slot === k); e.dataset.keep = k; return e; };
    const pair = el('div', { className: 'fuse-pair' }, who('a', a, 'First parent'), who('b', b, 'Second parent')); pair.setAttribute('role', 'group'); pair.setAttribute('aria-label', 'Parent to change');
    const tabs = el('div', { className: 'seg' }, ...[['starters', 'Starters'], ['recent', 'Recent'], ['hangar', 'Hangar'], ['link', 'Link']].map(([k, t]) => { const e = el('button', { type: 'button', textContent: t, onclick: () => { source = k; paintPick(); } }); e.setAttribute('aria-pressed', source === k); e.dataset.keep = 's-' + k; return e; })); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Where to pick from');
    let list = side.querySelector('.fuse-list'); const keep = list?.dataset.source === source && source !== 'recent' ? list : null; if (!keep) { list = el('div', { className: 'fuse-list' }); list.dataset.source = source; fill(list); }
    for (const c of list.querySelectorAll('.shot-card')) if (c.build) c.setAttribute('aria-pressed', same(c.build, slot === 'a' ? a : b));
    side.replaceChildren(pair, tabs, list); if (keep) list.scrollTop = top;
    const few = differ(a, b).length < 2, go = el('button', { type: 'button', className: 'btn btn-primary', id: 'fuse-go', textContent: 'Fuse', disabled: few, onclick: start }), note = el('p', { textContent: few ? 'These two are almost the same robot. Pick two that differ in at least two parts.' : 'Every part comes from one parent. About one child in eight gets a surprise part neither of them has.' }); foot.replaceChildren(note, go);
    if (held) side.querySelector(`[data-keep="${held}"]`)?.focus({ preventScroll: true });
  }
  function fill(list) {
    const grid = (rs, tag) => { const g = el('div', { className: 'shot-grid' }, ...rs.map((r) => { const c = card(r, () => choose(r), tag?.(r)); c.build = clean(r); c.dataset.keep = 'c-' + encode(r); return c; })); return g; };
    if (source === 'starters') list.append(grid(STARTERS));
    else if (source === 'recent') { const now = getRecipe(), rs = [now, ...getRecent().filter((r) => !same(r, now))]; list.append(grid(rs, (r) => (same(r, now) ? 'On the bench' : ''))); if (rs.length < 2) list.append(el('p', { className: 'quiet', textContent: 'Builds you make in this browser show up here, up to 24 of them.' })); }
    else if (source === 'hangar') list.append(hangar((r) => choose(r)));
    else { const i = el('input', { value: link, placeholder: 'bolt-000100000', autocomplete: 'off', spellcheck: false, maxLength: 300, id: 'fuse-link' }), bad = el('p', { className: 'bad', hidden: true }); bad.setAttribute('role', 'alert'); i.autocapitalize = 'off';
      list.append(el('form', { className: 'ask', onsubmit: (e) => { e.preventDefault(); link = i.value.trim(); const r = findBuild(link, getRecent()); bad.hidden = !!r; if (r) choose(r); else bad.textContent = 'That does not hold a build. A code looks like bolt-000100000.'; } }, el('label', { htmlFor: 'fuse-link', textContent: 'Paste a workshop link or a build code' }), el('div', {}, i, el('button', { type: 'submit', className: 'btn btn-plain', textContent: 'Use it' })), bad)); }
  }
  async function start() {
    const id = ++run; kids = fuse(a, b, { seed: crypto.getRandomValues(new Uint32Array(1))[0] }); pick = 0; if (!kids.length) return; step = 'mix'; dialog.dataset.step = step; stage?.parents(a, b); tagA.textContent = a.name; tagB.textContent = b.name;
    const skip = el('button', { type: 'button', className: 'btn btn-plain', textContent: 'Skip', onclick: () => stage?.skip() }); side.replaceChildren(el('div', { className: 'fuse-mixing' }, el('b', { textContent: `${a.name} + ${b.name}` }), el('p', { textContent: 'Parts are flying. Tap the picture to skip ahead.' }))); foot.replaceChildren(el('p'), skip); skip.focus({ preventScroll: true });
    if (stage) await stage.mix(kids[0]); if (id === run && dialog.open) paintDone(true);
  }
  function paintDone(first) {
    step = 'done'; dialog.dataset.step = step; const k = kids[pick], r = k.recipe; stage?.label(`${r.name}, a child of ${a.name} and ${b.name}`);
    const row = el('div', { className: 'fuse-kids' }, ...kids.map((q, i) => { const c = card(q.recipe, () => { if (pick === i) return; pick = i; stage?.show(kids[i]); paintDone(); side.querySelectorAll('.fuse-kids button')[i].focus({ preventScroll: true }); }, q.surprise ? 'Surprise part' : ''); c.setAttribute('aria-pressed', i === pick); return c; })); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Children');
    const parts = el('dl', { className: 'fuse-from' }); for (const key of KEYS) { const w = k.from[key], d = el('dd', {}, el('b', { textContent: names.label(r[key]) }), ' ', el('small', { textContent: w === 'both' ? 'both parents' : w === 'new' ? 'surprise' : (w === 'a' ? a : b).name })); d.className = 'w-' + w; parts.append(el('div', {}, el('dt', { textContent: names.KEY_NAME[key] }), d)); }
    side.replaceChildren(el('div', { className: 'fuse-head' }, el('h3', { textContent: r.name }), el('p', { textContent: kids.length > 1 ? `Pick one of ${kids.length}, or fuse again for new ones.` : 'These parents are so alike that only one new robot is possible this time.' })), row, parts);
    const take = el('button', { type: 'button', className: 'btn btn-primary', id: 'fuse-take', textContent: 'Put it on the bench', onclick: () => { const r2 = kids[pick].recipe; dialog.close(); onTake(r2, a, b); } });
    foot.replaceChildren(el('button', { type: 'button', className: 'btn btn-plain', textContent: 'Fuse again', id: 'fuse-again', onclick: start }), el('button', { type: 'button', className: 'btn btn-plain', textContent: 'Other parents', id: 'fuse-back', onclick: () => { run++; stage?.parents(a, b); paintPick(); side.querySelector('[data-keep=b]')?.focus({ preventScroll: true }); } }), take);
    if (first) { take.focus({ preventScroll: true }); said.textContent = `${kids.length} ${kids.length === 1 ? 'child' : 'children'}. The first is ${r.name}.`; }
  }
  /* opens with the bench robot as the first parent unless one is given */
  async function open(want = {}, from = document.activeElement) {
    a = clean(want.a || getRecipe()); const others = [...getRecent(), ...STARTERS].map(clean).filter((r) => differ(a, r).length > 1); b = clean(want.b || (b && differ(a, b).length > 1 ? b : others.find((r) => r.name !== a.name) || STARTERS[1])); slot = 'b'; source = 'starters'; opener = from; said.textContent = ''; run++;
    side.replaceChildren(); paintPick(); if (!dialog.open) dialog.showModal(); onToggle(true); $go()?.focus({ preventScroll: true }); wait.textContent = 'Setting up the bench'; wait.hidden = false;
    if (!stage) try { loading ||= createStage(view); const s = await loading; loading = null; if (!dialog.open) return s.dispose(); if (stage) return; stage = s; s.onLost(() => { stage?.dispose(); stage = null; wait.textContent = 'The 3D view stopped, but fusion still works.'; wait.hidden = false; }); wait.hidden = true; if (step === 'done') s.show(kids[pick]); else s.parents(a, b); }
    catch (e) { loading = null; console.warn('fusion stage', e); wait.textContent = 'No 3D view in this browser, but fusion still works.'; }
  }
  const $go = () => foot.querySelector('#fuse-go');
  return { open, get state() { return { step, a: a && encode(a), b: b && encode(b), kids: kids.map((k) => k.code), pick, playing: !!stage?.playing, stage: !!stage }; } };
}
