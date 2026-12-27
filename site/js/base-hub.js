/* The Base panel: mint a build, look into a hangar, read the weekly board, check in. Nothing here talks to the network
   until the panel is opened; chain.js itself is fetched only then. Names and texts that come from the chain are written
   as plain text, never as markup, and builds are used only after they decode. */
import { clean, encode, decode, mintable } from './robot.js';
import { COURSES } from './open/map.js';
import { portrait } from './portraits.js';

const DAY = 86400000, SCAN = 'https://basescan.org', ADDRESS = /^0x[0-9a-f]{40}$/i;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const icon = (id) => { const s = document.createElement('span'); s.innerHTML = `<svg class="ico" aria-hidden="true"><use href="#i-${id}"/></svg>`; return s.firstChild; }; /* id is always one of ours */
const X = '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.500 3.500 9 9M12.500 3.500l-9 9"/></svg>';
const link = (href, text) => el('a', { href, textContent: text, target: '_blank', rel: 'noopener noreferrer' });
const p = (t, c = '') => el('p', { textContent: t, className: c });
const digits = (r) => encode(r).slice(-9);

/* ---------- small words and numbers ---------- */
export const short = (a) => (ADDRESS.test(a) ? a.slice(0, 6) + '...' + a.slice(-4) : 'unknown');
/* text from the chain: no control or direction characters, and never endless */
export const tame = (s, n = 48) => { const t = String(s ?? '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim(); return t.length > n ? t.slice(0, n - 3) + '...' : t; };
const ms = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? (n < 1e11 ? n * 1000 : n) : 0; };
export function day(t) { const v = ms(t); return v ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(v) : ''; }
export function lap(t) { const v = Number(t); if (!Number.isFinite(v) || v <= 0) return '-'; const n = Math.round(v), m = Math.floor(n / 60000), s = Math.floor(n / 1000) % 60; return `${m}:${String(s).padStart(2, '0')}.${String(n % 1000).padStart(3, '0')}`; }
export function left(t) { const s = Math.max(0, Math.floor(t / 1000)), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60; return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : m ? `${m} min` : 'less than a minute'; }
/* the current gas price in words; the number always stands beside it */
export function feeLevel(gwei) { const g = Number(gwei); if (!Number.isFinite(g) || g < 0) return null; return { word: g < 0.05 ? 'low' : g < 0.5 ? 'raised' : 'high', text: (g === 0 ? '0' : g < 0.001 ? 'under 0.001' : g < 1 ? String(+g.toPrecision(2)) : g.toFixed(1)) + ' gwei' }; }
/* the last seven UTC days, oldest first: true in the streak, false a day it did not reach, null for today still open */
export function strip(s, now = Date.now()) { const n = Math.max(0, Number(s?.days) || 0), today = Math.floor(now / DAY); return Array.from({ length: 7 }, (_, i) => { const back = 6 - i, on = s?.today ? back < n : back > 0 && back <= n; return { at: (today - back) * DAY, on: on ? true : back === 0 ? null : false }; }); }

/* ---------- the panel ---------- */
/* getRecipe(): the build on the bench. onOpen(recipe, owner): put one there. stamp: the object createStamp returned.
   write: the dialog the wallet steps use. load(): fetches chain.js, a mock in tests. */
export function createHub(dialog, { getRecipe, onOpen, say, stamp, write, load = () => import('./chain.js'), onWallet = () => {}, onToggle = () => {} }) {
  let mod = null, api = null, me = null, tab = 'robot', run = 0, course = 0, who = '', timer = 0, opener = null, fuss = 0;
  /* chain.js, once, and again after a failed try */
  async function chain() { if (!mod) mod = load().then((m) => { api = m.createChain(write, { say, onState: wallet }); return m; }, (e) => { mod = null; throw e; }); const m = await mod; wallet(api.address ?? me); return m; }
  function wallet(a) { const next = ADDRESS.test(a) ? a : null; if (next?.toLowerCase() === me?.toLowerCase()) return; me = next; onWallet(me); if (dialog.open) { paintWallet(); go(tab); } }

  /* ---------- Basenames, each asked for once ---------- */
  const names = new Map(); let asking = 0; const line = [];
  function pump() { while (asking < 3 && line.length) { asking++; line.shift()().finally(() => { asking--; pump(); }); } }
  function nameOf(a) { const k = a.toLowerCase(); if (!names.has(k)) names.set(k, new Promise((f) => { line.push(async () => { try { f(tame((await chain()).basename ? await (await chain()).basename(a) : '') || null); } catch { names.delete(k); f(null); } }); pump(); })); return names.get(k); }
  /* an address that turns into its Basename when there is one */
  function person(a) { const e = el('span', { className: 'who', textContent: short(a), title: ADDRESS.test(a) ? a : '' }); if (ADDRESS.test(a)) nameOf(a).then((n) => { if (n) e.textContent = n; }); return e; }

  /* ---------- the frame ---------- */
  const x = el('button', { type: 'button', className: 'x', onclick: () => dialog.close() }); x.setAttribute('aria-label', 'Close the Base panel'); x.innerHTML = X;
  const net = el('p', { className: 'hub-net' }), purse = el('div', { className: 'hub-purse' }), body = el('div', { className: 'hub-body', id: 'hub-body' }), TABS = { robot: 'Robot', hangar: 'Hangar', board: 'Board', checkin: 'Check-in' }; body.setAttribute('role', 'tabpanel'); body.tabIndex = -1; net.setAttribute('role', 'status');
  const tabs = el('div', { className: 'hub-tabs' }, ...Object.entries(TABS).map(([k, t]) => { const b = el('button', { type: 'button', id: 'hub-' + k, textContent: t, onclick: () => go(k) }); b.dataset.k = k; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'hub-body'); return b; })); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Base tools');
  tabs.addEventListener('keydown', (e) => { const a = [...tabs.children], i = a.findIndex((b) => b.dataset.k === tab), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: a.length - 1 }[e.key]; if (n === undefined) return; e.preventDefault(); const b = a[(n + a.length) % a.length]; go(b.dataset.k); b.focus(); });
  dialog.append(el('header', { className: 'hub-top' }, el('h2', { id: 'hub-h', textContent: 'Base' }), net, x), purse, tabs, body); dialog.setAttribute('aria-labelledby', 'hub-h');
  dialog.addEventListener('close', () => { run++; clearInterval(timer); body.replaceChildren(); onToggle(false); if (opener?.isConnected) opener.focus({ preventScroll: true }); });
  dialog.addEventListener('click', (e) => { if (e.target !== dialog) return; const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close(); });
  const btn = (t, f, main) => el('button', { type: 'button', className: 'btn ' + (main ? 'btn-primary' : 'btn-plain'), textContent: t, onclick: f }), row = (...b) => el('div', { className: 'row' }, ...b);
  const spin = (t) => { const e = el('div', { className: 'ws-spin', textContent: t }); e.setAttribute('role', 'status'); return e; };
  function trouble(again) { const off = navigator.onLine === false, e = p(off ? 'You are offline. Connect to the internet and look again.' : 'Base did not answer. Wait a moment and look again.', 'bad'); e.setAttribute('role', 'alert'); return [e, row(btn('Look again', again))]; }
  const NOT_YET = 'The clonkbot contract is not on Base yet. Whoever mints, checks in or posts a time first puts it there from the same dialog.';

  async function paintNet() {
    const id = ++fuss; net.className = 'hub-net'; net.textContent = 'Reading Base'; try { const n = await (await chain()).network(), f = feeLevel(n?.gwei), b = Number(n?.block); if (id !== fuss || !dialog.open) return; if (!f) throw 0; net.replaceChildren(el('b', { textContent: `Network fee ${f.word}` }), ` ${f.text}`); net.classList.add('is-' + f.word); net.title = Number.isFinite(b) && b > 0 ? 'Block ' + b.toLocaleString('en-US') : ''; }
    catch { if (id === fuss) { net.textContent = navigator.onLine === false ? 'Offline' : 'Fee unknown'; } }
  }
  /* your own address: a tap copies all of it, which is what you need to send ETH here */
  function mine(a) {
    const b = el('button', { type: 'button', className: 'hub-mine', title: a, onclick: async () => { let ok = true; try { await navigator.clipboard.writeText(a); } catch { ok = false; } const old = b.querySelector('.hub-copy'); old.textContent = ok ? 'Copied' : a; setTimeout(() => { old.textContent = 'Copy'; }, ok ? 1600 : 12000); } }, person(a), el('span', { className: 'hub-copy', textContent: 'Copy' }));
    b.setAttribute('aria-label', 'Copy your address ' + a); return b;
  }
  function paintWallet() {
    purse.replaceChildren(...(me ? [icon('wallet'), mine(me), ...(api?.hosted ? [el('button', { type: 'button', textContent: 'Export key', onclick: () => api.saveKey().catch(() => say('That could not open', 'Check your connection and try again.')) })] : []), el('button', { type: 'button', textContent: 'Disconnect', onclick: () => { api?.disconnectLocal?.(); wallet(null); tabs.querySelector('[aria-selected=true]')?.focus(); } })] : [icon('wallet'), el('span', { textContent: 'No wallet connected' }), el('button', { type: 'button', textContent: 'Connect', onclick: connect })]));
  }
  async function connect() { try { await chain(); await api.connect(); wallet(api.address); } catch { say('The wallet step could not start', 'Check your connection and try again.'); } }
  /* every write: run it, and read the tab again when something was sent */
  async function send(f) { try { await chain(); const r = await f(api); wallet(api.address); if (r?.hash) { if (dialog.open) go(tab); } return r; } catch { say('That could not start', 'Check your connection and try again.'); } return null; }
  /* a tab's content is thrown away when a newer one was asked for meanwhile */
  async function fill(box, wait, read) { const id = run; box.replaceChildren(spin(wait)); try { const m = await chain(), kids = await read(m); if (id === run && dialog.open) box.replaceChildren(...[kids].flat().filter(Boolean)); } catch (e) { if (id === run && dialog.open) { if (e?.said) box.replaceChildren(p(e.said, 'bad')); else box.replaceChildren(...trouble(() => fill(box, wait, read))); } } }

  /* ---------- a grid of robots ---------- */
  function robots(list, pick, owner) {
    const good = []; for (const t of Array.isArray(list) ? list.slice(0, 300) : []) { const r = decode(tame(t?.code, 40)) || (/^\d{9}$/.test(t?.digits) ? decode('robot-' + t.digits) : null); if (r) good.push([r, t]); }
    return el('div', { className: 'shot-grid' }, ...good.map(([r, t]) => { const when = day(t.mintedAt), b = el('button', { type: 'button', className: 'shot-card', onclick: () => pick(r, owner) }, portrait(r), el('span', { textContent: r.name })); if (when) b.append(el('small', { textContent: when })); return b; }));
  }
  async function hangarOf(m, text, pick) {
    let a = text; if (!ADDRESS.test(a)) { a = await m.addressOf(text); if (!ADDRESS.test(a)) throw Object.assign(new Error('name'), { said: `Nothing on Base answers to ${tame(text, 60)}. Check the spelling, or paste the address.` }); }
    if (!(await m.contractLive())) return [p(NOT_YET, 'quiet')];
    const L = await m.robotsOf(a), mine = me && a.toLowerCase() === me.toLowerCase(), g = robots(L, pick, a), n = g.childElementCount, head = el('p', { className: 'hub-count' }); head.append(person(a), n ? ` owns ${n} ${n === 1 ? 'robot' : 'robots'}` : ' owns no robots yet');
    return [head, n ? g : p(mine ? 'Mint the build on your bench and it will stand here.' : 'Robots show up here once they are minted.', 'quiet')];
  }
  /* the search box and its results; also used by the fusion bench */
  function hangar(pick, start = '') {
    const out = el('div', { className: 'hub-out' }), i = el('input', { value: start, placeholder: 'name.base.eth or 0x...', autocomplete: 'off', spellcheck: false, maxLength: 80, name: 'owner' }); i.autocapitalize = 'off'; i.setAttribute('aria-label', 'Address or Basename'); let turn = 0;
    const show = async (t) => { const id = ++turn, all = run; out.replaceChildren(spin('Looking into the hangar')); let kids; try { kids = await hangarOf(await chain(), t, pick); } catch (e) { kids = e?.said ? [p(e.said, 'bad')] : trouble(() => show(t)); } if (id === turn && out.isConnected && (all === run || !dialog.open)) out.replaceChildren(...kids); };
    const mine = el('button', { type: 'button', className: 'btn btn-plain', textContent: 'Mine', onclick: async () => { if (!me) await connect(); if (me) { i.value = ''; show(me); } } });
    const f = el('form', { className: 'ask', onsubmit: (e) => { e.preventDefault(); const t = i.value.trim(); if (t) { who = t; show(t); } else i.focus(); } }, el('div', {}, i, el('button', { type: 'submit', className: 'btn btn-plain', textContent: 'Show' }), mine));
    const first = start || me; if (first) queueMicrotask(() => show(first)); else out.append(p('Type an address or a Basename to see its robots, or press Mine to look into your own.', 'quiet')); return el('div', { className: 'hub-hangar' }, f, out);
  }

  /* ---------- the tabs ---------- */
  const VIEW = {
    robot() {
      const r = getRecipe(), state = el('div', { className: 'hub-state' }), mint = btn('Mint this build', () => send((c) => c.mint(encode(getRecipe()))), true); mint.id = 'hub-mint'; mint.disabled = true;
      body.append(el('div', { className: 'hub-hero' }, portrait(r), el('div', {}, el('h3', { textContent: r.name }), el('p', { className: 'mono', textContent: encode(r) }), state)), row(mint), mintable(r) ? p('Each set of nine parts can be minted once, whatever its name. You pay only the network fee, and the picture is drawn by the contract itself.', 'quiet') : '',
        el('div', { className: 'hub-more' }, el('h3', { textContent: 'Or keep a note of it' }), p('A stamp writes the build into a transaction to yourself. As many people as like can stamp the same robot.'), row(btn('Stamp this build', () => stamp.open()), btn('Load a stamp', () => stamp.load()))));
      if (!mintable(r)) { mint.hidden = true; state.append(p('This one cannot be minted. The contract on Base was finished before the frog and retro parts and does not know them. You can still share it, stamp it and drive it.', 'quiet')); return; }
      fill(state, 'Checking whether it is free', async (m) => {
        const live = await m.contractLive(), owner = live ? await m.ownerOfBuild(digits(r)) : null; if (!ADDRESS.test(owner)) { mint.disabled = false; return [p('Still free. Nobody has minted these parts.', 'good'), live ? null : p(NOT_YET, 'quiet')]; }
        mint.textContent = 'Already minted'; const e = p('', 'taken'); e.append(me && owner.toLowerCase() === me.toLowerCase() ? 'You own this one.' : 'Taken. It belongs to ', me && owner.toLowerCase() === me.toLowerCase() ? '' : person(owner)); return [e, row(btn('Open that hangar', () => { who = owner; go('hangar'); }), el('a', { className: 'btn btn-plain', href: `${SCAN}/nft/${ADDRESS.test(m.CONTRACT) ? m.CONTRACT : ''}/${Number(digits(r))}`, target: '_blank', rel: 'noopener noreferrer', textContent: 'See it on basescan.org' }))];
      });
    },
    hangar() { body.append(hangar((r, o) => { dialog.close(); onOpen(r, o); }, who)); },
    board() {
      const seg = el('div', { className: 'seg' }, ...COURSES.map((c, i) => { const b = el('button', { type: 'button', textContent: c.name, onclick: () => { course = i; go('board'); body.querySelectorAll('.seg button')[i].focus(); } }); b.setAttribute('aria-pressed', i === course); return b; })), out = el('div', { className: 'hub-out' }); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Course');
      const drive = () => el('a', { className: 'btn btn-plain', href: '../world/index.html#' + encode(getRecipe()), textContent: 'Drive it on the island' }), honest = () => p("Times are reported by each player's browser. The contract cannot check them.", 'quiet'); body.append(seg, p(COURSES[course].text + '.', 'hub-text'), out);
      fill(out, 'Reading the board', async (m) => {
        if (!(await m.contractLive())) return [p(NOT_YET, 'quiet'), row(drive()), honest()];
        const b = await m.board(COURSES[course].id), end = ms(b?.endsAt), rows = (Array.isArray(b?.rows) ? b.rows : []).filter((r) => ADDRESS.test(r?.player) && Number(r.ms) > 0).slice(0, 20), time = el('p', { className: 'hub-week' });
        if (end) { const tell = () => { const now = Date.now(); time.replaceChildren(el('b', { textContent: `${day(end - 7 * DAY)} to ${day(end - DAY)}` }), ' ', now < end ? `${left(end - now)} left. It starts fresh on Monday at 00:00 UTC.` : 'This week is over.'); }; tell(); tick(tell); }
        const list = el('ol', { className: 'hub-rows' }, ...rows.map((r, i) => { const bot = /^\d{9}$/.test(r.digits) ? decode('robot-' + r.digits) : null, li = el('li', {}, el('b', { textContent: i + 1 }), bot ? (() => { const q = el('button', { type: 'button', onclick: () => { dialog.close(); onOpen({ ...bot, name: getRecipe().name }, r.player); } }, portrait(bot)); q.setAttribute('aria-label', `Put the robot of place ${i + 1} on the bench`); q.title = 'Put it on the bench'; return q; })() : el('i'), person(r.player), el('time', { textContent: lap(r.ms) })); if (me && r.player.toLowerCase() === me.toLowerCase()) li.className = 'me'; return li; }));
        return [end ? time : null, rows.length ? list : p('Nobody has posted a time on this course this week. The first one takes the top.', 'quiet'), row(drive()), honest()];
      });
    },
    checkin() {
      const out = el('div', { className: 'hub-out' }); body.append(p('Check in once a day, counted in UTC. Miss a day and the streak starts again at one.', 'hub-text'), out);
      const next = () => { const e = p('', 'hub-next'), tell = () => { const now = Date.now(), end = (Math.floor(now / DAY) + 1) * DAY; e.textContent = `The next day starts at 00:00 UTC, in ${left(end - now)}.`; }; tell(); tick(tell); return e; };
      const week = (s) => { const g = el('ol', { className: 'hub-strip' }, ...strip(s).map((d) => { const n = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(d.at), li = el('li', { className: d.on ? 'on' : d.on === null ? 'open' : '' }, el('i'), el('span', { textContent: d.on === null || (s?.today && d.at > Date.now() - DAY) ? 'Today' : n })); li.append(el('span', { className: 'sr', textContent: d.on ? ', in your streak' : d.on === null ? ', not checked in yet' : ', not in your streak' })); return li; })); return g; };
      const act = (done) => { const b = btn(done ? 'Checked in today' : 'Check in', () => send((c) => c.checkIn()), true); b.id = 'hub-check'; b.disabled = done; return b; };
      if (!me) { out.append(week(null), p('Connect a wallet to see your streak.', 'quiet'), row(btn('Connect a wallet', connect, true)), next()); return; }
      fill(out, 'Reading your streak', async (m) => {
        const live = await m.contractLive(), s = (live && (await m.streak(me))) || { days: 0, best: 0, total: 0, today: false }, n = (v) => String(Math.max(0, Math.floor(Number(v) || 0)));
        const stat = (v, t) => el('div', {}, el('dt', { textContent: t }), el('dd', { textContent: v })); return [week(s), el('dl', { className: 'hub-stats' }, stat(n(s.days), 'day streak'), stat(n(s.best), 'best'), stat(n(s.total), 'in total')), row(act(!!s.today)), next(), live ? null : p(NOT_YET, 'quiet')];
      });
    },
  };
  function tick(f) { clearInterval(timer); timer = setInterval(() => { if (dialog.open) f(); }, 15000); }
  function go(k) { run++; clearInterval(timer); if (k !== tab) body.scrollTop = 0; tab = k; for (const b of tabs.children) { const on = b.dataset.k === k; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; } body.setAttribute('aria-labelledby', 'hub-' + k); body.replaceChildren(); VIEW[k](); }

  /* what: a tab. mint: start minting as soon as it is known to be free. owner: whose hangar to show. */
  function open(what = tab, { mint = false, owner = '', from = document.activeElement } = {}) {
    opener = from; if (owner) who = owner; else if (what === 'hangar') who = ''; if (!dialog.open) dialog.showModal(); onToggle(true); paintWallet(); paintNet(); go(TABS[what] ? what : 'robot'); tabs.querySelector('[aria-selected=true]').focus({ preventScroll: true });
    if (mint) { const id = run, b = body.querySelector('#hub-mint'), w = new MutationObserver(() => { if (id !== run || !dialog.open) return w.disconnect(); if (!b.disabled) { w.disconnect(); b.click(); } }); w.observe(b, { attributes: true }); }
  }
  addEventListener('online', () => { if (dialog.open) { paintNet(); go(tab); } });
  return { open, hangar, wallet, connect, get address() { return me; }, get tab() { return tab; } };
}
