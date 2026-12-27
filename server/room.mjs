/* A room on the server: the rules of site/js/live/core.js with lines, tickets, a saved copy and a clock around them.
   A line is { send(text), close(why), data, save(), seen }; line.data = { id } once somebody is in. */
import { createRoom } from '../site/js/live/core.js';
import { V, WHY } from '../site/js/live/rules.js';
import { bucket, createGuard, hash, word } from './wire.mjs';
const TICKET = 60e3, SWEEP = 5 * 60e3, SILENT = 4 * 60e3, MOST_LINES = 40, MOST_TICKETS = 60;

/* store: { get() -> text | null, put(text), clear() };  lines() -> every open line;  hub: { report(code, info), record(result) };
   timer(ms) and alarm(ms) both end in run(): the timer for moments, the alarm for longer waits, which may outlive the memory */
export function createHost({ store, lines, hub, now, timer, alarm }) {
  let R = null, tickets = {}, told = '', savedAt = 0, saveDue = false, sayDue = false, dirty = false, nextId = 1, told_at = 0;
  /* a host who keeps changing things would use up the day's writes: ten in a row, then one in 10 s */
  const saves = bucket(10, 0.1), says = bucket(10, 0.1);
  const lineOf = (id) => { for (const l of lines()) if (l.data?.id === id && !l.gone) return l; return null; };
  const text = (l, m) => { try { l.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch { /* it has just closed */ } };
  function build(o) {
    return createRoom({ ...o, now: now(), token: () => word(18), changed() { dirty = true; }, record: (r) => hub.record(r),
      send(id, m) { const s = JSON.stringify(m); if (id != null) { const l = lineOf(id); if (l) text(l, s); return; } for (const l of lines()) if (l.data?.id != null && !l.gone) text(l, s); },
      gone(id, why) { const l = lineOf(id); if (l) end(l, why); } });
  }
  function end(l, why) { l.gone = true; l.data = null; l.save(); l.close(why); }
  function save() { dirty = saveDue = false; savedAt = now(); store.put(JSON.stringify({ nextId, tickets, room: R.dump() })); }
  /* after everything that happens: the saved copy, the hub's list, and when to look again */
  function settle() {
    if (!R) return; const t = now(); R.tick(t); const { on, empty, ...info } = R.info();
    if (!info.n && !Object.keys(tickets).length) { const code = info.code; R = null; told = ''; for (const l of lines()) end(l, 'over'); store.clear(); hub.report(code, { empty: true }); return; }
    const say = JSON.stringify(info); if (say === told || !info.n) sayDue = false; else if (says(t)) { sayDue = false; told = say; told_at = t; hub.report(info.code, info); } else sayDue = true;
    if (dirty && (info.state === 'run' || info.state === 'count' ? t - savedAt >= 4900 : saves(t))) save(); else if (dirty) saveDue = true;
    /* the alarm is there during a game too: it closes the room when the server stopped in the middle and nobody came back */
    const w = R.wants(); alarm(w <= 2000 ? SWEEP : Math.min(w, SWEEP)); if (w <= 2000) timer(Math.max(5, w)); else if (saveDue || sayDue) timer(5000);
  }
  function sweep() {
    const t = now(); for (const k in tickets) if (tickets[k].till < t) { delete tickets[k]; dirty = true; } if (!R) return;
    for (const l of lines()) if (l.data?.id != null && t - (l.seen() || t) > SILENT) { R.tick(t); const id = l.data.id; end(l, 'silent'); R.drop(id); }
    if (told && t - told_at > SWEEP - 5000) told = ''; /* the hub forgets rooms it has not heard of for a while */
  }
  /* back from sleep or from a restart */
  { const s = store.get(); if (s) try { const o = JSON.parse(s); nextId = o.nextId; tickets = o.tickets; R = build({}); if (!R.load(o.room)) { R = null; store.clear(); } else { R.tick(now()); const here = new Set([...lines()].map((l) => l.data?.id)); for (const p of o.room.S.players) if (!p.bot && !here.has(p.id)) R.drop(p.id); dirty = false; } } catch (e) { console.error('room', e?.message); R = null; store.clear(); } }

  function come(l, m) {
    /* a room that does not exist gives the same answer as a wrong ticket, so nobody can look for private rooms here */
    const no = (why) => { text(l, { t: 'no', for: 'in', why, text: WHY[why] }); end(l, why); }; if (m.v !== V) return no('version'); if (!R) return no('ticket'); const t = now(); R.tick(t); let id = null, who = null;
    if (typeof m.resume === 'string' && m.resume.length > 10) id = R.find(m.resume);
    if (id == null && typeof m.ticket === 'string') { const k = hash(m.ticket), q = tickets[k]; if (q) { delete tickets[k]; dirty = true; if (q.till >= t) { who = q; id = R.who(q.pid); } } }
    if (id != null) { const old = lineOf(id); if (old && old !== l) { text(old, { t: 'kicked', why: 'elsewhere' }); end(old, 'elsewhere'); R.drop(id); } l.data = { id }; l.save(); R.back(id, m.build); return settle(); }
    if (!who) return no('ticket'); id = nextId++; l.data = { id }; l.save(); const r = R.join({ id, pid: who.pid, name: who.name, build: m.build }); if (!r.ok) { l.data = null; no(r.why); } settle();
  }
  function left(l, id = l.data?.id) { l.gone = true; if (!R || id == null) return; for (const o of lines()) if (o !== l && !o.gone && o.data?.id === id) return; R.tick(now()); R.drop(id); settle(); }
  return {
    /* the hub announces somebody, and with `make` opens the room first */
    admit({ code, ticket, pid, name, make }) {
      sweep(); if (!R) { if (!make) return { ok: false, why: 'gone' }; R = build({ code, seed: parseInt(hash(word()).slice(0, 8), 16), opts: make }); }
      const i = R.info(), held = R.who(pid) != null; if (!held) { if (R.dump().S.out.includes(pid)) return { ok: false, why: 'out' }; if (i.n >= i.max) return { ok: false, why: 'full' }; }
      for (const k in tickets) if (tickets[k].pid === pid) delete tickets[k]; const all = Object.keys(tickets); if (all.length >= MOST_TICKETS) delete tickets[all[0]]; tickets[ticket] = { pid, name, till: now() + TICKET }; dirty = true; save(); if (!i.n) alarm(TICKET + 1000); else settle(); return { ok: true };
    },
    /* a new name, for the ticket and for the place */
    rename(pid, name) { if (!R) return; for (const k in tickets) if (tickets[k].pid === pid) tickets[k].name = name; dirty = true; const id = R.who(pid); if (id != null) { R.tick(now()); R.rename(id, name); } settle(); },
    /* forget: the name is deleted, so a result that is still shown loses it too */
    evict(pid, forget = false) { if (!R) return; const id = R.who(pid); for (const k in tickets) if (tickets[k].pid === pid) delete tickets[k]; dirty = true; if (id != null) { R.tick(now()); const l = lineOf(id); R.leave(id); if (forget) R.rename(id, 'Player'); if (l) { text(l, { t: 'kicked', why: 'elsewhere' }); end(l, 'elsewhere'); } } settle(); if (forget && R) save(); },
    /* the server is about to stop */
    keep() { if (R) save(); },
    /* false: too many lines for one room */
    arrive(l) { let n = 0; for (const o of lines()) if (o !== l && !o.gone) n++; if (n < MOST_LINES) return true; end(l, 'crowd'); return false; },
    hear(l, data) {
      if (l.gone) return; l.guard ||= createGuard(25, 300, 10); const g = l.guard(data, now()); if (g.close) { const id = l.data?.id; end(l, g.close); return left(l, id); } if (g.drop) { if (l.data?.id == null) end(l, 'say who you are'); return; } const m = g.msg;
      if (l.data?.id == null) { if (m.t === 'in') come(l, m); else end(l, 'say who you are'); return; }
      if (!R) return end(l, 'gone'); R.tick(now()); R.hear(l.data.id, m); if (m.t === 'ready' || m.t === 'set') dirty = true; settle();
    },
    left,
    run() { sweep(); if (R) { const i = R.info(); if (!i.n && Object.keys(tickets).length) return alarm(Math.max(1000, Math.min(...Object.values(tickets).map((q) => q.till)) + 1000 - now())); } settle(); },
  };
}
