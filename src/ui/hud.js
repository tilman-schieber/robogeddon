import * as THREE from 'three';
import { PERKS } from '../game/perks.js';

const $ = (id) => document.getElementById(id);
const v = new THREE.Vector3();

const ELITE_ICON = { armored: '🛡', swift: '⚡', splitter: '✂', regen: '✚' };

export function createHud(camera) {
  const labels = $('labels'), floaters = $('floaters');
  const labelPool = [];

  function toScreen(x, y, z) {
    v.set(x, y, z).project(camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, behind: v.z > 1 };
  }

  return {
    show(on) { $('hud').classList.toggle('hidden', !on); },
    setHp(hp, max, over = 0) {
      const k = Math.max(0, hp / max);
      $('hpOver').style.width = Math.min(100, (over / max) * 100) + '%';
      $('hpFill').style.width = $('hpTrail').style.width = (k * 100) + '%';
      $('hpFill').className = k > 0.6 ? 'high' : k > 0.3 ? 'mid' : '';
      $('hpText').textContent = `${Math.ceil(Math.max(0, hp))} / ${max}` + (over >= 1 ? `  +${Math.round(over)}🔷` : '');
    },
    hurt() { const el = $('hp'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); },
    setBuild(perks, st) {
      $('build').innerHTML = Object.entries(perks).map(([id, l]) =>
        `<div class="perk ${PERKS[id].cat}" title="${PERKS[id].name}">${PERKS[id].icon}<i>${PERKS[id].max > 1 ? 'I'.repeat(l) : ''}</i></div>`).join('');
      const bits = [`DMG <b>${st.damage.toFixed(1)}</b>`, `RATE <b>${st.fireRate.toFixed(1)}/s</b>`];
      if (st.armor) bits.push(`ARMOR <b>${st.armor}</b>`);
      if (st.regen || st.regenDelayed) bits.push(`REGEN <b>${+(st.regen + st.regenDelayed).toFixed(1)}/s</b>`);
      if (st.moveSpeed > 11.01) bits.push(`SPEED <b>+${Math.round((st.moveSpeed / 11 - 1) * 100)}%</b>`);
      $('statline').innerHTML = bits.join(' &nbsp;·&nbsp; ');
    },
    setHeat(k, over) {
      const el = $('heat');
      if (k < 0) { el.style.display = 'none'; return; }
      el.style.display = 'block'; el.classList.toggle('over', !!over);
      el.firstChild.style.width = (k * 100) + '%';
    },
    setSector(n) { $('sectorNum').textContent = n; },
    setRoute(r) {
      const el = $('routeTag');
      el.style.display = r.id === 'highway' ? 'none' : '';
      el.innerHTML = `${r.icon} ${r.name}${r.score !== 1 ? ` <b>×${r.score}</b>` : ''}`;
    },
    setAbility(k, busy) {
      const el = $('ability'), q = Math.round(k * 50) / 50, ready = k >= 1 && !busy;
      if (el._k === q && el._r === ready) return;
      el._k = q; el._r = ready;
      el.style.setProperty('--k', q);
      el.classList.toggle('ready', ready);
    },
    setKills(n) { $('killNum').textContent = n; },
    setProgress(k, secondsLeft) {
      $('progressFill').style.width = (Math.min(1, k) * 100) + '%';
      const s = Math.max(0, Math.ceil(secondsLeft));
      $('progressText').textContent = secondsLeft > 0 ? `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : 'CLEAR THE ROAD';
    },
    // HP tags above enemies (DOM, crisp at any resolution)
    labels(enemies) {
      let n = 0;
      for (const e of enemies) {
        if (e.dead || e.boss || e.z < -48) continue;
        const sp = toScreen(e.x, e.headY + (e.air || 0), e.z);
        if (sp.behind) continue;
        let el = labelPool[n];
        if (!el) { el = document.createElement('div'); el.innerHTML = '<span></span><div class="bar"></div>'; labels.appendChild(el); labelPool.push(el); }
        el.style.display = 'block';
        el.style.left = sp.x + 'px'; el.style.top = sp.y + 'px';
        const sc = Math.max(0.6, Math.min(1.15, 1 + e.z / 60));
        el.style.transform = `translate(-50%,-100%) scale(${sc})`;
        const hp = Math.ceil(e.hp);
        const sh = e.shieldHp > 0 ? Math.ceil(e.shieldHp) : 0;
        if (el._hp !== hp || el._sh !== sh) {
          el.firstChild.textContent = (e.elite ? `★${ELITE_ICON[e.elite]} ` : '') + (sh ? `🛡${sh} · ${hp}` : hp);
          el.classList.toggle('elite', !!e.elite);
          el.lastChild.style.width = (e.hp / e.maxHp * 100) + '%';
          el.classList.toggle('shielded', !!sh); el.classList.toggle('big', e.type === 'loader');
          el._hp = hp; el._sh = sh;
        }
        n++;
      }
      for (let i = n; i < labelPool.length; i++) labelPool[i].style.display = 'none';
    },
    float(text, x, y, z, cls = 'dmg') {
      const sp = toScreen(x, y, z); if (sp.behind) return;
      const el = document.createElement('div'); el.className = cls; el.textContent = text;
      el.style.left = (sp.x + (Math.random() - 0.5) * 24) + 'px'; el.style.top = sp.y + 'px';
      floaters.appendChild(el); setTimeout(() => el.remove(), 1200);
      while (floaters.children.length > 40) floaters.firstChild.remove();
    },
    callout(big, sub = '', cls = '') {
      const box = $('callout'); box.innerHTML = '';
      const el = document.createElement('div'); el.className = cls; el.innerHTML = `<div class="big">${big}</div>${sub ? `<div class="sub">${sub}</div>` : ''}`;
      box.appendChild(el);
    },
    // boss bar: boss(def) shows it, boss(null) hides it
    boss(def) {
      $('hud').classList.toggle('bossfight', !!def);
      if (!def) return;
      $('bossName').textContent = def.name;
      $('bossFill').style.width = $('bossTrail').style.width = '100%';
      this.bossPhase(1);
    },
    bossHp(k) { k = Math.max(0, k) * 100 + '%'; $('bossFill').style.width = k; $('bossTrail').style.width = k; },
    bossPhase(n) { $('bossPhase').textContent = `PHASE ${n}/3`; },
    setScore(n) { $('scoreNum').textContent = n.toLocaleString('en'); },
    streak(n, name, bonus) {
      const el = $('streak');
      el.innerHTML = `<div class="n">×${n}</div><div class="name">${name}</div><div class="bonus">+${bonus.toLocaleString('en')}</div>`;
      el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    },
    hint(html) {
      const el = $('hint'); el.innerHTML = html;
      el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    },
    flash(color) {
      const el = $('flash'); el.style.background = `radial-gradient(ellipse at 50% 100%, ${color}88, transparent 70%)`;
      el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
    },
    overlay(id, on) { $(id).classList.toggle('show', on); },
  };
}
