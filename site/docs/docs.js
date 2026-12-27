/* Docs: one article at a time, chosen by the hash. A hash may also name a heading inside an article. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const side = $('.dx-side'), bar = $('.dx-bar'), find = $('.dx-find input'), toc = $('.dx-toc nav'), step = $('.dx-step');
const docs = $$('.doc'), links = $$('li a', side), groups = $$('details', side), none = $('.dx-none');
const linkOf = (id) => links.find((a) => a.hash === '#' + id);
let cur = null, heads = [];

/* ---------- articles ---------- */
function show() {
  let id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch {}
  const at = id ? document.getElementById(id) : null, doc = at?.closest('.doc') || docs[0], fresh = doc !== cur, first = !cur; menu(false);
  if (fresh) {
    cur = doc; docs.forEach((d) => d.classList.toggle('on', d === doc));
    links.forEach((a) => (a.hash === '#' + doc.id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    const a = linkOf(doc.id), name = a.textContent, group = a.closest('details'); group.open = true;
    $('.dx-crumb').replaceChildren(...['Docs', $('summary', group).textContent.trim(), name].map((t) => Object.assign(document.createElement('span'), { textContent: t })));
    $('.dx-bar span').textContent = name; document.title = name + ' | clonkbot docs';
    heads = $$('h2', doc); toc.replaceChildren(...heads.map((h) => Object.assign(document.createElement('a'), { href: '#' + h.id, textContent: h.textContent }))); toc.parentElement.hidden = !heads.length;
    const i = docs.indexOf(doc); step.replaceChildren(...[[docs[i - 1], 'Previous', 'prev'], [docs[i + 1], 'Next', 'next']].filter(([d]) => d).map(([d, word, cls]) => { const l = Object.assign(document.createElement('a'), { href: '#' + d.id, className: cls }), s = document.createElement('small'); s.textContent = word; l.append(s, linkOf(d.id).textContent); return l; }));
    const r = a.getBoundingClientRect(), q = side.getBoundingClientRect(); if (r.height && (r.top < q.top || r.bottom > q.bottom)) side.scrollTop += r.top - q.top - q.height / 2;
  }
  $$('video[data-frame]', doc).forEach((v) => { v.preload = 'auto'; v.src = v.dataset.frame; delete v.dataset.frame; v.removeAttribute('data-frame'); });
  if (at && at !== doc) at.scrollIntoView({ behavior: fresh ? 'instant' : 'auto' }); else if (id || !first) scrollTo({ top: 0, behavior: 'instant' });
  if (fresh && !first) $('h1', doc).focus({ preventScroll: true });
  track();
}
addEventListener('hashchange', show);

/* ---------- on this page ---------- */
let queued = false;
function track() {
  queued = false; if (!heads.length) return;
  const line = 190, end = innerHeight + scrollY >= document.querySelector('.dx').getBoundingClientRect().bottom + scrollY - 40 && scrollY > 0;
  let k = heads.findLastIndex((h) => h.getBoundingClientRect().top < line); if (end) k = Math.max(k, heads.findLastIndex((h) => h.getBoundingClientRect().top < innerHeight - 60));
  [...toc.children].forEach((a, i) => { a.classList.toggle('on', i === k); if (i === k) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
}
addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(track); } }, { passive: true });

/* ---------- filter: names first, then the words inside the articles ---------- */
const words = new Map(docs.map((d) => [d.id, d.textContent.toLowerCase()])), wasOpen = new Map();
find.addEventListener('input', () => {
  const q = find.value.trim().toLowerCase(), named = links.filter((a) => a.textContent.toLowerCase().includes(q)), hit = new Set(named.length ? named : links.filter((a) => words.get(a.hash.slice(1)).includes(q)));
  if (q && !wasOpen.size) groups.forEach((g) => wasOpen.set(g, g.open));
  links.forEach((a) => { a.parentElement.hidden = !hit.has(a); });
  groups.forEach((g) => { g.hidden = !links.some((a) => g.contains(a) && hit.has(a)); if (q) g.open = true; else if (wasOpen.size) g.open = wasOpen.get(g); });
  if (!q) wasOpen.clear(); none.hidden = hit.size > 0;
});
const shown = () => links.filter((a) => a.getClientRects().length);
find.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { const a = shown()[0]; if (a) { location.hash = a.hash; find.value = ''; find.dispatchEvent(new Event('input')); find.blur(); } }
  if (e.key === 'ArrowDown') { e.preventDefault(); shown()[0]?.focus(); }
  if (e.key === 'Escape') { find.value = ''; find.dispatchEvent(new Event('input')); find.blur(); }
});
side.addEventListener('keydown', (e) => { const l = shown(), i = l.indexOf(document.activeElement); if (i < 0 || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault(); (e.key === 'ArrowUp' ? l[i - 1] || find : l[i + 1])?.focus(); });

/* ---------- the menu on small screens, and "/" ---------- */
function menu(on) { side.classList.toggle('open', on); bar.setAttribute('aria-expanded', on); document.documentElement.style.overflow = on && bar.offsetParent !== null ? 'hidden' : ''; }
bar.addEventListener('click', () => menu(!side.classList.contains('open')));
side.addEventListener('click', (e) => { if (e.target.closest('a')) menu(false); });
matchMedia('(max-width:900px)').addEventListener('change', () => menu(false));
addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest('input,textarea,[contenteditable]')) { e.preventDefault(); if (bar.offsetParent !== null) menu(true); find.focus(); find.select(); }
  if (e.key === 'Escape' && side.classList.contains('open')) { menu(false); bar.focus(); }
});

/* ---------- code: light colouring and a copy button ---------- */
for (const box of $$('.dx-code')) {
  const code = $('code', box), text = code.textContent, btn = document.createElement('button'); btn.type = 'button'; btn.textContent = 'Copy'; $('div', box).append(btn); $('pre', box).tabIndex = 0;
  if (box.dataset.lang === 'js') { let last = 0; const out = []; for (const m of text.matchAll(/(\/\/[^\n]*)|('[^'\n]*'|`[^`]*`)|\b(const|let|import|from|await|new|return|function|if)\b/g)) { out.push(text.slice(last, m.index), Object.assign(document.createElement('span'), { className: m[1] ? 'c' : m[2] ? 's' : 'k', textContent: m[0] })); last = m.index + m[0].length; } out.push(text.slice(last)); code.replaceChildren(...out); }
  btn.addEventListener('click', async () => {
    let ok = true; try { await navigator.clipboard.writeText(text); } catch { getSelection().selectAllChildren(code); ok = document.execCommand('copy'); getSelection().removeAllRanges(); }
    btn.textContent = ok ? 'Copied' : 'Select and copy'; setTimeout(() => (btn.textContent = 'Copy'), 1600);
  });
}
show();
