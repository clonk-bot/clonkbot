/* A robot's voice, worked out from its parts: the same build always sounds the same. The colours and the name do not matter. */
const VOICE_KEYS = ['head', 'body', 'drive', 'arms', 'addon', 'face'];
const PITCH = { crate: 208, barrel: 311, capsule: 440, frog: 196, retro: 262 }, WAVE = { tube: 'square', dome: 'sine', visor: 'sawtooth', bucket: 'triangle', cyclops: 'sine', frog: 'sawtooth', retro: 'triangle' };
const STEP = { treads: 0.13, legs: 0.15, wheels: 0.092, hover: 0.185, frog: 0.13, retro: 0.12 };
const TUNE = { happy: [0, 4, 7, 12, 9, 12], calm: [7, 5, 3, 0], angry: [0, 0, -2, -5, -7], wink: [0, 7, null, 12], wide: [0, 12, 10, 14, 19] };
const RATE = 44100, cache = new Map();

function rand(text) { let s = 2166136261; for (const c of text) s = Math.imul(s ^ c.charCodeAt(0), 16777619); return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const voiceKey = (r) => VOICE_KEYS.map((k) => r[k]).join(' ');

/* The score: when each chirp starts, how long it lasts and where its pitch goes. */
export function voiceNotes(r) {
  const R = rand(voiceKey(r)), base = PITCH[r.body], type = WAVE[r.head], step = STEP[r.drive], out = []; let t = 0.02;
  const put = (semi, dur, slide = 0, o = {}) => { const f = base * 2 ** (semi / 12); out.push({ t, dur, f0: f, f1: f * 2 ** (slide / 12), type, gain: 0.5, ...o }); t += dur * (o.gap ?? 1.08); };
  for (const s of TUNE[r.face]) { if (s === null) { t += step; continue; } put(s + (R() < 0.3 ? 12 : 0), step * (0.75 + R() * 0.6), (R() * 2 - 1) * 5 + (r.face === 'wide' ? 4 : r.face === 'angry' ? -3 : 1)); }
  const last = TUNE[r.face].at(-1);
  if (r.arms === 'drill') for (let i = 0; i < 6; i++) put(last + (i % 2 ? 1 : -1), 0.034, 0, { type: 'sawtooth', gain: 0.3 });
  else if (r.arms === 'hammer') put(-14, 0.16, -14, { type: 'triangle', gain: 0.9 });
  else if (r.arms === 'claw') { put(24, 0.018, 0, { gap: 3, type: 'square' }); put(26, 0.018, 0, { type: 'square' }); }
  else put(last, step * 1.5, 7);
  if (r.addon === 'lightbar') for (let i = 0; i < 4; i++) put(i % 2 ? 9 : 14, 0.13, 0, { type: 'square', gain: 0.32 });
  else if (r.addon === 'crown') for (const s of [0, 4, 7]) out.push({ t, dur: 0.42, f0: base * 2 ** ((s + 12) / 12), f1: base * 2 ** ((s + 12) / 12), type: 'triangle', gain: 0.32 });
  else if (r.addon === 'jetpack') out.push({ t, dur: 0.5, f0: 300, f1: 2600, noise: true, gain: 0.5 });
  else if (r.addon === 'wings') for (let i = 0; i < 5; i++) put(12 + i * 2.4, 0.045, 3, { gain: 0.34 });
  else if (r.addon === 'horns') put(-12, 0.3, -2, { type: 'sawtooth', gain: 0.5 });
  return out;
}
export function voiceFacts(r) {
  const n = voiceNotes(r), hz = n.filter((x) => !x.noise).flatMap((x) => [x.f0, x.f1]);
  return { notes: n.length, low: Math.round(Math.min(...hz)), high: Math.round(Math.max(...hz)), seconds: Math.max(...n.map((x) => x.t + x.dur)) + (r.addon === 'dish' ? 0.6 : 0.12) };
}

/* Renders the voice once, faster than real time, to an AudioBuffer. */
export function voiceBuffer(r) {
  const key = voiceKey(r); if (cache.has(key)) return cache.get(key);
  const make = async () => {
    const { seconds } = voiceFacts(r), C = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext, x = new C(1, Math.ceil(seconds * RATE), RATE);
    const out = x.createGain(), mouth = x.createBiquadFilter(), dry = x.createGain(); out.connect(x.destination);
    mouth.type = 'peaking'; mouth.frequency.value = { tube: 1500, dome: 900, visor: 2100, bucket: 700, cyclops: 1200, frog: 560, retro: 1100 }[r.head]; mouth.Q.value = 1.6; mouth.gain.value = 9; mouth.connect(out); dry.connect(mouth);
    if (r.addon === 'dish') { const d = x.createDelay(1), g = x.createGain(); d.delayTime.value = 0.16; g.gain.value = 0.42; mouth.connect(d); d.connect(g); g.connect(d); g.connect(out); }
    for (const n of voiceNotes(r)) {
      const g = x.createGain(), e = n.t + n.dur; g.gain.setValueAtTime(0, n.t); g.gain.linearRampToValueAtTime(n.gain * (n.type === 'square' || n.type === 'sawtooth' ? 0.55 : 1), n.t + Math.min(0.012, n.dur / 3)); g.gain.setValueAtTime(n.gain * 0.5, n.t + n.dur * 0.65); g.gain.linearRampToValueAtTime(0, e); g.connect(dry);
      if (n.noise) { const R = rand(key + 'air'), b = x.createBuffer(1, Math.ceil(n.dur * RATE), RATE), d = b.getChannelData(0), s = x.createBufferSource(), f = x.createBiquadFilter(); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(n.f0, n.t); f.frequency.exponentialRampToValueAtTime(n.f1, e); s.buffer = b; s.connect(f); f.connect(g); s.start(n.t); continue; }
      const o = x.createOscillator(); o.type = n.type; o.frequency.setValueAtTime(n.f0, n.t); o.frequency.exponentialRampToValueAtTime(n.f1, e);
      if (r.head === 'cyclops') { const m = x.createOscillator(), mg = x.createGain(); m.frequency.value = n.f0 * 1.5; mg.gain.value = n.f0 * 0.9; m.connect(mg); mg.connect(o.frequency); m.start(n.t); m.stop(e); }
      o.connect(g); o.start(n.t); o.stop(e);
    }
    const b = await x.startRendering(), d = b.getChannelData(0); let top = 0; for (const v of d) top = Math.max(top, Math.abs(v)); if (top) for (let i = 0; i < d.length; i++) d[i] *= 0.86 / top; return b;
  };
  const p = make(); cache.set(key, p); p.catch(() => cache.delete(key)); return p;
}

let live = null, playing = null;
/* call from a tap or a key press: browsers keep sound off until then */
export function audio() { const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return null; live ||= new C(); if (live.state === 'suspended') live.resume().catch(() => {}); return live; }
export async function speak(r, volume = 0.5) {
  const x = audio(); if (!x) return 0; const b = await voiceBuffer(r); try { playing?.stop(); } catch { /* already over */ }
  const s = x.createBufferSource(), g = x.createGain(); g.gain.value = volume; s.buffer = b; s.connect(g); g.connect(x.destination); s.start(); playing = s; return b.duration;
}
export function ping(n = 0) {
  const x = audio(); if (!x) return; const t = x.currentTime, f = 660 * 2 ** ([0, 2, 4, 7, 9, 12][n % 6] / 12);
  for (const [k, d] of [[1, 0], [1.5, 0.06]]) { const o = x.createOscillator(), g = x.createGain(); o.type = 'triangle'; o.frequency.value = f * k; g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(0.2, t + d + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.2); o.connect(g); g.connect(x.destination); o.start(t + d); o.stop(t + d + 0.22); }
}
/* 16-bit mono WAV */
export async function voiceWav(r) {
  const d = (await voiceBuffer(r)).getChannelData(0), v = new DataView(new ArrayBuffer(44 + d.length * 2)), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
  return new Blob([v.buffer], { type: 'audio/wav' });
}
