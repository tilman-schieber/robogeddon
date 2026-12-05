import { HERO } from '../config.js';

// ------------------------------------------------------------------ gate stats
// Small, stackable boosts offered in pairs on gates. `per` is the value at tier I;
// tier II/III multiply it. Shooting a gate raises its tier.
export const GATE_STATS = {
  damage:   { icon: '💥', name: 'DAMAGE',     per: 0.12, fmt: (v) => `+${Math.round(v * 100)}%`, cat: 'off' },
  fireRate: { icon: '🔫', name: 'FIRE RATE',  per: 0.12, fmt: (v) => `+${Math.round(v * 100)}%`, cat: 'off' },
  move:     { icon: '👟', name: 'MOVE SPEED', per: 0.10, fmt: (v) => `+${Math.round(v * 100)}%`, cat: 'util' },
  maxHp:    { icon: '❤️', name: 'MAX HP',     per: 12,   fmt: (v) => `+${v}`,                    cat: 'def' },
  armor:    { icon: '🛡️', name: 'ARMOR',      per: 1,    fmt: (v) => `+${v}`,                    cat: 'def' },
  regen:    { icon: '✚',  name: 'REGEN',      per: 0.3,  fmt: (v) => `+${v} HP/s`,              cat: 'def' },
  heal:     { icon: '🩹', name: 'FIELD MEDIC', per: 0.15, fmt: (v) => `HEAL ${Math.round(v * 100)}%`, cat: 'def' },   // only offered when hurt
  crit:     { icon: '🎯', name: 'CRIT CHANCE', per: 0.04, fmt: (v) => `+${Math.round(v * 100)}%`, cat: 'off' },
  barrier:  { icon: '🔷', name: 'OVERSHIELD', per: 15,   fmt: (v) => `+${v}`,                    cat: 'def' },   // absorbs damage before HP
};

// ------------------------------------------------------------------ perks
// lv = array of per-level values; desc(level) renders exact numbers for the card.
export const PERKS = {
  pierce: {
    icon: '➶', name: 'PIERCING ROUNDS', cat: 'off', max: 3, lv: [1, 2, 3],
    desc: (l) => `Bullets pass through <b>${l}</b> extra enem${l > 1 ? 'ies' : 'y'}, losing 25% damage per pass.`,
  },
  explosive: {
    icon: '✹', name: 'EXPLOSIVE ROUNDS', cat: 'off', max: 3, lv: [[0.3, 1.4], [0.45, 1.8], [0.6, 2.2]],
    desc: (l, v) => `Every hit explodes for <b>${v[0] * 100}%</b> damage in a <b>${v[1]} m</b> radius.`,
  },
  spread: {
    icon: '⋔', name: 'SPREAD SHOT', cat: 'off', max: 3, lv: [[2, 0.5], [2, 0.75], [4, 0.75]],
    desc: (l, v) => `Fires <b>${v[0]}</b> extra angled bullets at <b>${v[1] * 100}%</b> damage.`,
  },
  incendiary: {
    icon: '🔥', name: 'INCENDIARY', cat: 'off', max: 3, lv: [0.4, 0.7, 1.0],
    desc: (l, v) => `Hits set enemies on fire: <b>${Math.round(v * 100)}%</b> of hit damage per second for 3 s.`,
  },
  overclock: {
    icon: '⚡', name: 'OVERCLOCK', cat: 'off', max: 3, lv: [0.4, 0.6, 0.8],
    desc: (l, v) => `<b>+${v * 100}%</b> fire rate, but the rifle overheats after a long burst (1.5 s lockout).`,
  },
  executioner: {
    icon: '☠', name: 'EXECUTIONER', cat: 'off', max: 3, lv: [2, 2.5, 3],
    desc: (l, v) => `<b>${v}×</b> damage against enemies below 30% HP.`,
  },
  plating: {
    icon: '🛡️', name: 'ARMOR PLATING', cat: 'def', max: 3, lv: [2, 4, 6],
    desc: (l, v) => `Every leak deals <b>${v}</b> less damage (armor blocks at most 65%).`,
  },
  regen: {
    icon: '✚', name: 'NANO REGEN', cat: 'def', max: 3, lv: [2, 4, 6],
    desc: (l, v) => `Heal <b>${v} HP/s</b> after 3 s without taking damage.`,
  },
  body: {
    icon: '❤️', name: 'REINFORCED BODY', cat: 'def', max: 3, lv: [40, 40, 40],
    desc: () => `<b>+40</b> max HP and a full heal.`,
  },
  shield: {
    icon: '◯', name: 'ENERGY SHIELD', cat: 'def', max: 3, lv: [8, 6, 4],
    desc: (l, v) => `Completely blocks one leak. Recharges in <b>${v} s</b>.`,
  },
  lifesteal: {
    icon: '🔧', name: 'SCRAP REPAIR', cat: 'def', max: 3, lv: [1, 2, 3],
    desc: (l, v) => `Salvage every kill: heal <b>${v} HP</b>.`,
  },
  chain: {
    icon: 'ϟ', name: 'CHAIN LIGHTNING', cat: 'off', max: 3, lv: [[0.3, 2], [0.4, 3], [0.5, 4]],
    desc: (l, v) => `<b>${v[0] * 100}%</b> of hits arc to <b>${v[1]}</b> nearby robots for 50% damage.`,
  },
  cryo: {
    icon: '❄', name: 'CRYO ROUNDS', cat: 'off', max: 3, lv: [0.25, 0.35, 0.45],
    desc: (l, v) => `Hits slow robots by <b>${v * 100}%</b> for 1.5 s. Bosses creep slower too.`,
  },
  turret: {
    icon: '🛸', name: 'COMBAT DRONE', cat: 'off', max: 3, lv: [0.35, 0.5, 0.7],
    desc: (l, v) => `A drone flies with you and fires at the closest robot: 4 shots/s at <b>${v * 100}%</b> of your damage.`,
  },
  deadeye: {
    icon: '🎯', name: 'DEADEYE', cat: 'off', max: 3, lv: [0.12, 0.2, 0.28],
    desc: (l, v) => `<b>+${v * 100}%</b> crit chance. Crits deal <b>2.5×</b> damage.`,
  },
  repulsor: {
    icon: '🌀', name: 'REPULSOR FIELD', cat: 'def', max: 3, lv: [7, 5.5, 4],
    desc: (l, v) => `When robots get within 9 m, a blast knocks them back 6 m and damages them. Recharges in <b>${v} s</b>.`,
  },
  glass: {
    icon: '🍷', name: 'GLASS CANNON', cat: 'trade', max: 1, lv: [1],
    desc: () => `<b>+60%</b> damage. <b class="neg">−40%</b> max HP.`,
  },
  berserker: {
    icon: '😤', name: 'BERSERKER', cat: 'trade', max: 1, lv: [1],
    desc: () => `Up to <b>+100%</b> damage the lower your HP is. Sustain works against it.`,
  },
  heavy: {
    icon: '🔩', name: 'HEAVY BARREL', cat: 'trade', max: 1, lv: [1],
    desc: () => `<b>+70%</b> damage and fatter bullets (easier hits). <b class="neg">−30%</b> fire rate.`,
  },
  laststand: {
    icon: '⚑', name: 'LAST STAND', cat: 'trade', max: 1, lv: [1],
    desc: () => `Once per sector, survive a lethal leak at 1 HP. <b class="neg">−20%</b> max HP.`,
  },
};

export const SYNERGIES = [
  ['explosive', 'pierce', 'Every pierced enemy explodes too'],
  ['lifesteal', 'spread', 'More bullets, more kills, more healing'],
  ['lifesteal', 'explosive', 'Splash kills heal you'],
  ['incendiary', 'executioner', 'Fire finishes off the weakened'],
  ['berserker', 'plating', 'Stay low on HP without dying'],
  ['glass', 'shield', 'The shield covers your thin skin'],
  ['overclock', 'incendiary', 'More hits, more fire'],
  ['chain', 'spread', 'More bullets, more lightning'],
  ['chain', 'overclock', 'More hits, more lightning'],
  ['turret', 'deadeye', 'The drone crits too'],
  ['cryo', 'repulsor', 'Slowed and shoved: they never arrive'],
  ['deadeye', 'heavy', 'Huge crits'],
  ['heavy', 'pierce', 'Slugs punch through whole columns'],
  ['cryo', 'explosive', 'Frozen crowds are easy to blow up'],
];

export const MAX_SLOTS = 5;
const CAT_WEIGHT = { off: 1, def: 1, trade: 0.45 };

export function perkValue(id, level) { return PERKS[id].lv[Math.min(level, PERKS[id].max) - 1]; }

// Draw 3 distinct cards; tries to include at least one offensive and one defensive.
// pool = perk ids this profile has unlocked, slots = perk slot count
export function drawCards(owned, unlocked = Object.keys(PERKS), slots = MAX_SLOTS) {
  const slotsFull = Object.keys(owned).length >= slots;
  const pool = unlocked.filter((id) => (owned[id] || 0) < PERKS[id].max && (!slotsFull || owned[id]));
  const picks = [];
  const take = (filter) => {
    const cand = pool.filter((id) => !picks.includes(id) && filter(id));
    if (!cand.length) return;
    let total = cand.reduce((s, id) => s + CAT_WEIGHT[PERKS[id].cat] * (owned[id] ? 1.3 : 1), 0), r = Math.random() * total;
    for (const id of cand) { r -= CAT_WEIGHT[PERKS[id].cat] * (owned[id] ? 1.3 : 1); if (r <= 0) { picks.push(id); return; } }
    picks.push(cand[cand.length - 1]);
  };
  take((id) => PERKS[id].cat === 'off');
  take((id) => PERKS[id].cat === 'def');
  take(() => true);
  while (picks.length < 3 && pool.some((id) => !picks.includes(id))) take(() => true);
  return picks.sort(() => Math.random() - 0.5);
}

export function synergiesFor(id, owned) {
  return SYNERGIES.filter(([a, b]) => (a === id && owned[b]) || (b === id && owned[a])).map((s) => s[2]);
}

// ------------------------------------------------------------------ derived stats
export function computeStats(gate, perks) {
  const p = (id) => perks[id] ? perkValue(id, perks[id]) : null;
  const s = {
    damage: HERO.damage * (1 + gate.damage),
    fireRate: HERO.fireRate * (1 + gate.fireRate),
    moveSpeed: HERO.moveSpeed * (1 + gate.move),
    maxHp: HERO.maxHp + gate.maxHp,
    armor: gate.armor,
    regen: gate.regen, regenDelayed: 0,
    pierce: p('pierce') || 0,
    splash: p('explosive'),
    spread: p('spread'),
    burn: p('incendiary') || 0,
    overclock: !!perks.overclock,
    exec: p('executioner') || 1,
    shieldCd: p('shield') || 0,
    lifesteal: p('lifesteal') || 0,
    berserker: !!perks.berserker,
    lastStand: !!perks.laststand,
    crit: (gate.crit || 0) + (p('deadeye') || 0),
    chain: p('chain'),
    cryo: p('cryo') || 0,
    turret: p('turret') || 0,
    repulsor: p('repulsor') || 0,
    fat: perks.heavy ? 0.12 : 0,
  };
  if (perks.heavy) { s.damage *= 1.7; s.fireRate *= 0.7; }
  if (perks.overclock) s.fireRate *= 1 + p('overclock');
  if (perks.plating) s.armor += p('plating');
  if (perks.regen) s.regenDelayed = p('regen');
  if (perks.body) s.maxHp += 40 * perks.body;
  if (perks.glass) { s.damage *= 1.6; s.maxHp *= 0.6; }
  if (perks.laststand) s.maxHp *= 0.8;
  s.maxHp = Math.round(s.maxHp);
  return s;
}
