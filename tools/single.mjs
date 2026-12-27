/* Packs the whole of site/ into ONE html file that opens straight from a phone or a disk, with no server.
   usage: node tools/single.mjs OUT.html [smaller-film-island.webm]
   How it works: every file rides along as base64. A small shell shows each page in a frame, and hands it its files as blobs. */
import fs from 'fs'; import path from 'path';
const [out, film] = process.argv.slice(2), root = path.resolve(import.meta.dirname, '../site');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', jpg: 'image/jpeg', mp4: 'video/mp4', woff2: 'font/woff2', json: 'application/json', bin: 'application/octet-stream' };
const ext = (f) => f.split('.').pop(), files = fs.readdirSync(root, { recursive: true }).map((f) => f.split(path.sep).join('/')).filter((f) => MIME[ext(f)] && f !== 'assets/og.jpg' && !f.startsWith('vendor/privy/') && f !== 'assets/render/film-island-m.mp4' && fs.statSync(path.join(root, f)).isFile()).sort();
const at = (from, rel) => path.posix.join(path.posix.dirname(from), rel), read = (f) => fs.readFileSync(path.join(root, f)), HOME = 'https://clonkbot.invalid/';
const spec = (f, s) => s === 'three' ? '@/vendor/three/three.module.min.js' : s.startsWith('three/addons/') ? '@/vendor/three/addons/' + s.slice(13) : s.startsWith('.') ? '@/' + at(f, s) : s;
const dataURI = (f) => `data:${MIME[ext(f)]};base64,${read(f).toString('base64')}`;
function prepare(f) {
  if (ext(f) === 'js') {
    let t = read(f, 'utf8').toString();
    t = t.replace(/((?:^|[;\s}])(?:import|export)\s*(?:[\w$*{][^'"`;()]*?from\s*)?)(['"])([^'"\n]+)\2/g, (m, a, q, s) => /^(\.|three)/.test(s) ? a + q + spec(f, s) + q : m).replace(/\bimport\(\s*(['"])([^'"]+)\1\s*\)/g, (m, q, s) => `import(${q}${spec(f, s)}${q})`);
    if (!f.startsWith('vendor/')) t = t.replaceAll('import.meta.url', `'${HOME + f}'`).replace(/(?<![\w.$'"-])location\./g, '__loc.').replace(/(?<![\w.$'"-])history\./g, '__hist.').replaceAll('document.referrer', '__ref');
    return Buffer.from(t);
  }
  if (ext(f) === 'css') return Buffer.from(read(f).toString().replace(/url\((['"]?)([^)'"#:]+)\1\)/g, (m, q, s) => `url(${dataURI(at(f, s))})`));
  if (ext(f) === 'html') return Buffer.from(read(f).toString().replace(/ data-small="[^"]*"/g, '')); /* one film is enough here: nothing is downloaded */
  if (f === 'assets/render/film-island.mp4' && film) return fs.readFileSync(film);
  return read(f);
}
const js = files.filter((f) => ext(f) === 'js'), box = {}; let body = '';
for (const f of [...files].sort((a, b) => (ext(a) === 'mp4') - (ext(b) === 'mp4'))) { if (ext(f) === 'woff2') continue; box[f] = f.endsWith('film-island.mp4') && film ? 'video/webm' : MIME[ext(f)]; body += `<script type="text/x-file" data-f="${f}">${prepare(f).toString('base64')}</script>\n`; }

/* runs first inside every page */
function inner() {
  const sh = parent.__shell, HOME = sh.HOME; window.__ref = sh.from ? HOME + sh.from : '';
  const url = (v) => { if (typeof v !== 'string' || !v || /^(blob|data|about|mailto|#)/.test(v)) return v; let u; try { u = new URL(v, document.baseURI); } catch { return v; } if (!u.href.startsWith(HOME)) return v; const b = sh.url(u.pathname.slice(1)); return b ? b + u.hash : v; };
  const set = (v) => String(v).split(',').map((p) => { const [a, ...r] = p.trim().split(/\s+/); return [url(a), ...r].join(' '); }).join(', ');
  const markup = (h) => String(h).replace(/(<(?:img|video|source|image)\b[^>]*?\s(?:src|poster)=")([^"]+)"/g, (m, a, v) => a + url(v) + '"');
  const wrap = (P, k, fn) => { const d = Object.getOwnPropertyDescriptor(P, k); if (d) Object.defineProperty(P, k, { ...d, set(v) { d.set.call(this, fn(v)); } }); };
  wrap(HTMLImageElement.prototype, 'src', url); wrap(HTMLImageElement.prototype, 'srcset', set); wrap(HTMLMediaElement.prototype, 'src', url); wrap(HTMLVideoElement.prototype, 'poster', url); wrap(HTMLSourceElement.prototype, 'src', url); wrap(Element.prototype, 'innerHTML', markup);
  const ih = Element.prototype.insertAdjacentHTML; Element.prototype.insertAdjacentHTML = function (w, h) { return ih.call(this, w, markup(h)); };
  const sa = Element.prototype.setAttribute; Element.prototype.setAttribute = function (k, v) { const media = /^(IMG|VIDEO|SOURCE|AUDIO)$/.test(this.tagName); return sa.call(this, k, media && (k === 'src' || k === 'poster') ? url(String(v)) : media && k === 'srcset' ? set(v) : v); };
  const nf = window.fetch.bind(window); window.fetch = (r, o) => { const v = typeof r === 'string' ? r : r.url || String(r), b = url(v); return b !== v ? nf(b) : nf(r, o); };
  const NR = window.Request; window.Request = function (r, o) { return typeof r === 'string' && url(r) !== r ? new NR(url(r)) : new NR(r, o); }; window.Request.prototype = NR.prototype;
  const pads = navigator.getGamepads?.bind(navigator); if (pads) navigator.getGamepads = () => { try { return pads(); } catch { return []; } };
  const here = () => new URL(sh.at, HOME), move = (v) => { const u = new URL(v, here()); if (u.href.startsWith(HOME)) sh.go(u.pathname.slice(1) + u.search + u.hash); else window.open(u.href, '_blank', 'noopener'); };
  window.__loc = { get href() { return sh.link(); }, set href(v) { move(v); }, get hash() { return here().hash; }, set hash(v) { move('#' + String(v).replace(/^#/, '')); }, get search() { return here().search; }, get pathname() { return here().pathname; }, get origin() { return HOME.slice(0, -1); }, get protocol() { return 'https:'; }, get host() { return here().host; }, get hostname() { return here().hostname; }, assign: move, replace: move, reload: () => sh.show(), toString() { return sh.link(); } };
  window.__hist = { replaceState(s, t, v) { if (v) { const u = new URL(v, here()); sh.keep(u.pathname.slice(1) + u.search + u.hash); } }, pushState(s, t, v) { this.replaceState(s, t, v); }, back: () => parent.history.back(), get length() { return parent.history.length; }, get state() { return null; } };
  window.__moved = () => { const id = decodeURIComponent(here().hash.slice(1)), e = id && document.getElementById(id); if (e) e.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); dispatchEvent(new HashChangeEvent('hashchange')); };
  addEventListener('click', (e) => { const a = e.target.closest?.('a[href]'); if (!a || e.defaultPrevented || a.hasAttribute('download') || !a.href.startsWith(HOME)) return; e.preventDefault(); const raw = a.getAttribute('href'); if (raw[0] === '#') { if (raw === '#' + here().hash.slice(1)) window.__moved(); else move(raw); } else move(a.href); });
  addEventListener('DOMContentLoaded', () => { const t = document.querySelector('title'), say = () => { parent.document.title = document.title; }; say(); if (t) new MutationObserver(say).observe(t, { childList: true, characterData: true, subtree: true }); });
  addEventListener('load', () => { sh.ready(); const h = here().hash.slice(1), e = h && document.getElementById(decodeURIComponent(h)); if (e) e.scrollIntoView(); });
}
/* the shell round the pages */
function shell(HOME, KIND, JS) {
  const made = {}, text = {}, cover = document.getElementById('cover'); let frame = null, quiet = '';
  const bytes = (f) => { const s = document.querySelector(`script[data-f="${CSS.escape(f)}"]`); if (!s) return null; const t = s.textContent; s.remove(); if (Uint8Array.fromBase64) return Uint8Array.fromBase64(t); const b = atob(t), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  const url = (f) => { f = decodeURIComponent(f); if (!KIND[f] || f.endsWith('.html')) return null; if (!made[f]) made[f] = URL.createObjectURL(new Blob([bytes(f)], { type: KIND[f] })); return made[f]; };
  const words = (f) => text[f] ??= new TextDecoder().decode(bytes(f));
  const sh = window.__shell = { HOME, at: 'index.html', from: '', url,
    link: () => location.href.split('#')[0] + '#/' + sh.at,
    keep(v) { sh.at = v; quiet = '#/' + v; try { history.replaceState(null, '', quiet); } catch { /* some viewers do not allow it */ } },
    go(v) { const n = tidy(v); if (n === sh.at) return sh.show(); const was = sh.at; sh.at = n; quiet = '#/' + n; try { location.hash = '/' + n; } catch { /* the page still changes */ } turn(was); },
    ready: () => cover.classList.add('off'), show };
  const tidy = (v) => { const u = new URL(v || 'index.html', HOME); let p = u.pathname.slice(1); if (!p || p.endsWith('/')) p += 'index.html'; if (!KIND[p]) p = 'index.html'; return p + u.search + u.hash; };
  const page = (v) => v.split('#')[0]; const turn = (was) => { if (page(was) === page(sh.at) && frame?.contentWindow?.__moved) frame.contentWindow.__moved(); else { sh.from = was; show(); } };
  function show() {
    const f = new URL(sh.at, HOME).pathname.slice(1), dir = new URL(f, HOME); const find = (r) => new URL(r, dir).pathname.slice(1); let h = words(f);
    const map = { imports: Object.fromEntries(JS.map((j) => ['@/' + j, url(j)])) };
    h = h.replace(/<script type="importmap">[\s\S]*?<\/script>/, '').replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, r) => `<style>${words(find(r))}</style>`).replace(/<link\b[^>]*rel="(?:modulepreload|preload|icon|canonical|apple-touch-icon)"[^>]*>/g, '')
      .replace(/<script type="module" src="([^"]+)"><\/script>/g, (m, r) => `<script type="module">import '@/${find(r)}';<\/script>`)
      .replace(/(<(?:img|video|source|image)\b[^>]*>)/g, (t) => t.replace(/(\s(?:src|poster)=")([^"#]+)/g, (m, a, r) => a + (url(find(r)) || r)).replace(/(\ssrcset=")([^"]+)/g, (m, a, r) => a + r.split(',').map((p) => { const [u, ...w] = p.trim().split(/\s+/); return [url(find(u)) || u, ...w].join(' '); }).join(', ')))
      .replace(/<head>/, () => `<head><base href="${dir.href}"><script>(${INNER})()<\/script><script type="importmap">${JSON.stringify(map)}<\/script>`);
    cover.classList.remove('off'); const n = document.createElement('iframe'); n.title = 'clonkbot'; n.allow = 'autoplay *; fullscreen *; clipboard-write *; gamepad *'; n.srcdoc = h; frame?.remove(); frame = n; document.body.append(n); setTimeout(sh.ready, 6000);
  }
  const INNER = document.getElementById('inner').textContent;
  addEventListener('hashchange', () => { if (decodeURI(location.hash) === decodeURI(quiet)) return; const was = sh.at; sh.at = tidy(location.hash.replace(/^#\/?/, '')); quiet = location.hash; turn(was); });
  sh.at = tidy(location.hash.startsWith('#/') ? location.hash.slice(2) : ''); quiet = location.hash; show();
}
const logo = read('assets/logo.svg').toString();
fs.writeFileSync(out, `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>clonkbot</title><link rel="icon" href="${dataURI('assets/logo.svg')}">
<style>html,body{margin:0;height:100%;overflow:hidden;background:#f8f4ec}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}#cover{position:fixed;inset:0;z-index:2;display:grid;place-items:center;background:#f8f4ec;transition:opacity .35s,visibility .35s}#cover.off{opacity:0;visibility:hidden}#cover svg{width:72px;height:72px;animation:b 1.1s ease-in-out infinite alternate}@keyframes b{to{transform:translateY(-10px)}}@media (prefers-reduced-motion:reduce){#cover svg{animation:none}}</style></head>
<body><div id="cover" aria-label="Loading">${logo}</div><noscript>This page needs JavaScript.</noscript>
<script type="text/x-code" id="inner">${inner}</script>
${body}<script>(${shell})(${JSON.stringify(HOME)},${JSON.stringify(box)},${JSON.stringify(js)})</script>
</body></html>
`);
console.log(out, (fs.statSync(out).size / 1048576).toFixed(1) + ' MB', files.length, 'files');
