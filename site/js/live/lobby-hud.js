/* What a player sees of the others while driving: the place, the small standings, phrases, and who is here. */
import { el, icon, nth, speaker } from './lobby.js';
import { clock } from '../open/play-data.js';

export function createHud({ root, lobby, phrases, wave, voice }) {
  const rank = root.querySelector('.lh-rank'), big = rank.querySelector('b'), of = rank.querySelector('span'), list = rank.querySelector('ol'), acts = root.querySelector('.lh-acts'), note = root.querySelector('.lh-note'), pick = root.querySelector('.lh-pick'), chat = root.querySelector('.lh-chat'), people = root.querySelector('.lh-people');
  const say = speaker(() => voice); let mode = '', at = new Map(), fin = new Map(), score = {}, rows = [], told = 0, toldAt = 0, mine = null, firstFin = 0, drawn = '', lostAt = 0, text = '', hint = '', hintT = 0, on = false;
  const S = () => lobby.state, room = () => S().room, players = () => room()?.players || [];

  /* order by finish, then by the last gate passed and when; the game knows better, from where everybody is */
  function order() {
    const ps = players(), k = (p) => (mode === 'gears' ? -(score[p.id] || 0) * 1e9 : fin.has(p.id) ? fin.get(p.id).place - 1e12 : at.has(p.id) ? -at.get(p.id).i * 1e8 + at.get(p.id).ms : 0), all = ps.filter((p) => p.in !== false && (mode === 'gears' || p.on !== false || at.has(p.id))).sort((a, b) => k(a) - k(b));
    if (mode === 'race' && rows.length && !all.some((p) => fin.has(p.id) && !rows.includes(p.id))) { const w = (p) => { const i = rows.indexOf(p.id); return i < 0 ? 99 : i; }; all.sort((a, b) => w(a) - w(b)); } return all;
  }
  function draw() {
    if (!on) return; const me = room()?.you, all = mode === 'drive' ? [] : order(), i = all.findIndex((p) => p.id === me), n = all.length; rank.hidden = mode === 'drive' || n < 1;
    let my = i + 1; if (mode === 'gears') { my = 1 + all.filter((p) => (score[p.id] || 0) > (score[me] || 0)).length; } if (fin.has(me)) my = fin.get(me).place;
    const show = i < 0 ? all.slice(0, 4) : n <= 4 || i < 4 ? all.slice(0, 4) : [...all.slice(0, 3), all[i]], sig = JSON.stringify([mode, my, n, show.map((p) => [p.id, p.name, score[p.id], fin.has(p.id)]), players().length, me]); if (sig === drawn) return; drawn = sig;
    if (mode === 'gears') { big.textContent = score[me] || 0; of.textContent = (score[me] || 0) === 1 ? 'gear' : 'gears'; } else { big.textContent = nth(my); of.textContent = `of ${n}`; }
    list.replaceChildren(...show.map((p) => el('li', { className: p.id === me ? 'is-me' : '' }, el('i', { textContent: mode === 'gears' ? score[p.id] || 0 : all.indexOf(p) + 1 }), el('span', {}, p.id === me ? 'You' : String(p.name || 'Player'), p.bot ? el('small', { textContent: 'Computer' }) : null), fin.has(p.id) ? icon('w-flag') : null)));
    people.querySelector('b').textContent = players().length; people.setAttribute('aria-label', `Players, ${players().length} in the room`);
    if (on && my && my !== told && !fin.has(me) && performance.now() - toldAt > 9000 && !document.hidden) { told = my; toldAt = performance.now(); say(`${nth(my)} of ${n}.`); }
  }
  function bar() {
    if (!on) return; const live = lobby.live, me = room()?.you; let t = '', cls = '';
    if (S().link !== 'lost') lostAt = 0; if (S().link === 'lost') { lostAt ||= performance.now(); t = performance.now() - lostAt < 13000 ? 'Connection lost. Your place is kept for 20 seconds.' : mode === 'race' ? 'Still no connection. This race may go on without you.' : 'Still no connection. Your place may be gone.'; cls = 'bad'; }
    else if (mode === 'race' && mine) { const wait = players().filter((p) => p.in !== false && !fin.has(p.id) && p.on !== false).length, left = firstFin ? Math.min(60, Math.max(0, Math.ceil((firstFin + 60000 - (live?.now?.() ?? 0)) / 1000))) : 0; t = wait ? `${nth(mine.place)} in ${clock(mine.ms)}. Waiting for ${wait} ${wait === 1 ? 'other' : 'others'}${left ? `, ${left} s at most` : ''}.` : `${nth(mine.place)} in ${clock(mine.ms)}.`; }
    else if (mode === 'race' && firstFin) { const left = Math.min(60, Math.max(0, Math.ceil((firstFin + 60000 - (live?.now?.() ?? 0)) / 1000))); t = `The first is in. ${left} s left to finish.`; }
    else if (hint) t = hint;
    if (t === text) return; const fresh = t.replace(/\d+/g, '') !== text.replace(/\d+/g, ''); text = t; note.hidden = !t; note.className = 'lh-note ' + cls; note.textContent = t; if (fresh && t) say(t);
  }
  const openPick = () => { if (!on || chat.hidden) return; const v = pick.hidden; pick.hidden = !v; chat.setAttribute('aria-expanded', v); if (v) pick.querySelector('button').focus({ preventScroll: true }); else done(); };
  const done = () => { pick.hidden = true; chat.setAttribute('aria-expanded', false); document.getElementById('view').focus({ preventScroll: true }); };
  const send = (n) => { if (!phrases[n]) return; lobby.live?.say(n); if (n === 0 || n === phrases.length - 1) wave?.(); /* hello and goodbye */ done(); };
  pick.append(...phrases.map((t, n) => el('button', { type: 'button', onclick: () => send(n) }, el('kbd', { textContent: '1234567890-='[n] }), t)));
  chat.onclick = openPick; people.onclick = () => lobby.peopleBox(); pick.addEventListener('focusout', (e) => { if (e.relatedTarget && !pick.contains(e.relatedTarget) && e.relatedTarget !== chat) { pick.hidden = true; chat.setAttribute('aria-expanded', false); } });
  document.addEventListener('pointerdown', (e) => { if (!pick.hidden && !pick.contains(e.target) && !chat.contains(e.target)) { pick.hidden = true; chat.setAttribute('aria-expanded', false); } }, true);
  setInterval(bar, 500);
  return {
    get on() { return on; }, get mode() { return mode; }, get picking() { return !pick.hidden; }, openPick, draw, bar,
    enter(m) { on = true; mode = m; at = new Map(); fin = new Map(); score = {}; rows = []; told = 0; toldAt = performance.now(); mine = null; firstFin = 0; drawn = text = ''; note.hidden = true; root.hidden = false; chat.hidden = !!room()?.practice || players().filter((p) => !p.bot).length < 2; draw(); bar(); },
    leave() { on = false; mode = ''; root.hidden = true; pick.hidden = true; note.hidden = true; },
    hint(t) { hint = t; clearTimeout(hintT); hintT = setTimeout(() => { hint = ''; bar(); }, 6000); bar(); },
    place({ order: o }) { if (o) rows = o; draw(); }, gate({ id, i, ms }) { at.set(id, { i, ms }); draw(); }, score(s) { score = { ...s }; draw(); },
    finish({ id, ms, place: p }) { fin.set(id, { ms, place: p }); if (!firstFin) firstFin = (S().go?.at || 0) + ms; if (id === room()?.you) mine = { ms, place: p }; draw(); bar(); },
    people() { chat.hidden = !!room()?.practice || players().filter((p) => !p.bot).length < 2; draw(); },
    /* a digit picks a phrase, the arrows walk through them */
    key(e) { const n = '1234567890-='.indexOf(e.key); if (e.code === 'Escape' || e.code === 'KeyC') { e.preventDefault(); done(); return true; } if (n >= 0) { e.preventDefault(); send(n); return true; } const b = [...pick.querySelectorAll('button')], i = b.indexOf(document.activeElement), k = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2 }[e.code]; if (k) { e.preventDefault(); b[Math.max(0, Math.min(b.length - 1, i + k))].focus(); return true; } return e.code === 'Tab' || e.code === 'Enter' || e.code === 'Space'; },
    pad(way) { if (way === 'back') return done(); if (way === 'press') return document.activeElement?.click?.(); this.key({ code: { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }[way], preventDefault() {} }); },
  };
}
