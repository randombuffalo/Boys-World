// Background music, synthesized live (no audio files), on its own volume channel.
// Tracks are written as step patterns:
//   melodic: space-separated steps — "D4" plays, "-" holds, "." rests, "A3+C4" is a chord
//   drums:   one character per step — "x" hit, "X" accent, "." rest
import { audioParts, onAudioReady, vol } from './audio';

export type TrackName = 'menu' | 'build' | 'level' | 'boss';

type Inst = (t: number, f: number, d: number, v: number) => void;
type Drum = (t: number, accent: number) => void;
interface Part { i: string; v: number; n: string }
interface Track { step: number; parts: Part[]; drums: { d: string; p: string }[] }

const rep = (s: string, n: number) => Array(n).fill(s).join(' ');

const TRACKS: Record<TrackName, Track> = {
  // Goblin Camp Jig — title & level select
  menu: {
    step: 0.17,
    parts: [
      { i: 'whistle', v: 0.55, n: 'D5 E5 F5 A5 F5 D5 C5 D5 E5 G5 E5 C5 D5 E5 F5 A5 B5 C6 D6 A5 F5 D5 - . F5 G5 A5 C6 A5 F5 G5 A5 B5 D6 B5 G5 A5 F5 D5 E5 C5 E5 D5 - - D5 . .' },
      { i: 'pluck', v: 0.35, n: 'D3 . A3 D4 . A3 C3 . G3 C4 . G3 D3 . A3 D4 . A3 D3 . A3 F3 . A3 F3 . C4 F4 . C4 G3 . D4 G4 . D4 A2 . E3 C3 . E3 D3 . A3 D4 . .' },
      { i: 'bass', v: 0.5, n: 'D2 - - A2 - - C2 - - G2 - - D2 - - A2 - - D2 - - A2 - - F2 - - C2 - - G2 - - D2 - - A2 - - C2 - - D2 - - D2 . .' },
    ],
    drums: [{ d: 'bodhran', p: 'X..x..x.xx..' }, { d: 'shaker', p: '.x.x.x.x.x.x' }],
  },
  // Sneaky Swamp — building phase (before a wave starts)
  build: {
    step: 0.15,
    parts: [
      { i: 'bassoon', v: 0.45, n: 'E3 . . G3 . . A3 A#3 B3 . E4 . D4 . B3 . A3 . . C4 . . B3 A#3 A3 . F#3 . G3 . E3 . E3 . . G3 . . A3 A#3 B3 . E4 . G4 . F#4 . F4 . E4 . D#4 . E4 . . . . . . . . .' },
      { i: 'clarinet', v: 0.22, n: rep('.', 8) + ' B4 . E5 . D5 . B4 . ' + rep('.', 8) + ' A4 . F#4 . G4 . E4 . ' + rep('.', 8) + ' B4 . E5 . G5 . F#5 . F5 . E5 . D#5 . E5 . . . . . . . . .' },
      { i: 'pizz', v: 0.55, n: 'E2 . G2 . B2 . C3 . B2 . G2 . E2 . D#2 . A2 . C3 . E3 . F3 . E3 . C3 . B2 . D#2 .' },
    ],
    drums: [{ d: 'kick', p: 'x.......x.......' }, { d: 'snap', p: '....x.......x...' }, { d: 'shaker', p: '..x...x...x...x.' }],
  },
  // Chiptune Raid — levels
  level: {
    step: 0.1,
    parts: [
      { i: 'sq', v: 0.32, n: 'A4 . C5 . E5 . A5 - - - G5 . E5 . C5 . F5 - - . E5 . D5 . C5 . A4 - - . . . G4 . B4 . D5 . G5 - - - F5 . D5 . B4 . E5 - - . D5 . C5 . B4 - G#4 - E4 - . . ' + rep('.', 64) },
      { i: 'arp', v: 0.3, n: rep('.', 64) + ' ' + rep('A4 C5 E5 A5', 4) + ' ' + rep('F4 A4 C5 F5', 4) + ' ' + rep('G4 B4 D5 G5', 4) + ' ' + rep('E4 G#4 B4 E5', 4) },
      { i: 'tri', v: 0.55, n: rep('A2 . A3 . A2 . A3 .', 2) + ' ' + rep('F2 . F3 . F2 . F3 .', 2) + ' ' + rep('G2 . G3 . G2 . G3 .', 2) + ' ' + rep('E2 . E3 . E2 . E3 .', 2) },
    ],
    drums: [{ d: 'kick', p: 'x...x...x...x...' }, { d: 'chipSnare', p: '....x.......x..x' }, { d: 'hat', p: 'x.x.x.x.x.x.x.x.' }],
  },
  // Viking War Drums — the Jarl's wave
  boss: {
    step: 0.16,
    parts: [
      { i: 'horn', v: 0.4, n: 'D3 ' + rep('-', 15) + ' F3 ' + rep('-', 7) + ' E3 ' + rep('-', 7) + ' D3 ' + rep('-', 15) + ' A2 ' + rep('-', 7) + ' C3 - - - B2 - - -' },
      { i: 'horn', v: 0.25, n: 'A3 ' + rep('-', 15) + ' C4 ' + rep('-', 7) + ' A3 ' + rep('-', 7) + ' A3 ' + rep('-', 15) + ' E3 ' + rep('-', 7) + ' G3 - - - F#3 - - -' },
      { i: 'drone', v: 0.35, n: 'D2 ' + rep('-', 31) },
    ],
    drums: [
      { d: 'tom', p: 'X.....x...x.....X.....x...x.....X.....x...x.....X.....x.x.x.x...' },
      { d: 'tomHi', p: '....x.......x.x.....x.......x.x.....x.......x.x.................' },
      { d: 'hey', p: '................................................X.......X.......' },
    ],
  },
};

// ------------------------------------------------------------------ synthesis
const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midi(n: string) { const r = /^([A-G])(#|b)?(-?\d)$/.exec(n); if (!r) return null; return 12 * (+r[3] + 1) + SEMI[r[1]] + (r[2] === '#' ? 1 : r[2] === 'b' ? -1 : 0); }
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

let ac: AudioContext; let noiseBuf: AudioBuffer; let bus: GainNode | null = null;
function env(g: GainNode, t: number, a: number, peak: number, hold: number, rel: number) {
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
  return t + a + hold + rel;
}
function osc(type: OscillatorType, f: number, t: number, end: number, dest: AudioNode, detune = 0) {
  const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
  o.connect(dest); o.start(t); o.stop(end + 0.05); return o;
}
function noise(t: number, end: number, dest: AudioNode) { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.connect(dest); s.start(t, Math.random() * 0.5); s.stop(end + 0.05); }
function filt(type: BiquadFilterType, f: number, q = 1) { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
function out(v: number) { const g = ac.createGain(); g.gain.value = v; g.connect(bus!); return g; }
function gain() { return ac.createGain(); }

const I: Record<string, Inst> = {
  pluck(t, f, d, v) { const o = out(v), lp = filt('lowpass', 2600); lp.connect(o); const g = gain(); g.connect(lp); const e = env(g, t, 0.004, 0.5, 0, Math.min(0.5, d + 0.15)); osc('triangle', f, t, e, g); osc('square', f, t, e, g, 4); },
  whistle(t, f, d, v) {
    const o = out(v), g = gain(); g.connect(o);
    const e = env(g, t, 0.03, 0.35, Math.max(0, d - 0.06), 0.08); const s = osc('sine', f, t, e, g);
    const l = ac.createOscillator(); l.frequency.value = 5.5; const lg = gain(); lg.gain.value = f * 0.012; l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(e);
    const n = out(v * 0.06), bp = filt('bandpass', f * 2, 2); bp.connect(n); const ng = gain(); ng.connect(bp); env(ng, t, 0.01, 1, 0, 0.06); noise(t, t + 0.1, ng);
  },
  bass(t, f, d, v) { const o = out(v), lp = filt('lowpass', 700); lp.connect(o); const g = gain(); g.connect(lp); const e = env(g, t, 0.005, 0.8, d * 0.6, 0.12); osc('triangle', f, t, e, g); osc('sine', f, t, e, g); },
  sq(t, f, d, v) { const o = out(v), g = gain(); g.connect(o); const e = env(g, t, 0.002, 0.3, Math.max(0, d - 0.03), 0.04); osc('square', f, t, e, g); },
  tri(t, f, d, v) { const o = out(v), g = gain(); g.connect(o); const e = env(g, t, 0.002, 0.7, Math.max(0, d - 0.02), 0.03); osc('triangle', f, t, e, g); },
  arp(t, f, d, v) { void d; const o = out(v), g = gain(); g.connect(o); const e = env(g, t, 0.001, 0.25, 0.02, 0.06); osc('square', f, t, e, g); },
  horn(t, f, d, v) {
    const o = out(v), lp = filt('lowpass', 300, 3); lp.connect(o);
    lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(1300, t + 0.25); lp.frequency.linearRampToValueAtTime(800, t + d);
    const g = gain(); g.connect(lp); const e = env(g, t, 0.12, 0.5, Math.max(0, d - 0.2), 0.35); osc('sawtooth', f, t, e, g, -6); osc('sawtooth', f, t, e, g, 6);
  },
  bassoon(t, f, d, v) { const o = out(v), lp = filt('lowpass', 750, 4); lp.connect(o); const g = gain(); g.connect(lp); const e = env(g, t, 0.015, 0.6, Math.max(0, d * 0.5), 0.06); osc('square', f, t, e, g); },
  clarinet(t, f, d, v) { const o = out(v), lp = filt('lowpass', 1600, 2); lp.connect(o); const g = gain(); g.connect(lp); const e = env(g, t, 0.02, 0.4, Math.max(0, d * 0.6), 0.06); osc('square', f, t, e, g, 3); },
  pizz(t, f, d, v) { void d; const o = out(v), lp = filt('lowpass', 900); lp.connect(o); const g = gain(); g.connect(lp); const e = env(g, t, 0.003, 0.9, 0, 0.22); osc('triangle', f, t, e, g); osc('sawtooth', f, t, e, g); },
  drone(t, f, d, v) { const o = out(v), lp = filt('lowpass', 260); lp.connect(o); const g = gain(); g.connect(lp); const e = env(g, t, 0.4, 0.5, Math.max(0, d - 0.6), 0.5); osc('sawtooth', f, t, e, g, -5); osc('sawtooth', f / 2, t, e, g, 5); },
};
function voice(t: number, f0a: number, f0b: number, dur: number, vowel: number[][], v: number, breath = 0) {
  const mix = gain(), o2 = out(1);
  for (const [f, q, g] of vowel) { const bp = filt('bandpass', f, q), gg = gain(); gg.gain.value = g * 2.2; mix.connect(bp); bp.connect(gg); gg.connect(o2); }
  const vt = t + breath, o = ac.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(f0a, vt); o.frequency.exponentialRampToValueAtTime(f0b, vt + dur);
  const g = gain(); g.gain.setValueAtTime(0.0001, vt); g.gain.linearRampToValueAtTime(v, vt + 0.015); g.gain.setValueAtTime(v, vt + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, vt + dur);
  o.connect(g); g.connect(mix); o.start(vt); o.stop(vt + dur + 0.05);
  if (breath) { const ng = gain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(v * 0.9, t + 0.008); ng.gain.exponentialRampToValueAtTime(0.0001, vt + 0.03); ng.connect(mix); noise(t, vt + 0.05, ng); }
}
const D: Record<string, Drum> = {
  kick(t, a) { const o = out(0.9 * a), g = gain(); g.connect(o); const e = env(g, t, 0.002, 1, 0, 0.25); const s = osc('sine', 150, t, e, g); s.frequency.setValueAtTime(150, t); s.frequency.exponentialRampToValueAtTime(42, t + 0.2); },
  bodhran(t, a) {
    const o = out(0.8 * a), g = gain(); g.connect(o); const e = env(g, t, 0.002, 1, 0, 0.18); const s = osc('sine', 120, t, e, g); s.frequency.exponentialRampToValueAtTime(70, t + 0.15);
    const n = out(0.25 * a), lp = filt('lowpass', 900); lp.connect(n); const ng = gain(); ng.connect(lp); env(ng, t, 0.002, 1, 0, 0.06); noise(t, t + 0.1, ng);
  },
  tom(t, a) {
    const o = out(0.9 * a), g = gain(); g.connect(o); const e = env(g, t, 0.003, 1, 0.02, 0.5); const s = osc('sine', 95, t, e, g); s.frequency.exponentialRampToValueAtTime(48, t + 0.45);
    const n = out(0.3 * a), lp = filt('lowpass', 500); lp.connect(n); const ng = gain(); ng.connect(lp); env(ng, t, 0.002, 1, 0, 0.12); noise(t, t + 0.15, ng);
  },
  tomHi(t, a) { const o = out(0.6 * a), g = gain(); g.connect(o); const e = env(g, t, 0.003, 1, 0, 0.25); const s = osc('sine', 160, t, e, g); s.frequency.exponentialRampToValueAtTime(90, t + 0.2); },
  chipSnare(t, a) { const n = out(0.3 * a), g = gain(); g.connect(n); env(g, t, 0.001, 1, 0, 0.09); noise(t, t + 0.12, g); },
  hat(t, a) { const n = out(0.16 * a), hp = filt('highpass', 7000); hp.connect(n); const g = gain(); g.connect(hp); env(g, t, 0.001, 1, 0, 0.04); noise(t, t + 0.06, g); },
  snap(t, a) { const n = out(0.3 * a), bp = filt('bandpass', 2600, 3); bp.connect(n); const g = gain(); g.connect(bp); env(g, t, 0.001, 1, 0, 0.03); noise(t, t + 0.05, g); },
  shaker(t, a) { const n = out(0.12 * a), hp = filt('highpass', 5000); hp.connect(n); const g = gain(); g.connect(hp); env(g, t, 0.02, 1, 0, 0.05); noise(t, t + 0.1, g); },
  hey(t, a) {
    voice(t, 130, 165, 0.22, [[800, 5, 1], [1250, 6, 0.8], [2600, 9, 0.25]], 0.5 * a, 0.03);
    voice(t + 0.01, 98, 120, 0.22, [[750, 5, 1], [1150, 6, 0.7], [2500, 9, 0.2]], 0.35 * a, 0.03);
  },
};

// ------------------------------------------------------------------ player
const parsed = new Map<TrackName, { toks: string[]; i: string; v: number }[]>();
for (const k of Object.keys(TRACKS) as TrackName[]) parsed.set(k, TRACKS[k].parts.map(p => ({ i: p.i, v: p.v, toks: p.n.trim().split(/\s+/) })));

let wanted: TrackName | null = null;
let playing: TrackName | null = null;
let timer: number | null = null;
let step = 0, nextT = 0;
let duckNode: GainNode | null = null;
let duckLevel = 1;

function schedule() {
  if (!playing || !bus) return;
  const tr = TRACKS[playing], ps = parsed.get(playing)!;
  // if the tab was throttled, skip ahead instead of firing a burst of old notes
  if (nextT < ac.currentTime - 0.2) { const missed = Math.ceil((ac.currentTime - nextT) / tr.step); step += missed; nextT += missed * tr.step; }
  const on = vol.musicOn() && vol.music() > 0;
  while (nextT < ac.currentTime + 0.15) {
    if (!on) { step++; nextT += tr.step; continue; }
    for (const p of ps) {
      const k = step % p.toks.length, tok = p.toks[k];
      if (tok === '.' || tok === '-') continue;
      let n = 1; while (p.toks[(k + n) % p.toks.length] === '-' && n < p.toks.length) n++;
      for (const nm of tok.split('+')) { const m = midi(nm); if (m !== null) I[p.i](nextT, hz(m), n * tr.step * 0.95, p.v); }
    }
    for (const d of tr.drums) {
      const c = d.p[step % d.p.length];
      if (c === 'x' || c === 'X') D[d.d](nextT, c === 'X' ? 1 : 0.75);
    }
    step++; nextT += tr.step;
  }
}

function start(name: TrackName | null) {
  const parts = audioParts(); if (!parts) return;
  ac = parts.ac; noiseBuf = parts.noise;
  if (!duckNode) { duckNode = ac.createGain(); duckNode.gain.value = duckLevel; duckNode.connect(parts.music); }
  // fade out whatever is playing
  if (bus) { const old = bus; old.gain.setTargetAtTime(0.0001, ac.currentTime, 0.25); setTimeout(() => old.disconnect(), 1500); bus = null; }
  if (timer !== null) { clearInterval(timer); timer = null; }
  playing = name;
  if (!name) return;
  bus = ac.createGain(); bus.connect(duckNode);
  bus.gain.setValueAtTime(0.0001, ac.currentTime); bus.gain.linearRampToValueAtTime(1, ac.currentTime + 0.6);
  step = 0; nextT = ac.currentTime + 0.08;
  timer = window.setInterval(schedule, 25); schedule();
}

/** Ask for a track (or silence). Safe to call every frame; only changes when needed. */
export function playMusic(name: TrackName | null) {
  wanted = name;
  if (name !== playing && audioParts()) start(name);
}
/** Turn the music down (e.g. while paused) without stopping it. */
export function duckMusic(level: number) {
  if (level === duckLevel) return;
  duckLevel = level;
  if (duckNode) duckNode.gain.setTargetAtTime(level, ac.currentTime, 0.15);
}
onAudioReady(() => { if (wanted !== playing) start(wanted); });
