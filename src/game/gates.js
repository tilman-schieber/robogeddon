import * as THREE from 'three';
import { GATE_STATS } from './perks.js';
import { WORLD } from '../config.js';

// A gate spans the road with two holographic panels. Walk through one to take its stat.
// Shooting a panel charges it up to tier III — but those bullets don't hit robots.

const CAT_COL = { off: ['#ff6a2a', 'rgba(120,30,10,0.55)'], def: ['#38b6ff', 'rgba(10,50,100,0.55)'], util: ['#7be06a', 'rgba(20,80,30,0.55)'] };

const hazard = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#f2b01e'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#161616';
  for (let k = -2; k < 3; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 + 16, 0); g.lineTo(k * 32 + 80, 64); g.lineTo(k * 32 + 64, 64); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 4); return t;
})();
const postMat = new THREE.MeshStandardMaterial({ map: hazard, roughness: 0.6, metalness: 0.2 });
const steel = new THREE.MeshStandardMaterial({ color: '#3a3d42', roughness: 0.5, metalness: 0.7 });

export class Gate {
  constructor(scene, z, options, sector) {
    this.scene = scene; this.z = z; this.used = false; this.fade = 1;
    this.hitsPerTier = Math.round(9 * (1 + 0.25 * (sector - 1)));
    this.group = new THREE.Group(); this.group.position.z = z;
    const W = WORLD.roadHalfWidth;
    for (const x of [-W - 0.1, 0, W + 0.1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 0.28), postMat); p.position.set(x, 1.8, 0); p.castShadow = true; this.group.add(p);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 0.6, 0.3, 0.35), steel); beam.position.y = 3.6; beam.castShadow = true; this.group.add(beam);
    this.panels = options.map((opt, side) => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 300;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: new THREE.Color(1.6, 1.6, 1.6), fog: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.35, 2.9), mat);
      mesh.position.set((side ? 1 : -1) * W / 2, 1.85, 0);
      this.group.add(mesh);
      const panel = { stat: opt.stat, tier: opt.tier, hits: 0, c, g: c.getContext('2d'), tex, mat, mesh, flash: 0 };
      this.draw(panel);
      return panel;
    });
    scene.add(this.group);
  }

  value(panel) { return +(GATE_STATS[panel.stat].per * panel.tier).toFixed(2); }

  draw(p) {
    const { g, c } = p, def = GATE_STATS[p.stat], [col, bg] = CAT_COL[def.cat];
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = bg; g.fillRect(8, 8, c.width - 16, c.height - 16);
    // scanlines
    g.fillStyle = 'rgba(255,255,255,0.05)'; for (let y = 10; y < c.height; y += 6) g.fillRect(8, y, c.width - 16, 2);
    g.strokeStyle = col; g.lineWidth = 6; g.strokeRect(8, 8, c.width - 16, c.height - 16);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '64px sans-serif'; g.fillText(def.icon, c.width / 2, 70);
    g.fillStyle = '#fff'; g.font = "bold 54px 'Oswald', sans-serif"; g.fillText(def.fmt(this.value(p)), c.width / 2, 150);
    g.fillStyle = col; g.font = "500 30px 'Oswald', sans-serif"; g.fillText(def.name, c.width / 2, 200);
    // tier pips + charge bar
    for (let i = 0; i < 3; i++) {
      g.fillStyle = i < p.tier ? col : 'rgba(255,255,255,0.18)';
      g.fillRect(c.width / 2 - 75 + i * 52, 232, 46, 12);
    }
    if (p.tier < 3) {
      g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(60, 258, c.width - 120, 8);
      g.fillStyle = '#fff'; g.fillRect(60, 258, (c.width - 120) * (p.hits / this.hitsPerTier), 8);
    } else { g.fillStyle = col; g.font = "500 22px 'Oswald', sans-serif"; g.fillText('MAX TIER', c.width / 2, 264); }
    p.tex.needsUpdate = true;
  }

  // returns true if the bullet is absorbed
  hit(side) {
    const p = this.panels[side];
    p.flash = 1;
    if (p.tier >= 3) return true;
    p.hits++;
    if (p.hits >= this.hitsPerTier) { p.hits = 0; p.tier++; this.draw(p); return 'tier'; }
    this.draw(p);
    return true;
  }

  update(dt, scroll) {
    this.z += scroll * dt; this.group.position.z = this.z;
    for (const p of this.panels) {
      p.flash = Math.max(0, p.flash - dt * 8);
      const k = 1.6 + p.flash * 1.5; p.mat.color.setScalar(k);
      if (this.used) p.mat.opacity = Math.max(0, this.fade);
    }
    if (this.used) this.fade -= dt * 2.5;
  }

  dispose() {
    this.scene.remove(this.group);
    for (const p of this.panels) { p.tex.dispose(); p.mat.dispose(); p.mesh.geometry.dispose(); }
  }
}

// hurt = whether the hero is below max HP (Field Medic is only offered then)
export function rollGateOptions(sector, bonus = 0, hurt = true) {
  const ids = Object.keys(GATE_STATS).filter((id) => id !== 'heal' || hurt);
  const a = ids[(Math.random() * ids.length) | 0];
  let b; do b = ids[(Math.random() * ids.length) | 0]; while (b === a);
  const tier = () => (Math.random() < Math.min(0.5, 0.08 * sector) + bonus ? 2 : 1);
  return [{ stat: a, tier: tier() }, { stat: b, tier: tier() }];
}
