/* The other robots of the island, as the player sees and meets them. What they do is worked out in crew-mind.js; here they
   get a body, a way of moving it, and words. They are driven by the computer and the game calls them locals. */
import * as THREE from 'three';
import { buildRobot, encode } from '../robot.js';
import * as map from './map.js';
import { DRIVES, clamp, mix, wrap } from './play-drive.js';
import { cast, SPRINTS, OUCH, HI, PRIZE } from './crew-data.js';
import { createMinds, SIGHT, BODY } from './crew-mind.js';
import { crate, log, tool, shades, kitMaterial, freeKit } from './crew-kit.js';
import { spots as SPOTS } from './land-spots.js';
export { PRIZE };
const SCALE = 1.9 / 2.6, HIP = 0.51, _v = new THREE.Vector3(), _u = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), _sp = new THREE.Sphere(), NIL = new THREE.Matrix4().makeScale(0, 0, 0);

/* arms and back for each job: [right shoulder forward, right shoulder out, right elbow, left shoulder, left out, left elbow, back bend, back turn, head nod, hands inward]; t is seconds, k how lively */
const POSE = {
  carry: () => [-0.95, -0.2, -0.5, -0.95, 0.2, -0.5, -0.04, 0, 0.05, 0.12],
  parcel: () => [-0.95, -0.02, -0.5, -0.95, 0.02, -0.5, 0.02, 0, 0.35],
  lift: (t) => { const d = t < 0.9 ? t / 0.9 : clamp((2 - t) / 1.1, 0, 1), e = d * d * (3 - 2 * d); return [mix(t < 0.9 ? 0 : -0.95, -0.9, e), 0, mix(t < 0.9 ? 0 : -0.5, -0.1, e), mix(t < 0.9 ? 0 : -0.95, -0.9, e), 0, mix(t < 0.9 ? 0 : -0.5, -0.1, e), 0.5 * e, 0, 0.25 * e]; },
  lower: (t) => { const d = t < 1.1 ? t / 1.1 : clamp((2 - t) / 0.9, 0, 1), e = d * d * (3 - 2 * d); return [mix(t < 1.1 ? -0.95 : 0, -0.9, e), 0, mix(t < 1.1 ? -0.5 : 0, -0.1, e), mix(t < 1.1 ? -0.95 : 0, -0.9, e), 0, mix(t < 1.1 ? -0.5 : 0, -0.1, e), 0.5 * e, 0, 0.25 * e]; },
  wrench: (t, k) => { const a = Math.sin(t * 3.4) * k; return [-1.0 + a * 0.16, -0.08, -0.5 - a * 0.2, -0.85, 0.08, -0.7, 0.26, a * 0.05, 0.22, 0.42]; },
  drill: (t, k) => { const a = Math.sin(t * 0.9), b = Math.sin(t * 47) * 0.012 * k; return [-0.34 - a * 0.08 + b, 0, b, -0.4, -0.12, -0.7, 0.52 + a * 0.06 + b, -0.12, 0.1]; },
  water: (t, k) => [-0.78 + Math.sin(t * 0.8) * 0.06 * k, 0.05, -0.55, 0.1, -0.12, -0.35, 0.12, Math.sin(t * 0.55) * 0.3 * k, 0.28],
  sweep: (t, k) => { const a = Math.sin(t * 2.6) * k; return [-0.96, -0.46, -0.06, 0.12 - a * 0.08, -0.04, -0.3, 0.13, a * 0.3, 0.16, 0.37]; },
  note: (t, k) => { const up = t % 7 < 2.2; return [up ? -0.6 : -0.85 + Math.sin(t * 9) * 0.03 * k, -0.1, -0.95, -0.78, 0.06, -0.85, up ? 0 : 0.06, up ? 0.25 : 0, up ? -0.28 : 0.4, 0.7]; },
  scope: (t, k) => { const a = Math.sin(t * 0.35) * k; return [-1.15, -0.1, -0.95, -1.0, 0.1, -0.9, 0.2, a * 0.12, 0.06, 0.7]; },
  fish: (t, k) => { const a = Math.sin(t * 0.6) * k, tug = t % 13 > 12.2 ? 0.25 : 0; return [-0.62 - tug + a * 0.03, -0.1, -0.5, -0.85, 0.1, -0.6, 0.04, a * 0.04, 0.16, 0.5]; },
  trim: (t, k) => { const a = Math.sin(t * 5) * k; return [-1.1 + Math.sin(t * 0.7) * 0.25, 0.16 + a * 0.12, -0.35, -1.1 + Math.sin(t * 0.7) * 0.25, -0.16 - a * 0.12, -0.35, 0.1, Math.sin(t * 0.7) * 0.2 * k, 0.1]; },
  pick: (t) => { const e = clamp(Math.sin(t * 1.1) * 1.6, 0, 1); return [-0.75 * e, 0, -0.15 * e, -0.2 * e, 0, 0, 0.52 * e, 0.16 * e, 0.3 * e]; },
  tell: (t, k) => { const a = Math.sin(t * 2.3) * k, b = Math.sin(t * 1.45 + 1) * k; return [-0.5 + a * 0.28, 0.16 + b * 0.1, -0.85 + a * 0.3, -0.3 + b * 0.22, -0.16, -0.7 - a * 0.2, 0.02 + b * 0.02, b * 0.07, a * 0.05]; },
  listen: (t, k) => [0.02, 0.05, -0.12, 0.02, -0.05, -0.12, 0, Math.sin(t * 0.5) * 0.06 * k, 0.05 + Math.max(0, Math.sin(t * 2.1)) * 0.07 * k],
  ready: () => [0.35, 0.1, -1.0, -0.5, -0.1, -0.9, 0.16, 0, -0.08],
};
const SHAKE = new Set(['drill']);

export function createCrew({ scene, land, camera, recipe, small, calm, me, solids, keep = [], puff = () => {}, hear = () => {} }) {
  const defs = cast(recipe, small), k = calm ? 0.3 : 1, group = new THREE.Group(), kit = kitMaterial(), C = { group, list: null, on: true, code: (L) => encode(L.recipe) }; group.name = 'locals'; scene.add(group);
  const W = createMinds({ defs, solids, spots: land?.spots || SPOTS, me, keep, calm, hear }), list = (C.list = W.list); C.minds = W; const under = shades(list.length); group.add(under);

  /* ---------- bodies ---------- */
  function body(L) {
    const bot = buildRobot(L.recipe, { detail: 'low' }), holder = new THREE.Group(), tilt = new THREE.Group(); holder.add(tilt); tilt.add(bot.root); bot.root.scale.setScalar(SCALE); const one = (n) => bot.root.getObjectByName(n), all = (n) => { const a = []; bot.root.traverse((o) => { if (o.name === n) a.push(o); }); return a; };
    const N = bot.nodes, wheels = all('wheel').map((o) => { let x = 0; for (let p = o; p && p !== bot.root; p = p.parent) x += p.position.x; return { o, side: Math.sign(x) }; }); bot.root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    L.bot = { ...bot, holder, tilt, up: new THREE.Vector3(0, 1, 0), foreR: N.armR.children.find((c) => c.name === 'fore'), foreL: N.armL.children.find((c) => c.name === 'fore'), lift: one('lift'), legL: one('legL'), legR: one('legR'), wheels, pose: new Float32Array(10), to: null, w: 0, seen: false, t: list.indexOf(L) * 3.7, stride: 0, tick: 0, swing: 0 };
    const what = L.def.tool || (L.def.load ? 'parcel' : null); if (what) { const m = new THREE.Mesh(tool(what), kit), end = (a) => { let e = null; a.traverse((o) => { if (o.name === 'end') e = o; }); return e || a; }; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; ({ can: end(N.armR), rod: end(N.armR), spanner: end(N.armR), pad: end(N.armL), broom: N.torso, parcel: N.torso })[what].add(m); L.bot.tool = m; }
    if (L.crates) { const q = new THREE.InstancedMesh(L.def.crates.log ? log() : crate(), kit, L.crates.length); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; q.visible = false; group.add(q); L.bot.box = q; }
  }
  /* the nearest are built first; the rest follow between frames so that nothing waits for them */
  C.build = async (all = true) => { const q = [...list].sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)); let n = 0; for (const L of q) { if (C.dead) return; if (!L.bot) body(L); if (++n % (all ? 2 : 1) === 0) await new Promise((r) => setTimeout(r)); } };

  C.ready = () => { for (const L of list) if (L.bot && !L.bot.seen) { L.bot.seen = true; group.add(L.bot.holder); } };

  /* ---------- how they hold themselves ---------- */
  const goal = new Float32Array(10);
  function pose(L, dt) {
    const B = L.bot, N = B.nodes, legs = L.kind === 'legs', v = L.v, t = (B.t += dt), turn = L.yr; let name = L.act, still = v < 0.08; if (L.def.load && (name === 'go' || name === 'look' || name === 'stand' || name === 'tell')) name = 'carry'; if (L.hold >= 0 && (name === 'tell' || name === 'stand' || name === 'go')) name = 'carry'; if (L.def.tool === 'broom' && POSE[name] === undefined) name = 'sweep'; if (L.def.tool === 'pad' && (name === 'go' || name === 'look')) name = 'note'; if (L.def.tool === 'rod') name = 'fish'; if (L.def.tool === 'can' && name !== 'water') name = null;
    const f = POSE[name]; const live = name === 'sweep' && L.act !== 'sweep' || name === 'note' && L.act !== 'note' ? 0 : k, own = f ? f(live ? L.actT : 0, live) : null; if (own) for (let i = 0; i < 10; i++) goal[i] = own[i] || 0; const ease = 1 - Math.exp(-7 * dt); B.w += ((own ? 1 : 0) - B.w) * ease; for (let i = 0; i < 10; i++) B.pose[i] += (goal[i] - B.pose[i]) * (own ? (SHAKE.has(name) || name === 'lift' || name === 'lower' ? Math.min(1, ease * 3) : ease) : 0);
    const idle = Math.sin(t * 0.43 + 1) * 0.5 * (still ? k : 0.3), look = mix(L.act === 'look' ? idle * 1.5 : idle * 0.6, L.gaze, L.heed), wave = L.wave * (L.def.load || L.hold >= 0 ? 0 : 1); B.animate(t, { speed: still ? 0 : 0.35 + Math.min(1, v / 14) * 1.6, dist: L.dist / SCALE, turn: clamp(turn * 0.4, -1, 1), wave, look: clamp(look, -1.1, 1.1), face: L.shock > 0 ? 'wide' : L.greet > 0 || L.talk > 0 && L.act === 'tell' ? 'happy' : undefined });
    const w = B.w, P = B.pose, R = N.armR.rotation, l = N.armL.rotation, wr = w * (1 - wave); if (L.def.load || L.hold >= 0) { /* both hands stay on the load */ }
    if (!f || w < 0.99) { const s = legs ? Math.sin(B.stride) * clamp(v / 1.2, 0, 1) * clamp(0.22 + v * 0.07, 0, 0.8) : still ? Math.sin(t * 1.3) * 0.03 * k : 0.12; l.x = legs ? -s : s; if (wave < 0.1) R.x = s; if (B.foreL) B.foreL.rotation.x = -0.3 - (legs ? Math.min(0.7, v * 0.16) : 0); if (B.foreR && wave < 0.1) B.foreR.rotation.x = -0.12 - (legs ? Math.min(0.8, v * 0.18) : 0); }
    if (w > 0.01) { R.x = mix(R.x, P[0], wr); R.z = mix(R.z, 0.14 + P[1], wr); if (B.foreR) { B.foreR.rotation.x = mix(B.foreR.rotation.x, P[2], wr); B.foreR.rotation.z = mix(B.foreR.rotation.z, -P[9], wr); } l.x = mix(l.x, P[3], w); l.z = mix(l.z, -0.14 + P[4], w); if (B.foreL) { B.foreL.rotation.x = mix(B.foreL.rotation.x, P[5], w); B.foreL.rotation.z = mix(B.foreL.rotation.z, P[9], w); } N.torso.rotation.x += P[6] * w; N.torso.rotation.y += P[7] * w; N.head.rotation.x += P[8] * w * (1 - L.heed * 0.8); }
    /* feet: a sole that is down stays where it is while the body passes over it */
    if (legs) { const go = Math.max(v, Math.abs(turn) * 0.34), a = go < 0.05 ? 0 : clamp(0.19 + go * 0.062, 0.2, 0.44); B.swing += ((go < 0.05 ? 0 : a) - B.swing) * (1 - Math.exp(-10 * dt)); if (go > 0.05) B.stride += dt * go * Math.PI / (2 * Math.max(0.12, B.swing)); let low = 0; for (const s of [0, 1]) { const g = s ? B.legR : B.legL; if (!g) continue; const p = ((B.stride / Math.PI + s) % 2 + 2) % 2, down = p < 1, x = down ? 1 - 2 * p : -Math.cos((p - 1) * Math.PI), up = down ? 0 : Math.sin((p - 1) * Math.PI), sk = clamp(x * B.swing / HIP, -0.95, 0.95); g.rotation.x = -Math.asin(sk) * (v < 0.05 && Math.abs(turn) > 0.1 ? 0.25 : 1); g.userData.y ??= g.position.y; g.position.y = g.userData.y + up * Math.min(0.16, 0.05 + go * 0.03) / SCALE * Math.min(1, B.swing * 6); if (down) low = HIP * (1 - Math.cos(g.rotation.x)) / SCALE; } if (B.lift) B.lift.position.y = -low + (go > 2.6 ? Math.abs(Math.sin(B.stride)) * 0.05 : 0); }
    else if (B.wheels.length && L.kind === 'wheels') for (const q of B.wheels) q.o.rotation.x = (L.dist - q.side * L.spin * 0.38) / 0.212;
    /* the whole robot follows the ground, dips and rocks */
    const h = B.holder, e = 0.8, gx = (W.ground.ground(L.x + e, L.z) - W.ground.ground(L.x - e, L.z)) / (2 * e), gz = (W.ground.ground(L.x, L.z + e) - W.ground.ground(L.x, L.z - e)) / (2 * e); _n.set(-clamp(gx, -0.8, 0.8), 1, -clamp(gz, -0.8, 0.8)).normalize(); if (legs) _n.lerp(UP, 0.8).normalize(); B.up.lerp(_n, dt > 0.2 ? 1 : 1 - Math.exp(-9 * dt)).normalize(); _q.setFromUnitVectors(UP, B.up); _q2.setFromAxisAngle(UP, L.ry); h.position.set(L.x, L.y - (L.kind === 'hover' ? 0.07 : 0), L.z); h.quaternion.copy(_q).multiply(_q2);
    const dv = clamp((v - (B.v0 ?? v)) / Math.max(dt, 0.004), -8, 8); B.v0 = v; B.pitch = (B.pitch || 0) + (dv * -0.011 * (L.kind === 'hover' ? 1.8 : 1) - (B.pitch || 0)) * (1 - Math.exp(-6 * dt)); const c = Math.cos(L.ry), s = Math.sin(L.ry), rock = L.lean * 0.3 * Math.cos(L.lean * 9); B.tilt.rotation.set((-B.pitch + (L.leanX * s + L.leanZ * c) * rock) * 1, 0, clamp(turn * v * 0.012, -0.16, 0.16) * -1 - (L.leanX * c - L.leanZ * s) * rock);
  }
  /* crates: on their piles, in the claws, or on the way between the two */
  const held = new THREE.Vector3(), turnQ = new THREE.Quaternion();
  function boxes(L) {
    const q = L.bot.box, on = C.on && L.d < 130 && !L.far; q.visible = on; if (!on) return; L.crates.forEach((c, i) => {
      if (L.hold === i || L.act === 'lift' && L.next === i && L.actT > 0.75) { const T = L.bot.nodes.torso; held.set(0, -0.14, L.def.crates.log ? 0.72 : 0.92).applyMatrix4(T.matrixWorld); T.getWorldQuaternion(turnQ); let a = 1; const at = L.aim; if (L.act === 'lift') a = clamp((L.actT - 0.9) / 0.9, 0, 1); else if (L.act === 'lower') a = 1 - clamp(L.actT / 1.05, 0, 1); a = a * a * (3 - 2 * a); if (a < 1 && at) { _v.set(at.x, at.y, at.z).lerp(held, a); _v.y += Math.sin(a * Math.PI) * 0.12; _q.setFromAxisAngle(UP, at.ry || 0).slerp(turnQ, a); } else { _v.copy(held); _q.copy(turnQ); } }
      else { _v.set(c.x, c.y, c.z); _q.setFromAxisAngle(UP, c.ry || 0); } q.setMatrixAt(i, _m.compose(_v, _q, _s)); }); q.instanceMatrix.needsUpdate = true;
  }
  /* what their work throws about */
  function traces(L, dt) { if (L.d > 45 || calm && L.d > 25) return; const s = Math.sin(L.ry), c = Math.cos(L.ry), r = Math.random(); const g = map.surfaceAt(L.x, L.z);
    if (L.act === 'drill' && r < dt * 9) puff(L.x + s * 0.95, L.y + 0.08, L.z + c * 0.95, 'sand', { vx: s * 0.7, vz: c * 0.7, vy: 0.9, size: 0.34, life: 0.7, a: 0.42, spread: 0.35 });
    else if (L.act === 'sweep' && L.v > 0.2 && r < dt * 5) { const o = Math.sin(L.actT * 2.6) * 0.5; puff(L.x + s * 1.05 + c * o, L.y + 0.06, L.z + c * 1.05 - s * o, 'sand', { vx: s * 0.8, vz: c * 0.8, vy: 0.35, size: 0.3, life: 0.6, a: 0.3, spread: 0.3 }); }
    else if (L.act === 'water' && L.actT > 0.6 && L.bot.tool && r < dt * 26) { _v.set(0, -0.24, 0.5).applyMatrix4(L.bot.tool.matrixWorld); puff(_v.x, _v.y, _v.z, 'water', { vx: s * 0.5, vz: c * 0.5, vy: 0.2, size: 0.1, life: 0.5, a: 0.75, spread: 0.08 }); }
    else if (L.lap && L.v > 3 && (g === 'dirt' || g === 'sand') && r < dt * L.v * 1.6) puff(L.x - s * 0.5, L.y + 0.12, L.z - c * 0.5, g, { vx: s * L.v * 0.15, vz: c * L.v * 0.15, vy: 0.6, size: 0.6, life: 0.9, a: 0.3 }); }

  const view = new THREE.Frustum(), pv = new THREE.Matrix4(); let turnNo = 0;
  C.draw = (dt) => {
    turnNo++; pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); view.setFromProjectionMatrix(pv); let n = 0; const eye = camera.position;
    for (let i = 0; i < list.length; i++) { const L = list[i], B = L.bot; if (!B) continue; const d = Math.hypot(L.x - eye.x, L.y + 1 - eye.y, L.z - eye.z); _sp.center.set(L.x, L.y + 1, L.z); _sp.radius = 2.2; const on = C.on && !L.far && d < SIGHT && d > 1.05 && (L.d < 30 || view.intersectsSphere(_sp)); if (on !== B.seen) { B.seen = on; if (on) { group.add(B.holder); B.pend = 0; } else group.remove(B.holder); }
      B.pend = (B.pend || 0) + dt; if (on) { const every = d < 40 ? 1 : d < 90 ? 2 : 4; if (every === 1 || (turnNo + i) % every === 0 || dt === 0) { pose(L, Math.min(B.pend, 0.12)); B.pend = 0; } if (B.tool) B.tool.castShadow = d < 26; if (dt > 0) traces(L, dt); }
      if (B.box) { if (on) B.holder.updateMatrixWorld(true); boxes(L); }
      if (on && d < 150) { _u.set(L.kind === 'legs' ? 0.95 : 1.35, 1, L.kind === 'legs' ? 1.05 : 1.35); _v.set(L.x, L.y + 0.035, L.z); _q.setFromUnitVectors(UP, B.up); _q2.setFromAxisAngle(UP, L.ry); under.setMatrixAt(n++, _m.compose(_v, _q.multiply(_q2), _u)); } }
    under.count = n; under.visible = n > 0; under.instanceMatrix.needsUpdate = true;
  };
  C.update = (dt, still = false) => { if (!C.on) return; W.still = still; const s = Math.max(1, Math.ceil(dt / 0.05)); for (let i = 0; i < s; i++) W.update(dt / s); };
  const NONE = []; C.solids = (x, z, r) => (C.on ? W.solids(x, z, r) : NONE);
  /* out of the way, while people race or hunt together: not drawn, not solid, and every one stays where it was */
  C.hide = (v) => { C.on = !v; if (!v) for (const L of list) L.warp = true; };

  /* ---------- meeting them ---------- */
  C.near = (r = 5.2, now = null) => { if (!C.on) return null; let b = null, d = r; for (const L of list) { if (!L.bot || L.far || L.mode === 'race' || L.mode === 'park' || L.mode === 'lead') continue; const q = Math.hypot(L.x - me.x, L.z - me.z) + (L.v > 3 ? 1.5 : 0) - (L === now ? 1.4 : 0); if (q < d && Math.abs(L.y - me.y) < 2) { d = q; b = L; } } return b; };
  const zoneName = (L) => { const z = map.zoneAt(L.x, L.z) || map.ZONES.reduce((a, q) => (Math.hypot(q.x - L.x, q.z - L.z) < Math.hypot(a.x - L.x, a.z - L.z) ? q : a)); return z.name; }; C.place = (L) => (L.def.zone ? map.ZONES.find((z) => z.id === L.def.zone).name : L.def.ring[0] === 'ring' ? 'Ring road' : 'On the roads'); C.zoneName = zoneName;
  const WINDS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'];
  /* the nearest golden gear that is still hidden, as a true hint */
  function gearHint(L, gears) { let b = null, d = 260; for (const g of gears) { if (g.got) continue; const q = Math.hypot(g.x - L.x, g.z - L.z); if (q < d) { d = q; b = g; } } if (!b) return null; const a = (Math.round(Math.atan2(b.x - L.x, b.z - L.z) / (Math.PI / 4)) + 8) % 8; return `A golden gear is hidden about ${Math.max(10, Math.round(d / 10) * 10)} metres ${WINDS[a]} of here.`; }
  C.say = (L, gears = []) => { const T = L.def.tips; for (let i = 0; i < T.length; i++) { const t = T[L.tale++ % T.length]; if (t !== 'GEAR') return t; const h = gearHint(L, gears); if (h) return h; } return T[0]; };
  C.hello = (L, gears) => { W.hello(L); const first = !L.known; L.known = true; return (first ? HI[list.indexOf(L) % HI.length] + ' ' : '') + C.say(L, gears); }; C.bye = (L) => W.bye(L); /* it looks up from its work when somebody stops beside it, but not for long */
  C.notice = (L) => { if (L !== C.seen) { C.seen = L; if (L) L.noted = 0; } if (L && L.noted++ < 40 && L.act !== 'lift' && L.act !== 'lower' && Math.hypot(me.vx, me.vz) < 1.2) L.talk = Math.max(L.talk, 0.35); };
  C.keep = (L) => { if (L.talk > 0 && L.talk < 1.5) L.talk = 1.5; }; C.ouch = (L) => OUCH[(L.said = (L.said + 1) % OUCH.length)]; C.horn = () => (C.on ? W.horn() : null);

  /* what a local offers besides words */
  C.offer = (L, gears) => { if (L.mode !== 'work' && L.mode !== 'road') return null; if (L.def.race) return { kind: 'race', text: SPRINTS[L.def.race].ask }; if (L.def.lead === 'gear') { const g = gears.filter((q) => !q.got && Math.hypot(q.x - L.x, q.z - L.z) < 170).sort((a, b) => Math.hypot(a.x - L.x, a.z - L.z) - Math.hypot(b.x - L.x, b.z - L.z))[0]; return g ? { kind: 'lead', text: 'Show me a golden gear', to: [g.x, g.z], aside: 2.2, end: 'It is right here.' } : null; } if (L.def.lead === 'jetty') return L.z > -300 /* not from the far shore */ && Math.hypot(L.x + 62, L.z + 203) > 20 ? { kind: 'lead', text: 'Show me the jetty', to: [-62, -203], end: 'This is the best view of the lake.' } : null; return null; };
  C.lead = (L, o) => { L.end = o.end; return W.lead(L, o.to, o.aside); };

  /* ---------- sprints ---------- */
  C.sprint = (L, kind, drive) => {
    const S = SPRINTS[kind], pts = []; let from = S.from; if (S.road) { const R = [S.road, S.then].filter(Boolean).flatMap((id) => map.ROADS.find((r) => r.id === id).points), near = (p) => { let b = 0, d = 1e9; R.forEach((q, i) => { const e = Math.hypot(q[0] - p[0], q[1] - p[1]); if (e < d) { d = e; b = i; } }); return b; }, a = near(S.from), b = near(S.to); for (let i = a; i <= b; i++) pts.push([R[i][0], R[i][1]]); from = pts[0]; } else pts.push(S.from, ...S.via, S.to);
    const a = pts[0], b = pts[Math.min(pts.length - 1, S.road ? 3 : 1)], ry = Math.atan2(b[0] - a[0], b[1] - a[1]), side = (o) => [from[0] + Math.cos(ry) * o, from[1] - Math.sin(ry) * o], line = []; for (let i = 0; i < pts.length - 1; i++) { if (S.road) line.push(pts[i]); else { const w = W.ground.way(...pts[i], ...pts[i + 1], { r: 0.9 }) || [pts[i], pts[i + 1]]; line.push(...w.slice(0, -1)); } } line.push(pts.at(-1)); let length = 0; for (let i = 1; i < line.length; i++) length += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    const e = line.at(-1), p = line.at(-2), end = { x: e[0], z: e[1], ry: Math.atan2(e[0] - p[0], e[1] - p[1]) }; line.push([e[0] + Math.sin(end.ry) * 14, e[1] + Math.cos(end.ry) * 14]); const you = side(1.5), it = side(-1.5);
    /* it does not run away from a robot that cannot follow */
    W.sprint(L, line, it[0], it[1], ry, Math.min(DRIVES[L.kind].top * 0.96, DRIVES[drive].top * 1.02)); return { L, kind, name: S.name, end, start: { x: you[0], z: you[1], ry }, length, half: 5 };
  };
  C.go = (L) => W.off(L); C.rest = (L) => W.rest(L); C.stop = (L) => { L.over = true; }; C.fresh = (L) => { L.over = false; };
  C.clear = (course) => W.clear(course); C.open = () => W.open();
  C.marks = (out, reach = 1e9) => { if (C.on) for (const L of list) if (Math.abs(L.x - me.x) < reach && Math.abs(L.z - me.z) < reach) out.push({ x: L.x, z: L.z, kind: 'local' }); };
  C.dispose = () => { C.dead = true; scene.remove(group); for (const L of list) { if (!L.bot) continue; L.bot.box?.dispose(); L.bot.dispose(); } under.geometry.dispose(); under.material.dispose(); under.dispose(); freeKit(); };
  return C;
}
