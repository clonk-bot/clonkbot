/* The hub: names, statistics, the list of rooms and how many people are online. One for the whole site.
   It knows nothing of sockets or of Cloudflare. A line is { send(object), close(why), data, save() }; what stands in
   line.data survives when the object sleeps: { from, salt } for everybody, { key } after 'hi', and { pid } with a name. */
import { V, SECRET, LETTERS, CODE, RENAME_EVERY, UNUSED, WHY, DEFAULTS, checkName, tips, cleanOpts } from '../site/js/live/rules.js';
import { hash, kind, net, word, buckets } from './wire.mjs';
const MOST_ROOMS = 300, MOST_LINES = 2000, FROM_ONE = 24, STALE = 15 * 60e3;

/* sql(text, ...values) -> rows;  rooms(code) -> { admit(o), evict(pid, forget), rename(pid, name) }, all may be promises;  lines() -> every open line;
   later(ms, fn) runs fn after a moment;  scrub() may clear away what the storage still holds of deleted rows */
export function createHub({ sql, rooms, lines, now, later, scrub = () => {} }) {
  sql('CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, name TEXT NOT NULL, fold TEXT NOT NULL UNIQUE, made INTEGER, seen INTEGER, renamed INTEGER DEFAULT 0, races INTEGER DEFAULT 0, wins INTEGER DEFAULT 0, podiums INTEGER DEFAULT 0, gears INTEGER DEFAULT 0)');
  sql('CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, info TEXT NOT NULL, at INTEGER NOT NULL)');
  /* the room each name has a ticket for, or sits in: one at a time */
  sql('CREATE TABLE IF NOT EXISTS seats (pid TEXT PRIMARY KEY, code TEXT NOT NULL, at INTEGER NOT NULL)');
  /* An address is kept as a hash, with its open line only. The word in it is made anew when nobody is there, and stands beside
     the hash so that the limits hold when the object wakes up. */
  const salt = [...lines()].find((l) => l.data?.salt)?.data.salt || word(), meet = buckets(40, 40 / 60), named = buckets(20, 10 / 300), makes = buckets(8, 8 / 60), enters = buckets(20, 20 / 60), looks = buckets(60, 1), knocks = buckets(12, 12 / 60);
  const player = (pid) => (pid ? sql('SELECT * FROM players WHERE id = ?', pid)[0] : null), byKey = (key) => sql('SELECT * FROM players WHERE key = ?', key)[0];
  const card = (p) => ({ t: 'me', name: p?.name ?? null, stats: { races: p?.races || 0, wins: p?.wins || 0, podiums: p?.podiums || 0, gears: p?.gears || 0 }, renameAt: p?.renamed ? p.renamed + RENAME_EVERY : 0 });
  const no = (line, what, why, more) => line.send({ t: 'no', for: what, why, text: WHY[why] || WHY.bad, ...more });
  const from = (line) => line.data?.from || '';
  let tidied = 0; function tidy() { const t = now(); if (t - tidied < 3600e3) return; tidied = t; sql('DELETE FROM players WHERE seen < ?', t - UNUSED); sql('DELETE FROM seats WHERE at < ?', t - 86400e3); }
  const free = (name, pid) => { const f = checkName(name).fold; return !sql('SELECT id FROM players WHERE fold = ? AND id <> ?', f, pid || '').length; };

  /* ---------- rooms and people ---------- */
  const open = () => sql('SELECT code, info FROM rooms WHERE at > ?', now() - STALE).map((r) => ({ code: r.code, ...JSON.parse(r.info) }));
  const list = () => open().filter((r) => r.open && r.n > 0).sort((a, b) => (a.state === 'wait' ? 0 : 1) - (b.state === 'wait' ? 0 : 1) || b.n - a.n).slice(0, 50).map(({ code, mode, course, host, n, max, state }) => ({ code, mode, course, host, n, max, state }));
  function online() { const seated = new Set(); let n = 0; for (const r of open()) for (const p of r.pids || []) seated.add(p); for (const l of lines()) if (l.data?.key) { if (l.data.pid) seated.add(l.data.pid); else n++; } return n + seated.size; }
  let told = '', count = -1, due = false;
  function news() { if (due) return; due = true; later(1500, () => { due = false; const l = list(), text = JSON.stringify(l), n = online(); const a = text !== told, b = n !== count; told = text; count = n; if (a || b) for (const line of lines()) if (line.data?.key) { if (a) line.send({ t: 'rooms', list: l }); if (b) line.send({ t: 'online', n }); } }); }
  /* every room that has a place or a ticket for this name */
  const seatsOf = (pid) => [...new Set([...open().filter((r) => (r.pids || []).includes(pid)).map((r) => r.code), ...sql('SELECT code FROM seats WHERE pid = ?', pid).map((r) => r.code)])];
  const waiting = (r) => sql('SELECT pid FROM seats WHERE code = ? AND at > ?', r.code, now() - 10e3).filter((q) => !(r.pids || []).includes(q.pid)).length;
  async function enter(line, code, what, make) {
    const p = player(line.data.pid), ticket = word(), r = await rooms(code).admit({ code, ticket: hash(ticket), pid: p.id, name: p.name, make });
    if (!r.ok) { if (r.why === 'gone') { sql('DELETE FROM rooms WHERE code = ?', code); news(); } return no(line, what, r.why); }
    const old = seatsOf(p.id).filter((c) => c !== code); sql('INSERT INTO seats VALUES (?, ?, ?) ON CONFLICT (pid) DO UPDATE SET code = excluded.code, at = excluded.at', p.id, code, now()); for (const c of old) await rooms(c).evict(p.id);
    /* the name was deleted or changed, or went somewhere else, while the rooms answered */
    if (player(p.id)?.name !== p.name || sql('SELECT code FROM seats WHERE pid = ?', p.id)[0]?.code !== code) { await rooms(code).evict(p.id); return no(line, what, 'ticket'); }
    line.send({ t: 'enter', code, ticket });
  }
  async function make(line, what, opts) {
    sql('DELETE FROM rooms WHERE at <= ?', now() - STALE); if (open().length >= MOST_ROOMS) return no(line, what, 'crowd'); let code; do code = [...Array(4)].map(() => LETTERS[parseInt(hash(word()).slice(0, 8), 16) % LETTERS.length]).join(''); while (sql('SELECT code FROM rooms WHERE code = ?', code).length);
    const p = player(line.data.pid), o = cleanOpts(opts, DEFAULTS); sql('INSERT INTO rooms VALUES (?, ?, ?)', code, JSON.stringify({ mode: o.mode, course: o.course, open: o.open, host: p.name, n: 0, max: o.max, state: 'wait', pids: [] }), now()); await enter(line, code, what, o);
  }

  /* ---------- what a page asks ---------- */
  function claim(line, what, name) {
    const d = line.data, was = player(d.pid), t = now(); if (what === 'claim' && was) what = 'rename'; if (what === 'rename' && !was) return no(line, 'rename', 'name');
    const c = checkName(name); if (!c.ok) return no(line, what, c.why); if (was && was.name === name) return line.send(card(was));
    if (was?.renamed && t < was.renamed + RENAME_EVERY) return no(line, what, 'soon', { renameAt: was.renamed + RENAME_EVERY }); tidy();
    if (!free(name, was?.id)) return no(line, what, 'taken', { tips: tips(name, (n) => free(n)) }); if (!named(from(line), t)) return no(line, what, 'busy');
    if (was) { sql('UPDATE players SET name = ?, fold = ?, renamed = ?, seen = ? WHERE id = ?', name, c.fold, t, t, was.id); tellMe(was.id); news(); return Promise.all(seatsOf(was.id).map((code) => rooms(code).rename(was.id, name))); }
    /* the same browser is the same player to a room that has removed it, whatever the name */
    else { const id = hash('player ' + d.key).slice(0, 16); sql('INSERT INTO players (id, key, name, fold, made, seen) VALUES (?, ?, ?, ?, ?, ?)', id, d.key, name, c.fold, t, t); for (const l of lines()) if (l.data?.key === d.key) { l.data = { ...l.data, pid: id }; l.save(); } }
    tellMe(line.data.pid); news();
  }
  const tellMe = (pid) => { const m = card(player(pid)); for (const l of lines()) if (pid && l.data?.pid === pid) l.send(m); };
  async function answer(line, m) {
    const t = now(), d = line.data;
    if (m.t === 'hi') {
      if (m.v !== V) { no(line, 'hi', 'version'); return line.close('version'); } if (typeof m.secret !== 'string' || !SECRET.test(m.secret)) { no(line, 'hi', 'key'); return line.close('key'); }
      tidy(); const key = hash(m.secret), p = byKey(key); if (p && t - p.seen > 6 * 3600e3) sql('UPDATE players SET seen = ? WHERE id = ?', t, p.id); line.data = { ...d, key, pid: p?.id || null }; line.save(); line.send(card(p)); line.send({ t: 'online', n: online() }); line.send({ t: 'rooms', list: list() }); return news();
    }
    if (!d?.key) return no(line, kind(m), 'bad'); if (d.pid && !player(d.pid)) { line.data = { ...d, pid: byKey(d.key)?.id || null }; line.save(); }
    switch (m.t) {
      case 'rooms': return line.send({ t: 'rooms', list: list() });
      case 'check': { const c = checkName(m.name), name = typeof m.name === 'string' ? m.name.slice(0, 24) : ''; if (!looks(from(line), t)) return no(line, 'check', 'busy'); if (!c.ok) return line.send({ t: 'check', name, ok: false, why: c.why, text: WHY[c.why], tips: [] }); const ok = free(name, line.data.pid); return line.send({ t: 'check', name, ok, why: ok ? '' : 'taken', text: ok ? '' : WHY.taken, tips: ok ? [] : tips(name, (n) => free(n)) }); }
      case 'claim': case 'rename': return claim(line, m.t, m.name);
      case 'forget': { const pid = line.data.pid, codes = pid ? seatsOf(pid) : []; if (pid) { sql('DELETE FROM players WHERE id = ?', pid); sql('DELETE FROM seats WHERE pid = ?', pid); } for (const l of lines()) if (pid && l.data?.pid === pid) { l.data = { ...l.data, pid: null }; l.save(); l.send(card(null)); } if (!pid) line.send(card(null)); for (const c of codes) await rooms(c).evict(pid, true); if (pid) scrub(); return news(); }
      case 'create': case 'quick': case 'enter': {
        if (!line.data.pid) return no(line, m.t, 'name'); if (!enters(from(line), t)) return no(line, m.t, 'busy');
        if (m.t === 'enter') { const code = typeof m.code === 'string' ? m.code.toUpperCase() : ''; if (!CODE.test(code) || !sql('SELECT code FROM rooms WHERE code = ?', code).length) return no(line, 'enter', knocks(from(line), t) ? 'gone' : 'busy'); return enter(line, code, 'enter'); }
        if (m.t === 'quick') { const r = open().filter((q) => q.open && q.mode === 'race' && q.state === 'wait' && q.n > 0 && q.n + waiting(q) < q.max && !q.pids.includes(line.data.pid)).sort((a, b) => !!b.auto - !!a.auto || b.n - a.n)[0]; if (r) { const ok = await quickInto(line, r.code); if (ok) return; } }
        if (!makes(from(line), t)) return no(line, m.t, 'busy'); return make(line, m.t, m.t === 'quick' ? { mode: 'race', course: Math.floor(t / 1000) % 3, open: true, auto: true } : m.opts);
      }
      default: return no(line, kind(m), 'bad');
    }
  }
  /* a quick race goes into a room that waits; when that one has just filled up, a new one is made */
  async function quickInto(line, code) { let ok = true; await enter({ data: line.data, send(m) { if (m.t === 'no') ok = false; else line.send(m); } }, code, 'quick'); return ok; }

  return {
    /* false: too many from one address, or the server is full */
    arrive(line, address) { line.data = { from: hash(salt + net(address)), salt }; line.save(); const t = now(), all = [...lines()]; if (all.length > MOST_LINES || all.filter((l) => l !== line && from(l) === from(line)).length >= FROM_ONE) { no(line, 'hi', 'crowd'); line.close('crowd'); return false; } if (!meet(from(line), t)) { no(line, 'hi', 'busy'); line.close('busy'); return false; } return true; },
    /* one after the other for each line */
    hear(line, m) { return (line.turn = (line.turn || Promise.resolve()).then(() => answer(line, m)).catch((e) => { console.error('hub', e?.message); no(line, kind(m), 'bad'); })); },
    left: news, status: () => ({ ok: true, v: V, online: online() }),
    /* a room tells how it stands */
    report(code, info) { if (info.empty) { sql('DELETE FROM rooms WHERE code = ?', code); sql('DELETE FROM seats WHERE code = ?', code); } else { const { empty, code: _, on, ...i } = info; sql('INSERT INTO rooms VALUES (?, ?, ?) ON CONFLICT (code) DO UPDATE SET info = excluded.info, at = excluded.at', code, JSON.stringify(i), now()); } news(); },
    /* a game with two or more people is over */
    record({ mode, list: rows }) { for (const r of rows) { if (!player(r.pid)) continue; if (mode === 'race') sql('UPDATE players SET races = races + 1, wins = wins + ?, podiums = podiums + ? WHERE id = ?', r.done && r.place === 1 ? 1 : 0, r.done && r.place <= 3 ? 1 : 0, r.pid); else sql('UPDATE players SET gears = gears + ? WHERE id = ?', r.gears, r.pid); tellMe(r.pid); } },
  };
}
