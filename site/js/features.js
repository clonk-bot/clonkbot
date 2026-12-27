/* features: goes through the ten by itself while it shows, and stops as soon as somebody chooses one. Pictures are
   fetched one feature ahead, never all at once. */
import { calm, thrifty, onScreen, sleep } from './site.js';

const app = document.querySelector('.feat-app');
if (app) {
  const $ = (s) => app.querySelector(s), items = [...app.querySelectorAll('[data-f]')], wide = $('.feat-wide'), phone = $('.feat-phone>div'), say = $('.feat-say'), text = say.firstElementChild, go = say.lastElementChild, hold = $('.feat-hold');
  /* features told in more than one picture */
  const FRAMES = { day: ['day-1', 'day-2', 'day-3'], fusion: ['fusion-1', 'fusion-2'], mint: ['mint-1', 'mint-2'] }, STEP = 2300, SHOW = 5500;
  const frames = (li) => FRAMES[li.dataset.f] || [li.dataset.f], small = matchMedia('(max-width:640px)'); let now = 0, turn = 0, on = false, held = calm || thrifty, begun = false, left = 0;
  const load = (name, kind) => Object.assign(new Image(), { alt: '', decoding: 'async', src: `assets/shots/${name}-${kind}.webp` });
  const ahead = (li) => frames(li).forEach((f) => { if (!small.matches) load(f, 'w'); load(f, 'p'); });
  /* the old picture stays put under the new one until that covers it */
  async function lay(box, i, t = turn) { try { await i.decode(); } catch { return; } if (t !== turn) return; const old = [...box.children]; old.forEach((x) => { x.className = 'is-old'; }); box.append(i); void i.offsetWidth; i.className = 'is-on'; sleep(1100).then(() => old.forEach((x) => x.remove())); }
  function words(li) { const p = li.querySelector('p'), a = p.querySelector('a'); text.firstElementChild.textContent = li.querySelector('button').textContent; text.lastElementChild.textContent = p.firstChild.textContent.trim(); go.textContent = a.textContent; go.setAttribute('href', a.getAttribute('href')); }
  const time = (li) => Math.max(SHOW, frames(li).length * STEP + 900);
  async function show(n, quiet) {
    const li = items[n], t = ++turn; now = n; text.setAttribute('aria-live', quiet ? 'off' : 'polite'); items.forEach((x) => x.firstElementChild.setAttribute('aria-pressed', x === li)); app.classList.toggle('is-left', ['mint', 'hangar', 'board', 'checkin'].includes(li.dataset.f)); app.style.setProperty('--t', time(li) + 'ms'); left = time(li); words(li);
    if (!small.matches) lay(wide, load(frames(li)[0], 'w')); lay(phone, load(frames(li)[0], 'p')); ahead(items[(n + 1) % items.length]);
    for (const f of frames(li).slice(1)) { do await sleep(STEP); while (!on && t === turn); if (t !== turn) return; if (!small.matches) lay(wide, load(f, 'w')); lay(phone, load(f, 'p')); }
  }
  const run = () => { app.classList.toggle('is-running', !held); app.classList.toggle('is-still', !on || held); };
  const pause = (v) => { held = v; hold.classList.toggle('is-held', v); hold.setAttribute('aria-label', v ? 'Play the slides' : 'Pause the slides'); if (!v) left = time(items[now]); run(); };
  app.classList.add('is-js'); say.hidden = false; words(items[0]); if (calm) items.forEach((x) => { const f = FRAMES[x.dataset.f]; if (f) FRAMES[x.dataset.f] = f.slice(-1); });
  items.forEach((li, n) => li.firstElementChild.addEventListener('click', () => { pause(true); if (n !== now) show(n); /* on a phone the names stand above the picture: bring both into view */ if (matchMedia('(max-width:900px)').matches && phone.getBoundingClientRect().bottom > innerHeight) app.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); }));
  small.addEventListener('change', () => show(now, true));
  if (!calm) {
    hold.hidden = false; pause(held); hold.addEventListener('click', () => pause(!held));
    onScreen(app, (v) => { on = v; if (v && !begun) { begun = true; left = time(items[0]); ahead(items[1]); } run(); }, '-20% 0px');
    let t0 = 0; setInterval(() => { const t = performance.now(), dt = Math.min(400, t - t0); t0 = t; if (!on || held) return; left -= dt; if (left <= 0) show((now + 1) % items.length, true); }, 200);
  }
}
