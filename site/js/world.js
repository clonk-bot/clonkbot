/* Real places, photographed under real suns. A world is a flat backdrop, the light of the same panorama, and a ground
   that catches shadows, all seen from one matching camera, so a robot stands in it as if it had been there.
   Panoramas: Poly Haven, CC0. */
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { WORLDS } from './worlds.js';
export { WORLDS };
const BASE = new URL('../assets/world/', import.meta.url).href, RAD = Math.PI / 180, IMG = 16 / 9;

export function createWorld(canvas, id = 'road', opt = {}) {
  const small = opt.small ?? Math.min(innerWidth, innerHeight) < 700;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: !!opt.alpha, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.preserve });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, IMG, 0.1, 120);
  const sun = new THREE.DirectionalLight('#fff3df', 3.6); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3; Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 40 }); scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ color: '#1a1710', opacity: 0.5 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const pm = new THREE.PMREMGenerator(renderer), envs = new Map(), W = { id: null };
  let cur = null, tex = null, dead = false;

  /* a soft dark patch right under a robot, where the sky cannot reach */
  const blob = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), d = g.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, 'rgba(18,15,10,.85)'); d.addColorStop(0.45, 'rgba(18,15,10,.5)'); d.addColorStop(1, 'rgba(18,15,10,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  function contact(size = 2.4) { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.006; m.renderOrder = 1; return m; }

  function resize() {
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height; if (!w || !h) return;
    renderer.setPixelRatio(opt.dpr ?? Math.min(devicePixelRatio || 1, small ? 1.75 : 2)); renderer.setSize(w, h, false); frame(w / h);
  }
  /* the picture covers the canvas, and the camera sees exactly the part of it that shows; opt.crop leaves out that much of its top */
  function frame(shape) {
    if (!cur) return; const c = opt.crop || 0, a = shape * (1 - c), t = Math.tan((cur.vfov * RAD) / 2); camera.aspect = a; camera.fov = 2 * Math.atan(a > IMG ? (t * IMG) / a : t) / RAD; if (c) camera.setViewOffset(shape, 1 / (1 - c), 0, c / (1 - c), shape, 1); else camera.clearViewOffset();
    if (tex) { const h = a > IMG ? IMG / a : 1, w = a > IMG ? 1 : a / IMG; tex.repeat.set(w, h * (1 - c)); tex.offset.set((1 - w) / 2, (1 - h) / 2); }
    camera.position.set(0, opt.eye ?? 2.05, 0); camera.rotation.set(cur.pitch * RAD, 0, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  const pics = new THREE.TextureLoader(), hdrs = new HDRLoader();
  /* Shows a world. With opt.alpha the canvas stays clear and the page shows the picture itself. */
  async function load(next) {
    const c = WORLDS[next]; W.id = next;
    const [p, e] = await Promise.all([opt.alpha ? null : pics.loadAsync(BASE + next + (small ? '-m' : '') + '.webp'), envs.get(next) || hdrs.loadAsync(BASE + next + '.bin').then((h) => { h.mapping = THREE.EquirectangularReflectionMapping; const x = pm.fromEquirectangular(h).texture; h.dispose(); envs.set(next, x); return x; })]);
    if (dead || W.id !== next) return; cur = c; if (p) { p.colorSpace = THREE.SRGBColorSpace; tex?.dispose(); tex = p; scene.background = p; }
    scene.environment = e; scene.environmentIntensity = c.env ?? 0.62; scene.environmentRotation.set(0, (c.u0 - 0.25) * Math.PI * 2, 0);
    const el = c.sunEl * RAD, az = c.sunAz * RAD; W.sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); aim(0, -7.5); sun.intensity = c.sun ?? 3.6; ground.material.opacity = c.shade ?? 0.5; resize();
  }
  /* keeps the shadow map centred on what matters */
  function aim(x, z) { if (!W.sunDir) return; sun.target.position.set(x, 1, z); sun.position.copy(W.sunDir).multiplyScalar(16).add(sun.target.position); }
  /* world x that lands at the fraction fx (0..1) of the canvas's width, z units ahead */
  function at(fx, z) { const t = Math.tan((camera.fov * RAD) / 2) * camera.aspect; return (fx * 2 - 1) * t * -z; }
  const render = () => renderer.render(scene, camera);
  function dispose() { dead = true; envs.forEach((e) => e.dispose()); tex?.dispose(); renderer.dispose(); }
  return Object.assign(W, { renderer, scene, camera, sun, ground, contact, load, resize, aim, at, render, dispose });
}
