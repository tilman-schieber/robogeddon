import * as THREE from 'three';

// Mortar plasma: a shell lobbed at where the hero is going, a warning ring where it will land,
// then a crackling plasma puddle on the hero's line. Plasma ignores armor.

const shellGeo = new THREE.CapsuleGeometry(0.12, 0.22, 4, 10);
const shellMat = new THREE.MeshStandardMaterial({ color: '#2a2c30', metalness: 0.6, roughness: 0.4 });
const coreGeo = new THREE.TorusGeometry(0.135, 0.04, 6, 16).rotateX(Math.PI / 2);
const coreMat = new THREE.MeshStandardMaterial({ color: '#200830', emissive: '#c45aff', emissiveIntensity: 5 });
const ringGeo = new THREE.RingGeometry(0.95, 1.15, 36).rotateX(-Math.PI / 2);
const poolGeo = new THREE.CircleGeometry(1.0, 28).rotateX(-Math.PI / 2);
const boltGeo = new THREE.PlaneGeometry(0.06, 1).rotateX(-Math.PI / 2);

export function createPlasma(scene) {
  const shots = [], pools = [];
  const ringMat = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.8, 3.4), transparent: true, opacity: 0.8, depthWrite: false });
  const poolMat = () => new THREE.MeshStandardMaterial({ color: '#1a0830', emissive: '#9a3aff', emissiveIntensity: 1.4, transparent: true, opacity: 0.8, roughness: 0.15, metalness: 0.3, depthWrite: false });
  const boltMat = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

  return {
    launch(from, tx, dmg, dps) {
      const T = 1.35, tz = 0.15, g = 18;
      const mesh = new THREE.Group();
      mesh.add(new THREE.Mesh(shellGeo, shellMat), new THREE.Mesh(coreGeo, coreMat));
      mesh.position.copy(from); scene.add(mesh);
      const ring = new THREE.Mesh(ringGeo, ringMat()); ring.position.set(tx, 0.04, tz); scene.add(ring);
      shots.push({ mesh, ring, x: from.x, y: from.y, z: from.z, vx: (tx - from.x) / T, vz: (tz - from.z) / T, vy: (0.2 - from.y + 0.5 * g * T * T) / T, g, t: 0, T, dmg, dps });
    },
    // onHit(amount, kind, x) kind: 'direct' | 'pool'
    update(dt, heroX, onHit, fx) {
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.t += dt; s.x += s.vx * dt; s.z += s.vz * dt; s.vy -= s.g * dt; s.y += s.vy * dt;
        s.mesh.position.set(s.x, s.y, s.z);
        s.mesh.rotation.x = Math.atan2(s.vz, s.vy);                 // nose follows the arc
        if (Math.random() < dt * 30) fx.ember(s.x, s.y, s.z, 'plasma');
        s.ring.material.opacity = 0.35 + 0.5 * Math.abs(Math.sin(s.t * 12));
        s.ring.scale.setScalar(1.25 - 0.25 * (s.t / s.T));
        if (s.t >= s.T) {
          scene.remove(s.mesh); scene.remove(s.ring); s.ring.material.dispose();
          shots.splice(i, 1);
          fx.explosion(s.x, 0.3, s.z, 1.1, 'plasma');
          fx.burst(s.x, 0.3, s.z, 10, 'plasma', 4, 0.07);
          if (Math.abs(heroX - s.x) < 1.15) onHit(s.dmg, 'direct', s.x);
          const mesh = new THREE.Mesh(poolGeo, poolMat()); mesh.position.set(s.x, 0.03, s.z); scene.add(mesh);
          const bolts = [];
          for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(boltGeo, boltMat()); b.position.y = 0.02; mesh.add(b); bolts.push(b); }
          pools.push({ mesh, bolts, x: s.x, t: 0, life: 3, dps: s.dps, acc: 0 });
        }
      }
      for (let i = pools.length - 1; i >= 0; i--) {
        const p = pools[i]; p.t += dt;
        const k = Math.min(1, p.t * 6) * Math.min(1, (p.life - p.t) * 2);
        p.mesh.scale.setScalar(0.4 + 0.6 * Math.min(1, p.t * 4));
        p.mesh.material.opacity = 0.75 * k;
        p.mesh.material.emissiveIntensity = 1.1 + Math.random() * 0.8;
        for (const b of p.bolts) {                                    // little arcs crackling across the puddle
          if (Math.random() < dt * 14) { b.rotation.y = Math.random() * Math.PI; b.scale.set(1, 1, 0.4 + Math.random() * 1.4); b.position.x = (Math.random() - 0.5) * 0.8; b.position.z = (Math.random() - 0.5) * 0.8; }
          b.material.opacity = k * (Math.random() < 0.7 ? 1 : 0);
        }
        if (Math.random() < dt * 6) fx.ember(p.x + (Math.random() - 0.5) * 1.4, 0.1, p.mesh.position.z, 'plasma');
        if (Math.abs(heroX - p.x) < 0.95) onHit(p.dps * dt, 'pool', p.x);
        if (p.t >= p.life) { this.drop(p); pools.splice(i, 1); }
      }
    },
    drop(p) { scene.remove(p.mesh); p.mesh.material.dispose(); for (const b of p.bolts) b.material.dispose(); },
    clear() {
      for (const s of shots) { scene.remove(s.mesh); scene.remove(s.ring); s.ring.material.dispose(); }
      for (const p of pools) this.drop(p);
      shots.length = pools.length = 0;
    },
  };
}
