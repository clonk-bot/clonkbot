/* Shared page behaviour: sections rise in as they arrive, and videos play only while they show. */
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
/* somebody who asked the browser to save data gets the still pictures instead of films */
export const thrifty = !!navigator.connection?.saveData || matchMedia('(prefers-reduced-data: reduce)').matches;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* false where the browser cannot draw WebGL 2, so a page can keep its still picture without asking for more */
let gl;
export function can3d() {
  if (gl === undefined) { let c = null; try { c = document.createElement('canvas').getContext('webgl2'); } catch { /* none */ } gl = !!c; c?.getExtension('WEBGL_lose_context')?.loseContext(); }
  return gl;
}
/* calls f(true/false) as el comes on and off screen; the page being hidden counts as off */
export function onScreen(el, f, margin = '0px') {
  let seen = false, last = null; const tell = () => { const v = seen && !document.hidden; if (v !== last) f((last = v)); };
  new IntersectionObserver((e) => { seen = e.at(-1).isIntersecting; tell(); }, { rootMargin: margin }).observe(el); document.addEventListener('visibilitychange', tell);
}
/* a <video data-auto> loads when near and plays only while on screen; a phone takes the lighter data-small film if there is one */
export function autoplay(v) {
  if (v.dataset.wired) return; v.dataset.wired = 1; v.muted = true; v.playsInline = true;
  onScreen(v, (on) => { if (on && !calm && !thrifty) { if (v.dataset.src) { v.src = (Math.min(innerWidth, innerHeight) < 700 && v.dataset.small) || v.dataset.src; delete v.dataset.src; } v.play().catch(() => {}); } else v.pause(); }, '200px');
}
document.querySelectorAll('video[data-auto]').forEach(autoplay);
/* a link to a place on this same page leaves the menu open, so close it */
const menu = document.getElementById('nav-menu'); menu?.addEventListener('click', (e) => { if (e.target.closest('a')) menu.hidePopover?.(); });
if (!calm) {
  const off = [...document.querySelectorAll('.sec-head, .rise')].filter((e) => e.getBoundingClientRect().top > innerHeight); off.forEach((e) => e.classList.add('is-off'));
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); requestAnimationFrame(() => e.target.classList.remove('is-off')); } }), { rootMargin: '0px 0px -12% 0px' }); off.forEach((e) => io.observe(e));
}
/* a button with data-copy copies that text and says so for a moment */
document.addEventListener('click', async (e) => {
  const b = e.target.closest?.('[data-copy]'); if (!b) return; const text = b.dataset.copy; let ok = true;
  try { await navigator.clipboard.writeText(text); } catch { const t = Object.assign(document.createElement('textarea'), { value: text, readOnly: true }); t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); ok = document.execCommand('copy'); t.remove(); }
  const say = b.dataset.say ||= b.textContent; b.textContent = ok ? 'Copied' : 'Not copied'; b.setAttribute('aria-live', 'polite'); clearTimeout(b.t); b.t = setTimeout(() => { b.textContent = say; }, 1600);
});
