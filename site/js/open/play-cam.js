/* The camera that follows a robot: behind it while it drives, wherever you turn it otherwise, and never under the
   ground or inside a rock or a wall. */
import * as THREE from 'three';
import * as map from './map.js';
import { clamp, wrap, deckAt } from './play-drive.js';
/* how far a line of length D may run before it meets the wall of a house (1: all the way); an open door lets it through */
function houses(rooms, at, dir, D) {
  let far = 1; for (const r of rooms) {
    const ox = at.x - r.x, oz = at.z - r.z; if (Math.abs(ox) > 24 || Math.abs(oz) > 24) continue;
    const o = [ox * r.c + oz * r.s, oz * r.c - ox * r.s], q = [(dir.x * r.c + dir.z * r.s) * D, (dir.z * r.c - dir.x * r.s) * D], within = Math.abs(o[0]) < r.w && Math.abs(o[1]) < r.d;
    const span = (pad) => { let a = -1e9, b = 1e9, ia = 0, ib = 0; for (let i = 0; i < 2; i++) { const e = [r.w, r.d][i] + pad, v = Math.abs(q[i]) < 1e-4 ? 1e-4 : q[i], m = (-e - o[i]) / v, n = (e - o[i]) / v, lo = Math.min(m, n), hi = Math.max(m, n); if (lo > a) { a = lo; ia = i; } if (hi < b) { b = hi; ib = i; } } return [a, b, ia, ib]; };
    const door = (t, i) => r.door && i === 1 && o[1] + q[1] * t > 0 && Math.abs(o[0] + q[0] * t - r.door.x) < r.door.half && at.y + dir.y * D * t < r.door.top;
    const leave = () => { const [, b, , ib] = span(-0.6); return door(b, ib) ? 1 : Math.max(b, 0); };
    if (within) far = Math.min(far, leave()); else { const [a, b, ia] = span(0.45); if (a >= b || b < 0 || a > 1 || at.y + dir.y * D * Math.max(a, 0) > r.top) continue; far = Math.min(far, a > 0 && door(a, ia) ? leave() : Math.max(a, 0)); }
  } return far;
}
const roofAt = (rooms, x, z) => { for (const r of rooms) if (r.door) { const ox = x - r.x, oz = z - r.z; if (Math.abs(ox * r.c + oz * r.s) < r.w && Math.abs(oz * r.c - ox * r.s) < r.d) return r.ceil; } return 1e9; };
export function createChase(camera, { calm = false } = {}) {
  const c = { yaw: 0, pitch: 0.26, dist: 7, zoom: 7, hold: 0, kick: 0, fov: 60, pull: 1 }, at = new THREE.Vector3(), eye = new THREE.Vector3(), dir = new THREE.Vector3(); let drop = 0, fresh = true, side = 0, peek = 0;
  const tall = () => camera.aspect < 0.85;
  c.look = (dx, dy, hold = 1.6) => { c.yaw = wrap(c.yaw - dx); c.pitch = clamp(c.pitch + dy, -0.28, 1.25); c.hold = hold; };
  c.near = (k) => { c.zoom = clamp(c.zoom * k, 3.6, 22); };
  c.snap = (ry) => { c.yaw = ry; c.pitch = 0.26; c.hold = 0; c.dist = c.zoom; fresh = true; };
  /* p: where the robot is now; b: its body; aimed: the stick points somewhere, so turning is the driver's business */
  c.update = (dt, p, b, { aimed = false, boost = false, solids, rooms } = {}) => {
    const v = Math.hypot(b.vx, b.vz), k = (r) => 1 - Math.exp(-r * dt); c.hold = Math.max(0, c.hold - dt);
    if (!c.hold && v > 0.8) { const back = b.u < -0.5, d = wrap(b.ry - c.yaw), f = aimed ? clamp((Math.cos(d) + 0.75) / 1.3, 0, 1) : back ? 0 : 1; c.yaw = wrap(c.yaw + d * k((calm ? 1.6 : 2.4) * Math.min(1, v / 7) * f)); const slope = b.gx * Math.sin(b.ry) + b.gz * Math.cos(b.ry); c.pitch += (0.25 - clamp(slope, -0.4, 0.4) * 0.42 - c.pitch) * k(1.6 * Math.min(1, v / 5)); }
    const lift = 1.35, want = c.zoom * (tall() ? 1.08 : 1) + (calm ? 0 : clamp(v / 26, 0, 1) * 1.1); c.dist += (want - c.dist) * k(5);
    if (fresh) { at.set(p.x, p.y + lift, p.z); drop = at.y; } at.x = p.x; at.z = p.z; drop += (p.y + lift - drop) * (fresh ? 1 : k(b.air ? 5 : 12)); at.y = drop;
    const cp = Math.cos(c.pitch), D = c.dist; dir.set(-Math.sin(c.yaw) * cp, Math.sin(c.pitch), -Math.cos(c.yaw) * cp);
    /* walk out from the robot; stop short of a hill, a wall or a big rock */
    let free = 1; for (let i = 1; i <= 8; i++) { const t = i / 8, x = at.x + dir.x * D * t, y = at.y + dir.y * D * t, z = at.z + dir.z * D * t; if (y < map.heightAt(x, z) + 0.35) { const up = map.heightAt(x, z) + 0.35 - y; if (up > 1.6) { free = Math.min(free, (i - 1) / 8); break; } } }
    if (solids) for (const s of solids(at.x + dir.x * D * 0.5, at.z + dir.z * D * 0.5, D * 0.5 + 0.6)) { if (s.r < 0.8) continue; const ox = at.x - s.x, oz = at.z - s.z, R = s.r + 0.35, A = (dir.x * dir.x + dir.z * dir.z) * D * D, B = 2 * (ox * dir.x + oz * dir.z) * D, C = ox * ox + oz * oz - R * R; if (C <= 0) continue; const q = B * B - 4 * A * C; if (q <= 0) continue; const t = (-B - Math.sqrt(q)) / (2 * A); if (t > 0 && t < free && at.y + dir.y * D * t < (s.top ?? 99) + 0.4) free = t; }
    const hard = rooms ? houses(rooms, at, dir, D) : 1;
    free = Math.max(free, 1.9 / D); if (hard < free) { free = Math.max(hard, 0.12); c.pull = Math.min(c.pull, free); } c.pull = fresh || free < c.pull ? c.pull + (free - c.pull) * (fresh ? 1 : k(16)) : c.pull + (free - c.pull) * k(2.6);
    eye.copy(at).addScaledVector(dir, D * c.pull); if (solids) for (const s of solids(eye.x, eye.z, 0.8)) { const dx = eye.x - s.x, dz = eye.z - s.z, d = Math.hypot(dx, dz) || 0.01; if (eye.y < (s.top ?? 99) + 0.3 && d < s.r + 0.45) { eye.x = s.x + dx / d * (s.r + 0.45); eye.z = s.z + dz / d * (s.r + 0.45); } }
    if (hard < 1) eye.y += Math.max(0, 3 - D * c.pull) * 0.9;
    /* over the brow of a hill: rise until the robot's body is in sight */
    let need = 0; const low = p.y + 0.45; for (let i = 2; i <= 7; i++) { const t = i / 8, g = map.heightAt(at.x + (eye.x - at.x) * t, at.z + (eye.z - at.z) * t) + 0.12; need = Math.max(need, low + (g - low) / t - eye.y); } need = Math.min(need, 5); peek += (need - peek) * (fresh ? 1 : k(need > peek ? 9 : 3)); eye.y += peek;
    eye.y = Math.max(eye.y, map.heightAt(eye.x, eye.z) + 0.8, map.waterAt(eye.x, eye.z) + 0.5, deckAt(eye.x, eye.z) + 0.55);
    if (rooms) eye.y = Math.min(eye.y, roofAt(rooms, eye.x, eye.z));
    side += ((calm ? 0 : clamp(b.yr * v * 0.0011, -0.035, 0.035)) - side) * k(4);
    const base = tall() ? 66 : camera.aspect > 1.9 ? 50 : 55, f = base + (calm ? 0 : clamp((v - 12) / 14, 0, 1) * 7 + (boost ? 4 : 0)); c.fov += (f - c.fov) * (fresh ? 1 : k(4));
    camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(at.x, at.y + (tall() ? 0.55 : 0.4), at.z); if (side) camera.rotateZ(-side); if (Math.abs(camera.fov - c.fov) > 0.02) { camera.fov = c.fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld(); fresh = false;
  };
  return c;
}
