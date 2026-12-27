/* What a robot is made of: sprayed steel, cast aluminium, brass, rubber and glass that have been outside for a while.
   Two small tiles made from CC0 scans (ambientCG, see tools/robot_maps.py) carry scratches, chips and rain streaks; the
   bake in robot-kit.js says where edges, seams and low places are. Paint chips to primer and steel along edges, dust
   settles on top and near the ground, and grime stays in the gaps. All of it is standard PBR underneath. */
import * as THREE from 'three';

const BASE = new URL('../assets/robot/', import.meta.url).href;
const flat = (rgb) => { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = rgb; g.fillRect(0, 0, 4, 4); return c; };
let maps = null, loaded = null;
/* a plain stand-in is used until a tile has arrived, so a robot can always be drawn */
export function tiles() {
  if (maps) return maps; const make = (rgb) => { const t = new THREE.CanvasTexture(flat(rgb)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }; maps = { wear: make('rgb(110,204,110)'), relief: make('rgb(128,128,255)') };
  const load = (k) => new Promise((ok) => { const i = new Image(); i.onload = () => { const t = maps[k]; t.dispose(); t.image = i; t.needsUpdate = true; ok(); }; i.onerror = () => ok(); i.src = BASE + k + '.webp'; }); loaded = Promise.all([load('wear'), load('relief')]); return maps;
}
/* resolves when robots have their real surface, for pictures that are drawn only once */
export const surfaceReady = () => { tiles(); return loaded; };

const VERT_HEAD = `attribute vec4 aW; varying highp vec3 vP; varying vec3 vN0; varying vec4 vW;
#ifdef PALETTE
uniform vec3 uPal[KINDS]; uniform vec4 uSurfs[KINDS]; varying vec3 vBase; varying vec4 vSurf; varying float vLit;
#endif
`;
const VERT = `vP = position; vN0 = normal; vW = aW;
#ifdef USE_INSTANCING
vP += vec3(0.0, 0.0, float(gl_InstanceID) * 0.37);
#endif
#ifdef PALETTE
{ int k = int(aW.w * 255.0 + 0.5); vBase = uPal[k]; vSurf = uSurfs[k]; vLit = k == 6 || k == 10 || k == 11 ? 1.0 : 0.0; }
#endif
`;
const FRAG_HEAD = `uniform sampler2D uWear, uRelief; varying highp vec3 vP; varying vec3 vN0; varying vec4 vW; float wRough, wMetal, wAo; vec3 wBump;
#ifdef PALETTE
varying vec3 vBase; varying vec4 vSurf; varying float vLit;
#else
uniform vec4 uSurf;
#endif
`;
/* surf: roughness, metal, painted, how much dust it holds */
const FRAG = `{
#ifdef PALETTE
  vec3 base = vBase; vec4 su = vSurf;
#else
  vec3 base = diffuse; vec4 su = uSurf;
#endif
  highp vec3 px = dFdx(vP), py = dFdy(vP); vec3 an = abs(vN0), T, B; highp vec2 q, gx, gy;
  if (an.x > an.y && an.x > an.z) { q = vP.zy; gx = px.zy; gy = py.zy; T = vec3(0.,0.,1.); B = vec3(0.,1.,0.); }
  else if (an.y > an.z) { q = vP.xz; gx = px.xz; gy = py.xz; T = vec3(1.,0.,0.); B = vec3(0.,0.,1.); }
  else { q = vP.xy; gx = px.xy; gy = py.xy; T = vec3(1.,0.,0.); B = vec3(0.,1.,0.); }
  vec3 big = textureGrad(uWear, q * 0.43 + 0.31, gx * 0.43, gy * 0.43).rgb;
#ifdef LITE
  vec3 fin = big; vec2 nm = vec2(0.0);
#else
  vec3 fin = textureGrad(uWear, q * 1.35, gx * 1.35, gy * 1.35).rgb; vec2 nm = textureGrad(uRelief, q * 2.7 + 0.17, gx * 2.7, gy * 2.7).xy * 2.0 - 1.0;
#endif
  float edge = vW.x, open = vW.y, dirt = vW.z, up = max(vN0.y, 0.0);
  /* paint gives way first on edges, and here and there on a flat face */
  float need = 1.0 - edge * edge * (0.25 + 0.75 * big.r) * 0.95 - 0.006 - 0.022 * smoothstep(0.82, 1.0, big.r) - 0.04 * dirt * big.r;
  float bare = smoothstep(need, need + 0.03, fin.r) * su.z, prim = smoothstep(need - 0.07, need - 0.04, fin.r) * su.z;
  float rust = smoothstep(0.55, 0.95, big.b) * 0.8;
  vec3 col = base * (0.93 + 0.14 * big.g) * (1.0 + 0.05 * (fin.b - 0.5));
  col = mix(col, col * 1.04 + 0.018, su.z * up * 0.8);
  col = mix(col, mix(col * 0.55, vec3(0.20, 0.17, 0.145), 0.65), prim);
  col = mix(col, mix(vec3(0.42, 0.40, 0.375), vec3(0.16, 0.068, 0.028), rust), bare);
  wMetal = mix(su.y, 0.95 - 0.7 * rust, bare); wRough = su.x * (0.35 + 0.8 * fin.g);
  wRough = mix(wRough, 0.42 + 0.35 * rust, bare); wRough = mix(wRough, 0.7, prim * (1.0 - bare));
  /* metal: edges polished by use, sheltered places gone dull */
  float m = su.y * (1.0 - su.z); col *= 1.0 + m * (edge * 0.45 - (1.0 - open) * 0.45 - 0.25 * smoothstep(0.55, 1.0, big.b)); wRough = clamp(wRough + m * ((1.0 - open) * 0.25 + 0.16 * (big.b - 0.5) - edge * 0.14), 0.05, 1.0);
  /* rain leaves streaks, gaps keep grime, dust lies on top and low down */
  float grime = smoothstep(0.35, 1.0, (1.0 - open) * 1.15 + (big.b - 0.5) * 0.5 * (1.0 - up)) * min(1.0, su.w * 1.4);
  col = mix(col, col * vec3(0.30, 0.255, 0.21), grime * 0.75); wRough = mix(wRough, 0.9, grime * 0.6);
  float dust = smoothstep(0.2, 1.1, dirt * (0.32 + 0.85 * big.r + 0.45 * fin.b)) * 0.74 * min(su.w, 1.1);
  col = mix(col, vec3(0.335, 0.262, 0.18) * (0.8 + 0.4 * fin.g), dust); wRough = mix(wRough, 0.95, dust); wMetal *= 1.0 - max(dust, grime * 0.5);
  wAo = open * open * 0.35 + open * 0.65; col *= mix(0.62, 1.0, open); diffuseColor.rgb = col;
  /* scratches and orange peel tilt the surface: carried from the part's own space into view space */
  float k = mix(0.3, 0.6, su.y) * (1.0 - dust); vec3 d = (T * nm.x + B * nm.y) * k; highp float a = dot(px, px), b = dot(px, py), c = dot(py, py), t = a * c - b * b; highp float u = dot(d, px), v = dot(d, py);
  wBump = t > 1e-18 ? -(dFdx(vViewPosition) * ((u * c - v * b) / t) + dFdy(vViewPosition) * ((a * v - b * u) / t)) : vec3(0.0);
}
`;
export class Worn extends THREE.MeshStandardMaterial {
  constructor(look = {}) { super(); this.look = look; }
  copy(o) { super.copy(o); this.look = o.look; return this; }
  customProgramCacheKey() { return 'worn' + (this.look.pal ? 'P' + this.look.pal.length : '') + (this.look.lite ? 'L' : ''); }
  onBeforeCompile(s) {
    const l = this.look, t = tiles(); s.uniforms.uWear = { value: t.wear }; s.uniforms.uRelief = { value: t.relief }; if (l.pal) { s.uniforms.uPal = { value: l.pal }; s.uniforms.uSurfs = { value: l.surfs }; } else s.uniforms.uSurf = { value: l.surf };
    const def = (l.pal ? '#define PALETTE\n#define KINDS ' + l.pal.length + '\n' : '') + (l.lite ? '#define LITE\n' : '');
    s.vertexShader = def + VERT_HEAD + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT);
    if (l.pal) s.vertexShader = s.vertexShader.replace('#include <skinning_pars_vertex>', BONE).replace('#include <skinbase_vertex>', '#ifdef USE_SKINNING\nmat4 one = bindMatrixInverse * getBoneMatrix(skinIndex.x) * bindMatrix;\n#endif').replace('#include <skinnormal_vertex>', '#ifdef USE_SKINNING\nobjectNormal = (one * vec4(objectNormal, 0.0)).xyz;\n#endif').replace('#include <skinning_vertex>', '#ifdef USE_SKINNING\ntransformed = (one * vec4(transformed, 1.0)).xyz;\n#endif');
    s.fragmentShader = def + FRAG_HEAD + s.fragmentShader.replace('#include <map_fragment>', FRAG).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = wMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + wBump);').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= wAo; reflectedLight.indirectSpecular *= wAo;').replace('#include <emissivemap_fragment>', LAMP + (l.pal ? 'totalEmissiveRadiance = vBase * vLit * 2.6 * lamp;' : 'totalEmissiveRadiance *= lamp;'));
  }
}
/* a lamp is brightest where you look straight into it, and its lens is ribbed */
const LAMP = 'float lamp = max(dot(normal, normalize(vViewPosition)), 0.0); lamp = (0.12 + 1.15 * lamp * lamp * lamp) * (0.78 + 0.22 * smoothstep(-0.2, 0.2, sin(vP.x * 330.0)));\n';
/* every corner of a merged robot follows exactly one joint, so one lookup is enough */
const BONE = `#ifdef USE_SKINNING
uniform mat4 bindMatrix; uniform mat4 bindMatrixInverse; uniform highp sampler2D boneTexture;
mat4 getBoneMatrix(const in float i) { int w = textureSize(boneTexture, 0).x, j = int(i) * 4, x = j % w, y = j / w; return mat4(texelFetch(boneTexture, ivec2(x, y), 0), texelFetch(boneTexture, ivec2(x + 1, y), 0), texelFetch(boneTexture, ivec2(x + 2, y), 0), texelFetch(boneTexture, ivec2(x + 3, y), 0)); }
#endif`;

/* the glass over a face: black behind, a real reflection in front, and a film of dust and wiped marks on it */
class Glass extends THREE.MeshStandardMaterial {
  customProgramCacheKey() { return 'robotglass'; }
  onBeforeCompile(s) {
    s.uniforms.uWear = { value: tiles().wear }; s.fragmentShader = 'uniform sampler2D uWear;\n' + s.fragmentShader.replace('#include <map_fragment>', `vec3 fg = texture2D(uWear, vEmissiveMapUv * vec2(0.62, 0.45) + 0.2).rgb; vec2 rimd = abs(vEmissiveMapUv - 0.5) * 2.0; float rim = max(rimd.x, rimd.y), film = smoothstep(0.3, 1.0, fg.b) * 0.014 + smoothstep(0.8, 1.0, rim) * 0.035 * fg.r + 0.006; diffuseColor.rgb = vec3(0.62, 0.55, 0.46) * film;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.05 + 0.2 * smoothstep(0.55, 1.0, fg.g) + film * 1.5;').replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= 1.4;');
  }
}
export const glass = (t) => new Glass({ color: '#050505', emissive: '#fff', emissiveMap: t, emissiveIntensity: 1.15, roughness: 0.12, metalness: 0 });

/* ---------- one coat of each ---------- */
const V = (r, m, p, d) => new THREE.Vector4(r, m, p, d), C = (hex) => new THREE.Color(hex), L = (r, g, b) => new THREE.Color().setRGB(r, g, b);
export const NAMES = ['paint', 'accent', 'metal', 'brass', 'dark', 'rubber', 'glow', 'track', 'alu', 'lens', 'red', 'blue'];
const SURF = [V(0.52, 0, 1, 1), V(0.5, 0, 1, 1), V(0.46, 1, 0, 0.9), V(0.44, 1, 0, 0.8), V(0.66, 0.1, 0.6, 1), V(0.92, 0, 0, 1.15), V(0.2, 0, 0, 0.25), V(0.55, 0.9, 0, 0.75), V(0.54, 1, 0, 0.9), V(0.1, 0, 0, 0.12), V(0.2, 0, 0, 0.25), V(0.2, 0, 0, 0.25)];
/* an enamel is never as pure as the swatch it was mixed from */
const enamel = (hex) => { const c = C(hex), g = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; return c.lerp(L(g, g, g), 0.08).multiplyScalar(0.8).addScalar(0.004); };
const colours = (paint, accent, glow) => [enamel(paint), enamel(accent), L(0.36, 0.35, 0.335), L(0.56, 0.37, 0.15), L(0.034, 0.033, 0.032), L(0.022, 0.021, 0.02), C(glow).multiplyScalar(0.26), L(0.2, 0.185, 0.17), L(0.6, 0.595, 0.575), L(0.006, 0.006, 0.008), L(0.26, 0.018, 0.01), L(0.012, 0.05, 0.26)];
const kept = new Map(), memo = (k, f) => { if (!kept.has(k)) kept.set(k, f()); return kept.get(k); };
/* paints that no robot from the parts bin has: guests bring their own (the order is that of KIND) */
const OWN = { leaf: '#63d255', moss: '#0f4a24', plum: '#382f52', coral: '#e2543c', ivory: '#f3e8d2', lime: '#b4d233', sky: '#3f86d6', orange: '#ec8128', slate: '#7d7c7a', ink: '#0b0b0c' };
const OWN_SURF = Object.keys(OWN).map((n) => (n === 'leaf' || n === 'plum' || n === 'coral' ? V(0.5, 0, 1, 0.9) : V(0.42, 0, 0, 0.55)));
/* one material per kind, plain PBR values and the scratches included, so that a GLB file looks right in any engine */
export function coats(paint, accent, glow, guest = false) {
  const c = colours(paint, accent, glow), t = tiles();
  const list = NAMES.map((n, i) => memo(n + (i === 0 ? paint : i === 1 ? accent : i === 6 ? glow : ''), () => {
    const m = new Worn({ surf: SURF[i] }), s = SURF[i]; m.name = n; m.color.copy(c[i]); m.metalness = s.y; m.roughness = Math.min(1, s.x * 1.15); m.normalMap = t.relief; m.normalScale.set(0.6, 0.6); if (i === 6 || i > 9) m.emissive.copy(c[i]).multiplyScalar(2.6); return m;
  }));
  return guest ? [...list, ...Object.entries(OWN).map(([n, hex], i) => memo(n, () => { const m = new Worn({ surf: OWN_SURF[i] }); m.name = n; m.color.copy(enamel(hex)); m.metalness = 0; m.roughness = OWN_SURF[i].x * 1.15; m.normalMap = t.relief; m.normalScale.set(0.6, 0.6); return m; }))] : list;
}
/* all kinds in one material, for robots drawn in one go */
export function allCoats(paint, accent, glow, lite, guest = false) { return memo('all' + paint + accent + glow + lite + guest, () => { const m = new Worn({ pal: [...colours(paint, accent, glow), ...(guest ? Object.values(OWN).map(enamel) : [])], surfs: [...SURF, ...(guest ? OWN_SURF : [])], lite }); m.metalness = 1; m.roughness = 1; m.name = 'robot'; return m; }); }
/* what a file without these shaders should show of the same wear: shade in the gaps, dust, bare edges */
export function tint(W, n, painted) { const c = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const e = (W[i * 4] / 255) ** 2 * (painted ? 0.4 : -0.2), o = W[i * 4 + 1] / 255, d = Math.max(0, W[i * 4 + 2] / 255 - 0.15) * 0.6, k = (0.35 + 0.65 * o) * (1 - e); c[i * 4] = Math.min(255, k * (1 - d * 0.35) * 255); c[i * 4 + 1] = Math.min(255, k * (1 - d * 0.5) * 255); c[i * 4 + 2] = Math.min(255, k * (1 - d * 0.65) * 255); c[i * 4 + 3] = 255; } return c; }
