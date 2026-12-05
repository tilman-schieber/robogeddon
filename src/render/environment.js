import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { WORLD } from '../config.js';
import { ruinGeo, carGeo, createFireEmitter } from './props.js';

// Dusk highway: sky + IBL, warm low sun with shadows, scrolling road and roadside props.
// Roadside props are procedural stand-ins until the Kenney/Quaternius packs are in.

const rand = (a, b) => a + Math.random() * (b - a);
const SEG = 300;   // length of the scrolling road strip

function canvasTexture(w, h, draw, { repeat = [1, 1], srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}

function speckle(g, w, h, n, colors, size = [1, 3]) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(Math.random() * colors.length) | 0];
    const s = rand(size[0], size[1]);
    g.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}

function asphaltTextures() {
  // one texture tile = 10m wide x 20m long
  const W = 512, H = 1024;
  const map = canvasTexture(W, H, (g) => {
    g.fillStyle = '#3b3a3c'; g.fillRect(0, 0, W, H);
    speckle(g, W, H, 26000, ['#353436', '#424144', '#2f2e30', '#47464a'], [1, 3]);
    // repair patches
    for (let i = 0; i < 4; i++) {
      g.fillStyle = `rgba(${rand(25, 40)},${rand(25, 40)},${rand(28, 42)},0.55)`;
      g.fillRect(rand(40, W - 160), rand(0, H - 200), rand(60, 160), rand(80, 220));
    }
    // cracks
    g.strokeStyle = 'rgba(15,15,16,0.8)'; g.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      let x = rand(0, W), y = rand(0, H); g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 8; k++) { x += rand(-18, 18); y += rand(6, 26); g.lineTo(x, y); }
      g.stroke();
    }
    // oil stains
    for (let i = 0; i < 5; i++) {
      const x = rand(60, W - 60), y = rand(0, H), r = rand(10, 34);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(10,10,12,0.55)'); gr.addColorStop(1, 'rgba(10,10,12,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    // tire tracks
    g.fillStyle = 'rgba(22,22,24,0.35)';
    for (const x of [W * 0.2, W * 0.32, W * 0.68, W * 0.8]) g.fillRect(x - 10, 0, 20, H);
    // lane markings: worn edge lines + dashed lane lines
    const paint = (x, y, w, h) => {
      g.fillStyle = 'rgba(225,222,210,0.85)'; g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(59,58,60,0.6)';
      for (let i = 0; i < h * w / 30; i++) g.fillRect(x + Math.random() * w, y + Math.random() * h, 2, 2);
    };
    paint(14, 0, 9, H); paint(W - 23, 0, 9, H);
    for (const x of [W / 3, (2 * W) / 3]) { paint(x - 4, 60, 8, 300); paint(x - 4, 572, 8, 300); }
  }, { repeat: [1, SEG / 20] });
  const rough = canvasTexture(256, 512, (g, w, h) => {
    g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 6000, ['#c0c0c0', '#e8e8e8', '#b0b0b0'], [1, 3]);
    g.fillStyle = '#9a9a9a'; // painted lines are a bit smoother
    g.fillRect(7, 0, 5, h); g.fillRect(w - 12, 0, 5, h);
  }, { repeat: [1, SEG / 20], srgb: false });
  return { map, rough };
}

function dirtTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#5b4a38'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 9000, ['#4f4030', '#66543f', '#544534', '#6d5a44', '#4a4a32'], [1, 4]);
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(70,72,40,0.35)'; g.beginPath(); g.arc(rand(0, w), rand(0, h), rand(3, 12), 0, 7); g.fill(); }
  }, { repeat: [40, 60] });
}

function concreteTexture() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#8f8a82'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 3000, ['#86817a', '#9a958d', '#7d7871'], [1, 2]);
    g.fillStyle = 'rgba(40,36,32,0.25)'; g.fillRect(0, h - 10, w, 10);
  });
}

export function createEnvironment(scene, renderer) {
  // ---------- sky + image based lighting
  const sky = new Sky();
  sky.scale.setScalar(1200);
  const u = sky.material.uniforms;
  u.turbidity.value = 6; u.rayleigh.value = 2.2; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(83), THREE.MathUtils.degToRad(242));
  u.sunPosition.value.copy(sunDir);
  scene.add(sky);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(); const envSky = new Sky(); envSky.scale.setScalar(1000);
  Object.assign(envSky.material.uniforms, THREE.UniformsUtils.clone(u)); envSky.material.uniforms.sunPosition.value.copy(sunDir);
  envScene.add(envSky);
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  scene.environmentIntensity = 0.7;

  const horizon = new THREE.Color('#9a6650');
  scene.fog = new THREE.Fog(horizon, 30, 135);

  // ---------- lights: low warm key from ahead-left (long shadows), cool fill from the camera side
  const sun = new THREE.DirectionalLight('#ffb06a', 3.2);
  sun.position.copy(sunDir).multiplyScalar(60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 160;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  const sunTarget = new THREE.Object3D(); sunTarget.position.set(0, 0, -18); scene.add(sunTarget); sun.target = sunTarget;
  sun.position.add(sunTarget.position);
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#8fa8d0', 1.5); fill.position.set(4, 9, 16); scene.add(fill);
  scene.add(new THREE.HemisphereLight('#c9a48a', '#2a2018', 0.35));

  // ---------- ground + road
  const asphalt = asphaltTextures();
  const road = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.roadHalfWidth * 2, SEG),
    new THREE.MeshStandardMaterial({ map: asphalt.map, roughnessMap: asphalt.rough, roughness: 1, metalness: 0 }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0.01, -SEG / 2 + 30); road.receiveShadow = true; scene.add(road);

  const dirt = dirtTexture();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 600), new THREE.MeshStandardMaterial({ map: dirt, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.02, -200); ground.receiveShadow = true; scene.add(ground);
  scrollers.push({ tex: dirt, per: 600 / dirt.repeat.y });   // one texture tile per 10 m, moves with the road

  // curbs + sidewalks
  const concrete = concreteTexture();
  const curbMat = new THREE.MeshStandardMaterial({ map: concrete, roughness: 0.95 });
  concrete.repeat.set(1, 1);
  for (const s of [-1, 1]) {
    const walkTex = concrete.clone(); walkTex.repeat.set(1, SEG / 3); walkTex.needsUpdate = true;
    const walk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, SEG), new THREE.MeshStandardMaterial({ map: walkTex, roughness: 0.95 }));
    walk.position.set(s * (WORLD.roadHalfWidth + 1.1), 0.08, -SEG / 2 + 30); walk.receiveShadow = true; scene.add(walk);
    walk.userData.tex = walkTex;
    scrollers.push({ tex: walkTex, per: 3 });
  }

  // ---------- instanced roadside props that scroll and wrap
  const props = [];
  function propSet(mesh, count, place, period) {
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    scene.add(mesh);
    const items = [];
    for (let i = 0; i < count; i++) { const it = place(i); items.push(it); }
    props.push({ mesh, items, period });
    return items;
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s3 = new THREE.Vector3();
  const setM = (mesh, i, it) => { p.set(it.x, it.y || 0, it.z); e.set(0, it.ry || 0, it.rz || 0); q.setFromEuler(e); s3.set(it.sx || 1, it.sy || 1, it.sz || 1); mesh.setMatrixAt(i, m4.compose(p, q, s3)); };

  // street lights (every 18m, alternating sides), some dead, emissive heads feed the bloom
  const poleGeo = new THREE.CylinderGeometry(0.07, 0.1, 6, 8).translate(0, 3, 0);
  const armGeo = new THREE.BoxGeometry(1.5, 0.08, 0.12).translate(-0.7, 6, 0);
  const metal = new THREE.MeshStandardMaterial({ color: '#4a4c50', metalness: 0.6, roughness: 0.55 });
  const lamps = 18;
  const poleMesh = new THREE.InstancedMesh(poleGeo, metal, lamps);
  const armMesh = new THREE.InstancedMesh(armGeo, metal, lamps);
  const headMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.12, 0.25).translate(-1.35, 5.94, 0),
    new THREE.MeshStandardMaterial({ color: '#222', emissive: '#ffc070', emissiveIntensity: 1 }), lamps);
  const lampItems = [];
  for (let i = 0; i < lamps; i++) {
    const side = i % 2 ? 1 : -1;
    lampItems.push({ x: side * (WORLD.roadHalfWidth + 1.6), z: 25 - i * 18, ry: side > 0 ? 0 : Math.PI, dead: Math.random() < 0.3, flick: Math.random() < 0.2 });
  }
  for (const m of [poleMesh, armMesh, headMesh]) { m.castShadow = true; m.frustumCulled = false; scene.add(m); }
  const lampColor = new THREE.Color();
  props.push({ custom: true, items: lampItems, period: lamps * 18, update: (time) => {
    lampItems.forEach((it, i) => {
      setM(poleMesh, i, it); setM(armMesh, i, it); setM(headMesh, i, it);
      let k = it.dead ? 0.02 : 4;
      if (it.flick && !it.dead) k *= Math.sin(time * 23 + i) > 0.6 ? 0.1 : 1;
      headMesh.setColorAt(i, lampColor.setScalar(k));
    });
    poleMesh.instanceMatrix.needsUpdate = armMesh.instanceMatrix.needsUpdate = headMesh.instanceMatrix.needsUpdate = true;
    if (headMesh.instanceColor) headMesh.instanceColor.needsUpdate = true;
  } });

  // concrete jersey barriers in the median-less shoulder, broken up
  const barrierGeo = (() => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.32, 0); shape.lineTo(0.32, 0); shape.lineTo(0.2, 0.28); shape.lineTo(0.12, 0.82); shape.lineTo(-0.12, 0.82); shape.lineTo(-0.2, 0.28); shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 3, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 });
    g.translate(0, 0, -1.5); return g;
  })();
  const barrierMat = new THREE.MeshStandardMaterial({ map: concrete, roughness: 0.9, color: '#b8b2a6' });
  propSet(new THREE.InstancedMesh(barrierGeo, barrierMat, 30), 30, (i) => {
    const side = i % 2 ? 1 : -1;
    return { x: side * (WORLD.roadHalfWidth + 2.8 + rand(0, 0.6)), z: 20 - Math.floor(i / 2) * 9 - rand(0, 4), ry: rand(-0.25, 0.25), sx: 1, sy: 1, sz: 1 };
  }, 15 * 9);

  // rubble chunks
  const rubbleGeo = new THREE.DodecahedronGeometry(0.4, 0);
  propSet(new THREE.InstancedMesh(rubbleGeo, new THREE.MeshStandardMaterial({ color: '#5e5850', roughness: 1, flatShading: true }), 60), 60, () => {
    const side = Math.random() < 0.5 ? 1 : -1, s = rand(0.4, 1.6);
    return { x: side * rand(WORLD.roadHalfWidth + 3.5, 18), z: rand(-150, 25), y: 0.1 * s, ry: rand(0, 6), rz: rand(0, 6), sx: s, sy: s * rand(0.5, 1), sz: s };
  }, 175);

  // dead trees
  const treeGeo = (() => {
    const parts = [new THREE.CylinderGeometry(0.12, 0.22, 4, 6).translate(0, 2, 0)];
    for (let k = 0; k < 4; k++) {
      const b = new THREE.CylinderGeometry(0.03, 0.08, 1.6, 5).translate(0, 0.8, 0);
      b.rotateZ(rand(0.5, 1.1) * (k % 2 ? 1 : -1)); b.rotateY(k * 1.6); b.translate(0, rand(2.2, 3.6), 0); parts.push(b);
    }
    return mergeAll(parts);
  })();
  propSet(new THREE.InstancedMesh(treeGeo, new THREE.MeshStandardMaterial({ color: '#2e241c', roughness: 1 }), 26), 26, () => {
    const side = Math.random() < 0.5 ? 1 : -1, s = rand(0.8, 1.5);
    return { x: side * rand(10, 30), z: rand(-150, 25), ry: rand(0, 6), sx: s, sy: s, sz: s };
  }, 175);

  // ruined city blocks lining both sides of the highway
  const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const FACADES = ['#9a8f80', '#a69a86', '#8c8a84', '#7d8a86', '#a08a70', '#8f7f70'];
  const RUINS = Array.from({ length: 6 }, (_, i) => ruinGeo({ w: rand(8, 13), d: rand(8, 12), floors: 2 + ((Math.random() * 5) | 0), facade: FACADES[i] }));
  const SLOT = 17, SLOTS = 11;
  const ruinItems = [];
  for (const side of [-1, 1]) for (let k = 0; k < SLOTS; k++) {
    if (Math.random() < 0.18) continue;                       // gaps between blocks
    ruinItems.push({ v: (Math.random() * RUINS.length) | 0, x: side * rand(17, 21), z: 25 - k * SLOT + rand(-2, 2), ry: rand(-0.06, 0.06) + (Math.random() < 0.5 ? 0 : Math.PI) });
  }
  RUINS.forEach((geo, v) => {
    const items = ruinItems.filter((it) => it.v === v);
    if (!items.length) return;
    propSet(new THREE.InstancedMesh(geo, vcMat, items.length), items.length, (i) => items[i], SLOT * SLOTS);
  });
  // distant skyline silhouettes far back in the haze
  propSet(new THREE.InstancedMesh(RUINS[0], vcMat, 12), 12, (i) => {
    const side = i % 2 ? 1 : -1, sc = rand(1.2, 2);
    return { x: side * rand(40, 70), z: rand(-170, 0), ry: rand(0, 6), sx: sc, sy: sc * rand(1, 1.8), sz: sc };
  }, 190);

  // wrecked cars: abandoned on the shoulder or shoved off the road
  const CARS = [
    carGeo({ paint: '#7a2a22' }), carGeo({ paint: '#2a4a6a' }), carGeo({ paint: '#c8c4b8' }),
    carGeo({ paint: '#4a5a3a', van: true }), carGeo({ burnt: true }), carGeo({ burnt: true, van: true }),
  ];
  const carItems = [];
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1, near = Math.random() < 0.55;
    carItems.push({ v: i < 2 ? 4 : (Math.random() * CARS.length) | 0, burning: i < 2, x: side * (near ? rand(6.3, 6.7) : rand(9.5, 13)),
      z: i < 2 ? -38 - i * 60 : 20 - i * 11 + rand(-3, 3), ry: near ? rand(-0.2, 0.2) + (Math.random() < 0.5 ? Math.PI : 0) : rand(0, 6.28) });
  }
  CARS.forEach((geo, v) => {
    const items = carItems.filter((it) => it.v === v);
    if (!items.length) return;
    propSet(new THREE.InstancedMesh(geo, vcMat, items.length), items.length, (i) => items[i], 176);
  });
  const fires = carItems.filter((it) => it.burning).map((it) => ({ it, em: createFireEmitter(scene) }));

  // floating dust motes catching the low sun
  const DUST = 500;
  const dustGeo = new THREE.BufferGeometry();
  const dpos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) { dpos[i * 3] = rand(-20, 20); dpos[i * 3 + 1] = rand(0.2, 7); dpos[i * 3 + 2] = rand(-90, 15); }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: '#ffd2a0', size: 0.06, transparent: true, opacity: 0.55, depthWrite: false }));
  dust.frustumCulled = false; scene.add(dust);

  // initial placement
  for (const set of props) if (!set.custom) set.items.forEach((it, i) => setM(set.mesh, i, it));

  return {
    sunDir,
    update(dt, speed, time) {
      const dz = speed * dt;
      asphalt.map.offset.y += dz / 20; asphalt.rough.offset.y = asphalt.map.offset.y;
      for (const s of scrollers) s.tex.offset.y += dz / s.per;
      for (const set of props) {
        for (const it of set.items) { it.z += dz; if (it.z > 30) it.z -= set.period; }
        if (set.custom) set.update(time);
        else { set.items.forEach((it, i) => setM(set.mesh, i, it)); set.mesh.instanceMatrix.needsUpdate = true; }
      }
      for (let i = 0; i < DUST; i++) {
        dpos[i * 3 + 2] += dz + dt * 0.3; dpos[i * 3] += Math.sin(time * 0.5 + i) * dt * 0.2; dpos[i * 3 + 1] += Math.sin(time + i * 1.7) * dt * 0.05;
        if (dpos[i * 3 + 2] > 15) dpos[i * 3 + 2] -= 105;
      }
      dustGeo.attributes.position.needsUpdate = true;
      for (const f of fires) { f.em.scroll(dz); f.em.update(dt, time, f.it.z > -110 && f.it.z < 22 ? f.it : null); }
    },
  };
}

const scrollers = [];

function mergeAll(geos) {
  // tiny local merge to avoid pulling BufferGeometryUtils just for this
  let total = 0, idxTotal = 0;
  for (const g of geos) { total += g.attributes.position.count; idxTotal += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), idx = new Uint32Array(idxTotal);
  let o = 0, io = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    const gi = g.index ? g.index.array : [...Array(g.attributes.position.count).keys()];
    for (let k = 0; k < gi.length; k++) idx[io + k] = gi[k] + o;
    o += g.attributes.position.count; io += gi.length;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  m.setIndex(new THREE.BufferAttribute(idx, 1));
  return m;
}
