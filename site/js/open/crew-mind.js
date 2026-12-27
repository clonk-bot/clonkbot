/* How the locals get about and what they do next. Plain numbers and no three.js, so a whole day can be tested in a moment.
   A local stands at (x, y, z), looks along (sin ry, cos ry) and is always in one mode:
   work   it goes from job to job          road   it drives a lap of its road          talk   it stands and faces the driver
   lead   it shows the way                 race   it sprints                           park   it watches a time trial from the side */
import * as map from './map.js';
import { deckAt, DRIVES, clamp, mix, wrap } from './play-drive.js';
import { wheels } from '../robot.js';
export const BODY = 0.55, SIGHT = 200, FULL = 1.9; /* radius, how far a local is awake, height */
const YOU = 0.62, TAU = Math.PI * 2;
/* how each drive moves at work: turning speed, pushing off, braking */
const MOVE = { wheels: { yaw: 1.5, acc: 1.8, stop: 3.2, spot: 0.25 }, treads: { yaw: 1.2, acc: 1.6, stop: 3.4, spot: 0 }, legs: { yaw: 2.3, acc: 2.2, stop: 4, spot: 0 }, hover: { yaw: 1.7, acc: 1.4, stop: 2, spot: 0.1 } };

/* ---------- the ground under them ---------- */
export function createGround(solids) {
  const ground = (x, z) => { const h = map.heightAt(x, z), n = (h * 2 + map.heightAt(x + 0.4, z) + map.heightAt(x - 0.4, z) + map.heightAt(x, z + 0.4) + map.heightAt(x, z - 0.4)) / 6; return Math.max(n, h - 0.02, deckAt(x, z)); };
  const dry = (x, z) => deckAt(x, z) > -90 || map.depthAt(x, z) < -0.22;
  function free(x, z, r = 0.7) {
    const deck = deckAt(x, z) > -90; if (!deck && map.depthAt(x, z) > -0.22) return false;
    const m = (deck ? 0.52 : 0.75) - (r < 0.5 ? 0.15 : 0); /* a jetty is narrow: the lane on it must be wider than one cell of the search below; and a step may come closer to the edge than a plan, or it would stick there */ if ((deck || map.depthAt(x, z) > -0.4) && !(dry(x + m, z) && dry(x - m, z) && dry(x, z + m) && dry(x, z - m))) return false;
    if (!deck && map.slopeAt(x, z) > 0.7) return false; const y = ground(x, z) + 0.35; for (const s of solids(x, z, r)) if ((s.top ?? 99) > y) { const dx = s.x - x, dz = s.z - z, d = s.r + r; if (dx * dx + dz * dz < d * d) return false; } return true;
  }
  const line = (ax, az, bx, bz, r) => { const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 0.4)); for (let i = 1; i <= n; i++) if (!free(ax + (bx - ax) * i / n, az + (bz - az) * i / n, r)) return false; return true; };
  /* the nearest clear place to a wish */
  function near(x, z, r = 0.75, ok = null, far = 14) { for (let i = 0; ; i++) { const d = Math.sqrt(i) * 0.42; if (d > far) return null; const a = i * 2.39996, X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; if (free(X, Z, r) && (!ok || ok(X, Z))) return [X, Z]; } }
  /* the way from a to b round everything that stands there, as few straight pieces; null when there is none.
     shun: discs to keep out of; wide: metres it may wander off to the side */
  function way(ax, az, bx, bz, { shun = null, wide = 14, r = 0.72, most = 60000 } = {}) {
    const C = 0.9, x0 = Math.min(ax, bx) - wide, z0 = Math.min(az, bz) - wide, W = Math.ceil((Math.abs(ax - bx) + wide * 2) / C) + 1, H = Math.ceil((Math.abs(az - bz) + wide * 2) / C) + 1; if (W * H > 400000) return null;
    const off = (x, z) => shun && shun.some((s) => Math.hypot(s.x - x, s.z - z) < s.r), ok = (k) => { if (!seen[k]) { const x = x0 + (k % W) * C, z = z0 + ((k / W) | 0) * C; seen[k] = free(x, z, r) && !off(x, z) ? 1 : 2; } return seen[k] === 1; }, at = (x, z) => clamp(Math.round((z - z0) / C), 0, H - 1) * W + clamp(Math.round((x - x0) / C), 0, W - 1);
    const seen = new Uint8Array(W * H), cost = new Float32Array(W * H).fill(1e9), from = new Int32Array(W * H).fill(-1), heap = [], pri = []; const a = at(ax, az), b = at(bx, bz), bi = b % W, bj = (b / W) | 0; seen[a] = seen[b] = 1;
    const push = (k, p) => { let i = heap.length; heap.push(k); pri.push(p); while (i) { const q = (i - 1) >> 1; if (pri[q] <= p) break; heap[i] = heap[q]; pri[i] = pri[q]; i = q; } heap[i] = k; pri[i] = p; };
    const pop = () => { const k = heap[0], n = heap.length - 1, K = heap.pop(), P = pri.pop(); if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && pri[c + 1] < pri[c]) c++; if (pri[c] >= P) break; heap[i] = heap[c]; pri[i] = pri[c]; i = c; } heap[i] = K; pri[i] = P; } return k; };
    const guess = (k) => { const i = Math.abs((k % W) - bi), j = Math.abs(((k / W) | 0) - bj); return Math.max(i, j) + 0.414 * Math.min(i, j); }; cost[a] = 0; push(a, guess(a)); let n = 0, hit = false; const shut = new Uint8Array(W * H);
    while (heap.length && n++ < most) { const k = pop(); if (k === b) { hit = true; break; } if (shut[k]) continue; shut[k] = 1; const i = k % W, j = (k / W) | 0; for (let q = 0; q < 8; q++) { const u = [1, -1, 0, 0, 1, 1, -1, -1][q], v = [0, 0, 1, -1, 1, -1, 1, -1][q], I = i + u, J = j + v; if (I < 0 || J < 0 || I >= W || J >= H) continue; const m = J * W + I; if (shut[m] || !ok(m)) continue; if (u && v && !(ok(j * W + I) && ok(J * W + i))) continue; const c = cost[k] + (u && v ? 1.414 : 1); if (c < cost[m]) { cost[m] = c; from[m] = k; push(m, c + guess(m)); } } }
    if (!hit) return null; const P = []; for (let k = b; k !== -1; k = from[k]) P.push([x0 + (k % W) * C, z0 + ((k / W) | 0) * C]); P.reverse(); if (P.length < 2) P.push(0); P[0] = [ax, az]; P[P.length - 1] = [bx, bz];
    const straight = (p, q) => line(p[0], p[1], q[0], q[1], r - 0.04) && !(shun && shun.some((s) => { const dx = q[0] - p[0], dz = q[1] - p[1], l = dx * dx + dz * dz || 1, t = clamp(((s.x - p[0]) * dx + (s.z - p[1]) * dz) / l, 0, 1); return Math.hypot(p[0] + dx * t - s.x, p[1] + dz * t - s.z) < s.r; }));
    const out = [P[0]]; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 40); while (j > i + 1 && !straight(P[i], P[j])) j--; out.push(P[j]); i = j; } return out;
  }
  return { ground, free, line, near, way };
}

/* ---------- laps: a road driven on the right, there and back again ---------- */
export function createLap(ids, way, lane = null) {
  const roads = [ids].flat().map((id) => map.ROADS.find((r) => r.id === id)), closed = roads[0].closed; let mid = []; roads.forEach((r, i) => { const p = i ? r.points.slice(1) : r.points; mid.push(...p.map((q) => ({ x: q[0], z: q[1], half: r.width / 2 }))); }); if (way < 0) mid.reverse(); if (!closed) mid = mid.slice(3, -3);
  const n = mid.length, side = (i, s) => { const a = mid[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = mid[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, o = (lane ?? mid[i].half * 0.47) * s; return { x: mid[i].x - (b.z - a.z) / l * o, z: mid[i].z + (b.x - a.x) / l * o }; };
  const P = []; for (let i = 0; i < n; i++) P.push(side(i, 1)); if (!closed) { const turn = (c, a, b) => { const a0 = Math.atan2(a.x - c.x, a.z - c.z), r = Math.hypot(a.x - c.x, a.z - c.z); for (let k = 1; k < 7; k++) { const t = a0 + Math.PI * k / 7; P.push({ x: c.x + Math.sin(t) * r, z: c.z + Math.cos(t) * r }); } }; turn(mid[n - 1], side(n - 1, 1)); for (let i = n - 1; i >= 0; i--) P.push(side(i, -1)); turn(mid[0], side(0, -1)); }
  const m = P.length, S = new Float32Array(m + 1), X = new Float32Array(m + 1), Z = new Float32Array(m + 1); for (let i = 0; i <= m; i++) { X[i] = P[i % m].x; Z[i] = P[i % m].z; if (i) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]); } const total = S[m], o = { x: 0, z: 0, ry: 0 };
  const seat = (s) => { s = ((s % total) + total) % total; let lo = 0, hi = m; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (S[k] <= s) lo = k; else hi = k; } return lo; };
  const at = (s, right = 0) => { s = ((s % total) + total) % total; const i = seat(s), l = S[i + 1] - S[i] || 1, t = (s - S[i]) / l, dx = (X[i + 1] - X[i]) / l, dz = (Z[i + 1] - Z[i]) / l; o.x = X[i] + (X[i + 1] - X[i]) * t - dz * right; o.z = Z[i] + (Z[i + 1] - Z[i]) * t + dx * right; o.ry = Math.atan2(dx, dz); return o; };
  const closest = (x, z) => { let b = 1e9, s = 0; for (let i = 0; i < m; i++) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < b) { b = d; s = S[i]; } } return s; };
  const bend = new Float32Array(m); for (let i = 0; i < m; i++) { const a = at(S[i] - 3).ry, b = at(S[i] + 3).ry; bend[i] = Math.abs(wrap(b - a)) / 6; } /* how sharp, per metre */
  return { total, at, closest, bend: (s) => bend[seat(s)], closed };
}

/* ---------- the locals ---------- */
export function createMinds({ defs, solids: land, spots = [], me, keep = [], calm = false, hear = () => {} }) {
  /* the piles of crates are solid for them as well */
  const heaps = [], solids = (x, z, r) => { const a = land(x, z, r); let out = a; for (const p of heaps) if (Math.abs(p.x - x) < r + 1 && Math.abs(p.z - z) < r + 1) { if (out === a) out = [...a]; out.push(p); } return out; };
  const G = createGround(solids), list = [], spot = (id) => spots.find((s) => s.id === id), W = { list, ground: G, still: false, everywhere: false, race: null, time: 0 }; let seed = 77; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const clearOf = (x, z) => !keep.some((k) => Math.hypot(k.x - x, k.z - z) < k.r);
  const laps = new Map(), lap = (ring) => { const k = String(ring); if (!laps.has(k)) laps.set(k, createLap(ring[0], ring[1] || 1)); return laps.get(k); };

  for (const def of defs) {
    const kind = wheels(def.recipe.drive), L = { id: def.id, def, recipe: def.recipe, kind, M: MOVE[kind], x: 0, y: 0, z: 0, ry: 0, v: 0, yr: 0, dist: 0, spin: 0, mode: def.ring ? 'road' : 'work', far: false, d: 1e9, step: 0, t: 0, phase: 0, act: 'look', actT: 0, busy: 0, path: null, pi: 0, goal: null, jam: 0, lost: 0, shunt: 0, s: 0, right: 0, wantRight: 0, stopT: 0, rest: 25 + list.length * 7 % 40, talk: 0, wave: 0, greet: 0, heed: 0, gaze: 0, lean: 0, leanX: 0, leanZ: 0, px: 0, pz: 0, bumpT: 0, said: list.length, crates: null, hold: -1, aim: null, trailT: 0, moved: 0, tale: 0, pay: true };
    if (def.ring) { L.lap = lap(def.ring); L.s = def.start * L.lap.total; const p = L.lap.at(L.s); L.x = p.x; L.z = p.z; L.ry = p.ry; }
    else {
      const a = typeof def.at === 'string' ? spot(def.at) : { x: def.at[0], z: def.at[1] }, p = G.near(a?.x ?? 0, a?.z ?? 0, 0.7, clearOf) || [a?.x ?? 0, a?.z ?? 0]; L.x = p[0]; L.z = p[1]; L.ry = a?.ry ?? 0; L.home = p;
      if (def.crates) { const { a: A, b: B, log } = def.crates, pile = ([x, z, ry]) => { const p = G.near(x, z, 1.3, clearOf) || [x, z], c = Math.cos(ry), s = Math.sin(ry), at = (u, h) => ({ x: p[0] + c * u, z: p[1] - s * u, y: G.ground(p[0] + c * u, p[1] - s * u) + h, ry }); const o = { x: p[0], z: p[1], ry, slot: log ? [at(-0.2, 0.14), at(0.2, 0.14), at(0, 0.42)] : [at(-0.36, 0.3), at(0.36, 0.3), at(0, 0.9)] }; const q = [1, -1].map((e) => [p[0] + s * 1.35 * e, p[1] + c * 1.35 * e]).find((q) => G.free(q[0], q[1], 0.6)) || G.near(p[0], p[1], 0.6, (X, Z) => Math.hypot(X - p[0], Z - p[1]) > 1.25) || p; o.stand = q; return o; };
        L.piles = [pile(A), pile(B)]; for (const p of L.piles) { p.y = G.ground(p.x, p.z); heaps.push({ x: p.x, z: p.z, r: 0.62, top: p.y + 1 }); } L.crates = L.piles[0].slot.map((q, i) => ({ pile: 0, slot: i, ...q, ry: q.ry + (log ? 0 : (i - 1) * 0.09) })); L.to = 1; L.stage = 0; L.x = L.piles[0].stand[0]; L.z = L.piles[0].stand[1]; }
      if (def.shore) { L.loop = []; for (let i = 0; i < 26; i++) { const a = 1.45 - i / 26 * TAU, X = map.LAKE.x, Z = map.LAKE.z; let q = null; for (let r = 50; r < 150; r += 1) { const x = X + Math.cos(a) * r, z = Z + Math.sin(a) * r; if (map.heightAt(x, z) > map.LAKE.level + 0.75 && G.free(x, z, 0.8)) { q = [x, z]; break; } } if (q) L.loop.push({ go: q, ...(i % 4 === 2 ? { do: 'look', t: 7, face: [X, Z] } : {}) }); } L.x = L.loop[0].go[0]; L.z = L.loop[0].go[1]; L.steps = L.loop; }
      else if (def.sweep) L.steps = def.sweep.map((go, i) => ({ go, sweep: true, ...(i % 2 ? { do: 'look', t: 4 } : {}) }));
      else L.steps = (def.steps || []).map((q) => { const p = q.spot && spot(q.spot); return p ? { ...q, go: [p.x, p.z], ry: p.ry } : q; }).filter((q) => q.go || q.do && !q.spot);
      for (const q of L.steps) if (q.go ||= q.do === 'chat' && L.home /* pushed away, it comes back to its friend */) { q.go = G.near(q.go[0], q.go[1], 0.7, clearOf) || q.go; if (Array.isArray(q.face)) q.ry = Math.atan2(q.face[0] - q.go[0], q.face[1] - q.go[1]); } else if (Array.isArray(q.face)) q.ry = Math.atan2(q.face[0] - L.x, q.face[1] - L.z);
    }
    L.y = G.ground(L.x, L.z); list.push(L);
  }
  const by = (id) => list.find((l) => l.id === id);
  for (const L of list) if (L.def.with) L.pal = by(L.def.with);

  /* ---------- moving ---------- */
  function brake(L, dt) { L.v = Math.max(0, L.v - L.M.stop * dt); L.yr *= Math.exp(-8 * dt); go(L, dt); }
  /* one push along its heading; it never enters anything solid or wet */
  function go(L, dt) {
    L.ry = wrap(L.ry + L.yr * dt); L.spin += L.yr * dt; let nx = L.x + Math.sin(L.ry) * L.v * dt + L.px * dt, nz = L.z + Math.cos(L.ry) * L.v * dt + L.pz * dt; const k = Math.exp(-5 * dt); L.px *= k; L.pz *= k; if (Math.abs(L.px) + Math.abs(L.pz) < 0.02) L.px = L.pz = 0;
    if (nx === L.x && nz === L.z) return; if (!G.free(nx, nz, 0.42)) { for (const s of solids(nx, nz, 0.45)) { if ((s.top ?? 99) < L.y + 0.35) continue; const dx = nx - s.x, dz = nz - s.z, d = Math.hypot(dx, dz) || 0.01, g = s.r + 0.45 - d; if (g > 0) { nx += dx / d * g; nz += dz / d * g; } } if (!G.free(nx, nz, 0.4)) { L.px = L.pz = 0; if (G.free(L.x, L.z, 0.4)) { L.jam += dt * 2; /* along the edge of the water or a deck, if not into it */ if (nx !== L.x && G.free(nx, L.z, 0.4)) nz = L.z; else if (nz !== L.z && G.free(L.x, nz, 0.4)) nx = L.x; else { L.v *= 0.5; return; } L.v = Math.max(Math.min(L.v, 0.5), L.v * 0.9); } } }
    const m = Math.hypot(nx - L.x, nz - L.z); L.dist += m * (L.v > 0.01 ? 1 : 0); L.moved += m; L.x = nx; L.z = nz;
  }
  /* what is in the way: how fast it may go, and which way to lean out */
  const see = { v: 0, turn: 0, who: null };
  function ahead(L, want, road) {
    see.v = want; see.turn = 0; see.who = null; const s = Math.sin(L.ry), c = Math.cos(L.ry), look = 1.3 + L.v * (road ? 1.5 : 1.1) + L.v * L.v * 0.09;
    for (let i = -1; i < list.length; i++) { const o = i < 0 ? me : list[i]; if (o === L || o.far && i >= 0) continue; const dx = o.x - L.x, dz = o.z - L.z; if (dx > look + 2 || dx < -look - 2 || dz > look + 2 || dz < -look - 2 || Math.abs(o.y - L.y) > 2) continue; const f = dx * s + dz * c, r = dz * s - dx * c, R = BODY + (i < 0 ? YOU : BODY) + 0.35; if (f < 0.1 || f > look + R || Math.abs(r) > R) continue;
      const theirs = i < 0 ? me.vx * s + me.vz * c : o.v * Math.cos(o.ry - L.ry), gap = Math.max(0, f - R - 0.15), v = Math.max(0, theirs) + Math.sqrt(2 * (road ? 3.4 : 1.6) * gap) * 0.8; if (v < see.v) { see.v = v; see.who = o; } if (f < look) see.turn += (r > 0 ? 1 : -1) * (1 - Math.abs(r) / R) * 0.9; }
    return see;
  }
  /* bodies do not overlap: a local makes room, slowly */
  function apart(L, dt) { for (let i = -1; i < list.length; i++) { const o = i < 0 ? me : list[i]; if (o === L || Math.abs(o.y - L.y) > 1.6) continue; const dx = L.x - o.x, dz = L.z - o.z, R = BODY + (i < 0 ? YOU : BODY) + 0.06; if (dx > R || dx < -R || dz > R || dz < -R) continue; const d = Math.hypot(dx, dz) || 0.01, g = R - d; if (g <= 0) continue; const k = Math.min(g, 2.4 * dt), X = L.x + dx / d * k, Z = L.z + dz / d * k; if (G.free(X, Z, 0.42)) { L.x = X; L.z = Z; } else L.jam += dt; } }
  function steer(L, tx, tz, want, dt, road = false, room = 1e9) {
    let to = Math.atan2(tx - L.x, tz - L.z); const q = ahead(L, want, road); if (!road || L.v < 3) to += clamp(q.turn, -0.8, 0.8); const d = wrap(to - L.ry), M = L.M, rate = road ? 2.4 : M.yaw * (want > 2.5 ? 1.5 : 1);
    let v = Math.min(q.v, Math.sqrt(2 * M.stop * 0.7 * Math.max(0, room)) + 0.12) * (road ? clamp(1.3 - Math.abs(d) * 0.8, 0.3, 1) : clamp(1.15 - Math.abs(d) * 1.05, M.spot, 1)); const y = clamp(d * (road ? 2.6 : 3), -rate, rate); L.yr += (y - L.yr) * (1 - Math.exp(-(road ? 7 : 6) * dt));
    const acc = M.acc * (want > 4 ? 2.2 : 1); L.v += clamp(v - L.v, -(road ? 6.5 : M.stop) * dt, acc * dt); go(L, dt); if (q.who) L.who = q.who; if (q.who && L.v < 0.3 && want > 0.3) L.jam += dt; else L.jam = Math.max(0, L.jam - dt * 0.5); return d;
  }
  const lost = (L) => { L.path = null; L.lost++; };
  /* along the way to a point; true when it is there */
  function travel(L, goal, want, dt, near = 0.35) {
    const D = Math.hypot(goal[0] - L.x, goal[1] - L.z); if (D < near) { L.path = null; L.jam = 0; return true; }
    if (!L.path || L.goal !== goal) { L.goal = goal; const big = D > 60; L.path = D < 14 && !L.shun && G.line(L.x, L.z, goal[0], goal[1], 0.62) ? [[L.x, L.z], goal] : G.way(L.x, L.z, goal[0], goal[1], { shun: L.shun, wide: big ? 40 : 16, most: 120000 }) || (L.shun ? G.way(L.x, L.z, goal[0], goal[1], { wide: 30 }) : null); L.shun = null; L.pi = 1; L.waited = 0; if (!L.path) { L.path = null; L.none = (L.none || 0) + 1; return L.none > 2 ? (L.none = 0, 'none') : false; } L.none = 0; }
    /* waiting in vain behind somebody: another way round */
    if (L.jam > 1.6) { L.jam = 0; if (L.moved - (L.stuckAt ?? -9) < 0.3) L.lost++; L.stuckAt = L.moved; const o = L.who || me; if (L.mode === 'work' && Math.hypot(o.x - goal[0], o.z - goal[1]) < 1.9 && !L.crates) return 'none'; L.shun = [{ x: o.x, z: o.z, r: BODY + YOU + 0.4 }]; L.path = null; brake(L, dt); return false; }
    const P = L.path; while (L.pi < P.length - 1 && (Math.hypot(P[L.pi][0] - L.x, P[L.pi][1] - L.z) < 0.55 + L.v * 0.12)) L.pi++; let rest = Math.hypot(P[L.pi][0] - L.x, P[L.pi][1] - L.z); const next = rest; for (let i = L.pi; i < P.length - 1; i++) rest += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
    /* it turns in before the corner, and slows down for it */
    let tx = P[L.pi][0], tz = P[L.pi][1], w = want; if (L.pi < P.length - 1) { const a = Math.atan2(tx - L.x, tz - L.z), b = Math.atan2(P[L.pi + 1][0] - tx, P[L.pi + 1][1] - tz), k = Math.abs(wrap(b - a)); w = Math.min(w, Math.sqrt((want * clamp(1.15 - k * 0.55, 0.25, 1)) ** 2 + 2 * L.M.stop * 0.5 * next)); }
    const d = steer(L, tx, tz, w, dt, false, rest); L.waited = (L.waited || 0) + dt; const was = L.mark || 0; if (L.waited > 6) { if (L.moved - was < 0.8) lost(L); L.mark = L.moved; L.waited = 0; } return false;
  }
  /* turns on the spot; true when it faces that way */
  function face(L, ry, dt, near = 0.06) { const d = wrap(ry - L.ry), r = L.M.yaw * 0.9; L.v = Math.max(0, L.v - L.M.stop * dt); L.yr += (clamp(d * 3, -r, r) * (Math.abs(d) < near ? 0 : 1) - L.yr) * (1 - Math.exp(-9 * dt)); if (Math.abs(L.yr) < 0.03 && Math.abs(d) < near) L.yr = 0; go(L, dt); return Math.abs(d) < near * 2; }
  const act = (L, name) => { if (L.act !== name) { L.act = name; L.actT = 0; } };

  /* ---------- work ---------- */
  function work(L, dt) {
    if (L.crates) return haul(L, dt); const q = L.steps[L.step]; if (!q) return act(L, 'look');
    if (q.go && !L.there) { act(L, q.sweep ? 'sweep' : 'go'); const r = travel(L, q.go, L.def.pace, dt); if (r) { L.there = true; L.t = 0; if (r === 'none') L.t = 1e3; } return; }
    if (!q.do) { L.there = false; L.step = (L.step + 1) % L.steps.length; return; }
    const ok = q.ry == null || face(L, q.ry, dt); if (q.ry == null) brake(L, dt); if (ok || L.busy > 0) { act(L, q.do === 'chat' ? ((Math.floor(W.time / 5.5) % 2) === q.turn ? 'tell' : 'listen') : q.do); L.t += dt; L.busy = 1; } if (L.t > q.t * 1.6) { L.t = 0; L.busy = 0; L.there = false; L.step = (L.step + 1) % L.steps.length; }
  }
  /* crates go one by one from the full pile to the empty one, and later back again */
  function haul(L, dt) {
    const from = L.piles[1 - L.to], to = L.piles[L.to], log = L.def.crates.log; L.t += dt;
    if (L.stage === 0) { act(L, 'go'); if (travel(L, from.stand, L.def.pace, dt)) { L.stage = 1; L.t = 0; } }
    else if (L.stage === 1) { let k = -1; L.crates.forEach((c, i) => { if (c.pile === 1 - L.to && (k < 0 || c.slot > L.crates[k].slot)) k = i; }); if (k < 0) { L.to = 1 - L.to; L.stage = 5; L.t = 0; return; } L.next = k; const c = L.crates[k]; if (face(L, Math.atan2(c.x - L.x, c.z - L.z), dt)) { L.stage = 2; L.t = 0; L.aim = c; act(L, 'lift'); } }
    else if (L.stage === 2) { brake(L, dt); if (L.t > 0.9 && L.hold < 0) { L.hold = L.next; L.crates[L.next].pile = -1; } if (L.t > 2) { L.stage = 3; act(L, 'carry'); } }
    else if (L.stage === 3) { act(L, 'carry'); if (travel(L, to.stand, L.def.pace * 0.8, dt)) { L.stage = 4; L.t = 0; L.turned = false; } }
    else if (L.stage === 4) { const n = L.crates.filter((c) => c.pile === L.to).length, s = to.slot[n]; if (!L.turned) { if (face(L, Math.atan2(s.x - L.x, s.z - L.z), dt)) { L.turned = true; L.t = 0; L.aim = s; act(L, 'lower'); } } else { brake(L, dt); if (L.t > 1.1 && L.hold >= 0) { Object.assign(L.crates[L.hold], s, { pile: L.to, slot: n, ry: s.ry + (log ? 0 : (n - 1) * 0.1) }); L.hold = -1; } if (L.t > 2) { L.stage = 0; L.t = 0; } } }
    else { act(L, 'look'); brake(L, dt); if (L.t > 6) L.stage = 0; }
  }

  /* ---------- on the road ---------- */
  function road(L, dt) {
    const R = L.lap, legs = L.kind === 'legs'; let want = L.def.pace; /* back on the road after a talk or a race: a way over the ground first */
    const p0 = R.at(L.s, L.right), off = Math.hypot(p0.x - L.x, p0.z - L.z); if (off > 7 || L.join) { if (!L.join) { L.s = R.closest(L.x, L.z) + 6; const p = R.at(L.s); L.join = G.near(p.x, p.z, 0.6) || [p.x, p.z]; L.right = L.wantRight = 0; } act(L, 'go'); if (travel(L, L.join, Math.min(want, 4), dt, 1.6)) { L.join = null; L.path = null; } return; }
    act(L, 'go'); L.s += Math.max(0, L.v * Math.cos(wrap(p0.ry - L.ry))) * dt; const q = R.at(L.s), slip = (L.x - q.x) * Math.sin(q.ry) + (L.z - q.z) * Math.cos(q.ry); L.s += clamp(slip, -2, 2) * Math.min(1, dt * 4);
    for (let a = 0; a < 22; a += 3) { const k = R.bend(L.s + a); if (k > 0.02) want = Math.min(want, Math.sqrt((legs ? 2.6 : 2) / k + 2 * 2.2 * a)); }
    /* a stop at the side of the road, now and then or when somebody asks */
    if (L.stopT > 0) { L.wantRight = Math.min(2.6, L.side); if (L.right > L.side - 0.5) { L.stopT -= dt; want = 0; if (L.v < 0.1) act(L, L.def.load ? 'parcel' : 'look'); } else want = Math.min(want, 3.2); if (L.stopT <= 0) L.wantRight = 0; }
    else if ((L.rest -= dt) < 0) { const s = verge(L); if (s) { L.side = s; L.stopT = 7; L.rest = 45 + rnd() * 50; } else L.rest = 1.5; }
    /* somebody stands in the lane: wait a moment, then drive round him and back into the lane */
    if (L.jam > 2.2) { const o = L.who || me; L.jam = 0; for (const a of [7, 10, 14]) { const p = R.at(L.s + a), x = p.x, z = p.z; if (Math.hypot(o.x - x, o.z - z) < 3 || !G.free(x, z, 0.7) || list.some((l) => l !== L && Math.hypot(l.x - x, l.z - z) < 2)) continue; L.join = [x, z]; L.shun = [{ x: o.x, z: o.z, r: BODY + YOU + 0.4 }]; L.s += a; L.path = null; L.right = L.wantRight = 0; return; } }
    L.right += clamp(L.wantRight - L.right, -dt * Math.max(0.5, L.v * 0.42), dt * Math.max(0.5, L.v * 0.42)); const p = R.at(L.s + 1.6 + L.v * 0.55, L.right); if (want < 0.05 && L.v < 0.05) { brake(L, dt); return; } steer(L, p.x, p.z, want, dt, true);
  }
  /* room beside the road for the next few metres: how far over it may go */
  function verge(L, now = false) { for (const side of [2.4, 1.8, 1.2]) { let ok = true; for (let a = now ? 0 : 2; a < 13 && ok; a += 1.5) { const p = L.lap.at(L.s + a, side); ok = G.free(p.x, p.z, 0.85) && map.slopeAt(p.x, p.z) < 0.45; } if (ok) return side; } return 0; }

  /* ---------- with the driver ---------- */
  const mine = (L) => Math.hypot(me.x - L.x, me.z - L.z), speed = () => Math.hypot(me.vx, me.vz);
  W.hello = (L) => { L.talk = Math.max(L.talk, 9); L.greet = 2.2; };
  W.bye = (L) => { L.talk = Math.min(L.talk, 0.6); };
  function talk(L, dt) { L.talk -= dt; const d = wrap(Math.atan2(me.x - L.x, me.z - L.z) - L.ry); if (L.lap && L.v > 0.3) { L.v = Math.max(0, L.v - 6 * dt); go(L, dt); } else if (Math.abs(d) > (L.hold >= 0 ? 0.5 : 0.35)) face(L, Math.atan2(me.x - L.x, me.z - L.z), dt, 0.1); else brake(L, dt); act(L, L.hold >= 0 ? 'carry' : L.talk > 5 ? 'tell' : 'stand'); if (L.talk <= 0 || mine(L) > 12) { L.talk = 0; L.path = null; if (L.steps && L.busy) L.busy = 0; } }
  /* the horn: whoever hears it looks up and waves back a moment later */
  W.horn = () => { let n = null, b = 1e9; for (const L of list) { if (L.far) continue; const d = mine(L); if (d > 38) continue; L.greet = 2.1 + d * 0.012; L.delay = 0.25 + d * 0.02; if (d < b) { b = d; n = L; } if (L.mode === 'road' && d < 26 && L.stopT <= 0) { const s = verge(L, true); L.side = s || 0.01; L.stopT = 9; } } return n && b < 24 ? { local: n, d: b } : null; };

  /* leading the way: it waits when the driver falls behind */
  W.lead = (L, to, aside = 0) => { let g = G.near(to[0], to[1], 0.7); if (!g) return false; let w = G.way(L.x, L.z, g[0], g[1], { wide: 45, most: 200000 }); if (!w) return false; /* it stops beside a gear, not in it or before it: whoever follows sees both */ if (aside) { const p = w.at(-2), a = Math.atan2(to[0] - p[0], to[1] - p[1]); for (const s of [1, -1]) { const q = G.near(to[0] + Math.cos(a) * aside * s, to[1] - Math.sin(a) * aside * s, 0.7, null, 1.2), v = q && G.way(L.x, L.z, q[0], q[1], { wide: 45, most: 200000 }); if (v) { g = q; w = v; break; } } } L.mode = 'lead'; L.goal = g; L.path = w; L.pi = 1; L.talk = 0; L.idle = 0; L.lost = 0; L.gone = false; L.there = false; L.busy = 0; if (L.hold >= 0) W.settle(L); return true; };
  function lead(L, dt) {
    const d = mine(L), pace = { legs: 3.6, treads: 4.6, wheels: 6, hover: 6 }[L.kind]; if (d > 85 || L.lost > 4 || (L.idle += d > 22 ? dt : -L.idle) > 60) { L.mode = home(L); hear('left', L); return; }
    if (L.gone) { face(L, Math.atan2(me.x - L.x, me.z - L.z), dt, 0.1); act(L, 'tell'); if (d < 9) { L.mode = home(L); L.talk = 6; hear('arrived', L); } return; }
    if (d > 15 && !(L.path && (L.v > 2 && d < 19 || Math.hypot(L.goal[0] - L.x, L.goal[1] - L.z) < 6))) { L.hail = true; act(L, 'call'); L.greet = Math.max(L.greet, 0.3); face(L, Math.atan2(me.x - L.x, me.z - L.z), dt, 0.1); return; }
    act(L, 'go'); const r = travel(L, L.goal, clamp(pace * (1.35 - d / 22), 1.2, pace), dt, 0.8); if (r) { L.gone = true; }
  }
  const home = (L) => { L.path = null; L.goal = null; L.there = false; L.busy = 0; L.t = 0; L.join = null; if (L.crates) L.stage = L.hold >= 0 ? 3 : 0; return L.lap ? 'road' : 'work'; };
  W.settle = (L) => { /* puts down what it carries, straight on the pile */ if (L.hold < 0) return; const n = L.crates.filter((c) => c.pile === L.to).length; Object.assign(L.crates[L.hold], L.piles[L.to].slot[n], { pile: L.to, slot: n }); L.hold = -1; L.stage = 0; };
  const put = (L, x, z, ry) => { L.x = x; L.z = z; L.y = G.ground(x, z); L.ry = ry; L.v = L.yr = L.px = L.pz = 0; L.path = null; L.jam = 0; L.talk = 0; L.greet = 0; L.warp = true; };
  W.put = put;

  /* ---------- a sprint: the same push, grip and hills as the driver, and one short boost past the middle ---------- */
  W.sprint = (L, line, x, z, ry, top) => { W.settle(L); L.mode = 'race'; put(L, x, z, ry); L.run = line; L.pi = 1; L.top = top; L.off = 0; L.went = 0; L.tank = 1.5; L.half = line.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), -14) * 0.42; };
  W.off = (L) => { L.off = 1; }; W.rest = (L) => { if (L.mode === 'race') { L.mode = home(L); L.talk = 7; } };
  function race(L, dt) {
    if (!L.off) { L.v = 0; act(L, 'ready'); return; } const P = L.run, D = DRIVES[L.kind], surf = map.surfaceAt(L.x, L.z); act(L, 'run'); while (L.pi < P.length - 1 && Math.hypot(P[L.pi][0] - L.x, P[L.pi][1] - L.z) < 2 + L.v * 0.22) L.pi++; L.went += L.v * dt; let want = Math.min(L.top, D.top * 0.96); if (L.went > L.half && L.tank > 0) { L.tank -= dt; want = Math.min(want * 1.36, D.fast); } want *= D.ground[surf]; if (L.over) want = 0;
    const p = P[L.pi], to = Math.atan2(p[0] - L.x, p[1] - L.z), d = wrap(to - L.ry), q = ahead(L, want, true); want *= clamp(1.25 - Math.abs(d) * 0.9, 0.25, 1); const y = clamp(d * 3.2 + clamp(q.turn, -0.5, 0.5), -D.turn, D.turn); L.yr += (y - L.yr) * (1 - Math.exp(-D.yaw * dt));
    if (L.v < want) L.v += Math.min(want - L.v, D.acc * (1.15 - 0.85 * L.v / Math.max(want, 1)) * dt); else L.v -= Math.min(L.v - want, (L.over ? 9 : 7) * dt); const g = (map.heightAt(L.x + Math.sin(L.ry), L.z + Math.cos(L.ry)) - map.heightAt(L.x, L.z)); L.v = Math.max(0, L.v - 9.8 * clamp(g, -0.5, 0.5) * D.hill * dt); go(L, dt);
  }

  /* ---------- time trials: whoever could be in the way stands beside the course and watches ---------- */
  W.clear = (course) => {
    const g = course.gates, line = []; const roads = map.ROADS.find((r) => r.id === course.key); if (roads) for (const p of roads.points) line.push([p[0], p[1]]); else for (let i = 0; i < g.length - 1; i++) for (let t = 0; t < 1; t += 0.06) line.push([mix(g[i].x, g[i + 1].x, t), mix(g[i].z, g[i + 1].z, t)]);
    const far = (x, z) => { let b = 1e9; for (const p of line) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < b) b = d; } return Math.sqrt(b); }; W.race = { course, far }; let n = 0; const near = course.half + 3;
    for (const L of list) { const reach = L.lap ? true : [L, ...(L.steps || []).filter((q) => q.go).map((q) => ({ x: q.go[0], z: q.go[1] })), ...(L.piles || [])].some((p) => far(p.x, p.z) < near + 5); if (!reach) continue; W.settle(L); L.mode = 'park';
      /* beside one of the next gates, looking at the road */
      let spot = null; for (let k = 0; k < g.length * 2 && !spot; k++) { const i = (n * 2 + 1 + k) % Math.max(1, g.length - 1), a = g[i], s = (n + k) % 2 ? 1 : -1; for (const o of [5, 6.5, 8.5, 11]) { const e = (course.half + o) * s, x = a.x + Math.cos(a.ry) * e + Math.sin(a.ry) * 6, z = a.z - Math.sin(a.ry) * e + Math.cos(a.ry) * 6; if (far(x, z) > course.half + 2.6 && G.free(x, z, 0.8) && !list.some((l) => l !== L && Math.hypot(l.x - x, l.z - z) < 2.5)) { spot = [x, z, Math.atan2(a.x - x, a.z - z)]; break; } } }
      n++; if (spot) put(L, ...spot); else if (L.home) put(L, L.home[0], L.home[1], L.ry); }
  };
  W.open = () => { if (!W.race) return; W.race = null; for (const L of list) if (L.mode === 'park') { L.mode = home(L); if (L.mode === 'work' && L.home && Math.hypot(L.x - L.home[0], L.z - L.home[1]) > 60) put(L, L.home[0], L.home[1], L.ry); if (L.lap) L.back = true; } };

  /* ---------- every frame ---------- */
  function shove(L, dt) {
    const dx = L.x - me.x, dz = L.z - me.z, d = Math.hypot(dx, dz), R = BODY + YOU + 0.09; L.bumpT = Math.max(0, L.bumpT - dt); if (d > R || Math.abs(me.y - L.y) > 1.7) return; const s = Math.max(L.hit || 0, (me.vx * dx + me.vz * dz) / (d || 1)); L.hit = 0; if (s < 1.6) return; const k = Math.min(3.4, s * 0.34) / (d || 1); L.px = dx * k; L.pz = dz * k; L.lean = Math.min(1, s / 9); L.leanX = dx / (d || 1); L.leanZ = dz / (d || 1);
    if (L.bumpT <= 0) { L.bumpT = 5; L.greet = 0; L.shock = 1.4; hear('bumped', L); }
  }
  W.update = (dt) => {
    W.time += dt; for (const L of list) {
      const dx = me.x - L.x, dz = me.z - L.z; L.d = Math.hypot(dx, dz); const was = L.far; L.far = !W.everywhere && L.d > SIGHT && L.mode !== 'race' && L.mode !== 'lead';
      if (L.far) { /* out of sight: a road robot only keeps its place in the lap */ if (L.lap && L.mode === 'road' && !W.still) { if (L.join) L.join = null; L.s = (L.s + L.def.pace * dt) % L.lap.total; const p = L.lap.at(L.s); L.x = p.x; L.z = p.z; L.ry = p.ry; L.v = L.def.pace; L.right = L.wantRight = 0; L.stopT = 0; L.path = null; } continue; } if (was) { L.y = G.ground(L.x, L.z); L.warp = true; }
      if (W.still) { L.v = Math.max(0, L.v - 14 * dt); if (Math.abs(L.yr) < 0.02) L.yr = 0; if (L.v || L.yr) brake(L, dt); settle(L, dt); continue; }
      if (L.mode === 'park') { act(L, 'stand'); if (L.d < 28 && speed() > 4) L.greet = Math.max(L.greet, 0.4); L.v = 0; } else if (L.mode === 'race') race(L, dt); else if (L.talk > 0) talk(L, dt); else if (L.mode === 'lead') lead(L, dt); else if (L.mode === 'road') road(L, dt); else work(L, dt);
      if (L.mode !== 'park') { shove(L, dt); if (L.mode !== 'race') apart(L, dt); } settle(L, dt); }
  };
  function settle(L, dt) {
    L.actT += dt; L.shock = Math.max(0, (L.shock || 0) - dt); const y = G.ground(L.x, L.z); L.y = L.warp ? y : L.y + (y - L.y) * (1 - Math.exp(-14 * dt)); L.warp = false; if (L.delay > 0) L.delay -= dt; else if (L.greet > 0) L.greet -= dt; const hail = L.greet > 0 && !(L.delay > 0) || L.act === 'hail' && !calm && L.actT % 7 < 3 ? 1 : 0; L.wave += (hail - L.wave) * (1 - Math.exp(-6 * dt)); L.lean *= Math.exp(-3.2 * dt);
    /* the head follows the driver when he is close, as far as a neck turns */
    const a = wrap(Math.atan2(me.x - L.x, me.z - L.z) - L.ry), near = L.d < 9 || hail && L.d < 40 || L.talk > 0 || L.mode === 'park', h = near && Math.abs(a) < 1.9 && L.act !== 'scope' ? 1 : 0; L.heed += (h - L.heed) * (1 - Math.exp(-3.5 * dt)); L.gaze += (clamp(a, -1.15, 1.15) - L.gaze) * (1 - Math.exp(-5 * dt));
  }
  /* round things the driver runs into */
  const found = []; W.solids = (x, z, r) => { found.length = 0; for (const L of list) { const o = L.solid ??= { x: 0, z: 0, r: BODY, top: 0, local: L }; if (Math.abs(L.x - x) < r + BODY && Math.abs(L.z - z) < r + BODY) { o.x = L.x; o.z = L.z; o.top = L.y + FULL; found.push(o); /* how hard he comes, before he is stopped */ const dx = L.x - me.x, dz = L.z - me.z, d = Math.hypot(dx, dz) || 1; if (d < BODY + YOU + 0.02) L.hit = Math.max(L.hit || 0, (me.vx * dx + me.vz * dz) / d); } if (L.piles && Math.abs(L.x - x) < 60) for (let i = 0; i < 2; i++) { const p = L.piles[i], n = L.crates.reduce((k, c) => k + (c.pile === i), 0); if (n && Math.abs(p.x - x) < r + 1 && Math.abs(p.z - z) < r + 1) { const q = p.solid ??= { x: p.x, z: p.z, r: 0.62, top: 0 }; q.top = p.slot[0].y + (n > 2 ? 1 : 0.3); found.push(q); } } } return found; };
  return W;
}
