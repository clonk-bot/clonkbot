/* Privy's connect window for pages that do not use React themselves. wallet/build.mjs packs this into site/vendor/privy/.
   The site loads it only after somebody presses a connect button; site/js/connect.js is the one that asks for it. */
import { createElement as h, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { PrivyProvider, usePrivy, useWallets, useConnectWallet, useConnectOrCreateWallet, useModalStatus, useExportWallet } from '@privy-io/react-auth';
import { base } from 'viem/chains';

const now = {}; let waiting = null, wake; const ready = new Promise((r) => (wake = r));
const settle = (wallet) => { const w = waiting; waiting = null; w?.(wallet); };

/* The page's own dialogs sit in the browser's top layer, where nothing else can cover them. So Privy's window gets a dialog of its own. */
const stage = Object.assign(document.createElement('dialog'), { id: 'privy-stage' }), root = Object.assign(document.createElement('div'), { id: 'headlessui-portal-root' });
stage.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:none;overflow:visible';
stage.setAttribute('aria-label', 'Connect a wallet'); stage.addEventListener('cancel', (e) => e.preventDefault()); stage.append(root);
const raise = () => { if (!root.isConnected) stage.append(root); if (!stage.open) stage.showModal(); };

function Bridge() {
  const privy = usePrivy(), { wallets, ready: known } = useWallets(), { isOpen } = useModalStatus(), { exportWallet } = useExportWallet();
  const on = { onSuccess: ({ wallet }) => settle(wallet), onError: (e) => { if (e === 'exited_auth_flow' || e === 'generic_connect_wallet_error' && !now.isOpen) settle(null); } };
  const { connectWallet } = useConnectWallet(on), { connectOrCreateWallet } = useConnectOrCreateWallet(on);
  Object.assign(now, { privy, wallets, connectWallet, connectOrCreateWallet, exportWallet, isOpen });
  useEffect(() => { if (privy.ready && known) wake(); }, [privy.ready, known]);
  useEffect(() => {
    if (isOpen) { raise(); return; } if (stage.open) stage.close(); if (!root.isConnected) stage.append(root);
    if (waiting?.seen) { const w = waiting, t = setTimeout(() => { if (waiting === w) settle(null); }, 1200); return () => clearTimeout(t); } /* closed without a word */
  }, [isOpen]);
  useEffect(() => { if (isOpen && waiting) waiting.seen = true; });
  return null;
}

export async function start({ appId, logo }) {
  const box = document.createElement('div'); document.body.append(stage, box);
  createRoot(box).render(h(PrivyProvider, { appId, config: {
    appearance: { theme: 'light', accentColor: '#171512', logo, landingHeader: 'Connect to clonkbot', walletChainType: 'ethereum-only', walletList: ['detected_ethereum_wallets', 'base_account', 'metamask', 'rainbow', 'wallet_connect'] },
    defaultChain: base, supportedChains: [base],
    embeddedWallets: { ethereum: { createOnLogin: 'users-without-wallets' }, showWalletUIs: false }, /* the page's own review names the fee and the contract, and asks */
  } }, h(Bridge)));
  await ready;
}
const mine = (w) => /^privy/.test(w.walletClientType);
const plain = async (w) => ({ name: mine(w) ? 'Email wallet' : String(w.meta?.name || 'Wallet').slice(0, 40), icon: '', address: w.address, provider: await w.getEthereumProvider(), hosted: mine(w), leave: () => { try { w.disconnect(); } catch { /* not every wallet can */ } } });
/* a wallet from an earlier visit, or null */
export const known = async () => { const w = now.wallets.find((x) => x.linked || mine(x)) || now.wallets[0]; return w ? plain(w) : null; };
/* opens the window; the wallet somebody chose, or null when they closed it. how: 'wallet' for apps and extensions only */
export const connect = (how) => new Promise((yes) => { settle(null); waiting = Object.assign((w) => yes(w ? plain(w) : null), { seen: false }); raise(); const mineNow = waiting; setTimeout(() => { if (waiting === mineNow && !mineNow.seen && !now.isOpen) { stage.close(); settle(null); } }, 8000); how === 'wallet' || now.privy.authenticated ? now.connectWallet() : now.connectOrCreateWallet(); });
export const signOut = async () => { if (now.privy.authenticated) await now.privy.logout(); };
export const saveKey = (address) => now.exportWallet({ address });
