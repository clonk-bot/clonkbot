/* One spare 3D studio for the whole workshop: it draws the small pictures of builds, the parts bin and the fusion
   stage, so there is never more than one WebGL context beside the main view. It goes away when nobody needs it. */
import * as THREE from 'three';
import { KEYS, STARTERS, HEX, clean, encode, buildRobot, surfaceReady } from './robot.js';

/* ---------- which pieces of a robot belong to one key of its recipe ---------- */
export const SHAPES = ['drive', 'body', 'arms', 'head', 'addon', 'face'];
export function pieces(b, key) {
  const { head, torso, drive, armL, armR } = b.nodes;
  if (key === 'drive') return [...drive.children]; if (key === 'arms') return [armL, armR]; if (key === 'face') return head.children.filter((c) => c.name === 'screen' || c.name === 'eye');
  if (!b.bare) { const p = buildRobot({ ...b.recipe, addon: 'none' }, b); b.bare = [p.nodes.head.children.length, p.nodes.torso.children.length - 2]; p.dispose(); }
  const [h, t] = b.bare; return key === 'head' ? head.children.slice(0, h) : key === 'body' ? torso.children.slice(1, t) : [...torso.children.slice(t, -2), ...head.children.slice(h)];
}

/* ---------- the shared renderer ---------- */
let studio = null, users = 0, timer = 0;
async function make() {
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.setPixelRatio(1);
  const pm = new THREE.PMREMGenerator(r), room = new RoomEnvironment(), env = pm.fromScene(room, 0.04); pm.dispose(); room.dispose?.();
  const S = { r, env: env.texture, redraw: null, lost: false, drop() { S.lost = true; env.dispose(); r.dispose(); r.forceContextLoss(); r.domElement.remove(); } };
  r.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!S.lost) { S.lost = true; if (studio?.now === S) studio = null; S.gone?.(); } }); return S;
}
/* take the studio for a while; always give it back with giveBack() */
export async function borrow() {
  users++; clearTimeout(timer); studio ||= (() => { const p = make(); p.then((s) => { p.now = s; }, () => { if (studio === p) studio = null; }); return p; })();
  try { return await studio; } catch (e) { giveBack(); throw e; }
}
export function giveBack() { users = Math.max(0, users - 1); clearTimeout(timer); if (!users) timer = setTimeout(() => { const s = studio; if (users || !s) return; studio = null; s.then((x) => x.drop(), () => {}); }, 1200); }
/* draws one frame of any size and copies it, then puts the studio back as whoever holds it had it */
export function shoot(S, scene, cam, w, h, to) {
  const size = S.r.getSize(new THREE.Vector2()), dpr = S.r.getPixelRatio(); S.r.setPixelRatio(1); S.r.setSize(w, h, false); S.r.render(scene, cam); to.drawImage(S.r.domElement, 0, 0, w, h);
  S.r.setPixelRatio(dpr); S.r.setSize(size.x, size.y, false); S.redraw?.();
}
export function daylight(S, { half = 3 } = {}) {
  const s = new THREE.Scene(); s.environment = S.env; s.environmentIntensity = 0.8; const sun = new THREE.DirectionalLight('#fff3df', 2.2); sun.position.set(4, 7.5, 6); sun.castShadow = true; sun.shadow.mapSize.setScalar(1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 4; Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 24 }); sun.target.position.set(0, 1.2, 0);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ color: '#3a2c12', opacity: 0.3 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; s.add(sun, sun.target, g); return { scene: s, sun, dispose() { g.geometry.dispose(); g.material.dispose(); sun.shadow.map?.dispose(); sun.dispose(); } };
}
export const rest = () => new Promise((r) => (globalThis.requestIdleCallback || setTimeout)(r, globalThis.requestIdleCallback ? { timeout: 300 } : 40));

/* ---------- pictures of builds ---------- */
const W = 320, H = 240, done = new Map(), wanted = new Map(); let running = false;
const digits = (r) => encode(r).slice(-9), READY = new Map(STARTERS.map((p) => [digits(p), new URL(`../assets/render/${p.name}.webp`, import.meta.url).href]));
const tint = (hex, k) => { const c = new THREE.Color(hex), w = new THREE.Color('#fffdf8'); return '#' + w.lerp(c, k).getHexString(); };
function sky(g, r) { const d = g.createLinearGradient(0, 0, 0, H), c = HEX.PAINT[r.paint]; d.addColorStop(0, '#fffdf8'); d.addColorStop(0.62, tint(c, r.paint === 'black' ? 0.12 : 0.3)); d.addColorStop(1, '#fbf7ee'); g.fillStyle = d; g.fillRect(0, 0, W, H); }
async function work() {
  if (running) return; running = true; let S = null, L = null;
  try {
    S = await borrow(); await surfaceReady(); L = daylight(S); const cam = new THREE.PerspectiveCamera(24, W / H, 0.5, 40), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); cam.position.set(0, 2.1, 9.3); cam.lookAt(0, 1.42, 0);
    while (wanted.size) {
      await rest(); if (S.lost) throw new Error('context lost'); const [k, job] = wanted.entries().next().value; wanted.delete(k); const b = buildRobot(job.recipe, { detail: 'mid' }); b.animate(1.9, { wave: 1, look: 0.1 }); b.root.rotation.y = -0.3; L.scene.add(b.root);
      sky(g, job.recipe); const tall = job.recipe.head === 'frog' ? (['none', 'wings', 'jetpack'].includes(job.recipe.addon) ? 0.6 : 1.3) : job.recipe.head === 'retro' ? (job.recipe.addon === 'dish' ? 1.3 : 0.6) : 0; cam.position.set(0, 2.1 + tall * 0.15, 9.3 + tall * 1.4); cam.lookAt(0, 1.42 + tall * 0.15, 0); shoot(S, L.scene, cam, W, H, g); L.scene.remove(b.root); b.dispose(); const url = c.toDataURL('image/webp', 0.9); done.set(k, url); if (done.size > 240) done.delete(done.keys().next().value); job.tell.forEach((f) => f(url));
    }
  } catch { for (const j of wanted.values()) j.tell.forEach((f) => f(null)); wanted.clear(); } finally { L?.dispose(); if (S) giveBack(); running = false; if (wanted.size) work(); }
}
/* the address of a picture of this build, or null in a browser that cannot draw one */
export function picture(recipe) {
  const r = clean(recipe), k = digits(r), have = READY.get(k) || done.get(k); if (have) return Promise.resolve(have);
  return new Promise((f) => { const j = wanted.get(k); if (j) j.tell.push(f); else { wanted.set(k, { recipe: r, tell: [f] }); work(); } });
}
/* an <img> that asks for its picture only when it is about to show */
const seen = globalThis.IntersectionObserver && new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { seen.unobserve(e.target); show(e.target); } }), { rootMargin: '120px' });
async function show(img) { const u = await picture(img.recipe); if (u) img.src = u; img.classList.add(u ? 'ok' : 'none'); }
export function portrait(recipe) { const i = new Image(W, H); i.alt = ''; i.decoding = 'async'; i.className = 'shot'; i.recipe = clean(recipe); const have = READY.get(digits(i.recipe)) || done.get(digits(i.recipe)); if (have) { i.src = have; i.classList.add('ok'); } else if (seen) seen.observe(i); else show(i); return i; }
