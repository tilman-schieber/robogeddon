// Balance simulator: runs the real game loop at fixed 60 Hz (no rendering) with a bot.
//   npm run build && node tools/sim.mjs [perfect|sloppy] [runs]
import { open, sleep } from './harness.mjs';

const skill = process.argv[2] || 'sloppy';
const runs = +(process.argv[3] || 1);
const { page, errors, close } = await open({ query: '?lowfx', width: 1000, height: 600 });
await page.click('#startBtn');

for (let run = 0; run < runs; run++) {
  await page.evaluate(() => __game.newRun());
  const log = [];
  for (let round = 0; round < 8; round++) {
    const st = await page.evaluate((skill) => {
      const g = __game; let steps = 0;
      while (g.state === 'play' && steps < 60 * 220) {
        const alive = g.enemies.filter((e) => !e.dead).sort((a, b) => b.z - a.z);
        const gate = g.gates.find((x) => !x.used && x.z > -14);
        const bf = g.bossFight, act = bf && !bf.done && bf.visual.acting;
        if (gate) g.input.targetX = Math.random() < 0.5 ? -2.5 : 2.5;
        else if (skill === 'perfect' && (act === 'slam' || act === 'throw')) {   // dodge: other half of the road
          if (!g._dodge) g._dodge = g.hero.x > 0 ? -3 : 3;
          g.input.targetX = g._dodge;
        } else if (alive[0] && (skill === 'perfect' || steps % 40 === 0)) g.input.targetX = alive[0].x + (skill === 'perfect' ? 0 : (Math.random() - 0.5) * 1.6);
        if (!act) g._dodge = 0;
        if (g.hero.charge >= 1 && (alive.length >= 6 || (bf && !bf.done && bf.state === 'fight'))) g.useAbility();
        g.update(1 / 60); steps++;
      }
      return { s: g.state, sec: g.sector, route: g.mod.id, hp: Math.round(g.hero.hp), max: g.stats.maxHp, k: g.sectorKills, l: g.sectorLeaks, perks: Object.keys(g.run.perks).join(','), acc: Math.round(g.hits / Math.max(1, g.shots) * 100),
        boss: g.bossFight ? `${g.bossFight.def.name} ${g.bossFight.done ? 'DOWN' : Math.round(g.bossFight.e.hp) + 'hp p' + g.bossFight.phase} at ${Math.round(g.sectorTime)}s` : '' };
    }, skill);
    log.push(st);
    if (st.s !== 'clear' || st.sec >= 8) break;
    // supply pick(s), then a random route
    for (;;) {
      await page.waitForSelector('#supply.show .card, #route.show .card', { timeout: 5000 });
      await sleep(100);
      const done = await page.evaluate(() => {
        const r = document.querySelectorAll('#route.show .card');
        const c = r.length ? r : document.querySelectorAll('#supply.show .card');
        c[(Math.random() * c.length) | 0].click();
        return r.length > 0;
      });
      if (done) break;
      await sleep(250);
    }
  }
  const last = log[log.length - 1];
  console.log(`run ${run + 1}: ${last.s === 'clear' && last.sec >= 8 ? 'WON' : 'died in sector ' + last.sec}`);
  for (const l of log) console.log(`  S${l.sec} ${l.route.padEnd(7)} ${l.s.padEnd(5)} hp ${String(l.hp).padStart(3)}/${l.max} kills ${l.k} leaks ${l.l} acc ${l.acc}%  [${l.perks}] ${l.boss}`);
}
if (errors.length) console.log('ERRORS:\n' + errors.slice(0, 10).join('\n'));
await close();
