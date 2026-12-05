import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Tiny procedural modeling kit: primitives -> transformed, vertex-coloured parts -> one baked geometry.

const _c = new THREE.Color(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const _p = new THREE.Vector3(), _s = new THREE.Vector3();

export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (a) => a[(Math.random() * a.length) | 0];

// Part: geometry, colour, position, rotation (euler), scale, grime jitter
export function P(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], jitter = 0.035) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.clearGroups();
  _m.compose(_p.set(...p), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _s.set(...s));
  g.applyMatrix4(_m);
  _c.set(color);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) {            // per-triangle grime so flat colours read as material
    const k = 1 + (Math.random() - 0.5) * 2 * jitter;
    for (let j = 0; j < 3 && i + j < n; j++) { a[(i + j) * 3] = _c.r * k; a[(i + j) * 3 + 1] = _c.g * k; a[(i + j) * 3 + 2] = _c.b * k; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

export function bake(parts) {
  const g = mergeGeometries(parts.filter(Boolean));
  g.computeBoundingSphere();
  return g;
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const rbox = (w, h, d, r = 0.03, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.max(0.001, Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002)));
export const sphere = (r, ws = 14, hs = 10, ...rest) => new THREE.SphereGeometry(r, ws, hs, ...rest);
export const cyl = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
// limb segment hanging from its pivot along -Y: radius at top, radius at bottom, length
export const limb = (rTop, rBot, len, seg = 10) => {
  const g = new THREE.CylinderGeometry(rTop, rBot, len, seg, 1);
  g.translate(0, -len / 2, 0);
  return g;
};
// lathe from [radius, height] pairs
export const lathe = (profile, seg = 14) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);

// Analytic two-bone IK. Groups' limbs point along local -Y. target/pole in the parent space of `upper`.
const DOWN = new THREE.Vector3(0, -1, 0);
const _d = new THREE.Vector3(), _n = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3(), _el = new THREE.Vector3(), _qi = new THREE.Quaternion();
export function solveTwoBone(upper, lower, target, a, b, pole) {
  _d.subVectors(target, upper.position);
  const len = _d.length() || 1e-4;
  const L = Math.min(len, a + b - 1e-3);
  _d.divideScalar(len);
  const cosA = THREE.MathUtils.clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1);
  _n.crossVectors(_d, pole).normalize();
  _u.copy(_d).applyAxisAngle(_n, Math.acos(cosA));
  _el.copy(upper.position).addScaledVector(_u, a);
  _f.subVectors(target, _el).normalize();
  upper.quaternion.setFromUnitVectors(DOWN, _u);
  _qi.copy(upper.quaternion).invert();
  lower.quaternion.setFromUnitVectors(DOWN, _f.applyQuaternion(_qi));
}
