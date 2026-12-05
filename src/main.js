import './style.css';
import { createRenderer } from './render/renderer.js';
import { createEnvironment } from './render/environment.js';
import { createFx } from './game/fx.js';
import { createHud } from './ui/hud.js';
import { createSupply } from './ui/supply.js';
import { createRoute } from './ui/route.js';
import { Game, metaLine } from './game/game.js';
import { sfx } from './audio.js';
import { music } from './music.js';
import { meta } from './game/meta.js';
import { WORLD } from './config.js';

const { renderer, scene, camera, render } = createRenderer(document.getElementById('app'));
const env = createEnvironment(scene, renderer);
const fx = createFx(scene);
const hud = createHud(camera);

// ---------------- input: mouse = absolute aim, touch = relative drag, keys = direct
const input = { targetX: 0, keyDir: 0 };
const keys = new Set();
const updateKeys = () => {
  input.keyDir = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
};
addEventListener('keydown', (e) => {
  sfx.unlock(); keys.add(e.key.toLowerCase()); updateKeys();
  if (e.key === 'm' || e.key === 'M') { sfx.toggleMute(); refreshSettings(); }
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') game.setPaused(!game.paused);
  if (e.key === ' ' && game.state === 'play' && !game.paused) { e.preventDefault(); game.useAbility(); return; }
  if (e.key === 'Enter' || e.key === ' ') document.querySelector('.overlay.show .btn')?.click();
});
addEventListener('keyup', (e) => { keys.delete(e.key.toLowerCase()); updateKeys(); });
let touchX = null;
addEventListener('pointerdown', (e) => { sfx.unlock(); if (e.pointerType !== 'mouse') touchX = e.clientX; });
addEventListener('pointerup', () => { touchX = null; });
addEventListener('pointercancel', () => { touchX = null; });
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') input.targetX = ((e.clientX / innerWidth) * 2 - 1) * (WORLD.heroLimit + 1.2);
  else if (touchX !== null) { input.targetX += (e.clientX - touchX) / innerWidth * 14; touchX = e.clientX; }
});

const supply = createSupply();
document.getElementById('menuMeta').innerHTML = metaLine();
const game = new Game({ scene, camera, env, hud, fx, input, supply, routePicker: createRoute() });
const abilityBtn = document.getElementById('ability');
abilityBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); sfx.unlock(); game.useAbility(); });
abilityBtn.addEventListener('pointermove', (e) => e.stopPropagation());
const pauseBtn = document.getElementById('pauseBtn');
pauseBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); game.setPaused(true); });
document.getElementById('startBtn').onclick = () => { sfx.unlock(); game.newRun(); };
document.getElementById('retryBtn').onclick = () => game.newRun();
document.getElementById('resumeBtn').onclick = () => game.setPaused(false);
addEventListener('visibilitychange', () => { if (document.hidden) game.setPaused(true); });
addEventListener('blur', () => game.setPaused(true));

// ---------------- settings (menu + pause)
function refreshSettings() {
  for (const b of document.querySelectorAll('[data-set]')) {
    const on = sfx.settings[b.dataset.set];
    b.textContent = `${b.dataset.set === 'sfx' ? '🔊 SOUND' : '🎵 MUSIC'} ${on ? 'ON' : 'OFF'}`;
    b.classList.toggle('off', !on);
  }
}
for (const b of document.querySelectorAll('[data-set]')) b.onclick = () => { sfx.unlock(); sfx.set(b.dataset.set, !sfx.settings[b.dataset.set]); refreshSettings(); sfx.select(); };
refreshSettings();
// destructive buttons need a second click
function twoStep(id, label, armed, action) {
  const b = document.getElementById(id); let t = null;
  b.textContent = label;
  b.onclick = () => {
    if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = armed; t = setTimeout(() => { b.classList.remove('armed'); b.textContent = label; }, 3000); return; }
    clearTimeout(t); b.classList.remove('armed'); b.textContent = label; action();
  };
}
twoStep('resetBtn', 'RESET PROGRESS', 'REALLY? CLICK AGAIN', () => { meta.reset(); document.getElementById('menuMeta').innerHTML = metaLine(); });
twoStep('abandonBtn', 'ABANDON RUN', 'SURE? CLICK AGAIN', () => { game.setPaused(false); game.deadAt = game.time; game.die(); });
music.play('menu');

let prev = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  if (!game.paused) game.update(dt);
  render(game.time, Math.max(game.damageFlash, game.lowPulse));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__game = game; window.__music = music; // debug handles
