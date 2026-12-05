// Staged screenshots for visual checks.
//   npm run build && node tools/shot.mjs <scene> <out.png> [waitMs]
// scenes: game (wide gameplay), lineup / lineup2 (enemy types up close), spread (spread shot + drone), hero (hero close-up)
import { open, sleep } from './harness.mjs';

const [scene = 'game', out = 'shot.png', wait = '4000'] = process.argv.slice(2);
const { page, errors, close } = await open();
await sleep(800);
await page.click('#startBtn');
await page.evaluate((scene) => {
  const g = __game;
  g.spawnTimer = 1e9; g.sectorTime = -1e9; g.gateIdx = 99;
  document.getElementById('callout').innerHTML = '';
  if (scene === 'lineup') {
    [['walker', -3.4, -6], ['scout', -2.2, -7.5], ['drone', -1.2, -5], ['drone', -0.6, -5.6], ['shieldbot', 0.2, -6.5],
      ['mortar', 1.3, -7], ['loader', 2.6, -8.5], ['carrier', 3.8, -6.5]].forEach(([t, x, z]) => g.spawnEnemy(x, z, t));
    g.hud.show(false); g.hero.visual.root.visible = false;
    g.camOverride = (cam) => { cam.position.set(0.2, 1.6, 1.2); cam.lookAt(0.2, 1.1, -6); };
  } else if (scene === 'lineup2') {
    [['bomber', -2.2, -6], ['hopper', -0.8, -6.5], ['glitch', 0.8, -7], ['repair', 2.4, -6.5]].forEach(([t, x, z]) => g.spawnEnemy(x, z, t));
    g.hud.show(false); g.hero.visual.root.visible = false;
    g.camOverride = (cam) => { cam.position.set(0.1, 1.6, 0.6); cam.lookAt(0.1, 1.2, -6); };
  } else if (scene === 'spread') {
    g.run.perks.spread = 3; g.run.perks.turret = 2; g.recalc();
    const mix = ['walker', 'bomber', 'hopper', 'glitch', 'repair', 'walker', 'walker', 'shieldbot'];
    mix.forEach((t, i) => g.spawnEnemy(-3.5 + (i % 4) * 2.2, -16 - Math.floor(i / 4) * 6, t));
    g.camOverride = (cam, gg) => { cam.position.set(gg.hero.x + 0.4, 3.2, 3.4); cam.lookAt(gg.hero.x, 1.2, -8); };
  } else if (scene === 'hero') {
    g.hud.show(false);
    g.camOverride = (cam, gg) => { cam.position.set(gg.hero.x - 1.5, 1.4, -1.6); cam.lookAt(gg.hero.x, 1.2, -0.2); };
  } else {
    const mix = ['walker', 'walker', 'scout', 'shieldbot', 'shieldbot', 'drone', 'drone', 'drone', 'mortar', 'loader', 'carrier', 'walker'];
    mix.forEach((t, i) => g.spawnEnemy(-3.5 + (i % 6) * 1.4, -10 - Math.floor(i / 6) * 9 - (i % 3) * 2, t));
  }
  if (scene.startsWith('lineup') || scene === 'hero') {
    for (const e of g.enemies) e.walk = 0;
    g.hero.cooldown = 1e9;
    const u = g.updateEnemies.bind(g); g.updateEnemies = (dt) => u(dt, 0, false);
    const eu = g.env.update; g.env.update = (dt, s, t) => eu(dt, 0, t);
  }
}, scene);
await sleep(+wait);
await page.screenshot({ path: out });
if (errors.length) console.log(errors.join('\n'));
await close();
