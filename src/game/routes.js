// Route choice: after each supply drop the player picks the next stretch of highway.
// Every route but the standard one changes the sector and pays for it.
//   density – robot spawn rate ×     hp – robot HP ×        walk – robot speed ×
//   elite   – elite chance ×         score – score ×        charge – airstrike charge ×
//   gates   – gate tier bonus        bonusPick – extra perk picks at the next supply drop
//   healNow – heal this fraction of max HP when the sector starts
export const ROUTES = {
  highway: { icon: '🛣️', name: 'THE HIGHWAY', risk: 'No surprises. Probably.', reward: 'Standard pay', safe: true },
  scenic: { icon: '🌳', name: 'SCENIC DETOUR', risk: '<b>30%</b> fewer robots', reward: 'Heal <b>30%</b> now · score <b>×0.75</b>', safe: true,
    density: 0.7, score: 0.75, healNow: 0.3 },
  rush: { icon: '🚗', name: 'RUSH HOUR', risk: '<b>+45%</b> robots', reward: 'Score <b>×2</b> · <b>+1</b> perk pick',
    density: 1.45, score: 2, bonusPick: 1 },
  elite: { icon: '⭐', name: 'ELITE PATROL', risk: 'Elite robots <b>4×</b> as common', reward: 'Score <b>×1.75</b> · airstrike charges <b>2×</b> faster',
    elite: 4, score: 1.75, charge: 2 },
  heavy: { icon: '🦾', name: 'HEAVY METAL', risk: 'Robots have <b>+35%</b> HP', reward: 'Gates roll <b>higher tiers</b> · score <b>×1.5</b>',
    hp: 1.35, gates: 0.6, score: 1.5 },
  fast: { icon: '💨', name: 'FAST LANE', risk: 'Robots move <b>+30%</b> faster', reward: 'Score <b>×1.5</b> · <b>+1</b> perk pick',
    walk: 1.3, score: 1.5, bonusPick: 1 },
};

const DEFAULTS = { density: 1, hp: 1, walk: 1, elite: 1, score: 1, charge: 1, gates: 0, bonusPick: 0, healNow: 0 };
export const route = (id) => ({ id, ...DEFAULTS, ...ROUTES[id] });

// three options: one safe route and two risky ones
export function rollRoutes() {
  const ids = Object.keys(ROUTES), shuffle = (a) => a.sort(() => Math.random() - 0.5);
  const safe = shuffle(ids.filter((id) => ROUTES[id].safe))[0];
  return [safe, ...shuffle(ids.filter((id) => !ROUTES[id].safe)).slice(0, 2)].sort(() => Math.random() - 0.5);
}
