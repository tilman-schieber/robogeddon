import * as THREE from 'three';
import { P, bake, rbox, box, cyl, sphere } from '../render/modeling.js';
import { WORLD } from '../config.js';
import { sfx } from '../audio.js';

// Active ability: a cartoon jet screams over the road and carpet-bombs it from just ahead of the
// hero to the far end. Robots in each row of blasts take a big hit; a boss takes one hit.
//   const a = createAirstrike(game);  a.launch() -> bool   a.update(dt)   a.clear()

const ROW_START = -8, ROW_END = -46, ROW_STEP = 4.1, JET_SPEED = 46, ROW_HIT = 2.3;

function jetGeo() {
  const G = '#5c6a52', D = '#3c463a', W = '#e8e2d0';
  return bake([
    P(cyl(0.28, 0.2, 3.4, 12), G, [0, 0, 0], [Math.PI / 2, 0, 0]),
    P(cyl(0.02, 0.28, 0.9, 12), G, [0, 0, -2.1], [-Math.PI / 2, 0, 0]),
    P(sphere(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#7ab8d8', [0, 0.2, -0.9], [0, 0, 0], [1, 1, 2.2]),
    P(rbox(4.2, 0.08, 1.0, 0.03), D, [0, -0.02, 0.2]),
    P(rbox(1.6, 0.06, 0.55, 0.02), D, [0, 0.02, 1.55]),
    P(rbox(0.06, 0.8, 0.6, 0.02), D, [0, 0.42, 1.5], [0.3, 0, 0]),
    P(box(0.8, 0.09, 0.2), W, [-1.4, 0.03, 0.2]), P(box(0.8, 0.09, 0.2), W, [1.4, 0.03, 0.2]),   // stripes
    P(cyl(0.12, 0.12, 0.6, 8), '#2a2a2a', [-0.9, -0.2, 0.1], [Math.PI / 2, 0, 0]),             // bombs on pylons
    P(cyl(0.12, 0.12, 0.6, 8), '#2a2a2a', [0.9, -0.2, 0.1], [Math.PI / 2, 0, 0]),
  ]);
}

export function createAirstrike(game) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 });
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 3, 1), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const jet = new THREE.Group();
  jet.add(new THREE.Mesh(jetGeo(), mat));
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.4, 10).rotateX(-Math.PI / 2), flameMat);
  flame.position.z = 2.3; jet.add(flame);
  jet.visible = false; game.scene.add(jet);
  let run = null;

  return {
    get active() { return !!run; },
    launch() {
      if (run) return false;
      run = { z: 14, x: game.hero.x * 0.3, row: ROW_START, hitSet: new Set(), t: 0 };
      jet.visible = true; jet.position.set(run.x, 8, run.z);
      sfx.jet();
      game.hud.callout('AIRSTRIKE', 'INCOMING', 'warn');
      return true;
    },
    update(dt) {
      if (!run) return;
      run.t += dt;
      run.z -= JET_SPEED * dt;
      jet.position.set(run.x, 8 - Math.min(2.5, run.t * 4) + Math.sin(run.t * 9) * 0.05, run.z);
      jet.rotation.z = Math.sin(run.t * 3) * 0.12;
      flame.scale.setScalar(0.8 + Math.random() * 0.5);
      // bombs land a little behind the jet
      while (run.row >= ROW_END && run.z < run.row - 3) this.blast(run.row), run.row -= ROW_STEP;
      if (run.z < -110) { run = null; jet.visible = false; }
    },
    blast(z) {
      const g = game, st = g.stats, H = WORLD.roadHalfWidth - 0.8;
      const sz = z > -16 ? 1.6 : 2.4;
      for (const x of [-H, 0, H]) g.fx.explosion(x + (Math.random() - 0.5), 0.8, z + (Math.random() - 0.5), sz);
      g.fx.burst(0, 0.5, z, 14, 'scrap', 8, 0.14); g.fx.burst(0, 0.3, z, 10, 'dust', 6, 0.2);
      g.shake = Math.max(g.shake, z > -15 ? 0.45 : 0.25);
      sfx.pop();
      for (const e of [...g.enemies]) {
        const r = ROW_HIT + (e.boss ? e.cfg.radius : 0);
        if (e.dead || e.invuln || run.hitSet.has(e) || e.z < z - r || (e.z > z + r && z !== ROW_START)) continue;   // the first row also covers the robots right in front of you
        run.hitSet.add(e);
        const dmg = st.damage * (e.boss ? 30 : 14);
        g.applyDamage(e, dmg);
        g.hud.float(Math.round(dmg), e.x, e.headY, e.z, 'crit');
      }
    },
    clear() { run = null; jet.visible = false; },
  };
}
