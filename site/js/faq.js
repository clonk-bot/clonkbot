/* Answers questions from the list in the page: the words of a question are scored against each entry, nothing leaves the browser. */
import { calm, onScreen } from './site.js';
const card = document.querySelector('.faq-card'), $ = (s) => card.querySelector(s), log = $('.faq-log'), chips = $('.faq-chips'), form = $('.faq-form'), input = $('.faq-form input'), dots = $('.faq-dots'), menu = $('.faq-menu'), head = $('.faq-head'), tilt = $('.faq-tilt');

/* ---------- matching ---------- */
const FILLER = new Set('a an the is are am be do does did can could i you me my we us it its in on of to for and or if with what which how when why where there this that have has any some get will would should your clonkbot robot robots please tell about work works use using need want so at by from'.split(' '));
const stem = (w) => (w.length > 4 ? w.replace(/(?:ing|ers|er|ed|es|s)$/, '') : w.replace(/s$/, '')), words = (t) => (t.toLowerCase().replace(/\bthree\.js\b/g, 'threejs').match(/[a-z0-9%]+/g) || []);
const LIST = [...card.querySelectorAll('.faq-list details')].map((d) => ({ q: d.querySelector('summary').textContent, a: d.querySelector('p'), key: new Set(words(d.dataset.k).map(stem)), own: new Set(words(d.querySelector('summary').textContent).filter((w) => !FILLER.has(w)).map(stem)) }));
/* a word that points to fewer answers counts for more */
const rare = (w) => 1 / LIST.filter((e) => e.key.has(w) || e.own.has(w)).length;
export function match(text) {
  const plain = text.trim().toLowerCase().replace(/[?.! ]+$/, ''), hit = LIST.find((e) => e.q.toLowerCase().replace('?', '') === plain); if (hit) return hit;
  const ws = [...new Set(words(text).filter((w) => !FILLER.has(w)).map(stem))]; let best = null, top = 0;
  for (const e of LIST) { let s = 0; for (const w of ws) s += (e.key.has(w) ? 1 + rare(w) : 0) + (e.own.has(w) ? 0.8 : 0); if (s > top) { top = s; best = e; } }
  return top >= 1.2 ? best : null;
}
const lost = document.createElement('p'); lost.innerHTML = 'I only answer from a short list of facts, and that is not on it. The <a href="docs/index.html">docs</a> go further, or pick one of the questions below.';

/* ---------- the talk ---------- */
let turn = 0, finish = () => {};
const down = () => { log.scrollTop = log.scrollHeight; };
function ask(text) {
  text = text.trim(); if (!text) return; finish(); const id = ++turn, hit = match(text); card.classList.add('is-chat'); log.hidden = false;
  const me = document.createElement('p'); me.className = 'faq-me'; me.textContent = text; log.append(me); down();
  const show = () => {
    const it = document.createElement('div'), text = (hit ? hit.a : lost).cloneNode(true), whole = document.createElement('p'); it.className = 'faq-it'; it.append(text); log.append(it); if (calm) return down();
    /* the whole answer holds its space from the start and is read out once; the letters are uncovered in order */
    whole.className = 'sr'; whole.textContent = text.textContent; it.prepend(whole); text.setAttribute('aria-hidden', 'true');
    const parts = [], walk = document.createTreeWalker(text, NodeFilter.SHOW_TEXT); while (walk.nextNode()) parts.push(walk.currentNode);
    const run = parts.map((n) => { const full = n.data, seen = document.createElement('span'), off = document.createElement('span'); off.className = 'off'; off.textContent = full; n.replaceWith(seen, off); return { full, seen, off }; });
    let p = 0, i = 0, last = 0, done = false;
    finish = () => { if (done) return; done = true; run.forEach((r) => { r.seen.replaceWith(r.full); r.off.remove(); }); text.normalize(); text.removeAttribute('aria-hidden'); whole.remove(); };
    down(); const tick = (t) => { if (done) return; const n = last ? Math.max(1, Math.round((t - last) / 13)) : 1; last = t; i += n; while (p < run.length && i >= run[p].full.length) { run[p].seen.textContent = run[p].full; run[p].off.textContent = ''; i -= run[p].full.length; p++; } if (p >= run.length) return finish(); run[p].seen.textContent = run[p].full.slice(0, i); run[p].off.textContent = run[p].full.slice(i); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  };
  if (calm) show(); else { finish = () => { show(); finish(); }; const f = finish; setTimeout(() => { if (id === turn && finish === f) { finish = () => {}; show(); } }, 420); }
}
form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); input.value = ''; input.focus(); });
for (const e of LIST) { const b = document.createElement('button'); b.type = 'button'; b.textContent = e.q; b.addEventListener('click', () => ask(e.q)); chips.append(b); }
chips.addEventListener('scroll', () => chips.style.setProperty('--l', Math.min(40, chips.scrollLeft) + 'px'), { passive: true });

/* ---------- the menu ---------- */
const flip = (v) => { menu.hidden = !v; dots.setAttribute('aria-expanded', v); };
dots.addEventListener('click', () => flip(menu.hidden));
card.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { flip(false); dots.focus(); } });
document.addEventListener('click', (e) => { if (!menu.hidden && !e.target.closest('.faq-more')) flip(false); });
$('.faq-more').addEventListener('focusout', (e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) flip(false); });

/* ---------- the head looks at the pointer, and sways a little when there is none ---------- */
if (!calm) {
  let on = false, raf = 0, tx = 0, ty = 0, x = 0, y = 0, seen = -1e9;
  const frame = (t) => { if (t - seen > 2600) { tx = Math.sin(t / 1500) * 0.34; ty = Math.sin(t / 2100) * 0.22; } x += (tx - x) * 0.09; y += (ty - y) * 0.09; tilt.style.transform = `translateY(${Math.sin(t / 1300) * 4}px) rotateY(${x * 24}deg) rotateX(${-y * 18}deg)`; raf = on ? requestAnimationFrame(frame) : 0; };
  onScreen(head, (v) => { on = v; if (v && !raf) raf = requestAnimationFrame(frame); });
  addEventListener('pointermove', (e) => { if (!on || e.pointerType === 'touch') return; const r = head.getBoundingClientRect(), c = (v) => Math.max(-1, Math.min(1, v)); tx = c((e.clientX - r.left - r.width / 2) / 520); ty = c((e.clientY - r.top - r.height / 2) / 380); seen = performance.now(); }, { passive: true });
}
