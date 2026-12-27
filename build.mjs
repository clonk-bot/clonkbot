/* node build.mjs: joins src/ into the static pages of site/. Each section is src/sections/NAME.{html,css,js}; each page src/pages/NAME.html
   starts with a line <!-- title | description --> and may have NAME.css beside it. */
import fs from 'fs';
import { ZONES, ROADS } from './site/js/open/map.js';
/* facts that pages quote are read from the code itself: {{at:zone}}, {{road-km}} and {{contract}} */
const WIDE = 1120, long = (r) => r.points.reduce((s, p, i) => { const q = r.points[i + 1] || (r.closed ? r.points[0] : p); return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
const FACT = { 'road-km': (ROADS.reduce((s, r) => s + long(r), 0) / 1000).toFixed(1), contract: /CONTRACT = '(0x[0-9a-fA-F]{40})'/.exec(fs.readFileSync('site/js/chain.js', 'utf8'))[1], ...Object.fromEntries(ZONES.map((z) => ['at:' + z.id, `left:${((z.x / WIDE + 0.5) * 100).toFixed(2)}%;top:${((z.z / WIDE + 0.5) * 100).toFixed(2)}%`])) };
const fill = (t) => t.replace(/\{\{([a-z:-]+)\}\}/g, (m, k) => { if (k === 'logo') return m; if (!(k in FACT)) throw new Error('unknown fact ' + k); return FACT[k]; });
const rd = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''), logo = rd('site/assets/logo.svg').replace(/ xmlns="[^"]+"/, ' aria-hidden="true"').trim();
const SECTIONS = ['hero', 'studio', 'explore', 'features', 'wallets', 'stack', 'publish', 'library', 'devices', 'faq'], icons = rd('src/icons.svg');
const map = (u0) => { const u = u0 || "./"; return `<script type="importmap">{"imports":{"three":"${u}vendor/three/three.module.min.js","three/addons/":"${u}vendor/three/addons/"}}</script>`; };
/* link previews and search engines want whole addresses, so they need to know where the site lives:
   SITE_URL=https://example.com node build.mjs. Without it every address stays relative. */
const HOME = process.env.SITE_URL ? new URL(process.env.SITE_URL.replace(/\/*$/, '/')).href : '', live = [];
const head = (u, p, t, d, css = '') => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t}</title>
<meta name="description" content="${d}">
<meta property="og:type" content="website"><meta property="og:site_name" content="clonkbot"><meta property="og:title" content="${t}"><meta property="og:description" content="${d}"><meta property="og:image" content="${HOME || u}assets/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="clonkbot, a robot studio in the browser">${HOME ? `<meta property="og:url" content="${live.push(HOME + p), HOME + p}"><link rel="canonical" href="${HOME + p}">` : ''}<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f7f4ed">
<link rel="icon" href="${u}assets/logo.svg" type="image/svg+xml">
<link rel="preload" href="${u}assets/fonts/hanken-grotesk-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${u}assets/globals.css">
${css}${map(u)}
</head>
<body>
${icons}`;
/* the workshop and the island are programs, so without JavaScript they say so instead of staying empty */
const NEEDS_JS = `<noscript><div class="panel" style="position:fixed;z-index:99;inset:50% auto auto 50%;transform:translate(-50%,-50%);width:min(360px,calc(100% - 40px));padding:28px;box-shadow:0 0 0 200vmax var(--bg);text-align:center"><h2 style="font-size:1.4rem">This page needs JavaScript</h2><p style="margin:12px 0 20px;color:var(--fg-2)">The 3D robots are built in your browser. Turn JavaScript on and reload the page.</p><a class="btn btn-plain" href="../docs/index.html">Read the docs</a></div></noscript>\n`;
const link = (u, p) => `${u}${p}index.html`;
/* the header: a few links on a wide screen, and the full menu behind the button on every screen */
const nav = (u) => {
  const a = (href, text, out) => `<a href="${href}"${out ? ' target="_blank" rel="noopener"' : ''}>${text}</a>`, group = (name, ...links) => `<p>${name}</p><div>${links.join('')}</div>`;
  const wide = a(link(u, 'world/'), 'Island') + a(link(u, 'docs/') + '#changelog', 'Changelog') + a(link(u, 'docs/'), 'Docs'), wallet = (c) => `<a class="btn ${c}" href="${link(u, 'app/')}?wallet">Connect wallet</a>`;
  const menu = wallet('btn-primary nav-wallet')
    + group('Build and drive', a(link(u, 'app/'), 'Workshop'), a(link(u, 'world/'), 'Island'), a((u && link(u, '')) + '#library', 'Starter robots'), a(link(u, 'app/') + '?fuse', 'Fuse two robots'))
    + group('On Base', a(link(u, 'app/') + '?mint', 'Mint a robot'), a(link(u, 'app/') + '?hangar', 'Hangar'), a(link(u, 'app/') + '?board', 'Leaderboard'), a(link(u, 'app/') + '?checkin', 'Daily check-in'))
    + group('Read', a(link(u, 'docs/'), 'Docs'), a((u && link(u, '')) + '#faq', 'Questions'), a(link(u, 'docs/') + '#changelog', 'Changelog'), a(link(u, 'about/'), 'About'), a('https://x.com/clonk_bot', 'X', 1), a('https://github.com/clonk-bot/clonkbot', 'GitHub', 1), a(link(u, 'terms/'), 'Terms'), a(link(u, 'privacy/'), 'Privacy'));
  return `<header class="nav"><div class="wrap nav-in"><a class="logo" href="${link(u, '')}" aria-label="clonkbot home">${logo}<span class="wordmark">clonkbot</span></a><div class="nav-end"><nav class="nav-links" aria-label="Main">${wide}</nav>${wallet('btn-plain btn-sm nav-wide')}<a class="btn btn-primary btn-sm" href="${link(u, 'app/')}">Open workshop</a><button class="nav-burger" type="button" popovertarget="nav-menu" aria-label="Menu"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 6.500h12M3 11.500h12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button><nav class="nav-menu" id="nav-menu" popover aria-label="Everything">${menu}</nav></div></div></header>`;
};
const foot = (u) => `<footer><div class="wrap foot-top"><a class="logo" href="${link(u, '')}" aria-label="clonkbot home">${logo}<span class="wordmark">clonkbot</span></a><nav class="foot-links" aria-label="Footer"><a href="${link(u, 'app/')}">Workshop</a><a href="${link(u, 'world/')}">Island</a><a href="${link(u, 'about/')}">About</a><a href="${link(u, 'docs/')}">Docs</a><a href="${link(u, 'terms/')}">Terms of Service</a><a href="${link(u, 'privacy/')}">Privacy Policy</a><a href="https://x.com/clonk_bot" target="_blank" rel="noopener">X</a><a href="https://github.com/clonk-bot/clonkbot" target="_blank" rel="noopener">GitHub</a><a class="on-base" href="https://base.org" target="_blank" rel="noopener">Build on Base</a></nav></div></footer>`;
const css = SECTIONS.map((s) => rd(`src/sections/${s}.css`)).join('\n'), html = fill(SECTIONS.map((s) => rd(`src/sections/${s}.html`)).join('\n'));
fs.writeFileSync('site/assets/home.css', css);
for (const s of SECTIONS) if (rd(`src/sections/${s}.js`)) fs.copyFileSync(`src/sections/${s}.js`, `site/js/${s}.js`);
fs.writeFileSync('site/index.html', head('', '', 'clonkbot: robot studio for building onchain games', 'Describe a robot, watch a crew of bots build it in 3D, drive it over a whole island, export it to any engine and mint it on Base.', '<link rel="stylesheet" href="assets/home.css">\n') + nav('') + `\n<main id="top">\n${html}\n</main>\n` + foot('') + '\n<script type="module" src="js/site.js"></script>\n' + SECTIONS.filter((s) => rd(`src/sections/${s}.js`)).map((s) => `<script type="module" src="js/${s}.js"></script>`).join('\n') + '\n</body>\n</html>\n');
for (const f of fs.existsSync('src/pages') ? fs.readdirSync('src/pages').filter((x) => x.endsWith('.html')) : []) {
  const n = f.slice(0, -5), s = fill(rd('src/pages/' + f)), m = /^<!--\s*(.*)\s\|\s*(.*?)\s*-->/.exec(s) || [0, n, '']; fs.mkdirSync('site/' + n, { recursive: true });
  const has = fs.existsSync(`src/pages/${n}.css`); if (has) fs.copyFileSync(`src/pages/${n}.css`, `site/${n}/${n}.css`); const js = fs.existsSync(`src/pages/${n}.js`); if (js) fs.copyFileSync(`src/pages/${n}.js`, `site/${n}/${n}.js`);
  const bare = /<!--\s*bare\s*-->/.test(s); /* a bare page brings its own header and has no footer */
  fs.writeFileSync(`site/${n}/index.html`, head('../', n + '/', m[1], m[2], has ? `<link rel="stylesheet" href="${n}.css">\n` : '') + (bare ? NEEDS_JS : nav('../')) + s.replace(m[0] || '', '').replaceAll('{{logo}}', logo) + (bare ? '' : foot('../')) + '\n<script type="module" src="../js/site.js"></script>' + (js ? `\n<script type="module" src="${n}.js"></script>` : '') + '\n</body>\n</html>\n');
}
fs.writeFileSync('site/robots.txt', 'User-agent: *\nAllow: /\n' + (HOME ? `Sitemap: ${HOME}sitemap.xml\n` : ''));
if (HOME) fs.writeFileSync('site/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${live.map((x) => `<url><loc>${x}</loc></url>`).join('\n')}\n</urlset>\n`);
else fs.rmSync('site/sitemap.xml', { force: true });
console.log('built');
