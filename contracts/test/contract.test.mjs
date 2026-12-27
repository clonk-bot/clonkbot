/* in contracts/: npm test (needs contracts/build.mjs to have run) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startChain, built } from './chain.mjs';
import { draw } from '../art.mjs';
import { KEYS, PARTS, PRESETS, encode, HEX } from '../../site/js/robot.js';

const DAY = 86400, WEEK = 7 * DAY, MONDAY = 1798416000; /* 28 December 2026, 00:00 UTC */
const LIMITS = KEYS.map((k) => PARTS[k].length), nine = (d) => String(d).padStart(9, '0');
const refuses = (p, name) => assert.rejects(p, (e) => { assert.ok(String(e).includes(name), `${name} expected, got ${String(e).slice(0, 300)}`); return true; });
let c; const gas = {};
test.before(async () => { assert.equal(new Date(MONDAY * 1000).toUTCString(), 'Mon, 28 Dec 2026 00:00:00 GMT'); c = await startChain({ time: MONDAY - 3 * DAY }); });
test.after(() => { c.stop(); console.log('gas', gas); });

test('the first visitor puts it at the known address, the second changes nothing', async () => {
  assert.equal(await c.reader.getCode({ address: built.address }), undefined);
  const r = await c.deploy(5); assert.equal(r.status, 'success'); gas.deploy = r.gasUsed;
  const code = await c.reader.getCode({ address: built.address }); assert.ok(code.length / 2 - 1 <= 24576 && code.length > 1000);
  const again = await c.deploy(6); assert.equal(again.status, 'reverted'); assert.equal(await c.reader.getCode({ address: built.address }), code);
  assert.equal(await c.read('name'), 'clonkbot'); assert.equal(await c.read('symbol'), 'CLONK');
});

test('it takes no ETH', async () => {
  await assert.rejects(c.wallet(0).sendTransaction({ to: built.address, value: 1n }));
  assert.ok(built.abi.every((f) => f.stateMutability !== 'payable'));
  assert.ok(!built.abi.some((f) => f.type === 'function' && /owner$|admin|pause|withdraw|upgrade|initialize/i.test(f.name || '')));
});

test('every digit is held to its own number of parts', async () => {
  const top = LIMITS.map((n) => n - 1).join('');
  for (let i = 0; i < 9; i++) for (let v = 0; v < 10; v++) {
    const d = [...'000000000']; d[i] = v; const p = c.read('picture', BigInt(d.join('')));
    if (v < LIMITS[i]) assert.match(await p, /^<svg[^]*<\/svg>$/); else await refuses(p, 'BadBuild');
  }
  assert.match(await c.read('picture', BigInt(top)), /^<svg/);
  for (const bad of [10n ** 9n, 10n ** 9n + 1n, 2n ** 255n, 2n ** 256n - 1n]) { await refuses(c.read('picture', bad), 'BadBuild'); await refuses(c.send(0, 'mint', 'bolt', bad), 'BadBuild'); }
});

test('names: a to z, 0 to 9 and _, 1 to 24 characters', async () => {
  for (const bad of ['', 'Bolt', 'bo lt', 'bolt-1', 'a'.repeat(25), 'b\u00f6lt', '\u{1f916}', 'x"', '<b>', 'x\0', '\u202ebolt', 'a'.repeat(50000)]) await refuses(c.send(0, 'mint', bad, 0n), 'BadName');
  /* bytes that are no UTF-8 at all, sent raw */
  const { encodeFunctionData } = await import('viem'); const good = encodeFunctionData({ abi: built.abi, functionName: 'mint', args: ['aaaa', 0n] });
  await assert.rejects(c.reader.call({ to: built.address, data: good.replace('61616161', 'c328ff80'), account: c.people[0] }));
  await assert.rejects(c.reader.call({ to: built.address, data: good.slice(0, -64), account: c.people[0] }), 'cut off calldata');
});

test('mint once, see it, pass it on', async () => {
  gas.mint = (await c.send(1, 'mint', 'bolt', 100000n)).gasUsed; await refuses(c.send(2, 'mint', 'other', 100000n), 'AlreadyMinted'); await refuses(c.send(1, 'mint', 'bolt', 100000n), 'AlreadyMinted');
  const [owner, r] = await c.read('robot', 100000n); assert.equal(owner, c.people[1].address); assert.equal(r.name, 'bolt'); assert.equal(r.maker, c.people[1].address); assert.ok(r.mintedAt > 1_700_000_000n);
  const [none, blank] = await c.read('robot', 7n); assert.equal(BigInt(none), 0n); assert.equal(blank.name, '');
  const [bad] = await c.read('robot', 2n ** 256n - 1n); assert.equal(BigInt(bad), 0n);
  await c.send(1, 'mint', '_', 1n); await c.send(1, 'mint', 'z'.repeat(24), 2n); await c.send(1, 'mint', '0a_9', 3n);
  let [page, total] = await c.read('robotsOf', c.people[1].address, 0n, 100n); assert.equal(total, 4n); assert.deepEqual(page.map((x) => x.digits), [3n, 2n, 1n, 100000n]); assert.deepEqual(page.map((x) => x.name), ['0a_9', 'z'.repeat(24), '_', 'bolt']);
  gas.transfer = (await c.send(1, 'transferFrom', c.people[1].address, c.people[2].address, 100000n)).gasUsed;
  [page, total] = await c.read('robotsOf', c.people[2].address, 0n, 10n); assert.equal(total, 1n); assert.equal(page[0].maker, c.people[1].address); assert.equal(page[0].name, 'bolt');
  [page, total] = await c.read('robotsOf', c.people[1].address, 0n, 10n); assert.equal(total, 3n); assert.deepEqual(new Set(page.map((x) => x.digits)), new Set([1n, 2n, 3n]));
  assert.equal(await c.read('ownerOf', 100000n), c.people[2].address); await refuses(c.send(1, 'transferFrom', c.people[2].address, c.people[1].address, 100000n), 'ERC721InsufficientApproval');
  await refuses(c.send(2, 'safeTransferFrom', c.people[2].address, built.address, 100000n), 'ERC721InvalidReceiver');
  await refuses(c.send(2, 'mint', 'again', 100000n), 'AlreadyMinted'); await refuses(c.read('robotsOf', '0x0000000000000000000000000000000000000000', 0n, 5n), 'ERC721InvalidOwner');
  assert.equal(await c.read('totalSupply'), 4n); for (const i of ['0x80ac58cd', '0x780e9d63', '0x5b5e139f', '0x01ffc9a7']) assert.equal(await c.read('supportsInterface', i), true);
});

test('robotsOf pages through 130', async () => {
  const ids = []; for (let i = 0; ids.length < 130; i++) { const d = nine(i); if ([...d].every((v, k) => +v < LIMITS[k]) && i > 3) ids.push(BigInt(i)); }
  for (const id of ids) await c.wallet(3).writeContract({ address: built.address, abi: built.abi, functionName: 'mint', args: ['r' + id, id] }); await c.raw('evm_mine');
  const me = c.people[3].address, get = async (o, l) => (await c.read('robotsOf', me, o, l))[0].map((x) => x.digits), all = [...ids].reverse();
  assert.equal(await c.read('balanceOf', me), 130n); assert.deepEqual(await get(0n, 100n), all.slice(0, 100)); assert.deepEqual(await get(100n, 100n), all.slice(100)); assert.deepEqual(await get(125n, 3n), all.slice(125, 128));
  assert.deepEqual(await get(130n, 5n), []); assert.deepEqual(await get(2n ** 256n - 1n, 5n), []); assert.equal((await get(0n, 2n ** 256n - 1n)).length, 100); assert.deepEqual(await get(0n, 0n), []);
  gas.read100 = await c.reader.estimateContractGas({ address: built.address, abi: built.abi, functionName: 'robotsOf', args: [me, 0n, 100n] });
});

test('the picture and the token text, for the twelve starters and 60 more', async () => {
  let s = 12345; const next = (n) => (s = (s * 1103515245 + 12345) % 2147483648) % n;
  const list = [...PRESETS.map((p) => encode(p).slice(-9)), ...Array.from({ length: 60 }, () => LIMITS.map(next).join('')), LIMITS.map((n) => n - 1).join('')];
  let longest = 0; for (const d of list) { const svg = await c.read('picture', BigInt(d)); assert.equal(svg, draw(d), d); longest = Math.max(longest, svg.length); assert.ok(!/[^\x20-\x7e]/.test(svg)); }
  await c.send(4, 'mint', 'ember_fox', 221042270n); const uri = await c.read('tokenURI', 221042270n), j = JSON.parse(Buffer.from(uri.split('data:application/json;base64,')[1], 'base64').toString('utf8'));
  assert.equal(j.name, 'ember_fox-221042270'); assert.equal(Buffer.from(j.image.split('data:image/svg+xml;base64,')[1], 'base64').toString(), draw('221042270'));
  assert.deepEqual(j.attributes.slice(0, 9).map((a) => a.value.toLowerCase()), ['visor', 'capsule', 'legs', 'claw', 'horns', 'angry', 'red', 'black', 'amber']); assert.equal(j.attributes.length, 10); assert.ok(j.attributes[9].value > 1_700_000_000);
  assert.ok(draw('221042270').includes(HEX.PAINT.red)); await refuses(c.read('tokenURI', 5n * 10n ** 8n), 'ERC721NonexistentToken');
  gas.tokenURI = await c.reader.estimateContractGas({ address: built.address, abi: built.abi, functionName: 'tokenURI', args: [221042270n] }); assert.ok(gas.tokenURI < 5_000_000n); console.log('longest picture', longest);
});

test('the board: 30 players, order, ties, better times only, a new week', async () => {
  await c.at(MONDAY + 60); const bolt = 100000n, rows = async (k = 0n) => (await c.read('boardNow', k))[2].map((r) => [c.people.findIndex((p) => p.address === r.player), r.ms]);
  for (const [k, low] of [[0n, 80000n], [1n, 22000n], [2n, 18000n]]) { await refuses(c.send(0, 'submitRun', k, low - 1n, bolt), 'BadTime'); await refuses(c.send(0, 'submitRun', k, 3600000n, bolt), 'BadTime'); }
  await refuses(c.send(0, 'submitRun', 3n, 90000n, bolt), 'BadCourse'); await refuses(c.send(0, 'submitRun', 0n, 2n ** 32n + 90000n, bolt), 'BadTime'); await refuses(c.send(0, 'submitRun', 0n, 90000n, 900000000n), 'BadBuild'); await refuses(c.send(0, 'submitRun', 0n, 90000n, 2n ** 32n + bolt), 'BadBuild');
  /* the same rules in plain JavaScript, compared after every step */
  let model = [], s = 77; const next = (n) => (s = (s * 1103515245 + 12345) % 2147483648) % n;
  const submit = async (who, ms) => {
    const old = model.find((r) => r[0] === who); let want = null;
    if (old && ms >= old[1]) want = 'NotFaster'; else { const rest = model.filter((r) => r !== old), at = rest.findIndex((r) => ms < r[1]), i = at < 0 ? rest.length : at; if (i >= 20) want = 'NotOnBoard'; else { rest.splice(i, 0, [who, ms]); model = rest.slice(0, 20); } }
    if (want) await refuses(c.send(who, 'submitRun', 0n, BigInt(ms), bolt), want); else { const r = await c.send(who, 'submitRun', 0n, BigInt(ms), bolt); gas.run = gas.run > r.gasUsed ? gas.run : r.gasUsed; }
    assert.deepEqual(await rows(), model);
  };
  for (let i = 0; i < 30; i++) await submit(i, 90000 + next(12) * 1000); /* many ties on purpose */
  for (let i = 0; i < 90; i++) await submit(next(30), 81000 + next(20) * 700);
  await submit(model[19][0], model[0][1] - 1); /* last to first */ await submit(model[0][0], model[0][1] - 1); /* first stays first */
  assert.equal(new Set(model.map((r) => r[0])).size, 20); assert.deepEqual(await rows(1n), []); await c.send(9, 'submitRun', 1n, 22000n, bolt); assert.deepEqual(await rows(1n), [[9, 22000]]);
  const [week, ends] = await c.read('boardNow', 0n); assert.equal(ends, BigInt(MONDAY + WEEK));
  await c.at(MONDAY + WEEK - 1); assert.equal((await c.read('boardNow', 0n))[0], week);
  await c.at(MONDAY + WEEK); const [w2, e2, r2] = await c.read('boardNow', 0n); assert.equal(w2, week + 1n); assert.equal(e2, BigInt(MONDAY + 2 * WEEK)); assert.deepEqual(r2, []);
  await c.send(model[0][0], 'submitRun', 0n, 99000n, bolt); assert.deepEqual(await rows(), [[model[0][0], 99000]]); assert.equal((await c.read('board', 0n, week)).length, 20);
  assert.deepEqual(await c.read('board', 99n, 2n ** 255n), []);
});

test('streaks turn over at midnight UTC', async () => {
  const me = c.people[7].address, now = async () => (await c.read('streakOf', me)).map(Number), D = MONDAY + 3 * WEEK;
  assert.deepEqual(await now(), [0, 0, 0, 0]);
  await c.at(D + DAY - 60); gas.checkIn = (await c.send(7, 'checkIn')).gasUsed; assert.deepEqual(await now(), [1, 1, 1, 1]); await refuses(c.send(7, 'checkIn'), 'AlreadyToday');
  await c.at(D + DAY - 20); await refuses(c.send(7, 'checkIn'), 'AlreadyToday');
  await c.at(D + DAY + 1); assert.deepEqual(await now(), [1, 1, 1, 0]); await c.send(7, 'checkIn'); assert.deepEqual(await now(), [2, 2, 2, 1]);
  await c.at(D + 3 * DAY - 30); assert.deepEqual(await now(), [2, 2, 2, 0]); await c.send(7, 'checkIn'); assert.deepEqual(await now(), [3, 3, 3, 1]);
  await c.at(D + 4 * DAY - 1); assert.deepEqual(await now(), [3, 3, 3, 0]); await c.at(D + 4 * DAY); assert.deepEqual(await now(), [0, 3, 3, 0]);
  await c.send(7, 'checkIn'); assert.deepEqual(await now(), [1, 3, 4, 1]);
});

test('beacons: one each, newest first, in pages', async () => {
  const B = async (a = '0x0000000000000000000000000000000000000000', n = 200n) => (await c.read('beacons', a, n)).map((b) => c.people.findIndex((p) => p.address === b.author));
  assert.deepEqual(await B(), []);
  for (const bad of [[641, 0, 0, 0], [-641, 0, 0, 0], [0, 641, 0, 0], [0, -641, 0, 0], [0, 0, 12, 0], [0, 0, 0, 24], [0, 0, 255, 255]]) await refuses(c.send(0, 'placeBeacon', ...bad), 'BadBeacon');
  let model = []; const put = async (who, ...a) => { const r = await c.send(who, 'placeBeacon', ...a); gas.beacon = r.gasUsed; model = [who, ...model.filter((x) => x !== who)]; assert.deepEqual(await B(), model); assert.equal(await c.read('beaconCount'), BigInt(model.length)); };
  await put(0, 5, -7, 1, 2); await put(0, 6, -8, 11, 23); await put(1, -640, 640, 0, 0); await put(0, 1, 1, 0, 0); await put(2, 2, 2, 2, 2); await put(1, 3, 3, 3, 3); await put(1, 4, 4, 4, 4); await put(0, 9, 9, 9, 9);
  for (let i = 3; i < 25; i++) await put(i, i, -i, i % 12, i % 24); for (const i of [3, 24, 10, 0, 10, 2]) await put(i, 0, 0, 0, 0);
  const got = [], pages = []; let last; for (;;) { const p = await B(last && c.people[last].address, 7n); if (!p.length) break; pages.push(p.length); got.push(...p); last = p.at(-1); } assert.deepEqual(got, model); assert.deepEqual(pages, [7, 7, 7, 4]);
  assert.deepEqual(await B(c.people[39].address), [], 'a cursor without a beacon ends the list'); assert.deepEqual(await B(undefined, 0n), []); assert.equal((await B(undefined, 2n ** 256n - 1n)).length, 25);
  const first = (await c.read('beacons', '0x0000000000000000000000000000000000000000', 1n))[0]; assert.equal(first.author, c.people[2].address); assert.ok(first.at > MONDAY);
});
