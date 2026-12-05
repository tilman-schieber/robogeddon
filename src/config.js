// All tuning numbers live here. Balancing = editing this file.

export const WORLD = {
  roadHalfWidth: 5,       // asphalt from -5..5
  heroLimit: 4.2,         // hero x clamp
  scroll: 6.5,            // m/s the world moves toward the camera
  spawnZ: -75,            // where enemies appear
  leakZ: 0.2,             // enemies crossing this z have leaked
};

export const HERO = {
  maxHp: 100,
  moveSpeed: 11,          // max lateral speed m/s
  accel: 70,              // lateral acceleration
  fireRate: 6,            // shots/s
  damage: 10,
  bulletSpeed: 85,
  range: 72,
  muzzleY: 1.25,
};

// hp / leak scale with the sector. radius = bullet hit radius. scale = model size. headY = HP tag height.
export const ENEMIES = {
  walker:    { name: 'WALKER BOT', hp: 30, walk: 1.3, leak: 5, radius: 0.42, scale: 1, headY: 2.05, score: 10 },
  scout:     { name: 'SCOUT BOT', hp: 14, walk: 4.6, leak: 4, radius: 0.4, scale: 0.95, headY: 1.6, score: 12,
               desc: 'Zips around on one wheel. Rewards fire rate and quick hands.' },
  drone:     { name: 'SPIDER DRONES', hp: 6, walk: 2.6, leak: 1, radius: 0.36, scale: 0.75, headY: 0.85, score: 3,
               desc: 'Packs of tiny skittering drones. Splash damage and armor shine.' },
  loader:    { name: 'LOADER MECH', hp: 320, walk: 0.75, leak: 25, radius: 0.85, scale: 1.75, headY: 3.5, score: 120,
               desc: 'Slow wall of steel. One leak hurts a lot — shields and raw damage.' },
  shieldbot: { name: 'SHIELD-BOT', hp: 55, walk: 1.1, leak: 8, radius: 0.46, scale: 1.05, headY: 2.1, score: 30, shield: 90,
               desc: 'Steel shields soak bullets. Piercing goes through, explosions go around.' },
  mortar:    { name: 'MORTAR BOT', hp: 45, walk: 1.2, leak: 5, radius: 0.42, scale: 1, headY: 2.05, score: 25, plasma: 9,
               desc: 'Stops to lob plasma at your position. Plasma ignores armor — keep moving.' },
  carrier:   { name: 'DRONE CARRIER', hp: 75, walk: 0.9, leak: 10, radius: 0.55, scale: 1.25, headY: 2.5, score: 30, spawns: 6,
               desc: 'Packed with spider drones that pour out when it breaks. Kill it far away.' },
  bomber:    { name: 'BOMB BOT', hp: 24, walk: 1.5, leak: 12, radius: 0.42, scale: 1, headY: 1.45, score: 15, blast: 2.8,
               desc: 'Blows up when destroyed — taking nearby robots with it. Hits hard if it gets through.' },
  hopper:    { name: 'POGO BOT', hp: 32, walk: 2.2, leak: 6, radius: 0.42, scale: 1, headY: 1.75, score: 18,
               desc: 'Bounces over your bullets. Shoot it when it lands.' },
  glitch:    { name: 'GLITCH BOT', hp: 45, walk: 1.4, leak: 7, radius: 0.44, scale: 1, headY: 2.05, score: 25,
               desc: 'Teleports sideways when it glitches out. Watch for the flicker.' },
  repair:    { name: 'REPAIR DRONE', hp: 45, walk: 0.8, leak: 4, radius: 0.45, scale: 1, headY: 2.0, score: 30, heal: 0.12,
               desc: 'Hovers behind the line, repairing nearby robots. Take it out first.' },
};

// First sector each enemy type appears in (shown as intel at the supply drop)
export const UNLOCKS = { walker: 1, scout: 2, bomber: 3, drone: 3, shieldbot: 4, hopper: 4, mortar: 5, loader: 5, carrier: 6, glitch: 6, repair: 7 };

export const SECTOR = {
  count: 8,
  duration: 75,           // seconds of spawning per sector
  hpGrowth: 0.5,          // +50% enemy hp per sector
  densityGrowth: 0.17,    // +17% spawn rate per sector
  leakGrowth: 0.28,       // +28% leak damage per sector
  // seconds between formations, lerped over the sector
  intervalStart: 3.35,
  intervalEnd: 2.55,
};
