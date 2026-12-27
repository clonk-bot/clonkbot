/* clonkbot on Cloudflare: the site from site/, and /live for names, rooms and races.
   Hub: one object for names, statistics and the list of rooms. Room: one object for each room code.
   Both sleep while nothing is said. What must survive that stands in their storage and in the attachments of the lines. */
import { DurableObject } from 'cloudflare:workers';
import { createHub } from './hub.mjs';
import { createHost } from './room.mjs';
import { buckets, createGuard, hash, net, word } from './wire.mjs';

const HEAD = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
/* one object for each socket, with what the hub and the rooms expect of a line */
function liner(ctx, text) {
  const known = new WeakMap(), born = Date.now();
  const of = (ws) => { let l = known.get(ws); if (!l) known.set(ws, l = { ws, last: born, data: ws.deserializeAttachment(), save() { try { ws.serializeAttachment(l.data ?? null); } catch { /* closed */ } }, send(m) { try { ws.send(text ? m : JSON.stringify(m)); } catch { /* closed */ } }, close(why) { try { ws.close(1008, String(why || '').slice(0, 60)); } catch { /* closed */ } }, seen: () => Math.max(l.last, +(ctx.getWebSocketAutoResponseTimestamp(ws) || 0)) }); return l; };
  ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  return { of, all: () => ctx.getWebSockets().filter((ws) => ws.readyState === 1).map(of), accept() { const [a, b] = Object.values(new WebSocketPair()); ctx.acceptWebSocket(b); const l = of(b); l.last = Date.now(); return [new Response(null, { status: 101, webSocket: a }), l]; } };
}
const plain = (code) => (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code) ? code : 1000);
const bye = (ws, code) => { try { ws.close(plain(code)); } catch { /* closed already */ } };

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.net = liner(ctx, false);
    this.hub = createHub({ sql: (q, ...v) => ctx.storage.sql.exec(q, ...v).toArray(), rooms: (code) => env.ROOM.getByName(code), lines: () => this.net.all(), now: () => Date.now(), later: (ms, f) => setTimeout(f, ms) });
  }
  fetch(request) { const [answer, line] = this.net.accept(); this.hub.arrive(line, request.headers.get('cf-connecting-ip')); return answer; }
  webSocketMessage(ws, data) { const l = this.net.of(ws); l.guard ||= createGuard(5); const g = l.guard(data, Date.now()); if (g.close) return l.close(g.close); if (g.msg) return this.hub.hear(l, g.msg); }
  webSocketClose(ws, code) { bye(ws, code); this.hub.left(); }
  webSocketError() { this.hub.left(); }
  status() { return this.hub.status(); }
  report(code, info) { this.hub.report(code, info); }
  record(result) { this.hub.record(result); }
}

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.net = liner(ctx, true); const hub = () => env.HUB.getByName('hub'), sql = ctx.storage.sql, quiet = (p) => ctx.waitUntil(p.catch((e) => console.error('hub', e?.message))); let wake = null, t = 0;
    /* a code nobody has opened leaves nothing behind: the table is made when there is something to keep */
    const has = () => sql.exec("SELECT name FROM sqlite_master WHERE name = 'room'").toArray().length > 0;
    ctx.blockConcurrencyWhile(async () => {
      wake = await ctx.storage.getAlarm(); this.fired = () => { wake = null; };
      this.host = createHost({
        store: { get: () => (has() ? sql.exec('SELECT text FROM room').toArray()[0]?.text ?? null : null), put(text) { sql.exec('CREATE TABLE IF NOT EXISTS room (id INTEGER PRIMARY KEY, text TEXT)'); sql.exec('INSERT INTO room VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET text = excluded.text', text); }, clear() { clearTimeout(t); wake = null; if (has()) sql.exec('DELETE FROM room'); ctx.waitUntil(ctx.storage.deleteAlarm()); } },
        lines: () => this.net.all(), now: () => Date.now(), hub: { report: (code, info) => quiet(hub().report(code, info)), record: (r) => quiet(hub().record(r)) },
        timer: (ms) => { clearTimeout(t); t = setTimeout(() => this.host.run(), ms); },
        alarm: (ms) => { clearTimeout(t); const at = Date.now() + ms; if (wake != null && wake <= at + 1000) return; wake = at; ctx.storage.setAlarm(at); },
      });
    });
  }
  fetch() { const [answer, line] = this.net.accept(); if (this.host.arrive(line)) line.late = setTimeout(() => { if (line.data?.id == null) line.close('say who you are'); }, 10e3); return answer; }
  webSocketMessage(ws, data) { const l = this.net.of(ws); l.last = Date.now(); this.host.hear(l, data); if (l.data?.id != null || l.gone) clearTimeout(l.late); }
  webSocketClose(ws, code) { const l = this.net.of(ws); clearTimeout(l.late); bye(ws, code); this.host.left(l); }
  webSocketError(ws) { this.host.left(this.net.of(ws)); }
  alarm() { this.fired(); this.host.run(); }
  admit(o) { return this.host.admit(o); }
  evict(pid, forget) { this.host.evict(pid, forget); }
  rename(pid, name) { this.host.rename(pid, name); }
}

/* new lines to rooms from one address, counted by each copy of this Worker for itself */
let knocks = null, salt = ''; const mayKnock = (address) => { knocks ||= buckets(60, 1); salt ||= word(); return knocks(hash(salt + net(address)), Date.now()); };
let known = null, until = 0; /* the count for /live/status is asked for at most every 5 s */
export default {
  async fetch(request, env) {
    const { pathname: path } = new URL(request.url); if (!path.startsWith('/live/')) return env.ASSETS.fetch(request);
    if (path === '/live/status') { if (request.method !== 'GET') return new Response(null, { status: 405, headers: HEAD }); if (Date.now() > until) { known = await env.HUB.getByName('hub').status(); until = Date.now() + 5000; } return Response.json(known, { headers: HEAD }); }
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('This address speaks WebSocket only.', { status: 426, headers: HEAD });
    if (path === '/live/hub') return env.HUB.getByName('hub').fetch(request); const code = /^\/live\/room\/([A-HJ-NP-Z]{4})$/.exec(path)?.[1]; if (code && !mayKnock(request.headers.get('cf-connecting-ip'))) return new Response('Too many tries. Wait a minute.', { status: 429, headers: HEAD }); return code ? env.ROOM.getByName(code).fetch(request) : new Response('Not found', { status: 404, headers: HEAD });
  },
};
