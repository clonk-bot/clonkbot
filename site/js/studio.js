/* The studio demo: a scripted project on a canvas. The camera is one transform on the world layer. Three builds stand side by side in
   the data; a story shows one of them as finished work on the left and has the crew make the next one on the right. */
import { calm, thrifty, sleep, onScreen } from './site.js';

const stage = document.getElementById('studio-stage');
if (stage) run();

function run() {
  const $ = (s, e = stage) => e.querySelector(s), $$ = (s, e = stage) => [...e.querySelectorAll(s)];
  const make = (tag, cls = '', html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
  const ico = (n) => `<svg class="ico"><use href="#i-${n}"/></svg>`, R = 'assets/render/', PLACE = 'assets/world/';
  const app = $('.studio-app'), vp = $('.studio-vp'), world = $('.studio-world'), log = $('.studio-log'), lines = $('.studio-log-in'), comp = $('.studio-composer'), input = $('.studio-input'), zoomEl = $('.studio-zoom'), chatPane = $('.studio-chat'), canvasPane = $('.studio-canvas');
  const phone = matchMedia('(max-width:900px)');
  const PAINT = { cream: '#e9dfcb', amber: '#f0a62c', red: '#cf3a2b', mint: '#58b79c', blue: '#3f78d8' }, GLOW = { amber: '#ffc04d', blue: '#7cc0ff', white: '#f7f4ea' };

  /* ---------- the project: three builds ---------- */
  const BUILDS = [
    { v: 'v0.1', film: 'film-road', place: 'road', code: 'bolt-000100000',
      ask: 'Make a friendly cream robot on tank treads. Put it on a country road with a scout.',
      plan: ['A cream robot on treads', 'A scout to ride along', 'A wave and a hello', 'A road in daylight'],
      paint: ['cream_amber', ['cream', 'amber'], 'amber'], mesh: ['bolt', '135,366', 'wire'], motion: ['scout_roll', 'scout_bot'], voice: ['hello_bolt', 3], extra: ['Place', 'country_road', PLACE + 'road-m.webp', 'Poly Haven, CC0'],
      recipe: ['tube', 'barrel', 'treads', 'hand', 'none', 'cream, amber'],
      rows: [['mesh', 'bolt.glb', '135,366 tris'], ['mesh', 'scout_bot.glb', '119,104 tris'], ['anim', 'scout_roll', '3.0 s'], ['audio', 'hello_bolt.wav', 'WAV'], ['lib', 'country_road', 'CC0']] },
    { v: 'v0.2', film: 'film-duo', place: 'meadow', code: 'rescue_bot-102134263',
      ask: 'Add a red rescue bot and a blue courier. Have a medic fly behind them.', name: 'rescue_bot',
      plan: ['A red rescue bot', 'A blue courier', 'A medic in the air', 'All three on the road'],
      paint: ['rescue_red', ['red', 'cream'], 'blue'], mesh: ['rescue_bot', '125,036', 'wire'], motion: ['medic_hover', 'sky_medic'], voice: ['rescue_call', 8], extra: ['Starter', 'blue_courier', R + 'blue_courier.webp', 'Starter robot'],
      recipe: ['dome', 'barrel', 'wheels', 'hand', 'lightbar', 'red, cream'],
      rows: [['mesh', 'rescue_bot.glb', '125,036 tris'], ['image', 'rescue_red', '2 coats'], ['anim', 'medic_hover', '3.0 s'], ['audio', 'rescue_call.wav', 'WAV'], ['lib', 'blue_courier', 'Starter']],
      ready: 'v0.2 is ready to drive. Exports are <b>free</b>, and you can stamp it on Base.' },
    { v: 'v0.3', film: 'film-beach', place: 'beach', code: 'moss_hauler-310051361',
      ask: 'Take the courier to the beach. Bring a big mint hauler on treads.', name: 'moss_hauler',
      paint: ['sea_mint', ['mint', 'cream'], 'white'], mesh: ['moss_hauler', '137,674', 'clay'], motion: ['courier_wave', 'blue_courier'], voice: ['low_tide', 14], extra: ['Place', 'sunny_beach', PLACE + 'beach-m.webp', 'Poly Haven, CC0'],
      recipe: ['bucket', 'crate', 'treads', 'claw', 'dish', 'mint, cream'],
      rows: [['mesh', 'moss_hauler.glb', '137,674 tris'], ['image', 'sea_mint', '2 coats'], ['anim', 'courier_wave', '3.0 s'], ['audio', 'low_tide.wav', 'WAV'], ['lib', 'sunny_beach', 'CC0']],
      ready: 'v0.3 is ready to drive. The first two builds are still on the canvas.' },
  ];

  /* ---------- cards ---------- */
  const film = (src, poster, w, h) => `<img src="${R + poster}.webp" alt="" width="${w}" height="${h}" decoding="async"><video muted loop playsinline preload="none" data-src="${R + src}.mp4"></video>`;
  const wave = (seed) => { let h = '', s = seed; for (let i = 0; i < 34; i++) { s = (s * 73 + 41) % 997; const env = Math.sin(((i % 12) + 1) / 13 * Math.PI) * (0.55 + 0.45 * Math.sin(i / 34 * Math.PI)); h += `<i style="--i:${i};--h:${Math.max(0.06, env * (0.45 + 0.55 * s / 997)).toFixed(2)}"></i>`; } return `<div class="studio-wave">${h}</div>`; };
  const track = (name, top, xs) => `<p style="top:${top}px"><span>${name}</span>${xs.map((x, i) => `<i style="--x:${x}%;--i:${i}"></i>`).join('')}</p>`;
  const KEYS = `<div class="studio-keys">${track('body', 8, [2, 34, 66, 96])}${track('head', 18, [2, 24, 50, 76, 96])}${track('arm', 28, [12, 42, 58, 88])}<div class="studio-head"></div></div>`;
  const W = 200, H = 196, GX = 34, GY = 36, SPAN = 1290, BX = 3 * W + 2 * GX + 92, BY = 82, BW = 360, BH = 250.5;
  const at = (c, r) => [c * (W + GX), r * (H + GY)];
  let sides = [], links = [], story = 0;

  function card(side, id, k, kind, x, y, media, name, sub, by, right = '') {
    const e = make('div', `studio-card k-${k}${by ? ' a-' + by : ''}`, `<div class="studio-media"><span class="studio-kind">${kind}</span>${media}</div><div class="studio-foot"><b>${name}</b><p><span class="studio-sub">${sub}</span><em>${right}</em></p></div>`);
    e.style.left = side.x + x + 'px'; e.style.top = y + 'px'; world.append(e);
    const big = k === 'build'; side.c[id] = { el: e, sub, x: side.x + x, y, w: big ? BW : W, h: big ? BH : H };
  }
  function buildSide(b, x) {
    const s = { b, x, c: {}, links: [] }, p = b.paint, m = b.mesh;
    const raw = m[2] === 'wire' ? `<div class="studio-raw"><img src="${R + m[0]}-wire.webp" alt=""></div>` : `<div class="studio-raw is-clay"><img src="${R + m[0]}.webp" alt=""></div>`;
    card(s, 'paint', 'image', 'Paint', ...at(0, 0), `<div class="studio-paint">${[...p[1].map((n) => [n, PAINT[n]]), ['glow', GLOW[p[2]]]].map(([n, c], i) => `<i style="--c:${c};--i:${i}"><span>${n}</span></i>`).join('')}</div>`, p[0], 'Dab, 2 coats', 'dab', 'Free');
    card(s, 'mesh', 'mesh', 'Mesh', ...at(1, 0), film(m[0], m[0], 960, 720) + raw + '<div class="studio-scan"></div>', m[0] + '.glb', `Rivet, ${m[1]} tris`, 'rivet', 'Free');
    card(s, 'recipe', 'code', 'Recipe', ...at(2, 0), `<pre class="studio-code">${['head', 'body', 'drive', 'arms', 'addon', 'paint'].map((n, i) => `<span style="--i:${i}"><b>${n}</b>${b.recipe[i]}</span>`).join('')}<span style="--i:6"><u>#${b.code}</u></span></pre>`, 'recipe', 'The whole build in a link', 'rivet', 'Free');
    card(s, 'voice', 'audio', 'Voice', ...at(0, 1), wave(b.voice[1]), b.voice[0] + '.wav', 'Chirp, from the parts', 'chirp', 'Free');
    card(s, 'motion', 'anim', 'Motion', ...at(1, 1), film(b.motion[1], b.motion[1], 960, 720) + KEYS, b.motion[0], 'Servo, a 3 s loop', 'servo', 'Free');
    card(s, 'extra', 'lib', b.extra[0], ...at(2, 1), `<img src="${b.extra[2]}" alt="" decoding="async">`, b.extra[1], b.extra[3], 'dab', 'Free');
    card(s, 'build', 'build', 'Build', BX, BY, `<span class="studio-playable"><svg><use href="#i-play"/></svg>PLAYABLE</span>${film(b.film, b.film, 1920, 1080)}<video muted playsinline preload="none"></video>`, 'Road crew ' + b.v, 'Drive it, export it or stamp it', '', '');
    return s;
  }

  /* ---------- arrows: a line that draws itself and a head that lands with it ---------- */
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'studio-links');
  function arrow(side, d, x, y, turn = 0, delay = 0) {
    const g = document.createElementNS(NS, 'g'); g.style.setProperty('--d', delay + 's');
    g.innerHTML = `<path class="l" pathLength="1" d="${d}"/><path class="h" d="M-7-5 0 0-7 5" transform="translate(${x} ${y}) rotate(${turn})"/>`; svg.append(g); side.links.push(g);
  }
  function wireUp(s, prev) {
    const c = s.c, right = (a) => [a.x + a.w + 3, a.y + a.h / 2], b = c.build;
    const across = (a, tx, ty, d) => { const [x, y] = right(a), k = Math.max(14, (tx - x) * 0.55); arrow(s, `M${x},${y}C${x + k},${y} ${tx - k},${ty} ${tx},${ty}`, tx, ty, 0, d); };
    across(c.paint, c.mesh.x - 5, c.mesh.y + H / 2, 0); across(c.mesh, c.recipe.x - 5, c.recipe.y + H / 2, 0.12);
    const mx = c.mesh.x + W / 2; arrow(s, `M${mx},${c.mesh.y + H + 3}L${mx},${c.motion.y - 5}`, mx, c.motion.y - 5, 90, 0.18);
    across(c.recipe, b.x - 5, b.y + b.h * 0.32, 0.3); across(c.extra, b.x - 5, b.y + b.h * 0.72, 0.38);
    for (const [a, f, drop, d] of [[c.motion, 0.38, 74, 0.46], [c.voice, 0.62, 104, 0.54]]) {
      const x = a.x + a.w / 2, y = a.y + a.h + 3, tx = b.x + b.w * f, ty = b.y + b.h + 7, low = y + drop * 0.6;
      arrow(s, `M${x},${y}C${x},${low} ${x + 60},${low} ${x + 130},${low}L${tx - 130},${low}C${tx - 30},${low} ${tx},${low - 20} ${tx},${ty}`, tx, ty, -90, d);
    }
    if (prev) { const a = prev.c.build, x = a.x + a.w / 2, y = a.y - 4, tx = b.x + b.w / 2, ty = b.y - 7; arrow(s, `M${x},${y}C${x},${-46} ${x + 60},-46 ${x + 160},-46L${tx - 160},-46C${tx - 60},-46 ${tx},-46 ${tx},${ty}`, tx, ty, 90, 0.6); }
  }

  /* ---------- the crew's cursors ---------- */
  const CREW = {};
  for (const [id, name, icon] of [['rivet', 'Rivet', 'frame'], ['dab', 'Dab', 'paint'], ['servo', 'Servo', 'motion'], ['chirp', 'Chirp', 'audio']]) {
    const e = make('div', 'studio-cursor a-' + id, `<svg viewBox="0 0 17 18"><path d="M2 2l12.500 5-5.300 2.200L6.800 15z"/></svg><span>${ico(icon)}${name}</span><small><i class="studio-spin"></i><b style="font-weight:400"></b></small>`);
    CREW[id] = { el: e, x: 0, y: 0, name, icon };
  }
  const mark = (a) => `<i class="studio-mark a-${a}">${ico(CREW[a].icon)}</i>`;

  /* ---------- camera ---------- */
  let zoom = 1, view = null;
  const put = (a, x, y) => { a.x = x; a.y = y; a.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(1 / zoom).toFixed(4)})`; };
  function frame(side, name) {
    view = [side, name]; const s = sides[side], c = s.c, tight = phone.matches && vp.clientWidth < 560; let r;
    if (c[name]) r = [c[name].x, c[name].y, c[name].w, c[name].h];
    else if (name === 'team') r = [s.x, 0, 2 * W + GX, 2 * H + GY];
    else if (tight) r = [s.x + 2 * (W + GX), -14, BX + BW - 2 * (W + GX), 2 * H + GY + 28];
    else r = [s.x, -20, BX + BW, 2 * H + GY + 74];
    const vw = vp.clientWidth, vh = vp.clientHeight, pad = tight ? 14 : 32; zoom = Math.min((vw - 2 * pad) / r[2], (vh - 2 * pad) / r[3], 2.6);
    world.style.transform = `translate(${((vw - r[2] * zoom) / 2 - r[0] * zoom).toFixed(2)}px,${((vh - r[3] * zoom) / 2 - r[1] * zoom).toFixed(2)}px) scale(${zoom.toFixed(4)})`;
    zoomEl.textContent = Math.round(zoom * 100) + '%'; for (const k in CREW) put(CREW[k], CREW[k].x, CREW[k].y);
    cue();
  }
  const cut = (f) => { vp.classList.add('studio-cut'); world.classList.add('studio-cut'); world.style.transition = 'none'; f(); void world.offsetWidth; world.style.transition = ''; vp.classList.remove('studio-cut'); world.classList.remove('studio-cut'); };
  const go = (a, side, id, fx, fy) => { const c = sides[side].c[id]; CREW[a].el.classList.add('is-on'); put(CREW[a], c.x + c.w * fx, c.y + c.h * fy); };
  const leave = (...who) => who.forEach((a) => CREW[a].el.classList.remove('is-on', 'is-doing'));
  const doing = (a, text) => { if (text) $('small b', CREW[a].el).textContent = text; CREW[a].el.classList.toggle('is-doing', !!text); };

  /* ---------- clips: only those in the frame play, and only while the stage is on screen ---------- */
  let seen = false, wake = null;
  const want = new Set();
  function start(v) { if (v.dataset.src) { v.src = v.dataset.src; delete v.dataset.src; } if (v.paused) v.play().catch(() => {}); }
  function cue() {
    want.clear(); if (calm || thrifty) return;
    for (const [i, s] of sides.entries()) for (const id in s.c) {
      const e = s.c[id].el, near = view[0] === i && !e.classList.contains('is-off') && (view[1] === id || (!s.c[view[1]] && !(view[1] === 'team' && id === 'build')));
      e.classList.toggle('is-live', near && !e.classList.contains('is-busy'));
      const v = $('video', e); if (v && near && !(id === 'mesh' && $('.studio-raw', e))) want.add(v);
    }
    tick();
  }
  function tick() { for (const v of $$('video', world)) { if (seen && want.has(v) || (seen && v.twin && want.has(v.twin) && v.on)) start(v); else if (!v.paused) v.pause(); } }
  /* a film is not a seamless loop: near its end a second copy starts from the top and fades in over it */
  function film2(el) {
    const [a, b] = $$('video', el); a.loop = false; b.twin = a; a.on = true; b.on = false; let z = 1;
    const swap = (v, o) => { if (v.on && v.duration && v.duration - v.currentTime < 0.75 && want.has(a)) { v.on = false; o.on = true; if (!o.src) o.src = a.src; o.currentTime = 0; o.style.zIndex = ++z % 100; o.classList.remove('is-live'); void o.offsetWidth; o.play().then(() => o.classList.add('is-live')).catch(() => {}); setTimeout(() => { v.classList.remove('is-live'); if (!v.on) v.pause(); }, 700); } };
    a.style.zIndex = 1; a.ontimeupdate = () => { if (a.on) a.classList.add('is-live'); swap(a, b); }; b.ontimeupdate = () => swap(b, a);
    a.onended = b.onended = (e) => { if (want.has(a) && e.target.on) { e.target.currentTime = 0; e.target.play().catch(() => {}); } };
  }
  function wireVideos(s) {
    for (const id of ['mesh', 'motion']) { const v = $('video', s.c[id].el); v.ontimeupdate = () => { v.classList.add('is-live'); v.ontimeupdate = null; }; }
    film2(s.c.build.el);
  }

  /* ---------- time that only passes while the demo is on screen ---------- */
  async function nap(ms) {
    let left = ms; while (left > 0) { if (!seen) await new Promise((r) => (wake = r)); const t = performance.now(), d = Math.min(left, 120); await sleep(d); left -= Math.min(performance.now() - t, 240); }
  }

  /* ---------- chat ---------- */
  const rest = () => { lines.style.transform = `translateY(${Math.min(0, log.clientHeight - lines.offsetHeight)}px)`; };
  const say = (e) => { e.classList.add('studio-in'); lines.append(e); rest(); return e; };
  const kind = (k) => ({ paint: 'image', mesh: 'mesh', motion: 'anim', voice: 'audio', build: 'build' })[k];
  function history(b) {
    lines.replaceChildren(
      ...(b.plan ? [make('div', 'studio-list', '<h4>Plan</h4>' + b.plan.map((p, i) => `<div class="studio-row"><b class="studio-tick" style="--i:${i}"></b><span>${p}</span></div>`).join(''))] : []),
      make('p', 'studio-you', b.ask),
      make('div', 'studio-list', b.rows.map((r) => `<div class="studio-row k-${r[0]}"><i></i><span>${r[1]}</span><em>${r[2]}</em></div>`).join('') + `<div class="studio-row studio-sum"><span>Road crew ${b.v} is playable</span><em>Free</em></div>`)); rest();
  }
  function chat(on) { app.classList.toggle('is-chat', on); panes(); }
  function panes() { canvasPane.inert = phone.matches && app.classList.contains('is-chat'); }

  /* ---------- scenery ---------- */
  function scenery(place) {
    const box = $('.studio-bg'), now = $('img.is-on', box), src = PLACE + place + '.webp'; if (now.getAttribute('src') === src) return;
    const i = new Image(); i.alt = ''; i.sizes = '(max-width:900px) 900px, 1280px'; i.srcset = `${PLACE + place}-m.webp 1280w, ${src} 2560w`; i.setAttribute('src', src);
    i.decode().catch(() => {}).then(() => { box.append(i); void i.offsetWidth; i.classList.add('is-on'); setTimeout(() => $$('img', box).forEach((o) => o !== i && i.isConnected && o.compareDocumentPosition(i) & 4 && o.remove()), 1700); });
  }

  /* ---------- one story ---------- */
  function lay(n) {
    story = n; world.replaceChildren(svg); svg.replaceChildren();
    sides = [buildSide(BUILDS[n], 0), buildSide(BUILDS[n + 1], SPAN)];
    wireUp(sides[0]); wireUp(sides[1], sides[0]); sides.forEach(wireVideos);
    $$('.studio-raw,.studio-scan', sides[0].c.mesh.el).forEach((e) => e.remove());
    for (const id in sides[1].c) sides[1].c[id].el.classList.add('is-off'); sides[1].links.forEach((g) => g.classList.add('is-off'));
    for (const k in CREW) { CREW[k].el.classList.remove('is-on', 'is-doing'); world.append(CREW[k].el); }
    history(BUILDS[n]); aim(BUILDS[n]); input.textContent = '';
  }
  function aim(b) { $$('.studio-btn').forEach((a) => (a.href = 'app/index.html#' + b.code)); }
  function show(id, busy) {
    const c = sides[1].c[id], e = c.el; e.classList.remove('is-off'); e.classList.add('is-new'); if (busy) { e.classList.add('is-busy'); $('.studio-sub', e).textContent = busy; $('em', e).style.visibility = 'hidden'; } cue();
  }
  function settle(id) { const c = sides[1].c[id], e = c.el; e.classList.remove('is-busy'); $('.studio-sub', e).textContent = c.sub; $('em', e).style.visibility = ''; setTimeout(() => e.classList.remove('is-new'), 700); cue(); }
  async function type(text) {
    comp.classList.add('is-typing');
    /* a slow frame types several letters at once, so the sentence takes the same time everywhere */
    for (let i = 1, owed = 0; i <= text.length; i++) {
      owed += /[.,]/.test(text[i - 1]) ? 210 : 26 + ((i * 37) % 31); if (owed <= 0 && i < text.length) continue;
      input.textContent = text.slice(0, i); const t = performance.now(); await nap(Math.max(owed, 1)); owed -= Math.min(performance.now() - t, 400);
    }
    await nap(420); const send = $('.studio-send'); send.classList.add('is-hit'); await nap(170); send.classList.remove('is-hit'); comp.classList.remove('is-typing'); input.textContent = '';
  }
  async function wipe() {
    const e = sides[1].c.mesh.el, bits = $$('.studio-raw,.studio-scan', e); e.classList.add('is-wiping'); void e.offsetWidth; bits.forEach((b) => b.classList.add('is-wiped'));
    await nap(2450); e.classList.remove('is-wiping'); bits.forEach((b) => b.remove()); cue();
  }
  async function crew(b) {
    const tight = phone.matches && vp.clientWidth < 560;
    say(make('p', 'studio-say', 'On it. Splitting this four ways.')); await nap(tight ? 700 : 350);
    const list = say(make('div', 'studio-list', '<h4>Crew</h4>')), rows = {};
    const JOBS = { rivet: ['mesh', b.name + '.glb', 'Building ', b.mesh[1] + ' tris'], dab: ['paint', b.paint[0], 'Mixing ', '2 coats'], servo: ['motion', b.motion[0], 'Keying ', '3.0 s'], chirp: ['voice', b.voice[0] + '.wav', 'Tuning ', 'WAV'] };
    for (const a in JOBS) { const j = JOBS[a]; rows[a] = make('div', `studio-row studio-in a-${a} k-${kind(j[0])}`, `${mark(a)}<span>${j[2] + j[1]}</span><em><i class="studio-spin" style="display:block"></i></em>`); list.append(rows[a]); rest(); await nap(130); }
    if (phone.matches) { await nap(1300); chat(false); }
    frame(1, 'team'); await nap(650);
    const s = sides[1]; Object.keys(CREW).forEach((a, i) => { CREW[a].el.style.transition = 'none'; put(CREW[a], s.x - 60, 60 + i * 62 / zoom); void CREW[a].el.offsetWidth; CREW[a].el.style.transition = ''; });
    const done = (a) => { const j = JOBS[a]; rows[a].innerHTML = `<b class="studio-tick"></b><span>${j[1]}</span><em>${j[3]}</em>`; doing(a); settle(j[0]); };
    const fx = tight ? [0.02, 0.12] : [0.46, 0.5];
    await Promise.all([
      (async () => { doing('dab', 'Mixing paint'); go('dab', 1, 'paint', fx[1], 0.3); await nap(900); show('paint', 'Mixing'); await nap(1000); go('dab', 1, 'paint', fx[1] + 0.12, 0.16); await nap(900); go('dab', 1, 'paint', fx[1], 0.32); await nap(500); done('dab'); s.links[0].classList.remove('is-off'); })(),
      (async () => { await nap(160); doing('servo', 'Setting keys'); go('servo', 1, 'motion', fx[0], 0.2); await nap(1400); show('motion', 'Keying'); await nap(900); go('servo', 1, 'motion', fx[0] + 0.14, 0.3); await nap(1500); done('servo'); s.links[2].classList.remove('is-off'); })(),
      (async () => { await nap(260); doing('chirp', 'Tuning the voice'); go('chirp', 1, 'voice', fx[1], 0.32); await nap(1200); show('voice', 'Listening'); s.c.voice.el.classList.add('is-live'); await nap(1100); go('chirp', 1, 'voice', fx[1] - 0.06, 0.2); await nap(1500); done('chirp'); })(),
      (async () => {
        await nap(80); doing('rivet', 'Building frame'); go('rivet', 1, 'mesh', fx[0], 0.28); await nap(1100); show('mesh', b.mesh[2] === 'wire' ? 'Building frame' : 'Unpainted'); await nap(3300);
        leave('dab', 'servo', 'chirp'); frame(1, 'mesh'); go('rivet', 1, 'mesh', tight ? 0.56 : 0.74, 0.5); await nap(1500); doing('rivet', b.mesh[2] === 'wire' ? 'Closing the shell' : 'Laying the paint'); await wipe(); done('rivet'); await nap(2700);
      })(),
    ]);
    /* the pieces come together */
    const last = make('div', 'studio-row studio-in a-rivet', `${mark('rivet')}<span>Putting ${b.v} together</span><em><i class="studio-spin" style="display:block"></i></em>`); list.append(last); rest();
    frame(1, 'all'); doing('rivet', 'Joining the parts'); go('rivet', 1, 'recipe', 0.55, 0.52); await nap(900); show('recipe'); s.links[1].classList.remove('is-off'); await nap(800); show('extra'); go('rivet', 1, 'extra', 0.55, 0.45); await nap(900);
    settle('recipe'); settle('extra'); go('rivet', 1, 'build', tight ? 0.06 : 0.42, 0.6); s.links.slice(3).forEach((g) => g.classList.remove('is-off')); await nap(1000); show('build'); scenery(b.place); await nap(1300);
    last.innerHTML = `<b class="studio-tick"></b><span>Road crew ${b.v}</span><em class="ok">Playable</em>`; doing('rivet'); settle('build'); say(make('p', 'studio-say', b.ready)); aim(b); await nap(700); leave('rivet');
    const drive = $('.studio-btn'); drive.classList.add('is-hit'); await nap(200); drive.classList.remove('is-hit');
    frame(1, 'build'); await nap(7600); frame(1, 'all'); await nap(2600);
  }
  async function play() {
    for (let n = 0; ; n = (n + 1) % 2) {
      cut(() => { lay(n); frame(0, 'all'); }); chat(false); scenery(n ? 'meadow' : 'road'); world.classList.remove('is-fading');
      await nap(n ? 1500 : 2200); frame(0, 'build'); await nap(phone.matches ? 3200 : 1500);
      chat(true); if (phone.matches) await nap(1300);
      await type(BUILDS[n + 1].ask); say(make('p', 'studio-you', BUILDS[n + 1].ask)); await nap(700);
      await crew(BUILDS[n + 1]); world.classList.add('is-fading'); await nap(560);
    }
  }
  /* no motion wanted: the second build, finished, with its history */
  function still() {
    lay(0); const b = BUILDS[1]; for (const id in sides[1].c) sides[1].c[id].el.classList.remove('is-off'); sides[1].links.forEach((g) => g.classList.remove('is-off')); $$('.studio-raw,.studio-scan').forEach((e) => e.remove());
    history(b); lines.append(make('p', 'studio-say', b.ready)); aim(b); frame(1, phone.matches && vp.clientWidth < 560 ? 'build' : 'all'); rest(); world.classList.remove('is-fading'); scenery('meadow');
  }

  $('.studio-still')?.remove();
  addEventListener('resize', () => { if (view) cut(() => frame(...view)); rest(); panes(); });
  onScreen(stage, (on) => { seen = on; stage.classList.toggle('is-paused', !on); if (on && wake) { const w = wake; wake = null; w(); } tick(); }, '0px 0px -16% 0px'); /* a strip of it under the hero does not start the films */
  if (calm) still(); else play();
  document.fonts?.ready.then(rest);
}
