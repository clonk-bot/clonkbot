/* Fusion: two robots in, up to three new ones out. Pure rules, no page and no 3D here, and the same seed always gives
   the same children. Every part comes from one of the two parents, except that about one child in eight gets one
   surprise part that neither parent has. */
import { PARTS, BIN, KEYS, clean, encode } from './robot.js';

export const SURPRISE = 1 / 8, LITTER = 3;

/* ---------- numbers from a seed ---------- */
export function seedOf(text) { let h = 2166136261; for (const c of String(text)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
export function random(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* the parts two robots do not share */
export const differ = (a, b) => KEYS.filter((k) => a[k] !== b[k]);
const parts = (r) => KEYS.map((k) => BIN[k].indexOf(r[k])).join('');

/* ---------- a name from two names ---------- */
const words = (n) => n.split('_').filter(Boolean);
/* the first part of one word and the end of another, cut at a vowel so that it can be said out loud */
function blend(x, y) {
  let i = -1; for (let k = 1; k < x.length; k++) if (/[aeiouy]/.test(x[k])) { i = k; if (k >= x.length / 2 - 1) break; } let j = -1; for (let k = 0; k < y.length; k++) if (/[aeiouy]/.test(y[k])) { j = k; if (k >= y.length / 2 - 1) break; }
  return i > 0 && j >= 0 ? x.slice(0, i) + y.slice(j) : x + y;
}
export function joinNames(a, b, rnd = Math.random) {
  a = clean({ name: a }).name; b = clean({ name: b }).name; const [p, q] = rnd() < 0.5 ? [a, b] : [b, a], P = words(p), Q = words(q), all = [];
  if (P.length > 1 || Q.length > 1) { all.push(P[0] + '_' + Q.at(-1), Q[0] + '_' + P.at(-1), P[0] + '_' + Q[0], blend(P[0], Q.at(-1)), blend(Q[0], P.at(-1))); } else all.push(blend(P[0], Q[0]), blend(Q[0], P[0]), P[0] + '_' + Q[0]);
  const good = all.map((n) => clean({ name: n }).name).filter((n, i, l) => n !== a && n !== b && n.length > 2 && !/^(.+)_\1$/.test(n) && l.indexOf(n) === i);
  return good[(rnd() * good.length) | 0] || clean({ name: P[0].slice(0, 20) + '_jr' }).name;
}

/* ---------- the children ---------- */
function child(a, b, rnd, name) {
  const from = {}, r = { name }, apart = differ(a, b), take = (k, who) => { from[k] = who; r[k] = (who === 'b' ? b : a)[k]; };
  for (const k of KEYS) take(k, a[k] === b[k] ? 'both' : rnd() < 0.5 ? 'a' : 'b');
  /* a child has something of each parent */
  for (const who of ['a', 'b']) if (apart.length > 1 && !apart.some((k) => from[k] === who)) take(apart[(rnd() * apart.length) | 0], who);
  /* one colour for everything hides the shape: the trim then follows the parent that gave the paint */
  if (r.paint === r.accent) { take('accent', from.paint === 'b' ? 'b' : 'a'); if (r.paint === r.accent) take('accent', from.paint === 'b' ? 'a' : 'b'); if (a.accent === b.accent) from.accent = 'both'; }
  let surprise = null;
  if (rnd() < SURPRISE) { const k = KEYS[(rnd() * KEYS.length) | 0], fresh = PARTS[k].filter((v) => v !== a[k] && v !== b[k] && v !== 'none' && (k !== 'paint' || v !== r.accent) && (k !== 'accent' || v !== r.paint)); if (fresh.length) { r[k] = fresh[(rnd() * fresh.length) | 0]; from[k] = 'new'; surprise = k; } }
  return { recipe: clean(r), from, surprise };
}
/* Up to `count` different children, none of them a copy of a parent. An empty list means the two are too much alike. */
export function fuse(a, b, { seed = 1, count = LITTER } = {}) {
  a = clean(a); b = clean(b); if (differ(a, b).length < 2) return [];
  const rnd = random((seedOf(encode(a) + '+' + encode(b)) ^ Math.imul(seed >>> 0, 2654435761)) >>> 0), seen = new Set([parts(a), parts(b)]), names = new Set([a.name, b.name]), out = [];
  for (let i = 0; i < 80 && out.length < count; i++) {
    let name = joinNames(a.name, b.name, rnd); for (let k = 0; k < 5 && names.has(name); k++) name = joinNames(a.name, b.name, rnd);
    for (let k = 2; names.has(name); k++) name = name.replace(/_?\d*$/, '').slice(0, 21) + '_' + k;
    const c = child(a, b, rnd, name), p = parts(c.recipe); if (seen.has(p)) continue;
    seen.add(p); names.add(name); out.push({ ...c, code: encode(c.recipe) });
  }
  return out;
}
