import { WORLD, UNLOCKS } from '../config.js';

// Wave templates. The director picks one weighted by sector, spawns it, and waits
// `threat × base interval` before the next, so heavy waves buy breathing room.

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const H = WORLD.roadHalfWidth - 0.6;

function walkerFormation(g, z, type = 'walker') {
  const kind = ['line', 'column', 'cluster', 'pair', 'wedge'][(Math.random() * (g.sector > 1 ? 5 : 4)) | 0];
  if (kind === 'line') {
    const n = 3 + ((Math.random() * (2 + Math.min(g.sector, 3))) | 0);
    const span = Math.min(H * 2, (n - 1) * 1.7), x0 = rand(-H + span / 2, H - span / 2) - span / 2;
    for (let i = 0; i < n; i++) g.spawnEnemy(x0 + (n > 1 ? i * span / (n - 1) : 0) + rand(-0.15, 0.15), z + rand(-0.6, 0.6), type);
  } else if (kind === 'column') {
    const n = 3 + ((Math.random() * 3) | 0), x = rand(-H, H);
    for (let i = 0; i < n; i++) g.spawnEnemy(x + rand(-0.2, 0.2), z - i * 1.6, type);
  } else if (kind === 'cluster') {
    const n = 4 + ((Math.random() * 4) | 0), cx = rand(-H + 1.2, H - 1.2);
    for (let i = 0; i < n; i++) g.spawnEnemy(clamp(cx + rand(-1.4, 1.4), -H, H), z - rand(0, 3.5), type);
  } else if (kind === 'pair') {
    g.spawnEnemy(rand(-H, -0.5), z, type); g.spawnEnemy(rand(0.5, H), z - rand(0, 2), type);
  } else {
    const cx = rand(-H + 2, H - 2);
    [[0, 0], [-1.2, -1.4], [1.2, -1.4], [-2.4, -2.8], [2.4, -2.8]].forEach(([dx, dz]) => g.spawnEnemy(clamp(cx + dx, -H, H), z + dz, type));
  }
}

export const TEMPLATES = [
  { id: 'walkers', needs: 'walker', threat: 1, weight: (s) => Math.max(1, 3.2 - s * 0.3), spawn: (g, z) => walkerFormation(g, z) },
  {
    id: 'scouts', needs: 'scout', threat: 0.8, weight: () => 1.4,
    spawn: (g, z) => { const n = 3 + ((Math.random() * 3) | 0); for (let i = 0; i < n; i++) g.spawnEnemy(rand(-H, H), z - i * 2.5, 'scout'); },
  },
  {
    id: 'swarm', needs: 'drone', threat: 1.15, weight: () => 1.1,
    spawn: (g, z) => { const n = 12 + ((Math.random() * 7) | 0), cx = rand(-H + 1.6, H - 1.6); for (let i = 0; i < n; i++) g.spawnEnemy(clamp(cx + rand(-1.9, 1.9), -H, H), z - rand(0, 5), 'drone'); },
  },
  {
    id: 'shieldLine', needs: 'shieldbot', threat: 1.8, weight: () => 1,
    spawn: (g, z) => {
      const n = 3 + (Math.random() < 0.4 ? 1 : 0), span = (n - 1) * 2.2, x0 = rand(-H + span / 2, H - span / 2) - span / 2;
      for (let i = 0; i < n; i++) g.spawnEnemy(x0 + i * 2.2, z, 'shieldbot');
      if (Math.random() < 0.5) for (let i = 0; i < 3; i++) g.spawnEnemy(rand(-H, H), z - 3 - rand(0, 2));
    },
  },
  {
    id: 'mortars', needs: 'mortar', threat: 1.1, weight: () => 0.9,
    spawn: (g, z) => { const n = 1 + (Math.random() < 0.5 ? 1 : 0); for (let i = 0; i < n; i++) g.spawnEnemy(rand(-H, H), z - i * 3, 'mortar'); for (let i = 0; i < 3; i++) g.spawnEnemy(rand(-H, H), z - rand(1, 4)); },
  },
  {
    id: 'loader', needs: 'loader', threat: 2.2, weight: () => 0.7,
    spawn: (g, z) => { const x = rand(-H + 1, H - 1); g.spawnEnemy(x, z, 'loader'); for (let i = 0; i < 3; i++) g.spawnEnemy(clamp(x + rand(-1.8, 1.8), -H, H), z - rand(1.5, 3)); },
  },
  {
    id: 'carriers', needs: 'carrier', threat: 1.4, weight: () => 0.8,
    spawn: (g, z) => { g.spawnEnemy(rand(-H, -0.8), z, 'carrier'); if (Math.random() < 0.6) g.spawnEnemy(rand(0.8, H), z - rand(2, 5), 'carrier'); },
  },
  {
    id: 'bombers', needs: 'bomber', threat: 1.0, weight: () => 0.9,
    // bombs hidden in a crowd: pop one early and it clears the rest
    spawn: (g, z) => { walkerFormation(g, z); const n = 1 + (Math.random() < 0.5 ? 1 : 0); for (let i = 0; i < n; i++) g.spawnEnemy(rand(-H + 1, H - 1), z - rand(0.5, 2.5), 'bomber'); },
  },
  {
    id: 'pogo', needs: 'hopper', threat: 1.0, weight: () => 0.9,
    spawn: (g, z) => { const n = 3 + ((Math.random() * 3) | 0); for (let i = 0; i < n; i++) g.spawnEnemy(rand(-H, H), z - i * 2.2, 'hopper'); },
  },
  {
    id: 'glitches', needs: 'glitch', threat: 1.1, weight: () => 0.8,
    spawn: (g, z) => { const n = 2 + (Math.random() < 0.5 ? 1 : 0); for (let i = 0; i < n; i++) g.spawnEnemy(rand(-H, H), z - i * 2.5, 'glitch'); for (let i = 0; i < 2; i++) g.spawnEnemy(rand(-H, H), z - rand(1, 4)); },
  },
  {
    id: 'repairCrew', needs: 'repair', threat: 1.5, weight: () => 0.8,
    spawn: (g, z) => {
      const x0 = rand(-H + 2, H - 2);
      for (let i = 0; i < 4; i++) g.spawnEnemy(clamp(x0 + (i - 1.5) * 1.5, -H, H), z, i % 3 === 0 ? 'shieldbot' : 'walker');
      g.spawnEnemy(x0, z - 3.5, 'repair');
    },
  },
];

export function pickTemplate(sector) {
  const avail = TEMPLATES.filter((t) => UNLOCKS[t.needs] <= sector);
  const total = avail.reduce((s, t) => s + t.weight(sector), 0);
  let r = Math.random() * total;
  for (const t of avail) { r -= t.weight(sector); if (r <= 0) return t; }
  return avail[0];
}

export function newThreats(sector) {
  return Object.keys(UNLOCKS).filter((k) => UNLOCKS[k] === sector);
}
