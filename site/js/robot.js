/* clonkbot robot engine: turns a small recipe into a posed, animated three.js robot.
   Shared by the landing page, the workshop, the island and the offline renderer.

   buildRobot(recipe, { detail }) -> { root, recipe, animate(t, pose), tris, nodes, detail, dispose() }
   detail 'high' (default)  close views, wire stills and the GLB file: many meshes with standard materials
   detail 'mid'             the robot you drive: under 45k triangles, one skinned mesh, its screen, and the tread links
   detail 'low'             people-watching robots: 6k to 8k triangles, one skinned mesh and its screen (2 draw calls)
   All three share nodes, sizes and animate(); 'mid' and 'low' must not be taken apart or merged again, only placed,
   scaled and animated, unless they are made with { loose: true }: then every part is a mesh of its own.
   root is a Group on y = 0 facing +z, about 2.6 units tall. Everything they are made of is cached and shared
   between robots, so never dispose geometry or materials yourself: call dispose() of the robot. */
import * as THREE from 'three';
import { join, panel, round } from './robot-kit.js';
import { make, link, TRACK, LINKS, SCREEN, PLATE } from './robot-parts.js';
import { coats, allCoats, glass, tiles, tint, surfaceReady } from './robot-skin.js';
export { surfaceReady };
if (globalThis.document) tiles(); /* the surface is on its way before the first robot asks for it */

/* ---------- the parts bin ---------- */
export const PARTS = {
  head: ['tube', 'dome', 'visor', 'bucket', 'cyclops'],
  body: ['barrel', 'crate', 'capsule'],
  drive: ['treads', 'legs', 'wheels', 'hover'],
  arms: ['claw', 'hand', 'hammer', 'drill'],
  addon: ['none', 'wings', 'jetpack', 'lightbar', 'horns', 'dish', 'crown'],
  face: ['happy', 'calm', 'angry', 'wink', 'wide'],
  paint: ['cream', 'amber', 'red', 'mint', 'blue', 'violet', 'pink', 'black'],
  accent: ['amber', 'violet', 'mint', 'red', 'blue', 'pink', 'cream', 'black'],
  glow: ['amber', 'white', 'mint', 'blue', 'red', 'violet', 'pink'],
};
/* Parts that came after the contract on Base, which only knows the ones above. They come behind the others, so that no older code
   changes. A robot with one of them can be built, shared and driven, and cannot be minted. */
const NEWER = { head: ['frog', 'retro'], body: ['frog', 'retro'], drive: ['frog', 'retro'], arms: ['frog', 'retro'] };
export const KEYS = ['head', 'body', 'drive', 'arms', 'addon', 'face', 'paint', 'accent', 'glow'];
export const BIN = Object.fromEntries(KEYS.map((k) => [k, [...PARTS[k], ...(NEWER[k] || [])]]));
export const COMBINATIONS = KEYS.reduce((n, k) => n * BIN[k].length, 1);
/* the frog's treads and the retro ones drive like any others */
export const wheels = (drive) => (drive === 'frog' || drive === 'retro' ? 'treads' : drive);
export const mintable = (r) => KEYS.every((k) => PARTS[k].includes(r[k]));

const PAINT = {
  cream: '#e9dfcb', amber: '#f0a62c', red: '#cf3a2b', mint: '#58b79c', blue: '#3f78d8',
  violet: '#8a63d8', pink: '#e283ad', black: '#2b2a29',
};
const GLOW = {
  amber: '#ffc04d', white: '#f7f4ea', mint: '#7dffd8', blue: '#7cc0ff', red: '#ff6a55', violet: '#c3a6ff', pink: '#ffa3d0',
};
export const HEX = { PAINT, GLOW };

export const DEFAULT = { name: 'bolt', head: 'tube', body: 'barrel', drive: 'treads', arms: 'hand', addon: 'none', face: 'happy', paint: 'cream', accent: 'amber', glow: 'amber' };
const P = (name, head, body, drive, arms, addon, face, paint, accent, glow, kind) => ({ name, head, body, drive, arms, addon, face, paint, accent, glow, kind });
export const PRESETS = [
  { ...DEFAULT, kind: 'Scouts' },
  P('ember_fox', 'visor', 'capsule', 'legs', 'claw', 'horns', 'angry', 'red', 'black', 'amber', 'Fighters'),
  P('moss_hauler', 'bucket', 'crate', 'treads', 'claw', 'dish', 'calm', 'mint', 'cream', 'white', 'Haulers'),
  P('sky_medic', 'tube', 'capsule', 'hover', 'hand', 'wings', 'happy', 'cream', 'red', 'mint', 'Flyers'),
  P('night_drill', 'cyclops', 'crate', 'treads', 'drill', 'none', 'calm', 'black', 'amber', 'red', 'Diggers'),
  P('scout_bot', 'dome', 'barrel', 'wheels', 'hand', 'none', 'wide', 'amber', 'black', 'blue', 'Scouts'),
  P('rose_guard', 'visor', 'barrel', 'legs', 'hammer', 'crown', 'calm', 'pink', 'violet', 'white', 'Fighters'),
  P('blue_courier', 'bucket', 'capsule', 'wheels', 'hand', 'jetpack', 'wink', 'blue', 'cream', 'amber', 'Haulers'),
  P('violet_dj', 'tube', 'crate', 'legs', 'hand', 'dish', 'wink', 'violet', 'mint', 'pink', 'Scouts'),
  P('siren_unit', 'dome', 'crate', 'wheels', 'claw', 'lightbar', 'wide', 'cream', 'blue', 'red', 'Haulers'),
  P('gold_king', 'cyclops', 'barrel', 'hover', 'hammer', 'crown', 'angry', 'amber', 'red', 'violet', 'Flyers'),
  P('pit_miner', 'bucket', 'barrel', 'legs', 'drill', 'lightbar', 'angry', 'red', 'cream', 'mint', 'Diggers'),
];

/* the starters in the workshop: those above, which also race for the computer, and two more */
export const STARTERS = [...PRESETS, P('pixel_frog', 'frog', 'frog', 'frog', 'frog', 'none', 'happy', 'cream', 'mint', 'white', 'Scouts'),
  P('retro_bot', 'retro', 'retro', 'retro', 'retro', 'none', 'happy', 'cream', 'violet', 'white', 'Scouts')];
/* the frog's green is a leaf green, so its parts mix mint that way */
const FROG_GREEN = '#37a03c', froggy = (r) => KEYS.some((k) => r[k] === 'frog');
/* only the newer parts use the extra coats */
const extra = (r) => !mintable(r);

/* ---------- recipes as text ---------- */
const plain = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); /* "José" is "jose" on a name plate */
export function clean(r) {
  const out = {};
  for (const k of KEYS) out[k] = BIN[k].includes(r?.[k]) ? r[k] : DEFAULT[k];
  out.name = plain(r?.name || DEFAULT.name).replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || DEFAULT.name;
  return out;
}
/* "bolt-0010000010": the name, then one digit per part in KEYS order */
export function encode(r) { r = clean(r); return r.name + '-' + KEYS.map((k) => BIN[k].indexOf(r[k])).join(''); }
export function decode(s) {
  const m = /^([a-z0-9_]{1,24})-(\d{9})$/.exec(String(s || '').trim());
  if (!m) return null;
  const r = { name: m[1] };
  for (let i = 0; i < KEYS.length; i++) { const v = BIN[KEYS[i]][+m[2][i]]; if (!v) return null; r[KEYS[i]] = v; }
  return clean(r);
}

/* ---------- plain words to a recipe ---------- */
const WORDS = {
  head: { tube: 'tv|television|crt|monitor|screen|tube', dome: 'dome|round head|helmet|astronaut', visor: 'visor|knight|ninja', bucket: 'bucket|tin can|can head', cyclops: 'cyclops|one eye|one-eyed|single eye|lens', frog: 'frog (?:head|face)', retro: 'retro (?:head|face|tv|television|screen)' },
  body: { barrel: 'barrel|round body|chubby', crate: 'crate|box|boxy|square|cargo|heavy', capsule: 'capsule|slim|sleek|pill', frog: 'frog body', retro: 'retro body' },
  drive: { treads: 'treads?|tracks?|tank|crawler', legs: 'legs?|walk(?:s|er|ing)?|biped|feet', wheels: 'wheels?|roll(?:s|er|ing)?|car|fast|racer', hover: 'hover(?:s|ing)?|float(?:s|ing)?|levitat\\w+|fly(?:ing)?|flies', frog: 'frog (?:treads?|tracks?|drive)', retro: 'retro (?:treads?|tracks?|drive)' },
  arms: { claw: 'claws?|pincers?|grabbers?', hand: 'hands?|wav(?:e|es|ing)|fingers?|friendly', hammer: 'hammers?|smash\\w*|fists?', drill: 'drills?|dig(?:s|ger|ging)?|min(?:er|ing)', frog: 'frog (?:arms?|hands?)', retro: 'retro (?:arms?|hands?)' },
  addon: { wings: 'wings?|angel|bird', jetpack: 'jet ?packs?|jets?|rockets?|thrusters?', lightbar: 'light ?bar|sirens?|rescue|police|ambulance|beacon', horns: 'horns?|devil|bull|demon|viking', dish: 'dish|radar|antenna dish|satellite|dj', crown: 'crown|king|queen|royal' },
  face: { happy: 'happy|smil(?:e|es|ing)|cheerful|friendly|cute', calm: 'calm|sleepy|chill|relaxed', angry: 'angry|mad|fierce|evil|mean|battle', wink: 'wink(?:s|ing)?|cheeky|playful', wide: 'wide|surprised|curious|shocked' },
};
const COLOURS = { cream: 'cream|white|ivory|beige', amber: 'amber|gold(?:en)?|yellow|orange', red: 'red|crimson|scarlet', mint: 'mint|green|teal', blue: 'blue|navy|azure', violet: 'violet|purple|lilac', pink: 'pink|rose', black: 'black|dark|midnight|carbon' };
const has = (t, re) => new RegExp('(?:^|[^a-z])(?:' + re + ')(?![a-z])', 'i').exec(t);

/* Words that take something away or rule it out. What follows them must not be read as a wish. */
const RETRO = 'retro(?! +(?:head|face|tv|television|screen|body|treads?|tracks?|drive|arms?|hands?)(?![a-z]))';
const FROG = 'frogs?(?! +(?:head|face|body|treads?|tracks?|drive|arms?|hands?)(?![a-z]))';
const ANY = [...Object.values(WORDS).flatMap((g) => Object.values(g)), ...Object.values(COLOURS), 'frogs?', 'retro', 'add-?ons?', 'extras?'].join('|'), ADDON = Object.values(WORDS.addon).join('|') + '|add-?ons?|extras?';
const THE = '(?:(?:the|a|an|any|its|his|her|their|those|these|that|more|both) +)*', ONE = '(?:(?:' + Object.values(COLOURS).join('|') + ') +)*(?:' + ANY + ')(?![a-z])', ONES = ONE + '(?: *(?:,? *(?:or|and|nor)) +(?:the +|any +|its +)?' + ONE + ')*';
const OFF = new RegExp('(?<![a-z])(?:(?:no|remove|delete|without|lose|ditch|scrap|drop|get rid of|take (?:off|away)) +' + THE + '(?:(?!with|and|or|but|add|give)[a-z]+ +)?(' + ONES + ')|take +' + THE + '(' + ONES + ') +(?:off|away)(?![a-z]))', 'g');
const NOT = new RegExp("(?<![a-z])(?:not|never|instead of|rather than|(?:don['\u2019]?t|do not)(?: +(?:want|add|use|need|like|make it|give it|paint it|put on))?) +" + THE + ONES, 'g');
const TINT = new RegExp('(?<![a-z])(?:dark|midnight|light|pale|deep|rose)[ -]+(?=(?:' + Object.values(COLOURS).join('|') + ')(?![a-z]))', 'g'), INK = new RegExp('(?<![a-z])(?:' + Object.values(COLOURS).join('|') + ')(?![a-z])', 'g');
const EYES = 'eyes?|face|glow|lights?|screen|led', TRIM = 'accents?|trim|details?|stripes?|markings?|joints?', LINK = '[ :]+(?:(?:to|in|into|be|is|are|should|look|all|a|an|bright|glowing|light|pale|deep) +)*$';
const gap = (m) => ' '.repeat(m.length);

/* Reads a sentence and changes only what it names. Returns the new recipe and the list of changed keys. */
export function parsePrompt(text, from = DEFAULT) {
  let t = ' ' + plain(text).replace(/\s+/g, ' ') + ' ', named = '', off = false; const r = clean(from), base = clean(from);
  /* the name first: "call it captain red" is a name, not a coat of paint */
  t = t.replace(/\b((?:re)?named?|call(?:ed)?)((?: (?:it|him|her|them|this|is|to|as)(?= +["'\u201c\u2018]?[a-z0-9]))*) +["'\u201c\u2018]?([a-z0-9][a-z0-9_ -]{0,60})/, (m, w, it, n) => { const name = n.split(/ +(?:with|and|that|who|in|on|but|then|please)\b/)[0].trim(); if (/^(?:it|him|her|them|this|is|to|as)?$/.test(name)) return m; named = name; return gap(m.slice(0, m.length - n.length + name.length)) + n.slice(name.length); });
  t = t.replace(OFF, (m, p, q) => { if (has(' ' + (p || q), ADDON)) off = true; return gap(m); }).replace(NOT, gap).replace(TINT, gap);
  /* "swap the wings for a jetpack": only what comes after "for" is a wish */
  let parts = t; const swap = /\b(?:swap|replace|exchange|trade|switch|change)\b([^,.;]{1,40}?) (?:for|with|to|into) /g; parts = t.replace(swap, gap); t = t.replace(swap, (m) => m.replace(INK, gap));
  if (off) r.addon = 'none';
  /* "a frog with wheels": all of the frog, except for what is named beside it */
  const frog = has(parts, FROG); if (frog) { for (const k of ['head', 'body', 'drive', 'arms']) r[k] = 'frog'; r.paint = 'cream'; r.accent = 'mint'; }
  else if (has(parts, RETRO)) { for (const k of ['head', 'body', 'drive', 'arms']) r[k] = 'retro'; r.paint = 'cream'; r.accent = 'violet'; }
  for (const k in WORDS) {
    let best = 1e9;
    for (const v in WORDS[k]) { const m = has(parts, WORDS[k][v]); if (m && m.index < best) { best = m.index; r[k] = v; } }
  }
  /* a colour belongs to the thing named right after it, "blue eyes", or else right before it, "eyes blue"; otherwise it is the paint */
  let painted = false, last = 0;
  const all = Object.entries(COLOURS).flatMap(([c, re]) => [...t.matchAll(new RegExp('(?<![a-z])(?:' + re + ')(?![a-z])', 'g'))].map((m) => ({ c, i: m.index, e: m.index + m[0].length }))).sort((a, b) => a.i - b.i);
  const glow = (c) => { if (PARTS.glow.includes(c)) r.glow = c; else if (c === 'cream') r.glow = 'white'; };
  for (const { c, e, i } of all) {
    const next = t.slice(e, e + 26), before = t.slice(last, i), after = (w) => new RegExp('(?<![a-z])(?:' + w + ')' + LINK).test(before); last = e;
    const eyes = new RegExp('^[ -]*(?:glowing |bright )?(?:' + EYES + ')(?![a-z])').exec(next), trim = new RegExp('^[ -]*(?:' + TRIM + ')(?![a-z])').exec(next);
    if (eyes) { glow(c); last = e + eyes[0].length; } else if (trim) { r.accent = c; last = e + trim[0].length; }
    else if (after(EYES)) glow(c); else if (after(TRIM)) r.accent = c;
    else if (!painted || after('body|paint|(?:make|turn|paint|colou?r) (?:it|him|her|them|everything|the (?:ro)?bot)')) { r.paint = c; painted = true; } else r.accent = c;
  }
  if (frog && r.paint === 'mint' && r.accent === 'mint') r.paint = 'cream'; /* "a green frog" is what it is already */
  if (r.paint === r.accent) r.accent = r.paint === 'amber' ? 'black' : 'amber';
  if (named) r.name = named;
  const out = clean(r);
  return { recipe: out, changed: [...KEYS, 'name'].filter((k) => out[k] !== base[k]) };
}

function rand(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- the face: an 18 x 11 pixel display ---------- */
const FACES = {
  happy: ['..##..........##..', '.####........####.', '##..##......##..##', '#....#......#....#', '..................', '..................', '.....#......#.....', '.....##....##.....', '......######......'],
  calm: ['..................', '..................', '######......######', '######......######', '..................', '..................', '..................', '......######......', '..................'],
  angry: ['##..............##', '.###..........###.', '..####......####..', '..####......####..', '...##........##...', '..................', '......######......', '.....#......#.....', '..................'],
  wink: ['..##..............', '.####.............', '.####......######.', '.####......######.', '..##..............', '..................', '.....#......#.....', '......#....##.....', '.......####.......'],
  wide: ['..####......####..', '.##..##....##..##.', '.##..##....##..##.', '.##..##....##..##.', '..####......####..', '..................', '........##........', '.......#..#.......', '........##........'],
};
/* the retro head has a finer screen of its own: 44 x 29 pixels, eyes cut from one block and a crooked smile */
const EYE = {
  open: ['...######..', '..########.', '.##########', '###########', '##..#######', '#....######', '.....######', '.....######', '....#######', '..#########', '.##########', '###########', '.##########'],
  half: ['...........', '...........', '...........', '...........', '...........', '...........', '###########', '###########', '....#######', '..#########', '.##########', '###########', '.##########'],
  shut: ['...........', '...........', '...........', '...........', '...........', '...........', '...........', '###########', '###########', '...........', '...........', '...........', '...........'],
  round: ['...#####...', '.#########.', '.#########.', '###########', '####...####', '###.....###', '###.....###', '###.....###', '####...####', '###########', '.#########.', '.#########.', '...#####...'],
  cross: ['##.........', '#####......', '########...', '##########.', '###########', '.##########', '...########', '....#######', '....#######', '...########', '..#########', '..#########', '...#######.'],
};
const flip = (rows) => rows.map((r) => [...r].reverse().join(''));
const SMILE = { happy: ['.......##', '.....####', '######...', '#####....'], calm: ['.........', '.........', '########.', '.........'], angry: ['..#####..', '.##...##.', '.#.....#.', '.........'], wink: ['##.....##', '.##...##.', '..#####..', '.........'], wide: ['..#####..', '..##.##..', '..##.##..', '..#####..'] };
const LOOKS = { happy: [EYE.open, EYE.open], calm: [EYE.half, EYE.half], angry: [EYE.cross, flip(EYE.cross)], wink: [EYE.open, EYE.shut], wide: [EYE.round, EYE.round] };
function drawRetro(g, W, H, face, hex, blink, look) {
  const s = W / 44, x0 = Math.round((look || 0) * 2) * s, y0 = (H - s * 29) / 2, dot = (x, y) => g.fillRect(x0 + x * s, y0 + y * s, s + 0.4, s + 0.4); g.fillStyle = '#26123d'; g.fillRect(0, 0, W, H); g.fillStyle = '#2d1748'; for (let y = 0; y < H; y += s) g.fillRect(0, y, W, s * 0.5);
  g.fillStyle = hex; const put = (rows, x, y) => rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') dot(x + i, y + j); });
  LOOKS[face].forEach((e, i) => put(blink ? EYE.shut : e, i ? 27 : 6, 6)); put(SMILE[face], 18, 19);
}
/* lit dots on a dark panel, with the unlit ones just visible between them, as on a real matrix display */
function drawFace(g, W, H, face, hex, blink, look) {
  const s = W / 23.2, d = s * 0.8, x0 = (W - s * 18) / 2 + Math.round((look || 0) * 2) * s * 0.5, y0 = (H - s * 9) / 2; g.fillStyle = '#070706'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#131210'; for (let y = -3; y < 13; y++) for (let x = -4; x < 23; x++) g.fillRect(x0 + x * s, y0 + y * s, d, d);
  const rows = FACES[face]; for (const [soft, a] of [[s * 0.14, 0.12], [0, 1]]) { g.globalAlpha = a; g.fillStyle = hex; rows.forEach((row, y) => { for (let x = 0; x < 18; x++) if (row[x] === '#' && !(blink && y < 5 && y !== 2)) g.fillRect(x0 + x * s - soft, y0 + y * s - soft + (blink && y === 2 ? d * 0.3 : 0), d + soft * 2, (blink && y === 2 ? d * 0.4 : d) + soft * 2); }); } g.globalAlpha = 1;
}
function faceScreen(r, small) {
  const retro = r.head === 'retro', c = document.createElement('canvas'); c.width = small ? 144 : retro ? 456 : 320; c.height = small ? 104 : retro ? 300 : 232; const g = c.getContext('2d'), hex = GLOW[r.glow];
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = glass(t);
  let last = ''; const set = (face, blink, look) => { const k = face + blink + Math.round((look || 0) * 2); if (k === last) return; last = k; (retro ? drawRetro : drawFace)(g, c.width, c.height, face, hex, blink, look); t.needsUpdate = true; };
  set(r.face, false, 0);
  return { m, set, dispose() { t.dispose(); m.dispose(); } };
}
/* the maker's plate, with the nine digits of this very build */
function plateText(r) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 192; const g = c.getContext('2d'); g.fillStyle = '#b9b6ad'; g.fillRect(0, 0, 512, 192); g.fillStyle = '#23221f'; g.fillRect(14, 14, 484, 62); g.fillStyle = '#c9c6bd'; g.font = '700 46px Hanken, "Helvetica Neue", Arial, sans-serif'; g.textBaseline = 'middle'; g.fillText('clonkbot', 34, 47);
  g.fillStyle = '#23221f'; g.font = '600 24px ui-monospace, Menlo, Consolas, monospace'; g.fillText('BUILD No.', 34, 104); g.font = '700 44px ui-monospace, Menlo, Consolas, monospace'; g.fillText(KEYS.map((k) => BIN[k].indexOf(r[k])).join(''), 34, 146); g.strokeStyle = '#23221f'; g.lineWidth = 3; g.strokeRect(14, 14, 484, 164); g.beginPath(); g.moveTo(386, 76); g.lineTo(386, 178); g.stroke(); g.font = '600 24px ui-monospace, Menlo, Consolas, monospace'; g.fillText('BASE', 408, 104); g.font = '700 34px ui-monospace, Menlo, Consolas, monospace'; g.fillText('8453', 402, 146);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.35 }); return { m, dispose() { t.dispose(); m.dispose(); } };
}

/* ---------- from parts to meshes ---------- */
const HP = Math.PI / 2, LEVEL = { high: 0, mid: 1, low: 2 }, kept = new Map(), memo = (k, f) => { if (!kept.has(k)) kept.set(k, f()); return kept.get(k); };
function node(parent, name, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); parent.add(g); return g; }
const attr = (a, n, norm) => new THREE.BufferAttribute(a, n, norm);
/* the baked shape of one part, worked out once; near = round things beside it that keep the sky out */
function baked(p, near, fine) { return (p.baked ??= join(p, { ground: -p.up, near, fine }) || 0); }
/* one mesh per material, for the close-up robot and for files */
function split(p, near) {
  return (p.meshes ??= (() => { const b = baked(p, near, true); return !b ? [] : b.groups.map(({ k, i, n, v0, v1 }) => { const g = new THREE.BufferGeometry(), c = v1 - v0, N = b.N.slice(v0 * 3, v1 * 3), P = b.P.slice(v0 * 3, v1 * 3), W = b.W.slice(v0 * 4, v1 * 4), uv = new Float32Array(c * 2); for (let j = 0; j < c; j++) { const x = Math.abs(N[j * 3]), y = Math.abs(N[j * 3 + 1]), z = Math.abs(N[j * 3 + 2]), o = j * 3; uv[j * 2] = 1.35 * (x > y && x > z ? P[o + 2] : P[o]); uv[j * 2 + 1] = 1.35 * (y >= x && y > z ? P[o + 2] : P[o + 1]); }
    g.setAttribute('position', attr(P, 3)); g.setAttribute('normal', attr(N, 3)); g.setAttribute('uv', attr(uv, 2)); g.setAttribute('color', attr(tint(W, c, k < 2), 4, true)); g.setAttribute('aW', attr(W, 4, true)); g.setIndex(attr(b.I.slice(i, i + n).map((v) => v - v0), 1)); return { k, g }; }); })());
}
function linkMesh(level, mats, rubber = false) {
  const g = memo('link' + level + rubber, () => { const p = link(level, rubber); p.up = rubber ? 1 : 0.1; /* rubber stays dark, steel gets dusty */ const s = split(p, [])[0].g; return s; }), m = new THREE.InstancedMesh(g, level ? mats : mats[rubber ? 5 : 7], LINKS); m.name = 'cleats'; m.castShadow = level === 0; m.receiveShadow = true; placeCleats(m, 0); return m;
}
/* burning gas in daylight: a thin cone that fades to nothing */
const flameShape = () => memo('flame', () => { const P = [], C = [], I = [], n = 16; for (const [r0, len] of [[0.085, 0.3], [0.05, 0.2]]) for (let j = 0; j <= 4; j++) for (let i = 0; i < n; i++) { const u = j / 4, a = (i / n) * Math.PI * 2, r = r0 * (1 - u * u * 0.85); P.push(Math.sin(a) * r, -u * len, Math.cos(a) * r); C.push(1, 1, 1, 0.5 * (1 - u) ** 1.4); if (j) { const k = P.length / 3 - 1 - i, q = k + ((i + 1) % n); I.push(k + i - n, k + i, q - n, q - n, k + i, q); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', attr(new Float32Array(P), 3)); g.setAttribute('color', attr(new Float32Array(C), 4)); g.setIndex(I); g.computeVertexNormals(); return g; });
const flame = (hex) => memo('flame' + hex, () => new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.35), emissiveIntensity: 1.2, roughness: 1, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
/* a face plate of bulging glass, with the picture's corners at its corners */
const screenShape = (head, level) => memo('scr' + head + level, () => { const [w, h, , , bulge] = SCREEN[head], a = w / 2, b = h / 2, s = panel(w, h, Math.min(w, h) * 0.17, [[0, 0]], { cs: [7, 4, 2][level], sx: [10, 6, 3][level], sy: [6, 4, 2][level], fill: [7, 4, 2][level], back: false, shape: (x, y) => [x, y, bulge * (1 - (x / a) ** 2) * (1 - (y / b) ** 2)] }), g = new THREE.BufferGeometry(), uv = new Float32Array(s.P.length / 3 * 2); for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = s.P[i * 3] / w + 0.5; uv[i * 2 + 1] = s.P[i * 3 + 1] / h + 0.5; } g.setAttribute('position', attr(s.P, 3)); g.setAttribute('normal', attr(s.N, 3)); g.setAttribute('uv', attr(uv, 2)); g.setIndex(attr(s.I, 1)); return g; });

/* moves the links along the track's outline; d runs 0..1 round the loop */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
function placeCleats(mesh, d) {
  const n = TRACK.length - 1, c = mesh.count;
  for (let i = 0; i < c; i++) { const at = (o) => { const u = (((i / c + d + o) % 1) + 1) % 1 * n, k = Math.floor(u), f = u - k, a = TRACK[k], b = TRACK[k + 1] || TRACK[0]; return [a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f]; }, a = at(-0.35 / c), b = at(0.35 / c); _p.set(0, (a[1] + b[1]) / 2, -(a[0] + b[0]) / 2); _e.set(Math.atan2(b[1] - a[1], b[0] - a[0]), 0, 0); _q.setFromEuler(_e); mesh.setMatrixAt(i, _m.compose(_p, _q, _s)); }
  mesh.instanceMatrix.needsUpdate = true;
}

/* how far a tool would reach into the tracks, wheels or skirt below it when the arm hangs straight: [left, right] */
const REACH = {
  treads: { claw: [0.12, 0.08], hand: [0.21, 0.06], hammer: [0.15, 0.12], drill: [0.135, 0.12], frog: [0.21, 0.06] },
  wheels: { claw: [0.01, -0.03], hand: [-0.03, -0.07], hammer: [0.04, 0.015], frog: [-0.03, -0.07] }, hover: { claw: [-0.02, -0.04], hand: [0.066, -0.09], hammer: [-0.01, -0.03], frog: [0.066, -0.09] },
};
for (const k in REACH) REACH[k].retro = REACH[k].hand;
REACH.frog = REACH.treads; REACH.retro = { ...REACH.treads, retro: [0.3, 0.12] };
/* the frog's head and the retro one are taller, wider and deeper than the others: what is worn on a head sits this much further out */
const ON = {
  frog: { lightbar: [0, 0.4, 0], crown: [0, 0.41, 0], horns: [0, 0.4, 0], dish: [0, 1.07, 0.35] /* on top, or it would turn into the head */ },
  retro: { lightbar: [0, 0.13, 0], crown: [0, 0.13, 0], horns: [0, 0.13, 0], dish: [-0.1, 0.81, 0.35] },
};

/* ---------- the robot ----------
   Stands on y = 0, faces +z, about 2.6 units tall. animate(t, { speed, turn, wave, look }) poses it for time t (seconds). */
export function buildRobot(recipe, { detail = 'high', loose = false } = {}) {
  const r = clean(recipe), frog = froggy(r), more = extra(r), dye = (k) => (frog && r[k] === 'mint' ? FROG_GREEN : PAINT[r[k]]), level = LEVEL[detail] ?? 0, S = faceScreen(r, level === 2), root = new THREE.Group(), own = [S]; root.name = r.name;
  const lift = node(root, 'lift'), drive = node(lift, 'drive'), torso = node(lift, 'torso', 0, 1.3, 0), head = node(torso, 'head', 0, 0.56, 0), wide = r.body === 'crate' ? 0.66 : r.body === 'capsule' ? 0.56 : 0.62;
  const M = level ? allCoats(dye('paint'), dye('accent'), GLOW[r.glow], level === 2, more) : coats(dye('paint'), dye('accent'), GLOW[r.glow], more), joints = [], list = [];
  /* hangs a part and everything that turns on it under a node */
  function hang(to, p, near) {
    if (!level) for (const { k, g } of split(p, near)) { const m = new THREE.Mesh(g, M[k]); m.name = ''; m.castShadow = m.receiveShadow = true; to.add(m); }
    else { const b = baked(p, near, false); if (b) { list.push([b, joints.push(to) - 1]); if (loose) to.add(new THREE.Mesh(looseShape(b), M)); } }
    if (p.data.track && level < 2) to.add(linkMesh(level, M, p.data.rubber));
    for (const c of p.kids) { const n = node(to, c.name, ...c.at); n.rotation.set(...c.turn); Object.assign(n.userData, c.data); hang(n, c, near.map((q) => [q[0] - c.at[0], q[1] - c.at[1], q[2] - c.at[2], q[3], q[4], q[5]])); }
  }
  const BELLY = [0, 0, 0, 0.56, 0.5, 0.44], brow = r.head === 'cyclops' ? r.face : '';
  hang(drive, make('drive', r.drive, level)[0], [[0, 1.3, 0, 0.56, 0.5, 0.44]]); hang(torso, make('body', r.body, level)[0], []);
  if (!level) { const t = plateText(r), m = new THREE.Mesh(memo('pt', () => new THREE.PlaneGeometry(0.196, 0.0735)), t.m), [y, z] = PLATE[r.body]; m.position.set(0.055, y, z); m.rotation.y = Math.PI; m.name = 'label'; m.receiveShadow = true; torso.add(m); own.push(t); }
  hang(head, make('head', r.head, level, brow)[0], [[0, -0.56, 0, 0.56, 0.5, 0.44]]);
  if (SCREEN[r.head]) { const m = new THREE.Mesh(screenShape(r.head, level), S.m); m.name = 'screen'; m.position.set(0, SCREEN[r.head][2], SCREEN[r.head][3]); m.receiveShadow = true; head.add(m); }
  if (r.addon !== 'none') { const [b, h] = make('addon', r.addon, level); const at = ON[r.head]?.[r.addon], hat = at ? node(head, 'hat', ...at) : head; hang(at && r.addon === 'dish' ? hat : torso, b, []); hang(hat, h, []); }
  root.traverse((o) => { if (o.name === 'flame') { const m = new THREE.Mesh(flameShape(), flame(GLOW[r.glow])); m.name = 'burn'; o.add(m); } });
  const [L, R] = make('arms', r.arms, level).map((p, i) => { const s = i ? 1 : -1, a = node(torso, p.name, s * wide, 0.22, 0); hang(a, p, [[-s * wide, -0.22, 0, ...BELLY.slice(3)]]); return a; });
  if (level && !loose) own.push(weld(root, list, joints, M, r.name));
  const [outL, outR] = (REACH[r.drive]?.[r.arms] || [0, 0]).map((v) => Math.max(0, v + 0.62 - wide) / 0.85);
  const find = (n) => { const a = []; root.traverse((o) => o.name === n && a.push(o)); return a; };
  const legs = [find('legL')[0], find('legR')[0]].filter(Boolean).map((l) => { const k = l.children.find((c) => c.name === 'shin'); return [l, k, k.children.find((c) => c.name === 'foot')]; }), foreL = L.children.find((c) => c.name === 'fore'), foreR = R.children.find((c) => c.name === 'fore');
  const N = { wheel: find('wheel'), cleats: find('cleats'), wing: find('wing'), flame: find('flame'), thrust: find('thrust'), drill: find('drill'), jaw: find('jaw'), plate: find('dish'), antenna: find('antenna'), eye: find('eye')[0], pupil: find('pupil'), lid: find('lid') };
  let dist = 0, last = 0;
  function animate(t, o = {}) {
    const sp = o.speed || 0, dt = Math.min(0.1, Math.max(0, t - last)); last = t; dist += sp * dt;
    const D = o.dist ?? dist, breathe = Math.sin(t * 2.1);
    lift.position.y = r.drive === 'hover' ? 0.2 + Math.sin(t * 1.7) * 0.07 : 0; const go = legs.length ? Math.min(1, sp * 1.4) : 0; if (go) lift.position.y = (-0.058 + Math.cos(D * 10) * -0.012) * go;
    torso.position.y = 1.3 + breathe * 0.012; torso.rotation.set(sp * 0.035, 0, Math.sin(t * 1.05) * 0.012);
    head.rotation.set(Math.sin(t * 0.9) * 0.03 + (o.lookY || 0) * 0.3, (o.look ?? Math.sin(t * 0.55) * 0.22) + (o.turn || 0) * 0.25, Math.sin(t * 0.8) * 0.045);
    const wave = o.wave ?? 1, w = wave * (0.5 + 0.5 * Math.sin(t * 0.8 + 0.7) > 0.25 ? 1 : 0.9);
    R.rotation.set(0, 0, 0.16 + w * 1.05 + outR * (1 - w)); foreR.rotation.set(0, 0, w * (1.45 + Math.sin(t * 6.5) * 0.24));
    L.rotation.set(sp ? Math.sin(D * 5) * 0.3 : Math.sin(t * 1.3) * 0.05, 0, -0.2 - outL + breathe * 0.02); foreL.rotation.set(-0.34, 0, 0.1);
    N.wheel.forEach((q) => { q.rotation.x = D * (q.userData.k || 3.4); }); if (N.cleats.length) N.cleats.forEach((c) => { const d = Math.round(D * 1000) / 1000; if (c.userData.d !== d) { c.userData.d = d; placeCleats(c, D * 0.36); } });
    legs.forEach(([hip, knee, foot], i) => { /* where the sole should be, then the two angles that put it there */
      const f = D * 5 + i * Math.PI, z = -0.3 * go * Math.sin(f), up = Math.max(0, -Math.cos(f)) * 0.1 * go, y = 0.56 + lift.position.y * (go ? 1 : 0) - up, c = Math.min(0.5599, Math.hypot(z, y)), a = Math.acos(Math.min(1, (0.0961 + c * c - 0.0625) / (0.62 * c)));
      hip.rotation.x = Math.atan2(-z, y) - a; knee.rotation.x = Math.PI - Math.acos(Math.max(-1, Math.min(1, (0.1586 - c * c) / 0.155))); foot.rotation.x = -hip.rotation.x - knee.rotation.x + up * 1.6 * Math.sin(f);
    });
    N.wing.forEach((q) => { q.rotation.y = q.userData.s * (0.25 + Math.sin(t * 3) * 0.16); }); N.flame.forEach((q, i) => { q.scale.y = 0.8 + 0.35 * Math.abs(Math.sin(t * 23 + i * 2)); }); N.thrust.forEach((q) => { q.scale.setScalar(1 + Math.sin(t * 9) * 0.06); });
    N.drill.forEach((q) => { q.rotation.y = t * 7; }); N.jaw.forEach((q) => { q.rotation.z = q.userData.s * (0.12 + 0.16 * Math.sin(t * 2)); }); N.plate.forEach((q) => { q.rotation.y = t * 0.8; }); N.antenna.forEach((q) => { q.rotation.z = Math.sin(t * 3.1) * 0.06; });
    const blink = t % 4.2 > 4.05 || t % 9.7 > 9.6; S.set(o.face || r.face, blink, o.look ? o.look * 1.4 : Math.sin(t * 0.55) * 0.6); if (N.eye) { N.eye.scale.y = blink ? 0.12 : 1; N.eye.position.x = (o.look ?? Math.sin(t * 0.55) * 0.3) * 0.12; }
    N.pupil.forEach((q) => { q.position.x = q.userData.x * (o.look < -0.25 ? -1 : 1); }); N.lid.forEach((q) => { q.scale.y = blink ? 1 : 0.001; q.position.z = blink ? 0.022 : -0.02; });
  }
  animate(0);
  let tris = 0; root.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.count || 1); });
  return { root, recipe: r, detail, loose, animate, tris: Math.round(tris), nodes: { head, torso, drive, armL: L, armR: R }, dispose() { for (const o of own) o.dispose(); } };
}

/* one drawing for the whole robot: every corner follows the joint it was hung on */
function weld(root, list, joints, mat, name) {
  let nv = 0, ni = 0; for (const [b] of list) { nv += b.P.length / 3; ni += b.I.length; } const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), W = new Uint8Array(nv * 4), J = new Uint8Array(nv * 4), F = new Uint8Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, t = 0;
  for (const [b, j] of list) { const n = b.P.length / 3; P.set(b.P, v * 3); N.set(b.N, v * 3); W.set(b.W, v * 4); for (let i = 0; i < n; i++) { J[(v + i) * 4] = j; F[(v + i) * 4] = 255; } for (let i = 0; i < b.I.length; i++) I[t + i] = b.I[i] + v; v += n; t += b.I.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', attr(P, 3)); g.setAttribute('normal', attr(N, 3)); g.setAttribute('aW', attr(W, 4, true)); g.setAttribute('skinIndex', attr(J, 4)); g.setAttribute('skinWeight', attr(F, 4, true)); g.setIndex(attr(I, 1));
  const m = new THREE.SkinnedMesh(g, mat), s = new THREE.Skeleton(joints, joints.map(() => new THREE.Matrix4())); m.name = 'robot'; m.castShadow = m.receiveShadow = true; g.boundingSphere = m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.6, 0), 2.3); m.bind(s, new THREE.Matrix4()); root.add(m); return { dispose() { g.dispose(); s.dispose(); } };
}
const looseShape = (b) => (b.loose ??= (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', attr(b.P, 3)); g.setAttribute('normal', attr(b.N, 3)); g.setAttribute('aW', attr(b.W, 4, true)); g.setIndex(attr(b.I, 1)); return g; })());

/* ---------- a studio to stand it in ---------- */
export function studioLights(scene, { rim = '#f2b648', fill = '#8eb0ff', key = 3.2, env = null, envIntensity = 0.45 } = {}) {
  if (env) { scene.environment = env; scene.environmentIntensity = envIntensity; }
  const k = new THREE.DirectionalLight('#fff1dc', key); k.position.set(3.2, 5.4, 4.6); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.03; k.shadow.radius = 5; Object.assign(k.shadow.camera, { left: -3, right: 3, top: 4, bottom: -2, near: 1, far: 16 });
  const f = new THREE.DirectionalLight(fill, 0.9); f.position.set(-4, 2, 3); const b = new THREE.DirectionalLight(rim, 3.4); b.position.set(-3, 3.6, -4.4); const c = new THREE.DirectionalLight(rim, 1.6); c.position.set(4, 2, -4);
  const g = new THREE.Group(); g.add(k, f, b, c); scene.add(g); return g;
}

/* n random points spread over the robot's surface: positions, normals and what they sit on, for point clouds.
   tone: 0 body, 1 accent, 2 glowing, 3 metal */
export function samplePoints(recipe, n, seed = 1, animateTo = 1.9) {
  const bot = buildRobot(recipe, { detail: 'mid', loose: true }); bot.animate(animateTo, { look: 0, wave: 1 }); bot.root.updateMatrixWorld(true);
  const R = rand(seed), TONE = [0, 1, 3, 3, 0, 0, 2, 0, 3, 0, 2, 2], tris = []; let area = 0;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), im = new THREE.Matrix4(), w = new THREE.Matrix4();
  bot.root.traverse((o) => { if (!o.isMesh) return; const g = o.geometry, p = g.attributes.position, K = g.attributes.aW, I = g.index.array;
    for (let q = 0; q < (o.isInstancedMesh ? o.count : 1); q++) { w.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(q, im); w.multiply(im); }
      for (let i = 0; i < I.length; i += 3) { A.fromBufferAttribute(p, I[i]).applyMatrix4(w); B.fromBufferAttribute(p, I[i + 1]).applyMatrix4(w).sub(A); C.fromBufferAttribute(p, I[i + 2]).applyMatrix4(w).sub(A); const x = B.y * C.z - B.z * C.y, y = B.z * C.x - B.x * C.z, z = B.x * C.y - B.y * C.x, l = Math.hypot(x, y, z); if (l < 2e-7) continue; area += l / 2; tris.push([area, A.x, A.y, A.z, A.x + B.x, A.y + B.y, A.z + B.z, A.x + C.x, A.y + C.y, A.z + C.z, x / l, y / l, z / l, o.name === 'screen' ? 4 : TONE[K.array[I[i] * 4 + 3]]]); } } });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), tone = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const v = R() * area; let lo = 0, hi = tris.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (tris[m][0] < v) lo = m + 1; else hi = m; } const q = tris[lo]; let a = R(), b = R(); if (a + b > 1) { a = 1 - a; b = 1 - b; } for (let j = 0; j < 3; j++) { pos[i * 3 + j] = q[1 + j] + (q[4 + j] - q[1 + j]) * a + (q[7 + j] - q[1 + j]) * b; nor[i * 3 + j] = q[10 + j]; } tone[i] = q[13]; }
  bot.dispose(); return { pos, nor, tone };
}
