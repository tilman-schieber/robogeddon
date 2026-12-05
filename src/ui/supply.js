import { PERKS, perkValue, synergiesFor } from '../game/perks.js';
import { meta } from '../game/meta.js';
import { sfx } from '../audio.js';

const $ = (id) => document.getElementById(id);
const CAT_LABEL = { off: 'OFFENSE', def: 'DEFENSE', trade: 'TRADE-OFF' };
const roman = (n) => ['', 'I', 'II', 'III'][n];

// Supply drop: 3 perk cards, sometimes a gold Requisition card (permanent unlock, nothing this run),
// and rerolls if the profile has bought them.
export function createSupply() {
  let o = null, rerolls = 0;

  const choose = (fn) => { if (!o) return; const f = fn; o = null; $('supply').classList.remove('show'); f(); };

  function perkCard(id, owned) {
    const p = PERKS[id], have = owned[id] || 0, next = have + 1;
    const syn = synergiesFor(id, owned);
    const el = document.createElement('button');
    el.className = `card ${p.cat}`;
    el.innerHTML = `
      <div class="cat">${CAT_LABEL[p.cat]}</div>
      <div class="icon">${p.icon}</div>
      <div class="name">${p.name}</div>
      <div class="lvl">${p.max === 1 ? 'UNIQUE' : have ? `LEVEL ${roman(have)} → <b>${roman(next)}</b>` : `NEW · LEVEL <b>I</b>`}</div>
      <div class="desc">${p.desc(next, perkValue(id, next))}</div>
      ${syn.length ? `<div class="syn">⚡ SYNERGY · ${syn.join(' · ')}</div>` : ''}`;
    el.onclick = () => { if (!o) return; sfx.pick(); const pick = o.pick; choose(() => pick(id)); };
    return el;
  }

  function reqCard(req) {
    const d = meta.describe(req);
    const el = document.createElement('button');
    el.className = 'card req';
    el.innerHTML = `
      <div class="cat">REQUISITION</div>
      <div class="icon">${d.icon}</div>
      <div class="name">${d.name}</div>
      <div class="lvl">${d.line}</div>
      <div class="desc">${d.desc}</div>
      <div class="syn">NOTHING THIS RUN · <b>PERMANENT</b> FOR EVERY FUTURE RUN</div>`;
    el.onclick = () => { if (!o) return; sfx.invest(); const pick = o.pickReq; choose(() => pick(req)); };
    return el;
  }

  function render() {
    const box = $('cards'); box.innerHTML = '';
    const els = o.cards.map((id) => perkCard(id, o.owned));
    if (o.req) els.push(reqCard(o.req));
    els.forEach((c, i) => { c.style.animationDelay = `${i * 0.08}s`; c.onmouseenter = () => sfx.select(); box.appendChild(c); });
    const rb = $('rerollBtn');
    rb.style.display = rerolls > 0 ? '' : 'none';
    rb.textContent = `🎲 REROLL (${rerolls})`;
  }

  $('rerollBtn').onclick = () => {
    if (!o || rerolls <= 0) return;
    rerolls--; sfx.tierUp();
    const next = o.reroll();
    o.cards = next.cards; o.req = next.req;
    render();
  };

  return {
    // opts: { cards, req, owned, slots, summary, intel, reroll() -> {cards, req}, pick(id), pickReq(req) }
    open(opts) {
      o = opts; rerolls = meta.level('reroll');
      $('supplySummary').innerHTML = o.summary;
      $('supplyIntel').innerHTML = o.intel;
      const used = Object.keys(o.owned).length;
      $('supplySlots').innerHTML = `PERK SLOTS ${'■'.repeat(used)}${'□'.repeat(Math.max(0, o.slots - used))}` +
        (used >= o.slots ? ' &nbsp;·&nbsp; slots full: only upgrades to owned perks' : '');
      render();
      $('supply').classList.add('show');
    },
  };
}
