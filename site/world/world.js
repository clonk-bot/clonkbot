/* The island page: everything around the view. Buttons, sheets, touch, keys and gamepads; the game itself is in js/open/. */
import { DEFAULT, encode, decode } from '../js/robot.js';
import { calm, can3d } from '../js/site.js';
import * as map from '../js/open/map.js';
import { createGame, ARRIVE } from '../js/open/play.js';
import { DRIVES, clamp } from '../js/open/play-drive.js';
import { COURSES, GEARS, GOALS, loadSave, store, bestRun, clock } from '../js/open/play-data.js';
import { paintMap, drawRound, drawWhole, drawOver, toMap } from '../js/open/play-map.js';
import { createSound } from '../js/open/play-sound.js';

const $ = (id) => document.getElementById(id), wo = $('wo'), canvas = $('view'), q = new URLSearchParams(location.search);
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k in e) e[k] = v; else e.setAttribute(k, v); e.append(...kids.filter((k) => k != null)); return e; };
const icon = (id) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); s.setAttribute('class', 'wi'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#' + id); s.append(u); return s; };
document.querySelector('meta[name=viewport]').content += ', viewport-fit=cover, interactive-widget=resizes-content';

const recipe = decode(location.hash.slice(1)) || decode(store.get('last')) || DEFAULT, code = encode(recipe), save = loadSave(), bench = '../app/index.html#' + code;
history.replaceState(null, '', location.pathname + location.search + '#' + code); $('bench0').href = bench; document.title = recipe.name + ' on the island';
const small = Math.min(innerWidth, innerHeight) < 700, sound = createSound(recipe); sound.set(save.sound);
let saved = 0; const keep = (now) => { if (now || performance.now() - saved > 4000) { saved = performance.now(); store.set('island', JSON.stringify({ ...save, metres: Math.round(save.metres) })); } };

/* ---------- words on the screen ---------- */
let toastT, placeT, tipT, splitT;
function toast(title, text = '', href = '', label = '') { const t = $('toast'); clearTimeout(toastT); $('place').classList.remove('on'); $('tip').classList.remove('on'); t.replaceChildren(el('b', { textContent: title }), text); if (href) t.append(el('br'), el('a', { href, textContent: label || 'Open', target: '_blank', rel: 'noopener noreferrer' })); const d = [$('lobby-ask'), $('lobby'), $('sheet'), $('dialog')].find((x) => x.open); t.classList.toggle('in-sheet', !!d); (d || wo).append(t); t.hidden = false; toastT = setTimeout(() => { t.hidden = true; }, href ? 14000 : 4200); }
function banner(title, text = '') { const p = $('place'); clearTimeout(placeT); $('tip').classList.remove('on'); p.replaceChildren(el('b', { textContent: title }), el('span', { textContent: text })); p.classList.add('on'); placeT = setTimeout(() => p.classList.remove('on'), 2900); }
function tip(text, ms = 5200) { const t = $('tip'); clearTimeout(tipT); $('place').classList.remove('on'); t.textContent = text; t.classList.add('on'); tipT = setTimeout(() => t.classList.remove('on'), ms); }
function tally(id, n) { const e = $(id); e.textContent = n; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }
const touchy = () => wo.classList.contains('is-touch');
if (matchMedia('(hover: none), (pointer: coarse)').matches) wo.classList.add('is-touch');

/* ---------- what the game tells us ---------- */
const best = (c) => { const b = bestRun(c.id); return b ? 'Your best ' + clock(b.ms) : 'No time yet'; };
const HEAR = {
  zone: ({ zone, fresh, n }) => { if (G.race) return; if (live() && hudL.mode !== 'drive') return keep(fresh); if (lesson) return keep(fresh); banner(zone.name, fresh ? `Place ${n} of 9` : ''); keep(fresh); },
  gear: (n) => { sound.gear(); tally('n-gears', n); if (!G.race) banner('Golden gear', `${n} of 24 found`); keep(true); },
  bolt: (n) => { sound.bolt(n); tally('n-bolts', save.bolts); keep(); },
  goal: (g) => { won.push(g); setTimeout(cheer, 700); keep(true); },
  near: (n) => ask(n), bump: (v) => { sound.bump(v); if (v > 7) navigator.vibrate?.(25); }, jump: () => sound.jump(), splash: () => { sound.splash(); if (!G.race) tip('Too deep. Back to the shore.', 2200); }, ashore: () => blink(),
  race: (R) => { wo.classList.add('is-racing'); $('race').hidden = $('raceb').hidden = false; $('tally').hidden = true; $('ask').hidden = true; $('place').classList.remove('on'); $('gate').textContent = `Gate 1 of ${R.course.gates.length - 1}`; $('split').classList.remove('on'); blink(); if (R.best) setTimeout(() => G.race === R && tip('The pale robot is your best run.', 3600), 4200); },
  left: () => endRace(),
  /* the locals */
  bumped: ({ local, text }) => { sound.voice(local.recipe, 0.6); if (!lesson) tip(`${local.recipe.name}: ${text}`, 2600); },
  arrived: ({ local, text, prize }) => { sound.voice(local.recipe); tally('n-bolts', save.bolts); toast(`${local.recipe.name}: ${text}`, `${prize} loose bolts for coming along.`); keep(true); },
  strayed: (local) => tip(`${local.recipe.name} went back to work.`, 3200),
  sprint: (D) => { wo.classList.add('is-racing', 'is-duel'); $('race').hidden = $('raceb').hidden = false; $('tally').hidden = $('ask').hidden = true; $('place').classList.remove('on'); $('split').classList.remove('on'); $('clock').textContent = clock(0); blink(); tip(`First to ${D.name}, ${Math.round(D.length / 10) * 10} metres. ${D.L.recipe.name} saves its boost for the second half.`, 4200); },
  sprinted: ({ local, won, gap, name, prize }) => { endRace(); if (won) sound.win(); else sound.voice(local.recipe); tally('n-bolts', save.bolts); const by = gap < 1 ? 'by less than a metre' : `by ${Math.round(gap)} ${Math.round(gap) === 1 ? 'metre' : 'metres'}`; toast(won ? 'You won' : `${local.recipe.name} won`, won ? `First to ${name}, ${by}. ${prize} loose bolts for you.` : `First to ${name}, ${by}. Hold boost near the end and try again.`); keep(true); },
  count: (n) => { const c = $('count'); c.textContent = n || 'Go'; c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit'); if (calm) setTimeout(() => { if (c.textContent === String(n || 'Go')) c.textContent = ''; }, 950); if (n) sound.count(); else sound.go(); },
  gate: ({ n, of, ms, diff }) => { sound.gate(diff == null || diff <= 0); $('gate').textContent = `Gate ${n + 1} of ${of}`; const s = $('split'); clearTimeout(splitT); s.className = 'wo-split mono on ' + (diff == null ? 'plain' : diff > 0 ? 'slow' : ''); s.textContent = diff == null ? clock(ms) : (diff > 0 ? '+' : '-') + (Math.abs(diff) / 1000).toFixed(2); splitT = setTimeout(() => s.classList.remove('on'), 1900); },
  /* a game with others */
  livego: ({ mode, course: c }) => { raceOn(mode); if (c) $('gate').textContent = `Gate 1 of ${c.gates.length - 1}`; else if (mode === 'gears') $('gate').textContent = 'Nearest gear'; $('clock').textContent = clock(mode === 'gears' ? 180000 : 0); blink(); },
  livenext: ({ n, of, lost }) => { $('gate').textContent = `Gate ${n} of ${of}`; if (lost) { $('split').classList.remove('on'); hudL?.hint(`The server did not count that gate. Drive through gate ${n} again.`); } },
  livegate: ({ n, of, ms }) => HEAR.gate({ n, of, ms }), liveplace: (p) => hudL?.place(p),
  livefinish: () => { sound.win(); $('b-reset').hidden = true; $('gate').textContent = 'Finished'; }, livegear: ({ mine }) => { if (mine) { sound.gear(); if (G.liveHunt) banner('Golden gear', `${(G.liveHunt.mine || 0)} so far`); } hudL?.score(G.liveHunt?.score || {}); },
  livefx: ({ k, player, d }) => { const r = k === 'horn' && d < 90 && decode(player?.build || ''); if (r) sound.voice(r, clamp(1 - d / 90, 0.15, 0.8)); }, liveend: () => {}, livesay: ({ player, text, seen }) => { if (!seen && player && hudL?.on) hudL.hint(`${player.name}: ${text}`); }, /* somebody out of sight speaks: say so at the top */
  finish: (r) => { endRace(); keep(true); sound.win(); result = r; setTimeout(() => open('result', r), calm ? 0 : 650); },
};
/* goals wait until no sheet is in the way */
const won = []; function cheer() { if (!won.length || sheet.open || inLobby() || $('dialog').open || G.mode === 'photo') return; const g = won.shift(); sound.goal(); toast('Goal reached: ' + g.name, g.text + '.'); if (won.length) setTimeout(cheer, 4400); }
let result = null, chainMod = null, chain = null;
function endRace() { wo.classList.remove('is-racing', 'is-duel'); $('race').hidden = $('raceb').hidden = true; $('tally').hidden = false; if (G) G.near = null; }
function blink() { if (calm) return; const b = $('blink'); b.style.transition = 'none'; b.classList.add('on'); void b.offsetWidth; b.style.transition = ''; requestAnimationFrame(() => b.classList.remove('on')); }
function ask(n) {
  const a = $('ask'); if (!n || G.race || hudL?.on && (hudL.mode !== 'drive' || n.kind === 'course')) { a.hidden = true; return; }
  a.classList.toggle('is-local', n.kind === 'local'); if (n.kind === 'local') return meet(n.local);
  if (n.kind === 'course') a.replaceChildren(el('p', {}, el('b', { textContent: n.course.name }), best(n.course)), el('button', { className: 'btn btn-primary', type: 'button', textContent: 'Start', onclick: () => race(n.course.id) }));
  else { const b = n.beacon; a.replaceChildren(el('p', {}, el('b', { textContent: b.text }), `Left by ${short(b.author)}${b.at ? ' on ' + day(b.at) + ' UTC' : ''}`)); }
  a.hidden = false;
}
/* a card for a local: first a greeting, then what it said and what it offers */
function meet(L, said = null) {
  const a = $('ask'), job = L.def.job, head = el('p', {}, el('b', { textContent: L.recipe.name }), said ? said.text : 'Local, ' + job), row = el('div', { className: 'wo-does' }); a.classList.add('is-local');
  const key = touchy() ? null : el('kbd', { textContent: 'E' });
  if (!said) row.append(el('button', { className: 'btn btn-primary', type: 'button', onclick: hello }, 'Say hello', key));
  else { const o = said.offer; if (o && !(hudL?.on && o.kind === 'race')) row.append(el('button', { className: 'btn btn-primary', type: 'button', textContent: o.text, onclick: () => { if (o.kind === 'race') G.sprint(L); else if (G.follow(L, o)) { a.hidden = true; tip(`Follow ${L.recipe.name}. It waits when you fall behind.`, 4200); } else tip('There is no way there from here.', 3000); canvas.focus({ preventScroll: true }); } })); row.append(el('button', { className: 'btn btn-plain', type: 'button', onclick: hello }, 'Tell me more', key), L.recipe.guest ? '' /* its parts are not in the bin */ : el('a', { className: 'btn btn-plain', href: '../app/index.html#' + G.crew.code(L), textContent: 'Take it to the workshop' })); }
  a.replaceChildren(head, row); a.hidden = false;
}
function hello() { const L = G.near?.local; if (!L || G.mode !== 'drive') return; sound.start(); const n = save.met.length, said = G.hello(L); sound.voice(L.recipe); if (save.met.length > n) keep(true); meet(L, said); canvas.focus({ preventScroll: true }); }
const short = (a) => (/^0x[0-9a-f]{40}$/i.test(a) ? a.slice(0, 6) + '...' + a.slice(-4) : String(a || 'someone')), day = (t) => new Date(+t < 1e12 ? +t * 1000 : +t).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
function race(id) { if (live()) return; shut(); G.start(id); canvas.focus({ preventScroll: true }); }

/* ---------- playing with others: the lobby is fetched when somebody opens it ---------- */
let lobby = null, hudL = null, lobbying = null, stage = null, joined = false; const inLobby = () => !!stage || !!lobby?.isOpen, live = () => !!hudL?.on;
function raceOn(mode) { const r = mode !== 'drive'; wo.classList.toggle('is-racing', r); wo.classList.add('is-live'); $('race').hidden = !r; $('raceb').hidden = !r; $('b-reset').hidden = mode !== 'race'; $('tally').hidden = r; $('ask').hidden = true; $('place').classList.remove('on'); $('split').classList.remove('on'); hudL?.enter(mode); }
const island = {
  ready: () => ready, part: () => (ready ? 1 : (+$('bar').getAttribute('aria-valuenow') || 0) / 100),
  /* the lobby shows your robot where it stands in the plaza; afterwards it is back where it was */
  stage(on) {
    if (on === !!stage) return; canvas.style.transform = ''; if (on) { letGo(); $('ask').hidden = true; stage = { mode: wo.dataset.mode, at: null }; wo.classList.add('in-lobby'); if (ready && G.mode === 'drive') { stage.at = [G.body.x, G.body.z, G.body.ry]; G.leave(true); endRace(); G.go('plaza'); G.poster(); } }
    else { const s = stage; stage = null; wo.classList.remove('in-lobby'); G?.camera.clearViewOffset(); if (s.at) { G.mode = 'drive'; G.teleport(...s.at); } } prev = 0;
  },
  enter(room) { shut(); if (G.mode !== 'drive') { G.mode = 'drive'; G.intro(); G.camera.clearViewOffset(); } sound.start(); wo.dataset.mode = 'drive'; $('load').classList.add('gone'); link(); raceOn(room.opts.mode); canvas.focus({ preventScroll: true }); if (!save.seen) { save.seen = 1; keep(true); setTimeout(() => tip(touchy() ? 'Slide your left thumb to drive. Hold the amber button to boost.' : 'Drive with W A S D or the arrow keys. Hold Shift to boost.', 6000), 400); } },
  leave() { hudL?.leave(); wo.classList.remove('is-live'); $('b-reset').hidden = false; endRace(); if (joined) { joined = false; G.unlive?.(); } },
  /* the browser's Back button asks before it leaves a room, and closes the lobby when there is none */
  guard() { try { if (!history.state?.room) history.pushState({ room: 1 }, ''); } catch { /* a page inside another page */ } },
  closed() { if (ready && wo.dataset.mode === 'load') roll(); canvas.focus({ preventScroll: true }); },
};
addEventListener('popstate', () => { if (!lobby) return; lobby.address(); if (lobby.state.room) { island.guard(); lobby.address(); if (lobby.asking) $('lobby-ask').close(); else if (sheet.open) sheet.close(); else lobby.leaveBox(); } else if (lobby.isOpen) lobby.shut(); });
/* the game listens to the room from the moment both are there */
function link() { if (!joined && ready && lobby?.state.room) { joined = true; G.live?.(lobby.live); } }
function frameStage() {
  const f = lobby?.free?.(); if (!f || !(f.w > 0) || !(f.h > 40)) return; const W = wo.clientWidth, H = wo.clientHeight, c = G.camera;
  if (G.mode === 'load') { const [t, m] = W / H < 0.9 ? [0.53, 0.087] : [0.627, 0.152], k = Math.min(1.25, (f.h * 0.86) / (H * t), (f.w * 0.9) / (H * 0.45)); canvas.style.transform = `translate(${f.x + f.w / 2 - W / 2}px,${f.y + f.h / 2 - H / 2 + m * H * k}px) scale(${k.toFixed(3)})`; return; }
  canvas.style.transform = ''; if (G.mode !== 'intro') return; c.clearViewOffset(); const p = c.position.clone(), y = (h) => { const v = p.set(G.now.x, G.now.y + h, G.now.z).project(c); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }, [x0, foot] = y(0), [, top] = y(2.15), k = Math.min(1.5, (f.h * 0.78) / (foot - top)), w = W / k, h = H / k;
  c.setViewOffset(W, H, x0 - (f.x + f.w / 2) / k, (foot + top) / 2 - (f.y + f.h * 0.5) / k, w, h);
}
async function together(o = {}) {
  if (G?.mode === 'photo') photoOff(); shut();
  try {
    if (!lobby) { lobbying ||= (async () => { const [m, h, r] = await Promise.all([import('../js/live/lobby.js'), import('../js/live/lobby-hud.js'), import('../js/live/rules.js')]); const voice = $('lh-say'); lobby = m.createLobby({ root: $('lobby'), ask: $('lobby-ask'), voice, code, island, phrases: r.PHRASES }); hudL = h.createHud({ root: $('lh'), lobby, phrases: r.PHRASES, voice, wave: () => G?.wave?.() });
      lobby.onhint = (t) => hudL.hint(t); lobby.onpeople = () => hudL.people(); lobby.ondraw = () => {}; lobby.onlive = (l) => { l.on('state', () => { hudL.draw(); hudL.bar(); }); l.on('in', () => link()); l.on('gate', (e) => hudL.gate(e)); l.on('fin', (e) => hudL.finish(e)); for (const n of ['gears', 'took']) l.on(n, (e) => e.score && hudL.score(e.score)); };
      lobby.onend = () => { const t = lobby.table; setTimeout(() => { if (lobby.table !== t || !t) return; hudL.leave(); wo.classList.remove('is-live'); $('b-reset').hidden = false; endRace(); lobby.showEnd(); }, calm ? 200 : 1600); }; })().catch((e) => { lobbying = null; throw e; }); await lobbying; }
    await lobby.start(o);
  } catch (e) { console.error(e); toast('The lobby could not be loaded', 'Check your connection and try again.'); if (wo.dataset.mode === 'load') wo.classList.remove('in-lobby'); }
}
/* a gamepad in the lobby */
let padWas = [], padT = 0; function lobbyPad() { const g = [...(navigator.getGamepads?.() || [])].find((x) => x?.connected && x.mapping === 'standard'); if (!g) return; const b = g.buttons.map((x) => x.pressed), hit = (n) => b[n] && !padWas[n], x = g.axes[0] || 0, y = g.axes[1] || 0, t = performance.now(), way = hit(14) ? 'left' : hit(15) ? 'right' : hit(12) ? 'up' : hit(13) ? 'down' : hit(0) ? 'press' : hit(1) ? 'back' : Math.hypot(x, y) > 0.6 && t - padT > 260 ? (padT = t, Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down') : ''; padWas = was = b; if (way) (hudL?.picking && !lobby.isOpen && !lobby.asking ? hudL : lobby).pad(way); }

/* ---------- start ---------- */
let G = null, ready = false, going = false, back = null;
function sorry(title, text, again = true) { $('load').classList.remove('gone', 'ready'); wo.dataset.mode = 'load'; wo.classList.add('is-sorry'); $('load-h').textContent = title; $('load-t').textContent = text; $('bar').hidden = true; $('go').hidden = false; const b = $('start'); b.hidden = !again; b.textContent = 'Load it again'; b.onclick = () => location.reload(); if (sheet.open) sheet.close(); lobby?.fold(); wo.classList.remove('in-lobby'); going = false; }
const mark = (v) => { const p = Math.round(clamp(v, 0, 1) * 100); $('bar').firstElementChild.style.transform = `scaleX(${p / 100})`; $('bar').setAttribute('aria-valuenow', p); };
const sheet = $('sheet');
async function begin() {
  if (!can3d()) return sorry('This browser cannot draw in 3D', 'The island needs WebGL 2. Turn on graphics acceleration or try another browser. Your robot is still safe in the workshop.', false);
  const lock = q.has('quality') ? clamp(+q.get('quality') || 0, 0, 2) : null;
  try { G = createGame({ canvas, recipe, code, save, small, calm, lock, say: (n, v) => HEAR[n]?.(v), loadLand: () => import('../js/open/land.js'), onProgress: (p) => mark(0.08 + p * 0.84) }); } catch { return sorry('The 3D view could not start', 'The browser would not give this page any graphics memory. Close a few tabs and load it again.'); }
  globalThis.__world = Object.freeze({ state, teleport: (x, z, ry = 0) => G.teleport(x, z, ry), startCourse: (id) => { shut(); return G.start(id); }, step: (dt, input) => G.step(dt, input), body: () => G.body, solids: (x, z, r) => G.solids(x, z, r), hold: (v) => { held = v; }, show: (dt = 1 / 60) => G.show(dt), draw: () => { G.show(0.016); G.draw(); }, courses: COURSES, gears: () => G.gears.map(({ id, x, z, got }) => ({ id, x, z, got })), map, zone: () => G.zone?.id, land: () => G.land, game: () => G, info: () => G.renderer.info.render });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); keep(true); try { if (ready) sessionStorage.setItem('clonkbot.at', [G.now.x, G.now.z, G.body.ry].map((v) => v.toFixed(1)).join()); } catch { /* no storage: it begins at the plaza */ } sorry('The 3D view stopped', 'The browser took back its graphics memory. Load the island again and you carry on from the same spot.'); });
  new ResizeObserver(() => { G.resize(); if (G.mode === 'photo') framePhoto(); dirty = 2; }).observe(wo); G.resize(); going = true; mark(0.04); requestAnimationFrame(loop); paintMap().then(() => { dirty = 2; });
  try { await document.fonts?.load('700 20px Hanken').catch(() => {}); await G.load(); } catch (e) { console.error(e); return sorry('The island could not be loaded', 'Check your connection and load it again.'); }
  let first = true; try { const s = sessionStorage.getItem('clonkbot.at'); if (s) { sessionStorage.removeItem('clonkbot.at'); const [x, z, r] = s.split(',').map(Number); if ([x, z, r].every(Number.isFinite)) { G.teleport(x, z, r); first = false; } } } catch { /* no storage */ }
  const OLD = { park: 'lake' }, at = q.get('at'); if (first) G.go(OLD[at] || at) || G.go('plaza');
  mark(0.95); G.crew?.ready(); try { await G.renderer.compileAsync(G.scene, G.camera); } catch { /* it compiles as it draws */ }
  mark(1); ready = true; if (!going) return; G.poster(); dirty = 3; if (lobby) { link(); lobby.tick(); } $('load').classList.add('ready'); $('load-h').textContent = recipe.name + ' is ready to roll'; $('load-t').textContent = DRIVES[recipe.drive].says + '. A whole island is out there.'; $('bar').hidden = true; $('go').hidden = false; $('start').onclick = roll; if (!touchy() && !inLobby()) $('start').focus({ preventScroll: true }); tally('n-gears', save.gears.length); tally('n-bolts', save.bolts);
}
let lesson = false; /* the first words on how to drive are not talked over */
function roll() {
  if (wo.dataset.mode === 'drive') return; sound.start(); $('load').classList.add('gone'); wo.dataset.mode = 'drive'; G.intro(); canvas.focus({ preventScroll: true }); sound.horn(); G.honk();
  if (!save.seen) { lesson = true; const teach = () => { if (G.race || G.mode === 'photo') { lesson = false; return; } if (G.mode !== 'drive') return void setTimeout(teach, 150); save.seen = 1; keep(true); tip(touchy() ? 'Slide your left thumb to drive. Drag anywhere else to look around.' : 'Drive with W A S D or the arrow keys. Drag to look around.', 6000); setTimeout(() => { lesson = false; }, 6000); }; teach(); } setTimeout(() => document.querySelector('.wo-keys').classList.add('gone'), 26000);
}
const state = () => ({ mode: G.mode, x: G.body.x, y: G.body.y, z: G.body.z, ry: G.body.ry, u: G.body.u, speed: Math.hypot(G.body.vx, G.body.vz), air: G.body.air, wet: G.body.wet > 0, surface: G.body.surface, boost: G.body.boost, drive: recipe.drive, met: [...save.met], near: G.near?.local?.id || G.near?.kind || null, duel: G.duel && { state: G.duel.state, t: G.duel.t }, race: G.race && { course: G.race.course.id, i: G.race.i, state: G.race.state, ms: Math.round(G.race.t * 1000 / 60) }, zone: G.zone?.id || null, save: structuredClone(save), level: G.level, fps: G.fps, ready, result: result && { ms: result.ms, better: result.better, course: result.course.id }, cam: G.camera.position.toArray(), time: G.land?.time });

/* ---------- the loop ---------- */
let prev = 0, dirty = 2, held = false, hudT = 0;
const mini = $('mini').firstElementChild, ring = $('ring'), tank = $('tank').firstElementChild, wraps = $('arrow');
function loop(t) {
  if (!going) return; requestAnimationFrame(loop); if (document.hidden || held) { prev = 0; return; } const ms = prev ? t - prev : 16; prev = t; const dt = Math.min(ms / 1000, 0.25);
  if (inLobby() || lobby?.asking || hudL?.picking) lobbyPad();
  if (inLobby()) { sound.hush(); if (lobby?.covers) { if (dirty > 0 && ready) { dirty--; frameStage(); G.show(0); G.draw(); } return; } frameStage(); if (G.mode === 'load') lobby?.tick(); G.frame(dt, false); return; }
  if (live() && (sheet.open || lobby.asking || $('dialog').open || hudL.picking && !touchy())) { idleHands(); G.frame(dt); sound.hush(); if (ready && (hudT += dt) > 0.05) { hudT = 0; hud(); } return; }
  if (sheet.open || $('dialog').open || lobby?.asking) { sound.hush(); if (dirty > 0 && ready) { dirty--; G.show(0); G.draw(); } return; }
  if (G.mode === 'drive') { controls(dt); G.watch(ms); } else if (G.mode === 'photo') pad(dt);
  G.frame(dt); if (G.mode === 'drive') { sound.drive(G.body, dt); keep(); } else sound.hush(); if (G.mode !== 'photo' && ready && (hudT += dt) > 0.05) { hudT = 0; hud(); }
}
const idleHands = () => Object.assign(G.input, { aim: null, push: 0, throttle: 0, steer: 0, boost: false, jump: false, tap: false });
let lastSpeed = -1, w0 = 0;
function hud() {
  const b = G.body, v = Math.round(Math.hypot(b.vx, b.vz) * 3.6); if (v !== lastSpeed) { lastSpeed = v; $('speed').textContent = v; } ring.style.strokeDashoffset = (100 - b.boost * 100).toFixed(1); tank.style.transform = `scaleX(${b.boost.toFixed(3)})`;
  const w = Math.round((mini.clientWidth || 98) * Math.min(2, devicePixelRatio || 1)); if (w !== w0) mini.width = mini.height = w0 = w; drawRound(mini, G.now.x, G.now.z, G.chase.yaw, b.ry, G.marks(false), 135);
  if (live() && (G.liveRace || G.liveHunt)) { const R = G.liveRace, h = G.liveHunt, t = R ? (R.state === 'count' ? 0 : R.ms ?? Math.max(0, lobby.live.now() - R.at)) : Math.max(0, Math.min(180000, h.left)), s = R ? clock(t) : `${Math.floor(Math.ceil(t / 1000) / 60)}:${String(Math.ceil(t / 1000) % 60).padStart(2, '0')}`; if ($('clock').textContent !== s) $('clock').textContent = s; const g = G.toGate(); if (g) { wraps.style.transform = `rotate(${g.a.toFixed(3)}rad)`; if (h) $('gate').textContent = `Gear, ${Math.round(g.d)} m`; } wraps.style.display = g ? '' : 'none'; }
  else wraps.style.display = ''; if (G.race || G.duel) { $('clock').textContent = clock(G.race ? G.race.t * 1000 / 60 : G.duel.t * 1000); const g = G.toGate(); if (g) { if (G.duel) $('gate').textContent = `${Math.round(g.d)} m to go`; wraps.style.transform = `rotate(${g.a.toFixed(3)}rad)`; } }
}

/* ---------- driving: keys, thumb, gamepad ---------- */
const keys = new Set(), stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, press = { boost: false, jump: false }; let steer = 0;
const down = (...a) => a.some((k) => keys.has(k));
function controls(dt) {
  const i = G.input, g = pad(dt), kx = (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0), kz = (down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0); steer += (kx - steer) * (1 - Math.exp(-(kx ? 9 : 14) * dt));
  let sx = stick.x, sy = -stick.y; if (g && Math.hypot(g.x, g.y) > 0.12) { sx = g.x; sy = -g.y; } const p = Math.min(1, Math.hypot(sx, sy));
  i.aim = null; i.push = 0; if (p > 0.12) { i.aim = G.chase.yaw - Math.atan2(sx, sy); i.push = clamp((p - 0.12) / 0.7, 0, 1); }
  i.throttle = clamp(kz + (g?.go || 0), -1, 1); i.steer = Math.abs(steer) < 0.02 ? 0 : steer; i.boost = press.boost || down('ShiftLeft', 'ShiftRight') || !!g?.boost; if (i.boost && press.boost && i.push < 0.2 && !i.throttle) { i.throttle = 1; } const j = press.jump || down('Space') || !!g?.jump; if (j) i.jump = true; else if (!i.tap) i.jump = false;
}
const tapJump = () => { G.input.jump = true; G.input.tap = true; };
let was = [];
function pad(dt) {
  const p = navigator.getGamepads?.() || []; const g = [...p].find((x) => x && x.connected && x.mapping === 'standard'); if (!g) return null; const b = (n) => g.buttons[n]?.pressed, hit = (n) => b(n) && !was[n], dead = (v) => (Math.abs(v) < 0.14 ? 0 : v), lx = dead(g.axes[0] || 0), ly = dead(g.axes[1] || 0), rx = dead(g.axes[2] || 0), ry = dead(g.axes[3] || 0);
  if (rx || ry) { if (G.mode === 'photo') { G.photo.yaw -= rx * dt * 2; G.photo.pitch += ry * dt * 1.4; } else G.chase.look(rx * dt * 2.6, ry * dt * 1.6); }
  if (G.mode === 'drive') { if (hit(2) || hit(1)) horn(); if (hit(3)) photoOn(); if (hit(12)) hello(); if (hit(9)) open('menu'); if (hit(8)) open('map'); if (hit(4) && (G.race || G.liveRace)) G.lastGate(); if (hit(13) && live()) hudL.openPick(); if (hit(0) && !live() && G.near?.kind === 'course' && Math.hypot(G.body.vx, G.body.vz) < 1) race(G.near.course.id); } else if (G.mode === 'photo' && hit(1)) photoOff();
  was = g.buttons.map((x) => x.pressed); return { x: lx, y: ly, go: (g.buttons[7]?.value || 0) - (g.buttons[6]?.value || 0), boost: b(5) || b(10), jump: b(0) };
}
const horn = () => { sound.start(); sound.horn(); const a = G.honk(); if (a) setTimeout(() => { if (G.mode === 'drive' && !sheet.open) sound.voice(a.local.recipe, clamp(1 - a.d / 30, 0.2, 0.8)); }, 650 + a.d * 20); };
addEventListener('keydown', (e) => {
  if (!G || !ready || inLobby() || lobby?.asking || sheet.open || $('dialog').open || e.ctrlKey || e.metaKey || e.altKey || wo.dataset.mode === 'load') return; const on = e.target.closest?.('button,a,input,select'), k = e.code; if (hudL?.picking && hudL.key(e)) return;
  if (G.mode === 'photo') { if (k === 'Escape' || k === 'KeyP') { e.preventDefault(); photoOff(); } else if (k === 'Enter' && !on) shoot(); return; }
  if (k === 'Space' || k === 'Enter') { if (on) return; e.preventDefault(); if (k === 'Enter' && !live() && G.near?.kind === 'course') return race(G.near.course.id); }
  if (/^Arrow|^Escape$/.test(k)) e.preventDefault(); /* or the same press shuts the sheet it opens */ if (e.repeat) return; if (/^(?:Arrow\w+|Key[WASD]|Space|Shift\w+)$/.test(k)) { keys.add(k); sound.start(); return; }
  ({ KeyH: horn, KeyM: () => open('map'), KeyP: photoOn, KeyR: () => (G.race || G.liveRace) && G.lastGate(), KeyC: () => live() && hudL.openPick(), KeyG: () => (live() ? lobby.peopleBox() : G.race ? open('pause') : !G.duel && together()), KeyL: () => open('book'), Escape: () => (G.race ? open('pause') : open('menu')), KeyT: () => !live() && open('trials'), KeyE: hello })[k]?.();
});
addEventListener('keyup', (e) => keys.delete(e.code)); const letGo = () => { keys.clear(); fingers.clear(); gap = 0; stick.id = null; stick.x = stick.y = 0; press.boost = press.jump = false; paintStick(); document.querySelectorAll('.wo-pad.on').forEach((b) => b.classList.remove('on')); };
addEventListener('blur', letGo); document.addEventListener('visibilitychange', () => { if (document.hidden) { letGo(); keep(true); } sound.sleep(document.hidden); }); addEventListener('pagehide', () => keep(true)); wo.addEventListener('contextmenu', (e) => e.preventDefault());

const base = $('stick'), nub = base.firstElementChild;
function paintStick() { base.classList.toggle('on', stick.id != null); if (stick.id == null) { base.style.transform = nub.style.transform = ''; return; } const r = base.offsetWidth / 2; nub.style.transform = `translate(${stick.x * r * 0.66}px,${stick.y * r * 0.66}px)`; }
const fingers = new Map(); let gap = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (!G || !ready) return; if (e.pointerType === 'touch') wo.classList.add('is-touch'); else if (e.pointerType === 'mouse') wo.classList.remove('is-touch'); try { canvas.setPointerCapture(e.pointerId); } catch { /* it already ended */ } sound.start(); const W = innerWidth, H = innerHeight;
  if (G.mode === 'drive' && e.pointerType !== 'mouse' && stick.id == null && e.clientX < W * 0.48 && e.clientY > H * 0.42) { const b = base.getBoundingClientRect(), r = b.width / 2, cx = clamp(e.clientX, r + 6, W * 0.48), cy = clamp(e.clientY, H * 0.42 + r * 0.6, H - r - 6); base.style.transform = `translate(${cx - (b.left + r)}px,${cy - (b.top + r)}px)`; Object.assign(stick, { id: e.pointerId, ox: cx, oy: cy }); steerTo(e); return; }
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, side: e.button === 2 || e.shiftKey }); gap = 0;
});
function steerTo(e) { const r = base.offsetWidth / 2 * 0.78; let x = (e.clientX - stick.ox) / r, y = (e.clientY - stick.oy) / r; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; paintStick(); }
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId === stick.id) return steerTo(e); const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; const two = fingers.size > 1, k = 2.6 / Math.min(innerWidth, 900);
  if (two) { const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap && d > 8) { if (G.mode === 'photo') { G.photo.dist *= gap / d; sliders(); } else G.chase.near(gap / d); } gap = d; }
  if (G.mode === 'photo') { if (two || f.side) { G.pan(dx / (two ? 2 : 1), dy / (two ? 2 : 1)); sliders(); } else { G.photo.yaw -= dx * k; G.photo.pitch += dy * k * 0.8; } } else if (!two && ['drive'].includes(G.mode)) G.chase.look(dx * k, dy * k * 0.7);
});
const lift = (e) => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; paintStick(); return; } const f = fingers.get(e.pointerId); fingers.delete(e.pointerId); gap = 0; if (f && e.type === 'pointerup' && e.pointerType === 'touch' && G.mode === 'drive' && e.timeStamp - f.t < 230 && Math.hypot(e.clientX - f.x0, e.clientY - f.y0) < 9) tapJump(); };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (!G || !ready) return; const k = Math.exp(clamp(e.deltaY * (e.deltaMode ? 24 : 1), -240, 240) * 0.0011); if (G.mode === 'photo') { G.photo.dist *= k; sliders(); } else G.chase.near(k); }, { passive: false });
for (const [id, name] of [['p-boost', 'boost'], ['p-jump', 'jump']]) { const b = $(id), off = () => { press[name] = false; b.classList.remove('on'); }; b.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* it already ended */ } press[name] = true; b.classList.add('on'); sound.start(); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off); b.addEventListener('click', (e) => { if (!e.detail && name === 'jump') tapJump(); }); }
$('p-horn').addEventListener('pointerdown', (e) => { e.preventDefault(); $('p-horn').classList.add('on'); horn(); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('p-horn').addEventListener(t, () => $('p-horn').classList.remove('on')); $('p-horn').addEventListener('click', (e) => { if (!e.detail) horn(); });
$('mini').onclick = () => open('map'); $('b-menu').onclick = () => open(G.race ? 'pause' : 'menu'); $('b-photo').onclick = () => photoOn(); $('b-reset').onclick = () => { G.lastGate(); blink(); canvas.focus({ preventScroll: true }); }; $('b-quit').onclick = () => { if (live()) return lobby.leaveBox(); if (G.duel) G.quit(); else G.leave(); canvas.focus({ preventScroll: true }); };

/* ---------- sheets ---------- */
const btn = (textContent, onclick, kind = 'plain') => el('button', { className: 'btn btn-' + kind, type: 'button', textContent, onclick });
const seg = (items, value, pick, label) => { const s = el('div', { className: 'wo-seg', role: 'group', 'aria-label': label }); s.append(...items.map(([v, t]) => el('button', { type: 'button', textContent: t, 'aria-pressed': v === value, onclick: () => { for (const b of s.children) b.setAttribute('aria-pressed', b.textContent === t); pick(v); } }))); return s; };
const TIMES = [['morning', 'Morning'], ['noon', 'Noon'], ['golden', 'Golden hour']];
/* the last one picked wins, however fast they are pressed */
let sky = null; const setTime = async (t) => { sky = t; if (G.timing) return; G.timing = true; try { while (sky) { const n = sky; sky = null; await G.setTime(n); dirty = 3; } } catch { save.time = G.land.time; if (sheet.open && trail.at(-1)?.[0] === 'menu') paint(); toast('The sky could not be loaded', 'Check your connection and pick it again.'); } finally { G.timing = false; } keep(true); };
const VIEWS = {
  menu: { title: 'The island', body: (b) => {
    if (live()) { b.append(el('p', { textContent: 'The others drive on while this is open.' }), el('div', { className: 'wo-line' }, 'Sound', toggle(save.sound, 'Sound', (v) => { save.sound = v; sound.set(v); keep(true); })), el('div', { className: 'wo-stack' }, btn('Keep driving', shut, 'primary'), G.liveRace?.state === 'run' ? btn('Back to the last gate', () => { shut(); G.lastGate(); }) : '', btn('Players', () => { shut(); lobby.peopleBox(); }), lobby.mine() ? btn(lobby.stopText(), () => { shut(); lobby.stopBox(); }) : '', btn('How to drive', () => open('help', null, 1)), btn(lobby.state.room?.practice ? 'Leave the practice room' : 'Leave the room', () => { shut(); lobby.leaveBox(); }))); return; }
    const tile = (i, t, s, go) => el('button', { className: 'wo-tile', type: 'button', onclick: go }, icon(i), el('span', {}, el('b', { textContent: t }), el('small', { textContent: s }))), runs = COURSES.filter((c) => bestRun(c.id)).length;
    b.append(el('div', { className: 'wo-grid' }, tile('w-people', 'Play together', 'Race or drive with others', () => together()), tile('w-flag', 'Time trials', runs ? `${runs} of 3 driven` : '3 courses, race your ghost', () => open('trials', null, 1)), tile('w-book', 'Logbook', `${save.done.length} of 10 goals`, () => open('book', null, 1)), tile('w-map', 'Map', `${save.places.length} of 9 places seen`, () => open('map', null, 1)), tile('w-photo', 'Photo mode', 'Full HD or 4K', () => { shut(); photoOn(); }), tile('w-post', 'Beacons', posts ? `${posts.length} on the island` : 'Signposts on Base', () => open('beacons', null, 1)), tile('w-cup', 'Leaderboard', 'This week on Base', () => open('board', null, 1))),
      el('div', { className: 'wo-line wide' }, 'Time of day', seg(TIMES, save.time, setTime, 'Time of day')),
      el('div', { className: 'wo-line' }, 'Sound', toggle(save.sound, 'Sound', (v) => { save.sound = v; sound.set(v); keep(true); })),
      el('div', { className: 'wo-stack' }, btn('Keep driving', shut, 'primary'), el('a', { className: 'btn btn-plain', href: bench, textContent: 'Back to the workshop' }), btn('How to drive', () => open('help', null, 1))));
  } },
  pause: { title: 'Time trial paused', body: (b) => { b.append(el('div', { className: 'wo-stack' }, btn('Keep driving', shut, 'primary'), btn('Back to the last gate', () => { shut(); G.lastGate(); }), btn('Start again', () => race(G.race.course.id)), btn('Leave the time trial', () => { G.leave(); shut(); }))); } },
  help: { title: 'How to drive', body: (b) => { const rows = touchy() ? [['Drive', 'Slide your left thumb'], ['Look around', 'Drag on the right side'], ['Closer or further', 'Pinch'], ['Jump', 'Tap the view, or the arrow button'], ['Boost', 'Hold the amber button'], ['Refill boost', 'Pick up loose bolts, or wait'], ['Talk to a local', 'Stop beside one']] : [['Drive', 'W A S D or arrow keys'], ['Look around', 'Drag with the mouse'], ['Closer or further', 'Scroll'], ['Jump', 'Space'], ['Boost', 'Hold Shift'], ['Horn', 'H'], ['Talk to a local', 'E, when one is close'], ['Map, logbook, time trials', 'M, L, T'], ['Photo mode', 'P'], ['Play together', 'G'], ['Back to the last gate', 'R'], ['Gamepad', 'Left stick or triggers, A jumps, RB boosts']]; b.append(el('table', { className: 'wo-table' }, el('tbody', {}, ...rows.map(([x, y]) => el('tr', {}, el('th', { scope: 'row', textContent: x }), el('td', { textContent: y })))))); b.append(el('p', { textContent: `${recipe.name} runs on ${recipe.drive}. ${DRIVES[recipe.drive].says}.` })); } },
  trials: { title: 'Time trials', body: (b) => { b.append(el('p', { textContent: 'Pass every gate. The pale robot beside you is your own best run.' }), el('div', { className: 'wo-list' }, ...COURSES.map((c) => el('div', { className: 'wo-item' }, el('div', {}, el('b', { textContent: c.name }), el('small', { textContent: `${c.text}. ${(c.length / 1000).toFixed(1)} km.` }), el('small', { textContent: best(c) })), btn('Start', () => race(c.id), 'primary')))), btn('Leaderboard', () => open('board', null, 1))); } },
  book: { title: 'Logbook', body: (b) => {
    b.append(el('p', { textContent: `${save.done.length} of 10 goals reached. ${save.gears.length} of 24 golden gears, ${save.bolts} loose bolts and ${(save.metres / 1000).toFixed(1)} km so far.` }), el('div', { className: 'wo-list' }, ...GOALS.map((g) => { const done = save.done.includes(g.id), v = Math.min(g.need, g.now(save)), n = g.need % 1 || g.unit ? v.toFixed(v === g.need && g.need % 1 === 0 ? 0 : 1) : Math.floor(v), bar = el('i'); bar.style.width = (done ? 100 : v / g.need * 100) + '%'; return el('div', { className: 'wo-item' + (done ? ' done' : '') }, icon(done ? 'w-tick' : 'w-flag'), el('div', {}, el('b', { textContent: g.name }), el('small', { textContent: `${g.text}. ${done ? 'Done.' : `${n} of ${g.need}${g.unit ? ' ' + g.unit : ''}.`}` }), el('div', { className: 'wo-prog' }, bar))); })), ...locals(), el('small', { textContent: 'Your logbook is kept in this browser.' }));
  } },
  map: { title: 'Map', body: (b) => {
    const c = el('canvas'), box = el('div', { className: 'wo-whole' }, c), foot = el('div', { className: 'wo-item' }), tags = {}; let on = null; const show = (z) => { on = z.id; for (const k in tags) tags[k].setAttribute('aria-pressed', k === on); const seen = save.places.includes(z.id), n = GEARS.filter((g) => near(G.gears[g.id], z) && !save.gears.includes(g.id)).length; foot.replaceChildren(el('div', {}, el('b', { textContent: z.name }), el('small', { textContent: (seen ? '' : 'Drive there once and you can travel to it from here. ') + (n ? `${n} golden ${n === 1 ? 'gear' : 'gears'} still hidden around here.` : 'All golden gears around here are found.') }))); if (seen && !(live() && hudL.mode !== 'drive')) foot.append(btn('Travel', () => { G.leave(true); endRace(); shut(); blink(); G.go(z.id); }, 'primary')); };
    for (const z of map.ZONES) { const [x, y] = toMap(z.x, z.z, 100), t = tags[z.id] = el('button', { type: 'button', className: save.places.includes(z.id) ? 'seen' : '', onclick: () => show(z) }, el('span', { textContent: z.name })); const n = NUDGE[z.id] || [0, 0]; t.style.left = clamp(x + n[0], 14, 86) + '%'; t.style.top = y + n[1] + '%'; box.append(t); }
    const leg = [['#0f8d79', 'Time trial start'], ['#f0a62c', 'Gear found'], ['#3f6fb5', 'Local robot']]; if (posts) leg.push(['#8d6239', 'Beacon']); const crowd = live(); if (crowd && hudL.mode !== 'drive') leg.splice(0, 9, ['#e2703f', hudL.mode === 'race' ? 'Next gate' : 'Nearest gear'], hudL.mode === 'race' ? ['#ffffff', 'Gate'] : ['#f0a62c', 'Gear']); if (crowd) { const ps = lobby.state.room?.players || []; if (ps.some((p) => !p.bot && p.id !== lobby.state.room.you)) leg.push(['#cf3a2b', 'Player']); if (ps.some((p) => p.bot)) leg.push(['#7a7265', 'Computer racer']); } b.append(box, el('div', { className: 'wo-legend' }, ...leg.map(([col, t]) => { const s = el('span', { textContent: t }); s.style.setProperty('--c', col); return s; })), foot);
    paintMap().then(() => { const w = Math.round((c.clientWidth || 340) * Math.min(2, devicePixelRatio || 1)); c.width = c.height = w; const all = G.marks(true), who = (m) => m.kind === 'mate'; if (!crowd) return drawWhole(c, G.now.x, G.now.z, G.body.ry, all, G.race?.course);
      /* the others drive on while the map is open: they lie over the names of the places and move */
      const over = el('canvas', { width: w, height: w, className: 'over' }); box.append(over); const paint = () => { if (!over.isConnected || !live()) return clearInterval(t); const l = G.marks(true); drawWhole(c, 1e5, 1e5, 0, l.filter((m) => !who(m)), G.liveRace?.course); drawOver(over, G.now.x, G.now.z, G.body.ry, l.filter(who)); }, t = setInterval(paint, 300); paint(); }); show(G.zone || map.ZONES[0]);
  } },
  result: { title: 'Finished', body: (b, r) => {
    r ||= result; const diff = r.best ? r.ms - r.best : null; b.append(el('div', { className: 'wo-end' }, el('span', { className: 'wo-big', textContent: clock(r.ms) }), el('p', { className: r.better ? 'good' : '', textContent: diff == null ? 'Your first time. Next lap you race your own ghost.' : r.better ? `New best, ${(-diff / 1000).toFixed(2)} s faster` : `${(diff / 1000).toFixed(2)} s behind your best of ${clock(r.best)}` }), el('p', { textContent: `${r.course.name} with ${recipe.name}` })),
      el('div', { className: 'wo-stack' }, btn('Drive again', () => race(r.course.id), 'primary'), btn('Put it on the board on Base', (e) => onBase(e.target, (c) => c.submitRun({ course: r.course.id, ms: r.ms, code }))), btn('Leaderboard', () => open('board', r.course.id, 1)), btn('Keep driving', shut)), el('small', { textContent: 'The board lives in a contract on Base. Your wallet asks before anything is sent, and you pay only the network fee.' }));
  } },
  board: { title: 'Leaderboard', body: (b, id = 0) => {
    const box = el('div'); id ??= 0; const load = async (n) => { box.dataset.n = n; box.replaceChildren(el('p', { textContent: 'Reading the board from Base.' })); try { const m = await base8(), live = await m.contractLive(); if (box.dataset.n !== String(n)) return; if (!live) return void box.replaceChildren(el('p', { textContent: 'The contract is not on Base yet, so there are no times to show. Finish a time trial and choose "Put it on the board" to be the first.' })); const d = await m.board(n); if (box.dataset.n !== String(n)) return;
      if (!d.rows.length) box.replaceChildren(el('p', { textContent: 'Nobody has put a time on this course this week.' })); else { const rows = d.rows.map((r, i) => { const who = el('a', { href: 'https://basescan.org/address/' + r.player, target: '_blank', rel: 'noopener noreferrer', textContent: short(r.player) }); m.basename?.(r.player).then((v) => { if (v) who.textContent = v; }).catch(() => {}); return el('tr', {}, el('td', { textContent: i + 1 }), el('td', {}, who), el('td', {}, el('a', { href: '../app/index.html#' + 'rival-' + String(r.digits).padStart(9, '0'), textContent: 'See robot' })), el('td', { className: 'mono', textContent: clock(r.ms) })); }); box.replaceChildren(el('table', { className: 'wo-table' }, el('tbody', {}, ...rows))); }
      if (d.endsAt) box.append(el('p', { textContent: `This board closes on ${day(d.endsAt)} at 00:00 UTC, then a new week begins.` })); } catch (e) { if (box.dataset.n === String(n)) box.replaceChildren(el('p', { textContent: plain(e, 'The board could not be read from Base. Try again in a moment.') }), btn('Try again', () => load(n))); } };
    b.append(seg(COURSES.map((c) => [c.id, c.name]), id, load, 'Course'), box, el('small', { textContent: 'Times are reported by each player\u2019s browser.' })); load(id);
  } },
  beacons: { title: 'Beacons', body: (b) => { const note = el('small', { textContent: posts ? (posts.length ? `${posts.length} beacons stand on the island. They show on the map too.` : 'No beacons stand on the island yet. Leave the first one.') : 'They are read from Base when you switch them on.' }); b.append(el('p', { textContent: 'Signposts that other drivers left behind, each at the spot where they stood.' }), el('div', { className: 'wo-line' }, 'Show beacons', toggle(!!posts, 'Show beacons', async (v, t) => { if (!v) { posts = null; G.setBeacons(null); dirty = 2; note.textContent = 'They are read from Base when you switch them on.'; return; } note.textContent = 'Reading beacons from Base.'; t.disabled = true; try { await loadPosts(); note.textContent = posts.length ? `${posts.length} beacons stand on the island. They show on the map too.` : 'No beacons stand on the island yet. Leave the first one.'; } catch (e) { t.setAttribute('aria-checked', false); note.textContent = plain(e, 'The beacons could not be read from Base. Try again in a moment.'); } t.disabled = false; })), note, btn('Leave a beacon here', () => open('leave', null, 1), 'primary')); } },
  leave: { title: 'Leave a beacon here', body: async (b) => {
    if (map.depthAt(G.now.x, G.now.z) >= 0.4) { b.append(el('p', { textContent: 'A beacon needs dry land under it. Drive off the water or the pier, then leave it there.' })); return; }
    b.append(el('p', { textContent: 'Loading the phrases.' })); let m; try { m = await base8(); } catch (e) { b.replaceChildren(el('p', { textContent: plain(e) })); return; } const x = Math.round(G.now.x), z = Math.round(G.now.z), ph = el('select', { id: 'bc-p' }, ...m.PHRASES.map((t, i) => el('option', { value: i, textContent: t.replace('{}', '...') }))), wd = el('select', { id: 'bc-w' }, ...m.WORDS.map((t, i) => el('option', { value: i, textContent: t }))), sign = el('p', { className: 'wo-sign' }), draw = () => { sign.textContent = m.PHRASES[ph.value].replace('{}', m.WORDS[wd.value]); }; ph.onchange = wd.onchange = draw; draw();
    b.replaceChildren(sign, el('label', { className: 'wo-f' }, 'Phrase', ph), el('label', { className: 'wo-f' }, 'Word', wd), btn('Leave it on Base', (e) => onBase(e.target, (c) => c.placeBeacon({ x, z, phrase: +ph.value, word: +wd.value })).then((r) => { if (r) { loadPosts().catch(() => {}); shut(); } }), 'primary'), el('small', { textContent: `It stands where you are now${G.zone ? ', at ' + G.zone.name : ''}. Each address has one beacon, so a new one replaces your last. You pay only the network fee.` }));
  } },
};
/* who has been met, and where the others are to be found */
function locals() {
  const all = G.crew?.list; if (!all) return []; const met = all.filter((L) => save.met.includes(L.id)); return [el('h3', { className: 'wo-sub', textContent: 'Robots met' }), el('p', { textContent: `${met.length} of ${all.length}. The computer drives them. Stop beside one and say hello.` }), el('div', { className: 'wo-list wo-met' }, ...[...met, ...all.filter((L) => !met.includes(L))].map((L) => { const known = met.includes(L); return el('div', { className: 'wo-item' + (known ? ' done' : '') }, icon(known ? 'w-tick' : 'w-map'), el('div', {}, el('b', { textContent: known ? L.recipe.name : G.crew.place(L) }), el('small', { textContent: known ? L.def.job[0].toUpperCase() + L.def.job.slice(1) + '.' : 'Not met yet' }))); }))];
}
const NUDGE = { meadow: [-3, -4], forest: [-2, -4], garden: [2, 5], plaza: [0, 4], desert: [4, 2], harbour: [0, 2] };
const near = (g, z) => { let b = null, d = 1e9; for (const q of map.ZONES) { const k = Math.hypot(g.x - q.x, g.z - q.z) / q.r; if (k < d) { d = k; b = q; } } return b === z; };
function toggle(value, label, f) { const t = el('button', { className: 'wo-switch', type: 'button', role: 'switch', 'aria-checked': value, 'aria-label': label }); t.onclick = () => { const v = t.getAttribute('aria-checked') !== 'true'; t.setAttribute('aria-checked', v); f(v, t); }; return t; }
let trail = [];
function open(name, arg = null, deeper = 0) {
  if (!ready || G.mode === 'photo' || wo.dataset.mode === 'load') return; if (!deeper) trail = []; trail.push([name, arg]); paint(); if (!sheet.open) { letGo(); sheet.showModal(); }
}
function paint() { const [name, arg] = trail.at(-1), v = VIEWS[name], b = $('sheet-b'); $('sheet-h').textContent = v.title; $('sheet-back').hidden = trail.length < 2; b.replaceChildren(); b.className = 'wo-body is-' + name; v.body(b, arg ?? undefined); b.scrollTop = 0; }
function shut() { if (sheet.open) sheet.close(); }
$('sheet-x').onclick = shut; $('sheet-back').onclick = () => { trail.pop(); paint(); }; for (const d of [sheet, $('dialog')]) d.addEventListener('close', () => { $('toast').classList.remove('in-sheet'); wo.append($('toast')); prev = 0; setTimeout(cheer, 500); }); sheet.addEventListener('close', () => { trail = []; prev = 0; if (ready) canvas.focus({ preventScroll: true }); }); sheet.addEventListener('click', (e) => { if (e.target === sheet) { const r = sheet.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) shut(); } });

/* ---------- Base: loaded only when a visitor opens something that needs it ---------- */
let posts = null; const plain = (e, other = 'The Base features could not be loaded. Check your connection and try again.') => (e?.message && /^[A-Z][^{}<>]{8,180}\.$/.test(e.message) && !/fetch|module|undefined|null|import/i.test(e.message) ? e.message : other);
async function base8() { try { return (chainMod ||= await import('../js/chain.js')); } catch { throw new Error('The Base features could not be loaded. Check your connection and try again.'); } }
async function onBase(b, act) { b.disabled = true; try { const m = await base8(); chain ||= m.createChain($('dialog'), { say: toast, onState: () => {} }); return await act(chain); } catch (e) { toast('That did not work', plain(e, 'Nothing was sent. Try again in a moment.')); return null; } finally { b.disabled = false; } }
async function loadPosts() { const m = await base8(); const live = await m.contractLive(), list = live ? await m.beacons(100) : []; posts = list.filter((b) => m.PHRASES[b.phrase] && m.WORDS[b.word] && map.depthAt(b.x, b.z) < 0.4).map((b) => ({ ...b, text: m.PHRASES[b.phrase].replace('{}', m.WORDS[b.word]), ry: faceRoad(b.x, b.z) })); G.setBeacons(posts); dirty = 3; }
/* a signpost turns towards the nearest road */
function faceRoad(x, z) { let d = 1e9, a = 0; for (const r of map.ROADS) for (const p of r.points) { const k = Math.hypot(p[0] - x, p[1] - z); if (k < d) { d = k; a = Math.atan2(p[0] - x, p[1] - z); } } return d < 4 ? a + Math.PI / 2 : a; }

/* ---------- photo mode ---------- */
let ui = null;
const P = { tall: innerHeight > innerWidth, big: false };
function framePhoto() {
  const W = wo.clientWidth, H = wo.clientHeight, rig = $('rig').getBoundingClientRect(), side = H <= 520, x0 = 10, y0 = side ? 10 : 68, w = side ? W - rig.width - 34 : W - 20, h = side ? H - 20 : rig.top - y0 - 12, a = P.tall ? 9 / 16 : 16 / 9, fw = Math.min(w, h * a), fh = fw / a, f = { x: x0 + (w - fw) / 2, y: y0 + (h - fh) / 2, w: fw, h: fh }; G.photo.frame = f; G.photo.tall = P.tall; G.photo.big = P.big; Object.assign($('frame').style, { left: f.x + 'px', top: f.y + 'px', width: f.w + 'px', height: f.h + 'px' });
}
function sliders() { if (!ui) return; ui.high.value = G.photo.high; ui.zoom.value = -Math.log(clamp(G.photo.dist, 1.6, 60)); }
let watcher = null; /* the back button of an Android phone leaves photo mode, not the island */
function photoOn() {
  if (!ready || G.mode !== 'drive' || live() && hudL.mode !== 'drive') return; if (G.race?.state === 'count') return; letGo(); $('ask').hidden = true; const rig = $('rig'), range = (min, max, label, set) => el('input', { type: 'range', min, max, step: 0.01, 'aria-label': label, oninput: (e) => set(+e.target.value) }); G.photo.tall = P.tall; G.enterPhoto();
  ui = { high: range(0.1, 14, 'Height', (v) => { G.photo.high = v; }), zoom: range(-Math.log(60), -Math.log(1.6), 'Zoom', (v) => { G.photo.dist = Math.exp(-v); }) }; const face = [[null, 'Own'], ['happy', 'Happy'], ['calm', 'Calm'], ['wink', 'Wink'], ['wide', 'Wide'], ['angry', 'Angry']];
  const shot = el('button', { className: 'btn btn-primary wo-snap', type: 'button', id: 'ph-shoot', onclick: shoot }, icon('w-photo'), 'Take photo');
  rig.replaceChildren(el('div', { className: 'wo-row' }, seg(face, null, (v) => { G.look.face = v; }, 'Face')), el('div', { className: 'wo-row' }, seg([[0, 'Stand'], [1, 'Wave']], 0, (v) => { G.look.wave = v; }, 'Pose'), seg([[false, 'Portrait'], [true, 'Landscape']], !P.tall, (v) => { P.tall = !v; framePhoto(); }, 'Shape')), el('div', { className: 'wo-row' }, el('label', {}, 'Height', ui.high), el('label', {}, 'Zoom', ui.zoom)), el('div', { className: 'wo-row' }, seg([[false, 'Full HD'], [true, '4K']], P.big, (v) => { P.big = v; framePhoto(); }, 'Size'), shot));
  try { watcher = new CloseWatcher(); watcher.onclose = photoOff; } catch { /* older browsers: the Done button */ }
  G.look.wave = 0; $('photo').hidden = false; wo.dataset.mode = 'photo'; framePhoto(); sliders(); $('ph-done').focus({ preventScroll: true });
}
function photoOff() { watcher?.destroy(); watcher = null; $('photo').hidden = true; wo.dataset.mode = 'drive'; ui = null; fingers.clear(); G.leavePhoto(); prev = 0; if (G.near) ask(G.near); canvas.focus({ preventScroll: true }); setTimeout(cheer, 3000); }
$('ph-done').onclick = photoOff; let busy = false;
async function shoot() {
  if (busy) return; busy = true; const b = $('ph-shoot'); b.disabled = true; held = true; blink(); await new Promise((r) => setTimeout(r, 30));
  try { const r = await G.snap(); if (!r) toast('The photo could not be made', 'This device has too little graphics memory for it. Close a few tabs and try again.'); else { const url = URL.createObjectURL(r.blob), name = `${recipe.name}-${G.zone?.id || 'island'}-${r.w}x${r.h}.png`, a = el('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); toast('Photo saved', `${r.w} by ${r.h} pixels.${P.big && Math.max(r.w, r.h) < 3840 ? ' 4K does not fit on this device, so it is in Full HD.' : ''}`); if (G.land?.time === 'golden' || save.time === 'golden') { save.golden = 1; if (!save.done.includes('photo')) { save.done.push('photo'); HEAR.goal(GOALS.find((g) => g.id === 'photo')); } keep(true); } } }
  finally { held = false; busy = false; b.disabled = false; prev = 0; }
}
addEventListener('hashchange', () => { const c = location.hash.slice(1); if (decode(c) && c !== code) location.reload(); });
if (q.has('play') || q.has('room')) { wo.classList.add('in-lobby'); together({ room: q.get('room') || '' }); }
begin();
