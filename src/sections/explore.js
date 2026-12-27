/* explore: the film fades in over its still, and a tour goes round the nine places until somebody picks one. */
import { calm, thrifty, onScreen, sleep } from './site.js';

const film = document.querySelector('.exp-film');
if (film) film.querySelector('video').addEventListener('playing', () => film.classList.add('is-live'), { once: true });

const tour = document.querySelector('.exp-tour');
if (tour) {
  const SAY = {
    plaza: 'Every drive starts here, right outside the workshop doors.', meadow: 'Open grass and wild flowers, with nothing in the way.', forest: 'Tall trees and fallen leaves. Mind the trunks.',
    garden: 'Clipped hedges round a fountain. The tightest steering of all.', beach: 'Palms, parasols and pale sand down to the water.', harbour: 'A lighthouse, a stack of cargo and a pier you can drive out on.',
    desert: 'Dunes to jump, with a dirt track through the middle.', hill: 'The highest point of the island, with the lake and the plaza below.', lake: 'Still water, and a wooden jetty to park on.',
  }, FILE = { hill: 'summit' };
  const $ = (s) => tour.querySelector(s), pins = [...tour.querySelectorAll('[data-at]')], pic = $('.exp-pic'), me = $('.exp-me'), hold = $('.exp-hold'), word = $('.exp-word'), go = $('.exp-say a'); let now = 0, turn = 0, on = false, held = calm || thrifty;
  const name = (b) => b.textContent.trim(), spot = (b) => [parseFloat(b.style.left), parseFloat(b.style.top)];
  function mark(b, from) { const [x, y] = spot(b); me.style.setProperty('--x', x + '%'); me.style.setProperty('--y', y + '%'); if (from && from !== b) { const [p, q] = spot(from); let a = Math.atan2(x - p, q - y) * 57.2958, was = parseFloat(me.style.getPropertyValue('--a')) || 0; a = was + ((a - was + 540) % 360 + 360) % 360 - 180; me.style.setProperty('--a', a.toFixed(1) + 'deg'); } }
  async function show(n, quiet) {
    const b = pins[n], id = b.dataset.at, t = ++turn, f = 'assets/render/island-' + (FILE[id] || id), from = pins[now]; now = n;
    const i = Object.assign(new Image(), { alt: '', width: 1920, height: 1080, decoding: 'async' }); i.sizes = '(max-width:900px) 94vw, 700px'; i.srcset = `${f}-m.webp 960w, ${f}.webp 1920w`; i.src = f + '-m.webp'; try { await i.decode(); } catch { /* the words still change */ } if (t !== turn) return;
    pins.forEach((x) => x.setAttribute('aria-pressed', x === b)); mark(b, from); word.setAttribute('aria-live', quiet ? 'off' : 'polite'); word.firstElementChild.textContent = name(b); word.lastElementChild.textContent = SAY[id]; go.href = 'world/index.html?at=' + id; go.setAttribute('aria-label', 'Drive here: ' + name(b));
    const old = [...pic.children]; pic.append(i); void i.offsetWidth; i.classList.add('is-on'); await sleep(900); old.forEach((x) => x !== pic.lastElementChild && x.remove());
  }
  const pause = (v) => { held = v; hold.classList.toggle('is-held', v); hold.setAttribute('aria-label', v ? 'Play the tour' : 'Pause the tour'); };
  mark(pins[0]); pins.forEach((b, n) => b.addEventListener('click', () => { pause(true); if (n !== now) show(n); }));
  if (!calm) {
    hold.hidden = false; pause(held); hold.addEventListener('click', () => pause(!held)); onScreen(tour, (v) => { on = v; }, '-20% 0px');
    let wait = 0; setInterval(() => { if (!on || held || tour.querySelector(':focus-visible:not(.exp-hold)')) return; if (++wait >= 9) { wait = 0; show((now + 1) % pins.length, true); } }, 500);
  }
}
