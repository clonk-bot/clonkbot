import test from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite';
import * as R from '../../site/js/live/rules.js'; import { createHub } from '../hub.mjs'; import { word } from '../wire.mjs';
const DAY = 86400e3;
/* a hub with a clock that can be moved and pages that only listen */
export function hubOf() {
  const db = new DatabaseSync(':memory:'), all = new Set(), o = { t: 1e12, rooms: [] }; o.db = db;
  o.wake = () => { o.hub = createHub({ sql: (q, ...v) => db.prepare(q).all(...v), lines: () => all, now: () => o.t, later: (ms, f) => setImmediate(f), rooms: (code) => ({ admit: async () => { await o.gate; return { ok: true }; }, evict: (pid) => o.rooms.push(['evict', code, pid]), rename: (pid, name) => o.rooms.push(['rename', code, name]) }) }); }; o.wake();
  o.page = async (secret = word(32), address = word()) => { const l = { data: null, out: [], save() {}, send(m) { this.out.push(m); }, close(w) { this.shut = w; all.delete(this); } }; all.add(l); o.hub.arrive(l, address); l.secret = secret; l.ask = async (m) => { l.out.length = 0; await o.hub.hear(l, m); return l.out.find((q) => q.t !== 'rooms' && q.t !== 'online') || l.out[0]; }; l.me = await l.ask({ t: 'hi', v: 1, secret, build: '' }); return l; };
  return o;
}
test('names: form, look-alikes, reserved and rude words', () => {
  for (const n of ['Rusty', 'a1b2', 'Quick_Fox_99', 'Abc', 'A234567890123456']) assert.equal(R.checkName(n).ok, true, n);
  for (const n of ['ab', '1abc', '_abc', 'a b c', 'abc!', 'Ünal', 'A2345678901234567', '', null, 42, {}, 'a__', 'abc\n']) assert.equal(R.checkName(n).why, 'form', String(n));
  assert.equal(R.fold('B0_LT'), R.fold('boit')); assert.equal(R.fold('Li1l'), 'iiii');
  for (const n of ['clonkbot', 'Cl0nkb0t_x', 'ADMIN', 'adm1n', 'x_admin', 'Mod', 'mod_7', '0fficial'.replace('0', 'O'), 'support', 'Base', 'coinbase99', 'system', 'server', 'Bolt', 'b0lt', 'ember_fox', 'EmberFox', 'pine_ranger', 'Computer']) assert.equal(R.checkName(n).why, 'reserved', n);
  for (const n of ['Class_act', 'Essex', 'Cockpit', 'Grapefruit', 'Analyst', 'Torpedo', 'Therapist', 'Raccoon', 'Modest', 'Basement', 'Boltless']) assert.equal(R.checkName(n).ok, true, n);
  const rude = 's' + 'h1' + 't'; for (const n of [rude, 'xx_' + rude + '_9', 'S_h_I_T']) assert.equal(R.checkName(n).why, 'rude');
});
test('names of the starter robots and the locals are all on the list, and the build codes are right', async () => {
  const { PRESETS, encode } = await import('../../site/js/robot.js'), { LOCALS } = await import('../../site/js/open/crew-data.js');
  assert.deepEqual(R.BOTS.map((b) => b.build), PRESETS.map(encode)); for (const l of LOCALS) assert.equal(R.checkName(l.recipe.name).why, 'reserved', l.recipe.name);
});
test('claim, collisions, tips', async () => {
  const o = hubOf(), a = await o.page(), b = await o.page(); assert.equal(a.me.name, null); assert.equal((await a.ask({ t: 'claim', name: 'Rusty_Li' })).name, 'Rusty_Li');
  for (const n of ['rusty_li', 'RUSTYLI', 'Rusty_1i', 'rusty__ll'.slice(0, 7) + 'li']) { const r = await b.ask({ t: 'claim', name: n }); assert.equal(r.why, 'taken', n); assert.equal(r.tips.length, 2); for (const t of r.tips) assert.ok(R.checkName(t).ok); }
  const c = await b.ask({ t: 'check', name: 'Rusty_Li' }); assert.deepEqual([c.t, c.ok, c.why, c.tips.length], ['check', false, 'taken', 2]); assert.equal((await b.ask({ t: 'check', name: 'Rusty_Mo' })).ok, true);
  assert.equal((await b.ask({ t: 'claim', name: 'admin' })).why, 'reserved'); assert.equal((await b.ask({ t: 'claim', name: { a: 1 } })).why, 'form'); assert.equal((await b.ask({ t: 'create', opts: {} })).why, 'name');
});
test('rename: the first is free, then once in 7 days; the old name is free at once', async () => {
  const o = hubOf(), a = await o.page(), b = await o.page(); await a.ask({ t: 'claim', name: 'Alpha' }); let r = await a.ask({ t: 'rename', name: 'Bravo' }); assert.equal(r.name, 'Bravo'); assert.equal(r.renameAt, o.t + 7 * DAY);
  r = await a.ask({ t: 'rename', name: 'Charlie' }); assert.deepEqual([r.why, r.renameAt], ['soon', o.t + 7 * DAY]); r = await a.ask({ t: 'claim', name: 'Charlie' }); assert.equal(r.why, 'soon'); assert.equal((await b.ask({ t: 'claim', name: 'Alpha' })).name, 'Alpha');
  o.t += 7 * DAY; assert.equal((await a.ask({ t: 'rename', name: 'Charlie' })).name, 'Charlie');
});
test('the key brings the name back on another device; only its fingerprint is kept', async () => {
  const o = hubOf(), a = await o.page(); await a.ask({ t: 'claim', name: 'Keeper' }); const b = await o.page(a.secret); assert.equal(b.me.name, 'Keeper'); assert.equal((await o.page()).me.name, null); assert.ok(!JSON.stringify(o.db.prepare('SELECT * FROM players').all()).includes(a.secret));
  const l = { data: null, send(m) { this.got = m; }, close(w) { this.shut = w; } }; await o.hub.hear(l, { t: 'hi', v: 1, secret: 'short' }); assert.equal(l.got.why, 'key'); assert.ok(l.shut);
});
test('forget removes the name at once, on every page; 180 days unused frees it', async () => {
  const o = hubOf(), a = await o.page(), a2 = await o.page(a.secret), b = await o.page(); await a.ask({ t: 'claim', name: 'Gone_soon' }); assert.equal((await a.ask({ t: 'forget' })).name, null); assert.equal(a2.data.pid, null); assert.equal((await b.ask({ t: 'claim', name: 'Gone_soon' })).name, 'Gone_soon'); assert.equal(o.db.prepare('SELECT count(*) n FROM players').get().n, 1);
  o.t += 179 * DAY; assert.equal((await a.ask({ t: 'claim', name: 'Gone_soon' })).why, 'taken'); o.t += 2 * DAY; assert.equal((await a.ask({ t: 'claim', name: 'Gone_soon' })).name, 'Gone_soon');
});
test('too many names from one address', async () => { const o = hubOf(), a = await o.page(undefined, 'one'); let busy = 0; for (let i = 0; i < 24; i++) { const r = await a.ask({ t: 'claim', name: 'Name' + 'abcdefghijklmnopqrstuvwxyz'[i] + 'x' }); if (r.why === 'busy') busy++; await a.ask({ t: 'forget' }); } assert.equal(busy, 4); });
test('after sleep the limits still know who is who', async () => {
  const o = hubOf(), a = []; for (let i = 0; i < 24; i++) a.push(await o.page(undefined, '9.9.9.9')); assert.ok(a.every((l) => !l.shut)); const b = await o.page(undefined, '2.2.2.2'); assert.ok(a.every((l) => /^[0-9a-f]{64}$/.test(l.data.from) && !JSON.stringify(l.data).includes('9.9.9.9'))); o.wake();
  assert.equal((await o.page(undefined, '9.9.9.9')).shut, 'crowd'); for (let i = 0; i < 20; i++) { await a[0].ask({ t: 'claim', name: 'Name' + 'abcdefghijklmnopqrstuvwxyz'[i] + 'x' }); await a[0].ask({ t: 'forget' }); } assert.equal((await a[1].ask({ t: 'claim', name: 'Namez' })).why, 'busy'); assert.equal((await b.ask({ t: 'claim', name: 'Innocent' })).name, 'Innocent');
});
test('one name, one room: a new ticket gives the old one back, and so do deleting and renaming', async () => {
  const o = hubOf(), a = await o.page(); await a.ask({ t: 'claim', name: 'Greedy' }); const e = []; for (let i = 0; i < 4; i++) e.push((await a.ask({ t: 'create', opts: {} })).code); const pid = a.data.pid; assert.deepEqual(o.rooms, e.slice(0, 3).map((c) => ['evict', c, pid])); o.rooms.length = 0; await a.ask({ t: 'rename', name: 'Modesto' }); assert.deepEqual(o.rooms, [['rename', e[3], 'Modesto']]); o.rooms.length = 0; await a.ask({ t: 'forget' }); assert.deepEqual(o.rooms, [['evict', e[3], pid]]);
  await a.ask({ t: 'claim', name: 'Greedy' }); assert.equal(a.data.pid, pid, 'a room that has removed this browser knows it again under a new name');
});
test('a name deleted while a room answers gets no ticket', async () => { const o = hubOf(), a = await o.page(), b = await o.page(a.secret); await a.ask({ t: 'claim', name: 'Quickly' }); let go; o.gate = new Promise((f) => { go = f; }); const e = a.ask({ t: 'create', opts: {} }); await new Promise((f) => setImmediate(f)); await b.ask({ t: 'forget' }); go(); assert.equal((await e).t !== 'enter' && a.out.every((m) => m.t !== 'enter'), true); });
