/* One room: who is in it, what they play and who was first. The server runs it for people who play together, and the page
   runs the very same code for a practice room. It has no clock, no timers and no chance of its own: the caller hands them in.

   createRoom({ code, seed, now, practice, opts, send, changed, record, gone, token }) -> room
     send(id | null, msg)  a message for one player, or for all of them      changed()  the list of rooms or the saved copy is out of date
     record(result)        a finished game, for the statistics                gone(id, why)  this player is out: close the line
     token()               a word nobody can guess, for coming back
   join({ id, pid, name, build }) -> { ok, why, id, resume }     id is the caller's; pid is the account and never leaves the server
   leave(id) drop(id) back(id, build) find(resume) -> id | null  who(pid) -> id | null
   hear(id, msg)  tick(now)  wants() -> ms until the next tick is due, or Infinity     info()  dump()  load(obj)
   Call tick(now) before each of the others: it sets the room's clock. Call it again when wants() says so. */
import * as R from './rules.js';
import { raceBot, huntBot } from './racers.js';

const num = (v) => typeof v === 'number' && Number.isFinite(v), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), round = (v, k) => Math.round(v * k) / k;
const NEAR = 15, SLACK = 40 /* metres a robot may be ahead of what its top speed allows */, BLIND = 30e3 /* so long a line may be down in one race and gates still count unseen */, IDLE = 600e3;

export function createRoom({ code = '', seed = 1, now = 0, practice = false, opts = {}, send = () => {}, changed = () => {}, record = () => {}, gone = () => {}, token = () => 'here' } = {}) {
  let T = now, die = R.dice(seed), fresh = false /* the room as a whole must be sent */, nextBot = 101;
  const S = { code, opts: R.cleanOpts(opts), state: 'wait', host: null, players: [], out: [], at: 0, until: 0, first: 0, startAt: 0, doneAt: 0, seed: 0, grid: {}, gears: [], gearNo: 0, table: null, left: [], frame: 0, bots: now /* the moment the computer racers have reached */, people: 0, empty: false };
  const people = () => S.players.filter((p) => !p.bot), get = (id) => S.players.find((p) => p.id === id), here = () => S.players.filter((p) => !p.bot && p.on), playing = () => S.players.filter((p) => p.in);
  const no = (id, what, why, more) => send(id, { t: 'no', for: what, why, text: R.WHY[why] || R.WHY.bad, ...more });
  const touch = (saved = true) => { fresh = true; if (saved) changed(); };

  /* ---------- what is sent ---------- */
  const card = (p) => ({ id: p.id, name: p.name, build: p.build, ready: p.ready, bot: p.bot, on: p.on, in: p.in, points: p.points, gate: p.i, fin: p.fin, gears: p.gears });
  function whole() {
    fresh = false; const players = S.players.map(card), score = S.opts.mode === 'gears' && S.state !== 'wait' ? tally() : null;
    for (const p of here()) send(p.id, { t: 'room', you: p.id, resume: p.resume, code: S.code, host: S.host, opts: S.opts, state: S.state, startAt: S.startAt, players, score, ...(S.state === 'done' ? { table: S.table } : {}) });
  }
  const flush = () => { if (fresh) whole(); }, all = (m) => { flush(); send(null, m); };
  const tally = () => Object.fromEntries(playing().map((p) => [p.id, p.gears])), gearList = () => S.gears.map((g) => [g.id, g.x, g.z]);
  function goMsg(back, late) {
    const m = { t: 'go', mode: S.opts.mode, at: S.at, course: S.opts.mode === 'race' ? S.opts.course : null, grid: S.grid, seed: S.seed }; if (S.opts.mode === 'gears') m.until = S.until;
    if (back) m.back = true; if (late) m.late = true;
    if (back || late) { m.gates = Object.fromEntries(playing().map((p) => [p.id, p.i])); m.fin = playing().filter((p) => p.fin != null).sort((a, b) => a.fin - b.fin).map((p, i) => ({ id: p.id, ms: p.fin, place: i + 1 })); } return m;
  }
  /* a player who comes into a game that is running, or comes back to it */
  function catchUp(p, back) {
    if (S.state !== 'count' && S.state !== 'run' || !p.in) return; flush(); send(p.id, goMsg(back, !back)); if (S.opts.mode === 'gears') send(p.id, { t: 'gears', list: gearList(), score: tally() });
    const l = S.players.filter((q) => q !== p && q.in && q.at).map((q) => entry(q)); if (l.length) send(p.id, ['s', Math.round(T), l]);
  }

  /* ---------- coming and going ---------- */
  /* metres a second that count: the boosted speed of the drive and a little for the wind */
  const quick = (p) => R.SPEED[R.driveOf(p.build)].fast * 1.15;
  function join({ id, pid = id, name, build }) {
    if (S.out.includes(pid)) return { ok: false, why: 'out' }; if (people().length >= S.opts.max) return { ok: false, why: 'full' };
    /* a room full of computer racers in the middle of a game: the last of them gives its place away */
    if ((S.state === 'count' || S.state === 'run') && S.players.length >= S.opts.max) { const l = S.players.filter((p) => p.bot && p.fin == null).sort((a, b) => a.i - b.i || a.gears - b.gears || a.ms - b.ms)[0]; if (l) { S.players = S.players.filter((q) => q !== l); delete S.grid[l.id]; } }
    const p = { id, pid, name, build: R.cleanBuild(build, name) || R.cleanBuild('bolt-000100000', name), ready: false, bot: false, on: true, in: false, points: 0, since: T, resume: token(), downAt: 0 }; clean(p);
    S.players.splice(people().length, 0, p); S.empty = false; if (!S.host) S.host = id; if (S.state === 'wait') auto(); bots();
    if (S.state !== 'wait' && S.state !== 'done' && S.opts.mode !== 'race') { p.in = true; place(p, slot()); }
    touch(); catchUp(p, false); return { ok: true, why: '', id, resume: p.resume };
  }
  function clean(p) { Object.assign(p, { seq: 0, x: 0, y: 0, z: 0, ry: 0, v: 0, f: 0, at: 0, fresh: false, i: 0, ms: 0, fin: null, gears: 0, bank: 25, blind: 0, heard: T, gapFrom: 0, gapTill: 0, moved: T, trail: [], sayAt: 0, fxAt: 0 }); }
  const slot = () => { const used = new Set(S.players.filter((q) => q.in).map((q) => q.slot)); let i = 0; while (used.has(i)) i++; return i; };
  function place(p, i) { const g = R.grid(S.opts.mode === 'race' ? S.opts.course : null, i % R.PLACES); p.slot = i; Object.assign(p, { x: g.x, y: 0, z: g.z, ry: g.ry, v: 0, f: R.FLAG.ground, at: T, trail: [] }); S.grid[p.id] = i % R.PLACES; }
  /* another name: for somebody who is here, or for one whose result is still shown */
  function rename(id, name) { const p = get(id), code = (b) => R.cleanBuild(b, name) || b; for (const q of [p, ...S.left.filter((l) => l.id === id), ...(S.table || []).filter((r) => r.id === id)]) if (q) { q.name = name; q.build = code(q.build); } touch(); }
  function leave(id, why = 'out') {
    const p = get(id); if (!p || p.bot) return; if (p.in && S.state !== 'wait' && S.opts.mode !== 'drive' && S.state !== 'done') S.left.push({ id: p.id, name: p.name, build: p.build, bot: false, i: p.i, gears: p.gears, fin: p.fin, x: p.x, z: p.z });
    S.players = S.players.filter((q) => q !== p); delete S.grid[id];
    if (!people().length) { S.empty = true; S.host = null; S.state = 'wait'; S.startAt = 0; touch(); return; }
    if (S.host === id) S.host = heir(); bots(); touch(); if (S.state === 'run' || S.state === 'count') over(); if (S.state === 'wait' && S.opts.auto && everyReady()) S.startAt = Math.min(S.startAt, T + 1500);
  }
  /* whoever has been here the longest and is connected */
  const heir = () => [...people()].sort((a, b) => b.on - a.on || a.since - b.since)[0]?.id ?? null;
  function drop(id) { const p = get(id); if (!p || !p.on) return; p.on = false; p.downAt = T; p.v = 0; touch(); }
  function back(id, build) {
    const p = get(id); if (!p) return false; const was = p.on; p.on = true; p.seq = 0; if (!was) { /* what a stalled line still brought in one go belongs to the same silence */ if (T >= p.gapTill) p.gapFrom = Math.min(p.heard, p.downAt); p.gapTill = T + 5000; p.bank = Math.max(p.bank, SLACK + quick(p) * (T - p.heard) / 1000); if (S.state === 'run') p.blind = (p.blind || 0) + T - p.gapFrom; p.lost = p.blind <= BLIND; p.backAt = T; } p.heard = T; p.downAt = 0;
    const b = R.cleanBuild(build, p.name); if (b && (S.state === 'wait' || S.state === 'done')) p.build = b; touch(); catchUp(p, true); return true;
  }

  /* ---------- computer racers: as many as the host wants and as there are places ---------- */
  function bots() {
    if (S.state !== 'wait' && S.state !== 'done') return; const want = S.opts.mode === 'drive' ? 0 : Math.min(S.opts.bots, S.opts.max - people().length), list = S.players.filter((p) => p.bot);
    while (list.length > want) { const p = list.pop(); S.players = S.players.filter((q) => q !== p); }
    while (list.length < want) { const free = R.BOTS.filter((b) => !list.some((p) => p.name === b.name)), b = free[Math.floor(die() * free.length)], p = { id: nextBot++, pid: null, name: b.name, build: b.build, ready: true, bot: true, on: true, in: false, points: 0, since: T }; clean(p); list.push(p); S.players.push(p); }
  }
  const drives = () => people().filter((p) => p.in).map((p) => R.driveOf(p.build));

  /* ---------- a game ---------- */
  /* a quick race with nobody else in it: the computer fills the grid up to four */
  const fill = () => { S.opts.bots = Math.max(S.opts.bots, Math.min(S.opts.max, 4) - people().length); bots(); };
  const everyReady = () => { const l = here(); return l.length > 1 && l.every((p) => p.ready); };
  function auto(wait = R.AUTO) { S.startAt = S.opts.auto && people().length ? (S.startAt || T + wait) : 0; }
  function start(id) {
    if (S.state === 'count' || S.state === 'run') return no(id, 'start', 'running');
    if (S.opts.mode !== 'drive' && S.players.length < 2) return no(id, 'start', 'alone');
    S.state = S.opts.mode === 'drive' ? 'run' : 'count'; S.at = S.opts.mode === 'drive' ? T : T + R.AHEAD; S.until = S.opts.mode === 'gears' ? S.at + R.HUNT : S.at + R.LONGEST; S.seed = Math.floor(die() * 2 ** 31); S.grid = {}; S.first = 0; S.startAt = 0; S.table = null; S.left = []; S.frame = 0; S.people = people().length;
    const order = S.players.map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { const k = Math.floor(die() * (i + 1)); [order[i], order[k]] = [order[k], order[i]]; }
    S.players.forEach((p, i) => { clean(p); p.in = true; p.ready = p.bot; place(p, order[i]); if (p.bot) Object.assign(p, { skill: die(), beat: die() * 6.28, late: 0.12 + die() * 0.35, d: null, way: null }); }); S.bots = S.at;
    S.gears = []; S.gearNo = 0; if (S.opts.mode === 'gears') while (S.gears.length < R.GEARS_OUT) S.gears.push(newGear());
    touch(); all(goMsg()); if (S.opts.mode === 'gears') all({ t: 'gears', list: gearList(), score: tally() });
  }
  function wait() { S.state = 'wait'; S.startAt = 0; S.grid = {}; S.gears = []; S.left = []; for (const p of S.players) { p.in = false; p.ready = p.bot; p.at = 0; p.fresh = false; } bots(); auto(); touch(); }
  /* a place that is empty, and not right in front of somebody */
  function newGear() {
    const taken = (q) => S.gears.some((g) => Math.hypot(g.x - q.x, g.z - q.z) < 30), far = (q, d) => playing().every((p) => Math.hypot(p.x - q.x, p.z - q.z) > d);
    let l = R.GEAR_PLACES.filter((q) => !taken(q)); const m = l.filter((q) => far(q, 70)); if (m.length) l = m; const q = l[Math.floor(die() * l.length)]; return { id: ++S.gearNo, x: q.x, z: q.z };
  }
  function take(p, g) { const next = newGear(); S.gears[S.gears.indexOf(g)] = next; p.gears++; changed(); all({ t: 'took', gear: g.id, id: p.id, next: [next.id, next.x, next.z] }); }
  function pass(p, i, ms) {
    p.i = i; p.ms = ms; changed(); const last = i === R.COURSES[S.opts.course].gates.length - 1; all({ t: 'gate', id: p.id, i, ms: Math.round(ms) }); if (!last) return;
    p.fin = Math.round(ms); if (!S.first) S.first = T; all({ t: 'fin', id: p.id, ms: p.fin, place: playing().filter((q) => q.fin != null && q.fin < p.fin).length + S.left.filter((q) => q.fin != null && q.fin < p.fin).length + 1 }); over();
  }
  /* is there anybody left to wait for */
  function over() {
    if (S.opts.mode === 'drive' || S.state !== 'run' && S.state !== 'count') return; const l = people().filter((p) => p.in); if (!l.length) return finish(); if (S.opts.mode === 'race' && S.state === 'run' && l.every((p) => p.fin != null)) finish();
  }
  function finish() {
    const race = S.opts.mode === 'race';
    /* everybody is in but some computer racers: they finish as they would have, if that is within the minute */
    if (race && people().some((p) => p.in && p.fin != null)) for (const p of S.players) if (p.bot && p.fin == null) { const t = raceBot.rest(p, S.opts.course, drives(), T - S.at); if (S.at + t <= S.first + R.AFTER_FIRST) p.fin = Math.round(t); }
    const rows = [...playing().map((p) => ({ id: p.id, name: p.name, build: p.build, bot: p.bot, i: p.i, fin: p.fin, gears: p.gears, x: p.x, z: p.z, p })), ...S.left.map((q) => ({ ...q, left: true }))];
    let list; if (race) { const ids = R.standing(S.opts.course, rows); list = ids.map((id) => rows.find((r) => r.id === id)); } else list = [...rows].sort((a, b) => !!a.left - !!b.left || b.gears - a.gears);
    S.table = list.map((r, i) => {
      const place = race || r.left ? i + 1 : list.findIndex((q) => !q.left && q.gears === r.gears) + 1, gain = r.left || (race ? r.fin == null : !r.gears) ? 0 : R.POINTS[place - 1] || 0; if (r.p) r.p.points += gain;
      return { id: r.id, name: r.name, build: r.build, bot: r.bot, place, ms: race ? r.fin : null, gears: race ? 0 : r.gears, gain, points: r.p ? r.p.points : 0, ...(r.left ? { left: true } : {}) };
    });
    const idle = people().every((p) => (race ? !p.i : !p.gears)); if (idle && S.opts.auto) S.opts.auto = false; /* nobody was at the wheel */
    if (S.people > 1) record({ mode: S.opts.mode, course: S.opts.course, list: list.filter((r) => r.p && !r.bot).map((r) => ({ pid: r.p.pid, place: S.table.find((q) => q.id === r.id).place, done: race ? r.fin != null : true, gears: race ? 0 : r.gears })) });
    S.state = 'done'; S.doneAt = T; for (const p of S.players) { p.v = 0; p.ready = p.bot; if (p.bot) p.fresh = true; } touch(); all({ t: 'end', mode: S.opts.mode, course: race ? S.opts.course : null, table: S.table });
  }

  /* ---------- what players say ---------- */
  function position(p, m) {
    if (!p.in || S.state === 'wait' || m.length !== 8 || !m.every((v, i) => !i || num(v))) return; const [, seq, x, y, z, ry, v, f] = m; if (seq <= p.seq || seq > 1e9) return; p.seq = seq;
    const X = clamp(x, -640, 640), Y = clamp(y, -20, 140), Z = clamp(z, -640, 640), d = p.at ? Math.hypot(X - p.x, Z - p.z) : 0;
    if (S.opts.mode !== 'drive' && S.state === 'run') { /* nobody covers more ground than a robot can, except back to the last gate */
      const g = S.opts.mode === 'race' ? R.COURSES[S.opts.course].gates[p.i] : null; if (d > p.bank && !(g && Math.hypot(g.x - X, g.z - Z) < NEAR)) return; if (d <= p.bank) p.bank -= d;
    } else if (S.state === 'count' && d > 14) return; /* on the grid */
    if (d > 0.3) p.moved = T; else if (S.opts.mode === 'drive' && T - p.moved > IDLE) { send(p.id, { t: 'kicked', why: 'idle' }); const id = p.id; leave(id); return gone(id, 'idle'); }
    p.x = round(X, 100); p.y = round(Y, 100); p.z = round(Z, 100); p.ry = round(ry - Math.PI * 2 * Math.round(ry / (Math.PI * 2)), 100); p.v = round(clamp(v, -30, 30), 10); p.f = f & 7; p.at = T; p.fresh = true;
    p.trail.push([T, p.x, p.z]); while (p.trail.length > 40 || p.trail.length && T - p.trail[0][0] > 4000) p.trail.shift();
  }
  function gate(p, m) {
    if (S.state !== 'run' || S.opts.mode !== 'race' || !p.in || p.fin != null) return; const C = R.COURSES[S.opts.course], bad = (why) => no(p.id, 'gate', why, { i: m.i, next: p.i + 1 });
    if (!Number.isInteger(m.i) || !num(m.ms)) return no(p.id, 'gate', 'bad'); if (m.i <= p.i) return; if (m.i !== p.i + 1 || m.i >= C.gates.length) return bad('order');
    const g = C.gates[m.i], from = p.i ? C.gates[p.i] : R.grid(S.opts.course, S.grid[p.id] ?? 0), rel = T - S.at, late = T < p.gapTill, near = C.half + 6;
    /* at the gate a moment ago. Positions from while the line was down never came, so then only order and time count */
    if (!(late && p.lost) && !p.trail.some(([, x, z]) => Math.hypot(x - g.x, z - g.z) < near)) return bad('place');
    /* the time must lie within the last second, or within the silence that has just ended */
    const oldest = (late ? p.gapFrom : T) - S.at - 1000; let ms = clamp(m.ms, Math.min(oldest, rel), rel);
    const S0 = R.SPEED[R.driveOf(p.build)], least = p.ms + Math.max(0, Math.hypot(g.x - from.x, g.z - from.z) - 4) / Math.min(R.FAST, S0.fast * 1.04) * 1000; if (ms < least) ms = least; if (ms > rel + 250) return bad('fast');
    /* a gate nobody saw: the robot has shown itself since, and can have come here from there */
    if (late && p.lost && (!(p.at >= p.backAt) || Math.hypot(p.x - g.x, p.z - g.z) > SLACK + quick(p) * (rel - ms) / 1000)) return bad('place');
    pass(p, m.i, ms);
  }
  function gear(p, m) {
    if (S.state !== 'run' || S.opts.mode !== 'gears' || !p.in) return; const g = S.gears.find((q) => q.id === m.id); if (!g) return no(p.id, 'gear', 'late', { id: m.id }); const on = clamp((T - p.at) / 1000, 0.1, 0.25) * p.v, d = Math.min(Math.hypot(g.x - p.x, g.z - p.z), Math.hypot(g.x - p.x - Math.sin(p.ry) * on, g.z - p.z - Math.cos(p.ry) * on));
    if (d > R.REACH) return no(p.id, 'gear', 'far', { id: m.id }); take(p, g);
  }
  function hear(id, m) {
    const p = get(id); if (!p || p.bot || !m || typeof m !== 'object') return; const quiet = T - p.heard; if (quiet > 1000) { p.gapFrom = p.heard; p.gapTill = Math.max(p.gapTill, T + 3000); if (S.state === 'run') p.lost = false; p.bank = Math.min(p.bank, SLACK / 2) + quick(p) * quiet / 1000; } else p.bank = Math.min(T < p.gapTill ? Math.max(p.bank, SLACK) : SLACK, p.bank + quick(p) * quiet / 1000); p.heard = T;
    if (Array.isArray(m)) { if (m[0] === 'p') position(p, m); return; } const boss = S.host === id, idle = S.state === 'wait' || S.state === 'done';
    switch (m.t) {
      case 'ping': if (num(m.c)) send(id, { t: 'pong', c: m.c, s: Math.round(T) }); return;
      case 'gate': return gate(p, m);
      case 'gear': return gear(p, m);
      case 'say': if (Number.isInteger(m.n) && m.n >= 0 && m.n < R.PHRASES.length && T - p.sayAt >= 700) { p.sayAt = T; all({ t: 'say', id, n: m.n }); } return;
      case 'fx': if ((m.k === 'horn' || m.k === 'wave') && T - p.fxAt >= 350) { p.fxAt = T; all({ t: 'fx', id, k: m.k }); } return;
      case 'ready': if (idle && typeof m.on === 'boolean' && p.ready !== m.on) { p.ready = m.on; if (S.state === 'wait' && S.opts.auto && everyReady()) S.startAt = Math.min(S.startAt, T + 1500); touch(false); } return;
      case 'build': { const b = R.cleanBuild(m.build, p.name); if (b && idle) { p.build = b; touch(); } return; }
      case 'set': { if (!boss) return no(id, 'set', 'host'); if (!idle) return no(id, 'set', 'running'); const o = R.cleanOpts(m, S.opts); o.max = Math.max(o.max, people().length); S.opts = o; if (S.state === 'done') wait(); bots(); if (S.startAt) S.startAt = Math.max(S.startAt, T + 10e3); auto(); touch(); return; }
      case 'start': if (!boss) return no(id, 'start', 'host'); if (S.opts.auto && S.state === 'wait' && S.players.length < 2) fill(); return start(id);
      case 'kick': { if (!boss) return no(id, 'kick', 'host'); const q = get(m.id); if (!q || q === p) return; if (q.bot) { if (idle) { S.opts.bots = Math.max(0, S.players.filter((b) => b.bot).length - 1); S.players = S.players.filter((b) => b !== q); touch(); } return; } S.out.push(q.pid); if (S.out.length > 40) S.out.shift(); send(q.id, { t: 'kicked', why: 'host' }); leave(q.id); gone(q.id, 'host'); return; }
      case 'again': if (S.state === 'done') wait(); else if (S.state !== 'wait') { if (boss) wait(); else no(id, 'again', 'host'); } return;
      case 'out': leave(id); gone(id, 'out'); return;
    }
  }

  /* ---------- time goes on ---------- */
  const entry = (p) => [p.id, p.x, p.y, p.z, p.ry, p.v, p.f, p.bot ? 0 : Math.max(0, Math.round(T - p.at))];
  function drive() { /* the computer racers, up to now */
    const race = S.opts.mode === 'race', list = S.players.filter((p) => p.bot && p.in); if (!list.length) { S.bots = T; return; } const who = drives(); let left = 12000;
    while (S.bots < T && S.state === 'run' && left--) {
      const dt = Math.min(100, T - S.bots), t = S.bots - S.at; S.bots += dt;
      for (const p of list) { if (race) { for (const [i, ms] of raceBot.step(p, S.opts.course, who, t, dt)) { if (S.state === 'run') pass(p, i, ms); } } else { const g = huntBot.step(p, S.gears, list, who, die, t, dt); if (g && S.gears.includes(g)) take(p, g); } p.at = T; p.f = R.FLAG.ground; p.fresh = true; }
    }
    S.bots = T;
  }
  function frame() {
    if (T - S.frame < R.FRAME - 4 || !S.players.some((p) => p.fresh)) return; const l = S.players.filter((p) => p.fresh).map((p) => [p.id, entry(p)]); for (const p of S.players) p.fresh = false; S.frame = T;
    for (const p of here()) { const m = l.filter((e) => e[0] !== p.id).map((e) => e[1]); if (m.length) send(p.id, ['s', Math.round(T), m]); }
  }
  function tick(t) {
    if (num(t) && t > T) T = t; for (const p of people()) if (!p.on && T - p.downAt >= R.HOLD) { leave(p.id, 'lost'); gone(p.id, 'lost'); }
    if (S.empty) return;
    if (S.state === 'wait' && S.startAt && T >= S.startAt) { S.startAt = 0; fill(); start(S.host); }
    if (S.state === 'count' && T >= S.at) { S.state = 'run'; for (const p of S.players) p.heard = Math.max(p.heard, S.at); touch(); flush(); }
    if (S.state === 'run') { if (S.opts.mode !== 'drive') drive(); if (S.state === 'run' && S.opts.mode !== 'drive' && (T >= S.until || S.first && T >= S.first + R.AFTER_FIRST)) finish(); }
    if (S.state === 'done' && T >= S.doneAt + 60e3) wait();
    flush(); if (S.state !== 'wait') frame();
  }
  function wants() {
    if (S.empty) return Infinity; if (fresh) return 0; let t = Infinity; const at = (v) => { if (v && v < t) t = v; };
    for (const p of S.players) { if (!p.bot && !p.on) at(p.downAt + R.HOLD); } if (S.state === 'wait') at(S.startAt); if (S.state === 'done') at(S.doneAt + 60e3); if (S.state === 'count') at(S.at);
    if (S.state === 'run' && S.opts.mode !== 'drive') { at(S.until); if (S.first) at(S.first + R.AFTER_FIRST); if (S.players.some((p) => p.bot && p.in)) at(S.frame + R.FRAME); }
    if (S.state !== 'wait' && here().length && S.players.some((p) => p.fresh && (p.bot || here().length > 1))) at(S.frame + R.FRAME); return Math.max(0, t - T);
  }
  return {
    join, leave, rename, drop, back, hear, tick, wants, find: (word) => people().find((p) => p.resume === word)?.id ?? null, who: (pid) => people().find((p) => p.pid === pid)?.id ?? null,
    info: () => ({ code: S.code, mode: S.opts.mode, course: S.opts.course, open: S.opts.open, host: get(S.host)?.name ?? '', n: people().length, on: here().length, max: S.opts.max, state: S.state, auto: S.opts.auto, empty: S.empty, pids: people().map((p) => p.pid) }),
    dump: () => JSON.parse(JSON.stringify({ v: R.V, T, die: die.state(), nextBot, S: { ...S, players: S.players.map(({ trail, way, ...p }) => p) } })),
    load(o) { if (!o || o.v !== R.V) return false; T = o.T; die = R.dice(o.die); nextBot = o.nextBot; Object.assign(S, o.S); for (const p of S.players) { p.trail = []; p.way = null; } fresh = false; return true; },
  };
}
