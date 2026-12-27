/* What the page and the server agree on: names, phrases, modes, points, places, and how fast a computer racer goes.
   Plain data and plain functions, with nothing from the page and nothing from the server. */
import { WAYS } from './ways.js';
export const V = 1;

/* ---------- names ---------- */
export const NAME = /^[A-Za-z][A-Za-z0-9_]{2,15}$/;
export const RENAME_EVERY = 7 * 86400e3, UNUSED = 180 * 86400e3;
/* the secret a browser makes for itself: 32 random bytes as base64url. The device key is the same text */
export const SECRET = /^[A-Za-z0-9_-]{43}$/;
/* two names that look alike count as one name */
export const fold = (s) => String(s).toLowerCase().replace(/0/g, 'o').replace(/[1l]/g, 'i').replace(/_/g, '');
const loose = (s) => fold(s).replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't').replace(/8/g, 'b');
/* the starter robots and the locals of the island, as in robot.js and open/crew-data.js */
export const ROBOTS = ['bolt', 'ember_fox', 'moss_hauler', 'sky_medic', 'night_drill', 'scout_bot', 'rose_guard', 'blue_courier', 'violet_dj', 'siren_unit', 'gold_king', 'pit_miner'];
export const LOCALS = ['tin_wrench', 'fern_pot', 'pine_ranger', 'sandy_broom', 'old_lens', 'still_pond', 'salt_line', 'box_hedge', 'log_bear', 'shell_seeker', 'rivet', 'dab', 'servo', 'chirp', 'pixel_frog'];
const WITHIN = ['clonkbot', 'admin', 'moderator', 'official', 'coinbase'].map(loose);
const WHOLE = new Set(['mod', 'mods', 'support', 'help', 'base', 'system', 'server', 'staff', 'team', 'owner', 'root', 'host', 'guest', 'player', 'computer', 'bot', 'robot', 'everyone', 'nobody', 'anonymous', 'null', 'undefined', 'deleted', 'removed', 'you', ...ROBOTS, ...LOCALS].map(loose));
/* Slurs and sexual words, kept as numbers so that the words themselves stand nowhere. To add one, put mark('word') here:
   in the first list when it may not appear anywhere in a name, in the second when only the whole name is refused. */
export function mark(word) { let h = 0x811c9dc5; for (const c of loose(word)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0; return h; }
const RUDE = new Set([0xe6774d4a, 0xaddb803d, 0xadfe127f, 0xa856eb33, 0x91b887d3, 0x7c9ae63f, 0xa4705559, 0xd9eb56dd, 0x955b3ec5, 0xbce248a6, 0xb99bf986, 0x228f8ea8, 0x54882378, 0x98bd2385, 0xd95c3b1f, 0xc63ae6d4, 0x7b8e4465, 0xe90a4473, 0xac03ec98, 0x802bffde, 0x91e43548, 0x84f60e52, 0x948002a1, 0xf6a4b84e, 0x883eef41, 0xe7388312, 0xb90aa4f5, 0x81602170, 0x969839e9, 0x24d524d9, 0x37806886, 0xcae06e0b, 0xdba179d3, 0x8b8aca44, 0xba947f33, 0x68c5e105, 0xe0f915de, 0x124ee76c, 0x863e5506, 0x55df73b9, 0x9b48e485, 0x327915ae, 0xa6340682, 0x50e7eeba, 0xd2a00e61, 0xf9603045, 0x36c9c3b0]), RUDE_WHOLE = new Set([0xe00925c8, 0xb312c8d3, 0xdc08ae09, 0x3272efda, 0x9ad9074a, 0xa9ca7184, 0xbbe70fee, 0xed561f98, 0xd7337605, 0x6537d094, 0xb1f8089d, 0xb70ae53e, 0x7326f837, 0xd22719e7, 0x718d53ba, 0x7e8dde33, 0x7954dec0, 0xefc39037, 0xc8c8b2d0, 0x7df6521e, 0xf23e2de2, 0x1414e96a, 0x853febae, 0x21e8e371, 0x71f345e8, 0xa38c0fc5, 0x8900b1cb, 0xa01b13e7, 0x9e9fd1fc, 0x6ca5a98, 0x64364975, 0xc774f472, 0xf9603045, 0xdfee790b, 0x8b834668, 0xf007a037, 0x883eef41, 0x2c72e668, 0x66e47d74, 0x35b1a739, 0xb65a5933, 0x13a69720, 0x8b4f1ba2, 0xbb415a56, 0xbaf816c8, 0xca42c04, 0xa49a9c69, 0xfd442f20, 0x41ecf2d2, 0x56494292, 0xab4207bb]);
/* -> { ok, why: '' | 'form' | 'reserved' | 'rude', fold } */
export function checkName(name) {
  const text = typeof name === 'string' ? name : '', f = fold(text), l = loose(text), no = (why) => ({ ok: false, why, fold: f });
  if (!NAME.test(text) || f.length < 3) return no('form');
  const bare = loose(text.replace(/[0-9_]+$/, '')); if (WHOLE.has(l) || WHOLE.has(bare) || WITHIN.some((w) => l.includes(w))) return no('reserved');
  if (RUDE_WHOLE.has(mark(l)) || RUDE_WHOLE.has(mark(bare))) return no('rude');
  for (let i = 0; i < l.length; i++) for (let n = 3; n <= 12 && i + n <= l.length; n++) if (RUDE.has(mark(l.slice(i, i + n)))) return no('rude');
  return { ok: true, why: '', fold: f };
}
/* two other names close to a taken one; free(name) says whether nobody has it */
export function tips(name, free) { const base = String(name).replace(/[^A-Za-z0-9_]/g, '').replace(/^[^A-Za-z]+/, '').slice(0, 12) || 'driver', out = []; for (const end of ['_go', '_rx', '22', '_77', '_x2', '45', '_jr', '96', '_33', '_x9']) { const n = base + end; if (checkName(n).ok && free(n)) out.push(n); if (out.length === 2) break; } return out; }

/* ---------- robots ---------- */
/* a build code with the robot's name replaced by the player's, or null when it is not a build code */
const CHOICES = [7, 5, 6, 6, 7, 5, 8, 8, 7];
export function cleanBuild(code, name) { const m = /^[a-z0-9_]{1,24}-(\d{9})$/.exec(typeof code === 'string' ? code : ''); if (!m || [...m[1]].some((d, i) => +d >= CHOICES[i])) return null; return (String(name || 'robot').toLowerCase().replace(/[^a-z0-9_]/g, '') || 'robot') + '-' + m[1]; }
export const DRIVES = ['treads', 'legs', 'wheels', 'hover', 'treads', 'treads']; /* the last two are the frog's and the retro ones */
export const driveOf = (build) => DRIVES[+String(build).split('-')[1]?.[2]] || 'treads';
/* the starter robots drive for the computer: name and build code */
export const BOTS = ['bolt-000100000', 'ember_fox-221042270', 'moss_hauler-310051361', 'sky_medic-023110032', 'night_drill-410301704', 'scout_bot-102104173', 'rose_guard-201261611', 'blue_courier-322123460', 'violet_dj-011153526', 'siren_unit-112034044', 'gold_king-403262135', 'pit_miner-301332262'].map((build) => ({ name: build.split('-')[0], build }));

/* ---------- a room ---------- */
export const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', CODE = /^[A-HJ-NP-Z]{4}$/;
export const PLACES = 8, HOLD = 20e3 /* a dropped player keeps the place */;
export const MODES = [
  { id: 'race', name: 'Race', text: 'First through every gate wins' },
  { id: 'gears', name: 'Gear hunt', text: 'Three minutes. Most golden gears wins' },
  { id: 'drive', name: 'Free drive', text: 'Drive round the island together, no clock' },
];
export const POINTS = [10, 7, 5, 4, 3, 2, 1, 1];
export const PHRASES = ['Hello.', 'Nice robot.', 'Follow me.', 'Wait for me.', 'This way.', 'Ready when you are.', 'Good race.', 'Well driven.', 'One more?', 'Thank you.', 'Sorry.', 'See you later.'];
export const DEFAULTS = { mode: 'race', course: 0, max: 8, open: true, bots: 0, auto: false /* starts by itself, as a quick race does */ };
/* takes only what makes sense from a wish and keeps the rest of `was` */
export function cleanOpts(o, was = DEFAULTS) {
  const out = { mode: was.mode, course: was.course, max: was.max, open: was.open, bots: was.bots, auto: was.auto }, int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b; if (!o || typeof o !== 'object') return out;
  if (MODES.some((m) => m.id === o.mode)) out.mode = o.mode; if (int(o.course, 0, COURSES.length - 1)) out.course = o.course; if (int(o.max, 2, PLACES)) out.max = o.max; if (typeof o.open === 'boolean') out.open = o.open; if (typeof o.auto === 'boolean') out.auto = o.auto; if (int(o.bots, 0, PLACES - 1)) out.bots = o.bots;
  out.bots = Math.min(out.bots, out.max - 1); return out;
}

/* ---------- times and distances, in ms and metres ---------- */
export const AHEAD = 4000, AFTER_FIRST = 60e3, HUNT = 180e3, LONGEST = 600e3, FRAME = 100, AUTO = 20e3;
export const GEARS_OUT = 12, REACH = 4, FAST = 26;
/* the last number of a position */
export const FLAG = { air: 1, boost: 2, water: 4, ground: 16 /* set by the server for computer racers: no height is known, stand it on the ground */ };
/* top and boosted speed of the drives, as in open/play-drive.js; ground: tarmac, track, sand, grass */
export const SPEED = { wheels: { top: 20, fast: 26, ground: [1, 0.92, 0.6, 0.76] }, hover: { top: 19, fast: 25, ground: [1, 1, 0.97, 0.97] }, treads: { top: 15, fast: 22, ground: [1, 1, 0.94, 0.98] }, legs: { top: 13, fast: 21, ground: [1, 1, 0.86, 0.97] } };

/* ---------- courses, the grid and the gears ---------- */
export const COURSES = WAYS.courses.map((c) => ({ ...c, gates: c.gates.map(([x, z, ry]) => ({ x, z, ry })), line: c.line.map(([x, z, k]) => ({ x, z, k })) }));
/* place i (0 to 7) on the grid of a course (its number or the course itself). null: round the plaza, for a gear hunt and a free drive */
export function grid(course, i) {
  if (course == null) { const a = Math.PI + (i % PLACES) * Math.PI / 4, r = 9; return { x: Math.sin(a) * r, z: 20 + Math.cos(a) * r, ry: a }; }
  const g = COURSES[typeof course === 'object' ? course.id : course].gates[0], right = i % 2, back = 7 + (i >> 1) * 3.2 + right * 1.6, side = right ? -1.7 : 1.7, s = Math.sin(g.ry), c = Math.cos(g.ry);
  return { x: g.x - s * back + c * side, z: g.z - c * back - s * side, ry: g.ry };
}
export const GEAR_PLACES = WAYS.places.map(([x, z]) => ({ x, z }));
/* who is where in a race: [{ id, i (last gate passed), ms (when, or null), fin (ms or null), x, z }] -> ids, first place first */
export function standing(course, list) {
  const G = COURSES[course].gates, left = (p) => { const g = G[Math.min(G.length - 1, p.i + 1)]; return Math.hypot(g.x - p.x, g.z - p.z); };
  return [...list].sort((a, b) => (a.fin != null || b.fin != null ? (a.fin ?? 1e12) - (b.fin ?? 1e12) : b.i - a.i || left(a) - left(b)) ).map((p) => p.id);
}
/* land a robot can drive on, in squares of WAYS.cell metres */
export const LAND = (() => { const s = WAYS.side, c = WAYS.cell, raw = atob(WAYS.land), bits = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bits[i] = raw.charCodeAt(i); return { side: s, cell: c, free: (k) => k >= 0 && k < s * s && (bits[k >> 3] >> (k & 7) & 1) === 1, at: (x, z) => Math.min(s - 1, Math.max(0, Math.floor(z / c + s / 2))) * s + Math.min(s - 1, Math.max(0, Math.floor(x / c + s / 2))), x: (k) => (k % s - s / 2 + 0.5) * c, z: (k) => (Math.floor(k / s) - s / 2 + 0.5) * c }; })();
/* numbers that look random and are the same for the same seed */
export function dice(seed) { let s = seed >>> 0; const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.state = () => s; return f; }

/* ---------- how fast a computer racer goes, m/s. people: the drives of the people in the room; ground 0 to 3; skill 0 to 1.
   It leans towards the best drive among the people, so that nobody is left far behind and nobody is out of reach ---------- */
export function pace(drive, people, ground, skill) { const of = (d) => SPEED[d].top * SPEED[d].ground[ground], own = of(drive), best = people.length ? Math.max(...people.map(of)) : own; return (own + (best - own) * 0.7) * (0.92 + 0.2 * skill); }

/* ---------- plain sentences for refusals: why -> text ---------- */
export const WHY = {
  form: 'A name has 3 to 16 letters, digits or underscores and starts with a letter.', reserved: 'That name is reserved.', rude: 'That name is not allowed.', taken: 'Somebody has that name, or one that looks like it.', soon: 'A name can be changed once in 7 days.',
  key: 'That is not a device key.', nokey: 'No name belongs to that device key.', name: 'Choose a name first.', gone: 'There is no such room.', full: 'That room is full.', out: 'The host has removed you from that room.', busy: 'Too many tries. Wait a minute.', ticket: 'That invitation has run out. Enter the room again.', version: 'This page is older than the server. Load it again.', host: 'Only the host can do that.', alone: 'This needs at least two racers. Add a computer racer or wait for somebody.', running: 'A game is running.', order: 'That gate is not the next one.', place: 'You are not at that gate.', fast: 'That was too fast.', late: 'Somebody was quicker.', far: 'You are not at that gear.', elsewhere: 'You entered from another page.', crowd: 'The server is full. Try again later.', bad: 'The server did not understand that.',
};
