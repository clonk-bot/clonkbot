/* The way to a wallet: Privy's window when it can load, the browser's own wallets when it cannot. Nothing here runs before somebody asks to connect. */
const APP = 'cmy5h761e00pg0ik45k745521'; /* the clonkbot app at Privy; an app ID is public */
/* Privy needs a real address: not a file on a disk, not a page inside a preview frame */
export const possible = () => (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) && globalThis.top === globalThis;
let loading = null, email = true, apps = true;
const late = (job, ms) => Promise.race([job, new Promise((_, no) => setTimeout(() => no(new Error('late')), ms))]);
export function privy() {
  return (loading ||= late((async () => {
    const [m, q] = await Promise.all([import('../vendor/privy/privy.js'), fetch('https://auth.privy.io/api/v1/apps/' + APP, { headers: { 'privy-app-id': APP } })]);
    if (!q.ok) throw new Error('no app'); const c = await q.json(); email = !!c.email_auth; apps = !!c.wallet_auth;
    await m.start({ appId: APP, logo: new URL('../assets/logo-96.svg', import.meta.url).href }); return m;
  })(), 25000).catch((e) => { loading = null; throw e; }));
}
/* which doors are open in Privy's settings: { email, apps } */
export const doors = () => ({ email, apps });
