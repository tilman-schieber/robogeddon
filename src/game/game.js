import * as THREE from 'three';
import { WORLD, HERO, ENEMIES, SECTOR } from '../config.js';
import { makeHero, makeDroneBuddy } from './characters.js';
import { makeRobot } from './robots.js';
import { pickTemplate, newThreats } from './waves.js';
import { createPlasma } from './hazards.js';
import { BossFight, BOSSES } from './bossfight.js';
import { Gate, rollGateOptions } from './gates.js';
import { GATE_STATS, PERKS, computeStats, drawCards, perkValue } from './perks.js';
import { meta, UPGRADES } from './meta.js';
import { route, rollRoutes } from './routes.js';
import { createAirstrike } from './airstrike.js';
import { sfx } from '../audio.js';
import { music } from '../music.js';

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

const SECTOR_LINES = ['THE ROBOTS ARE COMING', 'THEY DOWNLOADED YOUR LOCATION', 'NOW WITH MORE WHEELS', 'NO ONE IS COMING TO HELP',
  'THE TOASTERS HAVE UNIONIZED', 'THEY INSTALLED AN UPDATE', 'ALMOST THERE (NOT REALLY)', 'THE LAST MILE'];
const GATE_TIMES = [14, 34, 54];
const AIM_MAX = 0.06;
// kill streaks (kills with < STREAK_GAP s between them): count, callout, sting tier
const STREAKS = [[10, 'RAMPAGE'], [25, 'SCRAPSTORM'], [50, 'UNSTOPPABLE'], [100, 'ROBOCALYPSE'], [200, 'ONE-MAN ARMAGEDDON']];
const STREAK_GAP = 1.6;
// elite robots: HP ×, score ×, glow colour per affix
const ELITE = { hp: 2.6, score: 4, charge: 0.2, types: ['walker', 'scout', 'shieldbot', 'mortar', 'loader', 'carrier', 'bomber', 'hopper', 'glitch', 'repair'] };
const AFFIX = {
  armored: { icon: '🛡', col: '#4cc2ff', name: 'ARMORED' },     // takes 40% less damage from bullets
  swift: { icon: '⚡', col: '#ffe14a', name: 'SWIFT' },          // +60% speed
  splitter: { icon: '✂', col: '#ff5ad8', name: 'SPLITTER' },    // bursts into 2 scouts
  regen: { icon: '✚', col: '#5aff8a', name: 'REGENERATING' },   // heals 4% max HP/s
};
const CHARGE_PER_SCORE = 1 / 800;      // airstrike charge per point of robot base score
// first-run hints during sector 1
const HINTS = [[2, 'MOVE LEFT / RIGHT — <b>YOU AIM BY MOVING</b>'], [12.5, 'GATE AHEAD: <b>WALK THROUGH</b> A SIDE TO TAKE IT · <b>SHOOT IT</b> TO UPGRADE IT'],
  [7, 'AIRSTRIKE READY: PRESS <b>SPACE</b> OR TAP <b>✈</b>'], [24, 'EVERY ROBOT THAT <b>GETS PAST YOU</b> COSTS HP'], [40, 'SURVIVE THE SECTOR FOR A <b>SUPPLY DROP</b>']];   // aim assist may bend the rifle at most ~3.5°

export class Game {
  constructor({ scene, camera, env, hud, fx, input, supply, routePicker }) {
    Object.assign(this, { scene, camera, env, hud, fx, input, supply, routePicker });
    this.hero = { x: 0, vx: 0, hp: HERO.maxHp, cooldown: 0, visual: makeHero() };
    scene.add(this.hero.visual.root);
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16),
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uFlash: { value: 0 } },
        vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
          void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vP = position; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
        fragmentShader: `uniform float uTime; uniform float uFlash; varying vec3 vN; varying vec3 vV; varying vec3 vP;
          void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.5);
            float hex = step(0.92, fract((vP.y + uTime * 0.15) * 9.0)) * 0.35;
            float a = clamp(f * 0.9 + hex * f + uFlash, 0.0, 1.0);
            gl_FragColor = vec4(vec3(0.35, 1.3, 3.2) * (0.6 + f), a); }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    this.shield.scale.set(0.9, 1.15, 0.9); this.shield.visible = false; scene.add(this.shield);
    this.airstrike = createAirstrike(this);
    this.mod = route('highway');
    this.buddy = makeDroneBuddy(); this.buddy.root.visible = false; scene.add(this.buddy.root);
    this.enemies = []; this.gates = [];
    this.plasma = createPlasma(scene);
    this.state = 'menu';
    this.time = 0; this.shake = 0; this.damageFlash = 0; this.camX = 0;
    this.slowT = 0; this.slowK = 1; this.lowPulse = 0; this.heartT = 0; this.paused = false;
    this.resetRun();
  }

  // ------------------------------------------------------------ run / stats
  resetRun() {
    // permanent starting bonuses from requisitions
    this.run = { gate: { damage: 0.05 * meta.level('damage'), fireRate: 0, move: 0, maxHp: 10 * meta.level('hp'), armor: meta.level('armor'), regen: 0, crit: 0 }, perks: {}, reqs: [] };
    this.stats = computeStats(this.run.gate, this.run.perks);
    Object.assign(this.hero, { hp: this.stats.maxHp, x: 0, vx: 0, sinceHit: 99, heat: 0, overheat: 0, shieldT: 0, lastStandUsed: false, over: 0, turretT: 0, repulseT: 0, charge: 1 });
  }

  recalc() {
    const oldMax = this.stats.maxHp;
    this.stats = computeStats(this.run.gate, this.run.perks);
    const h = this.hero;
    if (this.stats.maxHp > oldMax) h.hp += this.stats.maxHp - oldMax;
    h.hp = Math.min(h.hp, this.stats.maxHp);
    this.hud.setHp(h.hp, this.stats.maxHp, h.over);
    this.hud.setBuild(this.run.perks, this.stats);
  }

  heal(n) { const h = this.hero; h.hp = Math.min(this.stats.maxHp, h.hp + n); this.hud.setHp(h.hp, this.stats.maxHp, h.over); }

  // ------------------------------------------------------------ flow
  newRun() {
    this.resetRun();
    this.kills = 0; this.leaks = 0; this.shots = 0; this.hits = 0; this.score = 0; this.shownScore = 0; this.streak = 0; this.streakT = 0;
    this.mod = route('highway');
    this.startSector(1);
  }

  startSector(n) {
    if (this.bossFight) { this.bossFight.dispose(); this.bossFight = null; }
    for (const e of this.enemies) if (!e.boss) { this.scene.remove(e.visual.root); e.visual.dispose(); }
    for (const g of this.gates) g.dispose();
    this.enemies.length = 0; this.gates.length = 0; this.fx.clear(); this.plasma.clear(); this.airstrike.clear();
    this.sector = n; this.sectorTime = 0; this.spawnTimer = 1.5; this.sectorKills = 0; this.sectorLeaks = 0; this.gateIdx = 0;
    this.hero.lastStandUsed = false; this.hero.shieldT = 0; this.hero.heat = 0; this.hero.overheat = 0;
    this.state = 'play';
    for (const id of ['menu', 'supply', 'route', 'dead']) this.hud.overlay(id, false);
    this.hud.show(true);
    this.hud.setSector(n); this.hud.setKills(this.kills);
    this.recalc();
    this.hud.setRoute(this.mod);
    this.bonusPicks = this.mod.bonusPick;
    if (this.mod.healNow) this.heal(this.stats.maxHp * this.mod.healNow);
    this.hud.callout(`SECTOR ${n}`, this.mod.id === 'highway' ? SECTOR_LINES[n - 1] || '' : `${this.mod.icon} ${this.mod.name}`);
    sfx.sting();
    music.play('battle'); music.setIntensity(n <= 2 ? 1 : n <= 5 ? 2 : 3); sfx.muffle(false);
    this.hints = n === 1 && meta.data.runs < 2 ? [...HINTS] : [];
  }

  sectorCleared() {
    this.state = 'clear';
    this.hud.callout('SECTOR CLEARED', 'SUPPLY DROP INBOUND');
    sfx.sting();
    if (this.sector >= SECTOR.count) {
      setTimeout(() => this.showEnd(true), 1200);
      return;
    }
    const draw = () => ({
      cards: drawCards(this.run.perks, meta.perkPool(), meta.slots()),
      req: Math.random() < 0.5 ? meta.roll(this.sector + 1) : null,      // a gold Requisition card half the time
    });
    const first = draw();
    const nextHp = Math.round((1 + SECTOR.hpGrowth * this.sector) * 100 - 100);
    let intel = `NEXT: SECTOR ${this.sector + 1} &nbsp;·&nbsp; ROBOT HP <b>+${nextHp}%</b> &nbsp;·&nbsp; DENSITY <b>+${Math.round(SECTOR.densityGrowth * this.sector * 100)}%</b>`;
    for (const t of newThreats(this.sector + 1)) intel += `<div class="threat">⚠ NEW THREAT: <b>${ENEMIES[t].name}</b> — ${ENEMIES[t].desc}</div>`;
    const summary = `SECTOR ${this.sector} &nbsp;·&nbsp; KILLS <b>${this.sectorKills}</b> &nbsp;·&nbsp; LEAKS <b>${this.sectorLeaks}</b> &nbsp;·&nbsp; HP <b>${Math.ceil(this.hero.hp)}/${this.stats.maxHp}</b>`;
    const next = this.sector + 1;
    // after the perk pick(s): choose the route for the next sector
    const chooseRoute = () => {
      const boss = BOSSES[next];
      const info = `SECTOR <b>${next}</b>` + (boss ? ` &nbsp;·&nbsp; <span class="bosswarn">⚠ ${boss.mini ? 'MINI-BOSS' : 'BOSS'} AT THE END: ${boss.name}</span>` : '');
      this.routePicker.open(rollRoutes(), info, (id) => {
        this.mod = route(id);
        this.startSector(next);
        if (this.reqNote) { this.hud.callout('REQUISITION SECURED', this.reqNote); this.reqNote = null; }
      });
    };
    const openSupply = (opts, bonus) => this.supply.open({
      ...opts, owned: this.run.perks, slots: meta.slots(), reroll: draw,
      summary: bonus ? `<b class="bonuspick">★ BONUS PICK</b> &nbsp;·&nbsp; ${this.mod.icon} ${this.mod.name} PAYS OUT` : summary, intel,
      pick: (id) => {
        this.run.perks[id] = (this.run.perks[id] || 0) + 1;
        this.recalc();
        if (id === 'body') this.heal(this.stats.maxHp);
        afterPick();
      },
      pickReq: (req) => {
        meta.grant(req); this.run.reqs.push(req);
        this.reqNote = `${meta.describe(req).name} · FROM NEXT RUN`;
        afterPick();
      },
    });
    const afterPick = () => {
      if (this.bonusPicks > 0) { this.bonusPicks--; setTimeout(() => openSupply(draw(), true), 150); }
      else setTimeout(chooseRoute, 150);
    };
    setTimeout(() => {
      if (this.state !== 'clear') return;
      this.hud.show(false);
      music.play('calm');
      openSupply(first, false);
    }, 1300);
  }

  die() {
    this.state = 'dead';
    sfx.death(); music.play('off');
    setTimeout(() => this.showEnd(false), 1400);
  }

  showEnd(won) {
    const acc = this.shots ? Math.round(this.hits / this.shots * 100) : 0;
    document.getElementById('deadTitle').innerHTML = won ? 'HIGHWAY<br><span>SURVIVED</span>' : 'MISSION<br><span>FAILED</span>';
    const build = Object.entries(this.run.perks).map(([id, l]) => `${PERKS[id].icon} ${PERKS[id].name}${PERKS[id].max > 1 ? ' ' + 'I'.repeat(l) : ''}`).join(' &nbsp; ') || 'NO PERKS';
    const beat = meta.record({ sector: this.sector, score: this.score, kills: this.kills, won });
    const reqs = this.run.reqs.map((r) => { const d = meta.describe(r); return `${d.icon} ${d.name}`; }).join(' &nbsp; ');
    document.getElementById('deadStats').innerHTML =
      `<div class="score">${this.score.toLocaleString('en')} <small>PTS</small>${beat.score ? ' <span class="newbest">NEW BEST!</span>' : ''}</div>` +
      `SECTOR <b>${this.sector}</b> &nbsp;·&nbsp; KILLS <b>${this.kills}</b> &nbsp;·&nbsp; LEAKS <b>${this.leaks}</b> &nbsp;·&nbsp; ACCURACY <b>${acc}%</b><div class="build">${build}</div>` +
      (reqs ? `<div class="reqs">REQUISITIONS SECURED: ${reqs}</div>` : '') +
      `<div class="metaline">${metaLine()}</div>`;
    document.getElementById('menuMeta').innerHTML = metaLine();
    this.hud.show(false); this.hud.overlay('dead', true);
    music.play(won ? 'calm' : 'menu');
  }

  setPaused(on) {
    if (on && this.state !== 'play') return;
    if (this.paused === on) return;
    this.paused = on;
    this.hud.overlay('pause', on);
    sfx.pause(); sfx.muffle(on);
  }

  // ------------------------------------------------------------ active ability
  addCharge(n) {
    const h = this.hero, was = h.charge;
    h.charge = Math.min(1, h.charge + n);
    if (was < 1 && h.charge >= 1) { sfx.ready(); this.hud.hint('✈ AIRSTRIKE READY — <b>SPACE</b>'); }
    this.hud.setAbility(h.charge, this.airstrike.active);
  }

  useAbility() {
    const h = this.hero;
    if (this.state !== 'play' || this.paused || h.charge < 1 || this.airstrike.active) return false;
    if (!this.airstrike.launch()) return false;
    h.charge = 0; this.hud.setAbility(0, true);
    return true;
  }

  slowmo(k, t) { this.slowK = Math.min(this.slowT > 0 ? this.slowK : 1, k); this.slowT = Math.max(this.slowT, t); }

  // ------------------------------------------------------------ spawning
  spawnEnemy(x, z, type = 'walker', noElite = false) {
    const cfg = ENEMIES[type], grow = 1 + SECTOR.hpGrowth * (this.sector - 1);
    const hp = Math.round(cfg.hp * grow * this.mod.hp);
    const visual = makeRobot(type);
    visual.root.position.set(x, 0, z);
    this.scene.add(visual.root);
    const e = { type, cfg, x, z, hp, maxHp: hp, walk: cfg.walk * rand(0.85, 1.2) * this.mod.walk, visual, dead: false,
      headY: cfg.headY, sway: rand(0, 6), burn: null, burnFloat: 0 };
    if (cfg.shield) e.shieldHp = e.maxShield = Math.round(cfg.shield * grow);
    if (type === 'mortar') Object.assign(e, { stopZ: rand(-34, -20), spits: 2, spitCd: 0.3, spitting: false });
    if (type === 'scout') e.zig = rand(1.6, 2.4);
    if (type === 'hopper') Object.assign(e, { hop: rand(0, 1), air: 0 });
    if (type === 'glitch') Object.assign(e, { blinkT: rand(1.5, 3), blinking: false });
    if (type === 'repair') e.healT = rand(0.8, 1.6);
    this.enemies.push(e);
    if (!noElite && this.sector >= 2 && ELITE.types.includes(type) && Math.random() < this.eliteChance()) this.makeElite(e);
    return e;
  }

  eliteChance() { return Math.min(0.4, (0.025 + 0.01 * (this.sector - 2)) * this.mod.elite); }

  makeElite(e, affix) {
    affix ||= Object.keys(AFFIX)[(Math.random() * 4) | 0];
    e.elite = affix;
    e.hp = e.maxHp = Math.round(e.maxHp * ELITE.hp);
    if (e.shieldHp) e.shieldHp = e.maxShield = Math.round(e.maxShield * 1.6);
    if (affix === 'swift') e.walk *= 1.6;
    e.headY *= 1.18;
    e.visual.root.scale.multiplyScalar(1.18);
    e.visual.elite(AFFIX[affix].col);
  }

  spawnWave() {
    const t = pickTemplate(this.sector);
    t.spawn(this, WORLD.spawnZ);
    if (Math.random() < 0.6) sfx.chatter();
    return t.threat;
  }

  // ------------------------------------------------------------ frame
  update(dt) {
    if (this.slowT > 0) { this.slowT -= dt; dt *= this.slowK; }        // hit-stop / slow motion on big kills
    this.time += dt;
    const playing = this.state === 'play';
    const scroll = this.state === 'dead' ? Math.max(0, WORLD.scroll * (1 - (this.time - this.deadAt))) : WORLD.scroll;
    this.env.update(dt, scroll, this.time);
    this.updateHero(dt, playing);
    if (playing) this.updateDirector(dt);
    this.updateGates(dt, scroll, playing);
    this.updateBullets(dt);
    this.updateEnemies(dt, scroll, playing);
    this.airstrike.update(dt);
    if (playing) this.hud.setAbility(this.hero.charge, this.airstrike.active);
    if (this.bossFight) { this.bossFight.update(dt, playing); if (!this.bossFight.done) this.hud.bossHp(this.bossFight.e.hp / this.bossFight.e.maxHp); }
    this.plasma.update(dt, this.hero.x, (amt, kind) => { if (playing) this.plasmaHit(amt, kind); }, this.fx);
    this.fx.update(dt, scroll);
    this.updateCamera(dt);
    if (this.state === 'play' || this.state === 'clear') this.hud.labels(this.enemies);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    if (playing) {
      if ((this.streakT -= dt) <= 0) this.streak = 0;
      if (this.shownScore !== this.score) { this.shownScore += Math.ceil((this.score - this.shownScore) * Math.min(1, dt * 8)); this.hud.setScore(this.shownScore); }
      // low HP: red pulse + heartbeat
      const k = this.hero.hp / this.stats.maxHp;
      this.lowPulse = k < 0.3 ? (0.3 - k) * 2.6 * (0.55 + 0.45 * Math.sin(this.time * 8)) : 0;
      if (k < 0.3 && (this.heartT -= dt) <= 0) { sfx.heartbeat(); this.heartT = 0.55 + k * 2; }
      if (this.hints.length && this.sectorTime >= this.hints[0][0]) this.hud.hint(this.hints.shift()[1]);
    } else this.lowPulse = 0;
  }

  updateHero(dt, playing) {
    const h = this.hero, inp = this.input, st = this.stats;
    const lim = WORLD.heroLimit;
    // Movement: the hero follows a target x with a critically damped step (no overshoot),
    // capped by move speed. Mouse/touch set the target directly; keys push it along.
    if (this.state === 'menu') inp.targetX = Math.sin(this.time * 0.6) * 2.5;
    else if (inp.keyDir) { inp.targetX = h.x + inp.keyDir * 1.5; this.keyHeld = true; }
    else if (this.keyHeld) { inp.targetX = h.x + h.vx * 0.04; this.keyHeld = false; }
    inp.targetX = clamp(inp.targetX, -lim, lim);
    const goal = this.state === 'dead' ? h.x : inp.targetX;
    const maxStep = st.moveSpeed * dt;
    const nx = clamp(h.x + clamp((goal - h.x) * (1 - Math.exp(-dt * 18)), -maxStep, maxStep), -lim, lim);
    h.vx = (nx - h.x) / Math.max(dt, 1e-4);
    h.x = nx;

    const v = h.visual;
    v.root.position.x = h.x;
    if (this.state === 'dead') { v.root.rotation.x = Math.max(v.root.rotation.x - dt * 3, -1.45); v.root.position.y = Math.max(-0.3, v.root.position.y - dt * 0.5); }
    else { v.root.rotation.x = 0; v.root.position.y = 0; }
    // aim assist: lock the most urgent robot inside a forward cone and lead the shot
    const target = playing ? this.pickTarget() : null;
    h.aimGoal = target ? this.leadAngle(target) : 0;
    h.aim = (h.aim || 0) + (h.aimGoal - (h.aim || 0)) * Math.min(1, dt * 20);
    v.setAim(h.aim);
    v.update(dt, this.state === 'dead' ? 0 : 1, h.vx / HERO.moveSpeed);

    // shield bubble
    if (st.shieldCd && h.shieldT > 0) h.shieldT -= dt;
    const shieldUp = playing && st.shieldCd > 0 && h.shieldT <= 0;
    this.shield.visible = shieldUp;
    this.shield.position.set(h.x, 1.05, 0);
    this.shield.material.uniforms.uTime.value = this.time;

    if (!playing) return;

    // sustain
    h.sinceHit += dt;
    const regen = st.regen + (h.sinceHit > 3 ? st.regenDelayed : 0);
    if (regen > 0 && h.hp < st.maxHp) { h.hp = Math.min(st.maxHp, h.hp + regen * dt); this.hud.setHp(h.hp, st.maxHp, h.over); }

    // overclock heat
    if (st.overclock) {
      if (h.overheat > 0) { h.overheat -= dt; if (h.overheat <= 0) h.heat = 0; }
      else h.heat = Math.max(0, h.heat - dt * 0.28);
      this.hud.setHeat(h.overheat > 0 ? 1 : h.heat, h.overheat > 0);
    } else this.hud.setHeat(-1);

    this.updateBuddy(dt);
    this.updateRepulsor(dt);

    // auto fire
    h.cooldown -= dt;
    if (h.overheat > 0) { h.cooldown = Math.max(h.cooldown, 0); return; }
    while (h.cooldown <= 0) {
      h.cooldown += 1 / st.fireRate;
      const m = v.muzzleWorld(), a = h.aimGoal;
      this.spawnBullet(m, a, st.damage);
      this.fx.casing(m.x + 0.05, m.y, m.z + 0.45);
      if (st.spread) {
        const [n, k] = st.spread;
        for (let i = 1; i <= n / 2; i++) for (const sgn of [-1, 1]) this.spawnBullet(m, a + sgn * i * 0.075, st.damage * k, k);
      }
      v.shoot(); sfx.shot();
      this.shake = Math.max(this.shake, 0.04);
      if (st.overclock) { h.heat += 0.04; if (h.heat >= 1) { h.overheat = 1.5; sfx.overheat(); this.hud.callout('', 'OVERHEATED'); break; } }
    }
  }

  // COMBAT DRONE perk: real aim at the closest robot, 4 shots/s
  updateBuddy(dt) {
    const h = this.hero, st = this.stats, b = this.buddy;
    b.root.visible = st.turret > 0;
    if (!st.turret) return;
    let best = null, bd = Infinity;
    for (const e of this.enemies) {
      if (e.dead || e.invuln || e.z > -1 || e.z < -48 || (e.air || 0) > 0.55) continue;
      const d = -e.z + Math.abs(e.x - h.x) * 2;
      if (d < bd) { bd = d; best = e; }
    }
    const from = b.muzzleWorld();
    let ang = 0;
    if (best) {
      const t = Math.max(0, from.z - best.z) / HERO.bulletSpeed;
      ang = Math.atan2(best.x + (best.vx || 0) * t - from.x, from.z - (best.z + (best.vz ?? WORLD.scroll) * t));
    }
    b.update(dt, h.x, ang);
    if ((h.turretT -= dt) <= 0 && best) {
      h.turretT = 0.25;
      from.y = 1.25;                                   // bullets travel at the shared hit height
      this.spawnBullet(from, ang, st.damage * st.turret, 0.9, 'drone');
      sfx.drone();
    }
  }

  // REPULSOR FIELD perk: when robots get close, blast them back
  updateRepulsor(dt) {
    const h = this.hero, st = this.stats;
    if (!st.repulsor) return;
    if ((h.repulseT -= dt) > 0) return;
    if (!this.enemies.some((e) => !e.dead && !e.boss && e.z > -9)) return;
    h.repulseT = st.repulsor;
    for (const e of [...this.enemies]) {
      if (e.dead || e.boss || e.z < -10) continue;
      e.z -= e.type === 'loader' ? 3 : 6;
      this.applyDamage(e, st.damage * 2);
      this.fx.sparks(e.x, 1, e.z, 3);
    }
    for (let x = -4; x <= 4; x += 2) this.fx.explosion(x, 0.8, -4.5, 2.2, 'shield');
    this.fx.explosion(h.x, 1.1, -0.5, 2.5, 'shield');
    this.shake = Math.max(this.shake, 0.3);
    sfx.repulse();
  }

  pickTarget() {
    const h = this.hero;
    let best = null, bestScore = Infinity;
    for (const e of this.enemies) {
      if (e.dead || e.z > -0.6 || e.z < -HERO.range + 4) continue;
      const dist = -e.z, dx = Math.abs(e.x - h.x);
      if (dx > 0.5 + dist * 0.012) continue;            // slight assist: only targets nearly in line (±0.5 m close, ±1.2 m at 60 m)
      const score = dist + dx * 7;                       // closest threats first, centred ones preferred
      if (score < bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  leadAngle(e) {
    const m = this.hero.visual.muzzleWorld();
    const t = Math.max(0, m.z - e.z) / HERO.bulletSpeed;
    const px = e.x + (e.vx || 0) * t, pz = e.z + (e.vz ?? WORLD.scroll) * t;
    return clamp(Math.atan2(px - m.x, m.z - pz), -AIM_MAX, AIM_MAX);
  }

  // k = strength relative to a full shot (drawn thinner/dimmer when weaker)
  spawnBullet(from, angle, dmg, k = 1, src = 'hero') {
    const sp = HERO.bulletSpeed;
    this.fx.fire(from, Math.sin(angle) * sp, -Math.cos(angle) * sp, k, src);
    const b = this.fx.tracers[this.fx.tracers.length - 1];
    b.dmg = dmg; b.travel = 0; b.pierce = this.stats.pierce; b.hitSet = null; b.counted = false; this.shots++;
  }

  updateDirector(dt) {
    this.sectorTime += dt;
    const k = this.sectorTime / SECTOR.duration;
    this.hud.setProgress(k, SECTOR.duration - this.sectorTime);
    if (this.gateIdx < GATE_TIMES.length && this.sectorTime >= GATE_TIMES[this.gateIdx]) {
      this.gateIdx++;
      this.gates.push(new Gate(this.scene, WORLD.spawnZ, rollGateOptions(this.sector, 0.15 * meta.level('gates') + this.mod.gates, this.hero.hp < this.stats.maxHp - 0.5), this.sector));
      this.spawnTimer = Math.max(this.spawnTimer, 1.2);
    }
    if (k < 1) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const threat = this.spawnWave();
        const interval = lerp(SECTOR.intervalStart, SECTOR.intervalEnd, k) / (1 + SECTOR.densityGrowth * (this.sector - 1)) / this.mod.density;
        this.spawnTimer = threat * interval * rand(0.8, 1.2);
      }
    } else if (this.bossFight && !this.bossFight.done) {
      // boss fight in progress
    } else if (!this.enemies.some((e) => !e.dead) && !this.gates.some((g) => !g.used)) {
      if (BOSSES[this.sector] && !this.bossFight) this.bossFight = new BossFight(this, this.sector);
      else this.sectorCleared();
    }
  }

  updateGates(dt, scroll, playing) {
    const h = this.hero;
    for (let i = this.gates.length - 1; i >= 0; i--) {
      const g = this.gates[i];
      g.update(dt, scroll);
      if (!g.used && g.z >= 0 && playing) {
        g.used = true;
        const p = g.panels[h.x < 0 ? 0 : 1], def = GATE_STATS[p.stat], val = g.value(p);
        if (p.stat === 'heal') this.heal(this.stats.maxHp * val);
        else if (p.stat === 'barrier') { h.over += val; this.hud.setHp(h.hp, this.stats.maxHp, h.over); }
        else { this.run.gate[p.stat] += val; this.recalc(); }
        this.hud.callout(`${def.icon} ${def.fmt(val)}`, def.name);
        this.hud.flash(def.cat === 'off' ? '#ff7a3a' : def.cat === 'def' ? '#4cc2ff' : '#7be06a');
        sfx.pickup();
        this.fx.explosion(p.mesh.position.x, 1.8, g.z, 1.2);
      }
      if (g.z > 12) { g.dispose(); this.gates.splice(i, 1); }
    }
  }

  updateBullets(dt) {
    const T = this.fx.tracers, W = WORLD.roadHalfWidth;
    for (let i = T.length - 1; i >= 0; i--) {
      const b = T[i], pz = b.z;
      b.x += b.vx * dt; b.z += b.vz * dt; b.travel += Math.hypot(b.vx, b.vz) * dt;
      let gone = false;
      // gates absorb bullets that cross their plane
      for (const g of this.gates) {
        if (!g.used && pz > g.z && b.z <= g.z && Math.abs(b.x) < W) {
          const side = b.x < 0 ? 0 : 1;
          if (g.panels[side].tier >= 3) { g.panels[side].flash = 0.4; continue; }   // maxed panels let shots through
          const r = g.hit(side);
          if (r === 'tier') { sfx.tierUp(); this.fx.explosion(b.x, 1.8, g.z, 0.8); }
          else sfx.clank();
          gone = true; break;
        }
      }
      if (!gone) {
        // all living enemies swept by this bullet this frame, nearest first
        const hitList = [];
        for (const e of this.enemies) {
          if (e.dead || (b.hitSet && b.hitSet.has(e)) || (e.air || 0) > 0.55) continue;   // pogo bots bounce over bullets
          const r = e.cfg.radius + 0.08 + this.stats.fat;
          if (Math.abs(b.x - e.x) < r && e.z + r >= b.z && e.z - r <= pz) hitList.push(e);
        }
        hitList.sort((a, c) => c.z - a.z);
        for (const e of hitList) {
          this.bulletHit(e, b);
          if (!b.counted) { b.counted = true; this.hits++; }
          if (b.pierce > 0) { b.pierce--; b.dmg *= 0.75; b.k *= 0.75; (b.hitSet ||= new Set()).add(e); }
          else { gone = true; break; }
        }
      }
      if (gone || b.travel > HERO.range) { T[i] = T[T.length - 1]; T.pop(); }
    }
  }

  dmgMult(e) {
    let m = 1;
    if (this.stats.berserker) m *= 1 + (1 - this.hero.hp / this.stats.maxHp);
    if (this.stats.exec > 1 && e.hp < e.maxHp * 0.3) m *= this.stats.exec;
    if (e.elite === 'armored') m *= 0.6;
    return m;
  }

  bulletHit(e, b) {
    const st = this.stats;
    if (e.invuln) { this.fx.sparks(b.x, b.y, e.z + 1, 3); sfx.clank(); return; }
    if (e.shieldHp > 0 && !(b.pierce > 0)) {     // steel shield: soaks normal bullets, piercing goes through
      e.shieldHp -= b.dmg;
      this.fx.sparks(b.x, b.y, e.z + 0.5, 4);
      this.hud.float(Math.round(b.dmg), e.x, e.headY - 0.2, e.z, 'shielded');
      sfx.clank();
      if (st.splash) this.splash(e, b, true);
      if (e.shieldHp <= 0) {
        e.visual.breakShield();
        this.fx.burst(e.x, 1.1, e.z + 0.4, 16, 'shard', 4, 0.1);
        this.fx.explosion(e.x, 1.1, e.z + 0.4, 0.9, 'shield');
        this.hud.float('SHIELD BROKEN', e.x, e.headY + 0.3, e.z, 'block');
        sfx.shieldPop();
      }
      return;
    }
    const exec = st.exec > 1 && e.hp < e.maxHp * 0.3;
    const crit = st.crit > 0 && Math.random() < st.crit;
    const dmg = b.dmg * this.dmgMult(e) * (crit ? 2.5 : 1);
    this.fx.sparks(b.x, b.y, e.z + 0.3, crit ? 8 : 3);
    this.fx.burst(b.x, b.y, e.z + 0.2, 2, 'scrap', 3, 0.05);
    this.hud.float(crit ? `${Math.round(dmg)}!` : Math.round(dmg), e.x, e.headY - 0.2 + (e.air || 0), e.z, exec || crit ? 'crit' : 'dmg');
    if (st.cryo) { e.slowT = 1.5; e.slow = st.cryo; if (Math.random() < 0.3) this.fx.burst(b.x, b.y, e.z + 0.2, 2, 'ice', 2.5, 0.05); }
    if (st.chain && Math.random() < st.chain[0]) this.chainArc(e, b.dmg * 0.5, st.chain[1]);
    if (st.burn) e.burn = { dps: Math.max(e.burn ? e.burn.dps : 0, b.dmg * st.burn), t: 3 };
    this.applyDamage(e, dmg);
    if (!e.dead && !e.boss && e.type !== 'loader') e.z -= 0.035 / e.cfg.scale;    // a little shove per hit
    if (st.splash) this.splash(e, b, false);
    sfx.hit();
  }

  // CHAIN LIGHTNING: jump from robot to robot, nearest first
  chainArc(from, dmg, jumps) {
    let cur = from;
    const hit = new Set([from]);
    for (let j = 0; j < jumps; j++) {
      let best = null, bd = 4.5 * 4.5;
      for (const o of this.enemies) {
        if (o.dead || hit.has(o) || o.invuln) continue;
        const dx = o.x - cur.x, dz = o.z - cur.z, d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = o; }
      }
      if (!best) break;
      hit.add(best);
      this.fx.arc({ x: cur.x, y: 1.3 + (cur.air || 0), z: cur.z }, { x: best.x, y: 1.3 + (best.air || 0), z: best.z });
      this.applyDamage(best, dmg * this.dmgMult(best));
      cur = best;
    }
    if (hit.size > 1) sfx.zap();
  }

  // explosive rounds: splash ignores shields (and hits the shield-bearer itself)
  splash(e, b, includeSelf) {
    const [k, r] = this.stats.splash;
    this.fx.explosion(e.x, 1.0, e.z, r * 0.8);
    sfx.pop();
    for (const o of [...this.enemies]) {
      if ((o === e && !includeSelf) || o.dead) continue;
      const dx = o.x - e.x, dz = o.z - e.z;
      if (dx * dx + dz * dz < r * r) this.applyDamage(o, b.dmg * k * this.dmgMult(o));
    }
  }

  applyDamage(e, dmg) {
    if (e.dead || e.invuln) return;
    e.hp -= dmg;
    e.visual.hit();
    if (e.hp <= 0) this.kill(e);
  }

  kill(e) {
    e.dead = true; this.kills++; this.sectorKills++;
    const base = e.boss ? this.bossFight.def.score : e.cfg.score * (e.elite ? ELITE.score : 1);
    this.score += Math.round(base * (1 + 0.25 * (this.sector - 1)) * this.mod.score);
    if (!e.boss) this.addCharge((e.cfg.score * CHARGE_PER_SCORE + (e.elite ? ELITE.charge : 0)) * this.mod.charge);
    if (e.elite) {
      this.hud.float(`★ ELITE +${Math.round(base * this.mod.score)}`, e.x, e.headY + 0.4, e.z, 'elite');
      if (e.elite === 'splitter') for (const sx of [-0.7, 0.7]) {
        this.spawnEnemy(clamp(e.x + sx, -WORLD.roadHalfWidth + 0.4, WORLD.roadHalfWidth - 0.4), e.z + 0.5, 'scout', true);
      }
    }
    if (this.state === 'play') {
      this.streak++; this.streakT = STREAK_GAP;
      const tier = STREAKS.findIndex(([n]) => n === this.streak);
      if (tier >= 0) {
        const bonus = STREAKS[tier][0] * 5 * this.sector;
        this.score += bonus;
        this.hud.streak(this.streak, STREAKS[tier][1], bonus);
        sfx.streak(tier);
      }
    }
    if (e.boss) this.slowmo(0.3, 1.2);
    else if (e.type === 'loader') this.slowmo(0.35, 0.15);
    this.hud.setKills(this.kills);
    this.fx.burst(e.x, 1.1, e.z, 12, 'scrap', 4.5, 0.1);
    this.fx.burst(e.x, 1.0, e.z, 8, 'bolts', 5, 0.05);
    this.fx.burst(e.x, 1.2, e.z, 4, 'paint', 4, 0.14, e.visual.paint);
    this.fx.sparks(e.x, 1.2, e.z, 8);
    if (this.stats.lifesteal) this.heal(this.stats.lifesteal);
    sfx.kill();
    if (e.boss) { this.bossFight.defeat(); return; }
    if (e.type === 'carrier') {
      this.fx.explosion(e.x, 1.0, e.z, 2.2, 'plasma');
      this.fx.burst(e.x, 1.0, e.z, 18, 'scrap', 6, 0.12);
      sfx.pop();
      for (let i = 0; i < e.cfg.spawns; i++) {
        const c = this.spawnEnemy(clamp(e.x + rand(-1.4, 1.4), -WORLD.roadHalfWidth + 0.4, WORLD.roadHalfWidth - 0.4), e.z + rand(-1, 1), 'drone');
        c.walk *= 1.3;
      }
    }
    if (e.type === 'loader') this.shake = Math.max(this.shake, 0.3);
    if (e.type === 'bomber') {                       // goes off and takes its neighbours with it
      const r = e.cfg.blast, dmg = 45 * (1 + SECTOR.hpGrowth * (this.sector - 1));
      this.fx.explosion(e.x, 0.8, e.z, r * 1.1); this.fx.explosion(e.x, 1.4, e.z, r * 0.6);
      this.fx.burst(e.x, 0.8, e.z, 16, 'scrap', 7, 0.1);
      this.shake = Math.max(this.shake, 0.3); sfx.boom();
      for (const o of [...this.enemies]) {
        if (o.dead || o === e || o.boss) continue;
        const dx = o.x - e.x, dz = o.z - e.z;
        if (dx * dx + dz * dz < r * r) { this.applyDamage(o, dmg); this.hud.float(Math.round(dmg), o.x, o.headY, o.z, 'burn'); }
      }
    }
  }

  // incendiary damage over time; returns true if it killed
  tickBurn(e, dt) {
    if (!e.burn || e.dead) return false;
    e.burn.t -= dt;
    const d = e.burn.dps * dt;
    e.burnFloat += d;
    if (Math.random() < dt * (e.boss ? 30 : 14)) this.fx.ember(e.x + (e.boss ? rand(-1.5, 1.5) : 0), rand(0.6, e.boss ? 5 : 1.8), e.z);
    if (e.burnFloat >= (e.boss ? 15 : 4)) { this.hud.float(Math.round(e.burnFloat), e.x, e.headY, e.z, 'burn'); e.burnFloat = 0; }
    e.hp -= d;
    if (e.burn.t <= 0) e.burn = null;
    if (e.hp <= 0) { this.kill(e); return true; }
    return false;
  }

  updateEnemies(dt, scroll, playing) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i], v = e.visual;
      if (e.boss) continue;                                // the BossFight drives its boss
      if (e.dead) {
        e.z += scroll * dt;
        v.root.position.z = e.z;
        if (v.die(dt) || e.z > 16) { this.scene.remove(v.root); v.dispose(); this.enemies.splice(i, 1); }
        continue;
      }
      if (this.tickBurn(e, dt)) continue;
      if (e.elite === 'regen' && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.04 * dt);
      e.sway += dt;
      let walk = e.walk, dx = Math.sin(e.sway * 0.7) * 0.15;
      if (e.type === 'scout') dx = Math.cos(e.sway * e.zig) * 2.6;
      if (e.type === 'hopper') {                          // hops forward; only hittable on the ground
        e.hop = (e.hop + dt / 0.95) % 1;
        e.air = e.hop < 0.62 ? Math.sin(Math.PI * e.hop / 0.62) * 1.5 : 0;
        walk = e.hop < 0.62 ? e.walk * 1.55 : 0; dx = 0;
        v.setHop(e.air);
      }
      if (e.type === 'glitch' && playing) this.updateGlitch(e, dt);
      if (e.type === 'repair' && playing) this.updateRepair(e, dt);
      let slowK = 1;                                      // cryo: slows the whole approach
      if (e.slowT > 0) { e.slowT -= dt; slowK = 1 - e.slow; if (!e.iced) { e.iced = true; v.freeze(1); } }
      else if (e.iced) { e.iced = false; v.freeze(0); }
      if (e.type === 'mortar' && playing) {
        if (!e.spitting && e.spits > 0 && e.z >= e.stopZ) e.spitting = true;
        if (e.spitting) {
          walk = 0;
          e.spitCd -= dt;
          if (e.spitCd <= 0.25 && !e.wound) { v.spit(); e.wound = true; }
          if (e.spitCd <= 0) {
            const tx = clamp(this.hero.x + this.hero.vx * 0.5, -WORLD.heroLimit, WORLD.heroLimit);
            const grow = 1 + SECTOR.leakGrowth * (this.sector - 1);
            this.plasma.launch(new THREE.Vector3(e.x, 2.0, e.z), tx, Math.round(e.cfg.plasma * grow), 6 * grow);
            sfx.spit();
            e.spits--; e.spitCd = 1.7; e.wound = false;
            if (e.spits <= 0) e.spitting = false;
          }
        }
      }
      e.vx = dx; e.vz = (scroll + walk) * slowK;
      e.z += e.vz * dt;
      e.x = clamp(e.x + dx * dt, -WORLD.roadHalfWidth + 0.4, WORLD.roadHalfWidth - 0.4);
      v.root.position.set(e.x, e.air || 0, e.z);
      v.update(dt, walk > 0 ? 1 : 0.15, dx);
      if (e.z >= WORLD.leakZ) {
        if (playing) this.leak(e);
        this.scene.remove(v.root); v.dispose(); this.enemies.splice(i, 1);
      }
    }
  }

  updateGlitch(e, dt) {
    e.blinkT -= dt;
    if (e.blinkT < 0.45 && !e.blinking) { e.blinking = true; e.visual.glitch(true); sfx.glitch(); }
    if (e.blinkT > 0) return;
    const H = WORLD.roadHalfWidth - 0.6;
    let nx = e.x;
    for (let k = 0; k < 8 && Math.abs(nx - e.x) < 2; k++) nx = rand(-H, H);
    this.fx.burst(e.x, 1.2, e.z, 8, 'plasma', 3, 0.06);
    this.fx.arc({ x: e.x, y: 1.2, z: e.z }, { x: nx, y: 1.2, z: e.z });
    e.x = nx;
    this.fx.explosion(e.x, 1.1, e.z, 0.8, 'plasma');
    e.visual.glitch(false); e.blinking = false; e.blinkT = rand(1.8, 3);
  }

  updateRepair(e, dt) {
    if ((e.healT -= dt) > 0) return;
    e.healT = 1.4;
    let any = false;
    for (const o of this.enemies) {
      if (o === e || o.dead || o.boss || o.hp >= o.maxHp) continue;
      const dx = o.x - e.x, dz = o.z - e.z;
      if (dx * dx + dz * dz > 4.5 * 4.5) continue;
      const n = Math.min(o.maxHp - o.hp, o.maxHp * e.cfg.heal);
      o.hp += n; any = true;
      this.fx.arc({ x: e.x, y: 1.45, z: e.z }, { x: o.x, y: 1.2 + (o.air || 0), z: o.z }, 'heal');
      this.hud.float(`+${Math.round(n)}`, o.x, o.headY, o.z, 'heal');
    }
    if (any) { this.fx.explosion(e.x, 1.45, e.z, 0.7, 'heal'); sfx.heal(); }
  }

  leak(e) {
    this.fx.burst(e.x, 0.8, e.z, 10, 'dust', 3, 0.12);
    const raw = Math.round(e.cfg.leak * (1 + SECTOR.leakGrowth * (this.sector - 1)));
    if (this.damageHero(raw)) { this.leaks++; this.sectorLeaks++; }
  }

  // Generic hit on the hero (leaks, boss attacks). Energy shield blocks it, armor shaves up to 65%.
  // Returns false if blocked.
  damageHero(raw, { armor = true, label = null } = {}) {
    const h = this.hero, st = this.stats;
    if (this.state !== 'play') return false;
    if (st.shieldCd && h.shieldT <= 0) {
      h.shieldT = st.shieldCd;
      this.fx.explosion(h.x, 1.1, 0, 1.6, 'shield');
      this.hud.float('BLOCKED', h.x, 2.4, 0, 'block');
      sfx.shieldPop();
      return false;
    }
    let dmg = armor ? Math.max(Math.ceil(raw * 0.35), raw - st.armor) : raw;   // armor can block at most 65%
    dmg = this.absorb(dmg);
    h.hp -= dmg; h.sinceHit = 0;
    if (h.hp <= 0 && st.lastStand && !h.lastStandUsed) {
      h.hp = 1; h.lastStandUsed = true;
      this.hud.callout('LAST STAND', 'NOT TODAY');
    }
    this.hud.setHp(h.hp, st.maxHp, h.over); this.hud.hurt();
    this.hud.float(label ? `${label} -${dmg}` : `-${dmg}`, h.x, 2.2, 0, 'leak');
    this.damageFlash = Math.min(1, this.damageFlash + 0.55);
    this.shake = Math.max(this.shake, 0.35);
    sfx.leak();
    if (h.hp <= 0) { this.deadAt = this.time; this.die(); }
    return true;
  }

  // overshield soaks damage before HP; returns what gets through
  absorb(dmg) {
    const h = this.hero;
    if (!h.over || dmg <= 0) return dmg;
    const a = Math.min(h.over, dmg);
    h.over -= a;
    if (a >= 1) this.hud.float(`🔷-${Math.round(a)}`, h.x - 0.6, 2.6, 0, 'shielded');
    this.hud.setHp(h.hp, this.stats.maxHp, h.over);
    return dmg - a;
  }

  plasmaHit(amount, kind) {
    const h = this.hero, st = this.stats;
    if (kind === 'direct' && st.shieldCd && h.shieldT <= 0) {
      h.shieldT = st.shieldCd; this.hud.float('BLOCKED', h.x, 2.4, 0, 'block'); sfx.shieldPop(); return;
    }
    amount = this.absorb(amount);                   // plasma ignores armor, not the overshield
    if (amount <= 0) return;
    h.hp -= amount; h.sinceHit = 0;
    h.plasmaFloat = (h.plasmaFloat || 0) + amount;
    if (kind === 'direct' || h.plasmaFloat >= 3) { this.hud.float(`-${Math.round(h.plasmaFloat)}`, h.x, 2.2, 0, 'plasma'); h.plasmaFloat = 0; }
    if (kind === 'direct') { this.damageFlash = Math.min(1, this.damageFlash + 0.5); this.shake = Math.max(this.shake, 0.3); this.hud.hurt(); sfx.leak(); }
    if (h.hp <= 0 && st.lastStand && !h.lastStandUsed) { h.hp = 1; h.lastStandUsed = true; this.hud.callout('LAST STAND', 'NOT TODAY'); }
    this.hud.setHp(h.hp, st.maxHp, h.over);
    if (h.hp <= 0 && this.state === 'play') { this.deadAt = this.time; this.die(); }
  }

  updateCamera(dt) {
    if (this.camOverride) { this.camOverride(this.camera, this); return; }   // debug/showcase hook
    const h = this.hero;
    this.camX += (h.x * 0.55 - this.camX) * Math.min(1, dt * 5);
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const s = this.shake * this.shake * 0.6;
    const menu = this.state === 'menu';
    const cx = menu ? Math.sin(this.time * 0.15) * 3 : this.camX;
    this.camera.position.set(cx + rand(-s, s), (menu ? 3.2 : 5.4) + rand(-s, s), menu ? 7.5 : 8.6);
    this.camera.lookAt(cx * 0.6, menu ? 1.6 : 0.9, -14);
  }
}

// one-line profile summary for the menu and end screen
export function metaLine() {
  const d = meta.data;
  const ups = Object.entries(d.up).map(([id, l]) => `${UPGRADES[id].icon}${l > 1 ? '×' + l : ''}`).join(' ');
  return `BEST <b>${d.best.score.toLocaleString('en')}</b> PTS &nbsp;·&nbsp; FURTHEST SECTOR <b>${d.best.sector || '–'}</b> &nbsp;·&nbsp; RUNS <b>${d.runs}</b>` +
    (d.wins ? ` &nbsp;·&nbsp; WINS <b>${d.wins}</b>` : '') +
    `<br>REQUISITIONS <b>${meta.owned()}/${meta.total()}</b> &nbsp;·&nbsp; PERK POOL <b>${meta.perkPool().length}/${Object.keys(PERKS).length}</b>${ups ? ' &nbsp;·&nbsp; ' + ups : ''}`;
}
