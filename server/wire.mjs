/* What a connection may send, and how often. Shared by the hub and the rooms, on Cloudflare and in Node.js. */
import { createHash, randomBytes } from 'node:crypto';
export const BIGGEST = 2048;
export const hash = (s) => createHash('sha256').update(String(s)).digest('hex');
/* what a message calls itself, whatever somebody has put there */
export const kind = (m) => (typeof m?.t === 'string' ? m.t.slice(0, 12) : '');
export const word = (n = 24) => randomBytes(n).toString('base64url');
/* a bucket that holds `most` and fills up with `each` a second */
export function bucket(most, each) { let n = most, at = null; return (now, cost = 1) => { if (at != null) n = Math.min(most, n + Math.max(0, now - at) / 1000 * each); at = now; if (n < cost) return false; n -= cost; return true; }; }
/* the network an address belongs to: for IPv6 its first 64 bits, because one connection has all the rest to choose from */
export function net(address) {
  const a = String(address || '').toLowerCase().split('%')[0], four = /(\d+\.\d+\.\d+\.\d+)$/.exec(a); if (four || !a.includes(':')) return four ? four[1] : a;
  const [l, r] = a.split('::'), x = l ? l.split(':') : [], y = r ? r.split(':') : []; return [...x, ...(r == null ? [] : Array(Math.max(0, 8 - x.length - y.length)).fill('0')), ...y].slice(0, 4).map((h) => parseInt(h, 16) || 0).join(':');
}
/* one bucket for each key, forgotten when it has been full for a while. In a flood the ones used longest ago go first */
export function buckets(most, each) {
  const all = new Map(); return (key, now, cost) => { let b = all.get(key); if (b) all.delete(key); else b = { take: bucket(most, each) }; b.at = now; all.set(key, b); for (const [k, q] of all) { if (all.size <= 5000 && now - q.at <= most / each * 1000) break; all.delete(k); } return b.take(now, cost); };
}
/* reads what came in: { msg } or { drop } or { close }. Positions are lists and have a bucket of their own, so that they never
   cost a gate its place. `burst` is what a line may bring at once after it stood still for a while */
export function createGuard(each = 25, burst = each * 2, said = each) {
  const calm = bucket(burst, each), much = bucket(said * 6, said); let bad = bucket(200, 5);
  return (data, now) => {
    if (typeof data !== 'string') return { close: 'text only' }; if (data.length > BIGGEST) return { close: 'too long' };
    if (!(data[0] === '[' ? calm : much)(now)) return bad(now) ? { drop: true } : { close: 'too many messages' };
    let msg = null; try { msg = JSON.parse(data); } catch { /* not JSON */ } if (!msg || typeof msg !== 'object') return bad(now, 10) ? { drop: true } : { close: 'not understood' }; return { msg };
  };
}
