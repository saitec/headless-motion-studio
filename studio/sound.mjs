// node studio/sound.mjs cues.json out.wav
// cues.json: {"duration":8,"bpm":100,"music":true,"chords":[[57,60,64],[53,57,60]],"cues":[{"t":1.2,"type":"hit"}]}
// cue types: hit, click, whoosh, chime
import { readFileSync, writeFileSync } from 'node:fs';
const [src, out = 'out.wav'] = process.argv.slice(2);
const { duration, bpm = 100, music = true, chords = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]], cues = [] } = JSON.parse(readFileSync(src));
const R = 48000, N = Math.round(duration * R), L = new Float64Array(N), Q = new Float64Array(N), bed = new Float64Array(N);
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const hz = m => 440 * 2 ** ((m - 69) / 12), TAU = Math.PI * 2;

if (music) {
  const bar = 240 / bpm;
  for (let b = 0; b * bar < duration; b++) {
    const chord = chords[b % chords.length];
    [...chord, chord[0] - 12].forEach((m, v) => {
      for (let i = 0, o = Math.round(b * bar * R); i < bar * R && o + i < N; i++) {
        const t = i / R, env = Math.min(1, t / 0.4) * Math.min(1, (bar - t) / 0.4);
        bed[o + i] += Math.sin(TAU * hz(m) * t) * env * (v === 3 ? 0.10 : 0.055);
      }
    });
    chord.concat(chord[1] + 12).forEach((m, k) => {
      for (let i = 0, o = Math.round((b * bar + k * bar / 4) * R); i < R * 0.9 && o + i < N; i++) {
        const t = i / R; bed[o + i] += Math.sin(TAU * hz(m + 12) * t) * Math.exp(-t * 6) * Math.min(1, t / 0.005) * 0.07;
      }
    });
  }
}
const duck = new Float64Array(N).fill(1);
for (const { t: at, type = 'hit', gain = 1, pan = 0 } of cues) {
  const o = Math.round(at * R), len = type === 'whoosh' ? 0.5 : 0.8; let low = 0;
  for (let i = 0; i < len * R; i++) {
    const k = type === 'whoosh' ? o - Math.round(0.35 * R) + i : o + i; if (k < 0 || k >= N) continue;
    const t = i / R; let x = 0;
    if (type === 'hit') x = Math.sin(TAU * (48 * t + 3.2 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 9) * 0.6 + rnd() * Math.exp(-t * 260) * 0.12;
    else if (type === 'click') x = Math.sin(TAU * 1500 * t) * Math.exp(-t * 130) * 0.22;
    else if (type === 'chime') x = (Math.sin(TAU * 1046.5 * t) + 0.5 * Math.sin(TAU * 1568 * t)) * Math.exp(-t * 5) * 0.13;
    else { const c = 0.02 + 0.10 * Math.sin(Math.PI * t / len); low += c * (rnd() - low); x = low * Math.sin(Math.PI * t / len) ** 2 * 0.7; }
    x *= gain; L[k] += x * (1 - Math.max(0, pan)); Q[k] += x * (1 + Math.min(0, pan));
    if (type === 'hit') duck[k] = Math.min(duck[k], 1 - 0.6 * Math.exp(-t * 8));
  }
}
let peak = 1e-9;
for (let i = 0; i < N; i++) {
  const edge = Math.min(1, i / (0.02 * R), (N - i) / (0.15 * R)), m = bed[i] * duck[i];
  L[i] = (L[i] + m) * edge; Q[i] = (Q[i] + m) * edge; peak = Math.max(peak, Math.abs(L[i]), Math.abs(Q[i]));
}
const g = 0.84 / peak, buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(R, 24); buf.writeUInt32LE(R * 4, 28);
buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(L[i] * g * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(Q[i] * g * 32767), 46 + i * 4); }
writeFileSync(out, buf);
console.log(`done: ${out}, ${duration}s, ${cues.length} cues`);
