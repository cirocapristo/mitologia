import { ITEMS } from '../game/items.js';
import { SHAPED, matchGrid, recipeGrid, recipeNeeds } from '../game/workshop.js';

// Taller (T): una cuadrícula de 3×3 donde colocas materiales. Según la forma
// sale una cosa u otra (pico, pala, hacha, lanza, flechas…). Se maneja con el
// ratón: eliges un material de tu zurrón y pintas casillas (clic derecho
// borra). El libro de recetas enseña todas las formas y, con un clic, las
// coloca solas. La primera vez sale un tutorial.

const TUT = [
  ['Tus materiales', 'Haz clic en un material de tu zurrón para cogerlo «en la mano».', '.palette'],
  ['La cuadrícula', 'Haz clic en las casillas para ponerlo (puedes arrastrar). Clic derecho quita.', '.grid3'],
  ['El resultado', 'Si la forma es una receta, aparece aquí lo que vas a fabricar. Haz clic en él.', '.result'],
  ['¿No sabes las formas?', 'El libro de recetas las tiene todas. Haz clic en una y se coloca sola en la cuadrícula.', '.book'],
];

const icon = (id, cls = '') => {
  const d = ITEMS[id];
  if (!d) return '';
  return d.img ? `<img class="${cls}" src="${d.img}" alt="${d.name}" draggable="false">` : `<span class="${cls}" style="color:${d.color}">${d.icon}</span>`;
};

export class Workshop {
  constructor(game, root) {
    this.game = game;
    this.open = false;
    this.grid = Array(9).fill(null);
    this.hand = null;
    const el = (this.el = document.createElement('div'));
    el.className = 'ws';
    el.innerHTML = `<div class="box">
      <h2>Taller <small>T o Esc para cerrar · <a class="tutlink">? tutorial</a></small></h2>
      <div class="wcols">
        <div class="wleft">
          <div class="craftrow"><div class="grid3">${'<div class="cell"></div>'.repeat(9)}</div><div class="arrowR">➜</div><div class="result"></div></div>
          <div class="whint"></div>
          <div class="wbtns"><button class="clear">Vaciar</button></div>
          <h3>Tus materiales <small>(clic para coger)</small></h3><div class="palette"></div>
        </div>
        <div class="wright"><h3>Libro de recetas</h3><div class="book"></div></div>
      </div>
      <div class="tut"><div class="tbox"><h3></h3><p></p><button class="next">Siguiente</button></div></div>
    </div>`;
    root.appendChild(el);
    this.cells = [...el.querySelectorAll('.cell')];
    // Pintar con el ratón (arrastrar), clic derecho borra.
    let painting = 0;
    this.cells.forEach((c, i) => {
      c.addEventListener('mousedown', (e) => { e.preventDefault(); painting = e.button === 2 ? 2 : 1; this.paint(i, painting); });
      c.addEventListener('mouseenter', () => painting && this.paint(i, painting));
      c.addEventListener('contextmenu', (e) => e.preventDefault());
    });
    addEventListener('mouseup', () => { painting = 0; });
    el.querySelector('.result').addEventListener('click', () => this.craft());
    el.querySelector('.clear').addEventListener('click', () => { this.grid.fill(null); this.render(); });
    el.querySelector(".tutlink").addEventListener('click', () => this.tutorial(0));
    el.querySelector('.palette').addEventListener('click', (e) => {
      const t = e.target.closest('[data-id]');
      if (t) { this.hand = this.hand === t.dataset.id ? null : t.dataset.id; this.render(); }
    });
    el.querySelector('.book').addEventListener('click', (e) => {
      const t = e.target.closest('[data-r]');
      if (t) this.fill(SHAPED[+t.dataset.r]);
    });
    el.querySelector('.tut .next').addEventListener('click', () => this.tutorial(this.tutStep + 1));
  }

  toggle(on) {
    this.open = on;
    this.el.classList.toggle('open', on);
    const inp = this.game.input;
    if (on) {
      document.exitPointerLock?.();
      this.render();
      if (!this.game.flags.wsTut) { this.game.flags.wsTut = true; this.tutorial(0); }
    } else {
      this.el.querySelector('.tut').classList.remove('on');
      inp.requestLock();
    }
  }

  // ---------- Tutorial ----------
  tutorial(i) {
    const t = this.el.querySelector('.tut');
    this.el.querySelectorAll('.glow').forEach((x) => x.classList.remove('glow'));
    if (i >= TUT.length) { t.classList.remove('on'); this.tutStep = -1; return; }
    this.tutStep = i;
    const [h, p, sel] = TUT[i];
    t.querySelector('h3').textContent = `${i + 1}/${TUT.length} · ${h}`;
    t.querySelector('p').textContent = p;
    t.querySelector('.next').textContent = i === TUT.length - 1 ? '¡Entendido!' : 'Siguiente';
    t.classList.add('on');
    this.el.querySelector(sel)?.classList.add('glow');
  }

  // ---------- Cuadrícula ----------
  used(id) { return this.grid.filter((g) => g === id).length; }

  paint(i, mode) {
    if (mode === 2 || !this.hand) { this.grid[i] = null; return this.render(); }
    if (this.grid[i] === this.hand) return;
    if (this.used(this.hand) >= this.game.inventory.count(this.hand)) {
      this.flash(`No tienes más ${ITEMS[this.hand].name.toLowerCase()}`);
      return;
    }
    this.grid[i] = this.hand;
    this.render();
  }

  fill(r) {
    this.grid = recipeGrid(r);
    this.render();
    const inv = this.game.inventory, miss = Object.entries(recipeNeeds(r)).filter(([id, n]) => inv.count(id) < n);
    if (miss.length) this.flash('Te falta: ' + miss.map(([id, n]) => `${n - inv.count(id)} ${ITEMS[id].name.toLowerCase()}`).join(', '));
  }

  flash(msg) {
    const h = this.el.querySelector('.whint');
    h.textContent = msg;
    h.classList.remove('bad'); void h.offsetWidth; h.classList.add('bad');
  }

  current() {
    const r = matchGrid(this.grid);
    if (!r) return { r: null };
    const inv = this.game.inventory;
    const lacks = Object.entries(recipeNeeds(r)).some(([id, n]) => inv.count(id) < n);
    const owned = ITEMS[r.out].kind === 'tool' && inv.has(r.out);
    return { r, lacks, owned };
  }

  craft() {
    const { r, lacks, owned } = this.current();
    if (!r) return;
    if (owned) return this.flash('Ya lo tienes');
    if (lacks) return this.flash('Te faltan materiales');
    const inv = this.game.inventory;
    for (const [id, n] of Object.entries(recipeNeeds(r))) inv.remove(id, n);
    inv.add(r.out, r.n ?? 1);
    // Si no queda para otra, se vacían las casillas que ya no se pueden cubrir.
    for (const id of new Set(this.grid)) if (id && inv.count(id) < this.used(id)) this.grid = this.grid.map((g) => (g === id ? null : g));
    const res = this.el.querySelector('.result');
    res.classList.remove('made'); void res.offsetWidth; res.classList.add('made');
    this.flash(`¡${ITEMS[r.out].name}${(r.n ?? 1) > 1 ? ' ×' + r.n : ''}!`);
    this.el.querySelector('.whint').classList.remove('bad');
    if (ITEMS[r.out].kind === 'tool' && !this.game.flags['made_' + r.out]) {
      this.game.flags['made_' + r.out] = true;
      const k = /^(pico|pala|hacha)/.test(r.out) ? 5 : /^(clava|lanza|daga)/.test(r.out) ? 6 : 0;
      if (k) this.game.hud.toast(ITEMS[r.out].name, `Ya está en tu barra: pulsa ${k} para empuñarla${k === 5 ? ' (otra vez 5 cambia de herramienta)' : ''}.`, 4);
    }
    this.render();
  }

  // ---------- Dibujo ----------
  render() {
    if (!this.open) return;
    const inv = this.game.inventory;
    this.cells.forEach((c, i) => {
      const id = this.grid[i];
      c.innerHTML = id ? icon(id) : '';
      c.classList.toggle('miss', !!id && inv.count(id) < this.used(id));
    });
    const { r, lacks, owned } = this.current();
    const res = this.el.querySelector('.result');
    res.innerHTML = r ? `${icon(r.out)}${(r.n ?? 1) > 1 ? `<b>${r.n}</b>` : ''}<em>${ITEMS[r.out].name}</em>` : '<em class="q">?</em>';
    res.classList.toggle('ready', !!r && !lacks && !owned);
    res.classList.toggle('cant', !!r && (lacks || owned));
    const hint = this.el.querySelector('.whint');
    if (!hint.classList.contains('bad')) hint.textContent = r ? (owned ? 'Ya tienes esto.' : lacks ? 'Te faltan materiales para esto.' : 'Clic en el resultado para fabricarlo.') : this.grid.some(Boolean) ? 'Esa forma no es ninguna receta… mira el libro.' : this.hand ? `En la mano: ${ITEMS[this.hand].name}. Clic en las casillas.` : 'Elige un material de abajo.';
    const mats = inv.list().filter((it) => it.kind === 'material' || it.kind === 'herb');
    this.el.querySelector('.palette').innerHTML = mats.length ? mats.map((m) => `<div class="pm ${this.hand === m.id ? 'on' : ''}" data-id="${m.id}" title="${m.name}">${icon(m.id)}<b class="${m.n - this.used(m.id) < 0 ? 'neg' : ''}">${Math.max(0, m.n - this.used(m.id))}</b><i>${m.name}</i></div>`).join('')
      : '<p class="empty">Aún no tienes materiales. Tala árboles (troncos y fibra), coge piedras sueltas con E y pica rocas.</p>';
    this.el.querySelector('.book').innerHTML = SHAPED.map((rc, k) => {
      const g = recipeGrid(rc), have = Object.entries(recipeNeeds(rc)).every(([id, n]) => inv.count(id) >= n);
      const done = ITEMS[rc.out].kind === 'tool' && inv.has(rc.out);
      return `<div class="rb ${have ? 'have' : ''} ${done ? 'done' : ''}" data-r="${k}"><div class="mini">${g.map((id) => `<i>${id ? icon(id) : ''}</i>`).join('')}</div>
        <div class="ro">${icon(rc.out)}<span>${ITEMS[rc.out].name}${(rc.n ?? 1) > 1 ? ' ×' + rc.n : ''}${done ? ' ✓' : ''}<small>${rc.hint ?? ''}</small></span></div></div>`;
    }).join('');
  }
}
