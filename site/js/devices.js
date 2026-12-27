/* devices: one film feeds all three screens, so they always show the same moment. */
import { calm, thrifty, onScreen, sleep } from './site.js';

/* plays src into canvases and dissolves its last frame into its first */
function film(src, canvases, host) {
  if (calm || thrifty) return;
  const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'none' }), last = document.createElement('canvas'); let raf = 0, t0 = -1, held = false;
  const small = matchMedia('(max-width:640px)'), views = canvases.map((c) => ({ c, g: c.getContext('2d'), get f() { const d = c.parentNode.dataset; return +((small.matches && d.small) || d.focus); } }));
  const size = () => views.forEach(({ c }) => { const r = Math.min(devicePixelRatio || 1, 2), w = Math.min(1920, Math.round(c.clientWidth * r)), h = Math.round((w * c.clientHeight) / (c.clientWidth || 1)); if (w && h && (c.width !== w || c.height !== h)) { c.width = w; c.height = h; } });
  const cover = ({ c, g, f }, pic, a) => { const W = 1920, H = 1080, k = Math.max(c.width / W, c.height / H), sw = c.width / k, sh = c.height / k; g.globalAlpha = a; g.drawImage(pic, Math.max(0, Math.min(W - sw, W * f - sw / 2)), (H - sh) / 2, sw, sh, 0, 0, c.width, c.height); };
  const paint = (now) => { raf = requestAnimationFrame(paint); const fresh = v.readyState >= 2 && !v.seeking; if (!fresh && !held) return; if (fresh && held && t0 < 0) t0 = now; const a = held ? (t0 < 0 ? 1 : 1 - (now - t0) / 700) : 0; if (a <= 0) held = false; for (const w of views) { if (fresh) cover(w, v, 1); if (a > 0) cover(w, last, a); } };
  v.addEventListener('ended', () => { last.width = 1920; last.height = 1080; last.getContext('2d').drawImage(v, 0, 0, 1920, 1080); held = true; t0 = -1; v.currentTime = 0; v.play().catch(() => {}); });
  new ResizeObserver(() => size()).observe(host);
  onScreen(host, (on) => { if (on) { if (!v.src) v.src = src; size(); v.play().catch(() => {}); if (!raf) raf = requestAnimationFrame(paint); } else { v.pause(); cancelAnimationFrame(raf); raf = 0; } }, '200px');
}

const stage = document.querySelector('.devices-stage');
if (stage) {
  film('assets/render/film-garden.mp4', [...stage.querySelectorAll('canvas')], stage);
  const set = [...stage.querySelectorAll('.devices-in')];
  if (!calm && stage.getBoundingClientRect().top > innerHeight * 0.6) {
    set.forEach((d) => d.classList.add('is-away', 'is-opening'));
    new IntersectionObserver(async (e, io) => { if (!e.at(-1).isIntersecting) return; io.disconnect(); for (const d of set) { d.classList.remove('is-away'); sleep(900).then(() => d.classList.remove('is-opening')); await sleep(620); } }, { rootMargin: '0px 0px -28% 0px' }).observe(stage);
  }
}
const wide = document.querySelector('.devices-film');
if (wide) film('assets/render/film-beach.mp4', [wide.querySelector('canvas')], wide);
