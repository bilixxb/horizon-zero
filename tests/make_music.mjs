/* Original synthwave score for the HORIZON ZERO showcase.
 * 108 BPM · A minor · pure math synthesis, no samples or third-party audio. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SR = 44100, BPM = 108, BEAT = 60 / BPM, BAR = BEAT * 4, BARS = 28;
const DUR = BAR * BARS; // ~62.2 s
const N = Math.ceil((DUR + 2) * SR);
const L = new Float32Array(N), R = new Float32Array(N);
const TAU = Math.PI * 2;
let rndState = 12142087;
function rnd() { rndState = (Math.imul(rndState, 1664525) + 1013904223) >>> 0; return rndState / 4294967296 * 2 - 1; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function panGains(pan) { return [Math.cos((pan + 1) * Math.PI / 4), Math.sin((pan + 1) * Math.PI / 4)]; }
function addStereoSample(i, v, gl, gr) { if (i >= 0 && i < N) { L[i] += v * gl; R[i] += v * gr; } }

const CHORDS = [
  { name: 'Am', root: 55.00, tones: [220.00, 261.63, 329.63, 493.88] },
  { name: 'F', root: 43.65, tones: [174.61, 220.00, 261.63, 349.23] },
  { name: 'C', root: 65.41, tones: [261.63, 329.63, 392.00, 493.88] },
  { name: 'G', root: 49.00, tones: [196.00, 246.94, 293.66, 392.00] }
];
const chordAt = (bar) => CHORDS[bar % 4];

// Warm additive pad with slow attack, two detuned stereo layers and airy fifth.
function addPad(start, dur, chord, gain, octave) {
  const s0 = Math.floor(start * SR), n = Math.floor(dur * SR);
  for (const [ni, f0] of chord.tones.entries()) {
    const f = f0 * octave * (ni === 3 ? 1 : 1);
    for (const [vi, det] of [[-0.004, 0.69], [0.004, 0.31]]) {
      const fr = f * (1 + det), ph0 = ni * 1.31 + vi * 2.1;
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const t = i / SR;
        const env = Math.min(1, t / 0.38) * Math.min(1, Math.max(0, (dur - t) / 0.45));
        const e = env * env * (3 - 2 * env);
        const p = TAU * fr * t + ph0;
        let v = Math.sin(p) * 0.72 + Math.sin(p * 2 + 0.3) * 0.2 + Math.sin(p * 3 + 1.1) * 0.09 + Math.sin(p * 4) * 0.045;
        v += Math.sin(p * 0.5) * 0.12; // sub octave warmth
        v *= gain * e * (vi === 0 ? 1 : 0.72);
        const gl = vi === 0 ? 1 : 0.35, gr = vi === 0 ? 0.35 : 1;
        const idx = s0 + i;
        if (idx < N) { L[idx] += v * gl; R[idx] += v * gr; }
      }
    }
  }
}
// Pluck arpeggio: triangle-ish with harmonics and quick exponential decay.
function addPluck(start, freq, dur, gain, pan, bright) {
  const s0 = Math.floor(start * SR), n = Math.floor(dur * SR);
  const [gl, gr] = panGains(pan);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.006) * Math.exp(-t * (bright ? 9 : 11));
    const p = TAU * freq * t;
    const v = (Math.sin(p) * 0.62 + Math.sin(p * 2) * 0.25 + Math.sin(p * 3 + 0.4) * 0.12 + Math.sin(p * 4) * 0.06) * env * gain;
    const idx = s0 + i;
    if (idx < N) { L[idx] += v * gl; R[idx] += v * gr; }
  }
}
// Bass pulse: warm round sub + saw edge.
function addBass(start, freq, dur, gain) {
  const s0 = Math.floor(start * SR), n = Math.floor(dur * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.006) * Math.exp(-t * 4.8) * Math.min(1, Math.max(0, (dur - t) / 0.025));
    const p = TAU * freq * t;
    let v = Math.sin(p) * 0.78 + Math.sin(p * 2) * 0.28 + Math.sin(p * 3) * 0.1 + Math.sin(p * 4) * 0.04;
    v = Math.tanh(v * 1.35) * env * gain;
    const idx = s0 + i;
    if (idx < N) { L[idx] += v * 0.95; R[idx] += v * 0.95; }
  }
}
function addKick(start, gain) {
  const s0 = Math.floor(start * SR), n = Math.floor(0.4 * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = 46 + 125 * Math.exp(-t * 34);
    const env = Math.min(1, t / 0.003) * Math.exp(-t * 8.5);
    const v = (Math.sin(TAU * f * t) * 0.92 + Math.sin(TAU * f * 2 * t) * 0.08) * env * gain;
    const idx = s0 + i;
    if (idx < N) { L[idx] += v; R[idx] += v; }
  }
}
function addSnare(start, gain, pan) {
  const s0 = Math.floor(start * SR), n = Math.floor(0.26 * SR);
  const [gl, gr] = panGains(pan);
  let lp = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.exp(-t * 19) * Math.min(1, t / 0.002);
    const noise = rnd();
    const hp = noise - prev * 0.82; prev = noise; lp += (hp - lp) * 0.5;
    const body = Math.sin(TAU * (185 + 45 * Math.exp(-t * 30)) * t) * Math.exp(-t * 24) * 0.5;
    const v = (lp * 0.8 + body) * env * gain;
    const idx = s0 + i;
    if (idx < N) { L[idx] += v * gl; R[idx] += v * gr; }
  }
}
function addHat(start, gain, pan, open) {
  const s0 = Math.floor(start * SR), n = Math.floor((open ? 0.16 : 0.055) * SR);
  const [gl, gr] = panGains(pan);
  let prev = 0, hp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const noise = rnd();
    hp = 0.72 * (hp + noise - prev); prev = noise;
    const v = hp * Math.exp(-t * (open ? 26 : 68)) * gain;
    const idx = s0 + i;
    if (idx < N) { L[idx] += v * gl; R[idx] += v * gr; }
  }
}
function addWhoosh(start, dur, gain, rise) {
  const s0 = Math.floor(start * SR), n = Math.floor(dur * SR);
  let lp = 0, bp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, q = t / dur;
    const noise = rnd();
    const a = rise ? 0.015 + q * 0.2 : 0.2 * (1 - q) + 0.015;
    lp += (noise - lp) * a; bp += (lp - bp) * 0.08;
    const env = rise ? Math.pow(q, 2.2) : Math.pow(1 - q, 1.8);
    const v = bp * env * gain * 4.2;
    const pan = Math.sin(q * 7) * 0.5;
    const [gl, gr] = panGains(pan);
    const idx = s0 + i;
    if (idx < N) { L[idx] += v * gl; R[idx] += v * gr; }
  }
}

// --- Arrange -----------------------------------------------------------------
// Pad throughout, changing chord every bar, with larger swells on section starts.
for (let bar = 0; bar < BARS; bar++) {
  const c = chordAt(bar);
  const sec = bar % 8;
  const level = (bar < 2 ? 0.07 : 0.082) * (sec === 0 ? 1.12 : 1.0) * (bar >= 26 ? 1.15 : 1.0);
  addPad(bar * BAR, BAR + 0.5, c, level, 1.0);
  if (bar >= 8) addPad(bar * BAR, BAR + 0.5, c, level * 0.38, 2.0);
}
// Arpeggio grid from the very beginning; it builds density across the track.
const ARP_PAT = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 1, 2, 1];
for (let bar = 0; bar < BARS; bar++) {
  const c = chordAt(bar);
  const quiet = bar < 2 ? 0.55 : 1;
  const density = bar >= 24 && bar < 26 ? 8 : 16;
  const step = BEAT / 4;
  for (let k = 0; k < 16; k++) {
    if (density === 8 && (k % 2)) continue;
    if (bar < 4 && k % 2 === 1) continue; // sparse 8th intro
    const ni = ARP_PAT[(k + (bar & 1) * 4) % 16];
    const octave = (k % 8 === 7) ? 4 : 2;
    const f = c.tones[ni] * octave * ((bar % 8) >= 4 ? 1 : 1);
    const accent = k % 4 === 0 ? 1.15 : 0.86;
    addPluck(bar * BAR + k * step, f, 0.42, 0.036 * quiet * accent, (k % 2 ? 0.42 : -0.42), bar >= 8);
    if (bar >= 8) addPluck(bar * BAR + k * step + step * 0.5, f * 2, 0.2, 0.011 * accent, (k % 2 ? -0.55 : 0.55), true); // dotted delay-like sparkle
  }
}
// Bass eighth-note pulse from bar 2; a two-bar break at bars 24–25 then full return.
for (let bar = 0; bar < BARS; bar++) {
  if (bar < 2) continue;
  if (bar === 24 || bar === 25) continue;
  const c = chordAt(bar);
  for (let k = 0; k < 8; k++) {
    const f = c.root * (k === 3 || k === 6 ? 2 : 1);
    addBass(bar * BAR + k * BEAT * 0.5, f, BEAT * 0.5 * 0.95, k % 2 === 0 ? 0.15 : 0.115);
  }
}
// Drums: kick on the floor, snare on 2/4, moving hats.
for (let bar = 0; bar < BARS; bar++) {
  if (bar >= 4 && !(bar >= 24 && bar < 26)) {
    for (let b = 0; b < 4; b++) addKick(bar * BAR + b * BEAT, b === 0 ? 0.36 : 0.31);
  }
  if (bar >= 6 && !(bar >= 24 && bar < 26)) {
    addSnare(bar * BAR + BEAT, 0.085, -0.1);
    addSnare(bar * BAR + 3 * BEAT, 0.095, 0.1);
  }
  if (bar >= 6 && bar < 26) {
    for (let k = 0; k < 16; k++) {
      const off = k % 4 === 2;
      const gain = off ? 0.026 : (k % 2 ? 0.010 : 0.014);
      addHat(bar * BAR + k * BEAT / 4, gain, Math.sin(k * 1.3) * 0.35, k === 14);
    }
  }
}
// Cinematic whooshes into each 8-bar section, plus a swelling break and final hit.
for (const bar of [8, 16, 24]) addWhoosh(bar * BAR - BEAT * 2.5, BEAT * 2.5, 0.085, true);
addWhoosh(4 * BAR, BEAT * 2, 0.055, false);
addWhoosh(12 * BAR, BEAT * 2, 0.06, false);
addWhoosh(20 * BAR, BEAT * 2, 0.07, false);
// Break air & rising tension at bars 24–25.
addWhoosh(24 * BAR, BAR * 2, 0.07, true);
for (let i = 0; i < Math.floor(BAR * 2 * SR); i++) {
  const t = i / SR, q = t / (BAR * 2);
  const noise = rnd(); const env = q * q * 0.010 + Math.pow(q, 7) * 0.035;
  L[Math.floor(24 * BAR * SR) + i] += Math.sin(TAU * (220 + 880 * q) * t) * env * 0.45;
  R[Math.floor(24 * BAR * SR) + i] += Math.sin(TAU * (221 + 880 * q) * t) * env * 0.45;
}
// Sub impact on the bar-26 return and a soft final impact on bar 0's downbeat.
for (const [bt, g] of [[0, 0.24], [26 * BAR, 0.34]]) {
  const s0 = Math.floor(bt * SR), n = Math.floor(1.8 * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR, env = Math.exp(-t * 2.5) * Math.min(1, t / 0.01);
    const v = Math.sin(TAU * (38 + 30 * Math.exp(-t * 5)) * t) * env * g;
    const idx = s0 + i; if (idx < N) { L[idx] += v; R[idx] += v; }
  }
}
// Lead motif: restrained, heroic, enters at bar 12 and returns in the final section.
const LEAD = [
  [12, 0, 0, 1.5, 440.0], [12, 1.5, 0, .5, 523.25], [12, 2, 0, 1, 659.25], [12, 3, 0, 1, 587.33],
  [13, 0, 0, 1.5, 523.25], [13, 1.5, 0, .5, 440.0], [13, 2, 0, 2, 392.0],
  [14, 0, 0, 1.5, 523.25], [14, 1.5, 0, .5, 659.25], [14, 2, 0, 1, 783.99], [14, 3, 0, 1, 659.25],
  [15, 0, 0, 1.5, 587.33], [15, 1.5, 0, .5, 523.25], [15, 2, 0, 2, 493.88],
  [20, 0, 0, 1.5, 440.0], [20, 1.5, 0, .5, 523.25], [20, 2, 0, 1, 659.25], [20, 3, 0, 1, 880.0],
  [21, 0, 0, 1.5, 783.99], [21, 1.5, 0, .5, 659.25], [21, 2, 0, 2, 523.25],
  [22, 0, 0, 1.5, 659.25], [22, 1.5, 0, .5, 783.99], [22, 2, 0, 1, 987.77], [22, 3, 0, 1, 783.99],
  [23, 0, 0, 1.5, 739.99], [23, 1.5, 0, .5, 659.25], [23, 2, 0, 2, 587.33],
  [26, 0, 0, 1, 880.0], [26, 1, 0, .5, 783.99], [26, 1.5, 0, .5, 659.25], [26, 2, 0, 1, 783.99], [26, 3, 0, 1, 987.77],
  [27, 0, 0, 2.5, 880.0]
];
for (const [bar, beat, , beats, freq] of LEAD) {
  const start = bar * BAR + beat * BEAT, dur = beats * BEAT * 0.96;
  const s0 = Math.floor(start * SR), n = Math.floor(dur * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.028) * Math.min(1, (dur - t) / 0.16) * (0.75 + 0.25 * Math.exp(-t * 3.2));
    const vib = 1 + 0.004 * Math.sin(TAU * 5.3 * t) * Math.min(1, t / 0.35);
    const p = TAU * freq * vib * t;
    const v = (Math.sin(p) * 0.65 + Math.sin(p * 2) * 0.22 + Math.sin(p * 3) * 0.09 + Math.sin(p * 4) * 0.035) * env * 0.05;
    const delay = Math.floor(0.27 * SR);
    const idx = s0 + i;
    if (idx < N) { L[idx] += v * 0.82; R[idx] += v * 0.5; }
    if (idx + delay < N) { L[idx + delay] += v * 0.2; R[idx + delay] += v * 0.36; } // dotted eighth reflection
  }
}

// --- Mastering: gentle high-pass DC blocker, soft clip, global fades --------
let dcL = 0, dcR = 0, peak = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR;
  dcL += (L[i] - dcL) * 0.0012; dcR += (R[i] - dcR) * 0.0012;
  let l = L[i] - dcL, r = R[i] - dcR;
  const fadeIn = Math.min(1, t / 0.45), fadeOut = clamp((DUR - 0.4 - t) / 3.4, 0, 1);
  const g = fadeIn * fadeOut * 0.82;
  l = Math.tanh(l * g * 1.12) * 0.93; r = Math.tanh(r * g * 1.12) * 0.93;
  L[i] = l; R[i] = r;
  if (Math.abs(l) > peak) peak = Math.abs(l);
  if (Math.abs(r) > peak) peak = Math.abs(r);
}
const outDir = path.join(ROOT, 'docs', 'video');
fs.mkdirSync(outDir, { recursive: true });
const wavPath = path.join(outDir, 'music.wav');
const dataBytes = Math.floor(DUR * SR) * 4;
const buf = Buffer.alloc(44 + dataBytes);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + dataBytes, 4); buf.write('WAVE', 8);
buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(dataBytes, 40);
let o = 44;
for (let i = 0; i < Math.floor(DUR * SR); i++) {
  buf.writeInt16LE(Math.round(clamp(L[i], -1, 1) * 32767), o); o += 2;
  buf.writeInt16LE(Math.round(clamp(R[i], -1, 1) * 32767), o); o += 2;
}
fs.writeFileSync(wavPath, buf);
console.log('Wrote ' + wavPath + ' · ' + DUR.toFixed(2) + ' s · peak ' + peak.toFixed(3));
