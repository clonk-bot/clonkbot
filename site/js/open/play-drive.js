/* How a robot moves over the island. Plain numbers, no three.js, one fixed step at a time, so the same input always
   gives the same run and a whole drive can be tested without drawing anything.
   A heading of ry looks along (sin ry, cos ry), like the roads and gates in map.js. */
import * as map from './map.js';
export const TICK = 1 / 60, TALL = 1.9, FASTEST = 26, RADIUS = 0.62;
const G = 15, TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, wrap = (a) => a - TAU * Math.round(a / TAU);

/* top and boosted speed in m/s; ground: the share of top speed each surface leaves; climb: the steepest grade it holds */
export const DRIVES = {
  wheels: { top: 20, fast: 26, acc: 9.5, turn: 2.05, yaw: 9, grip: 5.2, hill: 0.45, climb: 0.85, jump: 5.8, wade: 0.8, pivot: 0.55, ground: { asphalt: 1, paving: 0.95, dirt: 0.92, grass: 0.76, leaves: 0.72, sand: 0.6, rock: 0.66, water: 0.5 }, says: 'Fastest on asphalt' },
  hover: { top: 19, fast: 25, acc: 7.2, turn: 2.2, yaw: 6, grip: 1.9, hill: 0.5, climb: 0.8, jump: 6.2, wade: 1.1, pivot: 1, ground: { asphalt: 1, paving: 1, dirt: 1, grass: 0.97, leaves: 0.95, sand: 0.97, rock: 0.88, water: 0.92 }, says: 'Glides over anything, slides in bends' },
  treads: { top: 15, fast: 22, acc: 10.5, turn: 2.1, yaw: 9, grip: 9, hill: 0.25, climb: 1.15, jump: 5.4, wade: 1, pivot: 1, ground: { asphalt: 1, paving: 1, dirt: 1, grass: 0.98, leaves: 0.97, sand: 0.94, rock: 0.92, water: 0.6 }, says: 'Hardly slows down off the road' },
  legs: { top: 13, fast: 21, acc: 15, turn: 3.3, yaw: 13, grip: 12, hill: 0.2, climb: 1.3, jump: 7.6, wade: 1.05, pivot: 1, ground: { asphalt: 1, paving: 1, dirt: 1, grass: 0.97, leaves: 0.95, sand: 0.86, rock: 0.96, water: 0.55 }, says: 'Turns on the spot, jumps the highest' },
};
/* planks over water: a run of boards from (x, z) along (dx, dz), then a wider head; ramp: metres of sloping boards before it.
   The same numbers as the pier and the jetty that land-build.js draws. */
export const DECKS = [
  { x: 361, z: 375, dx: 0.6, dz: 0.8, y: 2.25, half: 2.2, long: 52, head: 5, end: 58.2, ramp: 1.8, rail: true },
  { x: -62, z: -177.5, dx: 0, dz: -1, y: 6.95, half: 1.15, long: 27, head: 2.6, end: 29.9, ramp: 2.6, rail: false },
  { x: -15.916, z: -11.577, dx: -0.65938, dz: -0.7518, y: 12.08, half: 3.2, long: 1.9, head: 6.8, aside: -1.6, end: 11, ramp: 0.4, rail: false }, /* the workshop's floor */
].map((d) => ({ ...d, foot: map.heightAt(d.x - d.dx * d.ramp, d.z - d.dz * d.ramp) }));
/* the boards at a point, or -99 */
/* the boards laid over the grass to South beach, as land-props.js draws them: a hand above the ground */
export const WALK = { a: [41, 431], b: [43.4, 458], half: 0.98, lift: 0.12, mid: (t) => 41 + 2.4 * t + 0.5 * Math.sin(t * 5) };
const laid = (x, z) => x > 39 && x < 45.5 && z > WALK.a[1] && z < WALK.b[1];
export function deckAt(x, z) { if (laid(x, z)) return Math.abs(x - WALK.mid((z - WALK.a[1]) / 27)) < WALK.half ? map.heightAt(x, z) + WALK.lift : -99; for (const d of DECKS) { const px = x - d.x, pz = z - d.z, l = px * d.dx + pz * d.dz; if (l < -d.ramp || l > d.end) continue; if (l > d.long ? Math.abs(px * d.dz - pz * d.dx - (d.aside || 0)) > d.head : Math.abs(px * d.dz - pz * d.dx) > d.half) continue; return l < 0 ? mix(d.y, d.foot, -l / d.ramp) : d.y; } return -99; }
const NONE = () => [];
export const idle = () => ({ aim: null, push: 0, throttle: 0, steer: 0, boost: false, jump: false });

/* solids(x, z, r) gives the round things to bump into; tell(name, detail) hears what happened */
export function createBody(kind, { solids = NONE, tell = () => {} } = {}) {
  const P = DRIVES[kind], b = { kind, P, x: 0, y: 0, z: 0, ry: 0, vx: 0, vy: 0, vz: 0, u: 0, slip: 0, yr: 0, air: false, airTime: 0, surface: 'paving', depth: -9, boost: 1, boosting: false, wet: 0, dist: 0, gx: 0, gz: 0, bump: 0, held: false };
  let jam = 0, dodge = 0, way = 1, spent = false, safe = [], since = 0, held = false, floorTop = -99;
  const g2 = { x: 0, z: 0 };
  function grade(x, z) { g2.x = (map.heightAt(x + 0.9, z) - map.heightAt(x - 0.9, z)) / 1.8; g2.z = (map.heightAt(x, z + 0.9) - map.heightAt(x, z - 0.9)) / 1.8; return g2; }
  /* the height it stands at: a mean of where its feet are, so that seams in the ground do not rattle it */
  function floor(x, z) {
    const h = map.heightAt(x, z), n = (h * 2 + map.heightAt(x + 0.4, z) + map.heightAt(x - 0.4, z) + map.heightAt(x, z + 0.4) + map.heightAt(x, z - 0.4)) / 6; let y = Math.max(n, h - 0.02);
    if (kind === 'hover') y = Math.max(y, map.waterAt(x, z)); const d = deckAt(x, z); return Math.max(y, floorTop, b.y > d - 0.55 ? d : -99);
  }
  const planks = () => { const d = deckAt(b.x, b.z); return d > -90 && b.y > d - 0.55 && d > map.heightAt(b.x, b.z) - 0.05; };
  /* the rail keeps it on the pier; from the water or the sand it cannot pass through the boards */
  function rails() { for (const d of DECKS) { if (d.aside) continue; const px = b.x - d.x, pz = b.z - d.z, l = px * d.dx + pz * d.dz; if (l < 0 || l > d.end) continue; const s = px * d.dz - pz * d.dx, w = l > d.long ? d.head : d.half, on = b.y > d.y - 0.55; let to = s; if (on) { if (d.rail && l < d.long && Math.abs(s) < d.half + 0.3) to = clamp(s, 0.5 - d.half, d.half - 0.5); else if (d.rail && l >= d.long && Math.abs(s) < d.head) { to = clamp(s, 1 - d.head, d.head - 1); const m = clamp(l, Math.abs(s) > d.half - 0.4 ? d.long + 1 : 0, d.end - 0.9) - l, v = b.vx * d.dx + b.vz * d.dz; if (m) { b.x += d.dx * m; b.z += d.dz * m; if (v * m < 0) { b.vx -= d.dx * v; b.vz -= d.dz * v; } } } } else if (b.y > d.y - 2.2 && Math.abs(s) < w + 0.5) to = Math.sign(s || 1) * (w + 0.5); if (to === s) continue; const k = to - s, v = b.vx * d.dz - b.vz * d.dx; b.x += d.dz * k; b.z -= d.dx * k; if (v * k < 0) { b.vx -= d.dz * v; b.vz += d.dx * v; } } }
  function place(x, z, ry = 0) { floorTop = -99; Object.assign(b, { x, z, ry, vx: 0, vy: 0, vz: 0, u: 0, slip: 0, yr: 0, air: false, airTime: 0, wet: 0, boosting: false, depth: map.depthAt(x, z), surface: map.surfaceAt(x, z) }); b.y = 99; b.y = floor(x, z); if (planks()) b.depth = -1; const g = grade(x, z); b.gx = g.x; b.gz = g.z; /* set down in deep water: the way ashore leads to where it last stood dry */ if (b.depth < 0.2) safe = [[x, z]]; else if (!safe.length) safe = [[0, 14]]; since = 0; }
  /* back on dry land where it last stood well, looking inland */
  function ashore() { let [x, z] = safe[0] || [0, 14]; const l = map.waterAt(b.x, b.z) !== map.SEA, ry = l ? Math.atan2(x - map.LAKE.x, z - map.LAKE.z) : Math.atan2(-x, -z); place(x, z, ry); tell('ashore'); }

  function tick(i, dt = TICK) {
    if (b.held) i = idle();
    /* wedged between things while the stick still pushes: it backs out sideways, the other way each time */
    if (dodge > 0 && i.aim != null && i.push > 0.3) { dodge -= dt; i = { ...i, aim: i.aim + way * 1.9 }; } else dodge = 0;
    if (b.wet > 0) { /* too deep: it stops softly, then goes back to the shore */
      b.wet += dt; const k = Math.exp(-3.4 * dt); b.vx *= k; b.vz *= k; b.x += b.vx * dt; b.z += b.vz * dt; b.u *= k; b.depth = map.depthAt(b.x, b.z); b.y = mix(b.y, Math.max(map.heightAt(b.x, b.z), map.waterAt(b.x, b.z) - 1.15), 1 - Math.exp(-4 * dt)); b.air = false; b.boosting = false; if (b.wet > 1.15) ashore(); return;
    }
    const wood = planks(), surf = b.surface = wood ? 'paving' : map.surfaceAt(b.x, b.z), soft = P.ground[surf], g = grade(b.x, b.z); if (wood && !laid(b.x, b.z)) g.x = g.z = 0; b.gx = g.x; b.gz = g.z;
    const steep = Math.hypot(g.x, g.z), over = Math.max(0, steep - P.climb);
    /* boost: a small tank that fills up again by itself */
    const asks = i.boost && (i.push > 0.2 || i.throttle > 0.2); if (!i.boost) spent = false; b.boosting = asks && !spent && b.boost > 0; if (b.boosting) { b.boost = Math.max(0, b.boost - dt / 2.8); if (!b.boost) spent = true; } else b.boost = Math.min(1, b.boost + dt / 9);
    const deep = clamp(1 - (b.depth - 0.2) / 1.1, 0.25, 1), top = Math.min(FASTEST, (b.boosting ? P.fast * mix(soft, 1, 0.45) : P.top * soft) * deep);
    /* steering: towards a direction (stick) or left and right (keys) */
    let go, turn; const rate = P.turn * (1 - 0.42 * clamp(Math.abs(b.u) / FASTEST, 0, 1)) * (b.air ? 0.45 : 1);
    if (i.aim != null) { const d = wrap(i.aim - b.ry); go = i.push * (Math.abs(d) < 0.7 ? 1 : clamp(1.35 - Math.abs(d) * 0.75, P.pivot === 1 ? 0.12 : 0.26, 1)); turn = i.push > 0.05 ? clamp(d * 3.4, -rate, rate) : 0; }
    else { go = i.throttle; const bite = Math.max(P.pivot, clamp(Math.abs(b.u) / 4, 0, 1)); turn = -i.steer * rate * bite * (b.u < -0.6 ? -1 : 1); }
    b.yr += (turn - b.yr) * (1 - Math.exp(-P.yaw * dt)); b.ry = wrap(b.ry + b.yr * dt);
    const fx = Math.sin(b.ry), fz = Math.cos(b.ry); let u = b.vx * fx + b.vz * fz, w = b.vx * fz - b.vz * fx;
    if (!b.air) {
      w *= Math.exp(-P.grip * (surf === 'sand' || surf === 'leaves' ? 0.75 : 1) * dt);
      const want = go >= 0 ? go * top : go * Math.min(7, top * 0.45), up = fx * g.x + fz * g.z;
      if (Math.abs(want) < 0.05) { const s = 8 * dt; u = Math.abs(u) <= s ? 0 : u - Math.sign(u) * s; }
      else if (u * want < 0) u += Math.sign(want) * 20 * dt;
      else if (Math.abs(u) < Math.abs(want)) u += Math.sign(want) * Math.min(Math.abs(want) - Math.abs(u), P.acc * (b.boosting ? 1.7 : 1) * (1.15 - 0.85 * Math.abs(u / want)) * dt * (over > 0 && up * want > 0 ? clamp(1 - over * 2.2, 0.15, 1) : 1));
      else u -= Math.sign(u) * Math.min(Math.abs(u) - Math.abs(want), 7 * dt);
      if (u !== 0 || steep > P.climb * 0.8) u -= 9.8 * up * P.hill * dt;
      b.vx = fx * u + fz * w; b.vz = fz * u - fx * w;
      if (over > 0) { const s = 12 * Math.min(over, 1) * dt / steep; b.vx -= g.x * s; b.vz -= g.z * s; }
      if (b.depth > 0.2 && kind !== 'hover') { const k = Math.exp(-(b.depth - 0.2) * 1.6 * dt); b.vx *= k; b.vz *= k; }
    } else { u += clamp(go * top - u, -4 * dt, 4 * dt); w *= Math.exp(-0.6 * dt); b.vx = fx * u + fz * w; b.vz = fz * u - fx * w; }
    const v = Math.hypot(b.vx, b.vz); if (v > FASTEST) { b.vx *= FASTEST / v; b.vz *= FASTEST / v; }
    b.x += b.vx * dt; b.z += b.vz * dt; b.dist += u * dt; b.bump = Math.max(0, b.bump - dt * 3);

    /* round things: it slides past them, and a square hit turns it to one side */
    floorTop = -99; let touch = false;
    for (const s of solids(b.x, b.z, RADIUS + 1)) {
      const dx = b.x - s.x, dz = b.z - s.z, d = Math.hypot(dx, dz) || 0.001, gap = d - s.r - RADIUS; if (gap >= 0) continue; const topY = s.top ?? 99;
      if (b.y >= topY - 0.3) { if (d < s.r + 0.25) floorTop = Math.max(floorTop, topY); continue; }
      const nx = dx / d, nz = dz / d; b.x -= nx * gap; b.z -= nz * gap; const hit = b.vx * nx + b.vz * nz; if (hit < 0) { b.vx -= nx * hit * 1.12; b.vz -= nz * hit * 1.12; if (hit < -4 && b.bump <= 0) tell('bump', -hit); if (hit < -1.5) b.bump = 1;
        const face = fx * nx + fz * nz, wish = i.aim == null ? face : Math.sin(i.aim) * nx + Math.cos(i.aim) * nz; if (wish < -0.2) touch = true; if (face < -0.25 && wish < -0.2 && go > 0.1 && (i.aim == null || Math.abs(wrap(i.aim - b.ry)) < 1)) { const side = dodge > 0 || jam > 0.35 ? way : (way = fz * nx - fx * nz >= 0 ? 1 : -1); b.ry = wrap(b.ry + side * 2.4 * dt * Math.min(1, -face * 1.2)); b.vx += nz * side * 3 * dt; b.vz -= nx * side * 3 * dt; } }
    }
    rails();
    if (touch && Math.hypot(b.vx, b.vz) < 2) jam += dt; else jam = Math.max(0, jam - dt * 0.5); if (jam > 0.9) { jam = 0; way = -way; dodge = 0.95; }
    /* up and down */
    const f = floor(b.x, b.z), g3 = grade(b.x, b.z); if (planks() && !laid(b.x, b.z)) g3.x = g3.z = 0; const rise = b.vx * g3.x + b.vz * g3.z;
    if (i.jump && !held && !b.air) { b.air = true; b.airTime = 0; b.vy = Math.max(rise, 0) * 0.6 + P.jump; tell('jump'); }
    held = i.jump;
    if (!b.air) {
      const T = 0.16, next = b.y + b.vy * T - 0.5 * G * T * T, there = floor(b.x + b.vx * T, b.z + b.vz * T); if (next - there > 0.2 && b.vy > -6) { b.air = true; b.airTime = 0; } else { b.vy = rise; b.y = f; }
    }
    if (b.air) { b.airTime += dt; b.vy -= G * dt; b.y += b.vy * dt; if (b.y <= f) { b.y = f; b.air = false; tell('land', { fall: Math.max(0, rise - b.vy), time: b.airTime }); b.vy = rise; } }
    b.depth = planks() ? -1 : map.depthAt(b.x, b.z); b.u = b.vx * Math.sin(b.ry) + b.vz * Math.cos(b.ry); b.slip = b.vx * Math.cos(b.ry) - b.vz * Math.sin(b.ry);
    if (b.depth > P.wade && (!b.air || b.y < map.waterAt(b.x, b.z) - 1)) { b.wet = dt; tell('splash', Math.hypot(b.vx, b.vz)); }
    if ((since += dt) > 0.3 && !b.air && b.depth < -0.35 && deckAt(b.x, b.z) < -90 && steep < 0.5 && b.bump <= 0) { since = 0; safe.push([b.x, b.z]); if (safe.length > 7) safe.shift(); }
  }
  return Object.assign(b, { place, tick, floorAt: floor, fill(n) { b.boost = Math.min(1, b.boost + n); } });
}
