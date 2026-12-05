import * as THREE from 'three';
import { P, bake, box, rbox, sphere, cyl, rand, pick } from './modeling.js';

// Procedural roadside set dressing: ruined buildings and wrecked cars.

// ----------------------------------------------------------------- ruined building
// Floors of slabs and window piers on all four sides, a dark interior so windows read as holes,
// a jagged collapsed top, rebar, and a rubble skirt.
export function ruinGeo({ w = 10, d = 9, floors = 4, facade = '#9a8f80' } = {}) {
  const parts = [], FH = 3, T = 0.3;
  const slab = '#b3a998', dark = '#15120f';
  const collapseSide = pick([-1, 1]);
  parts.push(P(box(w - 0.6, floors * FH - 0.3, d - 0.6), dark, [0, (floors * FH) / 2, 0], [0, 0, 0], [1, 1, 1], 0));

  const sides = [[0, d / 2, w], [Math.PI, d / 2, w], [Math.PI / 2, w / 2, d], [-Math.PI / 2, w / 2, d]];
  for (let f = 0; f < floors; f++) {
    const y0 = f * FH, top = f === floors - 1, nearTop = f >= floors - 2;
    // floor slab (missing chunks near the top)
    if (!top || Math.random() < 0.5) parts.push(P(box(w + 0.2, 0.25, d + 0.2), slab, [0, y0 + FH - 0.12, 0]));
    for (const [ry, off, L] of sides) {
      const n = Math.max(1, Math.floor((L - 0.8) / 2.3));
      const pier = (L - n * 1.5) / (n + 1);
      const put = (lx, ly, sw, sh) => {
        // ruin: knock out pieces on one corner of the upper floors
        const wx = Math.cos(ry) * lx, wz = -Math.sin(ry) * lx;
        if (nearTop && (wx * collapseSide > w * 0.1 || wz * collapseSide > d * 0.15) && Math.random() < (top ? 0.85 : 0.45)) return;
        if (top && Math.random() < 0.25) return;
        const hh = top ? sh * rand(0.4, 1) : sh;
        const px = Math.cos(ry) * lx + Math.sin(ry) * off, pz = -Math.sin(ry) * lx + Math.cos(ry) * off;
        parts.push(P(box(sw, hh, T), facade, [px, ly - (sh - hh) / 2, pz], [0, ry, 0], [1, 1, 1], 0.06));
      };
      put(0, y0 + 0.45, L, 0.9);                                  // below windows
      if (!top) put(0, y0 + 2.6, L, 0.55);                        // lintel band
      for (let k = 0; k <= n; k++) put(-L / 2 + pier / 2 + k * (pier + 1.5), y0 + 1.6, pier, 1.4);
      // occasional balcony / AC unit
      if (!top && f > 0 && Math.random() < 0.15) {
        const lx = rand(-L / 3, L / 3), px = Math.cos(ry) * lx + Math.sin(ry) * (off + 0.35), pz = -Math.sin(ry) * lx + Math.cos(ry) * (off + 0.35);
        parts.push(P(box(0.8, 0.5, 0.5), '#8a8a84', [px, y0 + 1.2, pz], [0, ry, 0]));
      }
    }
  }
  // rebar sticking out of the broken top
  for (let i = 0; i < 10; i++) {
    parts.push(P(cyl(0.025, 0.025, rand(0.6, 1.6), 4), '#4a2e1e', [rand(-w / 2, w / 2), floors * FH - rand(0.5, 2), rand(-d / 2, d / 2)], [rand(-0.5, 0.5), 0, rand(-0.5, 0.5)]));
  }
  // rubble skirt
  for (let i = 0; i < 26; i++) {
    const s = rand(0.3, 1.1), side = pick([-1, 1]);
    const onX = Math.random() < 0.5;
    const x = onX ? side * (w / 2 + rand(0, 1.8)) : rand(-w / 2, w / 2), z = onX ? rand(-d / 2, d / 2) : side * (d / 2 + rand(0, 1.8));
    parts.push(P(new THREE.DodecahedronGeometry(s, 0), pick(['#6a6258', '#5a544c', '#77706a']), [x, s * 0.3, z], [rand(0, 3), rand(0, 3), 0], [1, rand(0.4, 0.8), 1], 0.08));
  }
  // grime: dark band at street level
  return bake(parts);
}

// ----------------------------------------------------------------- wrecked cars
export function carGeo({ paint = '#7a2a22', burnt = false, van = false } = {}) {
  const body = burnt ? '#2e2622' : paint, glass = '#14181c', trim = '#1c1c1e', rust = '#6a3a22';
  const L = van ? 4.6 : 4.2, cabH = van ? 0.95 : 0.52, cabL = van ? 3.4 : 2.1;
  const parts = [
    P(rbox(1.82, 0.6, L, 0.14, 3), body, [0, 0.62, 0], [0, 0, 0], [1, 1, 1], burnt ? 0.12 : 0.05),
    P(rbox(1.62, cabH, cabL, 0.12, 3), body, [0, 0.92 + cabH / 2, van ? 0.4 : 0.15], [0, 0, 0], [1, 1, 1], burnt ? 0.12 : 0.05),
    P(rbox(1.645, cabH * 0.62, cabL - 0.15, 0.06, 2), glass, [0, 0.95 + cabH * 0.5, van ? 0.4 : 0.15]),   // window band
    P(rbox(1.86, 0.18, 0.2, 0.05), trim, [0, 0.45, -L / 2 + 0.05]),
    P(rbox(1.86, 0.18, 0.2, 0.05), trim, [0, 0.45, L / 2 - 0.05]),
    P(box(0.3, 0.12, 0.04), burnt ? '#222' : '#d8d4c0', [-0.6, 0.72, -L / 2 - 0.01]),
    P(box(0.3, 0.12, 0.04), burnt ? '#222' : '#d8d4c0', [0.6, 0.72, -L / 2 - 0.01]),
    P(box(0.3, 0.1, 0.04), burnt ? '#222' : '#8a1a14', [-0.65, 0.75, L / 2 + 0.01]),
    P(box(0.3, 0.1, 0.04), burnt ? '#222' : '#8a1a14', [0.65, 0.75, L / 2 + 0.01]),
  ];
  // rust / scorch patches
  for (let i = 0; i < (burnt ? 10 : 4); i++) {
    parts.push(P(sphere(rand(0.15, 0.35), 8, 6), burnt ? pick([rust, '#1a1614', '#4a3a30']) : rust, [pick([-0.91, 0.91]), rand(0.45, 0.85), rand(-L / 2 + 0.3, L / 2 - 0.3)], [0, 0, 0], [0.08, 1, 1.4], 0.2));
  }
  // wheels (a burnt car sits on its rims, sometimes one is missing)
  const missing = burnt && Math.random() < 0.6 ? (Math.random() * 4) | 0 : -1;
  [[-0.86, -1.35], [0.86, -1.35], [-0.86, 1.35], [0.86, 1.35]].forEach(([x, z], i) => {
    if (i === missing) return;
    parts.push(P(cyl(0.36, 0.36, 0.26, 14), burnt ? '#2a2826' : '#161616', [x, 0.36, z * (L / 4.2)], [0, 0, Math.PI / 2]));
    parts.push(P(cyl(0.18, 0.18, 0.27, 10), burnt ? '#5a4a40' : '#7a7a7a', [x, 0.36, z * (L / 4.2)], [0, 0, Math.PI / 2]));
  });
  const g = bake(parts);
  if (missing >= 0) {   // slump toward the missing wheel
    const [x, z] = [[-0.86, -1.35], [0.86, -1.35], [-0.86, 1.35], [0.86, 1.35]][missing];
    g.rotateZ(-Math.sign(x) * 0.06); g.rotateX(Math.sign(z) * 0.04); g.translate(0, -0.08, 0);
  }
  return g;
}

// ----------------------------------------------------------------- fire + smoke for burning wrecks
function softTex(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createFireEmitter(scene) {
  const N = 60;
  const smokeGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({ map: softTex('rgba(40,36,34,0.55)', 'rgba(40,36,34,0)'), size: 3.2, transparent: true, depthWrite: false, color: '#9a8a80' }));
  smoke.frustumCulled = false; scene.add(smoke);
  const flameGeo = new THREE.BufferGeometry();
  const fpos = new Float32Array(24 * 3);
  flameGeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
  const flames = new THREE.Points(flameGeo, new THREE.PointsMaterial({ map: softTex('rgba(255,220,140,1)', 'rgba(255,80,10,0)'), size: 1.1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(3, 1.6, 0.6) }));
  flames.frustumCulled = false; scene.add(flames);
  const light = new THREE.PointLight('#ff7a2a', 0, 14, 1.6); scene.add(light);
  const ps = Array.from({ length: N }, () => ({ x: 0, y: -100, z: 0, vy: 0, life: 0, max: 1 }));
  const fs = Array.from({ length: 24 }, () => ({ x: 0, y: -100, z: 0, life: 0 }));
  let si = 0, acc = 0;
  return {
    update(dt, time, at) {      // at: {x, z} of the burning wreck or null
      light.intensity = at ? 22 + Math.sin(time * 17) * 6 + Math.sin(time * 31) * 4 : 0;
      if (at) light.position.set(at.x, 1.6, at.z);
      acc += dt * 14;
      while (at && acc >= 1) { acc--; const p = ps[si++ % N]; Object.assign(p, { x: at.x + rand(-0.5, 0.5), y: 1.3, z: at.z + rand(-1, 1), vy: rand(1.2, 2.2), life: 0, max: rand(3, 4.5) }); }
      for (let i = 0; i < N; i++) {
        const p = ps[i]; p.life += dt; p.y += p.vy * dt; p.x += dt * 0.6; p.z += dt * 0.25;
        if (at) p.z += 0; // emitter scroll handled by caller via offset
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.life < p.max ? p.y : -100; pos[i * 3 + 2] = p.z;
      }
      smokeGeo.attributes.position.needsUpdate = true;
      for (let i = 0; i < 24; i++) {
        const f = fs[i]; f.life -= dt;
        if (f.life <= 0 && at) Object.assign(f, { x: at.x + rand(-0.7, 0.7), y: rand(0.8, 1.3), z: at.z + rand(-1.4, 1.4), life: rand(0.2, 0.5) });
        f.y += dt * 1.8;
        fpos[i * 3] = f.x; fpos[i * 3 + 1] = at ? f.y : -100; fpos[i * 3 + 2] = f.z;
      }
      flameGeo.attributes.position.needsUpdate = true;
    },
    scroll(dz) { for (const p of ps) p.z += dz; for (const f of fs) f.z += dz; },
  };
}
