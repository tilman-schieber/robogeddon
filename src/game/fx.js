import * as THREE from 'three';

// Tracers, muzzle flash, debris particles. Everything instanced or pooled.
const rand = (a, b) => a + Math.random() * (b - a);

export function createFx(scene) {
  // ---------- tracers: HDR-bright so they bloom
  const MAX_T = 160;
  // per-instance colour: a bullet's strength k (damage vs. a full shot) scales and dims its streak,
  // so spread side shots and pierced bullets visibly carry less punch
  const tracerMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.045, 1.6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true }), MAX_T);
  tracerMesh.frustumCulled = false; tracerMesh.count = 0; scene.add(tracerMesh);
  for (let i = 0; i < MAX_T; i++) tracerMesh.setColorAt(i, new THREE.Color(6, 3.6, 1.4));
  const TC = { hero: new THREE.Color(6, 3.6, 1.4), drone: new THREE.Color(1.6, 4.5, 2.2) }, tc = new THREE.Color();

  // ---------- electric arcs (chain lightning, repair beams): short-lived jagged lines
  const arcs = [];
  const arcMats = { zap: new THREE.LineBasicMaterial({ color: new THREE.Color(2.5, 3.5, 6), transparent: true }), heal: new THREE.LineBasicMaterial({ color: new THREE.Color(1, 5, 2), transparent: true }) };

  // ---------- muzzle flash: two crossed additive quads + a point light
  const flashTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.25, 'rgba(255,200,90,0.9)'); gr.addColorStop(1, 'rgba(255,120,20,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const flashMat = new THREE.MeshBasicMaterial({ map: flashTex, color: new THREE.Color(4, 3, 2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const flash = new THREE.Group();
  for (let i = 0; i < 2; i++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.9), flashMat); q.rotation.set(Math.PI / 2, i * Math.PI / 2, 0); q.position.z = -0.3; flash.add(q); }
  const front = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), flashMat); flash.add(front);
  flash.visible = false; scene.add(flash);
  const muzzleLight = new THREE.PointLight('#ffb050', 0, 7, 2); scene.add(muzzleLight);
  let flashT = 0;

  // ---------- debris / sparks / scrap metal
  const MAX_P = 700;
  const pMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }), MAX_P);
  pMesh.frustumCulled = false; pMesh.count = 0; pMesh.castShadow = false;
  for (let i = 0; i < MAX_P; i++) pMesh.setColorAt(i, new THREE.Color(1, 1, 1));
  scene.add(pMesh);
  const sMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.03, 0.25), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3, 1) }), 200);
  sMesh.frustumCulled = false; sMesh.count = 0; scene.add(sMesh);

  // ---------- explosions: expanding HDR fireball shells
  const MAX_X = 24;
  const xMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }), MAX_X);
  xMesh.frustumCulled = false; xMesh.count = 0; scene.add(xMesh);
  for (let i = 0; i < MAX_X; i++) xMesh.setColorAt(i, new THREE.Color(1, 1, 1));
  const XCOL = { fire: new THREE.Color(5, 2.2, 0.6), plasma: new THREE.Color(3, 1, 5.5), shield: new THREE.Color(0.6, 1.8, 4), heal: new THREE.Color(1, 4.5, 1.6), ice: new THREE.Color(1.6, 2.8, 4.5) };
  const booms = [];
  // ---------- embers rising from burning robots
  const eMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: 0xffffff }), 300);
  eMesh.frustumCulled = false; eMesh.count = 0; scene.add(eMesh);
  for (let i = 0; i < 300; i++) eMesh.setColorAt(i, new THREE.Color(1, 1, 1));
  const ECOL = { fire: new THREE.Color(6, 2, 0.4), plasma: new THREE.Color(3.5, 1.2, 6) };
  const embers = [];

  const tracers = [], parts = [], sparks = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), dir = new THREE.Vector3(), fwd = new THREE.Vector3(0, 0, 1);

  const PAL = {
    scrap: ['#5a5e64', '#8a8e94', '#3a3c40', '#2a2c30'].map((c) => new THREE.Color(c)),
    bolts: ['#c8a860', '#9a9ea4', '#d8d2c0'].map((c) => new THREE.Color(c)),
    dust: ['#6a5a48', '#7a6a58', '#5a4c3c'].map((c) => new THREE.Color(c)),
    plasma: ['#8a3aff', '#c46aff', '#4a1a8a'].map((c) => new THREE.Color(c)),
    ice: ['#bfe8ff', '#8ad0ff', '#ffffff'].map((c) => new THREE.Color(c)),
    shard: ['#b8bcc4', '#e8b818', '#3a3d42'].map((c) => new THREE.Color(c)),
    brass: ['#d8a840', '#c8902a', '#e8c060'].map((c) => new THREE.Color(c)),
  };

  return {
    tracers,
    fire(from, vx, vz, k = 1, src = 'hero') {
      tracers.push({ x: from.x, y: from.y, z: from.z, vx, vz, life: 1, k, src });
      if (src !== 'hero') return;
      flashT = 0.05;
      flash.position.copy(from);
      flash.rotation.z = rand(0, Math.PI);
      flash.scale.setScalar(rand(0.8, 1.25));
      muzzleLight.position.copy(from).add(p.set(0, 0.2, -0.3));
    },
    // spent brass flicked out of the ejection port to the hero's right
    casing(x, y, z) {
      if (parts.length >= MAX_P) return;
      parts.push({ x, y, z, vx: rand(1.6, 2.8), vy: rand(1.8, 3), vz: rand(-0.3, 0.6), rx: rand(0, 6), ry: rand(0, 6), w: rand(-25, 25),
        s: 0.03, c: PAL.brass[(Math.random() * 3) | 0], life: rand(0.8, 1.3), rest: false });
    },
    // jagged electric line between two points
    arc(a, b, kind = 'zap') {
      if (arcs.length > 40) return;
      const pts = [], N = 7;
      for (let i = 0; i <= N; i++) {
        const t = i / N, j = i === 0 || i === N ? 0 : 0.22;
        pts.push(new THREE.Vector3(a.x + (b.x - a.x) * t + rand(-j, j), a.y + (b.y - a.y) * t + rand(-j, j), a.z + (b.z - a.z) * t + rand(-j, j)));
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), arcMats[kind].clone());
      scene.add(line); arcs.push({ line, life: 0.14 });
    },
    sparks(x, y, z, n = 4) {
      for (let i = 0; i < n && sparks.length < 200; i++) sparks.push({ x, y, z, vx: rand(-6, 6), vy: rand(1, 6), vz: rand(-2, 7), life: rand(0.12, 0.25) });
    },
    // kind = palette name; pass `color` (a THREE.Color) to use a single custom colour instead
    burst(x, y, z, n, kind = 'scrap', speed = 4, size = 0.09, color = null) {
      const pal = color ? [color] : PAL[kind];
      for (let i = 0; i < n && parts.length < MAX_P; i++) {
        parts.push({ x, y, z, vx: rand(-1, 1) * speed, vy: rand(0.3, 1.2) * speed, vz: rand(-0.4, 1) * speed,
          rx: rand(0, 6), ry: rand(0, 6), w: rand(-10, 10), s: size * rand(0.6, 1.4), c: pal[(Math.random() * pal.length) | 0], life: rand(1.2, 2.4), rest: false });
      }
    },
    explosion(x, y, z, r, kind = 'fire') {
      if (booms.length < MAX_X) booms.push({ x, y, z, r, t: 0, c: XCOL[kind] });
      for (let i = 0; i < 6 && sparks.length < 200; i++) sparks.push({ x, y, z, vx: rand(-8, 8), vy: rand(2, 9), vz: rand(-8, 8), life: rand(0.15, 0.35) });
    },
    ember(x, y, z, kind = 'fire') {
      if (embers.length < 300) embers.push({ x: x + rand(-0.25, 0.25), y, z: z + rand(-0.2, 0.2), vy: rand(1, 2.5), life: rand(0.4, 0.8), c: ECOL[kind] });
    },
    update(dt, scroll) {
      // explosions
      let xn = 0;
      for (let i = booms.length - 1; i >= 0; i--) {
        const b = booms[i]; b.t += dt; b.z += scroll * dt;
        if (b.t > 0.28) { booms.splice(i, 1); continue; }
        const k = b.t / 0.28, sc = b.r * (0.35 + 0.75 * Math.sqrt(k));
        e.set(0, 0, 0); q.setFromEuler(e); p.set(b.x, b.y, b.z); s.set(sc, sc * 0.8, sc);
        xMesh.setColorAt(xn, b.c); xMesh.setMatrixAt(xn++, m4.compose(p, q, s));
      }
      xMesh.count = xn; xMesh.instanceMatrix.needsUpdate = true; if (xMesh.instanceColor) xMesh.instanceColor.needsUpdate = true;
      xMesh.material.opacity = 0.5;
      // embers
      let en = 0;
      for (let i = embers.length - 1; i >= 0; i--) {
        const k = embers[i]; k.life -= dt; if (k.life <= 0) { embers[i] = embers[embers.length - 1]; embers.pop(); continue; }
        k.y += k.vy * dt; k.z += scroll * dt;
        e.set(0, 0, 0); q.setFromEuler(e); p.set(k.x, k.y, k.z); const sc = Math.min(1, k.life * 2); s.set(sc, sc, sc);
        eMesh.setColorAt(en, k.c); eMesh.setMatrixAt(en++, m4.compose(p, q, s));
      }
      eMesh.count = en; eMesh.instanceMatrix.needsUpdate = true; if (eMesh.instanceColor) eMesh.instanceColor.needsUpdate = true;
      // muzzle
      flashT -= dt; flash.visible = flashT > 0; muzzleLight.intensity = flashT > 0 ? 25 : 0;
      // tracers are drawn as long streaks along their velocity
      let n = 0;
      for (let i = 0; i < tracers.length; i++) {
        const t = tracers[i];
        dir.set(t.vx, 0, t.vz).normalize(); q.setFromUnitVectors(fwd, dir);
        const k = Math.max(0.2, Math.min(1, t.k)), w = k * k, l = 0.35 + 0.65 * k;
        p.set(t.x - dir.x * 0.8 * l, t.y, t.z - dir.z * 0.8 * l); s.set(w, w, l);
        tracerMesh.setColorAt(n, tc.copy(TC[t.src] || TC.hero).multiplyScalar(0.08 + 0.92 * k * k * k));
        tracerMesh.setMatrixAt(n++, m4.compose(p, q, s));
      }
      tracerMesh.count = n; tracerMesh.instanceMatrix.needsUpdate = true; tracerMesh.instanceColor.needsUpdate = true;
      for (let i = arcs.length - 1; i >= 0; i--) {
        const a = arcs[i]; a.life -= dt; a.line.position.z += scroll * dt;
        a.line.material.opacity = Math.max(0, a.life / 0.14);
        if (a.life <= 0) { scene.remove(a.line); a.line.geometry.dispose(); a.line.material.dispose(); arcs.splice(i, 1); }
      }
      // sparks
      n = 0;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const k = sparks[i]; k.life -= dt; if (k.life <= 0) { sparks[i] = sparks[sparks.length - 1]; sparks.pop(); continue; }
        k.vy -= 20 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt;
        dir.set(k.vx, k.vy, k.vz).normalize(); q.setFromUnitVectors(fwd, dir); p.set(k.x, k.y, k.z); s.set(1, 1, 1);
        sMesh.setMatrixAt(n++, m4.compose(p, q, s));
      }
      sMesh.count = n; sMesh.instanceMatrix.needsUpdate = true;
      // debris settles on the ground and scrolls away with the road
      n = 0;
      for (let i = parts.length - 1; i >= 0; i--) {
        const k = parts[i]; k.life -= dt;
        if (k.life <= 0 || k.z > 14) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
        if (!k.rest) {
          k.vy -= 18 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt; k.rx += k.w * dt; k.ry += k.w * dt;
          if (k.y < k.s * 0.5) { k.y = k.s * 0.5; k.vy *= -0.3; k.vx *= 0.5; k.vz *= 0.5; if (Math.abs(k.vy) < 0.5) k.rest = true; }
        }
        k.z += scroll * dt;
        const sc = k.s * Math.min(1, k.life * 2);
        e.set(k.rx, k.ry, 0); q.setFromEuler(e); p.set(k.x, k.y, k.z); s.set(sc, sc * 0.6, sc);
        pMesh.setMatrixAt(n, m4.compose(p, q, s)); pMesh.setColorAt(n, k.c); n++;
      }
      pMesh.count = n; pMesh.instanceMatrix.needsUpdate = true; if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
    },
    clear() {
      tracers.length = parts.length = sparks.length = booms.length = embers.length = 0;
      for (const a of arcs) { scene.remove(a.line); a.line.geometry.dispose(); a.line.material.dispose(); } arcs.length = 0;
    },
  };
}
