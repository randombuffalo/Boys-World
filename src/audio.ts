import { KEY } from './channel';
// All sound is synthesized with WebAudio — no audio files.
// Voices use a tiny formant synth: a buzzy source + an "h" breath, through vowel filters.

let ac: AudioContext | null = null;
let master: GainNode; // sound effects
let musicBus: GainNode; // music
let noiseBuf: AudioBuffer;
const last: Record<string, number> = {};

// Settings (0..1), remembered per browser. Older saves had a single "muted" flag.
const num = (k: string, d: number) => { try { const v = parseFloat(localStorage.getItem(KEY(k)) ?? ''); return isFinite(v) ? Math.min(1, Math.max(0, v)) : d; } catch { return d; } };
const save = (k: string, v: string) => { try { localStorage.setItem(KEY(k), v); } catch { /* private mode */ } };
const legacyMuted = (() => { try { return localStorage.getItem(KEY('gh.muted')) === '1'; } catch { return false; } })();
let sfxVol = num('gh.sfxVol', legacyMuted ? 0 : 0.8);
let musicVol = num('gh.musicVol', 0.6);
let musicOn = (() => { try { return localStorage.getItem(KEY('gh.musicOn')) !== '0'; } catch { return true; } })();
const SFX_GAIN = 0.7, MUSIC_GAIN = 0.45;
const readyHooks: (() => void)[] = [];

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return;
  ac = new Ctor();
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 6;
  master = ac.createGain(); master.gain.value = sfxVol * SFX_GAIN;
  musicBus = ac.createGain(); musicBus.gain.value = musicOn ? musicVol * MUSIC_GAIN : 0;
  master.connect(comp); musicBus.connect(comp); comp.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  readyHooks.forEach(f => f());
}
/** Run once the audio context exists (it needs a user tap/click first). */
export function onAudioReady(f: () => void) { readyHooks.push(f); if (ac) f(); }
export function audioParts() { return ac ? { ac, music: musicBus, noise: noiseBuf } : null; }

export const vol = {
  sfx: () => sfxVol,
  music: () => musicVol,
  musicOn: () => musicOn,
  setSfx(v: number) {
    sfxVol = Math.min(1, Math.max(0, Math.round(v * 10) / 10)); save('gh.sfxVol', String(sfxVol));
    if (ac) master.gain.setTargetAtTime(sfxVol * SFX_GAIN, ac.currentTime, 0.02);
  },
  setMusic(v: number) {
    musicVol = Math.min(1, Math.max(0, Math.round(v * 10) / 10)); save('gh.musicVol', String(musicVol));
    if (musicVol > 0 && !musicOn) { musicOn = true; save('gh.musicOn', '1'); }
    if (ac) musicBus.gain.setTargetAtTime(musicOn ? musicVol * MUSIC_GAIN : 0, ac.currentTime, 0.05);
  },
  setMusicOn(on: boolean) {
    musicOn = on; save('gh.musicOn', on ? '1' : '0');
    if (on && musicVol === 0) { musicVol = 0.6; save('gh.musicVol', '0.6'); }
    if (ac) musicBus.gain.setTargetAtTime(musicOn ? musicVol * MUSIC_GAIN : 0, ac.currentTime, 0.05);
  },
};

function ok(name: string, ms: number) {
  if (!ac || sfxVol <= 0) return false;
  const t = performance.now();
  if (last[name] && t - last[name] < ms) return false;
  last[name] = t; return true;
}
const R = (a: number, b: number) => a + Math.random() * (b - a);

function envGain(t: number, a: number, peak: number, d: number) {
  const g = ac!.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  return g;
}
function tone(type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number, dest: AudioNode = master) {
  const o = ac!.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = envGain(t, 0.005, vol, dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
function noise(t: number, dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, q = 1, dest: AudioNode = master) {
  const s = ac!.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ac!.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = envGain(t, 0.005, vol, dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}

type Formant = [number, number, number]; // freq, Q, gain
const V = {
  eh: [[560, 7, 1], [1950, 10, 0.7], [2800, 12, 0.3]] as Formant[],
  ee: [[340, 7, 1], [2300, 11, 0.6], [3000, 12, 0.3]] as Formant[],
  ah: [[780, 5, 1], [1180, 6, 0.8], [2600, 9, 0.25]] as Formant[],
  oh: [[480, 6, 1], [850, 7, 0.7], [2500, 9, 0.2]] as Formant[],
  oo: [[340, 6, 1], [800, 7, 0.5], [2400, 9, 0.15]] as Formant[],
};

/** One voiced syllable with an optional breathy "h" onset. */
function syl(t: number, f0a: number, f0b: number, dur: number, vowel: Formant[], vol: number, breath = 0, wave: OscillatorType = 'sawtooth') {
  const a = ac!;
  const mix = a.createGain(); mix.gain.value = 1;
  const out = a.createGain(); out.gain.value = 1; out.connect(master);
  for (const [f, q, g] of vowel) {
    const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
    const gg = a.createGain(); gg.gain.value = g * 2.2;
    mix.connect(bp); bp.connect(gg); gg.connect(out);
  }
  const vt = t + breath;
  const o = a.createOscillator(); o.type = wave;
  o.frequency.setValueAtTime(f0a, vt); o.frequency.exponentialRampToValueAtTime(f0b, vt + dur);
  const lfo = a.createOscillator(); lfo.frequency.value = R(6, 9);
  const lg = a.createGain(); lg.gain.value = f0a * 0.025; lfo.connect(lg); lg.connect(o.frequency);
  const vg = a.createGain();
  vg.gain.setValueAtTime(0.0001, vt); vg.gain.linearRampToValueAtTime(vol, vt + 0.015);
  vg.gain.setValueAtTime(vol, vt + dur * 0.55); vg.gain.exponentialRampToValueAtTime(0.0001, vt + dur);
  o.connect(vg); vg.connect(mix);
  o.start(vt); o.stop(vt + dur + 0.05); lfo.start(vt); lfo.stop(vt + dur + 0.05);
  if (breath > 0) {
    const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const ng = a.createGain();
    ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(vol * 0.9, t + 0.008);
    ng.gain.exponentialRampToValueAtTime(0.0001, vt + 0.03);
    s.connect(ng); ng.connect(mix); s.start(t, Math.random() * 0.5); s.stop(vt + 0.05);
  }
}

export const sfx = {
  /** The signature goblin "he he he". */
  chuckle(pitch = 1) {
    if (!ok('chuckle', 350)) return;
    let t = ac!.currentTime + 0.01;
    const n = 3 + ((Math.random() * 3) | 0);
    let f = R(540, 660) * pitch;
    for (let i = 0; i < n; i++) {
      const d = R(0.055, 0.075);
      syl(t, f * 1.06, f * 0.88, d, Math.random() < 0.5 ? V.eh : V.ee, 0.33, R(0.025, 0.04));
      t += d + R(0.045, 0.07); f *= R(0.9, 0.97);
    }
  },
  /** Bigger, lower chuckle for the chieftain. */
  chiefLaugh() { if (!ok('chief', 600)) return; let t = ac!.currentTime + 0.01; let f = 300; for (let i = 0; i < 4; i++) { syl(t, f * 1.1, f * 0.9, 0.08, V.ah, 0.35, 0.03); t += 0.14; f *= 0.95; } },
  chiefGrunt() { if (!ok('chiefg', 300)) return; const t = ac!.currentTime; syl(t, 280, 210, 0.16, V.ah, 0.4, 0.04); },
  goblinYip() { if (!ok('yip', 120)) return; const t = ac!.currentTime; syl(t, R(640, 760), R(820, 900), 0.08, V.ah, 0.3, 0.02); },
  goblinHey() { if (!ok('hey', 500)) return; const t = ac!.currentTime; syl(t, 560, 760, 0.16, V.eh, 0.38, 0.05); },
  goblinOw() { if (!ok('gow', 400)) return; const t = ac!.currentTime; syl(t, 700, 380, 0.35, V.oo, 0.4, 0.0); },
  vikingShout() {
    if (!ok('vshout', 700)) return;
    const t = ac!.currentTime; const f = R(105, 135);
    noise(t, 0.06, 0.12, 'highpass', 4000, 5000);
    syl(t + 0.05, f, f * 1.25, 0.32, Math.random() < 0.5 ? V.oh : V.ah, 0.42, 0.01);
  },
  vikingOof() { if (!ok('oof', 180)) return; const t = ac!.currentTime; const f = R(130, 170); syl(t, f, f * 0.6, 0.17, V.oo, 0.38, 0.035); },
  vikingLaugh() { if (!ok('vlaugh', 600)) return; let t = ac!.currentTime; let f = 140; for (let i = 0; i < 3; i++) { syl(t, f, f * 0.9, 0.11, V.ah, 0.35, 0.03); t += 0.16; f *= 0.97; } },
  jarlRoar() { if (!ok('roar', 900)) return; const t = ac!.currentTime; syl(t, 80, 120, 0.7, V.ah, 0.55, 0.06); noise(t, 0.6, 0.12, 'bandpass', 600, 300, 2); },
  whoosh() { if (!ok('whoosh', 70)) return; noise(ac!.currentTime, 0.14, 0.09, 'bandpass', 700, 2400, 2); },
  thunk() { if (!ok('thunk', 50)) return; const t = ac!.currentTime; tone('sine', 170, 55, t, 0.1, 0.35); noise(t, 0.04, 0.12, 'lowpass', 2000, 600); },
  bonk() { if (!ok('bonk', 70)) return; const t = ac!.currentTime; tone('triangle', 420, 110, t, 0.12, 0.3); noise(t, 0.05, 0.15, 'bandpass', 900, 500, 3); },
  boom() { if (!ok('boom', 90)) return; const t = ac!.currentTime; noise(t, 0.5, 0.45, 'lowpass', 1400, 120); tone('sine', 80, 38, t, 0.4, 0.45); },
  zap() { if (!ok('zap', 90)) return; const t = ac!.currentTime; tone('square', R(700, 1000), 180, t, 0.12, 0.07); noise(t, 0.1, 0.06, 'highpass', 2000, 3000); },
  coin() { if (!ok('coin', 45)) return; const t = ac!.currentTime; tone('square', 1046, 1046, t, 0.05, 0.05); tone('square', 1568, 1568, t + 0.05, 0.09, 0.05); },
  build() { if (!ok('build', 80)) return; const t = ac!.currentTime; noise(t, 0.05, 0.3, 'bandpass', 520, 480, 4); noise(t + 0.09, 0.05, 0.3, 'bandpass', 620, 560, 4); },
  sell() { if (!ok('sell', 80)) return; const t = ac!.currentTime; tone('square', 784, 784, t, 0.05, 0.05); tone('square', 523, 523, t + 0.06, 0.08, 0.05); },
  upgrade() { if (!ok('upg', 100)) return; const t = ac!.currentTime;[523, 659, 784].forEach((f, i) => tone('square', f, f, t + i * 0.06, 0.08, 0.05)); },
  error() { if (!ok('err', 150)) return; tone('square', 150, 120, ac!.currentTime, 0.16, 0.07); },
  click() { if (!ok('click', 40)) return; tone('square', 900, 700, ac!.currentTime, 0.03, 0.04); },
  clank() { if (!ok('clank', 80)) return; const t = ac!.currentTime; tone('triangle', 1500, 1400, t, 0.18, 0.1); tone('triangle', 2230, 2100, t, 0.12, 0.06); },
  splat() { if (!ok('splat', 200)) return; noise(ac!.currentTime, 0.14, 0.18, 'bandpass', 500, 180, 2); },
  stomp() { if (!ok('stomp', 200)) return; const t = ac!.currentTime; tone('sine', 90, 30, t, 0.5, 0.6); noise(t, 0.35, 0.35, 'lowpass', 900, 80); },
  // Stumplings
  sprout() { if (!ok('sprout', 120)) return; const t = ac!.currentTime; tone('sine', 280, 900, t, 0.12, 0.18); noise(t, 0.06, 0.08, 'bandpass', 1800, 2600, 3); },
  tok() { if (!ok('tok', 70)) return; const t = ac!.currentTime; noise(t, 0.05, 0.22, 'bandpass', 900, 700, 5); tone('triangle', 320, 210, t, 0.06, 0.12); },
  crunch() { if (!ok('crunch', 120)) return; const t = ac!.currentTime; noise(t, 0.18, 0.3, 'bandpass', 1400, 500, 2); tone('triangle', 180, 90, t, 0.12, 0.15); },
  hrrm() { if (!ok('hrrm', 700)) return; const t = ac!.currentTime; syl(t, 230, 190, 0.22, V.oo, 0.32, 0.04); },
  gong() {
    if (!ok('gong', 500)) return; const t = ac!.currentTime;
    [[98, 0.25, 2.6], [147.5, 0.16, 2.1], [211, 0.12, 1.6], [271, 0.08, 1.3], [349, 0.05, 1]].forEach(([f, v, d]) => tone('sine', f, f * 0.995, t, d, v));
    noise(t, 0.08, 0.15, 'bandpass', 300, 200, 1);
  },
  levelUp() { if (!ok('lvl', 300)) return; const t = ac!.currentTime;[523, 659, 784, 1046].forEach((f, i) => tone('square', f, f, t + i * 0.08, 0.12, 0.06)); },
  win() { if (!ok('win', 1000)) return; const t = ac!.currentTime;[392, 523, 659, 784, 659, 1046].forEach((f, i) => tone('square', f, f, t + i * 0.12, 0.2, 0.07)); },
  lose() { if (!ok('lose', 1000)) return; const t = ac!.currentTime;[[311, 0.4], [294, 0.4], [277, 0.4], [262, 1.1]].reduce((tt, [f, d]) => { tone('sawtooth', f, f * (d > 1 ? 0.94 : 1), tt, d, 0.08); return tt + d * 0.95; }, t); },
};
