/* The line to the server: names, the list of rooms, and the one room this page is in. Without a server the same room runs
   inside the page, with computer racers, from the same rules (core.js), so the screens and the game see no difference.

   createLive({ url, store, code, practice, time }) -> live     nothing is sent before connect(), create(), join() or quick()
   live.state   net   'idle' | 'connecting' | 'online' | 'lost' (trying again) | 'none' (this copy has no server) | 'down' (no answer)
                me    { name | null, stats, renameAt }     online  number | null     rooms  [{ code, mode, course, host, n, max, state }]
                link  'off' | 'joining' | 'on' | 'lost' (coming back by itself): the room
                room  null | { code, practice, you, host, opts, state, players, score, table }     go  null | { at, mode, course, grid, seed }
   live.on(name, fn) -> off
     'state' (anything above changed), 'in', 'left' { why }, 'room', 'go', 'gate', 'fin', 'gears', 'took', 'end', 'say', 'fx', 'states', 'no' { for, why }
   connect() check(name) claim(name) rename(name) forget() useKey(text) rooms() create(opts) join(code) quick() practice(opts)
     give a Promise; a refusal rejects with an Error that carries .why
   key() leave() set(opts) ready(on) start() kick(id) say(n) honk() wave() gate(i, ms) gear(id) again() mute(id, on) pos(body) now() close() */
import { LIVE_URL } from './config.js';
import { V, SECRET as KEY, CODE, WHY } from './rules.js';

const HIDE = () => globalThis.document?.hidden === true, WAIT = [400, 1000, 2000, 4000, 8000, 15000], KEEP = 45000;
const oops = (why, text) => Object.assign(new Error(text || WHY[why] || why), { why });
const secret = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/* the page as the browser sees it: a copy opened from a disk or inside one file has no server beside it */
const page = () => { const l = globalThis.location; return l && /^https?:$/.test(l.protocol) ? l.origin : ''; };

export function createLive({ url = LIVE_URL, store = null, code: build = '', practice = false, time = null } = {}) {
  const hears = {}, S = { net: 'idle', online: null, me: { name: null, stats: null, renameAt: 0 }, rooms: [], link: 'off', room: null, go: null, gears: [], muted: new Set() };
  const base = (url || page()).replace(/\/+$/, ''), wsBase = base.replace(/^http/, 'ws');
  let zero = Date.now() - performance.now(), skew = 0, pings = [], dead = false;
  const local = () => zero + performance.now(), now = time || (() => local() + skew);
  const tell = (name, v) => { for (const f of [...(hears[name] || [])]) try { f(v); } catch (e) { console.error(e); } };
  const changed = () => tell('state', S);

  /* ---------- questions that wait for an answer ---------- */
  const open = new Map(); /* by kind; a second question of the same kind takes the place of the first */
  function ask(kind, send, ms = 9000) {
    return new Promise((yes, no) => { open.get(kind)?.no(oops('again')); const t = setTimeout(() => { open.delete(kind); no(oops('slow', 'The server did not answer in time.')); }, ms), end = (f) => (v) => { clearTimeout(t); if (open.get(kind) === me) open.delete(kind); f(v); }, me = { yes: end(yes), no: end(no) }; open.set(kind, me); try { send(); } catch (e) { me.no(e); } });
  }
  const answer = (kinds, v) => { for (const k of kinds) open.get(k)?.yes(v); };
  function refuse(m) { const e = oops(m.why || 'no', m.text); if (m.for === 'enter' && ticketNo) return ticketNo(m.why); e.tips = m.tips; const k = m.for === 'enter' ? ['join'] : m.for === 'rename' ? ['rename', 'claim'] : [m.for]; for (const q of k) open.get(q)?.no(e); if (m.for === 'enter' || m.for === 'in') { open.get('quick')?.no(e); open.get('create')?.no(e); open.get('join')?.no(e); } tell('no', m); }

  /* ---------- the key: kept in this browser, and only its fingerprint on the server ---------- */
  let mine = null; const myKey = () => { mine ||= String(store?.get?.('key') || ''); if (!KEY.test(mine || '')) { mine = secret(); store?.set?.('key', mine); } return mine; };

  /* ---------- the hub ---------- */
  let hubBeat = 0, hub = null, wanted = false, tries = 0, again = 0, reaching = null;
  const setNet = (n) => { if (S.net === n) return; S.net = n; if (n !== 'online') S.online = null; changed(); };
  async function status() {
    if (!base) return 'none'; const stop = new AbortController(), t = setTimeout(() => stop.abort(), 6000);
    try { const r = await fetch(base + '/live/status', { signal: stop.signal, cache: 'no-store', credentials: 'omit' }); if (r.ok) { const j = await r.json().catch(() => null); if (j?.ok === true) { if (j.v !== V) return 'old'; S.online = j.online ?? null; return 'online'; } } return url || r.status >= 500 ? 'down' : 'none'; } catch { return 'down'; } finally { clearTimeout(t); }
  }
  function connect() {
    if (dead) return Promise.reject(oops('closed')); wanted = true; if (hub?.readyState === 1 && S.net === 'online') return Promise.resolve(S); if (reaching) return reaching; clearTimeout(again);
    reaching = (async () => {
      if (S.net !== 'lost') setNet('connecting'); const s = await status(); if (dead || !wanted) throw oops('closed');
      if (s !== 'online') { if (S.net === 'lost' && s === 'down') later(); else setNet(s === 'old' ? 'down' : s); throw oops(s); }
      await new Promise((yes, no) => {
        const w = hub = new WebSocket(wsBase + '/live/hub'), t = setTimeout(() => { no(oops('slow')); w.close(); }, 9000);
        w.onopen = () => w.send(JSON.stringify({ t: 'hi', v: V, secret: myKey(), build }));
        w.onmessage = (e) => { const m = read(e.data); if (!m || hub !== w) return; if (m.t === 'me' && t) { clearTimeout(t); tries = 0; S.net = 'online'; clearInterval(hubBeat); hubBeat = setInterval(() => { if (hub?.readyState === 1 && !HIDE()) hub.send('ping'); }, 30000); yes(); } hearHub(m); };
        w.onclose = () => { clearTimeout(t); no(oops('down')); if (hub !== w) return; hub = null; for (const [k, q] of [...open]) if (k !== 'room') q.no(oops('down', 'The connection was lost.')); if (!wanted || dead) return; setNet('lost'); later(); };
        w.onerror = () => {};
      });
      return S;
    })().finally(() => { reaching = null; }); reaching.catch(() => {}); return reaching;
  }
  function later() { clearTimeout(again); if (!wanted || dead) return; if (tries > 8) return setNet('down'); again = setTimeout(() => connect().catch(() => {}), WAIT[Math.min(tries++, 5)] * (0.75 + Math.random() * 0.5)); }
  const read = (d) => { if (typeof d !== 'string') return null; try { const m = JSON.parse(d); return m && typeof m === 'object' ? m : null; } catch { return null; } };
  const toHub = (m) => { if (hub?.readyState !== 1) throw oops('down', 'There is no connection to the server.'); hub.send(JSON.stringify(m)); };
  const hubAsk = async (kind, m, ms) => { await connect(); return ask(kind, () => toHub(m), ms); };
  function hearHub(m) {
    if (m.t === 'me') { S.me = { name: m.name ?? null, stats: m.stats || null, renameAt: m.renameAt || 0 }; answer(['claim', 'rename', 'forget', 'key'], S.me); changed(); }
    else if (m.t === 'online') { S.online = m.n; changed(); }
    else if (m.t === 'rooms') { S.rooms = Array.isArray(m.list) ? m.list : []; answer(['rooms'], S.rooms); changed(); }
    else if (m.t === 'check') answer(['check'], { name: m.name, ok: !!m.ok, why: m.why, tips: m.tips });
    else if (m.t === 'enter') { if (ticketFor) { const f = ticketFor; ticketFor = null; f(m); } else enter(m.code, m.ticket); }
    else if (m.t === 'no') refuse(m);
  }

  /* ---------- the room ---------- */
  let room = null, inside = null, resume = null, roomCode = '', lostAt = 0, back = 0, backs = 0, ticketFor = null, ticketNo = null, beat = 0, heard = 0;
  const link = (l) => { if (S.link !== l) { S.link = l; changed(); } };
  function enter(code, ticket) {
    drop(); roomCode = code; resume = null; S.room = S.go = null; link('joining'); wire({ ticket });
  }
  function wire({ ticket }) {
    const w = room = new WebSocket(wsBase + '/live/room/' + roomCode); heard = Date.now();
    w.onopen = () => { const m = { t: 'in', v: V, build }; if (ticket) m.ticket = ticket; if (resume) m.resume = resume; w.send(JSON.stringify(m)); };
    w.onmessage = (e) => { if (room !== w) return; heard = Date.now(); const m = read(e.data); if (m) hearRoom(m); };
    w.onerror = () => {};
    w.onclose = () => { if (room !== w) return; room = null; clearInterval(beat); if (!S.room) { out('gone'); return; } if (!lostAt) lostAt = Date.now(); link('lost'); comeBack(); };
  }
  /* the place is kept for a while: the page asks for it again until it has it back or it is gone */
  function comeBack(soon = false) {
    clearTimeout(back); if (dead || S.link !== 'lost') return; if (Date.now() - lostAt > KEEP && !HIDE()) return out('gone');
    back = setTimeout(async () => {
      if (room || S.link !== 'lost') return; if (backs++ % 2 === 0 && resume) return wire({});
      /* the resume word may have run out: a fresh ticket from the hub does as well */
      try { await connect(); const m = await new Promise((yes, no) => { ticketFor = yes; ticketNo = (why) => no(oops(why || 'slow')); toHub({ t: 'enter', code: roomCode }); setTimeout(() => no(oops('slow')), 5000); }); ticketNo = null; if (!room && S.link === 'lost') wire({ ticket: m.ticket }); } catch (e) { ticketFor = ticketNo = null; if (S.link === 'lost' && ['gone', 'out', 'full', 'name'].includes(e.why)) return out(e.why); comeBack(); }
    }, soon ? 0 : WAIT[Math.min(backs, 3)] * (0.8 + Math.random() * 0.4));
  }
  function drop() { clearTimeout(back); clearInterval(beat); clearTimeout(clockT); lostAt = 0; backs = 0; const w = room; room = null; if (w) { w.onclose = null; try { w.close(1000); } catch { /* it never opened */ } } if (inside) { clearTimeout(inside.t); inside = null; } }
  function out(why) { const was = S.room; drop(); resume = null; S.room = S.go = null; S.link = 'off'; S.muted.clear(); const e = oops(why, 'The room is not there any more.'); for (const k of ['join', 'create', 'quick', 'practice']) open.get(k)?.no(e); changed(); if (was) tell('left', { why, code: was.code }); }
  const toRoom = (m) => { if (inside) return inside.hear(m); if (room?.readyState === 1 && S.link === 'on') room.send(JSON.stringify(m)); };

  const gearOf = (g) => (Array.isArray(g) ? { id: g[0], x: g[1], z: g[2] } : g);
  function hearRoom(m) {
    if (Array.isArray(m)) { if (m[0] === 's' && S.room && Array.isArray(m[2])) tell('states', { at: m[1], list: m[2] }); return; }
    if (m.t === 'room') {
      const fresh = S.link !== 'on', first = !S.room, old = S.room; if (m.resume) resume = m.resume;
      S.room = { code: inside ? '' : m.code || roomCode, practice: !!inside, you: m.you ?? old?.you, host: m.host, opts: m.opts, state: m.state, startAt: m.startAt || 0, players: m.players || [], score: m.score ?? old?.score ?? null, table: m.state === 'done' ? m.table ?? old?.table ?? null : null }; if (m.state === 'wait') { S.go = null; S.gears = []; }
      if (fresh) { S.link = 'on'; lostAt = 0; backs = 0; seq = 0; sent = null; if (!inside) { sync(); clearInterval(beat); beat = setInterval(pulse, 2000); } }
      answer(['join', 'create', 'quick', 'practice'], S.room); changed(); if (first) tell('in', S.room); tell('room', S.room);
    } else if (m.t === 'go') { S.go = { mode: S.room?.opts?.mode, ...m }; changed(); tell('go', S.go); }
    else if (m.t === 'gears') { m.list = (m.list || []).map(gearOf); S.gears = [...m.list]; if (S.room && m.score) S.room.score = m.score; tell('gears', m); }
    else if (m.t === 'end') { if (S.room) S.room.table = m.table; changed(); tell('end', m); }
    else if (m.t === 'say' || m.t === 'fx') { if (!S.muted.has(m.id)) tell(m.t, m); }
    else if (m.t === 'pong') pong(m);
    else if (m.t === 'kicked') out(m.why && m.why !== 'host' ? m.why : 'kicked');
    else if (m.t === 'no') { const lost = S.link === 'lost' || S.link === 'joining'; refuse(m); if (m.for === 'in' && lost) { if (S.link === 'joining') out(m.why); else { if (['gone', 'out', 'full', 'version'].includes(m.why)) return out(m.why); resume = null; const w = room; room = null; if (w) { w.onclose = null; w.close(); } comeBack(); } } }
    else if (m.t === 'gate') { if (S.go) (S.go.gates ||= {})[m.id] = m.i; tell('gate', m); }
    else if (m.t === 'fin') { if (S.go) { S.go.fin = (S.go.fin || []).filter((f) => f.id !== m.id); S.go.fin.push({ id: m.id, ms: m.ms, place: m.place }); } tell('fin', m); }
    else if (m.t === 'took') { if (m.next) m.next = gearOf(m.next); S.gears = S.gears.filter((g) => g.id !== m.gear); if (m.next) S.gears.push(m.next); if (S.room) { const c = (S.room.score ||= {}); c[m.id] = (c[m.id] || 0) + 1; } tell('took', m); }
  }

  /* ---------- the server's clock: of several questions the quickest answer is the truest ---------- */
  let clockT = 0; const ping = () => { if (room?.readyState === 1) room.send(JSON.stringify({ t: 'ping', c: Math.round(local()) })); };
  function sync(n = 6) { pings = []; clearTimeout(clockT); const go = () => { ping(); if (--n > 0) clockT = setTimeout(go, 140); }; go(); }
  function pong(m) { const t = local(), trip = t - m.c; if (!(trip >= 0 && trip < 10000) || !Number.isFinite(m.s)) return; pings.push({ trip, skew: m.s + trip / 2 - t }); if (pings.length > 8) pings.shift(); const b = pings.reduce((a, p) => (p.trip < a.trip ? p : a)); if (Math.abs(b.skew - skew) > 2) skew = b.skew; S.trip = Math.round(b.trip); }
  /* now and then a question, so that a line that died without a word is noticed */
  let last = 0; function pulse() { if (HIDE() || !room) return; const still = Date.now() - heard, busy = S.room?.state === 'run' || S.room?.state === 'count'; if (still > (busy ? 7000 : 16000)) { try { room.close(); } catch { /* gone */ } const w = room; room = null; if (w) { w.onclose = null; lostAt ||= Date.now(); link('lost'); comeBack(true); } return; } if (still > (busy ? 2500 : 8000) || Date.now() - last > 20000) { last = Date.now(); if (S.room?.state === 'wait') room.send('ping'); else ping(); } }

  /* a phone that was locked, or a page that was behind another: look at the line at once */
  function woke() {
    if (dead) return; if (HIDE()) { if (S.room && sent) { const p = [...sent]; p[6] = 0; place(p); } return; }
    zero = Date.now() - performance.now(); if (inside) return inside.run(); if (S.link === 'lost') { lostAt = Date.now(); backs = 0; comeBack(true); }
    else if (room) { heard = Math.min(heard, Date.now() - (S.room?.state === 'run' ? 4500 : 13500)); sync(); } /* no answer within three seconds: a new line */
    if (wanted && S.net !== 'online' && S.net !== 'none' && hub?.readyState !== 0) { tries = 0; connect().catch(() => {}); }
  }
  const onLine = () => { if (S.link === 'lost') comeBack(true); if (wanted && (S.net === 'lost' || S.net === 'down')) { tries = 0; connect().catch(() => {}); } };
  globalThis.document?.addEventListener('visibilitychange', woke); globalThis.addEventListener?.('online', onLine);

  /* ---------- where the robot is ---------- */
  let seq = 0, sent = null, was = 0;
  const place = (p, force) => { p[1] = ++seq; sent = p; if (inside) inside.hear(p); else if (room?.readyState === 1 && (force || room.bufferedAmount < 16384)) room.send(JSON.stringify(p)); };
  function pos(b, force = false) {
    if (!S.room || S.room.state === 'wait' || S.link !== 'on' || HIDE() && !force) return; const t = now(), v = Math.hypot(b.vx, b.vz), flags = (b.air ? 1 : 0) | (b.boosting ? 2 : 0) | (b.wet > 0 ? 4 : 0), r = (n, k) => Math.round(n * k) / k;
    const moving = v > 0.12 || b.air || !sent || Math.abs(b.x - sent[2]) + Math.abs(b.z - sent[4]) > 0.05 || Math.abs(b.ry - sent[5]) > 0.02 || flags !== sent[7] || Math.abs(sent[6]) > 0.1; const gap = moving ? 100 : 2000; if (!force && t - was < gap - 6) return;
    was = t - was < gap + 60 ? was + gap : t; place(['p', 0, r(b.x, 100), r(b.y, 100), r(b.z, 100), r(b.ry, 1000), r(v < 0.05 ? 0 : b.u || v, 10), flags], force);
  }

  /* ---------- the practice room: the server's rules, inside the page ---------- */
  async function practiceRoom(opts = {}) {
    const core = await import('./core.js'); if (dead) throw oops('closed'); drop(); S.room = S.go = null; S.link = 'joining'; skew = 0;
    return ask('practice', () => {
      const me = inside = { t: 0 }, ID = 1; let mail = [], due2 = false;
      const post = () => { due2 = false; const l = mail; mail = []; for (const m of l) if (inside === me) hearRoom(JSON.parse(m)); };
      const R = core.createRoom({ code: '', practice: true, opts, seed: Math.floor(Math.random() * 2 ** 31), now: now(), send(id, m) { if (id != null && id !== ID) return; mail.push(JSON.stringify(m)); if (!due2) { due2 = true; queueMicrotask(post); } }, changed() {}, record() {} });
      me.core = R; me.post = post;
      me.run = () => { clearTimeout(me.t); if (inside !== me) return; R.tick(now()); const w = R.wants(); if (Number.isFinite(w)) me.t = setTimeout(me.run, Math.min(Math.max(w, 15), 2000)); };
      me.hear = (m) => { R.tick(now()); R.hear(ID, m); if (!Array.isArray(m)) me.run(); };
      R.join({ id: ID, name: S.me.name || 'You', build }); me.run();
    });
  }

  const clip = (v) => String(v).trim(), roomOf = (v) => clip(v).toUpperCase();
  const live = {
    state: S, now, pos, on(n, f) { (hears[n] ||= new Set()).add(f); return () => hears[n].delete(f); }, connect,
    check: (name) => hubAsk('check', { t: 'check', name: clip(name) }), claim: (name) => hubAsk('claim', { t: 'claim', name: clip(name) }), rename: (name) => hubAsk('rename', { t: 'rename', name: clip(name) }), forget: () => hubAsk('forget', { t: 'forget' }),
    key: () => myKey(),
    /* another device's key: the connection begins again under that name */
    async useKey(text) { const k = clip(text); if (!KEY.test(k)) throw oops('key'); if (S.room) live.leave(); mine = k; store?.set?.('key', k); const w = hub; hub = null; if (w) { w.onclose = null; w.close(); } S.net = 'idle'; S.me = { name: null, stats: null, renameAt: 0 }; await connect(); return S.me; },
    rooms: () => hubAsk('rooms', { t: 'rooms' }), create: (opts = {}) => (practice ? practiceRoom(opts) : hubAsk('create', { t: 'create', opts }, 15000)), quick: () => hubAsk('quick', { t: 'quick' }, 15000),
    async join(code) { const c = roomOf(code); if (!CODE.test(c)) throw oops('form', 'A room code has four letters.'); return hubAsk('join', { t: 'enter', code: c }, 15000); },
    practice: practiceRoom,
    leave() { if (!S.room && S.link === 'off') return; try { toRoom({ t: 'out' }); } catch { /* the line is gone already */ } out('out'); },
    set: (opts) => toRoom({ t: 'set', ...opts }), ready: (on) => toRoom({ t: 'ready', on: !!on }), start: () => toRoom({ t: 'start' }), kick: (id) => toRoom({ t: 'kick', id }), again: () => toRoom({ t: 'again' }),
    say: (n) => toRoom({ t: 'say', n }), honk: () => toRoom({ t: 'fx', k: 'horn' }), wave: () => toRoom({ t: 'fx', k: 'wave' }), gate: (i, ms) => toRoom({ t: 'gate', i, ms: Math.round(ms) }), gear: (id) => toRoom({ t: 'gear', id }),
    mute(id, on) { if (on) S.muted.add(id); else S.muted.delete(id); changed(); },
    rest() { wanted = false; clearInterval(hubBeat); clearTimeout(again); const w = hub; hub = null; if (w) { w.onclose = null; w.close(1000); } setNet('idle'); },
    close() { if (dead) return; live.leave(); live.rest(); drop(); dead = true; globalThis.document?.removeEventListener('visibilitychange', woke); globalThis.removeEventListener?.('online', onLine); for (const [, q] of [...open]) q.no(oops('closed')); },
    /* for tests: moves the practice room on to the present, and hands over what it said */
    poll() { if (inside) { const me = inside; me.core.tick(now()); me.post(); } }, get inside() { return inside?.core; }, get wire() { return room; },
  };
  return live;
}
