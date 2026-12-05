import { PERKS } from './perks.js';

// Meta progression ("invest or use"): gold Requisition cards in supply drops give nothing this run,
// but permanently unlock perks or starting bonuses for every future run. Stored in localStorage.

const KEY = 'omaMeta';

// perks available from the very first run; the rest must be requisitioned
export const STARTER_PERKS = ['pierce', 'explosive', 'spread', 'plating', 'regen', 'body'];

export const UPGRADES = {
  hp:     { icon: '❤️', name: 'BULK RATIONS',       max: 3, desc: (l) => `Start every run with <b>+${10 * l}</b> max HP.` },
  armor:  { icon: '🛡️', name: 'SURPLUS ARMOR',      max: 2, desc: (l) => `Start every run with <b>+${l}</b> armor.` },
  damage: { icon: '💥', name: 'MATCH-GRADE AMMO',   max: 3, desc: (l) => `Start every run with <b>+${5 * l}%</b> damage.` },
  reroll: { icon: '🎲', name: 'SUPPLY CONNECTIONS', max: 2, desc: (l) => `<b>${l}</b> free reroll${l > 1 ? 's' : ''} at every supply drop.` },
  gates:  { icon: '🚧', name: 'GATE OVERRIDE',      max: 2, desc: (l) => `Gates roll tier II <b>+${15 * l}%</b> more often.` },
  slot:   { icon: '➕', name: 'EXTRA PERK SLOT',    max: 1, minSector: 5, desc: () => `<b>6</b> perk slots instead of 5.` },
};

function fresh() { return { unlocked: [], up: {}, best: { sector: 0, score: 0, kills: 0 }, runs: 0, wins: 0 }; }

function load() {
  try { return { ...fresh(), ...JSON.parse(localStorage[KEY] || '{}') }; } catch { return fresh(); }
}

export const meta = {
  data: load(),
  save() { try { localStorage[KEY] = JSON.stringify(this.data); } catch { /* private mode: progress lives for this session */ } },
  reset() { this.data = fresh(); this.save(); },

  level(id) { return this.data.up[id] || 0; },
  perkPool() { return [...STARTER_PERKS, ...this.data.unlocked.filter((id) => PERKS[id])]; },
  slots() { return 5 + this.level('slot'); },

  // every requisition still on offer: 'perk:<id>' unlocks and upgrade ids
  available(sector) {
    const out = Object.keys(PERKS).filter((id) => !STARTER_PERKS.includes(id) && !this.data.unlocked.includes(id)).map((id) => 'perk:' + id);
    for (const [id, u] of Object.entries(UPGRADES)) if (this.level(id) < u.max && sector >= (u.minSector || 0)) out.push(id);
    return out;
  },
  roll(sector) {
    const a = this.available(sector);
    if (!a.length) return null;
    // perk unlocks are the most common requisition; the extra slot is rare
    const w = (id) => (id.startsWith('perk:') ? 1.4 : id === 'slot' ? 0.4 : 1);
    let r = Math.random() * a.reduce((s, id) => s + w(id), 0);
    for (const id of a) { r -= w(id); if (r <= 0) return id; }
    return a[0];
  },
  describe(req) {
    if (req.startsWith('perk:')) {
      const p = PERKS[req.slice(5)];
      return { icon: p.icon, name: p.name, line: 'PERK UNLOCK', desc: `Adds <b>${p.name}</b> to the supply pool of every future run.` };
    }
    const u = UPGRADES[req], l = this.level(req) + 1;
    return { icon: u.icon, name: u.name, line: u.max > 1 ? `UPGRADE ${'I'.repeat(l)} / ${'I'.repeat(u.max)}` : 'UPGRADE', desc: u.desc(l) };
  },
  grant(req) {
    if (req.startsWith('perk:')) this.data.unlocked.push(req.slice(5));
    else this.data.up[req] = this.level(req) + 1;
    this.save();
  },
  total() { return Object.keys(PERKS).length - STARTER_PERKS.length + Object.values(UPGRADES).reduce((s, u) => s + u.max, 0); },
  owned() { return this.data.unlocked.length + Object.values(this.data.up).reduce((s, n) => s + n, 0); },

  // end of a run: records; returns which records were beaten
  record({ sector, score, kills, won }) {
    const b = this.data.best, beat = { score: score > b.score, sector: sector > b.sector };
    this.data.runs++; if (won) this.data.wins++;
    b.sector = Math.max(b.sector, sector); b.score = Math.max(b.score, score); b.kills = Math.max(b.kills, kills);
    this.save();
    return beat;
  },
};
