/* 0% markup: tin grains blow together into the figure, and the flow diagram beats once every 2.4 s. */
import { calm, onScreen } from './site.js';
const root = document.getElementById('stack');

/* ---------- the diagram ---------- */
const flow = root.querySelector('.stack-flow'), inReel = flow.querySelector('.stack-in'), outReel = flow.querySelector('.stack-out');
const cards = [...inReel.children], tiles = [...outReel.children], core = flow.querySelector('.stack-core'), parts = [...core.querySelectorAll('li')];
const [wireA, wireB] = flow.querySelectorAll('.stack-wire'), hold = flow.querySelector('.stack-hold'), stacked = matchMedia('(max-width:960px)');
let beat = 0;
const mod = (a, n) => ((a % n) + n) % n;
/* signed distance from the front of the reel, going the short way round */
const away = (i, at, n) => { const d = mod(i - at, n); return d > n / 2 ? d - n : d; };

function place() {
  cards.forEach((c, i) => {
    const d = away(i, beat, cards.length), a = Math.abs(d), s = c.style;
    c.classList.toggle('is-back', a > 0); s.setProperty('--z', 9 - a); s.setProperty('--o', a === 0 ? 1 : a === 1 ? 0.62 : 0);
    s.setProperty('--sc', a ? 0.9 : 1); s.setProperty('--dy', `${Math.sign(d) * (a === 0 ? 0 : a === 1 ? 36 : 14)}px`);
  });
  const flat = stacked.matches, step = flat ? [0, 58, 104, 130] : [0, 62, 108, 124];
  tiles.forEach((t, i) => {
    const d = away(i, beat, tiles.length), a = Math.abs(d), s = t.style, move = `${Math.sign(d) * step[a]}px`;
    t.classList.toggle('is-front', !a); t.classList.toggle('is-back', a > 1); s.setProperty('--z', 9 - a); s.setProperty('--o', [1, 0.94, 0.5, 0][a]);
    s.setProperty('--sc', [1, flat ? 0.76 : 0.86, flat ? 0.6 : 0.72, 0.5][a]); s.setProperty('--dx', flat ? move : '0px'); s.setProperty('--dy', flat ? '0px' : move);
  });
}
const front = () => cards[mod(beat, cards.length)];
const chip = () => { const l = front().querySelectorAll('li'); return l[mod(beat * 2 + 1 + Math.floor(beat / cards.length), l.length)]; };
function dark() { flow.querySelectorAll('.is-on, .is-lit').forEach((e) => e.classList.remove('is-on', 'is-lit')); }
function run(wire, ms) {
  const i = wire.firstElementChild, down = stacked.matches, axis = down ? 'Y' : 'X', size = down ? 44 : 56, len = down ? wire.offsetHeight : wire.offsetWidth;
  wire.style.setProperty('--k', getComputedStyle(front()).getPropertyValue('--k'));
  i.animate([{ transform: `translate${axis}(${-size}px)`, opacity: 1 }, { transform: `translate${axis}(${len}px)`, opacity: 1 }], { duration: ms, easing: 'cubic-bezier(.45,.05,.6,1)' });
}
const lightIn = () => { front().classList.add('is-lit'); chip().classList.add('is-on'); };
const lightCore = () => { core.classList.add('is-lit'); parts[+front().dataset.part].classList.add('is-on'); };
const lightOut = () => tiles[mod(beat, tiles.length)].classList.add('is-lit');
const go = (n) => { dark(); beat += n; place(); };
/* one beat: [what happens, how long until the next thing] = 2.4 s in all */
const SCORE = [[lightIn, 260], [() => run(wireA, 430), 370], [lightCore, 280], [() => run(wireB, 430), 370], [lightOut, 460], [() => go(1), 660]];
let at = 0, timer = 0, seen = false, held = false, over = 0;
function tick() { const [f, ms] = SCORE[at]; f(); at = (at + 1) % SCORE.length; timer = setTimeout(tick, ms); }
function sync() { const live = seen && !held && !over && !calm; if (live && !timer) timer = setTimeout(tick, 180); else if (!live) { clearTimeout(timer); timer = 0; } }
const still = () => { lightIn(); lightCore(); lightOut(); };
place(); if (calm) still(); stacked.addEventListener('change', place);
onScreen(flow, (on) => { seen = on; sync(); });
[inReel, outReel].forEach((r, k) => {
  const bit = 1 << k, focus = 4 << k;
  r.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { over |= bit; sync(); } });
  r.addEventListener('pointerleave', () => { over &= ~bit; sync(); });
  r.addEventListener('focus', () => { if (r.matches(':focus-visible')) { over |= focus; sync(); } });
  r.addEventListener('blur', () => { over &= ~focus; sync(); });
  r.addEventListener('keydown', (e) => { const n = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!n) return; e.preventDefault(); over |= focus; sync(); go(n); still(); at = SCORE.length - 1; });
});
if (!calm) {
  hold.hidden = false;
  hold.addEventListener('click', () => { held = !held; hold.classList.toggle('is-held', held); hold.setAttribute('aria-label', held ? 'Play the diagram' : 'Pause the diagram'); sync(); });
}

/* ---------- the figure: a hex nut of loose grains spins in, bursts, and settles as 0% ---------- */
const zero = root.querySelector('.stack-zero'), word = zero.firstElementChild, cv = zero.lastElementChild, g = cv.getContext('2d');
const token = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const clamp = (v) => Math.min(1, Math.max(0, v)), smooth = (v) => v * v * (3 - 2 * v), out3 = (v) => 1 - (1 - v) ** 3;
let playing = false;
function grains() {
  const cs = getComputedStyle(word), em = parseFloat(cs.fontSize), w = word.offsetWidth, h = zero.offsetHeight, pad = em * 1.9, dpr = Math.min(2, devicePixelRatio || 1);
  const W = w + pad * 2, H = h + pad * 1.5; Object.assign(cv.style, { left: -pad + 'px', top: -pad * 0.75 + 'px', width: W + 'px', height: H + 'px' });
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  /* draw the word once, exactly where the page has it, and read back which pixels are ink */
  g.font = `${cs.fontWeight} ${em}px ${cs.fontFamily}`; if ('letterSpacing' in g) g.letterSpacing = cs.letterSpacing;
  const m = g.measureText('0%'), asc = m.fontBoundingBoxAscent, box = word.getBoundingClientRect(), base = zero.getBoundingClientRect();
  g.fillStyle = '#000'; g.fillText('0%', pad, pad * 0.75 + box.top - base.top + asc);
  const px = g.getImageData(0, 0, cv.width, cv.height).data, step = Math.max(1, Math.round(em / 38 * dpr)), cx = pad + w / 2, cy = pad * 0.75 + h / 2, list = [];
  const tones = [token('--k-build'), token('--k-build'), token('--amber'), token('--amber-text')], R = em * 0.62;
  for (let y = 0; y < cv.height; y += step) for (let x = 0; x < cv.width; x += step) {
    if (px[(y * cv.width + x) * 4 + 3] < 120) continue;
    let nx, ny, q; do { nx = Math.random() * 2 - 1; ny = Math.random() * 2 - 1; q = Math.max(Math.abs(ny) * 0.866 + Math.abs(nx) * 0.5, Math.abs(nx)); } while (q > 0.92 || Math.hypot(nx, ny) < 0.46);
    const i = list.length;
    list.push({ x: x / dpr, y: y / dpr, nx: nx * R, ny: ny * R, a: Math.atan2(ny, nx), r: em * (0.5 + Math.random() ** 0.7 * 1.5), w: 1.6 + Math.random() * 2.6, d: ((x / dpr - pad) / w) * 0.34 + Math.random() * 0.26, c: tones[i % 4], bolt: i % 34 === 7, s: step / dpr * (0.85 + Math.random() * 0.45), p: Math.random() * 6.3 });
  }
  return { list, W, H, cx, cy };
}
/* a tiny side-on bolt: head, shank and two threads */
function bolt(x, y, a, s, c) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.fillRect(-s * 0.9, -s, s * 0.8, s * 2); g.fillRect(-s * 0.1, -s * 0.5, s * 1.7, s); g.fillRect(s * 0.4, -s * 0.7, s * 0.25, s * 1.4); g.fillRect(s, -s * 0.7, s * 0.25, s * 1.4); g.restore(); }
async function storm() {
  if (playing) return; playing = true; zero.classList.add('is-loose'); await document.fonts.ready;
  const { list, W, H, cx, cy } = grains(), t0 = performance.now(), ink = token('--fg-2');
  const frame = (now) => {
    const t = (now - t0) / 1000; g.clearRect(0, 0, W, H);
    const spin = 0.4 + t * 5.2, drop = 1 - out3(clamp(t / 0.5)), fade = clamp(t / 0.28), burst = out3(clamp((t - 0.62) / 0.75)), tail = 1 - clamp((t - 2.55) / 0.4);
    for (const p of list) {
      /* the nut turns about its upright axis, so its width breathes like a real one */
      const nutX = p.nx * Math.cos(spin * 0.8) - p.ny * 0.12 * Math.sin(spin), nutY = p.ny - drop * 34;
      const sa = p.a + burst * p.w * 0.9 + Math.max(0, t - 0.62) * 0.7, sx = Math.cos(sa) * p.r * 1.25, sy = Math.sin(sa) * p.r * 0.62 + Math.sin(t * 5 + p.p) * 2;
      let x = cx + nutX + (sx - nutX) * burst, y = cy + nutY + (sy - nutY) * burst; const k = smooth(clamp((t - 1.15 - p.d) / 0.78)); x += (p.x - x) * k; y += (p.y - y) * k;
      g.globalAlpha = fade * tail;
      if (p.bolt && k < 0.97) bolt(x, y, p.p + t * p.w * 2, 1 + (1 - k) * 2.6 * (0.35 + burst * 0.65), ink); else { g.fillStyle = p.c; g.fillRect(x - p.s / 2, y - p.s / 2, p.s, p.s); }
    }
    if (t > 2.5) zero.classList.remove('is-loose');
    if (t < 2.98) requestAnimationFrame(frame); else { g.clearRect(0, 0, W, H); playing = false; }
  };
  requestAnimationFrame(frame);
}
if (!calm) {
  let done = false; zero.classList.add('is-loose');
  onScreen(zero, (on) => { if (on && !done) { done = true; setTimeout(storm, 260); } }, '0px 0px -14% 0px');
  zero.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && done) storm(); });
}
