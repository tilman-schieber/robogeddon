// Synthesized audio: sound effects + a bus for the procedural music (music.js). No audio files.
// Buses: sfx → master, music → master (+ reverb send). Settings persist in localStorage.omaAudio.
let ctx = null, master = null, sfxBus = null, musicBus = null, reverb = null, noiseBuf = null;
const settings = (() => {
  try { return { sfx: true, music: true, ...JSON.parse(localStorage.omaAudio || '{}') }; } catch { return { sfx: true, music: true }; }
})();
const saveSettings = () => { try { localStorage.omaAudio = JSON.stringify(settings); } catch { /* ignore */ } };
const SFX_VOL = 0.7, MUSIC_VOL = 0.32;
const last = {};

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = 1;
    master.connect(comp).connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = settings.sfx ? SFX_VOL : 0; sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = settings.music ? MUSIC_VOL : 0;
    // music low-pass (muffled while paused / in menus between sectors)
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 18000; lp.Q.value = 0.5;
    musicBus.connect(lp).connect(master);
    musicBus.lp = lp;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // small generated plate reverb for the music
    const len = ctx.sampleRate * 1.8, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const ch = ir.getChannelData(c); for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    reverb = ctx.createConvolver(); reverb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.35; reverb.connect(wet).connect(lp);
  }
  return ctx;
}

// shared with music.js
export function audioCore() { if (!ctx) return null; return { ctx, bus: musicBus, reverb, noiseBuf }; }

const gate = (k, ms) => { const n = performance.now(); if ((last[k] || 0) > n - ms) return false; last[k] = n; return true; };

function noise({ len, v, f, f2, type = 'lowpass', q = 0.7, delay = 0 }) {
  const a = ac(), t = a.currentTime + delay, src = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain();
  src.buffer = noiseBuf; fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(f2, t + len);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(fl).connect(g).connect(sfxBus); src.start(t, Math.random() * 1.5); src.stop(t + len + 0.05);
}
function tone({ type = 'sine', f, f2, len, v, delay = 0 }) {
  const a = ac(), t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(sfxBus); o.start(t); o.stop(t + len + 0.05);
}

export const sfx = {
  unlock() { ac().resume(); },
  get settings() { return settings; },
  set(kind, on) {
    settings[kind] = on; saveSettings();
    if (!ctx) return;
    const bus = kind === 'sfx' ? sfxBus : musicBus;
    bus.gain.setTargetAtTime(on ? (kind === 'sfx' ? SFX_VOL : MUSIC_VOL) : 0, ctx.currentTime, 0.05);
  },
  // M key: everything off, or everything back on
  toggleMute() { const on = !(settings.sfx || settings.music); this.set('sfx', on); this.set('music', on); return !on; },
  muffle(on) { if (ctx) musicBus.lp.frequency.setTargetAtTime(on ? 700 : 18000, ctx.currentTime, 0.12); },
  shot() {
    if (!gate('shot', 40)) return;
    noise({ len: 0.09, v: 0.35, f: 6000, f2: 700 });
    tone({ type: 'triangle', f: 140, f2: 45, len: 0.09, v: 0.35 });
    noise({ len: 0.25, v: 0.05, f: 1500, f2: 300, type: 'bandpass', delay: 0.02 });   // tail
  },
  hit() { if (gate('hit', 35)) noise({ len: 0.07, v: 0.18, f: 1400, f2: 300, type: 'bandpass', q: 1.5 }); },
  kill() {   // metal crunch + power-down blip
    if (!gate('kill', 50)) return;
    noise({ len: 0.18, v: 0.3, f: 3200, f2: 400, type: 'bandpass', q: 1.2 });
    tone({ type: 'sine', f: 90, f2: 40, len: 0.16, v: 0.22 });
    tone({ type: 'square', f: 700 + Math.random() * 200, f2: 90, len: 0.22, v: 0.035, delay: 0.03 });
  },
  leak() { noise({ len: 0.35, v: 0.5, f: 900, f2: 60 }); tone({ type: 'sawtooth', f: 110, f2: 50, len: 0.3, v: 0.2 }); },
  // robot chatter: a burst of little gliding beeps
  chatter() {
    if (!gate('chatter', 2200)) return;
    const n = 3 + ((Math.random() * 4) | 0);
    let d = 0;
    for (let i = 0; i < n; i++) {
      const f = 500 + Math.random() * 1400, len = 0.04 + Math.random() * 0.07;
      tone({ type: Math.random() < 0.5 ? 'square' : 'triangle', f, f2: f * (0.6 + Math.random() * 0.9), len, v: 0.035, delay: d });
      d += len + Math.random() * 0.04;
    }
  },
  pickup() { [523, 784, 1046].forEach((f, i) => tone({ type: 'triangle', f, len: 0.18, v: 0.12, delay: i * 0.06 })); noise({ len: 0.3, v: 0.12, f: 4000, f2: 8000, type: 'highpass' }); },
  tierUp() { [660, 990].forEach((f, i) => tone({ type: 'square', f, len: 0.12, v: 0.06, delay: i * 0.07 })); },
  clank() { if (gate('clank', 45)) tone({ type: 'square', f: 1800 + Math.random() * 400, f2: 1200, len: 0.04, v: 0.03 }); },
  pop() { if (gate('pop', 60)) { noise({ len: 0.25, v: 0.3, f: 1200, f2: 60 }); tone({ type: 'sine', f: 80, f2: 35, len: 0.2, v: 0.25 }); } },
  shieldPop() { tone({ type: 'sine', f: 1200, f2: 200, len: 0.35, v: 0.2 }); noise({ len: 0.3, v: 0.2, f: 6000, f2: 500, type: 'bandpass', q: 2 }); },
  overheat() { noise({ len: 0.8, v: 0.25, f: 5000, f2: 1500, type: 'highpass' }); tone({ type: 'sawtooth', f: 300, f2: 120, len: 0.5, v: 0.08 }); },
  spit() { tone({ type: 'sine', f: 140, f2: 45, len: 0.3, v: 0.35 }); noise({ len: 0.25, v: 0.2, f: 900, f2: 150 }); tone({ type: 'triangle', f: 400, f2: 1600, len: 0.5, v: 0.04, delay: 0.05 }); },
  // ---- boss
  alarm() { for (let i = 0; i < 4; i++) { tone({ type: 'square', f: 660, len: 0.22, v: 0.07, delay: i * 0.5 }); tone({ type: 'square', f: 880, len: 0.22, v: 0.07, delay: i * 0.5 + 0.25 }); } },
  boom() { noise({ len: 1.1, v: 0.7, f: 900, f2: 30 }); tone({ type: 'sine', f: 70, f2: 22, len: 0.9, v: 0.6 }); },
  whoosh() { noise({ len: 0.5, v: 0.18, f: 300, f2: 2400, type: 'bandpass', q: 2 }); },
  horn() {   // robotic air-horn roar
    [110, 139, 165].forEach((f) => { tone({ type: 'sawtooth', f, f2: f * 0.94, len: 1.1, v: 0.07 }); tone({ type: 'square', f: f * 2, f2: f * 1.9, len: 1.0, v: 0.02, delay: 0.05 }); });
    noise({ len: 1.0, v: 0.15, f: 600, f2: 200, type: 'bandpass', q: 1 });
  },
  laserCharge() { tone({ type: 'sine', f: 200, f2: 1800, len: 1.6, v: 0.06 }); tone({ type: 'square', f: 100, f2: 900, len: 1.6, v: 0.015 }); },
  laser() { tone({ type: 'sawtooth', f: 1400, f2: 200, len: 0.5, v: 0.12 }); noise({ len: 0.5, v: 0.3, f: 5000, f2: 800, type: 'bandpass', q: 1 }); },
  bossDown() {
    for (let i = 0; i < 6; i++) noise({ len: 0.5, v: 0.4, f: 1200, f2: 60, delay: i * 0.45 + Math.random() * 0.2 });
    [880, 660, 440, 220, 110].forEach((f, i) => tone({ type: 'square', f, f2: f * 0.7, len: 0.35, v: 0.05, delay: 0.3 + i * 0.3 }));
  },
  // ---- polish
  heartbeat() { tone({ type: 'sine', f: 70, f2: 40, len: 0.14, v: 0.5 }); tone({ type: 'sine', f: 62, f2: 38, len: 0.16, v: 0.4, delay: 0.17 }); },
  pick() { tone({ type: 'square', f: 523, len: 0.08, v: 0.06 }); tone({ type: 'square', f: 1046, len: 0.14, v: 0.06, delay: 0.07 }); noise({ len: 0.15, v: 0.1, f: 3000, f2: 6000, type: 'highpass' }); },
  invest() { [392, 523, 659, 784, 1046].forEach((f, i) => tone({ type: 'triangle', f, len: 0.3, v: 0.09, delay: i * 0.07 })); },
  pause() { tone({ type: 'square', f: 660, f2: 330, len: 0.12, v: 0.05 }); },
  streak(n) {   // rising fanfare, longer for bigger streaks
    const notes = [523, 659, 784, 1046, 1318].slice(0, 2 + Math.min(3, n));
    notes.forEach((f, i) => { tone({ type: 'square', f, len: 0.16, v: 0.05, delay: i * 0.08 }); tone({ type: 'sawtooth', f: f / 2, len: 0.16, v: 0.03, delay: i * 0.08 }); });
  },
  select() { tone({ type: 'square', f: 880, len: 0.06, v: 0.05 }); },
  sting() { [196, 247, 294, 392].forEach((f, i) => tone({ type: 'square', f, len: 0.35, v: 0.06, delay: i * 0.12 })); },
  // ---- airstrike
  jet() { noise({ len: 2.2, v: 0.35, f: 300, f2: 3000, type: 'bandpass', q: 0.8 }); tone({ type: 'sawtooth', f: 180, f2: 60, len: 2.0, v: 0.06 }); },
  ready() { [784, 1046, 1318].forEach((f, i) => tone({ type: 'square', f, len: 0.1, v: 0.05, delay: i * 0.06 })); },
  // ---- new perks / robots
  zap() { if (gate('zap', 70)) { noise({ len: 0.12, v: 0.2, f: 7000, f2: 2000, type: 'bandpass', q: 3 }); tone({ type: 'sawtooth', f: 1800, f2: 400, len: 0.1, v: 0.05 }); } },
  drone() { if (gate('drone', 90)) tone({ type: 'square', f: 1400, f2: 700, len: 0.05, v: 0.025 }); },
  repulse() { tone({ type: 'sine', f: 90, f2: 300, len: 0.35, v: 0.4 }); noise({ len: 0.5, v: 0.3, f: 400, f2: 4000, type: 'bandpass', q: 1 }); },
  glitch() { if (gate('glitch', 120)) for (let i = 0; i < 4; i++) tone({ type: 'square', f: 200 + Math.random() * 1800, len: 0.04, v: 0.03, delay: i * 0.05 }); },
  heal() { if (gate('heal', 300)) [660, 880, 1100].forEach((f, i) => tone({ type: 'sine', f, len: 0.12, v: 0.04, delay: i * 0.05 })); },
  death() { noise({ len: 1.2, v: 0.5, f: 1200, f2: 40 }); [220, 175, 147, 110].forEach((f, i) => tone({ type: 'sawtooth', f, len: 0.5, v: 0.08, delay: i * 0.22 })); },
};
