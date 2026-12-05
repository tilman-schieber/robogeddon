import * as THREE from 'three';
import { makeBoss } from './bosses.js';
import { carGeo } from '../render/props.js';
import { WORLD } from '../config.js';
import { sfx } from '../audio.js';
import { music } from '../music.js';

// Boss fights: end of sectors 4 and 8, mini-bosses at the end of sectors 2 and 6. The boss holds its distance and creeps closer; if it reaches
// the crush line it stomps the hero (an unavoidable DPS check) and backs off. Every attack is telegraphed:
//   slam   – shockwave down one half of the road (move to the other half)
//   throw  – a car lobbed at the hero, warning ring where it lands
//   barrage– plasma shells (reuses the mortar hazard)
//   laser  – a ground line tracks the hero, locks, then fires
//   summon – a horn blast and a wave of adds
// Phases at 2/3 and 1/3 HP make it creep faster, attack faster and chain attacks.

export const BOSSES = {
  2: {
    id: 'frank', mini: true, name: 'FORKLIFT FRANK', title: 'MIDDLE MANAGEMENT', hp: 1500, radius: 1.5, floatY: 5.5, crush: 18, score: 800,
    cd: [3.4, 2.9, 2.4], creep: [0.34, 0.42, 0.5],
    attacks: { slam: { w: 1, dmg: 14 }, summon: { w: 0.5 } },
    adds: (p) => [...Array(1 + p).fill('walker'), ...(p >= 3 ? ['scout', 'scout'] : [])],
    phaseLines: ['', 'FRANK IS STRESSED', 'FRANK SKIPPED LUNCH'],
  },
  4: {
    id: 'steve', name: 'BIG STEVE', title: 'THE JUNKYARD MECH', hp: 7200, radius: 2.2, floatY: 5.4, crush: 35, score: 2500,
    cd: [2.8, 2.3, 1.8], creep: [0.3, 0.38, 0.48],
    attacks: { slam: { w: 1, dmg: 24 }, throw: { w: 1, dmg: 28 }, summon: { w: 0.6 } },
    adds: (p) => [...Array(3 + p).fill('walker'), ...Array(p).fill('scout')],
    phaseLines: ['', 'STEVE IS ANNOYED', 'STEVE IS VERY ANNOYED'],
  },
  8: {
    id: 'motherboard', name: 'THE MOTHERBOARD', title: 'MOTHER OF ALL MACHINES', hp: 28000, radius: 2.8, floatY: 5.4, crush: 50, score: 10000,
    cd: [2.6, 2.1, 1.6], creep: [0.32, 0.4, 0.5],
    attacks: { barrage: { w: 1, dmg: 16 }, laser: { w: 1, dmg: 32 }, slam: { w: 0.7, dmg: 30 }, summon: { w: 0.6 } },
    adds: (p) => [...Array(8 + p * 3).fill('drone'), ...Array(p).fill('shieldbot')],
    phaseLines: ['', 'INSTALLING RAGE.EXE', 'OVERCLOCKING. VOIDING WARRANTY'],
  },
  6: {
    id: 'maude', mini: true, name: 'MORTAR MAUDE', title: 'SHE BROUGHT ARTILLERY', hp: 9000, radius: 1.3, floatY: 5.2, crush: 30, score: 4000,
    cd: [2.8, 2.3, 1.9], creep: [0.33, 0.4, 0.48],
    attacks: { barrage: { w: 1.2, dmg: 12 }, slam: { w: 0.7, dmg: 20 }, summon: { w: 0.6 } },
    adds: (p) => [...Array(1 + p).fill('hopper'), ...Array(p).fill('bomber'), 'walker'],
    phaseLines: ['', 'MAUDE IS RELOADING ANGRILY', 'MAUDE HAS NO CHILL'],
  },
};

const HOLD_Z = -30, CRUSH_Z = -9, HALF = WORLD.roadHalfWidth;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const v3 = new THREE.Vector3(), v4 = new THREE.Vector3();

// hazard-stripe texture for telegraphs
const stripeTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,60,30,0.35)'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(255,90,40,1)';
  for (let k = -2; k < 3; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 + 14, 0); g.lineTo(k * 32 + 78, 64); g.lineTo(k * 32 + 64, 64); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
})();
const ringGeo = new THREE.RingGeometry(1.55, 1.8, 40).rotateX(-Math.PI / 2);
const carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 });

export class BossFight {
  constructor(game, sector) {
    const def = BOSSES[sector];
    this.g = game; this.def = def;
    this.visual = makeBoss(def.id);
    game.scene.add(this.visual.root);
    this.e = {
      boss: true, type: 'boss', cfg: { radius: def.radius, name: def.name }, x: 0, z: -95, hp: def.hp, maxHp: def.hp,
      headY: def.floatY, visual: this.visual, dead: false, invuln: true, burn: null, burnFloat: 0, vx: 0, vz: 0,
    };
    game.enemies.push(this.e);
    this.state = 'enter'; this.phase = 1; this.atkT = 1.5; this.queue = []; this.cur = null; this.lastAtk = null;
    this.fx = [];            // live effect objects: { update(dt) -> done, dispose() }
    this.t = 0; this.done = false; this.boomT = 0;
    game.hud.boss(def);
    game.hud.callout(`⚠ ${def.mini ? 'MINI-BOSS' : def.name} ⚠`, def.mini ? `${def.name} · ${def.title}` : def.title, 'warn');
    sfx.alarm(); music.play('boss');
  }

  // ------------------------------------------------------------ per frame
  creep() { const e = this.e; return this.def.creep[this.phase - 1] * (e && e.slowT > 0 ? 1 - e.slow * 0.6 : 1); }

  update(dt, playing) {
    const g = this.g, e = this.e, v = this.visual;
    this.t += dt;
    for (let i = this.fx.length - 1; i >= 0; i--) if (this.fx[i].update(dt, playing)) { this.fx[i].dispose(); this.fx.splice(i, 1); }

    if (this.state === 'dying') {
      this.boomT -= dt;
      if (this.boomT <= 0 && this.t < 3.4) {
        this.boomT = rand(0.08, 0.2);
        const s = this.def.radius;
        g.fx.explosion(e.x + rand(-s, s), rand(1, 5), e.z + rand(-1, 1.5), rand(1.2, 2.4));
        g.fx.burst(e.x + rand(-s, s), rand(1, 4), e.z, 6, 'scrap', 7, 0.18);
        g.fx.burst(e.x, rand(1, 4), e.z, 3, 'paint', 6, 0.22, v.paint);
        sfx.pop(); g.shake = Math.max(g.shake, 0.25);
      }
      if (this.t > 3.4 && !this.bigBoom) {
        this.bigBoom = true;
        g.fx.explosion(e.x, 2.5, e.z, 6); g.fx.burst(e.x, 2, e.z, 40, 'scrap', 10, 0.25); g.fx.burst(e.x, 2, e.z, 30, 'bolts', 9, 0.08);
        g.shake = 0.8; sfx.boom();
      }
      if (v.die(dt)) { this.done = true; this.removeEntity(); }
      return;
    }

    g.tickBurn(e, dt);
    if (e.dead) return;

    // movement
    let walk = 1;
    if (this.state === 'enter') {
      e.z = Math.min(HOLD_Z, e.z + 10 * dt);
      if (e.z >= HOLD_Z) { this.state = 'fight'; this.atkT = 1.2; e.invuln = false; }
    } else if (this.state === 'retreat') {
      e.z += (HOLD_Z - e.z) * Math.min(1, dt * 2.2);
      walk = -0.6;
      if (e.z < HOLD_Z + 0.5) this.state = 'fight';
    } else if (this.state === 'fight' && playing) {
      e.z += this.creep() * dt;
    }
    if (e.slowT > 0) e.slowT -= dt;                    // cryo rounds slow the creep
    e.vz = this.state === 'fight' ? this.creep() : 0;
    const tx = clamp(g.hero.x * 0.45, -1.6, 1.6);
    e.vx = (tx - e.x) * 0.5; e.x += e.vx * dt;
    v.root.position.set(e.x, 0, e.z);
    v.update(dt, Math.abs(walk) * (v.acting ? 0.35 : 1));

    if (!playing || this.state !== 'fight') return;

    // phases
    const k = e.hp / e.maxHp;
    const want = k < 1 / 3 ? 3 : k < 2 / 3 ? 2 : 1;
    if (want > this.phase) {
      this.phase = want;
      g.hud.callout(`PHASE ${want}`, this.def.phaseLines[want - 1], 'warn');
      g.hud.bossPhase(want);
      v.mood('angry');
      this.queue.unshift(() => this.summon());
    }

    // crush check: it reached you
    if (e.z >= CRUSH_Z && !this.cur) { this.cur = this.crush(); return; }

    // attacks
    if (this.cur) { if (this.cur.update(dt)) this.cur = null; return; }
    if (this.queue.length) { this.cur = this.queue.shift()(); return; }
    this.atkT -= dt;
    if (this.atkT > 0) return;
    this.atkT = this.def.cd[this.phase - 1] * rand(0.85, 1.15);
    this.cur = this.pickAttack();
  }

  pickAttack() {
    const A = this.def.attacks, ids = Object.keys(A).filter((id) => id !== this.lastAtk);
    const tot = ids.reduce((s, id) => s + A[id].w, 0);
    let r = Math.random() * tot, id = ids[0];
    for (const i of ids) { r -= A[i].w; if (r <= 0) { id = i; break; } }
    this.lastAtk = id;
    const h = this.g.hero, side = h.x >= 0 ? 1 : -1, p = this.phase;
    switch (id) {
      case 'slam':
        if (p >= 2) this.queue.push(() => this.slam(-side, 0.7));
        return this.slam(side, 1.1);
      case 'throw':
        if (p >= 2) this.queue.push(() => this.throwCar(0.55));
        if (p >= 3) this.queue.push(() => this.throwCar(0.55));
        return this.throwCar(0.9);
      case 'barrage': return this.barrage(p === 1 ? 3 : p === 2 ? 4 : 6);
      case 'laser': return this.laser(p >= 3 ? 2 : 1);
      default: return this.summon();
    }
  }

  // a scripted attack is a list of timed steps
  script(steps) {
    let t = 0, i = 0;
    return { update: (dt) => { t += dt; while (i < steps.length && t >= steps[i][0]) steps[i++][1](); return i >= steps.length; } };
  }

  // ------------------------------------------------------------ attacks
  slam(side, W) {
    const g = this.g, e = this.e, v = this.visual, def = this.def.attacks.slam;
    // telegraph: hazard stripes over the threatened half of the road, boss to hero
    const len = 2 - (e.z + 1.5), cz = (e.z + 1.5 + 2) / 2;
    const mat = new THREE.MeshBasicMaterial({ map: stripeTex.clone(), color: new THREE.Color(1.6, 0.6, 0.4), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    mat.map.needsUpdate = true; mat.map.repeat.set(3, len / 2);
    const tele = new THREE.Mesh(new THREE.PlaneGeometry(HALF + 0.5, len).rotateX(-Math.PI / 2), mat);
    tele.position.set(side * (HALF + 0.5) / 2 - side * 0.5, 0.05, cz);
    g.scene.add(tele);
    let tt = 0, wave = null;
    const self = this;
    this.fx.push({
      update(dt) {
        tt += dt;
        mat.map.offset.y -= dt * 1.5;
        mat.opacity = wave ? Math.max(0, mat.opacity - dt * 2) : Math.min(0.9, tt * 3) * (0.6 + 0.4 * Math.abs(Math.sin(tt * 9)));
        return wave ? wave.z > 3 && mat.opacity <= 0 : tt > W + 4;
      },
      dispose() { g.scene.remove(tele); tele.geometry.dispose(); mat.map.dispose(); mat.dispose(); },
    });
    v.act('slam', W, 0.6);
    sfx.whoosh();
    return this.script([[W, () => {
      sfx.boom(); g.shake = Math.max(g.shake, 0.5);
      const x0 = side * HALF / 2;
      g.fx.explosion(e.x + side * 1.2, 0.5, e.z + 1.5, 2.2);
      g.fx.burst(e.x, 0.3, e.z + 1.5, 20, 'dust', 7, 0.2);
      wave = { z: e.z + 1.5, hit: false };
      const wmat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.6, 0.5), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
      const wmesh = new THREE.Mesh(new THREE.BoxGeometry(HALF + 0.5, 0.9, 0.5), wmat);
      wmesh.position.set(tele.position.x, 0.45, wave.z);
      g.scene.add(wmesh);
      self.fx.push({
        update(dt, playing) {
          const pz = wave.z; wave.z += 26 * dt; wmesh.position.z = wave.z;
          wmesh.scale.y = 0.8 + Math.random() * 0.5;
          for (let i = 0; i < 3; i++) g.fx.burst(x0 + rand(-HALF / 2, HALF / 2), 0.2, wave.z, 1, 'dust', 4, 0.16);
          if (Math.random() < dt * 20) g.fx.burst(x0 + rand(-2, 2), 0.2, wave.z, 1, 'scrap', 5, 0.12);
          if (!wave.hit && pz < 0 && wave.z >= 0) {
            wave.hit = true;
            const hx = g.hero.x;
            if (playing && (side > 0 ? hx > -0.5 : hx < 0.5)) g.damageHero(def.dmg, { label: 'SHOCKWAVE' });
          }
          return wave.z > 4;
        },
        dispose() { g.scene.remove(wmesh); wmesh.geometry.dispose(); wmat.dispose(); },
      });
    }], [W + 0.9, () => {}]]);
  }

  throwCar(W) {
    const g = this.g, v = this.visual, dmg = this.def.attacks.throw.dmg, self = this;
    v.act('throw', W, 0.5); v.holdCar(true);
    return this.script([[W * 0.5, () => sfx.whoosh()], [W + 0.08, () => {
      v.holdCar(false);
      const h = g.hero;
      const tx = clamp(h.x + h.vx * 0.35 + rand(-0.4, 0.4), -WORLD.heroLimit, WORLD.heroLimit), tz = 0.3;
      const from = v.handWorld(1, new THREE.Vector3());
      const T = 1.25, G = 16;
      const car = new THREE.Mesh(carGeo({ paint: ['#3a6a9a', '#c8a030', '#5a8a4a', '#a83a32'][(Math.random() * 4) | 0] }), carMat);
      car.castShadow = true; car.scale.setScalar(0.72); g.scene.add(car);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, 1.2, 0.4), transparent: true, depthWrite: false }));
      ring.position.set(tx, 0.05, tz); g.scene.add(ring);
      const s = { x: from.x, y: from.y, z: from.z, vx: (tx - from.x) / T, vz: (tz - from.z) / T, vy: (0.4 - from.y + 0.5 * G * T * T) / T, t: 0, landed: false, rx: rand(-4, 4), ry: rand(-3, 3) };
      self.fx.push({
        update(dt, playing) {
          s.t += dt;
          if (!s.landed) {
            s.x += s.vx * dt; s.z += s.vz * dt; s.vy -= G * dt; s.y += s.vy * dt;
            car.rotation.x += s.rx * dt; car.rotation.y += s.ry * dt;
            ring.material.opacity = 0.4 + 0.5 * Math.abs(Math.sin(s.t * 12)); ring.scale.setScalar(1.2 - 0.2 * s.t / T);
            if (s.t >= T) {
              s.landed = true; s.y = 0; s.vy = 3; s.vz = WORLD.scroll; s.vx = 0;
              g.scene.remove(ring); ring.material.dispose();
              g.fx.explosion(tx, 0.8, tz, 2.6); g.fx.burst(tx, 0.6, tz, 18, 'scrap', 7, 0.14); g.fx.burst(tx, 0.4, tz, 14, 'dust', 6, 0.2);
              g.shake = Math.max(g.shake, 0.55); sfx.boom();
              if (playing && Math.abs(g.hero.x - tx) < 1.8) g.damageHero(dmg, { label: 'CAR!' });
            }
          } else {                       // the wreck bounces once and scrolls away, burning
            s.vy -= G * dt; s.y = Math.max(0, s.y + s.vy * dt); if (s.y === 0) s.vy = 0;
            s.z += WORLD.scroll * dt;
            car.rotation.x *= 1 - Math.min(1, dt * 6); car.rotation.z = Math.PI * (s.y > 0 ? 0.1 : 1);
            if (Math.random() < dt * 20) g.fx.ember(s.x + rand(-0.8, 0.8), 0.8, s.z);
          }
          car.position.set(s.x, s.y + (s.landed ? 0.9 : 0), s.z);
          return s.landed && s.z > 16;
        },
        dispose() { g.scene.remove(car); car.geometry.dispose(); if (!s.landed) { g.scene.remove(ring); ring.material.dispose(); } },
      });
    }], [W + 0.6, () => {}]]);
  }

  barrage(n) {
    const g = this.g, v = this.visual, dmg = this.def.attacks.barrage.dmg;
    v.act('fire', 0.4 + n * 0.32, 0.2);
    const steps = [];
    for (let i = 0; i < n; i++) steps.push([0.45 + i * 0.32, () => {
      const side = i % 2 ? 1 : -1, h = g.hero;
      v.recoil(side);
      const from = v.handWorld(side, new THREE.Vector3());
      const tx = clamp(i === 0 ? h.x + h.vx * 0.5 : h.x + rand(-2.6, 2.6), -WORLD.heroLimit, WORLD.heroLimit);
      g.plasma.launch(from, tx, dmg, 7);
      g.fx.explosion(from.x, from.y, from.z, 0.7, 'plasma');
      sfx.spit();
    }]);
    steps.push([0.6 + n * 0.32, () => {}]);
    return this.script(steps);
  }

  laser(count) {
    const g = this.g, e = this.e, v = this.visual, dmg = this.def.attacks.laser.dmg, self = this;
    v.act('laser', 2.2, 0.3);
    sfx.laserCharge();
    for (let i = 0; i < count; i++) {
      const lag = i ? 1.4 : 3.2, lockAt = 1.3 + i * 0.45, fireAt = lockAt + 0.4;
      let lx = g.hero.x + (i ? (g.hero.x > 0 ? -2.5 : 2.5) : 0), tt = 0, fired = false;
      const len = 2 - (e.z + 2);
      const lmat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.6, 0.4), transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
      const line = new THREE.Mesh(new THREE.PlaneGeometry(1, len).rotateX(-Math.PI / 2), lmat);
      line.position.set(lx, 0.06, (e.z + 2 + 2) / 2); line.scale.x = 0.12;
      g.scene.add(line);
      const bmat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.1, 0.9), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1, 10, 1, true).rotateX(Math.PI / 2), bmat);
      g.scene.add(beam);
      this.fx.push({
        update(dt, playing) {
          tt += dt;
          if (tt < lockAt) { lx += (g.hero.x - lx) * Math.min(1, dt * lag); lmat.opacity = 0.35 + 0.25 * Math.sin(tt * 20); }
          else if (tt < fireAt) { line.scale.x = 0.12 + (tt - lockAt) / 0.4 * 1.4; lmat.opacity = Math.random() < 0.5 ? 0.9 : 0.3; }
          else if (!fired) {
            fired = true; sfx.laser(); g.shake = Math.max(g.shake, 0.35);
            if (playing && Math.abs(g.hero.x - lx) < 0.8) g.damageHero(dmg, { label: 'ZAPPED' });
          }
          line.position.x = lx;
          if (fired) {
            const k = Math.max(0, 1 - (tt - fireAt) / 0.45);
            v.eyeWorld(v3); v4.set(lx, 0.1, 1.5);
            beam.position.copy(v3).add(v4).multiplyScalar(0.5); beam.lookAt(v4);
            beam.scale.set(0.5 + k, 0.5 + k, v3.distanceTo(v4));
            bmat.opacity = k; lmat.opacity = k;
            if (Math.random() < 0.6) g.fx.burst(lx + rand(-0.3, 0.3), 0.1, rand(-10, 1), 1, 'scrap', 4, 0.06);
            if (Math.random() < 0.5) g.fx.sparks(lx, 0.1, rand(-8, 1), 3);
            return k <= 0;
          }
          return false;
        },
        dispose() { for (const m of [line, beam]) { g.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } },
      });
    }
    return this.script([[1.75 + count * 0.45 + 0.5, () => {}]]);
  }

  summon() {
    const g = this.g, e = this.e, v = this.visual, list = this.def.adds(this.phase);
    v.act('roar', 1.2, 0.3);
    sfx.horn();
    return this.script([[0.6, () => {
      const H = HALF - 0.6;
      list.forEach((type, i) => {
        const a = g.spawnEnemy(clamp(rand(-H, H), -H, H), e.z + 2.5 + (type === 'drone' ? rand(0, 3) : (i % 3) * 1.5), type);
        a.walk *= type === 'drone' ? 1 : 0.9;
      });
      sfx.chatter();
    }], [1.5, () => {}]]);
  }

  crush() {
    const g = this.g, v = this.visual;
    g.hud.callout('TOO CLOSE!', 'IT REACHED YOU — HIT HARDER', 'warn');
    v.act('slam', 0.8, 0.5);
    return this.script([[0.8, () => {
      sfx.boom(); g.shake = 0.9;
      g.fx.explosion(g.hero.x, 0.6, -1, 3); g.fx.burst(g.hero.x, 0.4, -1, 24, 'dust', 8, 0.2);
      if (this.g.state === 'play') g.damageHero(this.def.crush, { label: 'CRUSHED', armor: false });
    }], [1.3, () => { this.state = 'retreat'; }]]);
  }

  // ------------------------------------------------------------ end
  defeat() {
    const g = this.g;
    this.state = 'dying'; this.t = 0; this.cur = null; this.queue.length = 0;
    for (const f of this.fx) f.dispose(); this.fx.length = 0;
    g.plasma.clear();
    g.hud.boss(null);
    g.hud.callout(`${this.def.name}`, 'HAS BEEN SCRAPPED');
    sfx.bossDown(); music.play('off');
    // every remaining robot powers down with its boss
    for (const o of g.enemies) if (!o.dead && !o.boss) g.kill(o);
  }

  removeEntity() {
    const g = this.g, i = g.enemies.indexOf(this.e);
    if (i >= 0) g.enemies.splice(i, 1);
    g.scene.remove(this.visual.root); this.visual.dispose();
  }

  dispose() {
    for (const f of this.fx) f.dispose(); this.fx.length = 0;
    if (!this.done) this.removeEntity();
    this.g.hud.boss(null);
  }
}
