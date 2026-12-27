/* The clonkbot contract on Base: robots as NFTs, the weekly board, check-ins and beacons. Load this file only when somebody opens
   a Base feature. Importing it asks the network nothing; every read below does.
   Everything that comes back from the chain was written by strangers. It is checked here, and pages must still show it as text only. */
import { decode, mintable, KEYS, PARTS } from './robot.js';
import { rpc, wait, Plain, NodeError, wallet, signOut, saveKey, desk, onBase, feeFor, ethText, el, link, short, p, spin, btn, row, bad, facts, copyHash, explain, EXPLORER } from './stamp.js';

export const CONTRACT = '0x156b278A776fb809Aac7ECa0A4bc17E2364D99af'; /* written by contracts/build.mjs, the same address whoever deploys it */
export const COURSES_ON_CHAIN = 3;
const COURSE = ['Ring road', 'Dune dash', 'Summit climb'], ZERO = '0x' + '0'.repeat(40), DAY = 86400000, WEEK = 7 * DAY;
export const PHRASES = ['Meet me at {}', 'Slow down for {}', 'Nothing beats {}', 'Follow the road to {}', 'Do not miss {}', 'Race you to {}', 'Take a picture of {}', 'I got stuck at {}', 'My favourite spot is {}', 'Look out for {}', 'It is a short drive to {}', 'Say hello to {}'];
export const WORDS = ['the lake', 'the beach', 'the harbour', 'the lookout', 'the summit', 'the desert', 'the dunes', 'the woods', 'the meadow', 'the garden', 'the plaza', 'the ring road', 'the long bend', 'the next corner', 'the dirt track', 'the shoreline', 'the big rock', 'the tall trees', 'the wild flowers', 'the steep part', 'the shortcut', 'the finish line', 'the best view', 'the quiet side'];

/* ---------- what is only needed now: the contract's description and a few pieces of viem ---------- */
let loaded; const lib = () => (loaded ||= (async () => {
  const [v, r] = await Promise.all([import('../vendor/viem.min.js'), fetch(new URL('./chain-contract.json', import.meta.url))]); if (!r.ok) throw new Error('no contract file'); return { ...v, ...(await r.json()) };
})().catch(() => { loaded = null; throw new Plain('A part of this page did not load. Check your connection and try again.'); }));
const guard = (f) => async (...a) => { try { return await f(...a); } catch (e) { if (e instanceof Plain) throw e; throw new Plain('Base answered with something this page does not understand. Try again in a moment.'); } };

/* ---------- reading: questions asked at the same moment are put to Base as one, through Multicall3 ---------- */
const MULTI = '0xcA11bde05977b3631167028862bE2a173976CA11', MULTI_ABI = [{ type: 'function', name: 'aggregate3', stateMutability: 'payable', inputs: [{ name: 'calls', type: 'tuple[]', components: [{ name: 'target', type: 'address' }, { name: 'allowFailure', type: 'bool' }, { name: 'callData', type: 'bytes' }] }], outputs: [{ name: 'r', type: 'tuple[]', components: [{ name: 'success', type: 'bool' }, { name: 'data', type: 'bytes' }] }] }];
const single = (to, data) => rpc('eth_call', [{ to, data }, 'latest']);
let queue = [];
function view(to, data) { return new Promise((yes, no) => { queue.push({ to, data, yes, no }); if (queue.length === 1) setTimeout(() => { const all = queue; queue = []; for (let i = 0; i < all.length; i += 50) together(all.slice(i, i + 50)); }, 4); }); }
async function together(list) {
  const alone = (q) => single(q.to, q.data).then(q.yes, q.no); if (list.length < 3) return list.forEach(alone);
  try {
    const { encodeFunctionData, decodeFunctionResult } = await lib(), args = [list.map((q) => ({ target: q.to, allowFailure: true, callData: q.data }))];
    const out = decodeFunctionResult({ abi: MULTI_ABI, functionName: 'aggregate3', data: await single(MULTI, encodeFunctionData({ abi: MULTI_ABI, functionName: 'aggregate3', args })) });
    /* one that failed may only have run out of the shared gas, so it is asked again by itself */
    list.forEach((q, i) => (out[i].success ? q.yes(out[i].data) : alone(q)));
  } catch (e) { if (e instanceof Plain && !(e instanceof NodeError)) list.forEach((q) => q.no(e)); else list.forEach(alone); }
}
/* asks the contract; null while it is not on Base yet, because an address without code answers with nothing */
let there = false;
async function read(functionName, ...args) {
  const { abi, encodeFunctionData, decodeFunctionResult } = await lib(), data = await view(CONTRACT, encodeFunctionData({ abi, functionName, args })); if (data === '0x') return null;
  there = true; return decodeFunctionResult({ abi, functionName, data });
}
export const contractLive = guard(async () => there || (await read('beaconCount')) !== null);

/* ---------- robots ---------- */
const good = (digits) => /^\d{9}$/.test(digits) && [...digits].every((d, i) => +d < PARTS[KEYS[i]].length);
const idOf = (digits) => { if (!good(String(digits))) throw new Plain('That is not a clonkbot build.'); return BigInt(digits); };
const robotFrom = (r) => { const digits = String(r.digits).padStart(9, '0'); return good(digits) && /^[a-z0-9_]{1,24}$/.test(r.name) ? { digits, code: r.name + '-' + digits, maker: r.maker, mintedAt: Number(r.mintedAt) * 1000 } : null; };
/* latest first; mintedAt in milliseconds. At most 1,000 */
export const robotsOf = guard(async (address) => {
  if (address === ZERO) return []; /* nobody, and the contract refuses the question */
  const first = await read('robotsOf', address, 0n, 100n); if (!first) return []; const [page, total] = first, more = []; for (let at = 100; at < Math.min(Number(total), 1000); at += 100) more.push(read('robotsOf', address, BigInt(at), 100n));
  const all = [page, ...(await Promise.all(more)).map((r) => r?.[0] || [])].flat().map(robotFrom).filter(Boolean); return [...new Map(all.map((r) => [r.digits, r])).values()];
});
export const ownerOfBuild = guard(async (digits) => { const r = await read('robot', idOf(digits)); return r && r[0] !== ZERO ? r[0] : null; });

/* ---------- the weekly board: Monday 00:00 UTC to Monday 00:00 UTC ---------- */
export const board = guard(async (course) => {
  const r = await read('boardNow', BigInt(course)); if (!r) { const week = Math.floor((Date.now() - 4 * DAY) / WEEK); return { week, endsAt: (week + 1) * WEEK + 4 * DAY, rows: [] }; }
  return { week: Number(r[0]), endsAt: Number(r[1]) * 1000, rows: r[2].map((x) => ({ player: x.player, ms: x.ms, digits: String(x.digits).padStart(9, '0') })).filter((x) => good(x.digits)) };
});

/* ---------- check-ins and beacons ---------- */
export const streak = guard(async (address) => { const r = await read('streakOf', address); return r ? { days: Number(r[0]), best: Number(r[1]), total: Number(r[2]), today: r[3] } : { days: 0, best: 0, total: 0, today: false }; });
/* newest first; at in milliseconds */
export const beacons = guard(async (limit = 100) => {
  const r = await read('beacons', ZERO, BigInt(Math.min(200, Math.max(1, Math.round(limit) || 100)))); return (r || []).filter((b) => b.phrase < PHRASES.length && b.word < WORDS.length && Math.abs(b.x) <= 640 && Math.abs(b.z) <= 640).map((b) => ({ author: b.author, x: b.x, z: b.z, phrase: b.phrase, word: b.word, at: Number(b.at) * 1000 }));
});
export const beaconText = (phrase, word) => (PHRASES[phrase] && WORDS[word] ? PHRASES[phrase].replace('{}', WORDS[word]) : '');

/* ---------- Basenames ----------
   An address may claim any name, so a name counts only when the name itself points back to the address. Only plain letters, digits
   and hyphens are shown: other scripts hold look-alikes. */
const REGISTRY = '0xB94704422c2a1E396835A571837Aa5AE53285a95', fn = (name, type, out) => [{ type: 'function', name, stateMutability: 'view', inputs: type, outputs: [{ type: out }] }], NODE = [{ name: 'node', type: 'bytes32' }];
const ENS = { resolver: fn('resolver', NODE, 'address'), addr: fn('addr', NODE, 'address'), name: fn('name', NODE, 'string') }, plainName = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){1,4}base\.eth$/;
const text = (s) => '0x' + [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, '0')).join('');
const nodeOf = (name, keccak256) => name.split('.').reduceRight((n, label) => keccak256(n + keccak256(text(label)).slice(2)), '0x' + '0'.repeat(64));
/* an answer that is missing, refused or malformed is null; trouble on the way to Base is still an error */
async function ens(what, to, node) {
  const { encodeFunctionData, decodeFunctionResult } = await lib(); let data; try { data = await view(to, encodeFunctionData({ abi: ENS[what], functionName: what, args: [node] })); } catch (e) { if (e instanceof NodeError) return null; throw e; }
  if (typeof data !== 'string' || data.length > 2000) return null; try { const v = decodeFunctionResult({ abi: ENS[what], functionName: what, data }); return v && v !== ZERO ? v : null; } catch { return null; }
}
async function forward(name) { const { keccak256 } = await lib(), node = nodeOf(name, keccak256), resolver = await ens('resolver', REGISTRY, node); return resolver && ens('addr', resolver, node); }
const names = new Map();
export function basename(address) {
  const a = String(address).toLowerCase(); if (!/^0x[0-9a-f]{40}$/.test(a)) return Promise.resolve(null);
  if (!names.has(a)) {
    const job = guard(async () => {
      const { keccak256 } = await lib(), node = nodeOf(a.slice(2) + '.80002105.reverse', keccak256), resolver = await ens('resolver', REGISTRY, node); if (!resolver) return null;
      const name = await ens('name', resolver, node); if (!name || !plainName.test(name)) return null; return (await forward(name))?.toLowerCase() === a ? name : null;
    })();
    names.set(a, job); job.catch(() => names.delete(a));
  }
  return names.get(a);
}
/* "0x...", "somebody.base.eth" or just "somebody" to an address, or null */
export const addressOf = guard(async (input) => {
  let s = String(input ?? '').trim(); if (/^0x[0-9a-f]{40}$/i.test(s)) { const right = (await lib()).getAddress(s.toLowerCase()), body = s.slice(2); return body === body.toLowerCase() || body === body.toUpperCase() || right.slice(2) === body ? right : null; }
  s = s.toLowerCase(); if (/^[a-z0-9-]+$/.test(s)) s += '.base.eth'; return plainName.test(s) ? forward(s) : null;
});
export const network = guard(async () => { const [b, g] = await Promise.all([rpc('eth_blockNumber', []), rpc('eth_gasPrice', [])]); return { block: Number(b), gwei: Number(g) / 1e9 }; });

/* ---------- writing ---------- */
const REFUSED = {
  BadBuild: 'That is not a build the contract knows.', BadName: 'The name can only have the letters a to z, digits and _, and at most 24 of them.', AlreadyMinted: 'This exact build is already minted. Change one part and it is a new robot.',
  BadCourse: 'The contract does not know this course.', BadTime: 'The board does not take this time. It has to be one a robot can really drive, and under an hour.', NotFaster: "You already have the same or a better time on this week's board.",
  NotOnBoard: "All twenty times on this week's board are faster than this one.", AlreadyToday: 'You have already checked in today. The next day starts at 00:00 UTC.', BadBeacon: 'A beacon cannot stand there.',
};
const clock = (ms) => { const n = Math.round(ms / 10); /* rounded as on the island */ return `${Math.floor(n / 6000)}:${(n % 6000 / 100).toFixed(2).padStart(5, '0')}`; }, days = (n) => (n === 1 ? '1 day' : n + ' days');
const utc = (ms) => new Date(ms).toLocaleString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' UTC';

/* Every call opens the dialog and gives { hash } once Base has confirmed it ({ hash, pending: true } when that takes over two minutes), or null when it was closed or refused */
export function createChain(dialog, { say = () => {}, onState } = {}) {
  const D = desk(dialog, onState), ON = 'Clonkbot lives on Base';
  /* plan(me) is asked again each time the review opens: { fn, args, intro, facts, title, go, failed, picture, done(receipt) } and may throw a Plain refusal */
  function run(title, failed, plan) {
    return new Promise((resolve) => {
      D.start(() => resolve(null)); const finish = resolve;
      const again = () => (wallet() ? review() : D.pick(review)), other = () => btn('Other wallet', () => D.pick(review)), oops = (id, e) => { if (D.live(id)) D.view(failed, bad(explain(e)), row(btn('Try again', again, true), btn('Other wallet', () => D.pick(review)))); };
      const refuse = (id, text) => { if (D.live(id)) D.view(failed, bad(text), row(btn('Close', D.close, true), other())); };
      const priced = async (w, tx) => { try { return await feeFor(w.provider, tx); } catch (e) { const t = explain(e); throw new Plain(/^Your wallet could not do that/.test(t) ? 'The network could not work out a fee for this. Try again in a moment.' : t); } };

      async function review() {
        const id = D.next(), w = wallet(); D.view(title, spin('Checking the network and the fee'));
        try {
          await onBase(w.provider, ON); if (!D.live(id)) return; if (!(await contractLive())) { if (D.live(id)) await offer(id, w); return; } if (!D.live(id)) return;
          let job; try { job = await plan(w.address); } catch (e) { if (e instanceof Plain && e.final) return refuse(id, e.message); throw e; } if (!D.live(id)) return;
          const { abi, encodeFunctionData, decodeErrorResult } = await lib(), tx = { from: w.address, to: CONTRACT, value: '0x0', data: encodeFunctionData({ abi, functionName: job.fn, args: job.args }) };
          try { await rpc('eth_call', [tx, 'latest']); } catch (e) { let name; if (e instanceof NodeError && e.data) try { name = decodeErrorResult({ abi, data: e.data }).errorName; } catch { /* not ours */ } if (REFUSED[name]) return refuse(id, REFUSED[name]); if (!(e instanceof NodeError)) throw e; }
          const fee = await priced(w, tx); if (!D.live(id)) return; tx.gas = '0x' + (fee.gas * 5n / 4n).toString(16);
          const go = btn(job.go, () => { go.disabled = true; send(job, tx, w); }, true), shot = job.picture && Object.assign(new Image(), { className: 'ws-shot', alt: '', src: job.picture });
          D.view(job.title, p(job.intro), shot, facts([...job.facts, ['Contract', CONTRACT], ['Amount', '0 ETH'], ['Network', 'Base'], ['Network fee', `about ${ethText(fee.cost)} ETH`]]), row(go, other()));
        } catch (e) { oops(id, e); }
      }
      async function send(job, tx, w) {
        const out = await D.send({ tx, w, heading: title, failed, again, what: ON }); if (!out) return; const got = await D.receipt(out, w), { hash, id, url } = out;
        const more = () => el('p', {}, link(url, 'See it on basescan.org')), tell = (head, body, ...x) => (D.live(id) ? D.view(head, p(body), ...x) : say(head, body, url, 'See it on basescan.org'));
        if (!got) { finish({ hash, pending: true }); return tell('Still waiting', 'Base has not confirmed the transaction yet. It can still go through. Follow it at the link.', more()); }
        if (Number(got.status) !== 1) { finish(null); return tell('It did not go through', 'The contract turned the transaction down, most likely because something changed while it was on its way. The network keeps the fee.', more()); }
        const d = job.done(got); finish({ hash }); tell(d.title, d.text, facts([...d.facts, ['Hash', hash]]), more(), row(copyHash(hash), btn('Close', D.close)));
      }

      /* nobody has put the contract on Base yet */
      async function offer(id, w) {
        const { deployer, salt, initcode, address, keccak256 } = await lib(); if (!D.live(id)) return;
        if (address !== CONTRACT || ('0x' + keccak256('0xff' + deployer.slice(2) + salt.slice(2) + keccak256(initcode).slice(2)).slice(-40)) !== CONTRACT.toLowerCase()) throw new Plain('This page is out of date. Reload it and try again.');
        const tx = { from: w.address, to: deployer, value: '0x0', data: salt + initcode.slice(2) }; let fee;
        try { fee = await priced(w, tx); } catch (e) { if (await contractLive().catch(() => false)) return D.live(id) && review(); throw e; } if (!D.live(id)) return; tx.gas = '0x' + (fee.gas * 6n / 5n).toString(16);
        const go = btn('Put it on Base', () => { go.disabled = true; deploy(tx, w); }, true);
        D.view('Put the contract on Base', p('The clonkbot contract is not on Base yet. The first visitor who wants to use it can put it there, once, for everybody. After that you go on with what you were doing.'), p('It has no owner and takes no fee, and putting it there gives you no special rights. This step costs more than the others, because the whole contract is written to the network.'),
          facts([['Network fee', `about ${ethText(fee.cost)} ETH`], ['Contract', CONTRACT], ['Sent through', deployer + ' (the standard CREATE2 deployer)'], ['Data', `${(tx.data.length / 2 - 1).toLocaleString('en-US')} bytes of contract code`], ['Amount', '0 ETH'], ['Network', 'Base']]), row(go, other()));
      }
      async function deploy(tx, w) {
        const id0 = D.next(); D.view('Put the contract on Base', spin('Checking that nobody was faster')); if (await contractLive().catch(() => false)) { if (D.live(id0)) review(); return; } if (!D.live(id0)) return;
        const out = await D.send({ tx, w, heading: 'Put the contract on Base', failed: 'Not on Base yet', again, what: ON }); if (!out) return; const got = await D.receipt(out, w), { hash, id, url } = out;
        const more = () => el('p', {}, link(url, 'See it on basescan.org')), end = (head, body) => { finish(null); D.live(id) ? D.view(head, p(body), more(), row(btn('Close', D.close, true))) : say(head, body, url, 'See it on basescan.org'); };
        if (!got) return end('Still waiting', 'Base has not confirmed the transaction yet. Follow it at the link, then try again here.');
        let live = false; for (let i = 0; i < 12 && !live; i++) { if (i) await wait(1000); live = await contractLive().catch(() => false); } /* a public node can be a block or two behind */
        const mine = Number(got.status) === 1; if (!live) return mine ? end('The contract is on its way', 'Base has confirmed it, but the public node does not show it yet. Try again in a minute.') : end('It did not go through', 'The network turned the transaction down, and it keeps the fee. The contract is not on Base yet.');
        if (!D.live(id)) return end('The contract is on Base', 'It works for everybody from now on. What you were doing has not been sent yet.');
        /* the first thing is done, so closing the dialog from here on means "not sent" again */
        D.start(() => resolve(null)); D.view(mine ? 'The contract is on Base' : 'Somebody was a moment faster', p('The contract works for everybody from now on. What you came for has not been sent yet.'), more(), row(btn('Go on', review, true), btn('Close', D.close)));
      }
      wallet() ? review() : D.pick(review);
    });
  }
  const final = (t) => Object.assign(new Plain(t), { final: true });
  const build = (code) => { const r = decode(code), m = r && /^([a-z0-9_]{1,24})-(\d{9})$/.exec(String(code).trim()); if (!m) throw final('That is not a clonkbot build.'); if (!mintable(r)) throw final('This robot has a frog or retro part. The contract on Base was finished before those parts and cannot be changed, so it does not know them.'); return { name: m[1], digits: m[2] }; };
  return {
    get address() { return wallet()?.address ?? null; }, disconnectLocal: signOut, saveKey, get hosted() { return !!wallet()?.hosted; },
    connect: () => new Promise((resolve) => { if (wallet()) return resolve(wallet().address); D.start(() => resolve(null)); D.pick(() => { D.sent(); resolve(wallet().address); D.close(); }); }),
    mint: (code) => run('Mint this robot', 'Not minted', async (me) => {
      const { name, digits } = build(code), [owner, svg] = await Promise.all([ownerOfBuild(digits), read('picture', BigInt(digits)).catch(() => null)]);
      if (owner) throw final(owner.toLowerCase() === me.toLowerCase() ? 'You already own this exact build. Change one part and it is a new robot.' : `This exact build is already minted and belongs to ${(await basename(owner).catch(() => null)) || short(owner)}. Change one part and it is a new robot.`);
      return { fn: 'mint', args: [name, BigInt(digits)], title: 'Mint this robot', go: 'Mint it', intro: 'This makes the build a token on Base that belongs to you. Each build can be minted once. The contract draws this picture itself, so it stays as long as Base does.', picture: svg && 'data:image/svg+xml,' + encodeURIComponent(svg), facts: [['Build', name + '-' + digits]],
        done: () => ({ title: 'Minted on Base', text: `${name} is yours. You find it in your hangar.`, facts: [['Build', name + '-' + digits], ['Owner', me]] }) };
    }),
    checkIn: () => run('Daily check-in', 'Not checked in', async (me) => {
      const s = await streak(me); if (s.today) throw final(REFUSED.AlreadyToday);
      return { fn: 'checkIn', args: [], title: 'Daily check-in', go: 'Check in', intro: 'One check-in for each UTC day. Miss a day and the streak starts again at 1.', facts: [['Streak now', days(s.days)], ['Best', days(s.best)]],
        done: (got) => { let n = s.days + 1; for (const l of got.logs || []) if (l.address?.toLowerCase() === CONTRACT.toLowerCase() && /^0x[0-9a-f]{128}$/i.test(l.data)) n = Number(BigInt('0x' + l.data.slice(66))); return { title: 'Checked in', text: n > 1 ? `${n} days in a row. The next day starts at 00:00 UTC.` : 'Day one of a new streak. The next day starts at 00:00 UTC.', facts: [['Streak', days(n)], ['Address', me]] }; } };
    }),
    submitRun: ({ course, ms, code }) => run('Put your time on the board', 'Not on the board', async (me) => {
      const { name, digits } = build(code), time = Math.round(ms); if (!COURSE[course]) throw final(REFUSED.BadCourse); if (!(time > 0 && time < 3600000)) throw final(REFUSED.BadTime); const b = await board(course);
      return { fn: 'submitRun', args: [BigInt(course), BigInt(time), BigInt(digits)], title: 'Put your time on the board', go: 'Send my time', intro: "This writes your time on this week's board next to your address. Times are reported by each player's browser, and the contract cannot check them.", facts: [['Course', COURSE[course]], ['Time', clock(time)], ['Robot', name], ['Board ends', utc(b.endsAt)]],
        done: () => ({ title: 'On the board', text: `${clock(time)} on ${COURSE[course]} is on this week's board.`, facts: [['Robot', name], ['Player', me]] }) };
    }),
    placeBeacon: ({ x, z, phrase, word }) => run('Leave a beacon', 'No beacon left', async () => {
      const at = [Math.round(x), Math.round(z)], says = beaconText(phrase, word); if (!says || !at.every((v) => Math.abs(v) <= 640)) throw final(REFUSED.BadBeacon);
      return { fn: 'placeBeacon', args: [...at, phrase, word], title: 'Leave a beacon', go: 'Leave it here', intro: 'Other drivers who switch beacons on see it on the island. Each address has one: a new beacon replaces your last one.', facts: [['It says', says], ['Place', `${Math.abs(at[0])} m ${at[0] < 0 ? 'west' : 'east'}, ${Math.abs(at[1])} m ${at[1] < 0 ? 'north' : 'south'} of the middle`]],
        done: () => ({ title: 'Your beacon is up', text: `It says "${says}".`, facts: [] }) };
    }),
  };
}
