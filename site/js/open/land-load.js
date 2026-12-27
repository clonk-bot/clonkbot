/* Fetches the island's pictures and shapes. All of them come from Poly Haven models, textures and skies (CC0), cut down
   by tools that ran once; nothing here needs a decoder. */
import * as THREE from 'three';
const BASE = new URL('../../assets/land/', import.meta.url).href;
export const stats = { bytes: 0 };
const get = async (f, as) => { const r = await fetch(BASE + f); if (!r.ok) throw new Error('Missing ' + f); const b = await r[as === 'json' ? 'text' : as](); stats.bytes += b.size ?? b.byteLength ?? b.length; return as === 'json' ? JSON.parse(b) : b; };
export const json = (f) => get(f, 'json'), bin = (f) => get(f, 'arrayBuffer');
const RAW = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };

/* a sheet of square tiles, four to a row, laid into the layers of one array texture */
export async function sheet(renderer, f, n, srgb, aniso, light = false) { /* light: two bytes a point in place of four, for bumps on a phone */
  const all = await createImageBitmap(await get(f, 'blob'), RAW), s = all.width / 4, t = new THREE.DataArrayTexture(null, s, s, n);
  Object.assign(t, { format: light ? THREE.RGBFormat : THREE.RGBAFormat, internalFormat: light ? 'RGB565' : null, type: THREE.UnsignedByteType, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: aniso, needsUpdate: true }); t.source.dataReady = false;
  renderer.initTexture(t); const gl = renderer.getContext(), at = new THREE.Vector3(); t.generateMipmaps = false;
  for (let i = 0; i < n; i++) { const b = await createImageBitmap(all, (i % 4) * s, Math.floor(i / 4) * s, s, s, RAW), one = new THREE.Texture(b); Object.assign(one, { colorSpace: t.colorSpace, flipY: false, generateMipmaps: false, premultiplyAlpha: false }); at.set(0, 0, i); if (i === n - 1) t.generateMipmaps = true; renderer.copyTextureToTexture(one, t, null, at); b.close(); }
  all.close(); renderer.resetState(); t.version = 1; if (gl.getError()) console.warn('land: texture sheet'); return t;
}
export async function picture(f, { srgb = true, mips = true, wrap = false, width = 0, aniso = 1 } = {}) {
  const b = await createImageBitmap(await get(f, 'blob'), width ? { ...RAW, resizeWidth: width, resizeQuality: 'high' } : RAW), t = new THREE.Texture(b);
  Object.assign(t, { colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, flipY: false, premultiplyAlpha: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, anisotropy: aniso, needsUpdate: true }); if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/* the cliff is a scan of a rock face, open at the back: its edge is drawn flat and the face is turned round to close it */
function closed(g) {
  const P = g.attributes.position, n = P.count, I = g.index.array, seen = new Map(), id = new Int32Array(n), sides = new Map(); for (let i = 0; i < n; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 400)).join(); if (!seen.has(k)) seen.set(k, i); id[i] = seen.get(k); }
  for (let i = 0; i < I.length; i += 3) for (let j = 0; j < 3; j++) { const a = id[I[i + j]], b = id[I[i + (j + 1) % 3]], k = a < b ? a * n + b : b * n + a; sides.set(k, (sides.get(k) || 0) + 1); }
  const rim = new Set(); for (const [k, c] of sides) if (c === 1) { rim.add(Math.floor(k / n)); rim.add(k % n); }
  const edge = [...rim].map((i) => P.getZ(i)).sort((a, b) => a - b), flat = edge[Math.floor(edge.length * 0.3)], out = new THREE.BufferGeometry(), z = new Float32Array(n); for (let i = 0; i < n; i++) z[i] = rim.has(id[i]) ? flat : Math.max(flat, P.getZ(i));
  /* its torn ends become even slopes, wider at the foot, and the foot goes under the sand */
  const top = g.boundingSphere.center.y * 2, B = 16, bin = (y) => Math.min(B - 1, Math.max(0, y / top * (B - 1))), X = new Float32Array(n), Y = new Float32Array(n), S = closed.ends ??= [-1, 1].map((e) => { const E = new Float32Array(B); for (let j = 0; j < I.length; j += 3) for (let q = 0; q < 3; q++) { const u = I[j + q], v = I[j + (q + 1) % 3]; for (let t = 0; t <= 1; t += 0.1) { const y = P.getY(u) * (1 - t) + P.getY(v) * t, x = (P.getX(u) * (1 - t) + P.getX(v) * t) * e, b = Math.round(bin(y)); if (x > E[b]) E[b] = x; } } return E; });
  for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), e = x < 0 ? 0 : 1, b = bin(y), f = Math.floor(b), w = b - f, E = S[e][f] * (1 - w) + S[e][Math.min(B - 1, f + 1)] * w, f1 = 1 - y / top, lim = 6.7 + 3.4 * f1 + 0.35 * Math.sin(y * 2.3 + e), a = Math.abs(x), k = Math.max(0, a - 2.5) / Math.max(0.5, E - 2.5); X[i] = (e ? 1 : -1) * (a < 2.5 ? a : 2.5 + (lim - 2.5) * Math.min(1, k)); Y[i] = rim.has(id[i]) && y < top * 0.25 ? -2.6 : y; }
  for (const name of ['position', 'normal', 'uv', 'lay']) { const A = g.attributes[name], w = A.itemSize, src = A.array, a = new src.constructor(src.length * 2); a.set(src); a.set(src, src.length); for (let i = 0; i < n; i++) { if (name === 'position') { a[i * w] = a[(n + i) * w] = X[i]; a[i * w + 1] = a[(n + i) * w + 1] = Y[i]; a[i * w + 2] = z[i]; a[(n + i) * w + 2] = flat - (z[i] - flat) * 0.7; } if (name === 'normal') a[(n + i) * w + 2] = -Math.max(-127, src[i * w + 2]); } out.setAttribute(name, new THREE.BufferAttribute(a, w, A.normalized)); }
  const J = new Uint16Array(I.length * 2); J.set(I); for (let i = 0; i < I.length; i += 3) { J[I.length + i] = I[i] + n; J[I.length + i + 1] = I[i + 2] + n; J[I.length + i + 2] = I[i + 1] + n; } out.setIndex(new THREE.BufferAttribute(J, 1)); out.boundingSphere = g.boundingSphere; return out;
}
/* models.bin: whole numbers for places, normals and picture spots; see lods[].at for where each list starts */
export function shapes(list, buf) {
  const out = {}; for (const m of list) out[m.name] = { size: m.size, lods: m.lods.map((l) => { const P = new Int16Array(buf, l.at[0], l.n * 3), T = new Uint16Array(buf, l.at[2], l.n * 2), p = new Float32Array(l.n * 3), t = new Float32Array(l.n * 2); for (let i = 0; i < p.length; i++) p[i] = P[i] / 32767 * l.r; for (let i = 0; i < t.length; i++) t[i] = l.uo + T[i] / 65535 * l.us;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, l.at[1], l.n * 3), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(t, 2)); g.setAttribute('lay', new THREE.BufferAttribute(new Uint8Array(buf, l.at[3], l.n), 1, false)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, l.at[4], l.i), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, m.size[1] / 2, 0), Math.hypot(...m.size) / 2 + 0.2); return m.name === 'cliff' ? closed(g) : g; }) }; return out;
}
