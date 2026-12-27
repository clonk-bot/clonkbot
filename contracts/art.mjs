/* The portrait a minted robot carries. This file is the readable source of the drawing; build.mjs packs these pieces into
   ClonkbotArt.sol, and the contract joins them again when somebody asks for a picture.
   600 x 600, front view, the same proportions as site/js/robot.js (1 unit = 150 px, ground at y 530).
   Control characters stand for values the contract fills in, see VAR. */
import { HEX, PARTS } from '../site/js/robot.js';

export const VAR = { tint: '\x01', p1: '\x02', p2: '\x03', p3: '\x04', a1: '\x05', a2: '\x06', a3: '\x07', glow: '\x08', left: '\x0b', right: '\x0c' };
const V = VAR, n = (v) => String(Math.round(v * 10) / 10).replace(/^(-?)0\./, '$1.');

/* fills: P paint, A accent, M metal, B brass, K dark, R rubber, G glow */
const F = { P: 'url(#p)', A: 'url(#a)', M: 'url(#m)', B: 'url(#b)', K: 'url(#k)', G: 'currentColor', W: '#fff', X: '#1a1510' };
const f = (c, o) => ` fill="${F[c]}"` + (o ? ` opacity="${n(o)}"` : '');
const rect = (c, x, y, w, h, r = 0, o) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${r ? ` rx="${n(r)}"` : ''}${f(c, o)}/>`;
const box = (c, cx, cy, w, h, r, o) => rect(c, cx - w / 2, cy - h / 2, w, h, r, o);
const dot = (c, x, y, r, o) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}"${f(c, o)}/>`;
const oval = (c, x, y, a, b, o) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(a)}" ry="${n(b)}"${f(c, o)}/>`;
const path = (c, d, o) => `<path d="${d}"${f(c, o)}/>`;
const line = (c, d, w, o) => `<path d="${d}" fill="none" stroke="${F[c]}" stroke-width="${n(w)}"${o ? ` opacity="${n(o)}"` : ''} stroke-linecap="round"/>`;
const g = (t, ...k) => `<g transform="${t}">${k.join('')}</g>`;
const both = (s) => s + g('matrix(-1 0 0 1 600 0)', s);

/* ---------- scene ---------- */
const lin = (id, x, y, ...s) => `<linearGradient id="${id}" x1="${x}" x2="${1 - x}" y2="${y}">` + s.map(([o, c]) => `<stop${o ? ` offset="${n(o)}"` : ''} stop-color="${c}"/>`).join('') + '</linearGradient>';
const scene = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" color="' + V.glow + '"><defs>'
  + lin('s', 0, 1, [0, '#fff'], [0.62, V.tint], [0.8, V.tint], [1, '#fdf9f0']).replace('x2="1"', 'x2="0"')
  + lin('p', 0.85, 1, [0, V.p1], [0.42, V.p2], [1, V.p3]) + lin('a', 0.85, 1, [0, V.a1], [0.42, V.a2], [1, V.a3])
  + lin('m', 1, 0, [0, '#8d867e'], [0.3, '#d8d3cb'], [1, '#4e4943']) + lin('b', 1, 1, [0, '#efcf8d'], [0.45, '#b98a45'], [1, '#7d5825']) + lin('k', 1, 1, [0, '#4a453f'], [0.35, '#26221e'], [1, '#12100d'])
  + '</defs>' + rect('X', 0, 0, 600, 600).replace(F.X, 'url(#s)') + '<g fill="#5a4a30">' + '<ellipse cx="236" cy="530" rx="172" ry="19" opacity=".13"/><ellipse cx="270" cy="531" rx="126" ry="12" opacity=".2"/></g>';

/* ---------- behind the body ---------- */
const feather = 'M318 312 L393 234 486 219 453 267 465 297 411 309 408 336 336 348Z';
const wing = path('A', feather) + line('X', 'M330 322 L470 228M336 334 L450 294', 2.5, 0.28) + line('W', 'M322 311 L395 237 476 224', 3, 0.45);
const back = {
  none: '', lightbar: '', horns: '', crown: '',
  wings: both(wing),
  jetpack: both(path('G', 'M352 404 Q374 470 396 404Z', 0.5) + path('W', 'M362 404 Q374 440 386 404Z', 0.8) + path('M', 'M360 372h28l10 34h-48Z') + rect('A', 349, 258, 50, 120, 14) + path('P', 'M349 276a25 34 0 0 1 50 0Z') + rect('B', 347, 300, 54, 9, 3) + rect('W', 384, 286, 6, 78, 3, 0.35)),
  dish: line('M', 'M238 282 L196 232', 11) + g('translate(172 200) rotate(-38)', path('A', 'M-52 0 Q0 74 52 0Z'), oval('B', 0, 0, 53, 15), oval('K', 0, 0, 46, 11), rect('M', -2.5, -36, 5, 44, 2), dot('M', 0, -38, 11), dot('G', 0, -38, 9), line('W', 'M20 27 Q36 17 43 6', 4, 0.4)),
};

/* ---------- what it stands on ---------- */
const hip = path('M', 'M270 400h60l14 42h-88Z'), cleats = Array.from({ length: 8 }, (_, i) => `M195 ${453 + i * 10}h54`).join('');
const drive = {
  treads: hip + box('M', 300, 446, 140, 24, 9) + both(box('K', 378, 484, 60, 94, 17) + g('translate(156)', `<path d="${cleats}" stroke="#4b453e" stroke-width="5" stroke-linecap="round"/><path d="${cleats}" stroke="#0e0c0a" stroke-width="2" transform="translate(0 4)" opacity=".7"/>`) + box('A', 378, 441, 72, 25, 9) + rect('W', 356, 433, 46, 4, 2, 0.45)),
  legs: box('M', 300, 419, 108, 30, 11) + both(rect('M', 335, 426, 22, 46, 6) + dot('B', 346, 430, 17) + dot('A', 346, 471, 17) + box('P', 346, 491, 42, 36, 10) + path('A', 'M317 527 V516 Q318 501 336 501 H356 Q374 501 376 516 V527Z') + rect('K', 314, 522, 64, 9, 4) + rect('W', 354, 480, 7, 20, 3, 0.4) + line('W', 'M352 506 Q366 506 369 515', 3, 0.5)),
  wheels: hip + both(line('M', 'M330 452 L372 482', 13) + box('K', 382, 486, 38, 90, 17) + `<path d="M364 456h36M363 468h38M363 480h38M363 492h38M363 504h38M364 516h36" stroke="#4b453e" stroke-width="3.5"/>` + box('P', 359, 486, 11, 50, 5) + box('B', 352, 486, 9, 20, 4)) + box('A', 300, 449, 126, 32, 13) + rect('W', 262, 438, 88, 4, 2, 0.45) + rect('K', 252, 458, 96, 4, 2, 0.35),
  hover: hip + oval('G', 300, 500, 62, 15, 0.22) + oval('G', 300, 492, 44, 10, 0.55) + path('K', 'M249 468h102l-14 20h-74Z') + path('P', 'M214 442h172q-16 32-52 32h-68q-36 0-52-32Z') + oval('A', 300, 442, 91, 14) + oval('M', 300, 437, 58, 8) + line('W', 'M330 453 Q372 450 384 441', 3, 0.55) + line('G', 'M268 486 Q300 495 332 486', 6),
};

/* ---------- body ---------- */
const chest = box('K', 300, 316, 64, 47, 9) + line('B', 'M278 305h18M278 315h18M278 325h18', 4.5) + dot('G', 315, 315, 12) + dot('W', 318, 311, 4, 0.7) + rect('W', 274, 296, 52, 3, 1.5, 0.2);
const neck = path('M', 'M280 238h40l6 28h-52Z') + rect('B', 274, 244, 52, 9, 4);
const body = {
  barrel: neck + path('P', 'M246 263 Q300 252 354 263 C382 284 388 306 387 322 C387 352 376 384 370 398 Q352 411 300 411 Q248 411 230 398 C224 384 213 352 213 322 C212 306 218 284 246 263Z') + path('B', 'M213 339 Q300 362 387 339 L386 349 Q300 372 214 349Z') + box('A', 300, 385, 68, 28, 9) + rect('W', 270, 374, 60, 4, 2, 0.45) + line('W', 'M362 285 Q374 302 374 324', 8, 0.5) + line('X', 'M232 296l7 4M244 372l5-3M356 377l4 4', 3, 0.35) + chest,
  crate: neck + rect('P', 219, 261, 162, 149, 15) + rect('W', 246, 266, 108, 5, 2.5, 0.5) + both(rect('A', 359, 257, 22, 157, 7) + dot('B', 370, 277, 5.5) + dot('B', 370, 394, 5.5)) + rect('W', 373, 288, 4, 94, 2, 0.4) + line('K', 'M256 370h88M256 386h88', 7) + line('X', 'M250 290l6 5M341 351l6-3M249 346l3 5', 3, 0.35) + chest,
  capsule: neck + rect('P', 232, 254, 136, 162, 64) + path('A', 'M232 353 Q300 372 368 353 L366 376 Q300 396 234 376Z') + line('W', 'M344 276 Q357 292 357 322', 8, 0.5) + line('W', 'M322 367 Q350 364 362 360', 3, 0.5) + line('X', 'M249 300l5 5M262 398l6 2', 3, 0.35) + chest,
};

/* ---------- head ---------- */
const antenna = (x, y, k) => rect('M', x - 3, y - 50 * k, 6, 50 * k + 8, 2) + path('M', `M${x - 11} ${y + 6}l4-12h14l4 12Z`) + dot('G', x, y - 50 * k - 5, 21, 0.25) + dot('M', x, y - 50 * k - 5, 15) + dot('G', x, y - 50 * k - 5, 12.5) + dot('W', x + 4, y - 50 * k - 9, 4, 0.8);
const glass = (cx, cy, w, h, r) => box('K', cx, cy, w, h, r) + path('W', `M${n(cx + w * 0.08)} ${n(cy - h / 2 + 5)}h${n(w * 0.3)}l${n(-w * 0.2)} ${n(h - 10)}h${n(-w * 0.18)}Z`, 0.09);
const screen = (cy, sx, sy = sx) => `<g transform="translate(${n(300 - 9 * sx)} ${n(cy - 4.5 * sy)}) scale(${sx}${sy === sx ? '' : ' ' + sy})">`;
const head = {
  tube: antenna(336, 112, 1) + both(rect('B', 386, 147, 17, 64, 6) + rect('P', 400, 153, 13, 52, 6) + rect('M', 411, 169, 9, 20, 4)) + box('A', 300, 179, 178, 136, 28) + rect('W', 238, 116, 124, 5, 2.5, 0.5) + box('B', 300, 179, 160, 119, 23) + glass(300, 179, 147, 106, 17) + screen(178, 6),
  dome: antenna(300, 100, 0.7) + oval('B', 300, 240, 66, 11) + both(rect('A', 378, 149, 27, 58, 10) + rect('K', 402, 163, 7, 30, 3)) + oval('P', 300, 172, 92, 80) + line('W', 'M330 103 Q356 111 370 134', 7, 0.5) + box('A', 300, 178, 150, 106, 25) + rect('W', 248, 129, 104, 4, 2, 0.45) + glass(300, 178, 133, 90, 16) + screen(178, 5.7) + '',
  visor: both(rect('A', 366, 142, 17, 76, 7)) + rect('P', 230, 105, 140, 142, 42) + line('W', 'M332 112 Q354 118 360 138', 6, 0.5) + path('A', 'M289 140 L291 92 Q300 82 309 92 L311 140Z') + rect('W', 304, 93, 3, 40, 1.5, 0.45) + box('A', 300, 224, 80, 27, 9) + line('K', 'M285 218v13M300 218v13M315 218v13', 6) + glass(300, 170, 158, 70, 23) + screen(170, 6.2, 5.3),
  bucket: antenna(272, 104, 0.75) + path('M', 'M245 116l14-14h82l14 14Z') + both(dot('B', 383, 170, 11)) + path('P', 'M231 116h138l16 126h-170Z') + line('W', 'M360 124 L371 214', 6, 0.45) + rect('B', 225, 110, 150, 11, 5) + rect('A', 209, 232, 182, 17, 8) + rect('W', 300, 235, 82, 4, 2, 0.45) + box('A', 300, 178, 128, 88, 17) + rect('W', 256, 138, 88, 4, 2, 0.45) + glass(300, 178, 112, 72, 13) + screen(178, 5),
  cyclops: antenna(332, 102, 0.8) + both(rect('M', 378, 154, 16, 46, 6) + rect('K', 391, 163, 7, 28, 3)) + dot('P', 300, 177, 86) + line('W', 'M340 108 Q366 124 375 152', 7, 0.5) + dot('A', 300, 177, 70) + dot('B', 300, 177, 63) + dot('K', 300, 177, 54) + '<g fill="none" stroke="currentColor"><circle cx="300" cy="177" r="30" stroke-width="18" opacity=".25"/><circle cx="300" cy="177" r="30" stroke-width="10"/></g>' + dot('G', 300, 177, 14) + path('W', 'M312 128 Q342 134 350 164 L336 166 Q330 146 306 142Z', 0.16) + '<g>',
};
const FACES = {
  happy: ['..##..........##..', '.####........####.', '##..##......##..##', '#....#......#....#', '', '', '.....#......#.....', '.....##....##.....', '......######......'],
  calm: ['', '', '######......######', '######......######', '', '', '', '......######......'],
  angry: ['##..............##', '.###..........###.', '..####......####..', '..####......####..', '...##........##...', '', '......######......', '.....#......#.....'],
  wink: ['..##..............', '.####.............', '.####......######.', '.####......######.', '..##..............', '', '.....#......#.....', '......#....##.....', '.......####.......'],
  wide: ['..####......####..', '.##..##....##..##.', '.##..##....##..##.', '.##..##....##..##.', '..####......####..', '', '........##........', '.......#..#.......', '........##........'],
};
const pixels = (rows) => rows.map((r, y) => [...r.matchAll(/#+/g)].map((m) => `M${m.index} ${y}.5h${m[0].length}`).join('')).join('');
const brow = (a) => g(`rotate(${a} 300 130)`, rect('A', 236, 108, 128, 40, 12) + rect('W', 250, 113, 100, 4, 2, 0.45));

/* ---------- on top of the head ---------- */
const spike = (x, y) => path('B', `M${x - 13} 98 L${x} ${y} L${x + 13} 98Z`) + dot('B', x, y - 1, 8) + dot('G', x, y - 1, 6);
const front = {
  none: '', wings: '', jetpack: '', dish: '',
  lightbar: rect('K', 241, 96, 118, 14, 5) + '<rect x="248" y="75" width="50" height="23" rx="8" fill="#f4553f"/><rect x="302" y="75" width="50" height="23" rx="8" fill="#4d8df2"/>' + line('W', 'M258 81h28M312 81h28', 4, 0.6),
  horns: both(path('B', 'M356 132 C396 134 432 104 408 40 C404 84 388 98 350 100Z') + line('W', 'M384 109 Q412 92 409 62', 4, 0.45) + rect('K', 346, 97, 16, 38, 6, 0.6)),
  crown: spike(262, 60) + spike(338, 60) + spike(281, 48) + spike(319, 48) + spike(300, 42) + path('B', 'M248 92 Q300 104 352 92 L346 113 Q300 124 254 113Z') + line('W', 'M306 105 Q332 103 342 100', 3, 0.6) + dot('G', 300, 108, 5),
};

/* ---------- arms: the left one hangs, the right one waves ---------- */
const upper = rect('M', -9, 6, 18, 50, 4), shoulder = dot('A', 0, 0, 27) + dot('B', 0, 0, 10) + line('W', 'M10-17 Q17-12 19-4', 4, 0.55);
const fore = dot('B', 0, 0, 15) + rect('P', -19, 9, 38, 50, 12) + rect('A', -11, 20, 22, 28, 6) + rect('W', -7, 24, 14, 3, 1.5, 0.45) + rect('M', -11, 57, 22, 14, 4);
const finger = (a) => g(`translate(0 86) rotate(${a})`, rect('M', -3.5, 0, 7, 20, 3), oval('A', 0, 24, 6.5, 11));
const jaw = path('A', 'M1 78 C40 84 40 122 9 135 C20 114 16 99 -2 94Z') + line('W', 'M15 88 Q28 98 26 112', 3, 0.5);
const end = {
  claw: path('M', 'M-16 68h32l-5 17h-22Z') + jaw + g('scale(-1 1)', jaw),
  hand: finger(28) + finger(0) + finger(-28) + g('translate(-12 78) rotate(66)', rect('M', -3.5, 0, 7, 13, 3), oval('A', 0, 16, 7, 9)) + rect('P', -17, 68, 34, 27, 10),
  hammer: rect('M', -7, 66, 14, 22, 3) + rect('A', -28, 82, 56, 46, 8) + rect('B', -38, 78, 15, 54, 5) + rect('B', 23, 78, 15, 54, 5) + rect('W', -20, 87, 40, 5, 2.5, 0.45),
  drill: rect('B', -23, 68, 46, 13, 5) + path('M', 'M-21 81h42L2 142h-4Z') + line('A', 'M-18 90 L17 84M-15 102 L13 96M-11 114 L9 108M-7 126 L5 120', 5.5),
};
const armA = `<g transform="translate(${V.left} 302) rotate(9)">` + upper + shoulder + '<g transform="translate(0 55) rotate(-4)">' + fore;
const armB = `</g></g><g transform="translate(${V.right} 302)">` + g('rotate(-69)', upper) + shoulder + '<g transform="translate(50 19) rotate(-154)">' + fore;

/* the pieces in the order the contract looks them up */
const each = (o, k) => PARTS[k].map((v) => o[v]);
export const LAYOUT = { scene: 0, back: 1, drive: 8, body: 12, head: 15, face: 20, brow: 25, faceA: 30, faceB: 31, faceC: 32, front: 33, armA: 40, armB: 41, close: 42, end: 43 };
export const CHUNKS = [
  scene, ...each(back, 'addon'), ...each(drive, 'drive'), ...each(body, 'body'), ...each(head, 'head'),
  ...PARTS.face.map((k) => pixels(FACES[k])), ...each({ happy: '', wide: '', calm: brow(0), angry: brow(9), wink: brow(-9) }, 'face').map((s) => s + '</g>'),
  '<g fill="none" stroke="currentColor"><path stroke-width="1.9" opacity=".2" d="', '"/><path stroke-width=".86" stroke-dasharray=".86.14" d="', '"/></g></g>',
  ...each(front, 'addon'), armA, armB, '</g></g></svg>', ...each(end, 'arms'),
];

/* ---------- colours, worked out once here so the contract only looks them up ---------- */
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));
export const shades = (h, dark = h === HEX.PAINT.black) => [mix(h, '#ffffff', dark ? 0.24 : 0.42), h, mix(h, '#2a1a10', dark ? 0.5 : 0.3)];
export const tint = (h) => (h === HEX.PAINT.black ? '#dcd6cb' : mix(h, '#ffffff', 0.62));
export const COLOURS = { paint: PARTS.paint.map((k) => shades(HEX.PAINT[k])), accent: PARTS.accent.map((k) => shades(HEX.PAINT[k])), tint: PARTS.paint.map((k) => tint(HEX.PAINT[k])), glow: PARTS.glow.map((k) => HEX.GLOW[k]) };
export const SHIFT = [0, 6, -7]; /* how far each body pushes its shoulders out */

/* the same assembly the contract does, for previews and to check it against */
export function draw(digits) {
  const d = [...digits].map(Number), L = LAYOUT, C = CHUNKS, [a1, a2, a3] = COLOURS.accent[d[7]], [p1, p2, p3] = COLOURS.paint[d[6]], s = SHIFT[d[1]];
  const v = { tint: COLOURS.tint[d[6]], p1, p2, p3, a1, a2, a3, glow: COLOURS.glow[d[8]], left: 203 - s, right: 397 + s };
  const face = d[0] === 4 ? C[L.brow + d[5]] : C[L.faceA] + C[L.face + d[5]] + C[L.faceB] + C[L.face + d[5]] + C[L.faceC];
  let out = C[L.scene] + C[L.back + d[4]] + C[L.drive + d[2]] + C[L.body + d[1]] + C[L.head + d[0]] + face + C[L.front + d[4]] + C[L.armA] + C[L.end + d[3]] + C[L.armB] + C[L.end + d[3]] + C[L.close];
  for (const k in VAR) out = out.replaceAll(VAR[k], v[k]); return out;
}
