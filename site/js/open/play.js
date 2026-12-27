/* The game on the island: one robot, the things to find and race through, and the camera behind it all.
   It knows nothing of buttons or panels: world.js tells it what the driver wants and hears what happened. */
import * as THREE from 'three';
import { decode, studioLights } from '../robot.js';
import * as map from './map.js';
import { createBody, idle, TICK, clamp, mix, wrap, deckAt, FASTEST } from './play-drive.js';
import { COURSES, GEARS, BOLTS, BOLT_REST, GOALS, RATE, bestRun, keepRun, packPath, openPath } from './play-data.js';
import { roadRobot, ghostRobot, startArch, archFeet, gateSet, gearSet, boltSet, postSet, dustSet, SCALE } from './play-things.js';
import { createChase } from './play-cam.js';
import { createCrew, PRIZE } from './crew.js';

/* where a visit begins: always on a road or a shore, looking at the place */
export const ARRIVE = { plaza: [0, 14, Math.PI], meadow: [-230, 10, -2.6], forest: [-391, 195, 1.2], garden: [-24, 165, -Math.PI / 2], lake: [-75, -176, Math.PI], hill: [228, -290, -2.2], desert: [262, 52, 1.7], beach: [24, 384, 0.35], harbour: [318, 331, 0.9], road: [-140, 335, Math.PI / 2] };
const TOP = map.heightAt(215, -300), FOOT = ['treads', 'legs', 'wheels', 'hover'];
export const zoneAt = (x, z) => { const q = map.zoneAt(x, z); if (q) return q; const l = map.ZONES.find((p) => p.id === 'lake'); return Math.hypot(x - l.x, z - l.z) < 108 ? l : null; };

export function createGame({ canvas, recipe, code, save, small, calm, say, loadLand, onProgress, lock = null }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.25, 2600), chase = createChase(camera, { calm });
  const G = { renderer, scene, camera, chase, mode: 'load', input: idle(), time: 0, race: null, boltsBack: BOLTS, zone: null, near: null, fps: 60, level: lock ?? 2, land: null, crew: null, talk: null, duel: null, room: null }, now = { x: 0, y: 0, z: 0 };
  let W = 1, H = 1, dpr = 1, acc = 0, ticks = 0, bot = null, prev = null, feet = [], bench = null, beacons = false, streak = 0, streakAt = 0;

  /* ---------- the robot ---------- */
  const bump = (x, z, r) => { const a = G.land ? G.land.solids(x, z, r) : []; let out = a; for (const f of feet) if (Math.abs(f.x - x) < r + 1 && Math.abs(f.z - z) < r + 1) { if (out === a) out = [...a]; out.push(f); } if (beacons) { const p = posts.solids(x, z, r); if (p.length) out = [...out, ...p]; } return out; };
  /* the locals are solid for the robot, but the camera looks past them */
  const solid = (x, z, r) => { const a = bump(x, z, r), b = G.crew ? G.crew.solids(x, z, r) : a; return b === a || !b.length ? a : [...a, ...b]; };
  const heard = [], body = createBody(recipe.drive, { solids: solid, tell: (name, v) => heard.push([name, v]) });
  bot = roadRobot(recipe, small); const low = recipe.drive === 'hover' ? 0.07 : 0, /* a hover robot floats, but only a hand above the ground */ pose = { pitch: 0, roll: 0, squash: 0, drop: 0, rise: 0, wave: 0, honk: 0, still: 0, turn: 0, up: new THREE.Vector3(0, 1, 0) }, look = { wave: null, face: null, look: null };
  const nrm = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);

  /* ---------- the bench: the robot turning on paper while the island is laid out ---------- */
  bench = new THREE.Scene(); bench.background = new THREE.Color('#f7f4ed'); bench.add(new THREE.HemisphereLight('#ffffff', '#e8d9b8', 1.5)); studioLights(bench, { rim: '#ffe6b0', fill: '#dfe8ff', key: 2.9 }); bench.add(bot.holder);
  const benchCam = new THREE.PerspectiveCamera(32, 1, 0.1, 50);

  /* ---------- things in the world ---------- */
  const gears = gearSet(GEARS), bolts = boltSet(BOLTS), posts = postSet(), dust = dustSet(small ? 110 : 190), arches = COURSES.map((c) => ({ c, g: startArch(c) })); posts.group.visible = false;
  for (const g of gears.list) g.got = save.gears.includes(g.id);
  scene.add(gears.group, bolts.mesh, posts.group, dust.points, ...arches.map((a) => a.g)); feet = COURSES.flatMap(archFeet);

  /* ---------- size ---------- */
  const share = () => { const top = small ? [1, 1.3, 1.6][G.level] : [1, 1.25, 2][G.level]; let r = Math.min(devicePixelRatio || 1, top); const px = W * H * r * r, cap = small ? 1.5e6 : [1.5e6, 2.4e6, 4.2e6][G.level]; if (px > cap) r *= Math.sqrt(cap / px); return r; };
  G.resize = (w = canvas.clientWidth, h = canvas.clientHeight) => { if (!w || !h) return; W = w; H = h; dpr = share(); renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dust.mat.uniforms.high.value = h * dpr / 2; G.land?.resize?.(w, h); };
  G.setLevel = (n) => { G.level = clamp(n, 0, 2); G.land?.quality?.(G.level); G.resize(); };

  /* ---------- moving about ---------- */
  G.body = body; G.solids = solid;
  /* a spot with nothing standing on it */
  const indoors = (x, z) => G.land?.rooms?.some((q) => !q.door && Math.abs((x - q.x) * q.c + (z - q.z) * q.s) < q.w && Math.abs((z - q.z) * q.c - (x - q.x) * q.s) < q.d);
  function clear(x, z, r = 1.1) { for (let i = 0; i < 40; i++) { const a = i * 2.4, d = Math.sqrt(i) * 1.5, X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; if ((map.depthAt(X, Z) < -0.3 || deckAt(X, Z) > -90) && !indoors(X, Z) && !solid(X, Z, r + 1).some((s) => Math.hypot(s.x - X, s.z - Z) < s.r + r)) return [X, Z]; } return [x, z]; }
  const seat = (x, z, ry) => { body.place(x, z, ry); prev = null; pose.drop = body.y; pose.rise = 0; G.warp = true; chase.snap(ry); acc = 0; dust.clear(); };
  G.teleport = (x, z, ry = body.ry) => { [x, z] = clear(x, z); seat(x, z, ry); };
  G.go = (id) => { const a = busy() ? null : ARRIVE[id]; if (a) G.teleport(...a); return !!a; };

  /* ---------- time trials ---------- */
  G.start = (id) => {
    const c = COURSES.find((q) => q.id === id || q.key === id); if (!c || busy()) return false; G.leave(true); const g = c.gates[0];
    G.teleport(g.x - Math.sin(g.ry) * 9, g.z - Math.cos(g.ry) * 9, g.ry); body.held = true; body.boost = 1; G.crew?.clear(c);
    const best = bestRun(c.id), set = gateSet(c), R = { course: c, set, i: 1, state: 'count', t: 0, wait: 3 * 60 + 20, splits: [], path: [], best, ghost: null, trail: null };
    scene.add(set.group); arches.forEach((a) => { a.g.visible = a.c === c; }); feet = archFeet(c);
    if (best) { try { const r = decode(best.code); if (r) { R.trail = openPath(best.path); R.ghost = ghostRobot(r); scene.add(R.ghost.holder); } } catch { R.trail = null; } }
    G.race = R; say('race', R); return true;
  };
  G.leave = (quiet) => { const R = G.race; if (G.duel) G.quit(quiet); body.held = false; if (!R) return; scene.remove(R.set.group); R.set.dispose(); if (R.ghost) { scene.remove(R.ghost.holder); R.ghost.dispose(); } G.race = null; G.crew?.open(); arches.forEach((a) => { a.g.visible = true; }); feet = COURSES.flatMap(archFeet); if (!quiet) say('left'); };
  G.lastGate = () => { if (busy()) return G.room.lastGate(); const R = G.race; if (!R || R.state !== 'run') return; const g = R.course.gates[R.i - 1]; G.teleport(g.x, g.z, g.ry); };
  G.toGate = () => { if (busy()) return G.room.toGate(); const R = G.race; if (!R && !G.duel) return null; const g = R ? R.course.gates[R.i] : G.duel.end; return g ? { d: Math.hypot(g.x - now.x, g.z - now.z), a: wrap(chase.yaw - Math.atan2(g.x - now.x, g.z - now.z)) } : null; };
  function raceTick(px, pz) {
    const R = G.race; if (R.state === 'count') { if (R.wait % 60 === 0 && R.wait > 0) say('count', R.wait / 60); if (R.wait-- <= 0) { R.state = 'run'; body.held = false; say('count', 0); } return; }
    if (R.state !== 'run') return; if (R.t % RATE === 0) R.path.push(body.x, body.y, body.z, body.ry); R.t++;
    const g = R.course.gates[R.i], fx = Math.sin(g.ry), fz = Math.cos(g.ry), a = (px - g.x) * fx + (pz - g.z) * fz, b = (body.x - g.x) * fx + (body.z - g.z) * fz, last = R.i === R.course.gates.length - 1; if (a * b > 0 && Math.abs(b) > 0.001) return;
    const k = a === b ? 0 : a / (a - b), X = mix(px, body.x, k), Z = mix(pz, body.z, k); if (Math.abs((X - g.x) * fz - (Z - g.z) * fx) > R.course.half + 0.4) return;
    const ms = Math.round(R.t * 1000 * TICK); R.splits.push(ms); const was = R.best?.splits?.[R.i - 1]; R.i++; body.fill(0.25);
    if (!last) { R.set.next(R.i); say('gate', { n: R.i - 1, of: R.course.gates.length - 1, ms, diff: was ? ms - was : null }); return; }
    R.state = 'over'; R.ms = ms; const old = R.best, first = !old, better = !old || ms < old.ms; R.path.push(body.x, body.y, body.z, body.ry);
    if (better) keepRun(R.course.id, { ms, splits: R.splits, code, path: packPath(R.path) }); if (!first && better) save.ghost = 1; save.runs[R.course.key] = 1;
    const out = { course: R.course, ms, best: old?.ms ?? null, better, splits: R.splits, was: old?.splits || null }; G.leave(true); say('finish', out);
  }
  function ghostAt(R, t) { /* t in ticks */ if (!R.ghost) return; const a = R.trail, n = a.length / 4, f = clamp(t / RATE, 0, n - 1.001), i = Math.floor(f), k = f - i, p = i * 4, q = p + 4, h = R.ghost.holder; h.visible = R.state === 'run' && t / RATE < n + 8; const jump = Math.hypot(a[q] - a[p], a[q + 2] - a[p + 2]) > 6, m = jump ? 0 : k; h.position.set(mix(a[p], a[q], m), mix(a[p + 1], a[q + 1], m), mix(a[p + 2], a[q + 2], m)); h.rotation.y = a[p + 3] + wrap(a[q + 3] - a[p + 3]) * m; const v = jump ? 0 : Math.hypot(a[q] - a[p], a[q + 2] - a[p + 2]) / (RATE * TICK); R.run = (R.run || 0) + v / 60; limbs(R.ghost, G.time, v, R.run, 0, 0); h.visible &&= Math.hypot(h.position.x - now.x, h.position.z - now.z) > 1.1; }

  /* ---------- the locals ---------- */
  const crewHear = (name, L) => {
    if (name === 'bumped') { if (!G.race && !G.duel) say('bumped', { local: L, text: G.crew.ouch(L) }); }
    else if (name === 'arrived') { save.bolts += PRIZE; say('arrived', { local: L, text: L.end, prize: PRIZE }); }
    else if (name === 'left') say('strayed', L);
  };
  const facts = () => gears.list;
  G.hello = (L) => { const text = G.crew.hello(L, facts()); if (!save.met.includes(L.id)) save.met.push(L.id); G.talk = L; return { text, offer: G.crew.offer(L, facts()) }; };
  G.follow = (L, o) => { G.talk = null; return G.crew.lead(L, o); };
  /* a sprint beside a local: both start on one line, and whoever crosses the finish first has won */
  G.sprint = (L) => {
    G.leave(true); G.talk = null; const D = G.crew.sprint(L, L.def.race, recipe.drive); G.teleport(D.start.x, D.start.z, D.start.ry); body.held = true; body.boost = 1;
    D.set = gateSet({ gates: [D.start, D.end], half: D.half }); scene.add(D.set.group); D.state = 'count'; D.wait = 3 * 60 + 20; D.t = 0; D.mine = D.its = null; G.duel = D; G.near = null; say('near', null); say('sprint', D); return D;
  };
  G.quit = (quiet) => { const D = G.duel; if (!D) return; body.held = false; scene.remove(D.set.group); D.set.dispose(); G.crew.rest(D.L); G.crew.fresh(D.L); G.duel = null; if (!quiet) say('left'); };
  /* when somebody passes the line between two moments, and how far short of it he is */
  const short = (g, x, z) => (g.x - x) * Math.sin(g.ry) + (g.z - z) * Math.cos(g.ry);
  function crossed(g, half, ax, az, bx, bz) { const a = short(g, ax, az), b = short(g, bx, bz); if (a < 0 || b >= 0) return -1; const k = a / (a - b), X = mix(ax, bx, k), Z = mix(az, bz, k); return Math.abs((X - g.x) * Math.cos(g.ry) - (Z - g.z) * Math.sin(g.ry)) > half + 0.4 ? -1 : k; }
  function duelTick(px, pz) {
    const D = G.duel; if (D.state === 'count') { if (D.wait % 60 === 0 && D.wait > 0) say('count', D.wait / 60); if (D.wait-- <= 0) { D.state = 'run'; body.held = false; D.clock = 0; G.crew.go(D.L); say('count', 0); } return; }
    if (D.mine == null) { const k = crossed(D.end, D.half, px, pz, body.x, body.z); if (k >= 0) D.mine = D.t + k * TICK; } D.t += TICK;
    if (D.t > 240 || Math.hypot(D.end.x - body.x, D.end.z - body.z) > D.length + 120) G.quit();
  }
  function crewStep(dt) {
    const D = G.duel, L = D?.L, x = L?.x, z = L?.z, steps = dt > 0; if (steps) G.crew.update(dt); if (!D || D.state !== 'run' || !steps) return;
    if (D.its == null) { const k = crossed(D.end, D.half, x, z, L.x, L.z); if (k >= 0) D.its = D.clock + k * dt; } D.clock += dt; if (D.its != null) G.crew.stop(L);
    if (D.mine == null && D.its == null) return; const won = D.mine != null && (D.its == null || D.mine <= D.its), gap = Math.max(0, won ? short(D.end, L.x, L.z) : short(D.end, body.x, body.z));
    if (won) save.bolts += PRIZE; const out = { local: L, won, gap, name: D.name, prize: PRIZE }; G.quit(true); say('sprinted', out);
  }

  /* ---------- one step of the world ---------- */
  function tick() {
    ticks++; G.time += TICK; const px = body.x, pz = body.z, i = G.input; body.tick(i, TICK); if (i.tap) { i.jump = false; i.tap = false; }
    if (G.talk && !i.throttle && !i.push && !i.steer && !body.air && Math.hypot(body.vx, body.vz) < 0.8) body.ry = wrap(body.ry + clamp(wrap(Math.atan2(G.talk.x - body.x, G.talk.z - body.z) - body.ry) * 4, -2.6, 2.6) * TICK);
    const moved = Math.hypot(body.x - px, body.z - pz); if (moved < 0.6) save.metres += moved;
    if (body.air && !body.wet && body.airTime > save.air) save.air = Math.min(9, Math.round(body.airTime * 100) / 100);
    if (G.race) raceTick(px, pz); else if (G.duel) duelTick(px, pz);
    if (G.room) G.room.tick(px, pz, G.room.live.now() - behind * 1000);
    if (!away) for (const g of gears.list) { if (g.got || Math.abs(g.x - body.x) > 2.3 || Math.abs(g.z - body.z) > 2.3 || Math.abs(g.m.userData.y - 1.1 - body.y) > 2.6 || Math.hypot(g.x - body.x, g.z - body.z) > 2.2) continue; g.got = true; g.fly = 1; save.gears.push(g.id); say('gear', save.gears.length); }
    for (const b of BOLTS) { if (b.back > G.time || Math.abs(b.x - body.x) > 1.5 || Math.abs(b.z - body.z) > 1.5 || Math.abs(b.y - body.y) > 2.2) continue; b.back = G.time + BOLT_REST; save.bolts++; streak = G.time - streakAt < 2.5 ? streak + 1 : 0; streakAt = G.time; body.fill(0.12); say('bolt', streak); }
    if (ticks % 12 === 0) { const z = zoneAt(body.x, body.z); if (z !== G.zone) { G.zone = z; if (z && !body.wet) { const fresh = !save.places.includes(z.id); if (fresh) save.places.push(z.id); say('zone', { zone: z, fresh, n: save.places.length }); } }
      if (!save.top && body.y > TOP - 2.5 && Math.hypot(body.x - 215, body.z + 300) < 16) save.top = 1;
      let n = null; if (!G.race && !G.duel && !busy()) { for (const c of COURSES) { const g = c.gates[0]; if (Math.hypot(g.x - body.x, g.z - body.z) < 9.5) n = { kind: 'course', course: c }; } if (!n && beacons) for (const b of posts.list) if (Math.hypot(b.x - body.x, b.z - body.z) < 4.5) n = { kind: 'beacon', beacon: b }; if (!n && G.crew && !body.wet && Math.hypot(body.vx, body.vz) < 3.5) { const L = G.crew.near(5.2, G.near?.local); G.crew.notice(L); if (L) n = { kind: 'local', local: L }; } } if (G.talk) { if (n?.local === G.talk) G.crew.keep(G.talk); else { G.crew.bye(G.talk); G.talk = null; } }
      if (n?.course !== G.near?.course || n?.beacon !== G.near?.beacon || n?.local !== G.near?.local) { G.near = n; say('near', n); }
      for (const g of GOALS) if (!save.done.includes(g.id) && g.now(save) >= g.need) { save.done.push(g.id); say('goal', g); } }
    for (const [name, v] of heard) { if (name === 'land' && v.time > 0.25) { pose.squash = clamp(v.fall / 11, 0.1, 1); burst(Math.min(14, 4 + v.fall), 1.6); } if (name === 'splash') for (let k = 0; k < 26; k++) dust.puff(body.x, map.waterAt(body.x, body.z) + 0.1, body.z, 'water', { vy: 4 + Math.random() * 2, vx: body.vx * 0.3 + (Math.random() - 0.5) * 4, vz: body.vz * 0.3 + (Math.random() - 0.5) * 4, size: 0.42, life: 0.95, a: 0.85, spread: 0.9 }); if (name === 'ashore') { G.warp = true; prev = null; chase.snap(body.ry); } say(name, v); } heard.length = 0;
    trail();
  }
  function burst(n, w) { const s = body.surface; if (s === 'asphalt' || s === 'paving') n *= 0.4; for (let k = 0; k < n; k++) { const a = Math.random() * 6.283; dust.puff(body.x + Math.cos(a) * 0.4, body.y + 0.12, body.z + Math.sin(a) * 0.4, s, { vx: Math.cos(a) * w, vz: Math.sin(a) * w, vy: 0.5, size: 0.55, a: 0.42 }); } }
  function trail() { const v = Math.abs(body.u), s = body.surface, f = Math.sin(body.ry), c = Math.cos(body.ry); if (body.air || body.wet) return; const loose = { sand: 1, dirt: 0.75, grass: 0.24, leaves: 0.5, rock: 0.25, water: 1.6, asphalt: 0, paving: 0 }[s] ?? 0, slide = Math.abs(body.slip) > 3.5 ? 0.35 : 0, wetter = body.depth > 0.04 ? 1.6 : 0; const p = (Math.max(loose, wetter) + slide) * clamp((v - 2.5) / 12, 0, 1) * (small ? 0.55 : 0.8) + (body.boosting ? 0.3 : 0); if (Math.random() > p) return;
    const side = (Math.random() < 0.5 ? -1 : 1) * 0.42, x = body.x - f * 0.5 + c * side, z = body.z - c * 0.5 - f * side; if (wetter) dust.puff(x, Math.max(body.y, map.waterAt(x, z)) + 0.05, z, 'water', { vy: 2.4 + v * 0.1, vx: body.vx * 0.25, vz: body.vz * 0.25, size: 0.3, life: 0.6, a: 0.8, spread: 0.3 }); else dust.puff(x, body.y + 0.14, z, body.boosting && !loose ? 'boost' : s, { vx: body.vx * 0.16, vz: body.vz * 0.16, vy: 0.7, size: 0.5 + v * 0.018, life: s === 'sand' ? 1.25 : 0.85, a: s === 'grass' ? 0.26 : 0.36 }); }

  /* ---------- the pose ---------- */
  function limbs(b, t, v, dist, turn, wave, o = {}) {
    const legs = b.recipe.drive === 'legs', D = legs ? dist * 0.42 : dist / SCALE; b.animate(t, { speed: v > 0.15 ? 0.4 + Math.min(1, v / 20) * 2.4 : 0, dist: D, turn: clamp(turn, -1, 1), wave, look: o.look ?? clamp(turn * 0.35, -0.5, 0.5), face: o.face || undefined });
    if (!legs) b.nodes.armL.rotation.x = v > 0.3 ? 0.18 + Math.sin(t * 5) * 0.05 : Math.sin(t * 1.3) * 0.05; else if (v > 7) { const s = Math.sin(D * 5), L = b.nodes.drive.children.filter((c) => c.name.startsWith('leg')), k = 0.55 + Math.min(1, (v - 7) / 12) * 0.35; if (L[0]) { L[0].rotation.x = s * k; L[1].rotation.x = -s * k; } b.nodes.armL.rotation.x = -s * 0.7; if (wave < 0.1) b.nodes.armR.rotation.x = s * 0.7; }
  }
  function show(dt, a) {
    const p = prev || body; now.x = mix(p.x, body.x, a); now.y = mix(p.y, body.y, a); now.z = mix(p.z, body.z, a); const ry = p.ry + wrap(body.ry - p.ry) * a, k = (r) => 1 - Math.exp(-r * dt), v = Math.hypot(body.vx, body.vz);
    /* springs: the body follows the ground a moment late, dips when it lands and leans into bends */
    if (G.warp || body.air) pose.drop = now.y; else { const d = now.y - pose.drop; pose.drop += d * k(26); pose.drop = Math.max(pose.drop, now.y - 0.05); pose.drop = Math.min(pose.drop, now.y + 0.06); } G.warp = false;
    if (body.air) nrm.set(-body.gx * 0.35, 1, -body.gz * 0.35); else nrm.set(-body.gx, 1, -body.gz); nrm.normalize(); if (recipe.drive === 'legs') nrm.lerp(UP, 0.55).normalize(); pose.up.lerp(nrm, k(body.air ? 3 : 11)).normalize();
    const acc2 = clamp((body.u - pose.rise) / Math.max(dt, 0.004), -22, 22); pose.rise = body.u; const lean = calm ? 0.4 : 1, soft = recipe.drive === 'hover' ? 1.7 : recipe.drive === 'treads' ? 0.6 : 1;
    pose.pitch += (clamp(-acc2 * 0.0075, -0.14, 0.12) * soft * lean + (body.air ? clamp(-body.vy * 0.03, -0.2, 0.22) : 0) - pose.pitch) * k(7); pose.roll += (clamp(body.yr * v * 0.0085, -0.3, 0.3) * soft * lean - pose.roll) * k(7); pose.squash *= Math.exp(-7 * dt); pose.turn += (body.yr / 2 - pose.turn) * k(8);
    pose.still = v < 0.3 ? pose.still + dt : 0; pose.honk = Math.max(0, pose.honk - dt); const w = look.wave ?? (pose.honk > 0 || (pose.still > 5 && pose.still % 14 < 3.5) || G.mode === 'intro' && !G.rolling ? 1 : 0); pose.wave += (w - pose.wave) * k(6);
    const h = bot.holder; h.position.set(now.x, pose.drop - low, now.z); q1.setFromUnitVectors(UP, pose.up); q2.setFromAxisAngle(UP, ry); h.quaternion.copy(q1).multiply(q2); bot.tilt.rotation.set(-pose.pitch, 0, -pose.roll); const lift = Math.max(0, now.y - (body.air ? body.floorAt(now.x, now.z) : now.y)); G.land?.foot(now.x, now.y - lift, now.z, ry, FOOT.indexOf(recipe.drive), body.wet || body.depth > 0.05 ? 0 : (recipe.drive === 'hover' ? 0.75 : 1) * Math.max(0, 1 - lift / 2.4), recipe.drive === 'hover' || lift > 0.12 ? 0 : recipe.drive === 'legs' ? clamp(1 - v, 0, 1) : 1); const s = pose.squash * (calm ? 0.05 : 0.16) * Math.cos((1 - pose.squash) * 5); bot.tilt.scale.set(1 + s * 0.5, 1 - s, 1 + s * 0.5);
    limbs(bot, G.time, body.held ? 0 : v, body.dist, pose.turn, pose.wave, { face: look.face || (body.wet || body.airTime > 0.7 && body.air ? 'wide' : null), look: look.look ? 0.001 : undefined }); return ry;
  }
  G.look = look; G.honk = () => { pose.honk = 1.6; G.room?.honk(); return G.crew && G.mode === 'drive' ? G.crew.horn() : null; };

  /* ---------- drawing ---------- */
  function draw() { if (G.mode === 'load') { const a = W / H; benchCam.aspect = a; benchCam.fov = a < 0.9 ? 36 : 30; const d = a < 0.9 ? 6.2 : 6.4; benchCam.position.set(0, 1.35, d); benchCam.lookAt(0, a < 0.9 ? 0.72 : 0.55, 0); benchCam.updateProjectionMatrix(); renderer.render(bench, benchCam); } else renderer.render(scene, camera); }
  G.draw = draw;
  const spot = new THREE.Vector3(); let spin = 0;
  G.frame = (dt, sim = true) => {
    if (G.mode === 'load') { spin += dt; bot.holder.rotation.y = calm ? 0.35 : Math.sin(spin * 0.5) * 0.7; bot.animate(spin, { wave: 1 }); draw(); return; }
    if (sim && G.mode === 'drive') { acc = Math.min(acc + dt, 0.25); while (acc >= TICK) { prev = { x: body.x, y: body.y, z: body.z, ry: body.ry }; behind = acc - TICK; tick(); acc -= TICK; } }
    G.room?.send();
    G.show(dt, clamp(acc / TICK, 0, 1)); draw();
  };
  const stand = (dt) => limbs(bot, G.time += dt, 0, body.dist, 0, look.wave ?? 0, { face: look.face, look: look.look ? 0.001 : undefined });
  /* the card of a local lies above the two robots on a tall screen and beside them on a low one, so the view makes room;
     while they talk it swings a little to the side, or the driver's robot would hide the other one */
  let lifted = 0; const raise = (dt) => { if (G.talk && !chase.hold && !calm) chase.yaw = wrap(chase.yaw + wrap(Math.atan2(G.talk.x - body.x, G.talk.z - body.z) + (camera.aspect > 1 ? -0.45 : 0.45) - chase.yaw) * (1 - Math.exp(-2.2 * dt))); lifted += ((G.near?.local ? 1 : 0) - lifted) * (1 - Math.exp(-4 * dt)); if (lifted < 0.004) return; if (camera.aspect < 0.85) camera.rotateX(0.17 * lifted); else if (camera.aspect > 1.9) camera.rotateOnWorldAxis(UP, -0.24 * lifted); else return; camera.updateMatrixWorld(); };
  G.show = (dt, a = 1) => {
    if (G.mode !== 'photo') { show(Math.max(dt, 0.001), a); spot.set(now.x, now.y, now.z); if (G.mode === 'intro') intro(dt); else chase.update(dt, { x: now.x, y: pose.drop, z: now.z }, body, { aimed: G.input.aim != null, boost: body.boosting, solids: bump, rooms: G.land?.rooms }); raise(dt); }
    else { stand(dt); photoCam(); }
    if (G.crew) { if (G.mode !== 'photo') crewStep(dt); else if (dt > 0) G.crew.update(dt, true); G.crew.draw(dt); }
    const t = G.time; gears.update(t, dt, now.x, now.z); bolts.update(t, G.time, now.x, now.z, camera.position); posts.update(t, now.x, now.z); if (G.mode !== 'photo') dust.update(dt); if (G.race) { G.race.set.update(t); ghostAt(G.race, G.race.t + a - 1); } if (G.duel) G.duel.set.update(t); G.room?.frame(dt, t);
    G.land?.update(dt, spot, camera);
  };

  /* the first look: it waits facing you, then the camera sweeps up and round to its place behind the robot */
  let fly = 1; const a1 = new THREE.Vector3(), qa = new THREE.Quaternion();
  function intro(dt) {
    chase.update(dt, { x: now.x, y: pose.drop, z: now.z }, body, { solids: bump, rooms: G.land?.rooms }); if (G.rolling) fly = Math.max(0, fly - dt / 3); if (!fly) { if (G.rolling) G.mode = 'drive'; return; }
    const tall = camera.aspect < 0.85, e = fly * fly * (3 - 2 * fly), up = Math.sin(Math.PI * (1 - e)), yaw = body.ry + (Math.PI - 0.55) * e, D = mix(chase.dist, tall ? 6.6 : 6.2, e) + up * 13, P = mix(chase.pitch, 0.09, e) + up * 0.42; a1.copy(camera.position); qa.copy(camera.quaternion);
    const x = now.x - Math.sin(yaw) * Math.cos(P) * D, z = now.z - Math.cos(yaw) * Math.cos(P) * D, y = Math.max(pose.drop + 1.2 + Math.sin(P) * D, map.heightAt(x, z) + 0.6); camera.position.set(x, y, z); camera.lookAt(now.x, pose.drop + 1.35 - (tall ? 1.35 : 0.75) * e, now.z);
    const k = clamp(1 - fly * 5, 0, 1); if (k) { camera.position.lerp(a1, k * k * (3 - 2 * k)); camera.quaternion.slerp(qa, k * k * (3 - 2 * k)); } camera.updateMatrixWorld();
  }
  G.intro = () => { fly = calm ? 0 : 1; G.rolling = true; };
  G.poster = () => { G.mode = 'intro'; G.rolling = false; fly = 1; chase.snap(body.ry); };

  /* ---------- photo mode ---------- */
  const F = G.photo = { yaw: 0, pitch: 0.12, dist: 5, high: 1.05, px: 0, pz: 0, tall: true, big: false, frame: { x: 0, y: 0, w: 1, h: 1 } }, aim = new THREE.Vector3(), eye = new THREE.Vector3(), right = new THREE.Vector3();
  const LENS = () => (F.tall ? 46 : 34);
  G.enterPhoto = () => { gears.group.visible = bolts.mesh.visible = false; G.was = G.mode; G.mode = 'photo'; Object.assign(F, { yaw: wrap(body.ry + 0.5), pitch: 0.1, dist: F.tall ? 5.4 : 5.8, high: 1.05, px: 0, pz: 0 }); };
  G.leavePhoto = () => { bolts.mesh.visible = true; gears.group.visible = !away; G.mode = 'drive'; Object.assign(look, { wave: null, face: null, look: null }); camera.clearViewOffset(); chase.fov = 60; camera.fov = 61; G.resize(); chase.snap(body.ry); };
  function photoCam(shot = false) {
    F.pitch = clamp(F.pitch, -0.5, 1.45); F.dist = clamp(F.dist, 1.6, 60); aim.set(now.x + F.px, now.y + F.high, now.z + F.pz); const c = Math.cos(F.pitch); eye.set(aim.x + Math.sin(F.yaw) * c * F.dist, aim.y + Math.sin(F.pitch) * F.dist, aim.z + Math.cos(F.yaw) * c * F.dist); eye.y = Math.max(eye.y, map.heightAt(eye.x, eye.z) + 0.25, map.waterAt(eye.x, eye.z) + 0.2, now.y > map.heightAt(now.x, now.z) + 0.1 ? deckAt(eye.x, eye.z) + 0.25 : -99);
    for (const s of bump(eye.x, eye.z, 0.8)) { const dx = eye.x - s.x, dz = eye.z - s.z, d = Math.hypot(dx, dz) || 0.01; if (eye.y < (s.top ?? 99) + 0.2 && d < s.r + 0.3) { eye.x = s.x + dx / d * (s.r + 0.3); eye.z = s.z + dz / d * (s.r + 0.3); } }
    camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(aim); const f = F.frame; if (shot) { camera.clearViewOffset(); camera.fov = LENS(); } else { camera.fov = 2 * Math.atan(Math.tan(LENS() * Math.PI / 360) * H / f.h) * 180 / Math.PI; camera.aspect = W / H; const ox = W / 2 - (f.x + f.w / 2), oy = H / 2 - (f.y + f.h / 2); camera.setViewOffset(W, H, ox, oy, W, H); } camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  G.pan = (dx, dy) => { const k = F.dist / F.frame.h * 0.9; right.set(Math.cos(F.yaw), 0, -Math.sin(F.yaw)); F.px = clamp(F.px - right.x * dx * k, -25, 25); F.pz = clamp(F.pz - right.z * dx * k, -25, 25); F.high = clamp(F.high + dy * k, 0.1, 14); };
  /* one frame drawn at picture size; resolves to { blob, w, h } and falls back to Full HD where 4K does not fit */
  G.snap = async () => {
    const gl = renderer.getContext(), max = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), gl.getParameter(gl.MAX_TEXTURE_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS)), sizes = F.big ? [[3840, 2160], [1920, 1080]] : [[1920, 1080]]; let out = null;
    while (G.time % 4.2 > 4 || G.time % 9.7 > 9.55) stand(0.03); /* never with its eyes shut */
    for (let [w, h] of sizes) { if (F.tall) [w, h] = [h, w]; if (Math.max(w, h) > max) continue;
      try { renderer.setPixelRatio(1); renderer.setSize(w, h, false); if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) continue; dust.mat.uniforms.high.value = h / 2; camera.aspect = w / h; photoCam(true); camera.aspect = w / h; camera.updateProjectionMatrix(); G.land?.resize?.(w, h); G.land?.update(0, spot, camera); renderer.render(scene, camera); if (gl.isContextLost()) break; const blob = await new Promise((r) => canvas.toBlob(r, 'image/png')); if (blob && blob.size > 9000) { out = { blob, w, h }; break; } } catch { /* try the smaller one */ }
    }
    G.resize(); photoCam(); draw(); return out;
  };

  /* ---------- beacons ---------- */
  G.setBeacons = (list) => { beacons = !!list; posts.group.visible = beacons; posts.set(list || []); if (G.near?.beacon) { G.near = null; say('near', null); } };
  G.marks = (full) => { const own = G.room?.marks(); if (own) return own; const out = []; if (G.race) { const g = G.race.course.gates; for (let i = G.race.i; i < g.length; i++) out.push({ x: g[i].x, z: g[i].z, kind: i === G.race.i ? 'next' : 'gate' }); return out.reverse(); } if (G.duel) { out.push({ x: G.duel.L.x, z: G.duel.L.z, kind: 'local' }, { x: G.duel.end.x, z: G.duel.end.z, kind: 'next' }); return out; } G.crew?.marks(out); for (const c of COURSES) out.push({ x: c.gates[0].x, z: c.gates[0].z, kind: 'start' }); if (beacons) for (const b of posts.list) out.push({ x: b.x, z: b.z, kind: 'post' }); for (const g of gears.list) if (full ? g.got : !g.got && Math.hypot(g.x - now.x, g.z - now.z) < 45) out.push({ x: g.x, z: g.z, kind: 'gear' }); G.room?.mates.marks(out); return out; };

  /* ---------- driving together: play-live.js, only while this page is in a room ---------- */
  let away = false, behind = 0, joining = 0; const busy = () => !!G.room?.busy(); /* away: the golden gears of this logbook are put away during a race or a hunt */
  const free = (x, z) => !solid(x, z, 1.7).some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 0.8);
  G.live = async (live) => {
    G.unlive(); const n = joining, m = await import('./play-live.js'); if (n !== joining || !live.state.room) return null;
    G.room = m.attach(G, live, { say, dust, limbs, seat, clear, free, small, calm, view: () => [W, H], setFeet: (c) => { arches.forEach((a) => { a.g.visible = !c || a.c === c; }); feet = c ? archFeet(c) : COURSES.flatMap(archFeet); }, out: (v) => { away = v; gears.group.visible = !v && G.mode !== 'photo'; } }); return G.room;
  };
  G.unlive = () => { joining++; const r = G.room; G.room = null; r?.dispose(); };
  G.wave = () => { pose.honk = 2.6; G.room?.wave(); };
  Object.defineProperties(G, { liveOn: { get: () => !!G.room }, liveBusy: { get: busy }, liveRace: { get: () => G.room?.race || null }, liveHunt: { get: () => G.room?.hunt || null }, liveInfo: { value: () => G.room?.info() || null } });
  G.now = now; G.gears = gears.list; G.robot = bot;

  /* ---------- auto quality: fewer pixels first, then a lighter island ---------- */
  let slow = 0, quick = 0, avg = 16, rested = 0;
  G.watch = (ms) => { if (ms > 400) return; avg += (ms - avg) * 0.04; G.fps = 1000 / avg; if (lock != null || G.mode !== 'drive') return; rested += ms; if (rested < 2500) return; if (avg > 25) slow += ms; else slow = Math.max(0, slow - ms * 2); if (avg < 14 && G.level < 2 && !quick) { quick = rested; } if (slow > 1800 && G.level > 0) { slow = 0; rested = 0; G.setLevel(G.level - 1); } };

  G.load = async () => {
    const mod = await loadLand(); const land = await mod.createLand({ renderer, scene, camera, small, calm, onProgress }); G.land = land;
    /* nothing may cover a golden gear or an arrival */
    for (const g of gears.list) { [g.x, g.z] = clear(g.x, g.z, 0.9); g.m.position.set(g.x, map.heightAt(g.x, g.z) + 1.15, g.z); g.m.userData.y = g.m.position.y; }
    try {
      const keep = [...Object.values(ARRIVE).map(([x, z]) => ({ x, z, r: 4 })), ...gears.list.map((g) => ({ x: g.x, z: g.z, r: 2.4 }))]; G.crew = createCrew({ scene, land, camera, recipe, small, calm, me: body, solids: bump, keep, puff: dust.puff, hear: crewHear }); await G.crew.build(); save.met = save.met.filter((id) => typeof id === 'string');
    } catch (e) { console.error(e); G.crew?.dispose(); G.crew = null; } /* an island without locals still drives */
    if (lock != null) land.quality?.(lock); if (save.time !== 'noon' || land.time !== 'noon') await land.setTime(save.time);
    bench.remove(bot.holder); scene.add(bot.holder); bot.holder.rotation.set(0, 0, 0); G.resize(); return land;
  };
  G.setTime = async (t) => { save.time = t; dust.mat.uniforms.sun.value.set(t === 'golden' ? '#ffd9a8' : '#ffffff'); await G.land?.setTime(t); };
  dust.mat.uniforms.sun.value.set(save.time === 'golden' ? '#ffd9a8' : '#ffffff');
  /* for tests: steps by hand, without waiting for the screen */
  G.step = (dt, input) => { if (input) Object.assign(G.input, idle(), input); const n = Math.round(dt / TICK); for (let i = 0; i < n; i++) { prev = { x: body.x, y: body.y, z: body.z, ry: body.ry }; behind = 0; tick(); } acc = 0; G.room?.send(); now.x = body.x; now.y = body.y; now.z = body.z; };
  return G;
}
export { FASTEST };
