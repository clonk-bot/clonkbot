/* Shader pieces the whole island shares: soft light from the sky, sun shadows near and far, drifting cloud shade and
   haze that melts into the real sky behind it. Every material goes through dress(), so everything stands in one light. */
import * as THREE from 'three';

export const U = () => ({
  uTime: { value: 0 }, uSH: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }, uSunW: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uHazeT: { value: null }, uHaze: { value: new THREE.Vector4(1 / 1500, 0, 0, 0) },
  uNoise: { value: null }, uFarS: { value: null }, uFarM: { value: new THREE.Matrix4() }, uNear: { value: new THREE.Vector4(0, 0, 40, 0) }, uCloud: { value: 0.35 },
  uH: { value: null }, uMisc: { value: null }, uCtl: { value: null }, uRoad: { value: null }, uGround: { value: null }, uGroundN: { value: null }, uSolid: { value: null }, uSolidN: { value: null }, uLeaf: { value: null }, uSkyT: { value: null }, uEye: { value: new THREE.Vector3() }, uDetail: { value: 1 }, uBody: { value: new THREE.Vector3() },
  uFoot: { value: new THREE.Vector4(0, -99, 0, 0) }, uFootR: { value: new THREE.Vector4(0, 1, 0, 0) }, /* where a robot stands (x, y, z, drive), its heading (sin, cos), how dark, how sharp */
});

const FRAG = /* glsl */`
varying vec3 vWp; uniform float uTime, uCloud, uDetail; uniform vec3 uSH[9]; uniform vec3 uSunW, uSunC; uniform sampler2D uHazeT, uNoise; uniform vec4 uHaze, uNear; uniform highp sampler2DShadow uFarS; uniform mat4 uFarM;
float gSh = 1.0; uniform vec4 uFoot, uFootR;
/* the dark right under a robot: x what the sky loses, y what the sun loses where treads, tyres and soles touch the ground */
vec2 footShade(vec3 p) {
  vec3 d = p - uFoot.xyz; if (uFootR.z <= 0.0 || dot(d, d) > 2.6) return vec2(1.0);
  vec2 q = vec2(d.x * uFootR.y - d.z * uFootR.x, d.x * uFootR.x + d.z * uFootR.y), e; float r = length(q), s;
  if (uFoot.w < 0.5) e = abs(vec2(abs(q.x) - 0.38, q.y)) - vec2(0.13, 0.35); else if (uFoot.w < 1.5) e = abs(vec2(abs(q.x) - 0.22, q.y - 0.06)) - vec2(0.11, 0.19); else if (uFoot.w < 2.5) e = abs(abs(q) - vec2(0.38, 0.263)) - vec2(0.05, 0.05); else e = vec2(r - 0.30, -1.0);
  s = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0); float up = uFootR.z * (1.0 - smoothstep(0.12, 0.6, abs(d.y))), touch = uFootR.w * (1.0 - smoothstep(-0.03, 0.10, s));
  float soft = 1.0 - smoothstep(0.0, 0.36, s), wide = 1.0 - smoothstep(0.1, 1.2, r);
  return vec2(1.0 - up * max(0.6 * wide, max(0.72 * soft, 0.9 * touch)), 1.0 - up * max(0.30 * wide + 0.62 * soft, 0.96 * touch));
}
vec2 gFoot = vec2(1.0);
vec3 skyE(vec3 n) { return max(vec3(0.0), uSH[0] * 0.886227 + uSH[1] * 1.023328 * n.y + uSH[2] * 1.023328 * n.z + uSH[3] * 1.023328 * n.x + uSH[4] * 0.858086 * n.x * n.y + uSH[5] * 0.858086 * n.y * n.z + uSH[6] * (0.743125 * n.z * n.z - 0.247708) + uSH[7] * 0.858086 * n.x * n.z + uSH[8] * 0.429043 * (n.x * n.x - n.y * n.y)); }
vec3 hazeAt(vec3 d) { return texture2D(uHazeT, vec2(atan(d.z, d.x) * 0.15915494 + 0.5 + uHaze.y, 0.5)).rgb; }
float cloudAt(vec2 p) { return 1.0 - uCloud * smoothstep(0.50, 0.68, texture2D(uNoise, p * 0.0011 + uTime * vec2(0.0011, 0.0006)).r); }
float landShadow(float n) {
#ifdef LEAFY
  n = mix(1.0, n, 0.74); /* some sun comes through the leaves */
#endif
  float k = smoothstep(uNear.z * 0.80, uNear.z * 0.98, length(vWp.xz - uNear.xy)), f = 1.0;
#ifdef FAR_SHADE
  if (k > 0.0 && uNear.w > 0.5) { vec3 q = (uFarM * vec4(vWp, 1.0)).xyz; float o = 0.00042; f = (texture(uFarS, vec3(q.x - o, q.y - o * 0.5, q.z)) + texture(uFarS, vec3(q.x + o * 0.5, q.y - o, q.z)) + texture(uFarS, vec3(q.x + o, q.y + o * 0.5, q.z)) + texture(uFarS, vec3(q.x - o * 0.5, q.y + o, q.z))) * 0.25; }
#endif
  gFoot = footShade(vWp); gSh = mix(n, f, k) * cloudAt(vWp.xz) * gFoot.y; return gSh;
}
/* a leaf card seen from its side is only a smear, so it thins out; 1 when it faces the eye */
float facing() { vec3 n = cross(dFdx(vWp), dFdy(vWp)); return abs(dot(n, cameraPosition - vWp)) / max(length(n) * distance(cameraPosition, vWp), 1e-6); }
/* alpha to a clean edge about one pixel wide, at any distance */
float crisp(float a, float cut) { return clamp((a - cut) / max(fwidth(a), 0.02) + 0.5, 0.0, 1.0); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
const HAZE = /* glsl */`
{ vec3 hv = vWp - cameraPosition; float hd = length(hv), hf = 1.0 - exp(-pow(hd * uHaze.x, 1.25)); hf *= mix(1.0, 0.72, clamp((vWp.y - 10.0) / 90.0, 0.0, 1.0)); gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(hazeAt(hv), 1.0)).rgb, hf); }
`;
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(/getShadow\( directionalShadowMap\[ i \][^;]*?vDirectionalShadowCoord\[ i \] \)/, (m) => `landShadow( ${m} )`);
export const chunkOk = LIGHTS.includes('landShadow(');

/* opt: vert (declarations), move (changes worldPos after the instance matrix), frag (declarations), base (sets diffuseColor), norm (changes `normal`, view space), after (light extras), far, key */
export function dress(mat, u, opt) {
  mat.fog = false; if (opt.far !== false) mat.defines = { ...mat.defines, FAR_SHADE: 1 }; if (opt.defines) mat.defines = { ...mat.defines, ...opt.defines };
  mat.customProgramCacheKey = () => 'land:' + opt.key;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, opt.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uTime; uniform vec3 uEye;\n' + (opt.vert || ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (opt.begin || ''))
      .replace('#include <project_vertex>', `vec4 wp4 = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
wp4 = instanceMatrix * wp4;
#endif
wp4 = modelMatrix * wp4;
${opt.move || ''}
vWp = wp4.xyz; vec4 mvPosition = viewMatrix * wp4; gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = wp4;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG + (opt.frag || '')).replace('#include <map_fragment>', opt.base || '#include <map_fragment>')
      .replace('#include <normal_fragment_maps>', (opt.norm || '')).replace('#include <lights_fragment_begin>', LIGHTS + '\nirradiance += skyE(inverseTransformDirection(normal, viewMatrix)) * gAo * gFoot.x;\n')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + (opt.after || '')).replace('#include <dithering_fragment>', HAZE + '#include <dithering_fragment>')
      .replace('void main() {', 'float gAo = 1.0;\nvoid main() {'); if (opt.smooth) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  return mat;
}
export const HAZE_CHUNK = HAZE, FRAG_CHUNK = FRAG;

/* the land's own numbers, read by anything that stands on it */
export const FIELD = /* glsl */`
uniform highp sampler2D uH; uniform sampler2D uMisc, uCtl; uniform sampler2D uRoad;
float hBi(vec2 p) { vec2 g = clamp(p * 0.5 + 320.0, vec2(0.0), vec2(639.999)); ivec2 i = ivec2(g); vec2 f = g - vec2(i); return mix(mix(texelFetch(uH, i, 0).r, texelFetch(uH, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uH, i + ivec2(0, 1), 0).r, texelFetch(uH, i + ivec2(1, 1), 0).r, f.x), f.y); }
vec2 fUv(vec2 p) { return (p * 0.5 + 320.5) / 641.0; }
`;
/* the slow change of colour over the grass, the same for the ground and the blades that stand in it */
export const TINT = /* glsl */`
/* greens as an eye sees them in daylight: less pure, a little to the olive */
vec3 natural(vec3 c) { float l = dot(c, vec3(0.28, 0.62, 0.10)); return mix(vec3(l), c, 0.66) * vec3(1.13, 1.00, 0.86); }
vec3 grassTint(vec2 p, float meadow) { vec4 a = texture2D(uNoise, p * 0.0061), b = texture2D(uNoise, p * 0.031 + 0.37); float k = a.r * 0.65 + b.g * 0.35; vec3 c = mix(vec3(0.82, 0.98, 0.78), vec3(1.28, 1.12, 0.84), smoothstep(0.34, 0.66, k)); c = mix(c, vec3(1.72, 1.34, 0.98), 0.72 * smoothstep(0.52, 0.72, a.b * 0.7 + b.a * 0.3)); c = mix(c, c * vec3(1.14, 1.03, 0.82), meadow * 0.7); return c * (0.70 + 0.60 * b.b); }
`;
