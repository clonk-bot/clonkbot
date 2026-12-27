/* node contracts/build.mjs (after npm install in contracts/)
   1. packs art.mjs into PortraitData.sol
   2. compiles Clonkbot.sol with pinned settings and works out the address it gets from the CREATE2 deployer
   3. writes site/js/chain-contract.json, the address in site/js/chain.js, and standard-input.json (what a block explorer asks for to verify the source)
   4. bundles the few pieces of viem the site uses into site/vendor/viem.min.js
   The same sources always give the same address. Any change to the contract or the art gives a new one. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { getContractAddress, keccak256, toHex } from 'viem';
import { CHUNKS, COLOURS, LAYOUT, SHIFT, VAR } from './art.mjs';
import { KEYS, PARTS } from '../site/js/robot.js';
const require = createRequire(import.meta.url), here = import.meta.dirname, site = path.join(here, '..', 'site');
export const DEPLOYER = '0x4e59b44847b379578588920cA78FbF26c0B4956C', SALT = keccak256(toHex('clonkbot:1'));

/* ---------- the art: the most common pair of bytes becomes one unused byte value, again and again.
   Values below FROM are colours. They stay in the text, because the contract reads the dictionary before it knows them. ---------- */
const FROM = 0x10, bytes = (s) => [...s].map((c) => c.charCodeAt(0)), literal = new Set(bytes(CHUNKS.join('')));
if (Math.max(...literal) > 126) throw new Error('art must be plain ASCII');
let packed = CHUNKS.map(bytes); const dict = [];
for (let code = FROM; code < 256; code++) {
  if (literal.has(code)) continue;
  const seen = new Map(); for (const q of packed) for (let i = 0; i + 1 < q.length; i++) { if (q[i] < FROM || q[i + 1] < FROM) continue; const k = q[i] * 256 + q[i + 1]; seen.set(k, (seen.get(k) || 0) + 1); }
  let best = 0, pair = 0; for (const [k, v] of seen) if (v > best || (v === best && k < pair)) { best = v; pair = k; }
  if (best < 4) break; const a = pair >> 8, b = pair & 255; dict.push(a, b);
  packed = packed.map((q) => { const o = []; for (let i = 0; i < q.length; i++) if (q[i] === a && q[i + 1] === b) { o.push(code); i++; } else o.push(q[i]); return o; });
}

const long = [], span = (b) => (b < FROM ? 7 : literal.has(b) ? 1 : long[b]); { let k = 0; for (let code = FROM; k < dict.length; code++) if (!literal.has(code)) { long[code] = span(dict[k]) + span(dict[k + 1]); k += 2; } }
const size = packed.map((q) => q.reduce((n, b) => n + span(b), 0)), top = (at, n) => Math.max(...size.slice(at, at + n)), L = LAYOUT;
const MAX = size[L.scene] + top(L.back, 7) + top(L.drive, 4) + top(L.body, 3) + top(L.head, 5) + top(L.brow, 5) + size[L.faceA] + size[L.faceB] + size[L.faceC] + 2 * top(L.face, 5) + top(L.front, 7) + size[L.armA] + size[L.armB] + 2 * top(L.end, 4) + size[L.close];
const hex = (a) => 'hex"' + Buffer.from(a).toString('hex') + '"', words = (list) => list.map((s) => { if (s.length > 8) throw new Error(s); return s.padEnd(8); }).join('');
const u16 = (list) => list.flatMap((v) => [v >> 8, v & 255]); let sum = 0; const ends = packed.map((q) => (sum += q.length));
const cap = (s) => s[0].toUpperCase() + s.slice(1), three = (v) => { if (!/^\d{3}$/.test(v)) throw new Error(v); return String(v); };
if (JSON.stringify(VAR) !== JSON.stringify({ tint: '\x01', p1: '\x02', p2: '\x03', p3: '\x04', a1: '\x05', a2: '\x06', a3: '\x07', glow: '\x08', left: '\x0b', right: '\x0c' })) throw new Error('Portrait.sol reads these places by number');
let bits = 0n; for (const b of literal) bits |= 1n << BigInt(b);
const constant = (type, name, value) => `    ${type} internal constant ${name} = ${value};`, num = (n, v) => constant('uint256', n, v), raw = (n, v) => constant('bytes', n, v);
fs.writeFileSync(path.join(here, 'PortraitData.sol'), [
  '// SPDX-License-Identifier: MIT', 'pragma solidity 0.8.28;', '', '/// @notice Written by build.mjs from art.mjs. Do not edit.', 'library PortraitData {',
  raw('LIMITS', hex(KEYS.map((k) => PARTS[k].length))), raw('SLOTS', `"${words(KEYS.map((k) => (k === 'addon' ? 'Add-on' : cap(k))))}"`), raw('PARTS', `"${words(KEYS.flatMap((k) => PARTS[k].map(cap)))}"`),
  raw('COLOURS', `"${[...COLOURS.tint, ...COLOURS.paint.flat(), ...COLOURS.accent.flat(), ...COLOURS.glow].join('')}"`), raw('SHOULDERS', `"${SHIFT.map((s) => three(203 - s) + three(397 + s)).join('')}"`),
  ...Object.entries({ SCENE: L.scene, BACK: L.back, DRIVE: L.drive, BODY: L.body, HEAD: L.head, FACE: L.face, BROW: L.brow, FACE_A: L.faceA, FACE_B: L.faceB, FACE_C: L.faceC, FRONT: L.front, ARM_A: L.armA, ARM_B: L.armB, CLOSE: L.close, END: L.end, MAX_SVG: MAX, DICT_FROM: FROM, DICT_TEXT: long.reduce((a, b) => a + (b || 0), 0) }).map(([k, v]) => num(k, v)),
  num('LITERALS', '0x' + bits.toString(16)), raw('ENDS', hex(u16(ends))), raw('DICT', hex(dict)), raw('DATA', hex(packed.flat())), '}', '',
].join('\n'));

/* ---------- compile ---------- */
const sources = {}, read = (name) => fs.readFileSync(name.startsWith('@') ? path.join(here, 'node_modules', name) : path.join(here, name), 'utf8');
const gather = (name) => { if (sources[name]) return; const content = read(name); sources[name] = { content }; for (const m of content.matchAll(/^\s*import\s[^;]*?["']([^"']+)["'];/gm)) gather(m[1].startsWith('.') ? path.posix.normalize(path.posix.join(path.posix.dirname(name), m[1])) : m[1]); };
gather('Clonkbot.sol');
/* bytecodeHash none: the address depends on what the code does, not on comments or file names */
const input = { language: 'Solidity', sources: Object.fromEntries(Object.entries(sources).sort(([a], [b]) => (a < b ? -1 : 1))), settings: { evmVersion: 'cancun', viaIR: true, optimizer: { enabled: true, runs: 1 }, metadata: { bytecodeHash: 'none', appendCBOR: false }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } } } };
const out = JSON.parse(require('solc').compile(JSON.stringify(input))), wrong = (out.errors || []).filter((e) => !(e.severity === 'info'));
if (wrong.length) { console.error(wrong.map((e) => e.formattedMessage).join('\n')); if (wrong.some((e) => e.severity === 'error')) process.exit(1); }
const c = out.contracts['Clonkbot.sol'].Clonkbot, initcode = '0x' + c.evm.bytecode.object, room = c.evm.deployedBytecode.object.length / 2;
if (room > 24576) throw new Error(`the contract is ${room} bytes, 24,576 is the limit`);
const address = getContractAddress({ opcode: 'CREATE2', from: DEPLOYER, salt: SALT, bytecode: initcode });
fs.writeFileSync(path.join(here, 'standard-input.json'), JSON.stringify(input));
fs.writeFileSync(path.join(site, 'js', 'chain-contract.json'), JSON.stringify({ address, deployer: DEPLOYER, salt: SALT, abi: c.abi, initcode }));
const js = path.join(site, 'js', 'chain.js'); if (fs.existsSync(js)) fs.writeFileSync(js, fs.readFileSync(js, 'utf8').replace(/(export const CONTRACT = ')[^']*'/, `$1${address}'`));

/* ---------- viem, only what the site calls ---------- */
const { build } = require('esbuild'), vendor = path.join(site, 'vendor'); fs.mkdirSync(vendor, { recursive: true });
const version = JSON.parse(read('node_modules/viem/package.json')).version;
await build({ stdin: { contents: "export { encodeFunctionData, decodeFunctionResult, decodeErrorResult, getAddress, keccak256 } from 'viem/utils';", resolveDir: here }, bundle: true, format: 'esm', minify: true, target: 'es2020', legalComments: 'none', outfile: path.join(vendor, 'viem.min.js'), banner: { js: `/* pieces of viem ${version} (MIT) and @noble/hashes (MIT), see viem-LICENSE.txt */` } });
const licence = (dir) => ['LICENSE', 'LICENSE.md'].map((f) => path.join(dir, f)).filter(fs.existsSync).map((f) => fs.readFileSync(f, 'utf8'))[0];
const mit = [['viem', path.join(here, 'node_modules/viem')], ['@noble/hashes', path.join(here, 'node_modules/@noble/hashes')], ['abitype', path.join(here, 'node_modules/abitype')]].map(([n, d]) => [n, licence(d)]);
fs.writeFileSync(path.join(vendor, 'viem-LICENSE.txt'), mit.filter(([, t]) => t).map(([n, t]) => `${n}\n\n${t.trim()}\n`).join('\n----------\n\n'));
console.log({ address, runtime: room, initcode: initcode.length / 2 - 1, art: packed.flat().length + dict.length, longestSvg: MAX, viem: fs.statSync(path.join(vendor, 'viem.min.js')).size, licences: mit.map(([n, t]) => n + (t ? '' : ' MISSING')) });
