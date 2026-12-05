import * as THREE from 'three';
import { P, bake, box, rbox, sphere, cyl, limb, lathe, rand, pick } from '../render/modeling.js';
import { seg, joint, easeOut } from './characters.js';
import { carGeo } from '../render/props.js';
import { makeRobot } from './robots.js';
import { ENEMIES } from '../config.js';

// Boss visuals. The fight logic lives in bossfight.js; this file only builds and animates.
//   const v = makeBoss('steve' | 'motherboard');
//   v.act(name, windup)  name: slam | throw | roar | fire | laser   (null = walk)
//   v.update(dt, walk)   v.mood(m)   v.hit()   v.recoil(side)   v.holdCar(on)
//   v.handWorld(side, out)   v.eyeWorld(out)   v.die(dt) -> done   v.dispose()
// Models face -Z; the root is turned to face the player (+Z).

const DARK = '#24262a', DARK2 = '#3a3d42', STEEL = '#8a8e94', SLOT = '#121416', RUST = '#7a4426', CHROME = '#c8c8c0';
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- screen faces (canvas)
function makeScreen(w, h, col) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.7, 1.7, 1.7) });
  let mood = 'angry', blink = false, drawn = '';
  function draw() {
    const key = mood + blink;
    if (key === drawn && mood !== 'static') return;
    drawn = key;
    g.fillStyle = '#071014'; g.fillRect(0, 0, w, h);
    if (mood === 'bsod') {
      g.fillStyle = '#1a4ad8'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff'; g.font = `bold ${h * 0.42}px sans-serif`; g.textBaseline = 'top'; g.fillText(':(', w * 0.08, h * 0.04);
      g.font = `bold ${h * 0.085}px sans-serif`;
      g.fillText('YOUR MOTHERBOARD RAN INTO', w * 0.08, h * 0.56); g.fillText('A PROBLEM AND IS NOW SCRAP.', w * 0.08, h * 0.67);
      g.font = `${h * 0.07}px sans-serif`; g.fillText('0% complete', w * 0.08, h * 0.83);
      tex.needsUpdate = true; return;
    }
    if (mood === 'static') {
      for (let i = 0; i < 260; i++) { const v = (Math.random() * 200) | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * w, Math.random() * h, 6, 3); }
      g.fillStyle = '#fff'; g.font = `bold ${h * 0.16}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('NO SIGNAL', w / 2, h / 2); g.textAlign = 'left';
      tex.needsUpdate = true; return;
    }
    g.save();
    g.shadowColor = col; g.shadowBlur = h * 0.08;
    g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = h * 0.06;
    const ey = h * 0.4, ex = w * 0.24, er = h * 0.15;
    for (const sx of [-1, 1]) {
      const cx = w / 2 + sx * ex;
      if (mood === 'hurt') {             // > <
        g.beginPath(); g.moveTo(cx - sx * er, ey - er); g.lineTo(cx + sx * er * 0.6, ey); g.lineTo(cx - sx * er, ey + er); g.stroke();
      } else if (blink) {
        g.beginPath(); g.moveTo(cx - er, ey); g.lineTo(cx + er, ey); g.stroke();
      } else {
        const r = mood === 'laser' ? er * 1.25 : er;
        g.beginPath(); g.arc(cx, ey, r, 0, Math.PI * 2); g.fill();
        if (mood === 'laser') { g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, ey, r * 0.5, 0, Math.PI * 2); g.fill(); g.fillStyle = col; }
        // angry lids: a dark wedge cut over the inner top of each eye
        if (mood === 'angry' || mood === 'roar') {
          g.save(); g.shadowBlur = 0; g.fillStyle = '#071014';
          g.beginPath(); g.moveTo(cx - r * 1.4, ey - r * 1.5); g.lineTo(cx + r * 1.4, ey - r * 1.5);
          g.lineTo(cx + sx * -r * 1.3, ey - r * 0.05); g.closePath(); g.fill(); g.restore();
          g.beginPath(); g.moveTo(cx + sx * r * 1.2, ey - r * 1.05); g.lineTo(cx - sx * r * 1.1, ey - r * 0.2); g.stroke();
        }
      }
    }
    const my = h * 0.76;
    g.beginPath();
    if (mood === 'roar') { g.save(); g.shadowBlur = 0; g.fillStyle = col; g.fillRect(w * 0.34, my - h * 0.1, w * 0.32, h * 0.2); g.fillStyle = '#071014'; for (let i = 0; i < 5; i++) g.fillRect(w * 0.36 + i * w * 0.058, my - h * 0.06, w * 0.03, h * 0.12); g.restore(); }
    else if (mood === 'hurt') { g.moveTo(w * 0.38, my + h * 0.03); g.quadraticCurveTo(w / 2, my - h * 0.09, w * 0.62, my + h * 0.03); g.stroke(); }
    else if (mood === 'laser') { g.moveTo(w * 0.4, my); g.lineTo(w * 0.6, my); g.stroke(); }
    else { const n = 6; g.moveTo(w * 0.34, my); for (let i = 1; i <= n; i++) g.lineTo(w * 0.34 + i * w * 0.32 / n, my + (i % 2 ? -1 : 1) * h * 0.035); g.stroke(); }
    g.restore();
    g.fillStyle = 'rgba(255,255,255,0.05)'; for (let y = 0; y < h; y += 5) g.fillRect(0, y, w, 2);
    tex.needsUpdate = true;
  }
  draw();
  let blinkT = rand(2, 4);
  return {
    mat,
    set(m) { mood = m; draw(); },
    get mood() { return mood; },
    update(dt) {
      blinkT -= dt;
      if (blinkT <= 0) { blink = !blink; blinkT = blink ? 0.12 : rand(2, 4.5); }
      draw();
    },
    dispose() { tex.dispose(); mat.dispose(); },
  };
}

// pose mixing: every animatable channel is a number; actions override a subset, blended by weight
function mixPose(base, over, w) { const o = { ...base }; if (over && w > 0) for (const k in over) o[k] = lerp(base[k] ?? 0, over[k], w); return o; }

function newMat() { return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 }); }

// shared action timeline: windup → strike → hold → recover
function actionClock() {
  return {
    name: null, t: 0, W: 1, post: 0.7,
    start(name, W = 1, post = 0.7) { this.name = name; this.t = 0; this.W = W; this.post = post; },
    tick(dt) {
      if (!this.name) return 0;
      this.t += dt;
      const end = this.W + this.post;
      const w = Math.min(1, this.t / 0.15) * (this.t > end ? Math.max(0, 1 - (this.t - end) / 0.45) : 1);
      if (this.t > end + 0.45) this.name = null;
      return w;
    },
  };
}

// ================================================================ BIG STEVE
function steve() {
  const mat = newMat();
  const lights = new THREE.MeshStandardMaterial({ color: '#332', emissive: '#ffd89a', emissiveIntensity: 5 });
  const screen = makeScreen(256, 192, '#ffa030');
  const root = new THREE.Group(); root.rotation.y = Math.PI;
  const body = joint(root, 0, 0, 0);
  const hips = joint(body, 0, 1.0, 0);
  seg(hips, bake([P(rbox(0.72, 0.26, 0.5, 0.06), DARK2, [0, -0.03, 0]), P(cyl(0.11, 0.11, 0.78, 12), DARK, [0, -0.1, 0], [0, 0, Math.PI / 2])]), mat);

  const spine = joint(hips, 0, 0.12, 0);
  const T = [
    P(cyl(0.3, 0.34, 0.16, 14), DARK, [0, 0, 0]),
    P(rbox(0.96, 0.8, 0.62, 0.08, 3), '#7a6e5e', [0, 0.5, 0], [0, 0, 0], [1, 1, 1], 0.05),
    // patchwork: a blue car door, a red hood panel
    P(rbox(0.42, 0.34, 0.03, 0.02), '#3a6a9a', [-0.22, 0.7, -0.32], [0, 0, 0.04]),
    P(rbox(0.3, 0.13, 0.01, 0.01), '#14181c', [-0.22, 0.78, -0.337], [0, 0, 0.04]),
    P(box(0.06, 0.02, 0.02), CHROME, [-0.1, 0.66, -0.34]),
    P(rbox(0.4, 0.3, 0.03, 0.02), '#a83a2a', [0.25, 0.68, -0.32], [0, 0, -0.05]),
    // radiator grille chest + bumper
    P(rbox(0.56, 0.22, 0.05, 0.02), CHROME, [0, 0.33, -0.33]),
    P(rbox(0.8, 0.09, 0.09, 0.03), STEEL, [0, 0.17, -0.34]),
    // exhaust stacks
    P(cyl(0.06, 0.06, 0.55, 10), DARK, [-0.3, 1.0, 0.25]), P(cyl(0.06, 0.06, 0.45, 10), DARK, [0.3, 0.95, 0.25]),
    P(cyl(0.075, 0.075, 0.05, 10), STEEL, [-0.3, 1.28, 0.25]), P(cyl(0.075, 0.075, 0.05, 10), STEEL, [0.3, 1.18, 0.25]),
    // tyre shoulder pads
    P(new THREE.TorusGeometry(0.17, 0.08, 8, 18), '#1a1a1c', [-0.56, 0.84, 0], [Math.PI / 2, 0.35, 0], [1, 1, 1], 0.06),
    P(new THREE.TorusGeometry(0.17, 0.08, 8, 18), '#1a1a1c', [0.56, 0.84, 0], [Math.PI / 2, -0.35, 0], [1, 1, 1], 0.06),
    P(rbox(0.6, 0.5, 0.14, 0.04), DARK2, [0, 0.55, 0.36]),
  ];
  for (let i = 0; i < 6; i++) T.push(P(box(0.46, 0.018, 0.02), SLOT, [0, 0.27 + i * 0.024, -0.36]));
  for (let i = 0; i < 7; i++) T.push(P(sphere(rand(0.05, 0.1), 8, 6), RUST, [rand(-0.45, 0.45), rand(0.15, 0.85), pick([-0.315, 0.315])], [0, 0, 0], [1, 1, 0.12], 0.2));
  for (let i = 0; i < 10; i++) T.push(P(sphere(0.018, 6, 4), STEEL, [rand(-0.44, 0.44), rand(0.15, 0.88), -0.315]));
  seg(spine, bake(T), mat);
  spine.add(new THREE.Mesh(bake([P(sphere(0.06, 12, 8), '#fff', [-0.33, 0.33, -0.36], [0, 0, 0], [1, 1, 0.4]), P(sphere(0.06, 12, 8), '#fff', [0.33, 0.33, -0.36], [0, 0, 0], [1, 1, 0.4])]), lights));
  // licence plate
  const plate = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 48; const g = c.getContext('2d');
    g.fillStyle = '#e8e0c8'; g.fillRect(0, 0, 128, 48); g.strokeStyle = '#223'; g.lineWidth = 4; g.strokeRect(3, 3, 122, 42);
    g.fillStyle = '#1a2a6a'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('STEVE', 64, 26);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.09), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
    m.position.set(0, 0.17, -0.39); m.rotation.y = Math.PI; return m;
  })();
  spine.add(plate);

  // head: an old CRT telly with rabbit ears and a traffic cone hat
  const neck = joint(spine, 0, 0.92, 0);
  seg(neck, bake([
    P(cyl(0.1, 0.13, 0.12, 10), DARK, [0, 0.04, 0]),
    P(rbox(0.58, 0.44, 0.46, 0.07, 3), '#c8b890', [0, 0.3, 0], [0, 0, 0], [1, 1, 1], 0.04),
    P(rbox(0.46, 0.35, 0.03, 0.04), '#2a2620', [-0.04, 0.3, -0.225]),
    P(cyl(0.035, 0.035, 0.04, 10), '#3a3428', [0.22, 0.38, -0.235], [Math.PI / 2, 0, 0]),
    P(cyl(0.035, 0.035, 0.04, 10), '#3a3428', [0.22, 0.27, -0.235], [Math.PI / 2, 0, 0]),
    P(cyl(0.01, 0.01, 0.4, 5), DARK, [0.08, 0.66, 0.05], [0, 0, -0.5]), P(cyl(0.01, 0.01, 0.4, 5), DARK, [0.14, 0.66, 0.05], [0, 0, -0.85]),
    P(sphere(0.025, 8, 6), STEEL, [0.17, 0.83, 0.05]), P(sphere(0.025, 8, 6), STEEL, [0.3, 0.77, 0.05]),
    P(box(0.27, 0.03, 0.27), '#ff6a1a', [-0.13, 0.535, 0], [0, 0.3, 0]),
    P(new THREE.ConeGeometry(0.12, 0.34, 16), '#ff6a1a', [-0.14, 0.7, 0], [0, 0, 0.18]),
    P(cyl(0.064, 0.082, 0.06, 16), '#f0f0e8', [-0.155, 0.69, 0], [0, 0, 0.18]),
  ]), mat);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3), screen.mat);
  face.position.set(-0.04, 0.3, -0.242); face.rotation.y = Math.PI; neck.add(face);

  // arms: left = crane claw, right = engine-block fist
  const UA = 0.45, FA = 0.42;
  const upper = (paint) => bake([P(sphere(0.15, 12, 8), DARK, [0, 0, 0]), P(limb(0.1, 0.09, UA, 10), DARK2), P(cyl(0.14, 0.12, UA * 0.5, 12), paint, [0, -UA * 0.4, 0], [0, 0, 0], [1, 1, 1], 0.04)]);
  const claw = bake([
    P(sphere(0.12, 10, 8), DARK, [0, 0, 0]), P(limb(0.13, 0.11, FA * 0.85, 12), '#e8a818', [0, 0, 0], [0, 0, 0], [1, 1, 1], 0.04),
    P(cyl(0.12, 0.14, 0.08, 12), DARK, [0, -FA * 0.9, 0]),
    ...[0, 1, 2].map((i) => { const a = i * Math.PI * 2 / 3; return P(rbox(0.05, 0.24, 0.07, 0.02), STEEL, [Math.sin(a) * 0.09, -FA - 0.1, Math.cos(a) * 0.09], [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35]); }),
  ]);
  const fist = bake([
    P(sphere(0.12, 10, 8), DARK, [0, 0, 0]), P(limb(0.13, 0.12, FA * 0.8, 12), '#3a6a9a', [0, 0, 0], [0, 0, 0], [1, 1, 1], 0.04),
    P(rbox(0.28, 0.26, 0.28, 0.05), DARK2, [0, -FA - 0.04, 0]),
    ...[-0.08, 0, 0.08].map((x) => P(cyl(0.03, 0.03, 0.3, 8), STEEL, [x, -FA - 0.04, 0], [Math.PI / 2, 0, 0])),
  ]);
  const arms = [[-1, '#5a6a4a', claw], [1, '#a83a2a', fist]].map(([sx, paint, fore]) => {
    const sh = joint(spine, sx * 0.62, 0.78, 0);
    seg(sh, upper(paint), mat);
    const el = joint(sh, 0, -UA, 0);
    seg(el, fore, mat);
    const hand = joint(el, 0, -FA - 0.12, 0);
    return { sh, el, hand, sx };
  });
  const car = new THREE.Mesh(carGeo({ paint: pick(['#3a6a9a', '#c8a030', '#5a8a4a']) }), mat);
  car.scale.setScalar(0.24); car.rotation.set(0, Math.PI / 2, Math.PI); car.position.set(0, -0.1, 0); car.visible = false;
  arms[1].hand.add(car);

  // legs: oil drum shin on the left, hazard-striped girder on the right
  const TH = 0.45, SH = 0.45;
  const thigh = bake([P(sphere(0.12, 10, 8), DARK, [0, 0, 0]), P(limb(0.08, 0.08, TH, 8), DARK2), P(rbox(0.24, TH * 0.55, 0.26, 0.04), '#7a6e5e', [0, -TH * 0.42, 0])]);
  const drum = bake([
    P(sphere(0.11, 10, 8), DARK, [0, 0, 0]),
    P(cyl(0.17, 0.17, SH * 0.85, 16), '#b83a2a', [0, -SH * 0.47, 0], [0, 0, 0], [1, 1, 1], 0.05),
    P(new THREE.TorusGeometry(0.17, 0.015, 5, 18), DARK2, [0, -SH * 0.3, 0], [Math.PI / 2, 0, 0]),
    P(new THREE.TorusGeometry(0.17, 0.015, 5, 18), DARK2, [0, -SH * 0.65, 0], [Math.PI / 2, 0, 0]),
    P(rbox(0.32, 0.1, 0.5, 0.04), DARK, [0, -SH, -0.06]),
  ]);
  const girder = [P(sphere(0.11, 10, 8), DARK, [0, 0, 0]), P(rbox(0.26, SH * 0.85, 0.28, 0.03), '#e8a818', [0, -SH * 0.47, 0]), P(rbox(0.32, 0.1, 0.5, 0.04), DARK, [0, -SH, -0.06])];
  for (let k = -2; k <= 2; k++) girder.push(P(box(0.05, 0.1, 0.012), SLOT, [k * 0.06, -SH * 0.47, -0.145], [0, 0, 0.6]));
  const legs = [[-1, drum], [1, bake(girder)]].map(([sx, shin]) => {
    const hip = joint(hips, sx * 0.25, -0.06, 0);
    seg(hip, thigh, mat);
    const knee = joint(hip, 0, -TH, 0);
    seg(knee, shin, mat);
    return { hip, knee };
  });

  const ac = actionClock();
  let ph = 0, flash = 0, flinch = 0, dying = 0;
  const head = {};

  function pose(dt, walk) {
    ph += dt * 2.6 * walk;
    const s = Math.sin(ph), c = Math.cos(ph);
    const base = {
      hipsY: 1.0 - Math.abs(c) * 0.05 * walk, spineX: -0.08 + flinch * 0.15, spineY: s * 0.08, spineZ: 0, neckX: 0.05, neckY: Math.sin(ph * 0.3) * 0.2,
      lHip: s * 0.32 * walk, rHip: -s * 0.32 * walk, lKnee: -(Math.max(0, c) * 0.7 * walk + 0.05), rKnee: -(Math.max(0, -c) * 0.7 * walk + 0.05),
      lShX: 0.25 - s * 0.25 * walk, rShX: 0.25 + s * 0.25 * walk, lShZ: -0.2, rShZ: 0.2, lEl: 0.5, rEl: 0.5,
    };
    const w = ac.tick(dt), t = ac.t, W = ac.W;
    let o = null;
    if (ac.name === 'slam') {
      if (t < W) { const k = easeOut(t / W); o = { lShX: 3.0 * k, rShX: 3.0 * k, lEl: 0.3, rEl: 0.3, spineX: 0.3 * k, lShZ: -0.15, rShZ: 0.15, neckX: -0.2 }; }
      else { const k = easeOut(Math.min(1, (t - W) / 0.12)); o = { lShX: lerp(3.0, 0.75, k), rShX: lerp(3.0, 0.75, k), lEl: 0.2, rEl: 0.2, spineX: lerp(0.3, -0.55, k), hipsY: lerp(1.0, 0.86, k), lKnee: -0.5 * k, rKnee: -0.5 * k, lShZ: -0.15, rShZ: 0.15 }; }
    } else if (ac.name === 'throw') {
      if (t < W) { const k = easeOut(t / W); o = { rShX: lerp(0.25, -1.3, k), rEl: lerp(0.5, 1.4, k), rShZ: 0.35, spineY: 0.45 * k, spineX: 0.15 * k, lShX: 0.8 * k }; }
      else { const k = easeOut(Math.min(1, (t - W) / 0.16)); o = { rShX: lerp(-1.3, 2.0, k), rEl: lerp(1.4, 0.1, k), rShZ: 0.2, spineY: lerp(0.45, -0.4, k), spineX: lerp(0.15, -0.25, k), lShX: lerp(0.8, -0.2, k) }; }
    } else if (ac.name === 'roar') {
      const j = Math.sin(t * 40) * 0.03;
      o = { lShX: 0.5, rShX: 0.5, lShZ: -1.35 + j, rShZ: 1.35 - j, lEl: 0.9, rEl: 0.9, spineX: 0.35, neckX: 0.55 + j, hipsY: 0.97 };
    }
    const q = mixPose(base, o, w);
    hips.position.y = q.hipsY;
    spine.rotation.set(q.spineX, q.spineY, q.spineZ);
    neck.rotation.set(q.neckX, q.neckY, 0);
    legs[0].hip.rotation.x = q.lHip; legs[1].hip.rotation.x = q.rHip; legs[0].knee.rotation.x = q.lKnee; legs[1].knee.rotation.x = q.rKnee;
    arms[0].sh.rotation.set(q.lShX, 0, q.lShZ); arms[1].sh.rotation.set(q.rShX, 0, q.rShZ);
    arms[0].el.rotation.x = q.lEl; arms[1].el.rotation.x = q.rEl;
  }

  root.scale.setScalar(3.2);
  return {
    root, paint: new THREE.Color('#7a6e5e'),
    act(name, W, post) { ac.start(name, W, post); if (name === 'roar') screen.set('roar'); else if (screen.mood === 'roar') screen.set('angry'); },
    get acting() { return ac.name; },
    update(dt, walk = 1) {
      flinch = Math.max(0, flinch - dt * 4); flash = Math.max(0, flash - dt * 9);
      mat.emissive.setScalar(flash * 0.35);
      if (ac.name === 'roar' && ac.t > ac.W) screen.set('angry');
      screen.update(dt);
      pose(dt, walk);
    },
    mood(m) { screen.set(m); },
    hit() { flash = 1; flinch = Math.min(1, flinch + 0.3); },
    recoil() {},
    holdCar(on) { car.visible = on; },
    handWorld(side, out) { return arms[side > 0 ? 1 : 0].hand.getWorldPosition(out); },
    eyeWorld(out) { return face.getWorldPosition(out); },
    exhaustWorld(i, out) { return out.set(i ? -0.3 : 0.3, 1.3, 0.25).applyMatrix4(spine.matrixWorld); },
    die(dt) {
      dying += dt;
      flash = Math.max(0, flash - dt * 9); mat.emissive.setScalar(flash * 0.35);
      lights.emissiveIntensity = dying < 1.5 ? (Math.random() < 0.4 ? 0.3 : 5) : 0;
      if (dying < 1.4) {                       // staggers, sparks flying (the fight adds explosions)
        const j = Math.sin(dying * 30) * 0.05;
        spine.rotation.set(-0.1 + j, Math.sin(dying * 9) * 0.2, j);
        arms[0].sh.rotation.set(0.2, 0, -0.5 + j); arms[1].sh.rotation.set(0.2, 0, 0.5 - j);
        if (dying > 0.2) screen.set('static');
      } else {
        if (!head.v) { root.attach(neck); head.v = new THREE.Vector3(rand(-0.4, 0.4), 1.6, rand(0.1, 0.5)); head.spin = rand(-4, 4); }
        if (neck.position.y > 0.2 || head.v.y > 0) { head.v.y -= 4 * dt; neck.position.addScaledVector(head.v, dt); neck.rotation.x += head.spin * dt; neck.rotation.z += head.spin * 0.5 * dt; }
        const k = easeOut(Math.min(1, (dying - 1.4) / 0.9));
        body.rotation.x = k * 1.45; body.position.y = k * 0.25;
        arms[0].sh.rotation.set(-2.4 * k, 0, -0.5); arms[1].sh.rotation.set(-2.2 * k, 0, 0.6);
        legs[0].hip.rotation.x = -0.3 * k; legs[1].knee.rotation.x = -0.6 * k;
      }
      screen.update(dt);
      if (dying > 3.6) root.position.y -= dt * 0.8;
      return dying > 5;
    },
    dispose() { mat.dispose(); lights.dispose(); screen.dispose(); plate.material.map.dispose(); plate.material.dispose(); root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); },
  };
}

// ================================================================ THE MOTHERBOARD
function motherboard() {
  const mat = newMat();
  const traceMat = new THREE.MeshStandardMaterial({ color: '#022', emissive: '#3affd8', emissiveIntensity: 3 });
  const ledA = new THREE.MeshStandardMaterial({ color: '#020', emissive: '#4aff5a', emissiveIntensity: 4 });
  const ledB = new THREE.MeshStandardMaterial({ color: '#220', emissive: '#ffb21a', emissiveIntensity: 4 });
  const plasmaMat = new THREE.MeshStandardMaterial({ color: '#200830', emissive: '#c45aff', emissiveIntensity: 4 });
  const screen = makeScreen(320, 200, '#3affd8');
  const root = new THREE.Group(); root.rotation.y = Math.PI;
  const body = joint(root, 0, 0, 0);

  // tank treads
  const B = [];
  for (const sx of [-1, 1]) {
    B.push(P(rbox(0.5, 0.52, 2.0, 0.2, 3), DARK, [sx * 0.86, 0.26, 0], [0, 0, 0], [1, 1, 1], 0.06));
    for (const z of [-0.7, -0.23, 0.23, 0.7]) B.push(P(cyl(0.17, 0.17, 0.54, 14), STEEL, [sx * 0.86, 0.26, z], [0, 0, Math.PI / 2]));
    B.push(P(rbox(0.56, 0.14, 1.7, 0.04), '#c8a030', [sx * 0.86, 0.6, 0]));
  }
  B.push(P(rbox(1.5, 0.36, 1.8, 0.08), DARK2, [0, 0.62, 0]));
  // mainframe
  B.push(P(rbox(2.1, 1.2, 1.1, 0.1, 3), '#2a3a44', [0, 1.36, 0.05], [0, 0, 0], [1, 1, 1], 0.03));
  B.push(P(rbox(1.7, 0.92, 0.04, 0.02), '#1a5a32', [0, 1.36, -0.51]));                           // circuit board front
  for (let i = 0; i < 7; i++) B.push(P(rbox(rand(0.14, 0.26), rand(0.1, 0.18), 0.05, 0.01), SLOT, [rand(-0.7, 0.7), rand(1.0, 1.7), -0.54]));
  for (let i = 0; i < 12; i++) B.push(P(box(rand(0.1, 0.5), 0.012, 0.01), '#c8a040', [rand(-0.6, 0.6), rand(0.98, 1.74), -0.535]));
  for (let i = 0; i < 6; i++) B.push(P(cyl(0.025, 0.025, 0.07, 8), pick(['#2a4a8a', '#8a2a2a', '#c8c8c0']), [rand(-0.7, 0.7), rand(1.0, 1.7), -0.56], [Math.PI / 2, 0, 0]));
  // server racks on the shoulders
  for (const sx of [-1, 1]) {
    B.push(P(rbox(0.36, 1.5, 0.9, 0.04), '#22262c', [sx * 1.22, 1.45, 0.1]));
    for (let r = 0; r < 6; r++) B.push(P(box(0.3, 0.015, 0.01), SLOT, [sx * 1.22, 0.85 + r * 0.22, -0.355]));
  }
  // vents and a fan on top
  B.push(P(cyl(0.22, 0.22, 0.08, 18), DARK, [-0.5, 1.99, 0.2]), P(rbox(0.5, 0.06, 0.3, 0.02), DARK2, [0.45, 1.99, 0.35]));
  B.push(P(cyl(0.13, 0.17, 0.5, 12), DARK, [0, 2.15, 0.15]));
  seg(body, bake(B), mat);
  const T = [];
  for (let i = 0; i < 9; i++) { const y = rand(0.98, 1.76), x0 = rand(-0.8, 0.2); T.push(P(box(rand(0.2, 0.6), 0.015, 0.012), '#fff', [x0 + 0.3, y, -0.55])); T.push(P(box(0.015, rand(0.1, 0.3), 0.012), '#fff', [x0, y - 0.08, -0.55])); }
  body.add(new THREE.Mesh(bake(T), traceMat));
  const LA = [], LB = [];
  for (const sx of [-1, 1]) for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) (Math.random() < 0.5 ? LA : LB).push(P(box(0.035, 0.02, 0.012), '#fff', [sx * 1.22 - 0.1 + c * 0.065, 0.9 + r * 0.22, -0.36]));
  body.add(new THREE.Mesh(bake(LA), ledA), new THREE.Mesh(bake(LB), ledB));
  // tread lugs (slide to fake rolling)
  const lugs = joint(body, 0, 0, 0);
  const L = [];
  for (const sx of [-1, 1]) for (let i = 0; i < 11; i++) L.push(P(box(0.5, 0.035, 0.08), '#15171a', [sx * 0.86, 0.53, -1.0 + i * 0.2]));
  seg(lugs, bake(L), mat);
  // satellite dish
  const dish = joint(body, 0.55, 2.0, 0.3);
  seg(dish, bake([P(cyl(0.03, 0.03, 0.3, 6), DARK, [0, 0.15, 0]), P(lathe([[0.02, 0], [0.18, 0.04], [0.3, 0.12], [0.31, 0.13]], 18), '#c8c8c0', [0, 0.3, 0], [-0.9, 0, 0]), P(sphere(0.03, 8, 6), '#ff3a1a', [0, 0.45, -0.12])]), mat);

  // monitor head on a neck
  const head = joint(body, 0, 2.4, 0.12);
  seg(head, bake([
    P(rbox(1.5, 0.98, 0.26, 0.07, 3), '#1a1e24', [0, 0.3, 0]),
    P(rbox(0.5, 0.2, 0.2, 0.04), DARK2, [0, -0.25, 0.05]),
    P(rbox(1.52, 0.06, 0.28, 0.02), '#c8a030', [0, -0.18, 0]),
  ]), mat);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.82), screen.mat);
  face.position.set(0, 0.32, -0.135); face.rotation.y = Math.PI; head.add(face);
  // cables from the body to the head
  const cable = (a, b, c) => P(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(...a), new THREE.Vector3(...b), new THREE.Vector3(...c)]), 16, 0.035, 6), '#111', [0, 0, 0], [0, 0, 0], [1, 1, 1], 0.02);
  seg(body, bake([cable([-0.6, 1.9, 0.4], [-0.8, 2.25, 0.5], [-0.5, 2.5, 0.3]), cable([0.7, 1.9, 0.45], [0.9, 2.3, 0.4], [0.55, 2.55, 0.3])]), mat);

  // cannon arms on the racks
  const UA = 0.55, FA = 0.62;
  const upper = bake([P(sphere(0.16, 12, 8), DARK, [0, 0, 0]), P(limb(0.1, 0.09, UA, 10), DARK2), P(cyl(0.035, 0.035, UA * 0.8, 6), STEEL, [0.12, -UA * 0.45, 0])]);
  const cannon = bake([
    P(sphere(0.13, 12, 8), DARK, [0, 0, 0]), P(rbox(0.3, 0.3, 0.3, 0.05), '#2a3a44', [0, -0.16, 0]),
    P(cyl(0.13, 0.15, FA * 0.75, 14), DARK2, [0, -FA * 0.55, 0]),
    P(cyl(0.16, 0.16, 0.06, 14), '#c8a030', [0, -FA * 0.35, 0]),
    P(cyl(0.15, 0.13, 0.08, 14), DARK, [0, -FA * 0.95, 0]),
  ]);
  const arms = [-1, 1].map((sx) => {
    const sh = joint(body, sx * 1.22, 2.05, -0.05);
    seg(sh, upper, mat);
    const el = joint(sh, 0, -UA, 0);
    seg(el, cannon, mat);
    el.add(new THREE.Mesh(bake([P(new THREE.TorusGeometry(0.1, 0.03, 6, 16), '#fff', [0, -FA, 0], [Math.PI / 2, 0, 0])]), plasmaMat));
    const muzzle = joint(el, 0, -FA - 0.1, 0);
    return { sh, el, muzzle, sx, kick: 0 };
  });

  const ac = actionClock();
  let ph = 0, flash = 0, flinch = 0, dying = 0, rollZ = 0, ledT = 0;

  function pose(dt, walk) {
    ph += dt * 2 * walk;
    rollZ = (rollZ + dt * walk * 1.2) % 0.2; lugs.position.z = -rollZ;
    dish.rotation.y += dt * 0.8;
    const s = Math.sin(ph);
    const base = {
      bodyY: Math.abs(Math.sin(ph * 2)) * 0.015, bodyX: flinch * 0.06, headX: 0.05 + flinch * 0.2, headY: Math.sin(ph * 0.35) * 0.25,
      lShX: 1.25 + s * 0.06, rShX: 1.25 - s * 0.06, lShZ: -0.15, rShZ: 0.15, lEl: 0.25, rEl: 0.25,
    };
    const w = ac.tick(dt), t = ac.t, W = ac.W;
    let o = null;
    if (ac.name === 'slam') {
      if (t < W) { const k = easeOut(t / W); o = { lShX: 3.0 * k + 1.25 * (1 - k), rShX: 3.0 * k + 1.25 * (1 - k), lEl: 0.1, rEl: 0.1, bodyX: 0.12 * k, headX: -0.15 }; }
      else { const k = easeOut(Math.min(1, (t - W) / 0.12)); o = { lShX: lerp(3.0, 0.55, k), rShX: lerp(3.0, 0.55, k), lEl: 0.1, rEl: 0.1, bodyX: lerp(0.12, -0.12, k), bodyY: -0.05 * k }; }
    } else if (ac.name === 'fire') {
      o = { lShX: 1.45, rShX: 1.45, lEl: 0.05, rEl: 0.05, headY: 0 };
    } else if (ac.name === 'laser') {
      o = { headX: -0.12, headY: 0, bodyX: -0.05, lShX: 0.6, rShX: 0.6, lShZ: -0.5, rShZ: 0.5 };
    } else if (ac.name === 'roar') {
      const j = Math.sin(t * 40) * 0.03;
      o = { lShX: 2.4, rShX: 2.4, lShZ: -0.7 + j, rShZ: 0.7 - j, lEl: 0.3, rEl: 0.3, headX: 0.3 + j, bodyX: 0.08 };
    }
    const q = mixPose(base, o, w);
    body.position.y = q.bodyY; body.rotation.x = q.bodyX;
    head.rotation.set(q.headX, q.headY, 0);
    for (const a of arms) {
      a.kick = Math.max(0, a.kick - dt * 5);
      a.sh.rotation.set(a.sx < 0 ? q.lShX : q.rShX, 0, a.sx < 0 ? q.lShZ : q.rShZ);
      a.el.rotation.x = (a.sx < 0 ? q.lEl : q.rEl) - a.kick * 0.5;
    }
    ledT -= dt;
    if (ledT <= 0) { ledT = ac.name === 'roar' ? 0.05 : rand(0.1, 0.4); ledA.emissiveIntensity = Math.random() < 0.5 ? 1 : 5; ledB.emissiveIntensity = Math.random() < 0.5 ? 1 : 5; }
  }

  root.scale.setScalar(2.5);
  return {
    root, paint: new THREE.Color('#2a3a44'),
    act(name, W, post) {
      ac.start(name, W, post);
      screen.set(name === 'roar' ? 'roar' : name === 'laser' ? 'laser' : screen.mood === 'hurt' ? 'hurt' : 'angry');
    },
    get acting() { return ac.name; },
    update(dt, walk = 1) {
      flinch = Math.max(0, flinch - dt * 4); flash = Math.max(0, flash - dt * 9);
      mat.emissive.setScalar(flash * 0.3);
      if (!ac.name && (screen.mood === 'roar' || screen.mood === 'laser')) screen.set('angry');
      screen.update(dt);
      pose(dt, walk);
    },
    mood(m) { screen.set(m); },
    hit() { flash = 1; flinch = Math.min(1, flinch + 0.3); },
    recoil(side) { arms[side > 0 ? 1 : 0].kick = 1; },
    holdCar() {},
    handWorld(side, out) { return arms[side > 0 ? 1 : 0].muzzle.getWorldPosition(out); },
    eyeWorld(out) { return face.getWorldPosition(out); },
    exhaustWorld(i, out) { return out.set(i ? -0.5 : 0.45, 2.05, 0.25).applyMatrix4(body.matrixWorld); },
    die(dt) {
      dying += dt;
      flash = Math.max(0, flash - dt * 9); mat.emissive.setScalar(flash * 0.3);
      if (dying > 0.3 && screen.mood !== 'bsod') screen.set('bsod');
      traceMat.emissiveIntensity = Math.max(0, 3 - dying * 1.5) * (Math.random() < 0.3 ? 0.2 : 1);
      ledA.emissiveIntensity = ledB.emissiveIntensity = dying < 2 && Math.random() < 0.5 ? 4 : 0;
      plasmaMat.emissiveIntensity = Math.max(0, 4 - dying * 2);
      const k = easeOut(Math.min(1, dying / 2.2));
      body.rotation.set(-0.12 * k + Math.sin(dying * 25) * 0.02 * (1 - k), 0, 0.05 * k);
      head.rotation.set(-0.35 * k, 0.2 * k, 0.15 * k);
      for (const a of arms) { a.sh.rotation.set(lerp(1.25, 0.1, k), 0, a.sx * 0.3 * k); a.el.rotation.x = 0.3 * k; }
      if (dying > 3.6) root.position.y -= dt * 0.7;
      return dying > 5.2;
    },
    dispose() {
      for (const m of [mat, traceMat, ledA, ledB, plasmaMat]) m.dispose();
      screen.dispose(); root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    },
  };
}

// ================================================================ MINI-BOSSES
// A regular robot blown up to boss size. It can't pose its limbs like the real bosses, so actions
// are whole-body: lean back on the windup, lunge on the strike, wobble on a roar.
function miniBoss(kind, scale) {
  const r = makeRobot(kind);
  r.root.scale.multiplyScalar(scale);
  const root = new THREE.Group(), tilt = new THREE.Group();
  root.add(tilt); tilt.add(r.root);
  const clock = actionClock(), headY = ENEMIES[kind].headY * ENEMIES[kind].scale * scale;
  let dying = 0;
  return {
    root, paint: r.paint,
    get acting() { return clock.name; },
    act(name, W = 1, post = 0.7) { clock.start(name, W, post); },
    update(dt, walk = 1) {
      const w = clock.tick(dt), t = clock.t;
      r.update(dt, clock.name ? 0.2 : walk, 0);
      let lean = 0, hop = 0, roll = 0;
      if (clock.name === 'slam') {
        lean = t < clock.W ? -0.22 * Math.min(1, t / clock.W) : 0.28 * Math.max(0, 1 - (t - clock.W) / 0.4);
        hop = t < clock.W ? 0.5 * Math.sin(Math.PI * Math.min(1, t / clock.W)) : 0;
      } else if (clock.name === 'roar') { roll = Math.sin(t * 22) * 0.07; lean = -0.12; }
      else if (clock.name === 'fire') lean = -0.08;
      tilt.rotation.x = lean * w; tilt.rotation.z = roll * w; tilt.position.y = hop * w;
    },
    mood() {},
    hit() { r.hit(); },
    recoil() { r.spit(); },
    holdCar() {},
    handWorld(side, out) { return out.set(root.position.x + side * 0.35 * scale, headY * 0.92, root.position.z + 0.4 * scale); },
    eyeWorld(out) { return out.set(root.position.x, headY * 0.95, root.position.z + 0.3 * scale); },
    die(dt) { dying += dt; r.die(dt); tilt.rotation.x = -Math.min(0.5, dying * 0.15); return dying > 4.2; },
    dispose() { r.dispose(); },
  };
}

export function makeBoss(id) {
  if (id === 'frank') return miniBoss('loader', 1.75);
  if (id === 'maude') return miniBoss('mortar', 2.6);
  return id === 'motherboard' ? motherboard() : steve();
}
