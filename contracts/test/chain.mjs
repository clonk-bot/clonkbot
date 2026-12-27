/* a throwaway local chain that looks like Base to the site: chain id 8453, with the CREATE2 deployer's code in place */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { createRequire } from 'node:module';
import { createPublicClient, createWalletClient, http } from 'viem';
import { mnemonicToAccount } from 'viem/accounts';
import { base } from 'viem/chains';
const require = createRequire(import.meta.url), here = import.meta.dirname;
export const built = JSON.parse(fs.readFileSync(path.join(here, '../../site/js/chain-contract.json'), 'utf8'));
/* read from Base on 24 December 2026 */
export const DEPLOYER_CODE = '0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3';
const freePort = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });

export async function startChain({ time } = {}) {
  const port = await freePort(), url = `http://127.0.0.1:${port}`, bin = require.resolve('@foundry-rs/anvil-linux-amd64/bin/anvil', { paths: [path.dirname(require.resolve('@foundry-rs/anvil/package.json')), here] });
  const child = spawn(bin, ['--port', String(port), '--chain-id', '8453', '--accounts', '40', '--silent', ...(time ? ['--timestamp', String(time)] : [])], { stdio: 'ignore' });
  const transport = http(url, { retryCount: 0 }), reader = createPublicClient({ chain: base, transport, pollingInterval: 20, cacheTime: 0 });
  for (let i = 0; ; i++) { try { await reader.getChainId(); break; } catch (e) { if (i > 100) throw e; await new Promise((r) => setTimeout(r, 100)); } }
  const raw = (method, ...params) => reader.request({ method, params });
  await raw('anvil_setCode', built.deployer, DEPLOYER_CODE);
  const people = Array.from({ length: 40 }, (_, i) => mnemonicToAccount('test test test test test test test test test test test junk', { addressIndex: i }));
  const wallet = (i) => createWalletClient({ account: people[i], chain: base, transport });
  const contract = { address: built.address, abi: built.abi };
  /* simulate first, so a refusal comes back with its name */
  const send = async (i, functionName, ...args) => { const { request } = await reader.simulateContract({ ...contract, functionName, args, account: people[i] }); const r = await reader.waitForTransactionReceipt({ hash: await wallet(i).writeContract({ ...request, gas: undefined }) }); if (r.status !== 'success') throw new Error(functionName + ' reverted'); return r; };
  const read = (functionName, ...args) => reader.readContract({ ...contract, functionName, args });
  const deploy = async (i = 0) => reader.waitForTransactionReceipt({ hash: await wallet(i).sendTransaction({ to: built.deployer, data: built.salt + built.initcode.slice(2), gas: 12_000_000n }) });
  const at = async (seconds) => { await raw('evm_setNextBlockTimestamp', '0x' + BigInt(seconds).toString(16)); await raw('evm_mine'); };
  return { url, reader, raw, people, wallet, send, read, deploy, at, stop: () => child.kill() };
}
