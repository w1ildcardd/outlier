// Procedural sound + music for OUTLIER. Every sound is synthesised here, so there are no
// third-party audio licences. Run: npm run sfx  → writes public/audio/*.wav and prints levels.
// Agents have no ears: levels below are measured (peak / RMS dBFS), not heard.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'audio');
mkdirSync(OUT, { recursive: true });

const TAU = Math.PI * 2;
let seed = 1234567;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const noise = () => rnd() * 2 - 1;
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);

function buffer(sr, sec) {
  return new Float32Array(Math.ceil(sr * sec));
}

/** Exponential-ish envelope: attack a, then decay with time constant d (seconds). */
function envAD(t, a, d) {
  if (t < 0) return 0;
  if (t < a) return t / a;
  return Math.exp(-(t - a) / d);
}

function lowpass(buf, sr, fc) {
  const a = 1 - Math.exp((-TAU * fc) / sr);
  let y = 0;
  for (let i = 0; i < buf.length; i++) buf[i] = y += a * (buf[i] - y);
  return buf;
}

function highpass(buf, sr, fc) {
  const a = 1 - Math.exp((-TAU * fc) / sr);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += a * (buf[i] - y);
    buf[i] = buf[i] - y;
  }
  return buf;
}

/** Small Schroeder reverb (4 combs + 2 allpasses); returns a new buffer with dry+wet. */
function reverb(buf, sr, wet = 0.25, size = 1, damp = 0.35) {
  const combs = [1557, 1617, 1491, 1422].map((n) => Math.round(((n * sr) / 44100) * size));
  const aps = [225, 556].map((n) => Math.round((n * sr) / 44100));
  const out = new Float32Array(buf.length);
  for (const len of combs) {
    const line = new Float32Array(len);
    let idx = 0, store = 0;
    for (let i = 0; i < buf.length; i++) {
      const y = line[idx];
      store = y * (1 - damp) + store * damp;
      line[idx] = buf[i] + store * 0.84;
      idx = (idx + 1) % len;
      out[i] += y * 0.25;
    }
  }
  for (const len of aps) {
    const line = new Float32Array(len);
    let idx = 0;
    for (let i = 0; i < out.length; i++) {
      const b = line[idx];
      const x = out[i];
      line[idx] = x + b * 0.5;
      out[i] = b - x * 0.5;
      idx = (idx + 1) % len;
    }
  }
  for (let i = 0; i < buf.length; i++) out[i] = buf[i] * (1 - wet * 0.5) + out[i] * wet;
  return out;
}

function normalise(buf, peakDb) {
  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v));
  const g = peak > 0 ? Math.pow(10, peakDb / 20) / peak : 1;
  for (let i = 0; i < buf.length; i++) buf[i] *= g;
  // 3 ms fade-out guards against end clicks
  const f = Math.min(buf.length, 132);
  for (let i = 0; i < f; i++) buf[buf.length - 1 - i] *= i / f;
  return buf;
}

function wav(name, buf, sr) {
  const n = buf.length;
  const data = Buffer.alloc(44 + n * 2);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + n * 2, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(sr, 24);
  data.writeUInt32LE(sr * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(n * 2, 40);
  let peak = 0, sum = 0;
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, buf[i]));
    peak = Math.max(peak, Math.abs(v));
    sum += v * v;
    data.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  writeFileSync(join(OUT, name + '.wav'), data);
  const rms = Math.sqrt(sum / n);
  console.log(
    `${name.padEnd(16)} ${(n / sr).toFixed(2).padStart(6)} s  peak ${db(peak).toFixed(1).padStart(6)} dBFS  rms ${db(rms).toFixed(1).padStart(6)} dBFS  ${(data.length / 1024).toFixed(0)} KB`,
  );
}

const SR = 44100;

/** Bell-ish tone: sine + inharmonic partial, decaying. */
function bell(buf, sr, start, freq, amp, decay = 0.4) {
  const s0 = Math.floor(start * sr);
  for (let i = s0; i < buf.length; i++) {
    const t = (i - s0) / sr;
    const e = envAD(t, 0.004, decay);
    if (e < 1e-4 && t > 0.05) break;
    buf[i] +=
      amp * e * (Math.sin(TAU * freq * t) + 0.35 * Math.sin(TAU * freq * 2.0 * t) * Math.exp(-t / (decay * 0.4)) + 0.18 * Math.sin(TAU * freq * 2.76 * t) * Math.exp(-t / (decay * 0.25)));
  }
}

/** Soft pluck (Karplus-Strong). */
function pluck(buf, sr, start, freq, amp, damp = 0.996) {
  const len = Math.max(2, Math.round(sr / freq));
  const line = new Float32Array(len).map(() => noise());
  lowpass(line, sr, freq * 6);
  const s0 = Math.floor(start * sr);
  let idx = 0;
  for (let i = s0; i < buf.length; i++) {
    const a = line[idx];
    const b = line[(idx + 1) % len];
    line[idx] = (a + b) * 0.5 * damp;
    buf[i] += a * amp;
    idx = (idx + 1) % len;
    if (i - s0 > sr * 3) break;
  }
}

// ------------------------------------------------------------------ UI (soft, low-passed ~3 kHz)

{
  const b = buffer(SR, 0.12);
  bell(b, SR, 0, midi(79), 0.8, 0.045);
  bell(b, SR, 0, midi(86), 0.25, 0.03);
  wav('ui_tap', normalise(lowpass(b, SR, 3000), -15), SR);
}
{
  const b = buffer(SR, 0.05);
  bell(b, SR, 0, midi(91), 0.6, 0.012);
  wav('ui_hover', normalise(lowpass(b, SR, 3200), -27), SR);
}
{
  const b = buffer(SR, 0.03);
  for (let i = 0; i < b.length; i++) b[i] = noise() * envAD(i / SR, 0.0008, 0.004);
  wav('key', normalise(lowpass(highpass(b, SR, 900), SR, 3500), -25), SR);
}
{
  // modal open / screen swish
  const b = buffer(SR, 0.35);
  let lp = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const fc = 300 + 2400 * Math.sin((Math.PI * t) / 0.35);
    const a = 1 - Math.exp((-TAU * fc) / SR);
    lp += a * (noise() - lp);
    b[i] = lp * Math.sin((Math.PI * t) / 0.35) ** 2;
  }
  wav('swish', normalise(b, -17), SR);
}

// ------------------------------------------------------------------ round sounds

{
  // submit: rising whoosh with a tonal glide
  const d = 0.42;
  const b = buffer(SR, d);
  let lp = 0, ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const k = t / d;
    const fc = 400 + 5000 * k * k;
    const a = 1 - Math.exp((-TAU * fc) / SR);
    lp += a * (noise() - lp);
    ph += (TAU * (260 + 700 * k * k)) / SR;
    const e = Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 1.5;
    b[i] = (lp * 0.8 + Math.sin(ph) * 0.35) * e;
  }
  wav('submit', normalise(reverb(b, SR, 0.2), -9), SR);
}
{
  const b = buffer(SR, 0.05);
  bell(b, SR, 0, midi(84), 0.7, 0.012);
  wav('scan', normalise(lowpass(b, SR, 4000), -20), SR);
}
{
  // blob pop: bubbly upward glide
  const b = buffer(SR, 0.08);
  let ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    ph += (TAU * (320 + 900 * (t / 0.08))) / SR;
    b[i] = Math.sin(ph) * envAD(t, 0.002, 0.02);
  }
  wav('pop', normalise(b, -19), SR);
}
// tier ladder steps: rising pentatonic bells
[72, 76, 79, 81, 84].forEach((n, i) => {
  const b = buffer(SR, 0.7);
  bell(b, SR, 0, midi(n), 0.8, 0.22);
  bell(b, SR, 0, midi(n + 12), 0.2, 0.08);
  wav('step' + i, normalise(reverb(b, SR, 0.3), -11 + i * 0.6), SR);
});

function chord(buf, sr, start, notes, amp, kind = 'bell', decay = 0.6) {
  for (const n of notes) {
    if (kind === 'bell') bell(buf, sr, start, midi(n), amp, decay);
    else pluck(buf, sr, start, midi(n), amp * 0.9, 0.9975);
  }
}
function boom(buf, sr, start, amp, from = 120, to = 40, decay = 0.25) {
  const s0 = Math.floor(start * sr);
  let ph = 0;
  for (let i = s0; i < buf.length; i++) {
    const t = (i - s0) / sr;
    const f = to + (from - to) * Math.exp(-t / 0.05);
    ph += (TAU * f) / sr;
    buf[i] += Math.sin(ph) * amp * envAD(t, 0.002, decay);
    if (t > decay * 6) break;
  }
}
function sparkle(buf, sr, start, count, amp, base = 88) {
  const notes = [0, 3, 5, 7, 10, 12, 15];
  for (let k = 0; k < count; k++) {
    bell(buf, sr, start + k * 0.045 + rnd() * 0.02, midi(base + notes[Math.floor(rnd() * notes.length)]), amp * (0.6 + rnd() * 0.4), 0.15);
  }
}

{
  const b = buffer(SR, 0.5);
  boom(b, SR, 0, 0.9, 160, 70, 0.07);
  for (let i = 0; i < 0.06 * SR; i++) b[i] += noise() * 0.25 * envAD(i / SR, 0.001, 0.012);
  wav('stamp_herd', normalise(lowpass(b, SR, 1800), -10), SR);
}
{
  const b = buffer(SR, 1.0);
  boom(b, SR, 0, 0.6, 140, 55, 0.1);
  chord(b, SR, 0.0, [67, 71, 74], 0.35, 'pluck');
  wav('stamp_niche', normalise(reverb(lowpass(b, SR, 5000), SR, 0.25), -7), SR);
}
{
  const b = buffer(SR, 1.4);
  boom(b, SR, 0, 0.7, 150, 50, 0.14);
  chord(b, SR, 0.0, [64, 68, 71, 76], 0.3, 'bell', 0.7);
  sparkle(b, SR, 0.08, 5, 0.12, 84);
  wav('stamp_rare', normalise(reverb(b, SR, 0.3, 1.1), -5.5), SR);
}
{
  const b = buffer(SR, 2.0);
  boom(b, SR, 0, 1.0, 180, 42, 0.3);
  chord(b, SR, 0.0, [62, 66, 69, 74, 78], 0.28, 'bell', 0.9);
  chord(b, SR, 0.0, [50, 57], 0.4, 'pluck');
  for (let i = 0; i < 0.12 * SR; i++) b[i] += noise() * 0.3 * envAD(i / SR, 0.001, 0.03);
  sparkle(b, SR, 0.1, 9, 0.14, 86);
  wav('stamp_outlier', normalise(reverb(b, SR, 0.35, 1.2), -4), SR);
}
{
  // unicorn: fast arpeggio climb → held major chord with shimmer and a big low boom
  const b = buffer(SR, 3.0);
  const arp = [60, 64, 67, 72, 76, 79, 84, 88];
  arp.forEach((n, i) => bell(b, SR, i * 0.055, midi(n), 0.35, 0.25));
  const hit = arp.length * 0.055;
  boom(b, SR, hit, 1.0, 200, 38, 0.45);
  chord(b, SR, hit, [60, 64, 67, 72, 76, 79], 0.26, 'bell', 1.4);
  chord(b, SR, hit, [48, 55], 0.45, 'pluck');
  sparkle(b, SR, hit + 0.05, 18, 0.12, 88);
  wav('stamp_unicorn', normalise(reverb(b, SR, 0.4, 1.3), -3), SR);
}
{
  // invalid: soft two-note "bonk-bonk" down
  const b = buffer(SR, 0.3);
  [
    [0, 330],
    [0.11, 247],
  ].forEach(([st, f]) => {
    const s0 = Math.floor(st * SR);
    for (let i = s0; i < b.length; i++) {
      const t = (i - s0) / SR;
      const sq = Math.sign(Math.sin(TAU * f * t)) * 0.5 + Math.sin(TAU * f * t) * 0.5;
      b[i] += sq * envAD(t, 0.003, 0.05);
    }
  });
  wav('invalid', normalise(lowpass(b, SR, 1600), -11), SR);
}
{
  // timer tick: woodblock
  const b = buffer(SR, 0.08);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] = (Math.sin(TAU * 1100 * t) * 0.8 + noise() * 0.2) * envAD(t, 0.0005, 0.012);
  }
  wav('tick', normalise(lowpass(b, SR, 4000), -15), SR);
}
{
  const b = buffer(SR, 0.7);
  let ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    ph += (TAU * (520 - 300 * (t / 0.7))) / SR;
    b[i] = Math.sin(ph) * (0.75 + 0.25 * Math.sin(TAU * 9 * t)) * envAD(t, 0.01, 0.25);
  }
  wav('timeup', normalise(lowpass(b, SR, 2500), -10), SR);
}
{
  const b = buffer(SR, 0.04);
  bell(b, SR, 0, midi(96), 0.6, 0.008);
  wav('count', normalise(lowpass(b, SR, 6000), -24), SR);
}
{
  // results gauge swell
  const d = 1.3;
  const b = buffer(SR, d + 0.6);
  let ph1 = 0, ph2 = 0;
  for (let i = 0; i < d * SR; i++) {
    const t = i / SR;
    const k = t / d;
    const f = 180 + 520 * k * k;
    ph1 += (TAU * f) / SR;
    ph2 += (TAU * f * 1.502) / SR;
    b[i] = (Math.sin(ph1) + 0.5 * Math.sin(ph2)) * k * k * (1 - Math.exp(-(d - t) / 0.03));
  }
  wav('gauge', normalise(reverb(lowpass(b, SR, 3000), SR, 0.35), -11), SR);
}
{
  const b = buffer(SR, 2.4);
  chord(b, SR, 0, [65, 69, 72, 76], 0.3, 'bell', 1.0);
  chord(b, SR, 0.12, [77, 81, 84], 0.2, 'bell', 1.0);
  boom(b, SR, 0, 0.6, 140, 48, 0.3);
  sparkle(b, SR, 0.1, 10, 0.1, 89);
  wav('rank', normalise(reverb(b, SR, 0.4, 1.3), -6), SR);
}

// ------------------------------------------------------------------ music: warm lo-fi loop, 92 bpm, 16 bars

{
  const MSR = 32000;
  const BPM = 92;
  const beat = 60 / BPM;
  const bar = beat * 4;
  const BARS = 16;
  const L = bar * BARS;
  const tail = 3;
  const b = buffer(MSR, L + tail);
  const prog = [
    [53, 57, 60, 64], // Fmaj7
    [52, 55, 59, 62], // Em7
    [50, 53, 57, 60], // Dm7
    [48, 52, 55, 59], // Cmaj7
    [53, 57, 60, 64],
    [55, 59, 62, 64], // G6
    [57, 60, 64, 67], // Am7
    [55, 60, 62, 67], // Gsus
  ];
  const roots = [41, 40, 38, 36, 41, 43, 45, 43];

  // pad: detuned saws, slow swell, filtered
  const pad = buffer(MSR, L + tail);
  for (let bi = 0; bi < BARS; bi++) {
    const notes = prog[bi % 8];
    const s0 = Math.floor(bi * bar * MSR);
    const len = Math.floor(bar * MSR);
    for (const n of notes) {
      for (const det of [-0.08, 0.08]) {
        const f = midi(n + 12 + det);
        let ph = rnd();
        for (let i = 0; i < len + MSR * 0.6; i++) {
          const t = i / MSR;
          ph += f / MSR;
          ph -= Math.floor(ph);
          const e = Math.min(1, t / 0.5) * (i < len ? 1 : Math.exp(-(i - len) / MSR / 0.2));
          pad[s0 + i] += (ph * 2 - 1) * 0.03 * e;
        }
      }
    }
  }
  lowpass(lowpass(pad, MSR, 900), MSR, 1400);
  for (let i = 0; i < pad.length; i++) b[i] += pad[i];

  // keys: e-piano bell chords, syncopated
  for (let bi = 0; bi < BARS; bi++) {
    const notes = prog[bi % 8];
    for (const off of [0, 1.5, 2.5]) {
      const st = bi * bar + off * beat + (off % 1 ? beat * 0.04 : 0);
      for (const n of notes) bell(b, MSR, st, midi(n + 12), 0.05 * (off ? 0.75 : 1), 0.55);
    }
  }

  // bass: round sine on 1, &2, &3
  for (let bi = 0; bi < BARS; bi++) {
    const f = midi(roots[bi % 8]);
    for (const [off, len] of [
      [0, 1.3],
      [1.5, 0.8],
      [2.5, 1.2],
    ]) {
      const s0 = Math.floor((bi * bar + off * beat) * MSR);
      const n = Math.floor(len * beat * MSR);
      for (let i = 0; i < n; i++) {
        const t = i / MSR;
        const e = Math.min(1, t / 0.008) * Math.min(1, (n - i) / (0.03 * MSR)) * Math.exp(-t / 0.9);
        b[s0 + i] += (Math.sin(TAU * f * t) + 0.25 * Math.sin(TAU * 2 * f * t)) * 0.2 * e;
      }
    }
  }

  // drums (enter after 2 bars so the loop breathes)
  const drums = buffer(MSR, L + tail);
  for (let bi = 0; bi < BARS; bi++) {
    if (bi < 2) continue;
    const t0 = bi * bar;
    for (const k of bi % 2 ? [0, 2, 2.75] : [0, 2]) boom(drums, MSR, t0 + k * beat, 0.55, 110, 45, 0.12);
    for (const s of [1, 3]) {
      const s0 = Math.floor((t0 + s * beat) * MSR);
      for (let i = 0; i < 0.25 * MSR; i++) drums[s0 + i] += noise() * 0.16 * envAD(i / MSR, 0.001, 0.06);
    }
    for (let h = 0; h < 8; h++) {
      const swing = h % 2 ? beat * 0.08 : 0;
      const s0 = Math.floor((t0 + h * beat * 0.5 + swing) * MSR);
      const amp = h % 2 ? 0.05 : 0.08;
      for (let i = 0; i < 0.05 * MSR; i++) drums[s0 + i] += noise() * amp * envAD(i / MSR, 0.0005, 0.012);
    }
  }
  // snare/hat body: band-limit the noise
  lowpass(drums, MSR, 6000);
  for (let i = 0; i < drums.length; i++) b[i] += drums[i];

  // melody: pentatonic plucks in bars 9-16
  const scale = [69, 72, 74, 76, 79, 81];
  for (let bi = 8; bi < BARS; bi++) {
    for (let s = 0; s < 8; s++) {
      if (rnd() < 0.55) continue;
      const n = scale[Math.floor(rnd() * scale.length)];
      pluck(b, MSR, bi * bar + s * beat * 0.5, midi(n), 0.11, 0.9965);
    }
  }

  let mix = reverb(b, MSR, 0.22, 1.2, 0.5);
  lowpass(mix, MSR, 7000);
  // fold the tail onto the start for a seamless loop
  const n = Math.floor(L * MSR);
  const loop = mix.slice(0, n);
  for (let i = 0; i < mix.length - n; i++) loop[i] += mix[n + i];
  // gentle soft-clip then level
  for (let i = 0; i < loop.length; i++) loop[i] = Math.tanh(loop[i] * 1.2);
  wav('music', normalise(loop, -8), MSR);
}
