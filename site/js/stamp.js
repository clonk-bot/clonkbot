/* Stamp on Base: writes a build's code into a 0 ETH transaction from your wallet to your own address, and reads one back.
   A stamp needs no contract, and no key ever comes near this page: the wallet itself asks you and signs.
   This file also holds what every Base feature shares: the public nodes, the wallet connection and the dialog. chain.js builds on them. */
import { decode } from './robot.js';
import { possible, privy, doors } from './connect.js';
export const EXPLORER = 'https://basescan.org';
const CHAIN = '0x2105', NODES = ['https://mainnet.base.org', 'https://base-rpc.publicnode.com'], PREFIX = 'clonkbot:1:';
const NETWORK = { chainId: CHAIN, chainName: 'Base', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: [NODES[0]], blockExplorerUrls: [EXPLORER] };
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export class Plain extends Error {} /* an error whose message is already meant for people */
export class NodeError extends Plain { constructor(e) { super('The public Base node could not answer that. Try again in a moment.'); this.code = e?.code; this.data = typeof e?.data === 'string' ? e.data : e?.data?.data; this.detail = String(e?.message || '').slice(0, 300); } } /* the node understood and said no, for example because a contract refused */

/* ---------- the data ---------- */
export const toText = (code) => PREFIX + code;
export const toData = (code) => '0x' + [...new TextEncoder().encode(toText(code))].map((b) => b.toString(16).padStart(2, '0')).join('');
/* transaction data to a recipe, or null when it is anything but a well-formed build */
export function fromData(hex) {
  if (typeof hex !== 'string' || !/^0x(?:[0-9a-f]{2}){20,64}$/i.test(hex)) return null;
  let s; try { s = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(hex.slice(2).match(/../g), (x) => parseInt(x, 16))); } catch { return null; }
  const m = /^clonkbot:1:([a-z0-9_]{1,24}-\d{9})$/.exec(s); return m ? decode(m[1]) : null;
}

/* ---------- the public Base nodes, for reading only ----------
   Questions asked at the same moment travel in one request, ten at a time. When the first node is busy or silent the second one is asked. */
const BUSY = 'The public Base node is busy. Wait a moment and try again.', SILENT = 'The public Base node did not answer. Try again in a moment.', AWAY = 'Could not reach the Base network. Check your connection and try again.';
const limited = (e) => e && (e.code === 429 || e.code === -32005 || e.code === -32007 || e.code === -32016 || e.code === -32029 || /rate limit|request limit|too many requests|over capacity/i.test(e.message || ''));
let line = [], rest = 0; /* until this moment the first node gets a rest */
export function rpc(method, params) {
  return new Promise((yes, no) => { line.push({ method, params, yes, no }); if (line.length === 1) setTimeout(() => { const all = line; line = []; for (let i = 0; i < all.length; i += 10) deliver(all.slice(i, i + 10)); }, 8); });
}
async function ask(node, list) { /* returns the questions still open and why */
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000), body = list.map((q, id) => ({ jsonrpc: '2.0', id, method: q.method, params: q.params }));
  try {
    const q = await fetch(node, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(list.length > 1 ? body : body[0]), signal: stop.signal });
    if (q.status === 429) return [list, BUSY]; if (!q.ok) return [list, SILENT];
    const j = await q.json(), answers = new Map((Array.isArray(j) ? j : list.length > 1 ? [] : [{ ...j, id: 0 }]).map((x) => [x?.id, x])), open = []; let why = limited(j?.error) ? BUSY : SILENT;
    list.forEach((question, id) => { const x = answers.get(id); if (x && !x.error && x.result !== undefined) question.yes(x.result); else if (x?.error && !limited(x.error)) question.no(new NodeError(x.error)); else { if (x?.error) why = BUSY; open.push(question); } });
    return [open, why];
  } catch { return [list, AWAY]; } finally { clearTimeout(t); }
}
async function deliver(list) {
  let why = SILENT;
  for (let round = 0; round < 2 && list.length; round++) {
    if (round) await wait(1500 + Math.random() * 500);
    const order = Date.now() < rest ? [...NODES].reverse() : NODES;
    for (const node of order) { if (!list.length) break; [list, why] = await ask(node, list); if (list.length && node === NODES[0]) rest = Date.now() + 15000; }
    if (why === AWAY && globalThis.navigator?.onLine === false) break;
  }
  for (const q of list) q.no(new Plain(why));
}
export async function loadStamp(text) {
  const h = /(?:^|[^0-9a-f])(0x[0-9a-f]{64})(?![0-9a-f])/i.exec(String(text)); if (!h) throw new Plain('That is not a transaction hash. It starts with 0x and has 64 more characters.');
  const tx = await rpc('eth_getTransactionByHash', [h[1].toLowerCase()]); if (!tx) throw new Plain('Base has no transaction with that hash. Check that it was sent on Base and copied in full.');
  const recipe = fromData(tx.input ?? tx.data); if (!recipe) throw new Plain('That transaction is real, but it does not hold a clonkbot build.');
  return { recipe, hash: h[1].toLowerCase(), from: /^0x[0-9a-f]{40}$/i.test(tx.from) ? tx.from : null };
}

/* ---------- wallets ---------- */
const found = new Map(), heard = new WeakSet();
const okProvider = (p) => p && typeof p.request === 'function';
addEventListener('eip6963:announceProvider', (e) => { const { info, provider } = e.detail || {}; if (info?.uuid && okProvider(provider)) found.set(String(info.uuid), { name: String(info.name || 'Wallet').slice(0, 40), icon: /^data:image\//.test(info.icon) ? info.icon : '', provider }); });
export async function findWallets() {
  dispatchEvent(new Event('eip6963:requestProvider')); await wait(120);
  const all = [...found.values()], old = globalThis.ethereum; if (!all.length && okProvider(old)) all.push({ name: 'Browser wallet', icon: '', provider: old }); return all;
}
const codeOf = (e) => e?.data?.originalError?.code ?? e?.cause?.code ?? e?.code;
export function explain(e, doing) {
  if (e instanceof Plain) return e.message; const c = codeOf(e), m = String(e?.data?.message || e?.message || '');
  if (c === 4001 || c === 'ACTION_REJECTED' || /user (?:rejected|denied|cancel)/i.test(m)) return 'You said no in your wallet, so nothing was sent.';
  if (c === -32002) return 'Your wallet already has a request open. Open the wallet, answer it, then try again.';
  if (c === 4100) return 'Your wallet has not allowed this page yet. Unlock it and connect again.';
  if (c === 4900 || c === 4901) return 'Your wallet is offline. Check its connection and try again.';
  if (/insufficient funds|exceeds (?:the )?balance/i.test(m)) return 'This address does not have enough ETH on Base to pay the network fee.';
  return doing === 'estimate' ? 'The network could not work out a fee for this. If your wallet is a smart contract account, it may not accept a message to itself. Try an ordinary account.' : 'Your wallet could not do that. Nothing was sent. Unlock it and try again.';
}
export async function onBase(p, what = 'The stamp goes on Base') {
  const here = async () => { const v = await p.request({ method: 'eth_chainId' }); return Number(v) === Number(CHAIN); };
  if (await here()) return;
  const go = () => p.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: CHAIN }] });
  try { await go(); } catch (e) {
    if (codeOf(e) === 4902 || /unrecognized chain|not been added|unknown chain/i.test(e?.message || '')) { await p.request({ method: 'wallet_addEthereumChain', params: [NETWORK] }); if (!(await here())) await go(); }
    else if (codeOf(e) === 4001) throw new Plain(`Your wallet is on another network. ${what}, so nothing was sent.`); else throw e;
  }
  if (!(await here())) throw new Plain('Your wallet is still on another network. Switch it to Base and try again.');
}
export function ethText(wei) { /* bigint wei to a short decimal, rounded up, never in exponent form */
  if (wei <= 0n) return '0'; const s = wei.toString().padStart(19, '0'), whole = s.slice(0, -18), f = s.slice(-18), i = f.search(/[1-9]/); if (i < 0) return whole;
  return whole + '.' + f.slice(0, whole === '0' ? i + 3 : 4).replace(/0+$/, '');
}
export async function feeFor(p, tx) { /* { gas, cost } as bigints */
  const gas = BigInt(await p.request({ method: 'eth_estimateGas', params: [tx] })), price = BigInt(await p.request({ method: 'eth_gasPrice' }).catch(() => rpc('eth_gasPrice', [])));
  /* Base also charges for the bytes it posts to Ethereum; its fee oracle (a system contract) says how much */
  const bytes = 'ab'.repeat(130) + tx.data.slice(2), n = bytes.length / 2, word = (x) => x.toString(16).padStart(64, '0');
  const post = await rpc('eth_call', [{ to: '0x420000000000000000000000000000000000000F', data: '0x49948e0e' + word(32) + word(n) + bytes.padEnd(Math.ceil(n / 32) * 64, '0') }, 'latest']).then((v) => BigInt(v)).catch(() => 0n);
  return { gas, cost: gas * price + post };
}

/* ---------- the dialog, one for every Base feature on a page ---------- */
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
export const link = (href, text) => el('a', { href, textContent: text, target: '_blank', rel: 'noopener noreferrer' });
export const short = (a) => a.slice(0, 6) + '...' + a.slice(-4);
export const p = (t) => el('p', { textContent: t }), bad = (t) => { const e = el('p', { className: 'bad', textContent: t }); e.setAttribute('role', 'alert'); return e; };
export const spin = (t) => { const e = el('div', { className: 'ws-spin', textContent: t }); e.setAttribute('role', 'status'); return e; };
export const btn = (t, f, main) => el('button', { type: 'button', className: 'btn ' + (main ? 'btn-primary' : 'btn-plain'), textContent: t, onclick: f });
export const row = (...b) => el('div', { className: 'row' }, ...b);
export const facts = (list) => el('dl', { className: 'ws-facts' }, ...list.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]));
export const copyHash = (hash) => btn('Copy the hash', async (e) => { try { await navigator.clipboard.writeText(hash); e.target.textContent = 'Copied'; } catch { e.target.textContent = 'Select the hash above to copy it'; } }, true);
/* the dialog's own look, put before the page's style sheets so that a page may still change it */
const STYLE = `.ws-dialog{width:min(460px,calc(100vw - 28px));max-height:calc(100dvh - 40px);padding:24px;border:1px solid var(--line-2);border-radius:18px;background:var(--bg-2);color:var(--fg);box-shadow:var(--shadow);overflow:auto}.ws-dialog::backdrop{background:rgba(40,30,12,.38)}
.ws-dialog header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}.ws-dialog h2{font-size:1.45rem;line-height:1.15;letter-spacing:-.025em;padding-top:9px}.ws-dialog p{color:var(--fg-2);font-size:15px;margin-top:10px;overflow-wrap:anywhere}.ws-dialog p a{color:var(--fg);text-decoration:underline;text-underline-offset:.2em}
.ws-dialog .x{display:grid;place-items:center;flex:none;width:44px;height:44px;margin:-4px -10px 0 0;border:0;border-radius:10px;background:none;cursor:pointer}.ws-dialog .x:hover{background:var(--bg-3)}.ws-dialog .x .ico{width:16px;height:16px}
.ws-wallets{display:grid;gap:8px;margin-top:18px}.ws-wallets button{display:flex;align-items:center;gap:12px;height:58px;padding:0 14px;border:1px solid var(--line-2);border-radius:12px;background:var(--bg-2);font-weight:560;cursor:pointer}.ws-wallets button:hover{border-color:var(--line-3);background:var(--bg-1)}.ws-wallets :is(img,.ico){width:30px;height:30px;border-radius:8px}.ws-wallets .ico{padding:5px;background:var(--bg-3)}
.ws-facts{display:grid;grid-template-columns:auto 1fr;margin:18px 0 0;border:1px solid var(--line);border-radius:12px;font-size:14px}.ws-facts :is(dt,dd){margin:0;padding:11px 14px}.ws-facts dt{color:var(--caption);white-space:nowrap}.ws-facts dd{font-family:var(--mono);font-size:13px;line-height:21px;overflow-wrap:anywhere}.ws-facts :is(dt,dd):not(:nth-last-child(-n+2)){border-bottom:1px solid var(--line)}
.ws-dialog .row{position:sticky;bottom:-24px;display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 -24px;padding:10px 0 24px;background:var(--bg-2)}.ws-dialog .row .btn-primary{flex:1 1 180px}.ws-dialog .row .btn{min-height:44px}.ws-dialog input{width:100%;height:46px;margin-top:16px;padding:0 13px;border:1px solid var(--line-3);border-radius:10px;background:var(--bg-1);font:400 16px/1 var(--mono);letter-spacing:-.02em}.ws-dialog .bad{margin-top:14px;padding:11px 14px;border-radius:10px;background:#fbe9e4;color:#8a2410}
.ws-dialog .ws-shot{display:block;width:min(190px,54%);aspect-ratio:1;margin:14px auto 0;border:1px solid var(--line);border-radius:14px}.ws-spin{display:flex;align-items:center;gap:12px;margin-top:18px;color:var(--fg-2)}.ws-spin::before{content:"";flex:none;width:18px;height:18px;border:2.5px solid var(--bg-4);border-top-color:var(--fg);border-radius:50%;animation:ws-spin .8s linear infinite}@keyframes ws-spin{to{transform:rotate(1turn)}}@media (prefers-reduced-motion:reduce){.ws-spin::before{border-top-color:var(--bg-4)}}`;

let left = false; /* after Disconnect the next connection asks again */
let me = null, busy = false; /* the connected wallet { name, icon, provider, address }, and whether it has a request open */
const watchers = new Set(), desks = new Map(), tellAll = (a) => { for (const f of watchers) f?.(a); };
export const wallet = () => me;
export function forget() { if (!me) return; me = null; tellAll(null); }
/* somebody pressed Disconnect: an email wallet is signed out of Privy too */
export function signOut() { const w = me; forget(); if (w?.leave) { w.leave(); left = true; if (w.hosted) privy().then((m) => m.signOut()).catch(() => {}); } }
/* only a wallet that Privy made has a key to take along */
export const saveKey = async () => { if (me?.hosted) await (await privy()).saveKey(me.address); };
function hold(w, address) {
  me = { ...w, address }; tellAll(address);
  if (!heard.has(w.provider) && w.provider.on) { heard.add(w.provider); try { w.provider.on('accountsChanged', (a) => { if (me?.provider !== w.provider) return; if (!busy) for (const d of desks.keys()) if (d.open) d.close(); if (/^0x[0-9a-f]{40}$/i.test(a?.[0])) { me.address = a[0]; tellAll(a[0]); } else forget(); }); w.provider.on('disconnect', () => { if (me?.provider === w.provider) forget(); }); } catch { /* some wallets have no events */ } }
}

/* One desk for each <dialog>. Whoever opens something new there calls start(leave); leave() runs when the visitor closes the dialog
   or opens another thing before anything was sent. */
export function desk(dialog, onState) {
  if (onState) watchers.add(onState); if (desks.has(dialog)) return desks.get(dialog);
  if (!document.getElementById('ws-desk')) document.head.prepend(el('style', { id: 'ws-desk', textContent: STYLE }));
  dialog.classList.add('ws-dialog'); if (!dialog.hasAttribute('aria-labelledby')) dialog.setAttribute('aria-labelledby', 'dlg-h');
  let run = 0, leave = null, aside = false; /* aside: the dialog makes room for Privy's window */
  const D = { next: () => ++run, live: (id) => id === run && dialog.open, start(f) { const old = leave; leave = f || null; old?.(); }, sent() { leave = null; }, close: () => dialog.close() };
  dialog.addEventListener('close', () => { if (dialog.open || aside) return; run++; D.start(null); });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) { const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close(); } });
  D.view = function view(title, ...kids) {
    const x = el('button', { type: 'button', className: 'x' }); x.setAttribute('aria-label', 'Close'); x.innerHTML = '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 3.5 9 9M12.5 3.500l-9 9"/></svg>'; x.onclick = () => dialog.close();
    dialog.replaceChildren(el('header', {}, el('h2', { id: 'dlg-h', textContent: title }), x), ...kids.filter(Boolean)); if (!dialog.open) dialog.showModal();
  };
  /* choose a wallet, then go on with then(). Privy's window does it; the list below is for places where that window cannot open */
  D.pick = async function pick(then) {
    if (!possible()) return listed(then);
    const id = D.next(), swap = !!me; D.view('Connect a wallet', spin('Opening the connect window')); let m; try { m = await privy(); } catch { if (D.live(id)) listed(then); return; } if (!D.live(id)) return;
    if (!swap && !left) { const w = await m.known().catch(() => null); if (!D.live(id)) return; if (w) { hold(w, w.address); return then(); } }
    const d = doors(); if (d.email && !d.apps) return D.view('Connect a wallet', p('Use a wallet you already have, or an email address. With an email address you get a new wallet that is yours.'), row(btn('Wallet app or extension', () => through(m, 'wallet', then), true), btn('Email', () => through(m, 'email', then))));
    through(m, 'any', then);
  };
  async function through(m, how, then) {
    const id = D.next(); aside = true; dialog.close(); await wait(0); let w = null, wrong = null; try { w = await m.connect(how); } catch (e) { wrong = e; } aside = false; if (id !== run) return;
    if (w && /^0x[0-9a-f]{40}$/i.test(w.address) && okProvider(w.provider)) { left = false; hold(w, w.address); return then(); }
    if (wrong) return D.view('Not connected', bad(explain(wrong)), row(btn('Try again', () => D.pick(then), true), btn('Close', D.close))); run++; D.start(null);
  }
  async function listed(then) {
    const id = D.next(), again = () => listed(then); D.view('Connect a wallet', spin('Looking for wallets')); const all = await findWallets(); if (!D.live(id)) return;
    if (!all.length) {
      const phone = matchMedia('(pointer:coarse)').matches, a = el('p', {}, 'Wallets are apps or browser extensions that hold your address. You can read about them at ', link('https://base.org', 'base.org'), '. Everything else here works without one.');
      return D.view('No wallet found', p(phone ? 'This browser has no wallet in it. Open this page in the browser inside your wallet app, then try again.' : 'This browser has no wallet extension that this page can see. Install or unlock one, reload the page, then try again.'), a, row(btn('Look again', again, true), btn('Close', D.close)));
    }
    const list = el('div', { className: 'ws-wallets' }, ...all.map((w) => { const b = el('button', { type: 'button', onclick: () => connect(w, then, again) }); if (w.icon) b.append(el('img', { src: w.icon, alt: '' })); else b.insertAdjacentHTML('beforeend', '<svg class="ico" aria-hidden="true"><use href="#i-wallet"/></svg>'); b.append(el('span', { textContent: w.name })); return b; }));
    D.view('Connect a wallet', p('The page only sees your address. It never asks for a key or a recovery phrase.'), list);
  }
  async function connect(w, then, again) {
    const id = D.next(); D.view('Connect ' + w.name, spin('Answer the request in your wallet'));
    try { const a = await w.provider.request({ method: 'eth_requestAccounts' }); if (!D.live(id)) return; if (!/^0x[0-9a-f]{40}$/i.test(a?.[0])) throw new Plain('Your wallet did not share an address. Unlock it and try again.'); hold(w, a[0]); then(); }
    catch (e) { if (D.live(id)) D.view('Not connected', bad(explain(e)), row(btn('Try again', again, true), btn('Close', D.close))); }
  }
  /* asks the wallet to send tx. Gives { hash, id }, or null when it was refused, after saying why */
  D.send = async function send({ tx, w, heading, failed, again, what }) {
    if (busy) { D.next(); D.view(failed, bad('Your wallet already has a request open. Open the wallet, answer it, then try again.'), row(btn('Try again', again, true), btn('Close', D.close))); return null; }
    busy = true; const id = D.next(); let hash; D.view(heading, spin(w.hosted ? 'Sending it from your email wallet' : 'Confirm the transaction in your wallet'));
    try {
      await onBase(w.provider, what); const now = await w.provider.request({ method: 'eth_accounts' }); if (now?.[0]?.toLowerCase() !== tx.from.toLowerCase()) { if (me === w) forget(); throw new Plain('The account in your wallet changed. Nothing was sent. Connect again to use the new one.'); }
      if (!D.live(id)) return null; const old = leave; D.sent(); try { hash = await w.provider.request({ method: 'eth_sendTransaction', params: [{ ...tx, chainId: CHAIN }] /* a wallet that moved to another network in the last instant refuses this */ }); } catch (e) { if (D.live(id)) leave = old; else old?.(); throw e; }
      if (!/^0x[0-9a-f]{64}$/i.test(hash)) { if (D.live(id)) leave = old; else old?.(); throw new Plain('Your wallet did not give back a transaction hash. Look at its activity list before trying again.'); }
    } catch (e) { if (D.live(id)) D.view(failed, bad(explain(e)), row(btn('Try again', () => (me ? again() : D.pick(again)), true), btn('Close', D.close))); return null; } finally { busy = false; }
    return { hash, id, url: EXPLORER + '/tx/' + hash };
  };
  /* waits for the receipt, up to two minutes, whether the dialog stays open or not */
  D.receipt = async function receipt({ hash, id, url }, w) {
    if (D.live(id)) D.view('Sent', spin('Waiting for Base to confirm it'), el('p', {}, link(url, 'See it on basescan.org')));
    let got = null; for (let i = 0; i < 60 && !got; i++) { await wait(i ? 2000 : 800); const q = ['eth_getTransactionReceipt', [hash]]; got = await w.provider.request({ method: q[0], params: q[1] }).catch(() => null) || await rpc(...q).catch(() => null); } return got;
  };
  desks.set(dialog, D); return D;
}

/* ---------- the stamp ---------- */
/* getCode() gives the build's code; onLoad(result) shows a loaded one; onState(address or null); say(title, text, href, label) is a toast */
export function createStamp(dialog, { getCode, onLoad, onState, say }) {
  const D = desk(dialog, onState), { view, live, pick } = D;
  async function review() {
    const id = D.next(), code = getCode(), w = me, tx = { from: me.address, to: me.address, value: '0x0', data: toData(code) }; view('Stamp on Base', spin('Checking the network and the fee'));
    try {
      await onBase(w.provider); if (!live(id)) return; let fee; try { fee = await feeFor(w.provider, tx); } catch (e) { throw new Plain(explain(e, 'estimate')); } if (!live(id)) return;
      const list = facts([['To', tx.to + ' (your own address)'], ['Amount', '0 ETH'], ['Data', toText(code)], ['Network', 'Base'], ['Network fee', `about ${ethText(fee.cost)} ETH`]]);
      const go = btn('Stamp it', () => { go.disabled = true; send(tx, code, w); }, true);
      view('Check your stamp', p('This writes the build into a transaction from you to yourself. It stays public on Base, next to your address. The fee goes to the network, clonkbot adds nothing.'), list, row(go, btn('Other wallet', () => pick(review))));
    } catch (e) { if (live(id)) view('Not stamped', bad(explain(e)), row(btn('Try again', review, true), btn('Other wallet', () => pick(review)))); }
  }
  async function send(tx, code, w) {
    const out = await D.send({ tx, w, heading: 'Stamp on Base', failed: 'Not stamped', again: review }); if (!out) return;
    const { hash, id, url } = out, got = await D.receipt(out, w), more = () => el('p', {}, link(url, 'See it on basescan.org'));
    const tell = (title, text, ...x) => (live(id) ? view(title, p(text), ...x) : say(title, text, url, 'See it on basescan.org'));
    if (!got) return tell('Still waiting', 'Base has not confirmed the transaction yet. It can still go through. Follow it at the link.', more());
    if (Number(got.status) !== 1) return tell('It did not go through', 'The network turned the transaction down. The build was not stamped, and the network keeps the fee.', more());
    tell('Stamped on Base', 'Anyone with the hash can load this build back into the workshop.', facts([['Build', code], ['Stamped by', tx.from], ['Hash', hash]]), more(), row(copyHash(hash), btn('Close', D.close)));
  }
  function load(value = '', error = '') {
    D.start(null); const id = D.next(), input = el('input', { value, placeholder: '0x...', autocomplete: 'off', spellcheck: false, maxLength: 200 }); input.setAttribute('aria-label', 'Transaction hash');
    const form = el('form', { onsubmit: async (e) => { e.preventDefault(); const v = input.value.trim(); go.disabled = true; go.textContent = 'Reading Base'; try { const r = await loadStamp(v); if (!live(id)) return; dialog.close(); onLoad(r); } catch (x) { if (live(id)) load(v, x instanceof Plain ? x.message : 'That build could not be read.'); } } }), go = el('button', { type: 'submit', className: 'btn btn-primary', textContent: 'Load the build' });
    form.append(input, ...(error ? [bad(error)] : []), row(go)); view('Load from Base', p('Paste the hash of a stamp. The page reads it straight from Base, no wallet needed.'), form); input.focus();
  }
  return { open: () => { D.start(null); return me ? review() : pick(review); }, load, short, get address() { return me?.address ?? null; } };
}
