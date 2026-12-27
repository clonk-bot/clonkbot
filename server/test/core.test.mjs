import test from 'node:test'; import assert from 'node:assert/strict'; import { createRoom } from '../../site/js/live/core.js'; import * as R from '../../site/js/live/rules.js';
const B = 'x-002000000'; /* wheels */
/* a room with a clock moved by hand; box[id] holds what each player heard */
function roomOf(opts, names = ['Ann', 'Ben'], extra = {}) {
  const o = { t: 1e6, box: {}, gone: [], results: [], tokens: 0 }; const put = (id, m) => { if (o.box[id]) o.box[id].push(JSON.parse(JSON.stringify(m))); };
  const hooks = { send: (id, m) => { if (id == null) for (const k in o.box) put(k, m); else put(id, m); }, gone: (id, why) => o.gone.push([id, why]), record: (r) => o.results.push(r), token: () => 'token' + ++o.tokens, ...extra };
  const r = o.r = createRoom({ code: 'ABCD', seed: 5, now: o.t, opts, ...hooks }); o.hooks = hooks; o.add = (id, name) => { o.box[id] = []; const j = o.r.join({ id, pid: 'p' + id, name, build: B }); o.r.tick(o.t); return j; }; names.forEach((n, i) => o.add(i + 1, n));
  o.go = (ms, step = 50) => { const e = o.t + ms; while (o.t < e) { o.t = Math.min(e, o.t + step); o.r.tick(o.t); } }; o.say = (id, m) => { o.r.tick(o.t); o.r.hear(id, m); o.r.tick(o.t); }; o.last = (id, t) => o.box[id].filter((m) => m.t === t).at(-1); o.S = () => o.r.dump().S; return o;
}
let seq = 0; const at = (o, id, x, z, v = 10, ry = 0) => o.say(id, ['p', ++seq, x, 5, z, ry, v, 0]);
/* drives a player along the course at v m/s and reports the gates honestly */
function driver(o, id, v, { lie = 0 } = {}) {
  const S = o.S(), C = R.COURSES[S.opts.course], L = C.line, g0 = R.grid(S.opts.course, S.grid[id]), pts = [g0, ...L]; let k = 0, x = g0.x, z = g0.z, i = 1; const speed = () => (o.t < S.at ? 0 : v);
  return (ms) => { let d = speed() * ms / 1000; while (d > 0 && k < pts.length - 1) { const n = pts[k + 1], l = Math.hypot(n.x - x, n.z - z); if (l <= d) { x = n.x; z = n.z; d -= l; k++; } else { x += (n.x - x) / l * d; z += (n.z - z) / l * d; d = 0; } } at(o, id, x, z, v); const g = C.gates[i]; if (g && o.t > S.at && Math.hypot(g.x - x, g.z - z) < v * 0.11 + 2 && (i < C.gates.length - 1 || k >= pts.length - 2)) { o.say(id, { t: 'gate', i, ms: o.t - S.at - lie }); i++; } return i; };
}
const run = (o, list, ms) => { for (let e = o.t + ms; o.t < e;) { o.go(100); for (const d of list) d(100); } };

test('places, full, host change, kick', () => {
  const o = roomOf({ mode: 'race', max: 3, bots: 2 }); let m = o.last(1, 'room'); assert.equal(m.host, 1); assert.deepEqual(m.players.map((p) => p.bot), [false, false, true]);
  assert.ok(o.add(3, 'Cid').ok); m = o.last(3, 'room'); assert.equal(m.players.filter((p) => p.bot).length, 0, 'computer racers give way'); assert.equal(o.add(4, 'Dan').why, 'full');
  o.say(2, { t: 'set', max: 8 }); assert.equal(o.last(2, 'no').why, 'host'); o.say(2, { t: 'kick', id: 1 }); assert.equal(o.last(2, 'no').for, 'kick'); o.say(2, { t: 'start' }); assert.equal(o.last(2, 'no').why, 'host');
  o.go(1000); o.say(1, { t: 'out' }); assert.equal(o.last(2, 'room').host, 2); assert.deepEqual(o.gone, [[1, 'out']]); o.say(2, { t: 'kick', id: 3 }); assert.equal(o.last(3, 'kicked').why, 'host'); assert.equal(o.add(9, 'x').ok, true); o.box[3] = []; assert.equal(o.r.join({ id: 5, pid: 'p3', name: 'Cid', build: B }).why, 'out');
  o.say(2, { t: 'set', mode: 'nonsense', course: 99, max: 40, bots: -1, open: 'yes', __proto__: { x: 1 } }); assert.deepEqual(o.last(2, 'room').opts, { mode: 'race', course: 0, max: 3, open: true, bots: 2, auto: false });
});
test('a dropped player keeps the place for 20 s; the resume word brings it back', () => {
  const o = roomOf({ mode: 'race' }), word = o.last(1, 'room').resume; assert.notEqual(word, o.last(2, 'room').resume); assert.ok(!JSON.stringify(o.last(2, 'room')).includes(word)); assert.ok(!JSON.stringify(o.last(2, 'room')).includes('p1'), 'the account stays inside');
  o.r.drop(1); o.go(19000); assert.equal(o.last(2, 'room').players.length, 2); assert.equal(o.last(2, 'room').players[0].on, false); assert.equal(o.r.find(word), 1); assert.equal(o.r.find('nonsense'), null); assert.ok(o.r.back(1)); o.r.tick(o.t); assert.equal(o.last(2, 'room').host, 1);
  o.r.drop(1); o.go(21000); assert.equal(o.last(2, 'room').players.length, 1); assert.equal(o.last(2, 'room').host, 2); assert.equal(o.r.find(word), null); assert.deepEqual(o.gone, [[1, 'lost']]);
});
test('a race: grid, count, gates, places, points, again', () => {
  const o = roomOf({ mode: 'race', course: 1 }); o.say(1, { t: 'ready', on: true }); o.say(1, { t: 'start' }); const go = o.last(2, 'go'); assert.equal(go.at, o.t + 4000); assert.equal(new Set(Object.values(go.grid)).size, 2); assert.equal(o.last(2, 'room').state, 'count');
  o.say(1, { t: 'gate', i: 1, ms: 100 }); assert.equal(o.last(1, 'gate'), undefined); const a = driver(o, 1, 17), b = driver(o, 2, 15); run(o, [a, b], 60000);
  const fin = o.box[2].filter((m) => m.t === 'fin'); assert.deepEqual(fin.map((f) => [f.id, f.place]), [[1, 1], [2, 2]]); const end = o.last(1, 'end'); assert.deepEqual(end.table.map((r) => [r.id, r.place, r.gain]), [[1, 1, 10], [2, 2, 7]]); assert.ok(end.table[0].ms > 30000 && end.table[0].ms < 50000); assert.deepEqual(o.results[0].list.map((r) => [r.pid, r.place, r.done]), [['p1', 1, true], ['p2', 2, true]]);
  o.say(2, { t: 'again' }); assert.equal(o.last(1, 'room').state, 'wait'); assert.deepEqual(o.last(1, 'room').players.map((p) => p.points), [10, 7]);
});
test('gate order, wrong place, too fast, time window', () => {
  const o = roomOf({ mode: 'race', course: 0 }); o.say(1, { t: 'start' }); const C = R.COURSES[0]; run(o, [], 4100); const no = () => o.last(1, 'no');
  o.say(1, { t: 'gate', i: 2, ms: 50 }); assert.equal(no().why, 'order'); assert.equal(no().next, 1); at(o, 1, o.S().players[0].x, o.S().players[0].z); o.say(1, { t: 'gate', i: 1, ms: 50 }); assert.equal(no().why, 'place');
  at(o, 1, C.gates[1].x, C.gates[1].z); o.say(1, { t: 'gate', i: 1, ms: 90 }); assert.equal(no().why, 'place', 'a jump to the gate is not believed'); assert.ok(Math.hypot(o.S().players[0].x - C.gates[1].x, o.S().players[0].z - C.gates[1].z) > 80);
  const d = driver(o, 1, 20); run(o, [d], 9000); const g = o.last(1, 'gate'); assert.equal(g.i, 1); const S = o.S(), t1 = S.players[0].ms;
  o.say(1, { t: 'gate', i: 2, ms: t1 + 10 }); assert.equal(no().for, 'gate'); o.say(1, { t: 'gate', i: 'x', ms: 3 }); assert.equal(no().why, 'bad'); o.say(1, { t: 'gate', i: 2, ms: 1 / 0 }); assert.equal(no().why, 'bad');
});
test('a time told too small is moved up to a second before it arrived, a time told too large is moved down', () => {
  for (const lie of [30000, -30000]) { const o = roomOf({ mode: 'race', course: 1 }); o.say(1, { t: 'start' }); const at0 = o.S().at, d = driver(o, 1, 14, { lie }); let n = 0; run(o, [(ms) => { d(ms); const g = o.box[1].filter((m) => m.t === 'gate'); if (g.length > n) { n = g.length; const late = o.t - at0 - g.at(-1).ms; assert.ok(late >= 0 && late <= 1001, String(late)); } }], 20000); assert.ok(n >= 2); }
});
test('too fast: gates cannot come quicker than the robot can drive', () => {
  const o = roomOf({ mode: 'race', course: 1 }); o.say(1, { t: 'start' }); const d = driver(o, 1, 29); run(o, [d], 24000); const g = o.box[1].filter((m) => m.t === 'gate' && m.id === 1), C = R.COURSES[1]; for (let i = 1; i < g.length; i++) { const l = Math.hypot(C.gates[g[i].i].x - C.gates[g[i - 1].i].x, C.gates[g[i].i].z - C.gates[g[i - 1].i].z); assert.ok((l - 4) / ((g[i].ms - g[i - 1].ms) / 1000) <= 26.1); } assert.ok(g.length < 10, 'it does not get through');
});
test('60 s after the first finish the others did not finish; whoever leaves is in the table without points', () => {
  const o = roomOf({ mode: 'race', course: 1 }, ['Ann', 'Ben', 'Cid']); o.say(1, { t: 'start' }); const a = driver(o, 1, 17); run(o, [a], 20000); o.say(3, { t: 'out' }); run(o, [a], 25000); assert.ok(o.last(2, 'fin')); assert.equal(o.last(2, 'end'), undefined); run(o, [], 58000); const e = o.last(2, 'end'); assert.deepEqual(e.table.map((r) => [r.id, r.ms != null, r.gain, !!r.left]), [[1, true, 10, false], [2, false, 0, false], [3, false, 0, true]]);
  assert.equal(o.last(2, 'room').state, 'done');
});
test('a newcomer during a race waits; in a free drive everybody joins at any time', () => {
  const o = roomOf({ mode: 'race', course: 0 }); o.say(1, { t: 'start' }); o.go(5000); o.add(3, 'Cid'); assert.equal(o.last(3, 'room').players.find((p) => p.id === 3).in, false); assert.equal(o.last(3, 'go'), undefined);
  const q = roomOf({ mode: 'drive' }, ['Ann']); q.say(1, { t: 'start' }); assert.equal(q.last(1, 'room').state, 'run'); at(q, 1, 50, 60); q.add(2, 'Ben'); const g = q.last(2, 'go'); assert.ok(g.late); assert.ok(g.grid[2] !== g.grid[1]); assert.equal(q.box[2].filter(Array.isArray).at(-1)[2][0][1], 50); at(q, 1, -300, 200); q.go(200); assert.equal(q.box[2].filter(Array.isArray).at(-1)[2][0][1], -300, 'jumps are allowed when nothing is at stake'); assert.equal(q.box[1].filter(Array.isArray).length, 0, 'nobody gets their own position');
});
test('gates passed while the line was down count when it is back', () => {
  const o = roomOf({ mode: 'race', course: 1 }); o.say(1, { t: 'start' }); const a = driver(o, 1, 15), b = driver(o, 2, 15); run(o, [a, b], 10000); const S = o.S(), had = S.players[0].i; o.r.drop(1); o.r.tick(o.t); run(o, [b], 12000); o.r.back(1); o.r.tick(o.t); const g = o.last(1, 'go'); assert.ok(g.back); assert.equal(g.gates[1], had); const true1 = o.box[2].filter((m) => m.t === 'gate' && m.id === 2 && m.i === had + 1).at(-1); if (true1) { o.say(1, { t: 'gate', i: had + 1, ms: true1.ms }); assert.equal(o.last(1, 'no').why, 'place', 'first the robot shows where it is'); const q = o.S().players[1]; at(o, 1, q.x, q.z, 15); o.say(1, { t: 'gate', i: had + 1, ms: true1.ms }); assert.equal(o.last(1, 'gate').ms, true1.ms); }
});
test('gear hunt: the first takes it, two at once, too far, a new one elsewhere', () => {
  const o = roomOf({ mode: 'gears' }); o.say(1, { t: 'start' }); o.go(4100); const l = o.last(1, 'gears'); assert.equal(l.list.length, 12); assert.equal(new Set(l.list.map((g) => g[1] + ',' + g[2])).size, 12); const [id, x, z] = l.list[0]; o.say(1, { t: 'gear', id }); assert.equal(o.last(1, 'no').why, 'far');
  const S = o.S(); for (const p of [1, 2]) { let q = S.players.find((k) => k.id === p), X = q.x, Z = q.z; for (let i = 0; i < 400 && Math.hypot(X - x, Z - z) > 1; i++) { const d = Math.hypot(x - X, z - Z), s = Math.min(2, d); X += (x - X) / d * s; Z += (z - Z) / d * s; o.go(100); at(o, p, X, Z, 20); } }
  o.box[1].length = o.box[2].length = 0; o.say(2, { t: 'gear', id }); o.say(1, { t: 'gear', id }); const took = o.last(1, 'took'); assert.equal(took.id, 2); assert.equal(o.box[1].filter((m) => m.t === 'took').length, 1); assert.equal(o.last(1, 'no').why, 'late'); assert.ok(Math.hypot(took.next[1] - x, took.next[2] - z) >= 60);
  o.go(181000, 500); const e = o.last(1, 'end'); assert.deepEqual(e.table.map((r) => [r.id, r.gears, r.gain]), [[2, 1, 10], [1, 0, 0]]);
});
test('computer racers: labelled, on the way, never jump, take gears', () => {
  for (const mode of ['race', 'gears']) { const o = roomOf({ mode, course: 2, bots: 5 }, ['Ann']); o.say(1, { t: 'start' }); const last = {}; o.go(60000, 100); for (const f of o.box[1].filter(Array.isArray)) for (const [id, x, , z] of f[2]) { const w = last[id]; if (w) assert.ok(Math.hypot(x - w[1], z - w[2]) <= 26 * Math.max(0.1, (f[1] - w[0]) / 1000) + 0.1, `${mode} ${id}`); last[id] = [f[1], x, z]; if (mode === 'gears') assert.ok(R.LAND.free(R.LAND.at(x, z)) || f[1] - o.S().at < 5000 || Math.hypot(x, z) < 60); } assert.equal(o.last(1, 'room').players.filter((p) => p.bot).length, 5); assert.ok(mode === 'race' ? o.box[1].some((m) => m.t === 'fin' && m.id > 100) : o.box[1].some((m) => m.t === 'took' && m.id > 100)); assert.equal(o.results.length, 0); }
});
test('quick race: starts by itself, fills up with computer racers, stops when nobody drives', () => {
  const o = roomOf({ mode: 'race', auto: true }, ['Ann']); assert.equal(o.last(1, 'room').startAt, o.t + 20000); o.go(20100); assert.equal(o.last(1, 'room').state, 'count'); assert.equal(o.last(1, 'room').players.length, 4); o.go(300000, 200); assert.equal(o.last(1, 'room').opts.auto, false); assert.equal(o.last(1, 'room').state, 'wait'); assert.equal(o.r.wants(), Infinity);
  const q = roomOf({ mode: 'race', auto: true }); q.say(1, { t: 'ready', on: true }); q.say(2, { t: 'ready', on: true }); q.go(1600); assert.equal(q.last(1, 'room').state, 'count');
});
test('nonsense does nothing', () => {
  const o = roomOf({ mode: 'race', course: 0 }); o.say(1, { t: 'start' }); o.go(4100); const was = JSON.stringify(o.S().players); for (const m of [null, 1, 'x', [], ['p'], ['p', 1, 2], ['p', 1, NaN, 0, 0, 0, 0, 0], ['p', 1, 1e999, 0, 0, 0, 0, 0], ['p', 1, '3', 0, 0, 0, 0, 0], ['p', 1, null, 0, 0, 0, 0, 0], ['p', 1, {}, 0, 0, 0, 0, 0], ['p', 1, 0, 0, 0, 0, 0, 0, 0], ['q', 1], {}, { t: 5 }, { t: '__proto__' }, { t: 'constructor' }, { t: 'say', n: -1 }, { t: 'say', n: 99 }, { t: 'say', n: '1' }, { t: 'fx', k: 'boom' }, { t: 'gear', id: 1 }, { t: 'gate' }, { t: 'ping', c: 'x' }]) o.r.hear(1, m); o.r.hear(77, { t: 'start' }); o.r.hear(101, { t: 'start' }); const now = o.S().players; assert.deepEqual(now.map((p) => [p.x, p.z, p.i]), JSON.parse(was).map((p) => [p.x, p.z, p.i])); assert.equal(o.last(2, 'say'), undefined);
  for (let i = 0; i < 20; i++) o.say(1, { t: 'say', n: 3 }); assert.equal(o.box[2].filter((m) => m.t === 'say').length, 1);
});
test('sleep in the middle of a race: the saved copy goes on where it was', () => {
  const o = roomOf({ mode: 'race', course: 2, bots: 3 }); o.say(1, { t: 'start' }); const a = driver(o, 1, 14); run(o, [a], 14000); const copy = JSON.stringify(o.r.dump()), r = createRoom({ now: o.t, ...o.hooks }); assert.ok(r.load(JSON.parse(copy))); assert.deepEqual(r.info(), o.r.info()); assert.equal(r.find(o.last(1, 'room').resume), 1); o.r = r; run(o, [a], 60000); assert.ok(o.last(1, 'end') || o.last(1, 'fin')); assert.equal(r.load({ v: 99 }), false);
});
test('practice: one player in the page, no server', () => {
  let t = 5000; const box = [], r = createRoom({ code: 'PRACTICE', practice: true, seed: 3, now: t, send: (id, m) => { if (id == null || id === 'me') box.push(m); }, changed() {}, record() { assert.fail(); } }); assert.ok(r.join({ id: 'me', name: 'You', build: B }).ok); r.hear('me', { t: 'set', mode: 'race', course: 2, bots: 3 }); r.hear('me', { t: 'start' }); let n = 0; while (r.info().state !== 'done' && n++ < 20000) { const w = r.wants(); assert.ok(Number.isFinite(w)); t += Math.max(15, w); r.tick(t); } const e = box.find((m) => m.t === 'end'); assert.equal(e.table.length, 4); assert.equal(e.table.filter((x) => x.bot && x.ms).length, 3); assert.equal(e.table.at(-1).id, 'me'); r.hear('me', { t: 'again' }); assert.equal(r.info().state, 'wait');
});
test('dropping and coming back again and again does not finish a race', () => {
  for (const course of [0, 1, 2]) { const o = roomOf({ mode: 'race', course }); o.say(1, { t: 'start' }); o.go(4100); for (let i = 0; i < 200 && o.last(1, 'room').state === 'run'; i++) { o.r.drop(1); o.go(1000); o.r.back(1); for (let g = 1; g < 20; g++) o.say(1, { t: 'gate', i: g, ms: 0 }); } assert.equal(o.last(1, 'fin'), undefined, 'course ' + course); }
});
test('nobody jumps to a gear after standing still', () => {
  const o = roomOf({ mode: 'gears' }); o.say(1, { t: 'start' }); o.go(4100); const p = o.S().players[0]; for (let i = 0; i < 10; i++) { o.go(2000); at(o, 1, p.x, p.z, 0); } o.go(100); at(o, 1, p.x + 120, p.z, 0); const x = o.S().players[0].x; assert.ok(Math.abs(x - p.x) < 0.1); at(o, 1, p.x + 5, p.z, 5); assert.ok(o.S().players[0].x > x + 4.9);
});
test('a line that stood still for 15 s and then says everything at once', () => {
  const o = roomOf({ mode: 'race', course: 0 }); o.say(1, { t: 'start' }); const a = driver(o, 1, 24); run(o, [a], 8000); const held = [], hear = o.r.hear; o.r.hear = (id, m) => held.push([id, m]); run(o, [a], 15000); o.r.hear = hear; const had = o.S().players[0].i; for (const [id, m] of held) o.r.hear(id, m); const now = o.S().players[0]; assert.ok(now.i > had); assert.equal(now.i, held.filter((h) => h[1].t === 'gate').at(-1)[1].i); assert.equal(o.last(1, 'no'), undefined);
});
test('a full room with computer racers: a newcomer takes the place of the last one', () => {
  const o = roomOf({ mode: 'race', max: 8, bots: 7 }, ['Ann']); o.say(1, { t: 'start' }); o.go(9000); assert.equal(o.last(1, 'room').players.length, 8); assert.ok(o.add(2, 'Ben').ok); const l = o.last(1, 'room').players; assert.equal(l.length, 8); assert.equal(l.find((p) => p.id === 2).in, false);
});
test('alone in a quick race the host need not wait', () => { const o = roomOf({ mode: 'race', auto: true }, ['Ann']); o.say(1, { t: 'start' }); assert.equal(o.last(1, 'room').state, 'count'); assert.equal(o.last(1, 'room').players.length, 4); });
test('a stalled line that breaks: what it still brings comes first, then the page comes back with the rest', () => {
  const o = roomOf({ mode: 'race', course: 0 }); o.say(1, { t: 'start' }); const a = driver(o, 1, 24); run(o, [a], 8000); const held = [], hear = o.r.hear; o.r.hear = (id, m) => held.push([id, m]); run(o, [a], 7000); const rest = held.splice(0), late = []; o.r.hear = (id, m) => late.push([id, m]); run(o, [a], 6000); o.r.hear = hear;
  for (const [id, m] of rest) o.r.hear(id, m); o.r.drop(1); o.r.back(1); const gates = late.filter((h) => h[1].t === 'gate'); assert.ok(gates.length); o.r.hear(1, late.filter((h) => h[1][0] === 'p').at(-1)[1]); for (const [id, m] of gates) o.r.hear(id, m); assert.equal(o.last(1, 'no'), undefined); assert.equal(o.S().players[0].i, gates.at(-1)[1].i);
});
