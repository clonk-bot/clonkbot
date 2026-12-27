/* clonkbot in one Node.js process: the site from site/, and /live for names, rooms and races, the same as worker.mjs.
   PORT (4180)  HOST (all)  DATA (server/data/live.db, or :memory:)  SITE (../site, or none)  TRUST_PROXY=1 behind a proxy */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { DatabaseSync } from 'node:sqlite'; import { WebSocketServer } from 'ws';
import { createHub } from './hub.mjs'; import { createHost } from './room.mjs'; import { BIGGEST, buckets, createGuard, hash, net, word } from './wire.mjs';

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', mp4: 'video/mp4', woff2: 'font/woff2', json: 'application/json', xml: 'application/xml', txt: 'text/plain; charset=utf-8', ico: 'image/x-icon' }, TEXT = /^(text|application\/(json|xml))|svg/;
/* an accident in one message or one request is written down and ends there; it never stops the process */
const safe = (f, bad) => (...a) => { try { return f(...a); } catch (e) { console.error('live', e?.message); try { bad?.(...a); } catch { /* it has closed */ } } };
const HEAD = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };

export function serve({ port = 4180, host, data = ':memory:', site = path.resolve(import.meta.dirname, '../site'), proxy = false, now = () => Date.now() } = {}) {
  if (data !== ':memory:') fs.mkdirSync(path.dirname(data), { recursive: true }); const db = new DatabaseSync(data); db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; CREATE TABLE IF NOT EXISTS room (code TEXT PRIMARY KEY, text TEXT)');
  const made = new Map(), sql = (q, ...v) => { let s = made.get(q); if (!s) made.set(q, s = db.prepare(q)); return s.all(...v); };
  /* deleted rows are overwritten, and the journal beside the file is emptied, so that a deleted name is gone from the disk too */
  db.exec('PRAGMA secure_delete = ON'); const scrub = () => { try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch { /* next time */ } };
  let over = false; const guests = new Set() /* lines to the hub */, rooms = new Map();
  const line = (ws, text) => { const l = { ws, data: null, last: now(), save() {}, send(m) { if (ws.readyState === 1 && ws.bufferedAmount < 1e6) ws.send(text ? m : JSON.stringify(m)); }, close(why) { ws.close(1008, String(why || '').slice(0, 60)); }, seen: () => l.last }; return l; };
  const hub = createHub({ sql, lines: () => guests, now, later: (ms, f) => setTimeout(safe(() => { if (!over) f(); }), ms).unref(), scrub, rooms: (code) => { const r = room(code); return { admit: (o) => r.host.admit(o), evict: (pid, forget) => r.host.evict(pid, forget), rename: (pid, name) => r.host.rename(pid, name) }; } });
  function room(code) {
    let r = rooms.get(code); if (r) return r; const lines = new Set(); let t = 0, a = 0, at = 0; r = { lines, stop() { clearTimeout(t); clearTimeout(a); } }; rooms.set(code, r);
    r.host = createHost({
      store: { get: () => sql('SELECT text FROM room WHERE code = ?', code)[0]?.text ?? null, put: (text) => sql('INSERT INTO room VALUES (?, ?) ON CONFLICT (code) DO UPDATE SET text = excluded.text', code, text), clear() { r.stop(); sql('DELETE FROM room WHERE code = ?', code); rooms.delete(code); } },
      lines: () => lines, now, hub: { report: (c, i) => hub.report(c, i), record: (x) => hub.record(x) }, timer(ms) { clearTimeout(t); t = setTimeout(safe(() => r.host.run()), ms); },
      alarm(ms) { clearTimeout(t); if (at && at <= now() + ms + 1000) return; clearTimeout(a); at = now() + ms; a = setTimeout(safe(() => { at = 0; r.host.run(); }), ms); a.unref(); },
    }); return r;
  }
  for (const { code } of sql('SELECT code FROM room')) safe(() => room(code).host.run())(); /* rooms from before a restart */

  /* the same headers as on Cloudflare, which reads this file by itself; build.mjs writes it */
  const extra = { 'x-content-type-options': 'nosniff' }; if (site) try { for (const l of fs.readFileSync(path.join(site, '_headers'), 'utf8').split('\n')) { const m = /^\s+([\w-]+):\s*(.+)$/.exec(l); if (m) extra[m[1].toLowerCase()] = m[2]; } } catch { /* an older build */ }
  function file(q, s, name) {
    let f = path.join(site, name); if (f !== site && !f.startsWith(site + path.sep)) return s.writeHead(403).end(); const stat = (p) => { try { return fs.statSync(p, { throwIfNoEntry: false }); } catch { return null; /* a name no file can have */ } }; let z = stat(f);
    if (z?.isDirectory()) { if (!name.endsWith('/')) return s.writeHead(301, { location: '/' + path.relative(site, f).split(path.sep).map(encodeURIComponent).join('/') + '/' + (q.url.includes('?') ? q.url.slice(q.url.indexOf('?')) : '') }).end(); f = path.join(f, 'index.html'); z = stat(f); } if (!z?.isFile()) return s.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
    const type = TYPES[f.split('.').pop()] || 'application/octet-stream', tag = `"${z.size.toString(36)}-${Math.round(z.mtimeMs).toString(36)}"`, h = { 'content-type': type, etag: tag, 'cache-control': 'no-cache', 'accept-ranges': 'bytes', ...extra }; if (q.headers['if-none-match'] === tag) return s.writeHead(304, h).end();
    const send = (o, more = null) => { const r = fs.createReadStream(f, o); r.on('error', () => s.destroy()); s.on('close', () => r.destroy()); (more ? r.pipe(more) : r).pipe(s); }, m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || '');
    if (m) { const a = +m[1], b = Math.min(m[2] ? +m[2] : z.size - 1, z.size - 1); if (a > b) return s.writeHead(416, { 'content-range': `bytes */${z.size}` }).end(); s.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${z.size}`, 'content-length': b - a + 1 }); return q.method === 'HEAD' ? s.end() : send({ start: a, end: b }); }
    const zip = TEXT.test(type) && z.size > 1024 && /\bgzip\b/.test(q.headers['accept-encoding'] || ''); s.writeHead(200, { ...h, ...(zip ? { 'content-encoding': 'gzip', vary: 'accept-encoding' } : { 'content-length': z.size }) }); if (q.method === 'HEAD') s.end(); else send({}, zip ? zlib.createGzip() : null);
  }
  const server = http.createServer(safe((q, s) => {
    let name; try { name = decodeURIComponent(q.url.split('?')[0]); } catch { return s.writeHead(400).end(); } if (name.includes('\0')) return s.writeHead(400).end(); if (q.method !== 'GET' && q.method !== 'HEAD') return s.writeHead(405).end();
    if (name === '/live/status') return s.writeHead(200, { ...HEAD, 'content-type': 'application/json' }).end(JSON.stringify(hub.status())); if (name.startsWith('/live/')) return s.writeHead(426, HEAD).end('This address speaks WebSocket only.'); if (!site) return s.writeHead(404).end('Not found'); file(q, s, name);
  }, (q, s) => { if (s.headersSent) s.destroy(); else s.writeHead(500).end(); }));
  const wss = new WebSocketServer({ noServer: true, maxPayload: BIGGEST, perMessageDeflate: false });
  const knocks = buckets(60, 1), salt = word(), lines = new Map(); /* new lines to rooms, and open ones, for one address */
  server.on('upgrade', safe((q, socket, head) => {
    const name = (q.url || '').split('?')[0], code = /^\/live\/room\/([A-HJ-NP-Z]{4})$/.exec(name)?.[1], from = proxy ? String(q.headers['x-forwarded-for'] || '').split(',').pop().trim() || q.socket.remoteAddress : q.socket.remoteAddress; socket.on('error', () => {});
    if (name !== '/live/hub' && !code) return socket.end('HTTP/1.1 404 Not Found\r\nconnection: close\r\n\r\n'); if (code) { const who = hash(salt + net(from)), n = lines.get(who) || 0; if (n >= 24 || !knocks(who, now())) return socket.end('HTTP/1.1 429 Too Many Requests\r\nconnection: close\r\n\r\n'); lines.set(who, n + 1); socket.once('close', () => { const k = lines.get(who) - 1; if (k > 0) lines.set(who, k); else lines.delete(who); }); }
    wss.handleUpgrade(q, socket, head, (ws) => { ws.on('pong', () => { ws.quiet = false; }); if (code) inRoom(ws, code); else inHub(ws, from); });
  }, (q, socket) => socket.destroy()));
  const words = (data, binary) => (binary ? data : data.toString());
  function inHub(ws, from) { const l = line(ws, false); ws.on('error', () => {}); if (!hub.arrive(l, from)) return; guests.add(l); l.guard = createGuard(5); ws.on('message', safe((d, bin) => { l.last = now(); d = words(d, bin); if (d === 'ping') return ws.send('pong'); const g = l.guard(d, now()); if (g.close) return l.close(g.close); if (g.msg) hub.hear(l, g.msg); }, () => l.close('error'))); ws.on('close', safe(() => { guests.delete(l); if (!over) hub.left(); })); }
  function inRoom(ws, code) {
    const l = line(ws, true), late = setTimeout(() => { if (l.data?.id == null) l.close('say who you are'); }, 10e3); ws.on('error', () => {}); const known = rooms.has(code) || sql('SELECT code FROM room WHERE code = ?', code).length > 0; const r = known ? room(code) : { lines: new Set(), host: createHost({ store: { get: () => null, put() {}, clear() {} }, lines: () => [], hub: {}, now, timer() {}, alarm() {} }) };
    r.lines.add(l); ws.on('close', safe(() => { clearTimeout(late); r.lines.delete(l); if (!over) r.host.left(l); })); if (!r.host.arrive(l)) return; ws.on('message', safe((d, bin) => { l.last = now(); d = words(d, bin); if (d === 'ping') return ws.send('pong'); r.host.hear(l, d); if (l.data?.id != null) clearTimeout(late); }, () => l.close('error')));
  }
  const beat = setInterval(() => { for (const ws of wss.clients) { if (ws.quiet) { ws.terminate(); continue; } ws.quiet = true; ws.ping(); } }, 12e3); beat.unref();
  return new Promise((yes, fail) => { server.once('error', fail); server.listen(port, host, () => yes({ port: server.address().port, hub, rooms, close() { clearInterval(beat); for (const r of rooms.values()) { r.host.keep(); r.stop(); } over = true; for (const ws of wss.clients) ws.terminate(); return new Promise((done) => server.close(() => { db.close(); done(); })); } })); });
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === import.meta.filename) {
  const e = process.env, s = await serve({ port: +(e.PORT || 4180), host: e.HOST || undefined, data: e.DATA || path.join(import.meta.dirname, 'data/live.db'), ...(e.SITE ? { site: e.SITE === 'none' ? null : path.resolve(e.SITE) } : {}), proxy: e.TRUST_PROXY === '1' });
  console.log(`clonkbot on http://localhost:${s.port}`); for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => s.close().then(() => process.exit(0)));
}
