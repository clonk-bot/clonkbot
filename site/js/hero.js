/* The hero. A robot's surface is sampled into points; they drift in, gather into its shape, and the solid robot rises
   out of them behind a line of light. It follows the pointer, sheds a little dust into the wind, and a click sends it
   apart and back as the next robot. */
import * as THREE from 'three';
import { createWorld } from './world.js';
import { buildRobot, samplePoints, PRESETS, HEX } from './robot.js';
import { calm, onScreen, sleep, can3d } from './site.js';

const hero = document.querySelector('.hero'), canvas = hero.querySelector('.hero-world'), phone = matchMedia('(max-width:900px) and (orientation:portrait),(max-width:560px)');

/* ---------- the headline ---------- */
(async () => {
  const sw = hero.querySelector('.sw'), p = [...sw.querySelectorAll('span')], abc = 'abcdefghijklmnopqrstuvwxyz01'; if (calm) return;
  for (let k = 0; ; k ^= 1) {
    await sleep(4600); while (document.hidden) await sleep(1000);
    const from = p[k], to = p[k ^ 1], a = from.textContent, b = to.textContent, n = Math.max(a.length, b.length), i = document.createElement('i'); i.setAttribute('aria-hidden', 'true');
    to.classList.add('on', 'dec'); from.classList.remove('on'); sw.append(i);
    for (let f = 0; f <= n + 7; f++) { let s = ''; for (let c = 0; c < n; c++) s += f - 7 > c ? b[c] || '' : f > c ? (b[c] === ' ' ? ' ' : c < b.length ? abc[(Math.random() * abc.length) | 0] : '') : a[c] || ''; i.textContent = s; await sleep(34); }
    i.remove(); to.classList.remove('dec');
  }
})();

/* ---------- a field of small digits in the sky, left of the robot ---------- */
(() => {
  const c = hero.querySelector('.hero-glyphs'), g = c.getContext('2d'), S = 26; let w, h, on = false, px = -1e3, py = -1e3; if (calm) return;
  const size = () => { const d = Math.min(devicePixelRatio, 2); w = c.clientWidth; h = c.clientHeight; c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); g.font = '500 11px "Geist Mono", monospace'; g.textAlign = 'center'; }; size(); addEventListener('resize', size);
  hero.addEventListener('pointermove', (e) => { const r = c.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; });
  const draw = (t) => {
    if (!on) return; g.clearRect(0, 0, w, h); const wide = !phone.matches, T = t / 1000;
    for (let y = S / 2 + 60, j = 0; y < h * 0.9; y += S, j++) for (let x = S / 2, i = 0; x < w; x += S, i++) {
      const n = Math.sin(i * 0.41 + T * 0.5) + Math.sin(j * 0.63 - T * 0.37) + Math.sin((i + j) * 0.27 + T * 0.31), away = wide ? Math.min(1, Math.max(0, (Math.abs(x / w - 0.74) - 0.13) * 7)) : 1 - y / (h * 0.42);
      const near = Math.max(0, 1 - Math.hypot(x - px, y - py) / 150), a = (Math.max(0, n - 0.7) * 0.17 + near * 0.4) * Math.max(0, away); if (a < 0.02) continue;
      const left = wide && x < w * 0.45; g.fillStyle = left ? `rgba(110,84,30,${a})` : `rgba(255,255,255,${Math.min(0.9, a * 2)})`; g.fillText(((i * 7 + j * 13 + ((T * 1.5 + i * 0.37 + j * 0.71) | 0)) * 31) % 10, x, y);
    }
    setTimeout(() => requestAnimationFrame(draw), 60);
  };
  onScreen(hero, (v) => { const was = on; on = v; if (v && !was) requestAnimationFrame(draw); });
})();

/* ---------- the robot ---------- */
const VERT = `
attribute vec3 nor; attribute vec4 rnd; attribute vec3 tint; uniform float uG, uT, uPx, uCut, uBurst, uShow; varying vec3 vC; varying float vA;
vec3 flow(vec3 p, float t){ return vec3(sin(p.y*1.7+t)+sin(p.z*2.3-t*.7), sin(p.x*1.9-t*.8)+cos(p.z*1.6+t*.5), sin(p.y*2.1+t*.6)+cos(p.x*1.5-t)); }
void main(){
  float d = rnd.x*.45, g = smoothstep(0., 1., clamp((uG*1.45 - d), 0., 1.));
  vec3 far = position + nor*(1.2+rnd.y*2.6) + flow(position*.8 + rnd.xyz*3., uT*.35)*1.1 + vec3(0., rnd.z*1.2, 0.);
  vec3 p = mix(far, position + nor*.012, g); float loose = 0.;
  if (rnd.w > .992) { float life = fract(uT*.09 + rnd.x*7.); vec3 q = position + nor*life*.5 + flow(position*1.3 + vec3(life*2.2), uT*.2)*life*.34 + vec3(life*life*2.4, life*.9, 0.); p = mix(p, q, g*uShow); loose = g*uShow; vA = mix(1., sin(life*3.1416)*.55, loose); } else vA = 1.;
  p += nor*uBurst*(1.+rnd.y*2.4) + flow(position*2.+rnd.yzx, uT)*uBurst*.4;
  float above = smoothstep(uCut-.05, uCut+.02, position.y);
  vA *= mix(above, 1., loose) * mix(.0, 1., smoothstep(0., .25, uG - d*.3));
  vec4 m = modelViewMatrix*vec4(p, 1.); gl_Position = projectionMatrix*m;
  gl_PointSize = uPx*(.010+.012*rnd.y*rnd.y+(1.-g)*.012*rnd.z)*(1.-loose*.3)/-m.z;
  vC = tint*(.62 + .55*max(0., dot(normalize(nor), normalize(vec3(-.5,.8,.5)))));
  vC = mix(vC, vec3(.62,.53,.41), loose*.85); /* what blows off a standing robot is dust */
  vC = mix(vC, vec3(1.,.93,.7), smoothstep(.12, 0., abs(position.y-uCut))*.9);
}`;
const FRAG = `varying vec3 vC; varying float vA; void main(){ vec2 q = gl_PointCoord-.5; float r = dot(q,q); if (r > .25 || vA < .01) discard; gl_FragColor = vec4(vC, vA*smoothstep(.25,.12,r));
#include <colorspace_fragment>
}`;
async function robot() {
  if (!can3d()) throw new Error('this browser has no WebGL 2');
  const W = createWorld(canvas, 'road', { eye: 1.5, small: phone.matches }); await W.load('road');
  const top = 3.35, ghost = new THREE.Scene(), cache = new Map(), N = phone.matches ? 26000 : 62000, sh = W.contact(2.7), glow = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.86, 64), new THREE.MeshBasicMaterial({ color: '#ffdf9a', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })); glow.rotation.x = -Math.PI / 2; W.scene.add(sh);
  const U = { uG: { value: 0 }, uT: { value: 0 }, uPx: { value: 1000 }, uCut: { value: -1 }, uBurst: { value: 0 }, uShow: { value: 0 } }, mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false });
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), shade = W.ground.material.opacity, cast = [PRESETS[0], PRESETS[5], PRESETS[7], PRESETS[3], PRESETS[1], PRESETS[9]];
  function make(k) {
    if (cache.has(k)) return cache.get(k); const p = cast[k], bot = buildRobot(p), s = samplePoints(p, N, 3), g = new THREE.BufferGeometry(), rnd = new Float32Array(N * 4), tint = new Float32Array(N * 3);
    const col = [HEX.PAINT[p.paint], HEX.PAINT[p.accent], HEX.GLOW[p.glow], '#8a8073', '#2a241c'].map((x) => new THREE.Color(x)); for (let i = 0; i < N * 4; i++) rnd[i] = Math.random(); for (let i = 0; i < N; i++) col[s.tone[i]].toArray(tint, i * 3);
    g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); g.setAttribute('nor', new THREE.BufferAttribute(s.nor, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(rnd, 4)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; const o = { bot, pts }; cache.set(k, o); return o;
  }
  canvas.addEventListener('webglcontextlost', () => { gone = true; hero.classList.remove('is-live'); hero.classList.add('no-3d'); });
  let gone = false, k = 0, cur = make(0), stage = 'in', t0 = performance.now(), on = false, look = 0, lookY = 0, tx = 0, ty = 0, X = 0, Z = -7.2, last = 0; W.scene.add(cur.bot.root); ghost.add(cur.pts, glow);
  const place = () => { W.resize(); Z = phone.matches ? -7.3 : -7.7; X = W.at(phone.matches ? 0.5 : innerWidth < 1000 ? 0.765 : 0.735, Z); sh.position.set(X, 0.006, Z); W.aim(X, Z); U.uPx.value = canvas.height / (2 * Math.tan((W.camera.fov * Math.PI) / 360)); };
  place(); new ResizeObserver(() => { place(); if (!on) frame(performance.now()); }).observe(canvas);
  hero.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - (phone.matches ? 0.5 : 0.735)) * 1.9)); ty = ((e.clientY - r.top) / r.height - 0.4) * 1.1; }); hero.addEventListener('pointerleave', () => { tx = ty = 0; });
  const btn = hero.querySelector('.hero-next'); btn.addEventListener('click', () => { if (stage !== 'stand') return; if (calm) { swap(); frame(performance.now()); return; } stage = 'out'; t0 = performance.now(); });
  function swap() { W.scene.remove(cur.bot.root); ghost.remove(cur.pts); k = (k + 1) % cast.length; cur = make(k); W.scene.add(cur.bot.root); ghost.add(cur.pts); }
  const ease = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
  function frame(now) {
    const s = (now - t0) / 1000, T = now / 1000; let cut = 9, solid = 1; U.uBurst.value = 0;
    if (calm) { stage = 'stand'; U.uShow.value = 0; U.uG.value = 1; }
    else if (stage === 'in') { U.uG.value = Math.min(1.45, s / 2.1); cut = -0.1 + ease((s - 1.75) / 1.5) * (top + 0.2); solid = ease((s - 1.7) / 1.5); U.uShow.value = 0; if (s > 3.4) { stage = 'stand'; t0 = now; } }
    else if (stage === 'out') { const b = ease(s / 0.35); cut = top * (1 - b) - 0.1; solid = 1 - b; U.uG.value = 1.45 - ease((s - 0.25) / 0.9) * 1.45; U.uBurst.value = Math.sin(Math.min(1, s / 1.1) * Math.PI) * 0.5; if (s > 1.2) { swap(); stage = 'in'; t0 = now - 350; } }
    else { U.uG.value = 1.45; U.uShow.value = Math.min(1, s / 1.5); }
    U.uT.value = T; U.uCut.value = cut; look += (tx - look) * 0.07; lookY += (ty - lookY) * 0.07;
    const b = cur.bot, moving = stage !== 'stand'; b.animate(moving && !calm ? 1.9 : 1.9 + (calm ? 0 : s), { look: look * 0.8, lookY, wave: 1 }); const hop = b.root.children[0].position.y;
    for (const o of [b.root, cur.pts]) { o.position.set(X, 0, Z); o.rotation.y = -0.34 + look * 0.42; } sh.material.opacity = solid * (hop > 0.1 ? 0.5 : 1); W.ground.material.opacity = shade * solid;
    glow.visible = moving && cut > 0 && cut < top; glow.position.set(X, cut, Z); glow.material.opacity = 0.75;
    const r = W.renderer; plane.constant = cut; r.clippingPlanes = moving ? [plane] : []; r.autoClear = true; W.render(); if (!calm) { r.clippingPlanes = []; r.autoClear = false; const sm = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.render(ghost, W.camera); r.shadowMap.autoUpdate = sm; }
  }
  const loop = (now) => { if (!on || gone) return; last = now; frame(now); requestAnimationFrame(loop); };
  frame(t0); hero.classList.add('is-live'); hero.dataset.ready = 1; if (calm) return;
  onScreen(hero, (v) => { const was = on; on = v; if (v && !was) { if (last) t0 += performance.now() - last; requestAnimationFrame(loop); } });
}
robot().catch((e) => { console.warn('The 3D hero could not start:', e.message); hero.classList.add('no-3d'); });
