import * as THREE from 'three';
import { P, bake, box, rbox, sphere, cyl, limb, lathe, rand, pick, solveTwoBone } from '../render/modeling.js';

// Procedural characters. Each body segment is one baked, vertex-coloured mesh hung on a
// joint group, so a character is ~12 draw calls and animates like a simple rig.
//
//   const h = makeHero();    h.update(dt, run, lateral);  h.shoot();  h.muzzleWorld()

export function seg(parent, geo, mat, pos = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  m.position.set(...pos);
  parent.add(m);
  return m;
}
export function joint(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
export const easeOut = (t) => 1 - (1 - t) * (1 - t);

// ======================================================================= HERO
const H = { uniform: '#4a5240', uniformDark: '#3a4034', vest: '#5a5a48', strap: '#2e2f2a', skin: '#c99a76', glove: '#24252a', boot: '#2a2420', helmet: '#4e5844', metal: '#26282c', metal2: '#3a3d42', accent: '#ff8a1a' };

function rifleGeo() {
  return bake([
    P(rbox(0.075, 0.11, 0.38, 0.015), H.metal, [0, 0, 0]),
    P(rbox(0.08, 0.085, 0.34, 0.02), H.metal2, [0, 0.005, -0.34]),
    P(box(0.03, 0.015, 0.6), H.metal, [0, 0.062, -0.18]),                 // top rail
    P(cyl(0.016, 0.016, 0.24, 8), H.metal, [0, 0.01, -0.62], [Math.PI / 2, 0, 0]),
    P(cyl(0.026, 0.026, 0.08, 8), H.metal, [0, 0.01, -0.76], [Math.PI / 2, 0, 0]),
    P(rbox(0.05, 0.2, 0.09, 0.012), H.metal2, [0, -0.13, -0.07], [0.28, 0, 0]),
    P(rbox(0.05, 0.13, 0.06, 0.012), H.metal, [0, -0.1, 0.1], [-0.35, 0, 0]),
    P(rbox(0.06, 0.12, 0.27, 0.02), H.metal2, [0, -0.025, 0.3]),
    P(cyl(0.032, 0.032, 0.2, 10), H.metal, [0, 0.11, -0.06], [Math.PI / 2, 0, 0]),
    P(cyl(0.036, 0.036, 0.04, 10), H.metal, [0, 0.11, -0.17], [Math.PI / 2, 0, 0]),
    P(box(0.018, 0.04, 0.04), H.metal, [0, 0.08, -0.06]),
  ]);
}

export function makeHero() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05 });
  const gunMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.65 });
  const glow = new THREE.MeshStandardMaterial({ color: '#331100', emissive: H.accent, emissiveIntensity: 3 });

  const root = new THREE.Group();
  const body = joint(root, 0, 0, 0);
  const hips = joint(body, 0, 0.98, 0);
  seg(hips, bake([
    P(rbox(0.36, 0.22, 0.24, 0.07), H.uniform, [0, -0.02, 0]),
    P(rbox(0.38, 0.06, 0.26, 0.02), H.strap, [0, 0.08, 0]),
    P(rbox(0.09, 0.11, 0.07, 0.02), H.vest, [0.2, 0.02, -0.04]),
    P(rbox(0.08, 0.13, 0.08, 0.02), H.vest, [-0.2, 0.0, 0.02]),
    P(rbox(0.06, 0.06, 0.04, 0.01), '#2a2a28', [0.06, 0.08, -0.135]),         // buckle
  ]), mat);

  const spine = joint(hips, 0, 0.1, 0);
  seg(spine, bake([
    P(lathe([[0.15, 0], [0.17, 0.08], [0.2, 0.22], [0.21, 0.34], [0.18, 0.44], [0.07, 0.5]]), H.uniform, [0, 0, 0], [0, 0, 0], [1, 1, 0.72]),
    P(rbox(0.43, 0.36, 0.33, 0.05), H.vest, [0, 0.26, 0]),                    // plate carrier
    P(rbox(0.11, 0.13, 0.07, 0.02), H.uniformDark, [-0.13, 0.19, -0.18]),
    P(rbox(0.11, 0.13, 0.07, 0.02), H.uniformDark, [0, 0.19, -0.18]),
    P(rbox(0.11, 0.13, 0.07, 0.02), H.uniformDark, [0.13, 0.19, -0.18]),
    P(rbox(0.12, 0.08, 0.05, 0.015), H.strap, [-0.11, 0.35, -0.175]),          // admin pouch
    P(rbox(0.09, 0.06, 0.36, 0.02), H.strap, [-0.17, 0.44, 0]),                 // shoulder straps
    P(rbox(0.09, 0.06, 0.36, 0.02), H.strap, [0.17, 0.44, 0]),
    P(rbox(0.26, 0.06, 0.12, 0.03), H.uniform, [0, 0.49, 0.02]),                // collar
    P(rbox(0.36, 0.42, 0.18, 0.05), '#4a4a3a', [0, 0.28, 0.25]),                // pack
    P(rbox(0.3, 0.12, 0.08, 0.03), '#3f3f32', [0, 0.18, 0.36]),
    P(cyl(0.06, 0.06, 0.38, 10), '#5a5442', [0, 0.53, 0.25], [0, 0, Math.PI / 2]), // bedroll
    P(rbox(0.07, 0.12, 0.05, 0.015), H.strap, [0.13, 0.34, -0.19]),             // radio
    P(cyl(0.006, 0.006, 0.4, 5), '#111', [0.15, 0.6, 0.3], [0.15, 0, -0.1]),     // antenna
  ]), mat);
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.035), glow); beacon.position.set(0.15, 0.4, 0.35); spine.add(beacon);

  const neck = joint(spine, 0, 0.5, 0);
  seg(neck, bake([
    P(cyl(0.06, 0.065, 0.1, 10), H.skin, [0, 0.03, 0]),
    P(sphere(0.115, 16, 12), H.skin, [0, 0.15, -0.01], [0, 0, 0], [0.95, 1.08, 1.02]),
    P(rbox(0.03, 0.045, 0.04, 0.012), H.skin, [0, 0.13, -0.12]),                 // nose
    P(sphere(0.016, 8, 6), '#1a1612', [-0.042, 0.165, -0.105]),
    P(sphere(0.016, 8, 6), '#1a1612', [0.042, 0.165, -0.105]),
    P(box(0.05, 0.012, 0.02), '#3a2a1e', [-0.042, 0.19, -0.105], [0, 0, 0.1]),
    P(box(0.05, 0.012, 0.02), '#3a2a1e', [0.042, 0.19, -0.105], [0, 0, -0.1]),
    P(sphere(0.03, 8, 6), H.skin, [-0.112, 0.15, 0], [0, 0, 0], [0.5, 1, 0.8]),
    P(sphere(0.03, 8, 6), H.skin, [0.112, 0.15, 0], [0, 0, 0], [0.5, 1, 0.8]),
    P(rbox(0.2, 0.07, 0.12, 0.03), '#3a3e36', [0, 0.06, -0.05]),                 // neck gaiter
    P(sphere(0.155, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), H.helmet, [0, 0.17, 0.0], [0, 0, 0], [1, 0.92, 1.1]),
    P(new THREE.TorusGeometry(0.152, 0.014, 6, 24), H.helmet, [0, 0.172, 0], [Math.PI / 2, 0, 0], [1, 1.1, 1]),
    P(rbox(0.22, 0.05, 0.05, 0.02), '#1d1e22', [0, 0.2, -0.14], [-0.15, 0, 0]),   // goggles on helmet
    P(rbox(0.06, 0.05, 0.04, 0.01), H.metal, [0, 0.27, -0.155]),                 // NVG mount
    P(rbox(0.012, 0.09, 0.02, 0.004), H.strap, [-0.1, 0.1, -0.06], [0, 0, 0.2]),  // chin strap
    P(rbox(0.012, 0.09, 0.02, 0.004), H.strap, [0.1, 0.1, -0.06], [0, 0, -0.2]),
  ]), mat);

  // arms are posed by IK onto the rifle
  const UA = 0.29, FA = 0.27;
  const armGeoU = bake([P(rbox(0.13, 0.12, 0.15, 0.04), H.vest, [0, -0.02, 0]), P(limb(0.068, 0.056, UA), H.uniform)]);
  const armGeoF = bake([
    P(limb(0.056, 0.048, FA - 0.05), H.uniform),
    P(cyl(0.06, 0.06, 0.05, 10), H.uniformDark, [0, -0.04, 0]),                  // rolled sleeve
    P(rbox(0.075, 0.1, 0.09, 0.03), H.glove, [0, -FA + 0.01, 0]),
  ]);
  const arms = [-1, 1].map((sx) => {
    const sh = joint(spine, sx * 0.235, 0.42, 0.0);
    seg(sh, armGeoU, mat);
    const el = joint(sh, 0, -UA, 0);
    seg(el, armGeoF, mat);
    return { sh, el, sx };
  });

  const rifle = joint(spine, 0.08, 0.33, -0.26);
  seg(rifle, rifleGeo(), gunMat);
  const muzzle = joint(rifle, 0, 0.01, -0.82);

  const legGeoT = bake([P(limb(0.09, 0.072, 0.44), H.uniform), P(rbox(0.09, 0.12, 0.06, 0.02), H.vest, [0.07, -0.18, 0])]);
  const legGeoS = bake([
    P(limb(0.068, 0.056, 0.4), H.uniform),
    P(rbox(0.11, 0.12, 0.06, 0.03), '#2c2e2a', [0, -0.02, -0.065]),             // knee pad
    P(rbox(0.12, 0.14, 0.27, 0.035), H.boot, [0, -0.42, -0.05]),
    P(box(0.125, 0.03, 0.28), '#151311', [0, -0.48, -0.05]),
  ]);
  const legs = [-1, 1].map((sx) => {
    const hip = joint(hips, sx * 0.1, -0.05, 0);
    seg(hip, legGeoT, mat);
    const knee = joint(hip, 0, -0.44, 0);
    seg(knee, legGeoS, mat);
    return { hip, knee };
  });

  let phase = 0, recoil = 0, lean = 0, aim = 0;
  const wp = new THREE.Vector3(), tR = new THREE.Vector3(), tL = new THREE.Vector3();
  const poleR = new THREE.Vector3(1, -1, 0.6).normalize(), poleL = new THREE.Vector3(-1, -1, 0.2).normalize();

  return {
    root,
    muzzleWorld() { return muzzle.getWorldPosition(wp); },
    shoot() { recoil = 1; },
    setAim(a) { aim = a; },     // yaw in radians, + = right
    update(dt, run = 1, lateral = 0) {
      phase += dt * 10.5 * run;
      const s = Math.sin(phase), c = Math.cos(phase);
      legs[0].hip.rotation.x = s * 0.75 * run; legs[1].hip.rotation.x = -s * 0.75 * run;
      legs[0].knee.rotation.x = -(Math.max(0, -c) * 1.25 * run + 0.08); legs[1].knee.rotation.x = -(Math.max(0, c) * 1.25 * run + 0.08);
      hips.position.y = 0.98 + Math.abs(s) * 0.06 * run - 0.03;
      lean += (lateral - lean) * Math.min(1, dt * 10);
      hips.rotation.set(0, s * 0.08 * run, -lean * 0.12);
      spine.rotation.set(-0.12 - recoil * 0.03, -s * 0.07 * run * 0.4 - aim, lean * 0.05);      // upper body steadies the aim
      neck.rotation.set(-0.05, 0, -lean * 0.05);
      recoil = Math.max(0, recoil - dt * 16);
      rifle.position.set(0.08, 0.33 + recoil * 0.01, -0.26 + recoil * 0.06);
      rifle.rotation.x = recoil * 0.07;
      // hands on grip and handguard
      tR.set(0, -0.1, 0.09).applyEuler(rifle.rotation).add(rifle.position);
      tL.set(0, -0.06, -0.36).applyEuler(rifle.rotation).add(rifle.position);
      solveTwoBone(arms[1].sh, arms[1].el, tR, UA, FA, poleR);
      solveTwoBone(arms[0].sh, arms[0].el, tL, UA, FA, poleL);
    },
  };
}


// ======================================================================= COMBAT DRONE (perk)
// A little quad-rotor that follows the hero and shoots. d.update(dt, x, aim) / d.muzzleWorld()
export function makeDroneBuddy() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 });
  const glowMat = new THREE.MeshStandardMaterial({ color: '#031', emissive: '#4aff8a', emissiveIntensity: 4 });
  const root = new THREE.Group();
  root.scale.setScalar(1.35);
  const body = new THREE.Group(); root.add(body);
  body.add(seg(body, bake([
    P(rbox(0.36, 0.14, 0.36, 0.05), H.uniform, [0, 0, 0]),
    P(rbox(0.2, 0.1, 0.2, 0.04), H.metal2, [0, 0.09, 0]),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([a, b]) => [
      P(box(0.2, 0.03, 0.03), H.metal, [a * 0.2, 0.02, b * 0.2], [0, a * b * Math.PI / 4, 0]),
      P(cyl(0.05, 0.05, 0.04, 10), H.metal, [a * 0.28, 0.04, b * 0.28]),
    ]),
    P(cyl(0.025, 0.03, 0.3, 8), H.metal, [0, -0.08, -0.18], [Math.PI / 2, 0, 0]),
    P(box(0.08, 0.02, 0.04), H.accent, [0, 0.075, 0.17]),
  ]), mat));
  body.add(new THREE.Mesh(bake([P(sphere(0.035, 8, 6), '#fff', [0, -0.02, -0.19])]), glowMat));
  const rotors = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => {
    const r = new THREE.Mesh(bake([P(box(0.2, 0.006, 0.025), '#111', [0, 0, 0])]), mat);
    r.position.set(a * 0.28, 0.07, b * 0.28); body.add(r); return r;
  });
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, -0.08, -0.34); body.add(muzzle);
  let t = 0;
  return {
    root,
    update(dt, x, aim) {
      t += dt;
      root.position.x += (x - 0.95 - root.position.x) * Math.min(1, dt * 6);
      root.position.y = 2.35 + Math.sin(t * 2.3) * 0.08;
      root.position.z = 0.3;
      body.rotation.set(0.12, -aim, Math.sin(t * 1.7) * 0.06);
      for (const r of rotors) r.rotation.y += dt * 40;
    },
    muzzleWorld(v = new THREE.Vector3()) { return muzzle.getWorldPosition(v); },
  };
}
