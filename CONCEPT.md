# ONE-MAN ARMAGEDDON — Design Concept

*A lone soldier, a highway, and every robot ever built.*
Working title. Over-the-top tone, fake-mobile-ad parody framing, low-poly procedural 3D (Three.js).

## Decisions so far

| Topic | Decision |
|---|---|
| Format | Roguelite runs with an ending (8 sectors, 2 bosses) |
| Meta progression | Yes — some between-sector rewards can be taken as **permanent** unlocks |
| Weapon | One rifle, shaped entirely by perks |
| Contact | No separate contact damage: an enemy reaching the hero's line is a **leak**, whether it touched him or not |
| Art | All models made in code (no external asset packs); stylized dusk mood |
| Theme | **Robot invasion** (kid-friendly, no gore): robots fall apart into scrap and bolts, heads pop off, eyes power down |
| Armor | Blocks at most 65% of a leak (flat armor stacked to immunity otherwise) |
| Aim assist | Slight only: locks targets within ±0.5 m (near) to ±1.2 m (far) of the hero's line, bends the rifle at most ~3.5° |

## 1. Core loop

- One hero at the bottom; the only input is **left/right**. He **auto-fires straight ahead**, so position = aim.
- Enemies advance in formations, each with a visible **HP number**.
- Every enemy reaching the hero's line **leaks**: it disappears and deals its **leak damage** to the hero.
- Hero has an **HP bar**; 0 HP ends the run.
- Movement matters for: aiming (sweeping across formations), choosing gates, dodging spitter acid.

## 2. Two layers of choice

| Layer | When | What |
|---|---|---|
| **Gates** | 3–4× per sector, mid-action | Two small stat boosts side by side; pick by walking through |
| **Supply Drop** | End of each sector (pause) | Choose **1 of 3 cards** |

- Gates cost something: the better gate tends to sit behind the tougher formation.
- **Shooting a gate upgrades it** (I → II → III) — bullets on the gate are bullets not on robots.

### Gate stats (small, stackable)
+Damage · +Fire rate · +Move speed · +Max HP · +Armor · +Regen · +Crit chance · Overshield (absorbs damage before HP, shown as a cyan segment on the HP bar) · Field Medic heal (only offered when the hero is below max HP)

### Perks (Supply Drop, stack to level III)

Offensive

| Perk | Effect | Counters |
|---|---|---|
| Piercing Rounds | Pass through 1/2/3 enemies, −25% dmg per pass | Columns, Shield-bots |
| Explosive Rounds | 40% splash damage | Swarms, Shield-bots |
| Spread Shot | +2/+2/+4 side bullets at 50/75/75% dmg; weaker bullets are drawn thinner and dimmer | Wide formations |
| Incendiary | Burn DoT + ground fire | Slow, tanky |
| Overclock | +60% fire rate, overheats | Bursts |
| Executioner | 3× dmg vs enemies <25% HP | Brutes, bosses |
| Chain Lightning | 30/40/50% of hits arc to 2/3/4 nearby robots for 50% dmg | Clusters, repair crews |
| Cryo Rounds | Hits slow by 25/35/45% for 1.5 s (boss creep too) | Rushers, pogo bots |
| Combat Drone | Buddy drone fires at the closest robot, 4 shots/s at 35/50/70% dmg | Everything, a bit |
| Deadeye | +12/20/28% crit chance, crits 2.5× | Tanky robots |

Defensive

| Perk | Effect | Counters |
|---|---|---|
| Armor Plating | −2/−4/−6 flat per leak (min 1) | Many small leaks |
| Regen | 2/4/6 HP/s after 3 s without damage | Wave gaps |
| Reinforced Body | +40 max HP, full heal | Big single hits |
| Energy Shield | Negates one leak, recharge 8/6/4 s | Rare heavy leaks |
| Scrap Repair | +1 HP per kill | Swarms |
| Repulsor Field | Robots within 9 m get blasted back 6 m + damaged; recharge 7/5.5/4 s | Leaks, rushes |

Trade-off

| Perk | Effect |
|---|---|
| Glass Cannon | +60% dmg, −40% max HP |
| Berserker | Up to +100% dmg as HP drops (anti-synergy with sustain) |
| Last Stand | Survive one lethal hit per sector; −20% max HP |
| Heavy Barrel | +70% dmg, fatter bullets; −30% fire rate |

### What makes choices meaningful
1. Enemy types counter specific builds — no universally best build.
2. **Intel preview** on every Supply Drop: "NEXT: SWARM + ARMORED".
3. **Limited perk slots** (5 per run) force specialization.
4. Visible **synergies** (Explosive + Piercing, Scrap Repair + Spread) highlighted on cards.
5. Exact numbers on every card.

## 3. Meta progression: "Invest or use"

Some Supply Drop cards are **gold "Requisition" cards**. Taking one gives **nothing this run** but adds a **permanent** benefit to all future runs. Instead of a separate currency grind, the trade-off sits inside the run: *get stronger now, or invest in the future?*

Permanent unlock types:
- **Perk unlocks** — new perks enter the card pool (start pool is small, ~6 perks).
- **Starting bonuses** — e.g. +10 starting max HP, start with Armor I, one free reroll per Supply Drop.
- **Field upgrades** — gates spawn at tier II more often, +1 perk slot (expensive, rare).

Also persistent: best score, furthest sector, runs/wins. (Synergy codex: not yet.)

**Implemented** (`src/game/meta.js`, saved in `localStorage.omaMeta`):
- Starter pool: Piercing, Explosive, Spread, Plating, Regen, Reinforced Body. The other 8 perks are requisition unlocks.
- Upgrades: Bulk Rations (+10 max HP, ×3), Surplus Armor (+1, ×2), Match-Grade Ammo (+5% dmg, ×3),
  Supply Connections (+1 reroll per drop, ×2), Gate Override (+15% tier-II gates, ×2), Extra Perk Slot (×1, offered from sector 5).
- A gold Requisition card appears next to the 3 perks in 50% of supply drops.
- Score: enemy score × (1 + 25% per sector); Big Steve 2 500, The Motherboard 10 000.

## 4. Enemies

| Type (code key) | HP | Leak dmg | Behavior | Tests |
|---|---|---|---|---|
| Walker Bot (`walker`) | low | 5 | Standard formations | Basics |
| Scout Bot (`scout`) | very low | 4 | One wheel, fast, zigzags | Fire rate, aim |
| Spider Drones (`drone`) | tiny | 1 | Packs of 12–18 | AoE, armor |
| Loader Mech (`loader`) | high | 25 | Slow, big | Damage, shield |
| Shield-Bot (`shieldbot`) | medium | 8 | Steel shield blocks normal bullets | Piercing / explosive |
| Mortar Bot (`mortar`) | medium | 5 | Stops, lobs plasma at a ground marker (ignores armor) | Movement |
| Drone Carrier (`carrier`) | medium | 10 | Releases 6 spider drones when destroyed | Planning |
| Bomb Bot (`bomber`, S3) | low | 12 | Explodes on death, damaging robots within 2.8 m | Shoot it inside a crowd |
| Pogo Bot (`hopper`, S4) | low | 6 | Hops forward; can't be hit in the air | Timing, cryo |
| Glitch Bot (`glitch`, S6) | medium | 7 | Flickers, then teleports sideways | Tracking, chain |
| Repair Drone (`repair`, S7) | medium | 4 | Hovers behind, heals nearby robots 12% max HP every 1.4 s | Target priority |

## 4b. Bosses (end of sectors 4 and 8, mini-bosses after 2 and 6; `src/game/bossfight.js` + `bosses.js`)

After the sector's waves the boss walks in (invulnerable while entering) and holds ~30 m away.
It **creeps closer**; if it reaches the crush line it stomps the hero (unavoidable, ignores armor) and backs off — a DPS check.
Phases at 2/3 and 1/3 HP: faster creep, shorter cooldowns, chained attacks, and a summon on each phase change.
When a boss dies, every robot on the road powers down.

| Boss | HP | Attacks (all telegraphed) |
|---|---|---|
| **FORKLIFT FRANK** (mini-boss, S2): a giant Loader Mech | 1 500 | Slam · Summon (walkers; scouts in P3) |
| **BIG STEVE**, the junkyard mech (CRT head, traffic cone hat) | 7 200 | Slam: shockwave down one half of the road (P2+: both halves in sequence) · Car throw with landing ring (P2: 2, P3: 3) · Air-horn summon (walkers, scouts) |
| **MORTAR MAUDE** (mini-boss, S6): a giant Mortar Bot | 9 000 | Plasma barrage · Slam · Summon (pogo bots, bomb bots) |
| **THE MOTHERBOARD** (mainframe tank, monitor face, BSOD on death) | 28 000 | Plasma barrage (3/4/6 shells) · Lock-on laser (P3: two) · Slam · Summon (drone swarm, shield-bots) |


Mini-bosses are regular robots blown up to boss size (`miniBoss()` in bosses.js); their actions are whole-body leans and lunges.

## 4c. Elite robots

From sector 2, any robot except spider drones can spawn as an elite (2.5% + 1% per sector, ×4 on the Elite Patrol route).
Elites have 2.6× HP, are 18% bigger, glow in their affix colour with a ring on the ground, and give 4× score plus airstrike charge.

| Affix | Effect |
|---|---|
| 🛡 Armored | Takes 40% less bullet damage |
| ⚡ Swift | +60% speed |
| ✂ Splitter | Bursts into 2 scouts when destroyed |
| ✚ Regenerating | Heals 4% max HP/s |

## 4d. Active ability: Airstrike (`src/game/airstrike.js`)

Space or the ✈ button. A jet flies over and carpet-bombs the road from just ahead of the hero to ~46 m: 14× hero damage to every robot, 30× to a boss.
It charges from kills (robot base score / 800, +20% per elite) and starts every run charged.

## 4e. Route choice (`src/game/routes.js`)

After each supply drop the player picks the next sector's route from three: one safe (Highway, Scenic Detour) and two risky.

| Route | Risk | Reward |
|---|---|---|
| The Highway | none | standard |
| Scenic Detour | −30% robots | heal 30% now, score ×0.75 |
| Rush Hour | +45% robots | score ×2, +1 perk pick |
| Elite Patrol | elites 4× as common | score ×1.75, airstrike charges 2× faster |
| Heavy Metal | robots +35% HP | gates roll higher tiers, score ×1.5 |
| Fast Lane | robots +30% speed | score ×1.5, +1 perk pick |

## 5. Run structure

- 8 sectors × ~90 s, Supply Drop after each → ~15 min per run.
- Bosses end sectors 4 and 8 (phases, dodgeable attacks, summons).
- Difficulty ramps through enemy **mix and density**, not only HP inflation.
- End screen: build (perk icons), sector reached, score, requisitions earned.

## 6. Tech plan

- Vite + Three.js, ES modules (state / entities / rendering / UI split).
- Data-driven config for perks, enemies, sectors → balancing = editing numbers.
- `npm run sim -- [perfect|sloppy] [runs]` simulates runs with a bot; `npm run shot -- <game|lineup|hero> out.png` renders staged screenshots.
- All 3D assets generated in code; no external model packs.

### Milestones (stop for playtest after each)
1. ✅ Core loop: hero, HP, one enemy type, leaking — tune the feel
2. ✅ Gates + gate stats
3. ✅ Supply Drops + perks
4. ✅ Remaining enemy types (unlock: scout S2, drones S3, shield-bot S4, mortar+loader S5, carrier S6)
4b. ✅ Re-theme: zombies → robots (`src/game/robots.js`)
5. ✅ Bosses
6. ✅ Meta progression (Requisition cards, persistent unlocks)
7. ✅ Audio, polish, juice
   - `src/music.js`: procedural step-sequencer soundtrack (menu / calm / battle with 3 intensity tiers / boss), switches on bar lines, muffles while paused
   - SFX + music toggles (`localStorage.omaAudio`), M mutes all, Esc/P pause (auto-pause on tab switch), reset progress
   - Kill streaks (10/25/50/100/200 → RAMPAGE … ONE-MAN ARMAGEDDON, bonus score), live score counter, brass casings,
     hit knockback, slow-mo on loader/boss kills, low-HP pulse + heartbeat, gate pickup flash, first-run hints in sector 1
8. Deploy + portfolio entry
