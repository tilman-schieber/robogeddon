import * as THREE from 'three';
import { P, bake, box, rbox, sphere, cyl, limb, lathe, rand, pick } from '../render/modeling.js';
import { seg, joint, easeOut } from './characters.js';
import { ENEMIES } from '../config.js';

// Procedural robots. Same contract the game expects from every enemy visual:
//   const v = makeRobot(kind);  v.update(dt, speed, lateral);  v.hit();  v.die(dt) -> done?;  v.dispose()
//   shieldbot: v.breakShield()   mortar: v.spit()   v.paint = body colour (for debris)
// Models face -Z; the root is turned to face the player (+Z).
// Joint signs: spine.x < 0 leans forward, shoulder.x > 0 raises arms forward, hip.x > 0 swings leg forward, knee.x < 0 bends.

const DARK = '#24262a', DARK2 = '#3a3d42', STEEL = '#8a8e94', TRIM = '#e2dccb', SLOT = '#121416', RUST = '#7a4426';
const PAINT = {
  walker: ['#c8572a', '#3d7a8c', '#c8a030', '#a83a32', '#5a6e9a', '#6a8a4a'],
  scout: ['#e8b818', '#e87a18', '#3aa0c8', '#d84a6a'],
  drone: ['#4a5058', '#5a5048', '#3a4a50'],
  loader: ['#e8a818'],
  shieldbot: ['#2a3a5a', '#2e3848'],
  mortar: ['#6a7a3a', '#7a6a40'],
  carrier: ['#6a4a8a', '#3a6a7a', '#8a4a4a'],
  glitch: ['#c43aa8', '#2ab8c8', '#7a3ac8'],
  bomber: ['#22242a', '#1e2838'],
  hopper: ['#3aa86a', '#e8682a', '#d8c02a'],
  repair: ['#e8ece4'],
};
const EYE = { scout: '#ffaa1a', loader: '#ffaa1a', bomber: '#ffb02a', repair: '#3affb0', glitch: '#ff3ad8' };

// shared glowing materials (bloom does the rest)
const plasmaMat = new THREE.MeshStandardMaterial({ color: '#200830', emissive: '#c45aff', emissiveIntensity: 3 });
const blueMat = new THREE.MeshStandardMaterial({ color: '#081830', emissive: '#4ab8ff', emissiveIntensity: 4 });

const flat = (r, at, s = 0.5) => P(sphere(r, 12, 8), '#fff', at, [0, 0, 0], [1, 1, s]);           // a lens facing -Z
const bezel = (r, at) => P(cyl(r, r, 0.04, 16), DARK, at, [Math.PI / 2, 0, 0]);
const rivets = (w, h, z, y0) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => P(sphere(0.014, 6, 4), STEEL, [a * w / 2, y0 + b * h / 2, z]));
const glow = (parts, mat) => { const m = new THREE.Mesh(bake(parts), mat); return m; };

// ---------------------------------------------------------------- heads (parts in neck space)
const HEADS = {
  tv(H, E, c) {
    H.push(P(cyl(0.05, 0.06, 0.1, 8), DARK, [0, 0.03, 0]));
    H.push(P(rbox(0.3, 0.24, 0.26, 0.05), c.paint, [0, 0.17, 0], [0, 0, 0], [1, 1, 1], 0.025));
    H.push(P(rbox(0.25, 0.18, 0.02, 0.01), SLOT, [0, 0.17, -0.13]));
    if (c.twin) { for (const x of [-0.06, 0.06]) { H.push(bezel(0.045, [x, 0.19, -0.14])); E.push(flat(0.032, [x, 0.19, -0.155])); } }
    else { H.push(bezel(0.07, [0, 0.19, -0.14])); E.push(flat(0.05, [0, 0.19, -0.155])); }
    for (let k = 0; k < 3; k++) H.push(P(box(0.1, 0.012, 0.01), TRIM, [0, 0.1 + k * 0.022, -0.142]));
    for (const x of [-0.165, 0.165]) H.push(P(cyl(0.04, 0.04, 0.05, 10), DARK2, [x, 0.17, 0], [0, 0, Math.PI / 2]));
    const ax = pick([-0.08, 0.08]);
    H.push(P(cyl(0.008, 0.008, 0.18, 5), DARK, [ax, 0.37, 0.02], [0, 0, rand(-0.25, 0.25)]));
    E.push(P(sphere(0.022, 8, 6), '#fff', [ax, 0.46, 0.02]));
  },
  helmet(H, E, c) {
    H.push(P(cyl(0.05, 0.06, 0.1, 8), DARK, [0, 0.03, 0]));
    H.push(P(rbox(0.22, 0.13, 0.2, 0.04), DARK2, [0, 0.1, 0]));
    H.push(P(sphere(0.16, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), c.paint, [0, 0.12, 0], [0, 0, 0], [1, 1.05, 1.12], 0.02));
    H.push(P(box(0.035, 0.04, 0.3), TRIM, [0, 0.27, 0.01]));
    H.push(P(rbox(0.28, 0.075, 0.04, 0.015), SLOT, [0, 0.16, -0.16], [-0.1, 0, 0]));
    E.push(P(rbox(0.24, 0.035, 0.02, 0.01), '#fff', [0, 0.16, -0.18], [-0.1, 0, 0]));
    for (let k = 0; k < 4; k++) H.push(P(box(0.012, 0.05, 0.01), STEEL, [-0.045 + k * 0.03, 0.06, -0.12]));
  },
  sunk(H, E, c) {
    H.push(P(rbox(0.28, 0.17, 0.24, 0.04), c.paint, [0, 0.06, -0.05]));
    H.push(P(rbox(0.22, 0.07, 0.03, 0.01), SLOT, [0, 0.07, -0.17]));
    E.push(P(box(0.18, 0.03, 0.02), '#fff', [0, 0.07, -0.185]));
    for (const x of [-0.08, -0.027, 0.027, 0.08]) H.push(P(box(0.014, 0.15, 0.014), DARK, [x, 0.06, -0.2]));
    H.push(P(cyl(0.045, 0.055, 0.03, 10), DARK, [0.08, 0.16, 0]));
    E.push(P(cyl(0.035, 0.04, 0.06, 10), '#fff', [0.08, 0.2, 0]));                 // beacon
  },
  scope(H, E, c) {
    H.push(P(cyl(0.05, 0.06, 0.1, 8), DARK, [0, 0.03, 0]));
    H.push(P(cyl(0.095, 0.095, 0.26, 14), c.paint, [0, 0.15, 0], [Math.PI / 2, 0, 0], [1, 1, 1], 0.02));
    H.push(P(cyl(0.085, 0.07, 0.05, 14), DARK, [0, 0.15, -0.14], [Math.PI / 2, 0, 0]));
    E.push(flat(0.055, [0, 0.15, -0.165]));
    for (const x of [-1, 1]) H.push(P(box(0.02, 0.1, 0.14), DARK2, [x * 0.105, 0.17, 0.03]));
    H.push(P(cyl(0.006, 0.006, 0.14, 5), DARK, [-0.05, 0.28, 0.08], [0.3, 0, 0]));
  },
  dome(H, E, c) {
    H.push(P(cyl(0.13, 0.15, 0.06, 16), DARK, [0, 0.02, 0]));
    H.push(P(sphere(0.13, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), STEEL, [0, 0.05, 0], [0, 0, 0], [1, 0.9, 1], 0.02));
    H.push(bezel(0.055, [0, 0.1, -0.11]));
    E.push(flat(0.04, [0, 0.1, -0.125]));
    E.push(P(sphere(0.02, 8, 6), '#fff', [0, 0.18, 0]));
  },
};

// ---------------------------------------------------------------- torsos (parts in spine space)
function boxTorso(T, E, c) {
  const { w, h, d } = c;
  T.push(P(cyl(w * 0.32, w * 0.36, 0.12, 12), DARK, [0, 0, 0]));
  T.push(P(rbox(w, h, d, 0.07, 3), c.paint, [0, h / 2 + 0.03, 0], [0, 0, 0], [1, 1, 1], 0.025));
  T.push(P(rbox(w * 0.7, h * 0.42, 0.04, 0.02), DARK2, [0, h * 0.62, -d / 2 - 0.005]));
  for (let k = 0; k < 3; k++) T.push(P(box(w * 0.36, 0.014, 0.01), SLOT, [-w * 0.09, h * (0.52 + k * 0.07), -d / 2 - 0.03]));
  T.push(...rivets(w * 0.62, h * 0.34, -d / 2 - 0.028, h * 0.62));
  E.push(P(sphere(0.03, 8, 6), '#fff', [w * 0.22, h * 0.66, -d / 2 - 0.03]));
  for (const sx of [-1, 1]) T.push(P(sphere(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), c.paint, [sx * c.sh, h * 0.92, 0], [0, 0, -sx * 0.3], [1, 0.7, 1.1]));
  T.push(P(rbox(w * 0.7, h * 0.6, 0.12, 0.03), DARK2, [0, h * 0.55, d / 2 + 0.04]));
  T.push(P(cyl(0.025, 0.025, h * 0.5, 6), STEEL, [w * 0.2, h * 0.55, d / 2 + 0.11]));
  if (c.rust) for (let i = 0; i < 3; i++) T.push(P(sphere(rand(0.04, 0.08), 8, 6), RUST, [rand(-w / 3, w / 3), rand(0.1, h - 0.1), pick([-1, 1]) * (d / 2 + 0.002)], [0, 0, 0], [1, 1, 0.15], 0.2));
}

function barrelTorso(T, E, c, glows) {
  T.push(P(cyl(0.2, 0.24, 0.12, 14), DARK, [0, 0, 0]));
  T.push(P(lathe([[0.2, 0.02], [0.38, 0.1], [0.45, 0.32], [0.43, 0.55], [0.32, 0.7], [0.14, 0.76]], 18), c.paint, [0, 0, 0], [0, 0, 0], [1, 1, 1], 0.025));
  for (const y of [0.2, 0.5]) T.push(P(new THREE.TorusGeometry(y === 0.2 ? 0.43 : 0.44, 0.02, 6, 24), DARK, [0, y, 0], [Math.PI / 2, 0, 0]));
  for (const [x, y] of [[-0.18, 0.36], [0.18, 0.36], [0, 0.28]]) {
    T.push(P(new THREE.TorusGeometry(0.075, 0.02, 6, 14), DARK2, [x, y, -0.42 + Math.abs(x) * 0.1]));
    glows.push(P(sphere(0.07, 10, 8), '#fff', [x, y, -0.41 + Math.abs(x) * 0.1], [0, 0, 0], [1, 1, 0.35]));
  }
  T.push(P(rbox(0.36, 0.22, 0.12, 0.03), DARK2, [0, 0.42, 0.42]));
  for (let k = 0; k < 3; k++) T.push(P(box(0.26, 0.014, 0.01), SLOT, [0, 0.36 + k * 0.05, 0.485]));
  E.push(P(sphere(0.025, 8, 6), '#fff', [0.25, 0.6, -0.3]));
  if (c.rust) for (let i = 0; i < 3; i++) { const a = rand(0, Math.PI * 2); T.push(P(sphere(rand(0.05, 0.09), 8, 6), RUST, [Math.sin(a) * 0.44, rand(0.15, 0.55), Math.cos(a) * 0.44], [0, a, 0], [1, 1, 0.15], 0.2)); }
}

// ---------------------------------------------------------------- per-kind biped specs
const SPECS = {
  walker:    { head: 'tv', torso: boxTorso, w: 0.5, h: 0.5, d: 0.34, sh: 0.31, armR: 0.05, legR: 0.06, hipY: 0.94, styles: ['march', 'reach', 'reach', 'broken'], hand: 'claw' },
  shieldbot: { head: 'helmet', torso: boxTorso, w: 0.52, h: 0.52, d: 0.36, sh: 0.32, armR: 0.055, legR: 0.065, hipY: 0.94, styles: ['shield'], hand: 'fist' },
  mortar:    { head: 'scope', torso: boxTorso, w: 0.42, h: 0.48, d: 0.3, sh: 0.27, armR: 0.045, legR: 0.055, hipY: 0.94, styles: ['march'], hand: 'claw', tube: true },
  loader:    { head: 'sunk', torso: boxTorso, w: 0.62, h: 0.52, d: 0.44, sh: 0.38, armR: 0.065, legR: 0.08, hipY: 0.9, styles: ['heavy'], hand: 'prong', neckY: 0.5, stripes: true },
  glitch:    { head: 'tv', torso: boxTorso, w: 0.46, h: 0.5, d: 0.32, sh: 0.29, armR: 0.048, legR: 0.058, hipY: 0.94, styles: ['march', 'reach'], hand: 'claw' },
  carrier:   { head: 'dome', torso: barrelTorso, w: 0.8, h: 0.7, d: 0.8, sh: 0.47, armR: 0.045, legR: 0.075, hipY: 0.72, styles: ['waddle'], hand: 'claw', neckY: 0.74 },
};

function handParts(kind, c, FA) {
  const r = c.armR;
  if (kind === 'prong') return [
    P(rbox(r * 3.4, FA * 0.75, r * 3.6, 0.04), c.paint, [0, -FA * 0.5, 0], [0, 0, 0], [1, 1, 1], 0.025),
    P(cyl(0.025, 0.025, FA * 0.6, 6), STEEL, [r * 1.9, -FA * 0.45, 0]),
    P(rbox(r * 3, 0.06, r * 3, 0.02), DARK, [0, -FA - 0.02, 0]),
    ...[-1, 0, 1].map((k) => P(box(0.035, 0.2, 0.06), STEEL, [k * r * 1.1, -FA - 0.14, -0.02], [0.25, 0, 0])),
  ];
  const parts = [
    P(sphere(r * 1.2, 10, 8), DARK, [0, 0, 0]),
    P(limb(r * 1.35, r * 1.05, FA * 0.85, 10), c.paint, [0, 0, 0], [0, 0, 0], [1, 1, 1], 0.025),
    P(cyl(r * 0.8, r * 0.8, 0.06, 8), DARK, [0, -FA * 0.9, 0]),
  ];
  if (kind === 'fist') parts.push(P(rbox(0.09, 0.1, 0.08, 0.025), DARK2, [0, -FA - 0.03, 0]));
  else for (const sx of [-1, 1]) parts.push(P(rbox(0.028, 0.12, 0.05, 0.01), DARK2, [sx * 0.035, -FA - 0.05, 0], [0, 0, sx * 0.28]));
  return parts;
}

function shieldParts() {
  const S = [
    P(rbox(0.66, 1.08, 0.06, 0.03), '#a8acb4', [0, 0, 0], [0, 0, 0], [1, 1, 1], 0.05),
    P(box(0.62, 0.12, 0.07), '#e8b818', [0, 0.44, 0]),
    P(box(0.62, 0.08, 0.07), '#e8b818', [0, -0.46, 0]),
    P(box(0.04, 0.22, 0.09), DARK, [0, -0.05, 0.05]),
  ];
  for (let k = -3; k <= 3; k++) { S.push(P(box(0.04, 0.12, 0.072), SLOT, [k * 0.085, 0.44, 0], [0, 0, 0.6])); S.push(P(box(0.035, 0.08, 0.072), SLOT, [k * 0.085, -0.46, 0], [0, 0, 0.6])); }
  for (const [x, y] of [[-0.27, 0.32], [0.27, 0.32], [-0.27, -0.36], [0.27, -0.36]]) S.push(P(sphere(0.018, 6, 4), STEEL, [x, y, -0.035]));
  return bake(S);
}

// ---------------------------------------------------------------- shared rig plumbing
function newMats(kind) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#200', emissive: EYE[kind] || '#ff3a12', emissiveIntensity: 6 });
  return { mat, eyeMat };
}

function biped(kind) {
  const c = { ...SPECS[kind], paint: pick(PAINT[kind]), twin: Math.random() < 0.35, rust: kind !== 'shieldbot' && Math.random() < 0.6 };
  const { mat, eyeMat } = newMats(kind);
  const style = pick(c.styles);
  const root = new THREE.Group(); root.rotation.y = Math.PI;
  const body = joint(root, 0, 0, 0);
  const hips = joint(body, 0, c.hipY, 0);
  seg(hips, bake([
    P(rbox(c.w * 0.72, 0.18, c.d * 0.75, 0.05), DARK2, [0, -0.03, 0]),
    P(cyl(0.07, 0.07, c.w * 0.62, 10), DARK, [0, -0.07, 0], [0, 0, Math.PI / 2]),
  ]), mat);

  const spine = joint(hips, 0, 0.1, 0);
  const T = [], TE = [], glows = [];
  c.torso(T, TE, c, glows);
  if (c.stripes) for (let k = -3; k <= 3; k++) T.push(P(box(0.045, 0.13, 0.012), SLOT, [k * 0.075, c.h * 0.26, -c.d / 2 - 0.006], [0, 0, 0.6]));
  if (kind === 'loader') for (const sx of [-1, 1]) {
    T.push(P(cyl(0.045, 0.045, 0.42, 10), DARK, [sx * 0.17, c.h + 0.12, c.d / 2 - 0.06]));
    T.push(P(cyl(0.058, 0.058, 0.04, 10), STEEL, [sx * 0.17, c.h + 0.33, c.d / 2 - 0.06]));
  }
  if (kind === 'shieldbot') T.push(P(box(0.3, 0.06, 0.02), TRIM, [0, c.h * 0.6, c.d / 2 + 0.105]));
  seg(spine, bake(T), mat);
  spine.add(glow(TE, eyeMat));
  if (glows.length) spine.add(glow(glows, plasmaMat));

  const neck = joint(spine, 0, c.neckY ?? c.h + 0.02, 0);
  const H = [], HE = [];
  HEADS[c.head](H, HE, c);
  seg(neck, bake(H), mat);
  neck.add(glow(HE, eyeMat));

  // mortar tube on the back (recoils when firing)
  let tube = null;
  if (c.tube) {
    tube = joint(spine, 0.1, c.h * 0.7, c.d / 2 + 0.1); tube.rotation.x = -0.4;
    seg(tube, bake([
      P(cyl(0.1, 0.11, 0.78, 14), DARK2, [0, 0.39, 0]),
      P(cyl(0.115, 0.115, 0.06, 14), c.paint, [0, 0.2, 0]),
      P(cyl(0.115, 0.115, 0.06, 14), c.paint, [0, 0.55, 0]),
      P(rbox(0.2, 0.16, 0.14, 0.03), DARK, [0, 0.02, 0.02]),
    ]), mat);
    tube.add(glow([P(new THREE.TorusGeometry(0.085, 0.03, 6, 16), '#fff', [0, 0.78, 0], [Math.PI / 2, 0, 0])], plasmaMat));
  }

  // arms
  const UA = kind === 'carrier' ? 0.22 : 0.3, FA = kind === 'carrier' ? 0.24 : 0.3;
  const upperGeo = bake([
    P(sphere(c.armR * 1.5, 10, 8), DARK, [0, 0, 0]),
    P(limb(c.armR * 0.85, c.armR * 0.8, UA, 8), DARK2),
    P(cyl(c.armR * 1.25, c.armR * 1.1, UA * 0.5, 10), c.paint, [0, -UA * 0.4, 0], [0, 0, 0], [1, 1, 1], 0.025),
  ]);
  const foreGeo = bake(handParts(c.hand, c, FA));
  const arms = [-1, 1].map((sx, i) => {
    const sh = joint(spine, sx * c.sh, c.h * 0.86, 0);
    seg(sh, upperGeo, mat);
    const el = joint(sh, 0, -UA, 0);
    seg(el, foreGeo, mat);
    const reach = style === 'reach' || (style === 'broken' && i === 1);
    return { sh, el, sx, reach, phase: rand(0, 6) };
  });
  let shield = null;
  if (style === 'shield') {
    shield = new THREE.Mesh(shieldParts(), mat); shield.castShadow = true;
    shield.position.set(-0.05, 0.25, -0.36); spine.add(shield);
    shield.add(glow([P(rbox(0.42, 0.06, 0.02, 0.01), '#fff', [0, 0.24, -0.04])], blueMat));
    const baton = new THREE.Group(); arms[1].el.add(baton); baton.position.y = -FA - 0.02; baton.rotation.x = 1.2;
    seg(baton, bake([P(cyl(0.022, 0.022, 0.5, 8), DARK, [0, -0.2, 0])]), mat);
    baton.add(glow([P(cyl(0.03, 0.03, 0.1, 8), '#fff', [0, -0.45, 0])], blueMat));
  }

  // legs
  const legLen = c.hipY - 0.05 - 0.04, TH = legLen * 0.52, SH = legLen - TH, r = c.legR;
  const thighGeo = bake([
    P(sphere(r * 1.3, 10, 8), DARK, [0, 0, 0]),
    P(limb(r * 0.75, r * 0.7, TH, 8), DARK2),
    P(rbox(r * 2.3, TH * 0.55, r * 2.4, 0.03), c.paint, [0, -TH * 0.42, 0], [0, 0, 0], [1, 1, 1], 0.025),
  ]);
  const shinGeo = bake([
    P(sphere(r * 1.2, 10, 8), DARK, [0, 0, 0]),
    P(rbox(r * 2.2, SH * 0.82, r * 2.5, 0.035), c.paint, [0, -SH * 0.47, -0.01], [0, 0, 0], [1, 1, 1], 0.025),
    P(rbox(r * 1.6, SH * 0.3, 0.02, 0.008), DARK2, [0, -SH * 0.4, -r * 1.27]),
    P(rbox(r * 2.7, 0.08, r * 4.3, 0.03), DARK, [0, -SH, -0.05]),
  ]);
  const legs = [-1, 1].map((sx) => {
    const hip = joint(hips, sx * (c.w * 0.21), -0.05, 0);
    seg(hip, thighGeo, mat);
    const knee = joint(hip, 0, -TH, 0);
    seg(knee, shinGeo, mat);
    return { hip, knee };
  });

  // ---- animation
  const gait = rand(0.9, 1.1) * ({ loader: 0.6, carrier: 0.8 }[kind] || 1);
  const limp = style === 'broken' ? rand(0.2, 0.4) : 0;
  let scan = rand(0, 6), spitT = 0;
  const deathKind = kind === 'loader' ? 'forward' : kind === 'carrier' ? 'back' : pick(['back', 'forward', 'knees']);
  const popHead = kind !== 'loader';

  function pose(t, speed, k) {
    const s = Math.sin(t), cc = Math.cos(t);
    const heavy = style === 'heavy', wad = style === 'waddle';
    const swing = (heavy ? 0.38 : wad ? 0.3 : 0.45) * speed;
    legs[0].hip.rotation.x = s * swing; legs[1].hip.rotation.x = -s * (swing - limp * 0.5);
    legs[0].knee.rotation.x = -(Math.max(0, cc) * 0.8 * speed + 0.06);
    legs[1].knee.rotation.x = -(Math.max(0, -cc) * (0.8 - limp) * speed + 0.06);
    hips.position.y = c.hipY - Math.abs(cc) * (heavy ? 0.06 : 0.03) * speed - (spitT > 0 ? Math.sin((1 - spitT / 0.6) * Math.PI) * 0.12 : 0);
    hips.rotation.set(0, s * 0.08, wad ? s * 0.14 : s * 0.03 + limp * 0.06);
    spine.rotation.set(-0.06 - (heavy ? 0.12 : 0) + k.flinch * 0.35, -s * 0.06, wad ? -s * 0.08 : 0);
    neck.rotation.set(k.flinch * 0.4 + (style === 'broken' ? 0.15 : 0), Math.sin(scan) * 0.45 + k.twitch * 0.5, style === 'broken' ? 0.35 : Math.sin(t * 0.5) * 0.05);
    for (const a of arms) {
      if (style === 'shield') {
        if (a.sx < 0) { a.sh.rotation.set(1.0, 0, 0.5); a.el.rotation.set(0.9, 0, 0); }
        else { a.sh.rotation.set(0.1 - s * 0.2, 0, 0.1); a.el.rotation.set(0.4, 0, 0); }
      } else if (a.reach) { a.sh.rotation.set(1.45 + Math.sin(t * 0.5 + a.phase) * 0.06, 0, a.sx * -0.08); a.el.rotation.set(0.08, 0, 0); }
      else if (style === 'broken') { a.sh.rotation.set(-0.05 + Math.max(0, Math.sin(t * 3.1 + a.phase)) * 0.25 * k.twitch, 0, a.sx * 0.25); a.el.rotation.set(0.05, 0, 0); }
      else if (heavy) { a.sh.rotation.set(0.35 - s * a.sx * 0.15, 0, a.sx * 0.18); a.el.rotation.set(0.5, 0, 0); }
      else { a.sh.rotation.set(0.1 - s * a.sx * 0.45 * speed, 0, a.sx * (wad ? 0.5 : 0.1)); a.el.rotation.set(0.35, 0, 0); }
    }
    if (tube) {
      const rk = spitT > 0 ? Math.sin((1 - spitT / 0.6) * Math.PI) : 0;
      tube.position.y = c.h * 0.7 - rk * 0.12; tube.rotation.x = -0.4 - rk * 0.25;
    }
  }

  const rig = { root, body, hips, spine, neck, arms, legs, mat, eyeMat, paint: c.paint };
  return makeAnimated(kind, rig, {
    pose,
    tick(dt) { scan += dt * rand(0.4, 1.2); spitT = Math.max(0, spitT - dt); },
    spit() { spitT = 0.6; },
    breakShield() { if (shield) shield.visible = false; },
    die(k, dying, dt, st) {
      const k1 = easeOut(Math.min(1, dying / 0.55));
      if (popHead) headPop(rig, dying, dt, st);
      if (deathKind === 'back') {
        body.rotation.x = k1 * 1.5; body.position.y = k1 * 0.12;
        for (const a of arms) a.sh.rotation.x = -k1 * 2.4;
        legs[0].hip.rotation.x = -k1 * 0.3; legs[1].knee.rotation.x = -k1 * 0.6;
      } else if (deathKind === 'forward') {
        body.rotation.x = -k1 * 1.45; body.position.y = k1 * 0.1;
        for (const a of arms) a.sh.rotation.x = k1 * 2.6;
      } else {
        const ka = easeOut(Math.min(1, dying / 0.3)), kb = easeOut(Math.max(0, Math.min(1, (dying - 0.35) / 0.4)));
        hips.position.y = c.hipY - ka * c.hipY * 0.45;
        for (const l of legs) { l.hip.rotation.x = ka * 0.25; l.knee.rotation.x = -ka * 1.6; }
        body.rotation.x = -kb * 1.2;
        for (const a of arms) a.sh.rotation.x = kb * 0.6;
      }
    },
  });
}

// the head pops off on death, bounces once and lies there
function headPop(rig, dying, dt, st) {
  const { root, neck } = rig;
  if (!st.head) {
    root.attach(neck);
    st.head = { vx: rand(-1.2, 1.2), vy: rand(2.6, 3.6), vz: rand(-0.6, 0.8), sx: rand(-9, 9), sz: rand(-6, 6), bounced: false };
  }
  const h = st.head;
  if (h.rest) return;
  h.vy -= 11 * dt;
  neck.position.x += h.vx * dt; neck.position.y += h.vy * dt; neck.position.z += h.vz * dt;
  neck.rotation.x += h.sx * dt; neck.rotation.z += h.sz * dt;
  if (neck.position.y < 0.12 && h.vy < 0) {
    neck.position.y = 0.12;
    if (h.bounced) { h.rest = true; neck.rotation.set(rand(-0.3, 0.3) + Math.PI / 2 * pick([0, 1]), neck.rotation.y, rand(-0.3, 0.3)); }
    else { h.bounced = true; h.vy *= -0.35; h.vx *= 0.5; h.vz *= 0.5; h.sx *= 0.4; h.sz *= 0.4; }
  }
}

// ---------------------------------------------------------------- scout: one-wheeled zipper
function scout() {
  const kind = 'scout', paint = pick(PAINT.scout);
  const { mat, eyeMat } = newMats(kind);
  const root = new THREE.Group(); root.rotation.y = Math.PI;
  const body = joint(root, 0, 0, 0);
  const axle = joint(body, 0, 0.36, 0);
  const wheel = joint(axle, 0, 0, 0);
  const spokes = [];
  for (let i = 0; i < 4; i++) spokes.push(P(box(0.025, 0.42, 0.04), STEEL, [0, 0, 0], [i * Math.PI / 4, 0, 0]));
  seg(wheel, bake([
    P(new THREE.TorusGeometry(0.29, 0.075, 10, 26), '#1a1a1c', [0, 0, 0], [0, Math.PI / 2, 0], [1, 1, 1.25], 0.06),
    P(cyl(0.1, 0.1, 0.13, 14), paint, [0, 0, 0], [0, 0, Math.PI / 2]),
    ...spokes,
  ]), mat);
  const lean = joint(axle, 0, 0, 0);
  const F = [
    P(rbox(0.05, 0.5, 0.07, 0.02), DARK2, [-0.13, 0.22, 0]), P(rbox(0.05, 0.5, 0.07, 0.02), DARK2, [0.13, 0.22, 0]),
    P(cyl(0.035, 0.035, 0.32, 8), DARK, [0, 0, 0], [0, 0, Math.PI / 2]),
    P(rbox(0.3, 0.08, 0.16, 0.03), DARK, [0, 0.46, 0]),
    P(rbox(0.36, 0.4, 0.3, 0.07, 3), paint, [0, 0.7, 0], [0, 0, 0], [1, 1, 1], 0.025),
    P(box(0.37, 0.05, 0.31), TRIM, [0, 0.62, 0]),
    P(rbox(0.22, 0.12, 0.03, 0.02), DARK2, [0, 0.76, -0.155]),
    P(rbox(0.26, 0.24, 0.1, 0.03), DARK2, [0, 0.7, 0.19]),
    // wedge head with a big visor
    P(rbox(0.3, 0.15, 0.3, 0.05), paint, [0, 0.97, -0.02], [0.15, 0, 0], [1, 1, 1], 0.025),
    P(rbox(0.26, 0.06, 0.03, 0.015), SLOT, [0, 0.97, -0.17], [0.15, 0, 0]),
    // pennant on a whip antenna
    P(cyl(0.008, 0.008, 0.6, 5), DARK, [0.1, 1.1, 0.18]),
  ];
  seg(lean, bake(F), mat);
  lean.add(glow([P(rbox(0.22, 0.03, 0.02, 0.01), '#fff', [0, 0.975, -0.185], [0.15, 0, 0]), P(sphere(0.025, 8, 6), '#fff', [-0.1, 0.74, -0.16])], eyeMat));
  const flag = joint(lean, 0.1, 1.38, 0.18);
  seg(flag, bake([P(new THREE.ConeGeometry(0.07, 0.26, 3), '#ff4a2a', [0, 0, 0.13], [Math.PI / 2, 0, 0], [0.25, 1, 1])]), mat);
  const arms = [-1, 1].map((sx) => {
    const sh = joint(lean, sx * 0.21, 0.82, 0);
    seg(sh, bake([P(sphere(0.05, 8, 6), DARK, [0, 0, 0]), P(limb(0.035, 0.03, 0.28, 8), DARK2), P(rbox(0.07, 0.08, 0.06, 0.02), paint, [0, -0.3, 0])]), mat);
    return { sh, sx };
  });
  let lat = 0, spin = 0;
  const rig = { root, body, mat, eyeMat, paint };
  return makeAnimated(kind, rig, {
    pose(t, speed, k, lateral) {
      lat += ((lateral || 0) - lat) * 0.1;
      lean.rotation.set(-0.32 + Math.sin(t * 2) * 0.03 + k.flinch * 0.3, 0, lat * 0.1);
      flag.rotation.y = Math.sin(t * 5) * 0.4;
      for (const a of arms) a.sh.rotation.set(-0.7 + Math.sin(t * 1.5 + a.sx) * 0.15, 0, a.sx * 0.25);
    },
    tick(dt, speed) { spin += dt * 15 * speed; wheel.rotation.x = -spin; },
    die(k, dying) {
      const k1 = easeOut(Math.min(1, dying / 0.5));
      body.rotation.z = k1 * 1.35; body.position.y = k1 * 0.1;
      lean.rotation.x = -0.32 - k1 * 0.4;
      spin += 0.2 * Math.max(0, 1 - dying);
      wheel.rotation.x = -spin;
    },
  });
}

// ---------------------------------------------------------------- spider drone
function drone() {
  const kind = 'drone', paint = pick(PAINT.drone);
  const { mat, eyeMat } = newMats(kind);
  const root = new THREE.Group(); root.rotation.y = Math.PI;
  const body = joint(root, 0, 0.42, 0);
  seg(body, bake([
    P(sphere(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), paint, [0, 0, 0], [0, 0, 0], [1, 0.75, 1.1], 0.03),
    P(cyl(0.3, 0.22, 0.1, 16), DARK, [0, -0.05, 0], [0, 0, 0], [1, 1, 1.1]),
    P(rbox(0.16, 0.1, 0.1, 0.03), DARK2, [0, 0.03, -0.3]),
    bezel(0.06, [0, 0.04, -0.34]),
    P(box(0.24, 0.02, 0.1), TRIM, [0, 0.2, 0.05]),
    P(cyl(0.006, 0.006, 0.16, 5), DARK, [0.08, 0.28, 0.1]),
  ]), mat);
  body.add(glow([flat(0.045, [0, 0.04, -0.36]), P(sphere(0.018, 6, 4), '#fff', [0.08, 0.37, 0.1])], eyeMat));
  const upGeo = bake([P(sphere(0.04, 8, 6), DARK, [0, 0, 0]), P(limb(0.028, 0.024, 0.3, 6), DARK2)]);
  const loGeo = bake([P(sphere(0.032, 8, 6), paint, [0, 0, 0]), P(limb(0.024, 0.012, 0.5, 6), DARK)]);
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const a = (i < 3 ? -1 : 1) * (0.55 + (i % 3) * 1.0);                                 // three per side
    const g = joint(body, Math.sin(a) * 0.22, -0.03, -Math.cos(a) * 0.22);
    g.rotation.y = -a + Math.PI / 2;                                                     // local +X points outward
    const up = joint(g, 0, 0, 0); seg(up, upGeo, mat);
    const lo = joint(up, 0, -0.3, 0); seg(lo, loGeo, mat);
    legs.push({ g, up, lo, base: g.rotation.y, ph: i % 2 ? Math.PI : 0 });
  }
  const rig = { root, body, mat, eyeMat, paint };
  return makeAnimated(kind, rig, {
    pose(t, speed, k) {
      const tt = t * 2.2;
      body.position.y = 0.42 + Math.abs(Math.sin(tt)) * 0.03 * speed;
      body.rotation.set(k.flinch * 0.3, Math.sin(t * 0.7) * 0.1, Math.sin(tt) * 0.05);
      for (const l of legs) {
        const s = Math.sin(tt + l.ph);
        l.up.rotation.z = 2.05 + Math.max(0, s) * 0.35 * speed;
        l.lo.rotation.z = -1.75;
        l.g.rotation.y = l.base + Math.cos(tt + l.ph) * 0.25 * speed;
      }
    },
    die(k, dying) {
      const k1 = easeOut(Math.min(1, dying / 0.35));
      body.position.y = 0.42 - k1 * 0.3;
      for (const l of legs) { l.up.rotation.z = 2.05 - k1 * 0.6; l.lo.rotation.z = -1.75 + k1 * 1.2; }
    },
  });
}

// ---------------------------------------------------------------- bomb bot: a cartoon bomb on stubby legs
function bomber() {
  const kind = 'bomber', paint = pick(PAINT.bomber);
  const { mat, eyeMat } = newMats(kind);
  const root = new THREE.Group(); root.rotation.y = Math.PI;
  const body = joint(root, 0, 0, 0);
  const ball = joint(body, 0, 0.62, 0);
  seg(ball, bake([
    P(sphere(0.36, 20, 14), paint, [0, 0, 0], [0, 0, 0], [1, 1, 1], 0.02),
    P(cyl(0.12, 0.13, 0.1, 14), '#c8a040', [0, 0.38, 0]),
    P(new THREE.TorusGeometry(0.11, 0.025, 6, 14), '#a8862a', [0, 0.43, 0], [Math.PI / 2, 0, 0]),
    P(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.43, 0), new THREE.Vector3(0.05, 0.55, 0.03), new THREE.Vector3(0.13, 0.6, 0.06)]), 8, 0.015, 5), '#d8c8a0'),
    // big cartoon eyes with angry brows
    P(sphere(0.085, 12, 10), '#f4f0e8', [-0.1, 0.08, -0.31], [0, 0, 0], [1, 1.2, 0.5]),
    P(sphere(0.085, 12, 10), '#f4f0e8', [0.1, 0.08, -0.31], [0, 0, 0], [1, 1.2, 0.5]),
    P(sphere(0.04, 8, 6), '#111', [-0.09, 0.06, -0.355], [0, 0, 0], [1, 1, 0.5]),
    P(sphere(0.04, 8, 6), '#111', [0.09, 0.06, -0.355], [0, 0, 0], [1, 1, 0.5]),
    P(box(0.13, 0.03, 0.03), '#111', [-0.1, 0.19, -0.33], [0, 0, -0.35]),
    P(box(0.13, 0.03, 0.03), '#111', [0.1, 0.19, -0.33], [0, 0, 0.35]),
    P(box(0.12, 0.02, 0.02), '#111', [0, -0.1, -0.345], [0, 0, 0]),
    P(box(0.4, 0.06, 0.02), '#e8b818', [0, -0.2, -0.29], [0.3, 0, 0]),                          // hazard band
  ]), mat);
  ball.add(glow([P(sphere(0.045, 8, 6), '#fff', [0.13, 0.62, 0.06])], eyeMat));                // fuse spark
  const legs = [-1, 1].map((sx) => {
    const hip = joint(body, sx * 0.14, 0.32, 0);
    seg(hip, bake([P(limb(0.04, 0.035, 0.24, 8), DARK2), P(rbox(0.12, 0.07, 0.2, 0.03), '#c8572a', [0, -0.26, -0.04])]), mat);
    return hip;
  });
  const rig = { root, body, mat, eyeMat, paint: '#3a3d42' };
  return makeAnimated(kind, rig, {
    pose(t, speed, k) {
      const s = Math.sin(t);
      legs[0].rotation.x = s * 0.6 * speed; legs[1].rotation.x = -s * 0.6 * speed;
      ball.position.y = 0.62 + Math.abs(Math.cos(t)) * 0.05;
      ball.rotation.set(k.flinch * 0.3, 0, s * 0.12);
      eyeMat.emissiveIntensity = 4 + Math.random() * 8;                                         // fizzing fuse
    },
    die(k, dying) { const k1 = easeOut(Math.min(1, dying / 0.3)); ball.scale.setScalar(Math.max(0.01, 1 - k1)); },
  });
}

// ---------------------------------------------------------------- pogo bot
function hopper() {
  const kind = 'hopper', paint = pick(PAINT.hopper);
  const { mat, eyeMat } = newMats(kind);
  const root = new THREE.Group(); root.rotation.y = Math.PI;
  const body = joint(root, 0, 0, 0);
  const stick = joint(body, 0, 0, 0);
  const spring = joint(stick, 0, 0.22, 0);
  const coils = [];
  for (let i = 0; i < 6; i++) coils.push(P(new THREE.TorusGeometry(0.075, 0.018, 6, 14), STEEL, [0, i * 0.05, 0], [Math.PI / 2, 0, 0]));
  seg(spring, bake(coils), mat);
  seg(stick, bake([P(rbox(0.2, 0.06, 0.2, 0.03), DARK, [0, 0.03, 0]), P(cyl(0.025, 0.025, 0.25, 8), DARK2, [0, 0.12, 0])]), mat);
  const top = joint(body, 0, 0.55, 0);
  seg(top, bake([
    P(cyl(0.03, 0.03, 0.5, 8), DARK2, [0, 0.12, 0]),
    P(cyl(0.025, 0.025, 0.5, 8), DARK, [0, 0.62, 0], [0, 0, Math.PI / 2]),                         // handlebar
    P(rbox(0.38, 0.5, 0.3, 0.1, 3), paint, [0, 0.62, 0.12], [0, 0, 0], [1, 1, 1], 0.025),
    P(rbox(0.3, 0.2, 0.04, 0.02), SLOT, [0, 0.72, -0.04]),
    bezel(0.065, [0, 0.72, -0.07]),
    P(box(0.39, 0.05, 0.31), TRIM, [0, 0.5, 0.12]),
    P(cyl(0.006, 0.006, 0.25, 5), DARK, [0.1, 0.98, 0.15]),
    // little legs tucked up on the foot pegs
    P(limb(0.035, 0.03, 0.22, 6), DARK2, [-0.1, 0.38, 0.06], [0.6, 0, 0]), P(limb(0.035, 0.03, 0.22, 6), DARK2, [0.1, 0.38, 0.06], [0.6, 0, 0]),
    P(rbox(0.1, 0.04, 0.12, 0.015), DARK, [-0.1, 0.2, -0.04]), P(rbox(0.1, 0.04, 0.12, 0.015), DARK, [0.1, 0.2, -0.04]),
  ]), mat);
  top.add(glow([flat(0.048, [0, 0.72, -0.085]), P(sphere(0.02, 8, 6), '#fff', [0.1, 1.1, 0.15])], eyeMat));
  let squash = 0, airH = 0;
  const rig = { root, body, mat, eyeMat, paint };
  return makeAnimated(kind, rig, {
    hop(air) { if (air <= 0.01 && airH > 0.01) squash = 1; airH = air; },
    pose(t, speed, k) {
      squash = Math.max(0, squash - 0.08);
      const c = squash > 0 ? Math.sin(squash * Math.PI) : 0;
      spring.scale.y = 1 - c * 0.5 + (airH > 0.2 ? 0.15 : 0);
      top.position.y = 0.55 - c * 0.13 + (airH > 0.2 ? 0.04 : 0);
      top.rotation.set(-0.1 + k.flinch * 0.3 + (airH > 0.2 ? -0.15 : 0), 0, Math.sin(t * 0.5) * 0.06);
    },
    die(k, dying) { const k1 = easeOut(Math.min(1, dying / 0.5)); body.rotation.z = k1 * 1.5; body.position.y = k1 * 0.1; },
  });
}

// ---------------------------------------------------------------- repair drone: hovering medic
function repair() {
  const kind = 'repair', paint = pick(PAINT.repair);
  const { mat, eyeMat } = newMats(kind);
  const crossMat = new THREE.MeshStandardMaterial({ color: '#031', emissive: '#3aff8a', emissiveIntensity: 3 });
  const root = new THREE.Group(); root.rotation.y = Math.PI;
  const body = joint(root, 0, 1.45, 0);
  seg(body, bake([
    P(rbox(0.5, 0.34, 0.44, 0.12, 3), paint, [0, 0, 0], [0, 0, 0], [1, 1, 1], 0.02),
    P(rbox(0.52, 0.08, 0.46, 0.03), '#3a8a5a', [0, -0.08, 0]),
    P(rbox(0.32, 0.18, 0.03, 0.02), SLOT, [0, 0.03, -0.22]),
    bezel(0.06, [0, 0.03, -0.235]),
    // rotor arms
    ...[-1, 1].map((sx) => P(box(0.3, 0.03, 0.05), DARK2, [sx * 0.35, 0.16, 0])),
    ...[-1, 1].map((sx) => P(cyl(0.05, 0.06, 0.05, 10), DARK, [sx * 0.48, 0.18, 0])),
    // wrench arm
    P(limb(0.025, 0.022, 0.3, 6), DARK2, [0.16, -0.14, -0.08], [0.4, 0, 0.2]),
    P(box(0.05, 0.12, 0.03), STEEL, [0.21, -0.42, -0.2]), P(new THREE.TorusGeometry(0.04, 0.015, 5, 10, Math.PI * 1.5), STEEL, [0.21, -0.5, -0.2], [0, 0, 0.8]),
  ]), mat);
  body.add(glow([flat(0.045, [0, 0.03, -0.25])], eyeMat));
  body.add(glow([P(box(0.16, 0.05, 0.02), '#fff', [0, 0.12, 0.23]), P(box(0.05, 0.16, 0.02), '#fff', [0, 0.12, 0.23]), P(box(0.16, 0.05, 0.02), '#fff', [0, 0.2, 0]), P(box(0.05, 0.02, 0.16), '#fff', [0, 0.2, 0])], crossMat));
  const rotors = [-1, 1].map((sx) => {
    const r = joint(body, sx * 0.48, 0.22, 0);
    seg(r, bake([P(box(0.34, 0.01, 0.04), '#1a1a1c', [0, 0, 0]), P(box(0.04, 0.01, 0.34), '#1a1a1c', [0, 0, 0])]), mat);
    return r;
  });
  const rig = { root, body, mat, eyeMat, paint };
  const api = makeAnimated(kind, rig, {
    pose(t, speed, k) {
      body.position.y = 1.45 + Math.sin(t * 0.8) * 0.08;
      body.rotation.set(-0.12 + k.flinch * 0.4, Math.sin(t * 0.3) * 0.3, Math.sin(t * 0.6) * 0.08);
      for (const r of rotors) r.rotation.y += 0.9;
      crossMat.emissiveIntensity = 2 + Math.max(0, Math.sin(t * 2)) * 3;
    },
    die(k, dying) {
      const k1 = Math.min(1, dying / 0.7);
      body.position.y = Math.max(0.2, 1.45 - k1 * k1 * 1.3); body.rotation.z = k1 * 1.2;
      crossMat.emissiveIntensity = 0;
    },
  });
  const disp = api.dispose; api.dispose = () => { crossMat.dispose(); disp(); };
  return api;
}

// ---------------------------------------------------------------- common: hit flash, eye power-down, sink
function makeAnimated(kind, rig, a) {
  const { root, mat, eyeMat } = rig;
  const cfg = ENEMIES[kind];
  root.scale.setScalar(cfg.scale * rand(0.95, 1.06));
  const k = { flinch: 0, twitch: 0, glitch: false, frozen: 0 };
  const flinchK = kind === 'loader' ? 0.25 : 1;
  const inner = root.children[0];
  let phase = rand(0, 6), flash = 0, dying = 0, eliteCol = null, ring = null;
  const st = {};
  const gait = { scout: 1.8, drone: 1.7, loader: 0.6, carrier: 0.75, bomber: 1.5, repair: 0.6 }[kind] || 1;
  return {
    root, kind, paint: new THREE.Color(rig.paint),
    update(dt, speed = 1, lateral = 0) {
      phase += dt * 4.6 * gait * speed;
      k.flinch = Math.max(0, k.flinch - dt * 5);
      if (Math.random() < dt * 0.5) k.twitch = rand(-1, 1);
      k.twitch *= Math.max(0, 1 - dt * 6);
      a.tick?.(dt, speed);
      a.pose(phase, speed, k, lateral);
      flash = Math.max(0, flash - dt * 9);
      mat.emissive.setScalar(flash * 0.6);
      if (eliteCol) {                                   // elite: pulsing glow + ground ring
        const p = 0.14 + 0.08 * Math.sin(phase * 0.9);
        mat.emissive.r += eliteCol.r * p; mat.emissive.g += eliteCol.g * p; mat.emissive.b += eliteCol.b * p;
        ring.rotation.z += dt * 1.5; ring.material.opacity = 0.55 + 0.25 * Math.sin(phase * 0.9);
      }
      eyeMat.emissiveIntensity = 6 + Math.sin(phase * 0.7) * 1.2;
      if (k.glitch) {                                   // teleport tell: jitter, flicker, colour shift
        inner.position.x = rand(-0.18, 0.18); inner.visible = Math.random() < 0.75;
        mat.emissive.setRGB(rand(0, 0.5), 0, rand(0.2, 0.6));
      }
      // cryo: icy tint while slowed
      mat.color.setRGB(1 - k.frozen * 0.35, 1 - k.frozen * 0.1, 1 + k.frozen * 0.4);
    },
    elite(col) {
      eliteCol = new THREE.Color(col);
      ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 6), new THREE.MeshBasicMaterial({
        color: eliteCol.clone().multiplyScalar(3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; root.add(ring);
    },
    glitch(on) { k.glitch = on; if (!on) { inner.position.x = 0; inner.visible = true; } },
    freeze(v) { k.frozen = v; },
    setHop(air) { a.hop?.(air); },
    hit() { flash = 1; k.flinch = Math.min(1, k.flinch + 0.7 * flinchK); },
    spit() { a.spit?.(); },
    breakShield() { a.breakShield?.(); },
    die(dt) {
      dying += dt;
      flash = Math.max(0, flash - dt * 9); mat.emissive.setScalar(flash * 0.6);
      // eyes flicker and power down
      const off = Math.min(1, dying / 1.1);
      eyeMat.emissiveIntensity = (1 - off) * 6 * (Math.random() < 0.3 + off * 0.5 ? 0.15 : 1);
      if (k.glitch) this.glitch(false);
      if (ring) ring.visible = false;
      a.die(k, dying, dt, st);
      if (dying > 1.8) root.position.y -= (dying - 1.8) * dt * 0.5;
      return dying > 3;
    },
    dispose() {
      mat.dispose(); eyeMat.dispose(); ring?.material.dispose();
      root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    },
  };
}

export function makeRobot(kind = 'walker') {
  if (kind === 'scout') return scout();
  if (kind === 'drone') return drone();
  if (kind === 'bomber') return bomber();
  if (kind === 'hopper') return hopper();
  if (kind === 'repair') return repair();
  return biped(SPECS[kind] ? kind : 'walker');
}
