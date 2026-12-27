/* The shelf: filters, search and picking are real; between visits a demo plays pick, drop and twist by itself.
   The parts engine is loaded only when a visitor sends a twist, since that is the first moment it is needed. */
import { calm, onScreen, can3d } from './site.js';
const app = document.querySelector('.lib-app'), $ = (s, e = app) => e.querySelector(s), $$ = (s, e = app) => [...e.querySelectorAll(s)];
const shelf = $('.lib-shelf'), tiles = $$('.lib-tile'), chips = $$('.lib-chip'), none = $('.lib-none'), count = $('[data-count]'), toggle = $('.lib-toggle'), live = $('[data-live]');
const seg = $('.lib-seg'), steps = $$('.lib-seg li:not(.lib-thumb)'), stage = $('.lib-stage'), cards = $$('.lib-card'), wires = $$('.lib-wires path'), open = $('.lib-open');
const log = $('.lib-log'), form = $('.lib-form'), at = $('.lib-at'), send = $('.lib-send'), find = $('.lib-search input'), say = $('.lib-form input');
const you = $('.lib-you'), bot = $('.lib-bot'), fly = $('.lib-fly'), SHOT = 'assets/render/';
const nameOf = (t) => $('a', t).hash.slice(1).split('-')[0], codeOf = (t) => $('a', t).hash.slice(1), tile = (n) => tiles.find((t) => nameOf(t) === n);

/* each twist is a sentence the studio's own parser understands, and gives the robot shown */
const STORIES = [
  ['scout_bot', 'scout', [['rescue_bot', 'Make it a red rescue bot with a light bar.', 'Dab', 'Paint, add-on', '125,036', 'rescue_bot'], ['sky_rescue', 'Give it wings and let it hover.', 'Rivet', 'Drive, add-on', '101,534', 'rescue_bot']]],
  ['bolt', 'bolt', [['night_bolt', 'Paint it black.', 'Dab', 'Paint', '135,366', 'bolt'], ['horned_bolt', 'Add horns and give it red eyes.', 'Rivet', 'Add-on, glow', '140,838', 'bolt']]],
  ['moss_hauler', 'hauler', [['sea_hauler', 'Repaint it ocean blue.', 'Dab', 'Paint', '137,674', 'sea_hauler'], ['deep_hauler', 'Add a jetpack and a drill arm.', 'Rivet', 'Add-on, arms', '146,454', 'sea_hauler']]],
];

/* ---------- clockwork: naps stop counting off screen, and a new run cancels the old one ---------- */
const STOP = Symbol('stop'); let run = 0, on = false, wake = () => {}, held = false, picked = null, dropped = null, idle = 0;
async function nap(ms, id) {
  for (let left = ms; left > 0; left -= 40) { await new Promise((r) => setTimeout(r, Math.min(40, left))); if (id !== run) throw STOP; while (!on) { await new Promise((r) => (wake = r)); if (id !== run) throw STOP; } }
}
onScreen(app, (v) => { on = v; if (v) wake(); $$('video').forEach((q) => (v ? q.play().catch(() => {}) : q.pause())); }, '-12% 0px');

/* ---------- small pieces ---------- */
const box = (el) => { const a = app.getBoundingClientRect(), b = el.getBoundingClientRect(); return { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height }; };
const move = (el, x, y, ms = 800, s = 1) => { el.style.setProperty('--t', ms + 'ms'); el.style.transform = `translate(${x}px,${y}px) scale(${s})`; };
const step = (i) => { seg.style.setProperty('--i', i); steps.forEach((s, k) => { s.classList.toggle('on', k === i); k === i ? s.setAttribute('aria-current', 'step') : s.removeAttribute('aria-current'); }); };
function film(holder, name) {
  if (calm || $('video', holder)) return; const v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.preload = 'auto'; v.tabIndex = -1; v.setAttribute('aria-hidden', 'true');
  v.onplaying = () => v.classList.add('on'); v.onerror = () => v.remove(); v.src = SHOT + name + '.mp4'; holder.append(v); if (on) v.play().catch(() => {});
}
function unfilm(holder) { const v = $('video', holder); if (!v) return; v.classList.remove('on'); setTimeout(() => { v.pause(); v.removeAttribute('src'); v.remove(); }, 260); }
const mark = (t) => tiles.forEach((q) => { const y = q === t; if (q.classList.contains('is-on') && !y) unfilm($('.lib-pic', q)); q.classList.toggle('is-on', y); if (y) film($('.lib-pic', q), nameOf(q)); $('a', q).setAttribute('aria-pressed', y); });
const ghost = (input, text) => { const f = input.parentNode, g = f.lastElementChild; f.classList.toggle('is-ghost', text != null); g.textContent = text || ''; g.scrollLeft = 1e4; };
async function type(input, text, id) { for (let i = 1; i <= text.length; i++) { ghost(input, text.slice(0, i)); await nap(text[i - 1] === ' ' ? 62 : 38, id); } }
const line = (cls, ...parts) => { const p = document.createElement('p'); p.className = cls; for (const s of parts) p.append(s); log.append(p); while (log.children.length > 6) log.firstChild.remove(); return p; };
const span = (t) => Object.assign(document.createElement('span'), { textContent: t }), dot = () => document.createElement('i');

function card(i, name, a, b, wire) {
  const c = cards[i], s = $('.lib-shot', c), img = (n) => `<img src="${SHOT}${n}.webp" alt="" width="960" height="720">`;
  s.innerHTML = (wire ? img(wire + '-wire') : '') + `<div class="lib-wipe"><div>${img(name)}</div></div><i class="lib-scan"></i>`;
  $('.lib-cn', c).textContent = name + '.glb'; const m = $('.lib-cm', c); m.replaceChildren(span(a), span(b)); return c;
}
/* the finished picture slides in while its frame slides the other way, so it is uncovered, not moved */
function wipe(c, ms) {
  const w = $('.lib-wipe', c), o = { duration: ms, easing: 'linear', fill: 'both' }, a = [
    w.animate([{ transform: 'translateX(-100%)' }, { transform: 'none' }], o), w.firstChild.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], o),
    $('.lib-scan', c).animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(100%)', opacity: 1, offset: 0.98 }, { transform: 'translateX(100%)', opacity: 0 }], o)]; return a;
}
/* a visitor's own twist, drawn once in the light the shelf pictures were taken in, on a canvas that is then thrown away */
let twist = 0;
async function snap(R, recipe) {
  const [T, { RoomEnvironment }] = await Promise.all([import('three'), import('three/addons/environments/RoomEnvironment.js')]), r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(960, 578); r.shadowMap.enabled = true; r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 0.92;
  const s = new T.Scene(), pm = new T.PMREMGenerator(r), room = new RoomEnvironment(), env = pm.fromScene(room, 0.04), b = R.buildRobot(recipe), f = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ color: '#2a2116', opacity: 0.3 })), k = new T.PerspectiveCamera(25, 960 / 578, 0.1, 60);
  R.studioLights(s, { env: env.texture, rim: '#ffe9c4', envIntensity: 0.55, key: 2.9 }).children[0].shadow.mapSize.set(2048, 2048); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; k.position.set(0, 2.1, 9.4); k.lookAt(0, 1.5, 0); b.root.rotation.y = -0.12; b.animate(1.9, { wave: 1, look: 0 }); s.add(b.root, f); r.render(s, k);
  const out = { url: r.domElement.toDataURL('image/png'), tris: b.tris.toLocaleString('en-US') }; b.dispose(); env.dispose(); pm.dispose(); room.dispose?.(); r.dispose(); r.forceContextLoss(); return out;
}
async function showTwist(R, recipe) {
  const me = ++twist, id = run, c = cards[0]; if (!can3d()) return; const { url, tris } = await snap(R, recipe).catch(() => ({})); if (!url || me !== twist || id !== run || !picked) return;
  const s = $('.lib-shot', c), was = $('.lib-wipe img', s) || $('img', s), old = was.cloneNode(), box = document.createElement('div'), pic = Object.assign(new Image(960, 578), { alt: '', src: url }); await pic.decode().catch(() => {}); if (me !== twist || id !== run) return;
  box.className = 'lib-wipe'; box.append(document.createElement('div')); box.firstChild.append(pic); pic.style.background = `linear-gradient(#fff,color-mix(in srgb,${R.HEX.PAINT[recipe.paint]} 24%,#f7f4ed) 62%,#fbf8f1)`; old.style.background = was.style.background; s.replaceChildren(old, box, Object.assign(document.createElement('i'), { className: 'lib-scan' }));
  $('.lib-cn', c).textContent = recipe.name + '.glb'; $('.lib-cm', c).replaceChildren(span('Your twist'), span(tris + ' tris')); at.textContent = `@${recipe.name}.glb`; if (!calm) wipe(c, 1200);
}
const veil = (c) => { const a = wipe(c, 1e3); a.forEach((x) => { x.pause(); x.currentTime = 0; }); $('.lib-scan', c).getAnimations()[0].cancel(); return () => a.forEach((x) => x.cancel()); };

/* arrows and the centred first card are worked out from where the cards really sit */
let solo = false;
function place() {
  const p = cards.map((c) => ({ x: c.offsetLeft, y: c.offsetTop, w: c.offsetWidth, h: c.offsetHeight })), [a, b, c] = p, W = stage.clientWidth, H = stage.clientHeight; if (!W) return;
  const x0 = a.x + a.w + 5, y0 = a.y + a.h * 0.5, x1 = b.x - 6, y1 = b.y + b.h * 0.42, m = (x0 + x1) / 2, cx = b.x + b.w / 2, t = b.y + b.h + 3, u = c.y - 4;
  /* on a phone the cards sit too close for a sideways curve, so the arrow leaves from the top */
  const ax = a.x + a.w * 0.5; wires[0].setAttribute('d', x1 - x0 < 44 ? `M${ax} ${a.y - 5}C${ax} ${y1 + 8} ${ax + 14} ${y1} ${x1} ${y1}M${x1 - 5} ${y1 - 4}L${x1} ${y1}l-5 4` : `M${x0} ${y0}C${m + 8} ${y0} ${m - 8} ${y1} ${x1} ${y1}M${x1 - 5} ${y1 - 4}L${x1} ${y1}l-5 4`);
  wires[1].setAttribute('d', `M${cx} ${t}V${u}M${cx - 4} ${u - 5}L${cx} ${u}l4 -5`);
  const s = Math.min(1.36, (H - 150) / a.h), top = 56 + (H - 56 - (open.hidden ? 8 : 70) - a.h * s) / 2;
  cards[0].style.transform = solo ? `translate(${W / 2 - a.x - a.w / 2}px,${top - a.y + (a.h * (s - 1)) / 2}px) scale(${s})` : '';
}
new ResizeObserver(place).observe(stage);

function blank() {
  cards.forEach((c) => { c.classList.remove('on', 'is-hot'); unfilm($('.lib-shot', c)); }); wires.forEach((w) => w.classList.remove('on')); open.hidden = true;
  log.replaceChildren(); at.textContent = ''; ghost(find, null); ghost(say, null); shelf.classList.remove('is-dim'); mark(null); [you, bot, fly].forEach((e) => e.classList.remove('on')); dropped = null;
}
/* carries a copy of the tile over to the canvas and leaves it there as the first card */
async function carry(t, id, hand) {
  const a = box(t), n = nameOf(t);
  card(0, n, 'Library', 'Free'); stage.classList.add('is-cut'); solo = true; place(); void stage.offsetWidth;
  const b = box(cards[0]), c = t.cloneNode(true); c.removeAttribute('data-q'); c.className = 'lib-copy'; c.style.width = a.w + 'px'; $('a', c).tabIndex = -1; $('video', c)?.remove(); fly.replaceChildren(...c.childNodes); fly.style.width = a.w + 'px';
  move(fly, a.x, a.y, 0); void fly.offsetWidth; fly.classList.add('on'); if (hand) { await nap(260, id); step(1); }
  const s = b.w / a.w, ms = hand ? 1100 : 620; move(fly, b.x, b.y, ms, s); if (hand) move(you, b.x + b.w * 0.62, b.y + b.h * 0.6, ms);
  await nap(ms, id); cards[0].classList.add('on', 'is-hot'); fly.classList.remove('on'); film($('.lib-wipe>div', cards[0]), n); dropped = t; at.textContent = `@${n}.glb`;
  await nap(420, id); cards[0].classList.remove('is-hot'); stage.classList.remove('is-cut');
}

/* ---------- the demo ---------- */
async function story([name, query, twists], id) {
  const t = tile(name); blank(); step(0); solo = true; await nap(700, id);
  await type(find, query, id); mark(t); shelf.classList.add('is-dim');
  if (shelf.scrollWidth > shelf.clientWidth + 8) shelf.scrollTo({ left: t.offsetLeft - shelf.offsetLeft - 12, behavior: 'smooth' });
  const s = box(stage); move(you, s.x + s.w * 0.3, s.y + s.h * 0.55, 0); void you.offsetWidth; await nap(420, id); you.classList.add('on');
  const b = box(t); move(you, b.x + b.w * 0.6, b.y + b.h * 0.5, 850); await nap(1000, id);
  await carry(t, id, true); shelf.classList.remove('is-dim'); mark(null); ghost(find, null); await nap(250, id); you.classList.remove('on'); step(2); await nap(450, id);
  for (const [i, [to, words, who, what, tris, wire]] of twists.entries()) {
    await type(say, words, id); await nap(380, id); send.classList.add('is-hit'); await nap(150, id); send.classList.remove('is-hit'); ghost(say, null);
    line('lib-say', words); const p = line('lib-did is-busy', dot(), span(`Building ${to}.glb`));
    if (!i) { solo = false; place(); }
    const c = card(i + 1, to, 'Building', '', wire), lift = veil(c), q = box(c); bot.className = `lib-bot a-${who.toLowerCase()}`; bot.lastElementChild.textContent = who;
    move(bot, q.x + q.w * 0.2, q.y + q.h + 24, 0); void bot.offsetWidth; bot.classList.add('on'); move(bot, q.x + q.w * 0.68, q.y + q.h * 0.62, 750); await nap(650, id);
    c.classList.add('on', 'is-hot'); wires[i].classList.add('on'); await nap(950, id);
    lift(); wipe(c, 1700); await nap(1700, id); c.classList.remove('is-hot'); film($('.lib-wipe>div', c), to); $('.lib-cm', c).replaceChildren(span(what), span('by crew'));
    p.className = 'lib-did'; p.replaceChildren(dot(), span(to + '.glb'), span(tris + ' tris')); at.textContent = `@${to}.glb`; await nap(500, id); bot.classList.remove('on'); await nap(i ? 3400 : 900, id);
  }
  dropped = null; cards.forEach((c) => c.classList.remove('on')); wires.forEach((w) => w.classList.remove('on')); await nap(450, id);
}
let next = 0;
async function demo() {
  const id = ++run; clearTimeout(idle); held = false; picked = null; toggle.textContent = 'Pause demo';
  try { for (;;) { await story(STORIES[next % STORIES.length], id); next++; } } catch (e) { if (e !== STOP) throw e; }
}
/* the visitor takes over: whatever robot was already on the canvas stays, ready to open */
function yieldDemo(keep = true) {
  if (held) return; held = true; run++; const t = keep && dropped; blank(); stage.classList.remove('is-cut'); toggle.textContent = 'Play demo'; step(0); if (t) settle(t); rest();
}
/* left alone with nothing in hand, the demo comes back */
function rest() { clearTimeout(idle); idle = setTimeout(() => { if (held && !picked && !find.value && !say.value && !app.contains(document.activeElement) && chips[0].ariaPressed === 'true') demo(); else if (held && !stopped) rest(); }, 20000); }
let stopped = false;

/* the still picture shown to reduced motion gives way once a robot is really picked */
const clear = () => { if (stage.classList.contains('is-js')) return; stage.classList.add('is-js'); wires.forEach((w) => w.classList.remove('on')); };
function settle(t) {
  clear();
  picked = t; const n = nameOf(t); mark(t); solo = true; open.hidden = false; open.href = 'app/index.html#' + codeOf(t); open.textContent = `Open ${n} in the workshop`;
  if (!cards[0].classList.contains('on')) { card(0, n, 'Library', 'Free'); stage.classList.add('is-cut'); place(); cards[0].classList.add('on'); film($('.lib-wipe>div', cards[0]), n); requestAnimationFrame(() => stage.classList.remove('is-cut')); }
  place(); at.textContent = `@${n}.glb`; step(2); live.textContent = `${n} is on the canvas. Open it in the workshop, or say what to change.`;
}
async function pick(t, byKey) {
  yieldDemo(false); clearTimeout(idle); const id = ++run; clear(); blank(); picked = t; mark(t); step(1); open.hidden = false; open.style.visibility = 'hidden';
  const r = stage.getBoundingClientRect(); if (r.bottom > innerHeight || r.top < 60) $('.lib-canvas').scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  try { if (!calm) await carry(t, id); } catch (e) { if (e !== STOP) throw e; return; } finally { open.style.visibility = ''; }
  settle(t); if (byKey) open.focus({ preventScroll: true });
}

/* ---------- the visitor's hands ---------- */
let kind = '';
function sift() {
  const w = find.value.toLowerCase().replace(/_/g, ' ').split(/\s+/).filter(Boolean); let n = 0;
  for (const t of tiles) { const hay = ` ${nameOf(t).replace(/_/g, ' ')} ${t.dataset.kind.toLowerCase()} ${t.dataset.q} glb`, ok = (!kind || t.dataset.kind === kind) && w.every((x) => hay.includes(' ' + x)); t.hidden = !ok; n += ok; }
  none.hidden = n > 0; shelf.hidden = !n; count.textContent = `Showing ${n} of ${tiles.length}`; shelf.scrollLeft = 0;
}
chips.forEach((c) => c.addEventListener('click', () => { yieldDemo(); kind = c.dataset.kind; chips.forEach((q) => q.setAttribute('aria-pressed', q === c)); sift(); }));
find.addEventListener('input', () => { yieldDemo(); sift(); });
app.addEventListener('focusin', (e) => { if (e.target !== toggle && e.target.closest('input,button,a')) yieldDemo(); });
toggle.addEventListener('click', () => { if (held) { stopped = false; find.value = say.value = ''; chips[0].click(); demo(); } else { yieldDemo(); stopped = true; clearTimeout(idle); } });
tiles.forEach((t) => {
  const a = $('a', t), pic = $('.lib-pic', t), n = nameOf(t); a.setAttribute('role', 'button'); a.setAttribute('aria-pressed', 'false'); a.draggable = false;
  a.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); pick(t, e.detail === 0); });
  a.addEventListener('keydown', (e) => { if (e.key === ' ') { e.preventDefault(); a.click(); } });
  const off = () => { if (!t.classList.contains('is-on')) unfilm(pic); }; a.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && film(pic, n)); a.addEventListener('pointerleave', off); a.addEventListener('focus', () => film(pic, n)); a.addEventListener('blur', off);
});
form.addEventListener('submit', async (e) => {
  e.preventDefault(); const words = say.value.trim(); if (!words) return say.focus(); yieldDemo(); say.value = ''; if (!picked) { log.replaceChildren(); settle(tile('bolt')); } line('lib-say', words); const p = line('lib-did is-busy', dot(), span('Reading your twist')), id = run;
  try {
    const m = await import('./robot.js'); if (id !== run) return; const base = m.decode(open.hidden ? '' : open.hash.slice(1)) || m.DEFAULT, { recipe, changed } = m.parsePrompt(words, base); p.className = 'lib-did';
    const label = { addon: 'add-on' }, list = changed.map((k) => (k === 'name' ? `name ${recipe.name}` : `${label[k] || k} ${recipe[k] === 'lightbar' ? 'light bar' : recipe[k]}`)).join(', ');
    p.replaceChildren(dot(), span(changed.length ? `Changed: ${list}` : 'No part named there. Try a colour, wings, horns, wheels or a drill.')); if (changed.length) { open.hidden = false; open.href = 'app/index.html#' + m.encode(recipe); open.textContent = 'Open your build in the workshop'; if (picked) place(); showTwist(m, recipe); }
    live.textContent = p.textContent;
  } catch { p.className = 'lib-did'; p.replaceChildren(dot(), span('That did not load. Open the workshop and say it there.')); open.hidden = false; open.href = 'app/index.html'; open.textContent = 'Open the workshop'; }
});

/* ---------- start ---------- */
if (calm) { held = true; place(); wires.forEach((w) => w.classList.add('on')); step(2); } else { stage.classList.add('is-js'); toggle.hidden = false; demo(); }
