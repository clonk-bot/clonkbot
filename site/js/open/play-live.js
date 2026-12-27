/* Driving together: joins the game on the island to a room (js/live/client.js). It draws the others, holds the robot on the
   grid until the server's clock says go, counts gates and gears, and works out who is ahead. Loaded when a room is entered. */
import { createMates } from './mates.js';
import { TICK, clamp, mix, wrap } from './play-drive.js';
import { COURSES } from './play-data.js';
import { gateSet, archFeet, gearSet } from './play-things.js';
import * as map from './map.js';
import { grid, PHRASES, GEARS_OUT, HUNT, standing } from '../live/rules.js';

/* k: what play.js lends: { say, dust, limbs, seat, clear, arches, setFeet, out, small, calm, view } */
export function attach(G, live, k) {
  const { say } = k, B = G.body, S = live.state, offs = [], you = () => S.room?.you, me = () => S.room?.players.find((p) => p.id === you());
  const mates = createMates({ scene: G.scene, camera: G.camera, small: k.small, calm: k.calm, me: G.now, puff: k.dust.puff, limbs: k.limbs, view: k.view });
  const L = { live, mates, race: null, hunt: null, done: null }; let ticks = 0, table = [], order = '';
  const nameOf = (id) => S.room?.players.find((p) => p.id === id) || null, others = () => (S.room?.players || []).filter((p) => p.id !== you());

  /* ---------- on and off ---------- */
  function clearAway() { G.leave(); if (G.talk) { G.crew?.bye(G.talk); G.talk = null; } if (G.near) { G.near = null; say('near', null); } G.crew?.hide(true); k.out(true); }
  function tidy() {
    const R = L.race, H = L.hunt; if (!R && !H) return; L.race = L.hunt = null; B.held = false; if (R) { G.scene.remove(R.set.group); R.set.dispose(); k.setFeet(null); } if (H) { G.scene.remove(H.set.group); H.set.list[0].m.geometry.dispose(); H.set.list[0].m.material.dispose(); }
    G.crew?.hide(false); k.out(false); order = '';
  }
  /* everybody stands on the grid before the first positions arrive */
  const line = (go, course) => { if (go.back || go.late) return; mates.clear(); mates.push(live.now() - 200, others().filter((p) => go.grid?.[p.id] != null).map((p) => { const g = grid(course, go.grid[p.id]); return [p.id, g.x, 0, g.z, g.ry, 0, 16]; })); };
  /* a slot of the grid is taken as it is unless something stands there */
  const seat = (p) => { const [x, z] = k.free(p.x, p.z) ? [p.x, p.z] : k.clear(p.x, p.z); k.seat(x, z, p.ry); };
  const slot = (go) => (go.grid && go.grid[you()] != null ? go.grid[you()] : Math.max(0, S.room.players.findIndex((p) => p.id === you())));

  function onGo(go) {
    const now = live.now(), mode = go.mode || S.room?.opts?.mode, old = L.race || L.hunt; if (mode === 'drive') { if (!go.back && L.done !== go.at) { L.done = go.at; if (G.mode === 'intro' && G.rolling) G.mode = 'drive'; say('livego', { mode, course: null, at: go.at }); G.leave(); line(go, null); seat(grid(null, slot(go))); } return; }
    if (old && old.at === go.at) { if (L.race) catchUp(go); return; } /* the same game again, after the line was lost */
    tidy(); if (G.mode === 'intro') G.mode = 'drive'; const late = now - go.at;
    if (mode === 'race') {
      const c = COURSES.find((q) => q.id === (go.course ?? S.room.opts.course)); if (!c) return; clearAway(); const set = gateSet(c), i = slot(go);
      L.race = { course: c, set, i: 1, of: c.gates.length - 1, count: S.room.players.length, state: 'count', at: go.at, ms: null, place: null, told: false, n: S.room.players.length, splits: [], gates: {}, fin: {}, slot: i, best: null, order: [], said: Math.min(4, Math.ceil(-late / 1000) + 0) }; G.scene.add(set.group); k.setFeet(c);
      line(go, c.id); say('livego', { mode, course: c, at: go.at }); catchUp(go); const R = L.race; if (R.i > 1) { const g = c.gates[Math.min(R.i, R.of + 1) - 1]; k.seat(g.x, g.z, g.ry); } else seat(grid(c.id, i));
    } else {
      clearAway(); const set = gearSet([...Array(GEARS_OUT * 2)].map((_, id) => ({ id: -1 - id, x: 0, z: 0 }))); for (const g of set.list) g.got = true; G.scene.add(set.group);
      L.hunt = { set, state: 'count', at: go.at, until: go.until ?? go.at + HUNT, left: HUNT, score: {}, mine: 0, said: Math.min(4, Math.ceil(-late / 1000)), tries: new Map() }; line(go, null); say('livego', { mode, course: null, at: go.at }); seat(grid(null, slot(go))); onGears({ list: S.gears, score: S.room.score });
    }
    const X = L.race || L.hunt; B.held = X.state === 'count' && late < 0; B.boost = 1; if (late >= 0 && X.state === 'count') { X.state = 'run'; X.said = 0; }
  }
  const next = (lost) => { const R = L.race; say('livenext', { n: Math.min(R.i, R.of), of: R.of, lost: !!lost }); };
  function catchUp(go) {
    const R = L.race, was = R.i - 1, i = go.gates?.[you()] || 0; for (const id in go.gates || {}) R.gates[id] = go.gates[id]; for (const f of go.fin || []) R.fin[f.id] = f; const f = R.fin[you()]; if (f) { if (R.ms == null || !R.told) finished(f); return; }
    /* gates passed while the line was down are told now, in order; the server is ahead only after the page was loaded again */
    if (was > i) { R.gates[you()] = was; R.asked = live.now(); live.pos(B, true); for (let q = i + 1; q <= was; q++) live.gate(q, R.splits[q - 1]); } else if (i > was) { R.i = Math.min(i + 1, R.of); R.set.next(R.i); next(); }
  }
  function finished(f) { const R = L.race; if (R.told) return; R.told = true; R.state = 'finished'; R.ms = f.ms; R.place = f.place; R.i = R.of + 1; B.held = false; say('livefinish', { ms: f.ms, place: f.place, of: R.n, course: R.course }); }

  /* ---------- every tick; ms: the server's clock at that very moment ---------- */
  L.tick = (px, pz, ms) => {
    const X = L.race || L.hunt; ticks++; if (!X) return;
    if (X.state === 'count') { const n = Math.ceil((X.at - ms) / 1000); if (n < X.said && n > 0) { X.said = n; if (n <= 3) say('count', n); } if (ms < X.at) { B.held = true; return; } X.state = 'run'; B.held = false; if (ms - X.at < 1500) say('count', 0); }
    if (L.race) { if (X.state === 'run') gate(px, pz, ms); if (ticks % 12 === 0) { places(); again(ms); } } else hunt(ms);
  };
  function gate(px, pz, ms) {
    const R = L.race, g = R.course.gates[R.i]; if (!g) return; const fx = Math.sin(g.ry), fz = Math.cos(g.ry), a = (px - g.x) * fx + (pz - g.z) * fz, b = (B.x - g.x) * fx + (B.z - g.z) * fz; if (a * b > 0 && Math.abs(b) > 0.001) return;
    const q = a === b ? 0 : a / (a - b), X = mix(px, B.x, q), Z = mix(pz, B.z, q); if (Math.abs((X - g.x) * fz - (Z - g.z) * fx) > R.course.half + 0.4) return;
    const t = Math.max(0, Math.round(ms - (1 - q) * TICK * 1000 - R.at)), last = R.i === R.of; R.splits[R.i - 1] = t; live.pos(B, true); live.gate(R.i, t); R.asked = ms; R.gates[you()] = R.i; const n = R.i++; B.fill(0.25); say('livegate', { n, of: R.of, ms: t, last }); if (!last) R.set.next(R.i); else { R.state = 'finished'; R.ms = t; R.set.next(R.i); } places();
  }
  /* a gate that the server has not confirmed after a while is told once more, with those behind it */
  function again(ms) { const R = L.race, had = S.go?.gates?.[you()] || 0; if (R.told || S.link !== 'on' || R.i - 1 <= had || ms - R.asked < 4000) return; R.asked = ms; for (let q = had + 1; q < R.i; q++) if (R.splits[q - 1] != null) live.gate(q, R.splits[q - 1]); }
  /* the server did not take that gate: back to the last one it knows */
  function onNo(m) { const R = L.race; if (m.for === 'gate' && R && !R.fin[you()] && m.why !== 'bad') { const i = Number.isInteger(m.next) ? m.next - 1 : S.go?.gates?.[you()] || 0; R.gates[you()] = i; R.i = i + 1; R.state = 'run'; R.ms = null; R.set.next(R.i); next(true); } if (m.for === 'gear' && L.hunt) L.hunt.tries.clear(); }
  function places() {
    const R = L.race; if (!R || !S.room) return; const list = S.room.players.filter((p) => p.in !== false).map((p) => { const mine = p.id === you(), q = mine ? B : mates.latest(p.id), s = q || R.course.gates[0], f = R.fin[p.id]; return { id: p.id, i: R.gates[p.id] || 0, ms: null, fin: f ? f.ms : mine && R.state === 'finished' ? R.ms : null, x: s.x, z: s.z }; });
    R.n = list.length; R.order = standing(R.course.id, list); const at = R.order.indexOf(you()) + 1, key = R.order.join(); if (!R.fin[you()]) R.place = at; if (key !== order) { order = key; say('liveplace', { place: at, of: R.n, order: R.order }); }
  }

  /* ---------- the gear hunt: the server owns the gears, the page only says "I am here" ---------- */
  function putGear(g) { const H = L.hunt; if (!g || H.set.list.some((q) => q.id === g.id && !q.got)) return; const q = H.set.list.find((v) => v.got && v.fly <= 0) || H.set.list.find((v) => v.got); if (!q) return; const y = map.heightAt(g.x, g.z) + 1.15; Object.assign(q, { id: g.id, x: g.x, z: g.z, got: false, fly: 0 }); q.m.position.set(g.x, y, g.z); q.m.userData.y = y; }
  function onGears(m) { const H = L.hunt; if (!H) return; for (const q of H.set.list) if (!q.got && !(m.list || []).some((g) => g.id === q.id)) { q.got = true; q.m.visible = false; } for (const g of m.list || []) putGear(g); score(m.score); }
  const score = (s) => { const H = L.hunt; if (s) H.score = { ...s }; H.mine = H.score[you()] || 0; };
  function onTook(m) {
    const H = L.hunt; if (!H) return; const q = H.set.list.find((g) => g.id === m.gear && !g.got); if (q) { q.got = true; if (Math.hypot(q.x - B.x, q.z - B.z) < 200) q.fly = 1; } H.tries.delete(m.gear); putGear(m.next); if (m.score) score(m.score); else { H.score[m.id] = (H.score[m.id] || 0) + 1; score(); } const p = nameOf(m.id); say('livegear', { id: m.id, mine: m.id === you(), name: p?.name, bot: !!p?.bot, score: H.score });
  }
  function hunt(ms) {
    const H = L.hunt; H.left = Math.max(0, H.until - ms); if (!H.left) return;
    for (const g of H.set.list) { if (g.got || Math.abs(g.x - B.x) > 2.3 || Math.abs(g.z - B.z) > 2.3 || Math.abs(g.m.userData.y - 1.1 - B.y) > 2.6 || Math.hypot(g.x - B.x, g.z - B.z) > 2.2 || ms - (H.tries.get(g.id) || -1e9) < 700) continue; H.tries.set(g.id, ms); live.pos(B, true); live.gear(g.id); }
  }

  /* ---------- every frame ---------- */
  L.frame = (dt, t) => { mates.plates = G.mode !== 'photo'; mates.update(dt, live.now()); if (L.race) L.race.set.update(t); if (L.hunt) L.hunt.set.update(t, dt, G.now.x, G.now.z); };
  L.send = () => { if (S.room) live.pos(B); };
  L.busy = () => !!(L.race || L.hunt);
  L.lastGate = () => { const R = L.race; if (!R || R.state !== 'run') return; if (R.i < 2) return seat(grid(R.course.id, R.slot)); const g = R.course.gates[R.i - 1]; k.seat(g.x, g.z, g.ry); };
  const nearest = () => { let b = null, d = 1e9; for (const g of L.hunt.set.list) { if (g.got) continue; const q = Math.hypot(g.x - G.now.x, g.z - G.now.z); if (q < d) { d = q; b = g; } } return b; };
  L.toGate = () => { const R = L.race, g = R ? R.course.gates[R.i] : L.hunt ? nearest() : null; return g ? { d: Math.hypot(g.x - G.now.x, g.z - G.now.z), a: wrap(G.chase.yaw - Math.atan2(g.x - G.now.x, g.z - G.now.z)) } : null; };
  /* null: the usual marks of the island with the others on top */
  L.marks = () => { const out = []; if (L.race) { const g = L.race.course.gates; for (let i = L.race.i; i < g.length; i++) out.push({ x: g[i].x, z: g[i].z, kind: i === L.race.i ? 'next' : 'gate' }); out.reverse(); } else if (L.hunt) { const n = nearest(); for (const g of L.hunt.set.list) if (!g.got) out.push({ x: g.x, z: g.z, kind: g === n ? 'next' : 'gear' }); } else return null; mates.marks(out); return out; };
  L.honk = () => live.honk(); L.wave = () => live.wave();
  L.info = () => { const R = L.race, H = L.hunt; return { room: S.room && { code: S.room.code, practice: S.room.practice, state: S.room.state, mode: S.room.opts?.mode, you: you(), players: S.room.players.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot, on: p.on })) }, link: S.link, now: live.now(), held: B.held, race: R && { course: R.course.id, i: R.i, of: R.of, state: R.state, place: R.place, n: R.n, ms: R.ms, at: R.at, order: [...R.order], gates: { ...R.gates }, splits: [...R.splits] }, hunt: H && { state: H.state, left: H.left, mine: H.mine, score: { ...H.score }, gears: H.set.list.filter((g) => !g.got).map(({ id, x, z }) => ({ id, x, z })) }, mates: mates.list.map((m) => ({ id: m.id, name: m.name, x: m.x, y: m.y, z: m.z, ry: m.ry, v: m.v, d: m.d, seen: m.seen, air: !!m.air, boost: !!m.boost, wave: m.wave, alpha: m.alpha, box: m.alpha > 0.02 ? m.box : null })) }; };

  /* ---------- what the room says ---------- */
  const heard = (name, f) => offs.push(live.on(name, (m) => { if (!L.dead) f(m); }));
  heard('room', (r) => { mates.set(others()); mates.hide(r.state === 'wait'); const gone = me()?.in === false && (r.state === 'run' || r.state === 'count'); /* the place was given up while the line was down */ if ((r.state === 'wait' || gone) && L.busy()) { tidy(); say('liveend', { table: null, mode: r.opts?.mode }); } });
  heard('go', onGo); heard('states', (m) => mates.push(m.at, m.list)); heard('gears', onGears); heard('took', onTook); heard('no', onNo);
  heard('gate', (m) => { const R = L.race; if (R) { R.gates[m.id] = m.id === you() ? Math.max(R.gates[m.id] || 0, m.i) : m.i; places(); } });
  heard('fin', (m) => { const R = L.race; if (!R) return; R.fin[m.id] = m; R.gates[m.id] = R.of; if (m.id === you()) finished(m); places(); });
  heard('end', (m) => { const mode = S.room?.opts?.mode; tidy(); say('liveend', { table: m.table, mode }); });
  heard('say', (m) => { const text = PHRASES[m.n]; if (!text) return; mates.bubble(m.id === you() ? null : m.id, text); say('livesay', { id: m.id, n: m.n, text, player: nameOf(m.id), seen: m.id === you() || mates.shown(m.id) }); });
  heard('fx', (m) => { if (m.id === you()) return; const q = m.k === 'horn' ? mates.honk(m.id) : mates.wave(m.id); say('livefx', { id: m.id, k: m.k, player: nameOf(m.id), d: q?.seen ? Math.hypot(q.x - G.now.x, q.z - G.now.z) : 999 }); });
  heard('left', () => G.unlive());
  mates.set(others()); mates.hide(S.room.state === 'wait'); if (S.go) onGo(S.go);
  L.dispose = () => { L.dead = true; for (const f of offs) f(); tidy(); mates.dispose(); };
  return L;
}
