import { audioCore } from './audio.js';

// Procedural soundtrack: a 16th-note step sequencer driving synthesized drums, bass, pads, arps and a lead.
//   music.play('menu' | 'calm' | 'battle' | 'boss' | 'off')   music.setIntensity(1..3)
// Songs switch on the next bar so the groove never stumbles. All synthesis happens in the Web Audio graph.

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const LOOKAHEAD = 0.14;

// chords as MIDI note lists; roots used by the bass
const SONGS = {
  menu: { bpm: 88, chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], bars: 2, kit: 'soft' },
  calm: { bpm: 88, chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [52, 55, 59]], bars: 2, kit: 'none' },
  battle: { bpm: 136, chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], bars: 2, kit: 'rock' },
  boss: { bpm: 150, chords: [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]], bars: 1, kit: 'double' },
};

// lead hook for battle intensity 3 / boss: [step within 2 bars, semitone offset over the chord root, length in steps]
const HOOK = [[0, 12, 3], [3, 15, 3], [6, 19, 2], [8, 17, 4], [12, 15, 2], [14, 12, 2], [16, 10, 3], [19, 12, 3], [22, 15, 6], [28, 7, 4]];

const KITS = {
  none: { kick: [], snare: [], hat: [] },
  soft: { kick: [0], snare: [], hat: [4, 12], hatV: 0.25 },
  rock: { kick: [0, 7, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [14] },
  double: { kick: [0, 3, 6, 8, 10, 11, 14], snare: [4, 12], hat: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], hatV: 0.6 },
};

let song = null, want = null, intensity = 1, step = 0, bar = 0, next = 0, timer = null, distCurve = null;

function voiceOut(c, g, rev = 0) {
  g.connect(c.bus);
  if (rev) { const s = c.ctx.createGain(); s.gain.value = rev; g.connect(s).connect(c.reverb); }
}

// ------------------------------------------------------------ instruments
function kick(c, t, v = 1) {
  const o = c.ctx.createOscillator(), g = c.ctx.createGain();
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  g.gain.setValueAtTime(0.9 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
  o.connect(g); voiceOut(c, g); o.start(t); o.stop(t + 0.4);
}
function noiseHit(c, t, { f, type, q = 1, len, v, rev = 0 }) {
  const s = c.ctx.createBufferSource(), fl = c.ctx.createBiquadFilter(), g = c.ctx.createGain();
  s.buffer = c.noiseBuf; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(fl).connect(g); voiceOut(c, g, rev); s.start(t, Math.random()); s.stop(t + len + 0.02);
}
function snare(c, t, v = 1) {
  noiseHit(c, t, { f: 1900, type: 'bandpass', q: 0.8, len: 0.18, v: 0.55 * v, rev: 0.4 });
  const o = c.ctx.createOscillator(), g = c.ctx.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
  g.gain.setValueAtTime(0.35 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  o.connect(g); voiceOut(c, g); o.start(t); o.stop(t + 0.12);
}
const hat = (c, t, v, open) => noiseHit(c, t, { f: 8000, type: 'highpass', len: open ? 0.22 : 0.04, v: 0.16 * v });

function bass(c, t, midi, len, v, { cutoff = 700, dist = false } = {}) {
  const o = c.ctx.createOscillator(), o2 = c.ctx.createOscillator(), fl = c.ctx.createBiquadFilter(), g = c.ctx.createGain();
  o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = hz(midi); o2.frequency.value = hz(midi - 12);
  fl.type = 'lowpass'; fl.Q.value = 6;
  fl.frequency.setValueAtTime(cutoff * 2.2, t); fl.frequency.exponentialRampToValueAtTime(cutoff * 0.5, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32 * v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  let src = fl;
  if (dist) { const ws = c.ctx.createWaveShaper(); ws.curve = distCurve ||= makeDist(); fl.connect(ws); src = ws; }
  o.connect(fl); o2.connect(fl); src.connect(g); voiceOut(c, g);
  o.start(t); o2.start(t); o.stop(t + len + 0.05); o2.stop(t + len + 0.05);
}
function makeDist() { const n = 512, k = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / n * 2 - 1; k[i] = Math.tanh(x * 3.2); } return k; }

function pad(c, t, chord, len, v) {
  for (const m of chord) for (const det of [-7, 7]) {
    const o = c.ctx.createOscillator(), fl = c.ctx.createBiquadFilter(), g = c.ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det;
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(500, t); fl.frequency.linearRampToValueAtTime(1400, t + len * 0.5); fl.frequency.linearRampToValueAtTime(600, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.045 * v, t + len * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + len);
    o.connect(fl).connect(g); voiceOut(c, g, 0.6); o.start(t); o.stop(t + len + 0.05);
  }
}
function pluck(c, t, midi, len, v, type = 'square') {
  const o = c.ctx.createOscillator(), fl = c.ctx.createBiquadFilter(), g = c.ctx.createGain();
  o.type = type; o.frequency.value = hz(midi);
  fl.type = 'lowpass'; fl.frequency.setValueAtTime(3200, t); fl.frequency.exponentialRampToValueAtTime(600, t + len);
  g.gain.setValueAtTime(0.09 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(fl).connect(g); voiceOut(c, g, 0.5); o.start(t); o.stop(t + len + 0.05);
}
function lead(c, t, midi, len, v) {
  for (const det of [-6, 6]) {
    const o = c.ctx.createOscillator(), g = c.ctx.createGain(), vib = c.ctx.createOscillator(), vg = c.ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = hz(midi); o.detune.value = det;
    vib.frequency.value = 5.5; vg.gain.value = 6; vib.connect(vg).connect(o.detune);
    const fl = c.ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 2600;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * v, t + 0.02); g.gain.setValueAtTime(0.05 * v, t + len * 0.7); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(fl).connect(g); voiceOut(c, g, 0.5);
    o.start(t); vib.start(t); o.stop(t + len + 0.05); vib.stop(t + len + 0.05);
  }
}

// ------------------------------------------------------------ sequencer
function schedule(c, t) {
  const S = SONGS[song], st = step % 16, sixteenth = 60 / S.bpm / 4;
  const chordIdx = Math.floor(bar / S.bars) % S.chords.length, chord = S.chords[chordIdx], root = chord[0] - 12;
  const kit = KITS[S.kit], fill = bar % 8 === 7 && st >= 12 && song !== 'menu' && song !== 'calm';
  // drums
  if (kit.kick.includes(st) && !(fill && st > 12)) kick(c, t, song === 'boss' ? 1.1 : 1);
  if (fill) snare(c, t, 0.45 + (st - 12) * 0.15);
  else if (kit.snare.includes(st)) snare(c, t);
  if (kit.hat.includes(st) && (song !== 'battle' || intensity > 1 || st % 4 === 0 || st % 4 === 2)) hat(c, t, (kit.hatV || 0.5) * (st % 4 === 2 ? 1 : 0.6), kit.open?.includes(st));
  if (song === 'battle' && intensity >= 3 && st % 2 === 1) hat(c, t, 0.25);

  // bass
  if (song === 'menu' || song === 'calm') {
    if (st === 0 && bar % S.bars === 0) bass(c, t, root, sixteenth * 16 * S.bars * 0.95, 0.6, { cutoff: 300 });
  } else if (song === 'battle') {
    if (st % 2 === 0) bass(c, t, root + (st % 8 === 6 ? 12 : 0), sixteenth * 1.8, st % 4 === 0 ? 1 : 0.75, { cutoff: 500 + intensity * 150 });
  } else if (song === 'boss') {
    const n = [0, 0, 12, 0, 0, 7, 0, 12, 0, 0, 12, 0, 10, 0, 7, 0][st];
    bass(c, t, root + n, sixteenth * 0.9, st % 4 === 0 ? 1 : 0.7, { cutoff: 600, dist: true });
  }

  // pads
  if ((song === 'menu' || song === 'calm' || (song === 'battle' && intensity === 1)) && st === 0 && bar % S.bars === 0) {
    pad(c, t, chord, sixteenth * 16 * S.bars, song === 'battle' ? 0.6 : 1);
  }
  if (song === 'boss' && st === 0) pad(c, t, chord.map((m) => m + 12), sixteenth * 16, 0.6);

  // arps
  const arp = [0, 1, 2, 1, 0, 2, 1, 2];
  if (song === 'menu' && [0, 3, 6, 10].includes(st)) pluck(c, t, chord[arp[st % 8] % 3] + 12, sixteenth * 3, 0.6, 'triangle');
  if (song === 'calm' && [0, 6, 10].includes(st)) pluck(c, t, chord[(st / 2) % 3 | 0] + 12, sixteenth * 4, 0.5, 'triangle');
  if ((song === 'battle' && intensity >= 2) || song === 'boss') pluck(c, t, chord[arp[st % 8] % 3] + (st % 8 < 4 ? 12 : 24), sixteenth * 1.5, song === 'boss' ? 0.55 : 0.7);

  // lead hook
  if ((song === 'battle' && intensity >= 3) || song === 'boss') {
    const s2 = (bar % 2) * 16 + st;
    for (const [at, off, len] of HOOK) if (at === s2) lead(c, t, root + 12 + off + (song === 'boss' ? 0 : 0), sixteenth * len, song === 'boss' ? 0.8 : 1);
  }
}

function tick() {
  const c = audioCore();
  if (!c || c.ctx.state !== 'running') return;
  if (!song && want && want !== 'off') { song = want; step = 0; bar = 0; next = c.ctx.currentTime + 0.05; }
  if (!song) return;
  if (next < c.ctx.currentTime - 0.05) next = c.ctx.currentTime + 0.05;   // throttled tab: skip, don't burst
  while (next < c.ctx.currentTime + LOOKAHEAD) {
    if (step % 16 === 0 && want !== song) {               // switch songs on the bar line
      if (want === 'off' || !want) { song = null; return; }
      song = want; bar = 0;
    }
    schedule(c, next);
    next += 60 / SONGS[song].bpm / 4;
    step++; if (step % 16 === 0) bar++;
  }
}

export const music = {
  play(name) {
    want = name;
    if (!timer) timer = setInterval(tick, 25);
  },
  setIntensity(n) { intensity = n; },
  get current() { return song; },
};
