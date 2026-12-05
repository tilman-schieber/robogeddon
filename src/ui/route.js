import { ROUTES } from '../game/routes.js';
import { sfx } from '../audio.js';

const $ = (id) => document.getElementById(id);

// Route choice overlay: pick the modifier for the next sector.
export function createRoute() {
  let cb = null;
  return {
    open(ids, info, pick) {
      cb = pick;
      $('routeInfo').innerHTML = info;
      const box = $('routeCards'); box.innerHTML = '';
      ids.forEach((id, i) => {
        const r = ROUTES[id], el = document.createElement('button');
        el.className = `card route${r.safe ? ' safe' : ''}`;
        el.style.animationDelay = `${i * 0.08}s`;
        el.innerHTML = `
          <div class="cat">${r.safe ? 'SAFE ROUTE' : 'RISKY ROUTE'}</div>
          <div class="icon">${r.icon}</div>
          <div class="name">${r.name}</div>
          <div class="desc"><div class="risk">⚠ ${r.risk}</div><div class="reward">★ ${r.reward}</div></div>`;
        el.onmouseenter = () => sfx.select();
        el.onclick = () => { if (!cb) return; const f = cb; cb = null; sfx.pick(); $('route').classList.remove('show'); f(id); };
        box.appendChild(el);
      });
      $('route').classList.add('show');
    },
  };
}
