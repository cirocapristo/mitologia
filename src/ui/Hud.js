import * as THREE from 'three';
import { REALM, REALM_ID, REALM_ORDER, IS_GREEK } from '../realms/realm.js';
import { WEAPONS, WEAPON_ORDER, WEAPON_GROUPS } from '../combat/weapons.js';

// Interfaz en DOM superpuesta al canvas.
export class Hud {
  constructor(root, camera) {
    this.camera = camera;
    root.innerHTML = `
      <div class="vignette"></div>
      <div class="hitdirs"></div>
      <div class="help">WASD mover · Espacio saltar (x2) · Espacio en el aire: alas · Shift esquivar / correr
Camina contra una pared para escalar · Clic izq. atacar · Clic dcho. bloquear / apuntar
1-6 o rueda: arma (5 y 6 otra vez: cambiar) · R: flecha · E interactuar / coger piedras · Q poción · I zurrón · T taller · B construir
M mapa · F llamar a Pegaso · H ocultar ayuda · Tala árboles y pica rocas para conseguir materiales</div>
      <div class="minimap"><canvas width="560" height="560"></canvas></div>
      <div class="coins"><span class="n">0</span> ⊙<small>ÓBOLOS</small></div>
      <div class="clock"></div>
      <div class="fade"></div>
      <div class="weapons">${WEAPON_ORDER.filter((id) => WEAPONS[id].slot >= 1 && WEAPONS[id].slot <= 4).map((id) => `<div class="slot" data-id="${id}" data-fixed="1"><b>${WEAPONS[id].slot}</b><span class="ic">${WEAPONS[id].icon}</span><span class="nm">${WEAPONS[id].label}</span><i class="dur"><s></s></i></div>`).join('')}${[5, 6].map((k) => `<div class="slot locked" data-group="${k}"><b>${k}</b><span class="ic"></span><span class="nm"></span><i class="dur"><s></s></i></div>`).join('')}<div class="fists">✊ Puños</div></div>
      <div class="map"><div class="frame"><canvas width="1600" height="1600"></canvas>
        <div class="legend">⚡ dioses · Π templo · ⚔ guerreros · ψ harpías · ◉ cíclope · ✧ cierva · ☠ sombras · ⚒ autómatas · ◇ objetivo · <i>M para cerrar</i></div></div></div>
      <div class="boss"><div class="name"></div><div class="bar"><i></i></div></div>
      <div class="hp"><div class="label">VIDA <span class="hpn"></span></div><div class="bar"><i></i></div>
        <div class="bar st"><i></i></div><div class="buffs"></div></div>
      <div class="story"><div class="sh"></div><div class="st"></div><div class="sg"></div></div>
      <div class="quest"><div class="qh"></div><div class="qt"></div><div class="qg"></div><div class="qc"></div></div>
      <div class="prompt"></div>
      <div class="gains"></div>
      <div class="dialog"><div class="box">
        <div class="dg"></div><div class="dn"></div><h2></h2><p class="di"></p><p class="dr"></p><div class="dk">E para aceptar</div>
      </div></div>
      <div class="riddle"><div class="box"><div class="dn">ΠΥΘΙΑ · El oráculo de Delfos</div><h2></h2><div class="opts"></div></div></div>
      <div class="inv"><div class="box">
        <h2>Zurrón <small>I para cerrar · W/S elegir · E usar, preparar o fabricar</small></h2>
        <div class="cols"><div class="left"><h3>Materiales</h3><div class="mats"></div><h3>Equipo <span class="def"></span></h3><div class="equip"></div><h3>Objetos</h3><div class="list"></div></div><div class="side"><div class="detail"></div><h3>Pociones</h3><div class="recipes brew"></div><h3>Fabricar</h3><div class="recipes craft"></div><p class="wsHint">Herramientas, armas y flechas se fabrican en el <b>taller</b>: pulsa <b>T</b>.</p></div></div>
      </div></div>
      <div class="cross"></div>
      <div class="build"><div class="bhint">Rueda / Z: pieza · Clic: colocar · R: girar · X: derribar · B: salir</div><div class="bstat"></div><div class="bslots"></div></div>
      <div class="toast"><div class="t1"></div><div class="t2"></div></div>
      <div class="floats"></div>
      <div class="debug"></div>
      <div class="select"><div class="panel">
        <h1>${REALM.title}</h1><div class="sub">${IS_GREEK ? '' : `Mundo ${REALM_ORDER.indexOf(REALM_ID) + 1} de 3 · ${REALM.name} · `}Elige a tu héroe</div>
        <div class="heroes"></div>
        <div class="hinfo"><h2></h2><div class="ep"></div><p class="ht"></p><div class="hperk"></div></div>
        <div class="row"><span>Túnica</span><div class="sw" data-k="cloth"></div></div>
        <div class="row"><span>Capa</span><div class="sw" data-k="cape"></div></div>
        <div class="play">JUGAR</div>
        <div class="keys">← → elegir · arrastra para girar · Intro para jugar</div>
      </div></div>
      <div class="start"><div>
        <h1>${REALM.title}</h1>
        <p>${REALM.tagline ?? 'Una isla del Egeo, olvidada por los dioses… o casi.'}</p>
        <div class="go">HAZ CLIC PARA JUGAR</div>
      </div></div>`;
    const q = (s) => root.querySelector(s);
    this.el = {
      hp: q('.hp .bar i'), coins: q('.coins .n'), boss: q('.boss'), bossName: q('.boss .name'), bossBar: q('.boss .bar i'),
      cross: q('.cross'), toast: q('.toast'), t1: q('.toast .t1'), t2: q('.toast .t2'), floats: q('.floats'),
      debug: q('.debug'), start: q('.start'), vignette: q('.vignette'), help: q('.help'),
      mini: q('.minimap canvas'), map: q('.map'), mapCanvas: q('.map canvas'), weapons: q('.weapons'),
      hpn: q('.hpn'), st: q('.bar.st i'), stBar: q('.bar.st'), buffs: q('.buffs'),
      quest: q('.quest'), prompt: q('.prompt'), gains: q('.gains'),
      dialog: q('.dialog'), riddle: q('.riddle'), inv: q('.inv'), root,
    };
    this.dialogOpen = false;
    this.invOpen = false;
    this.invSel = 0;
    this.weaponChanged('fist');
    this.floats = [];
    this.toastTimer = 0;
    this.v = new THREE.Vector3();
  }

  // Selección de personaje. onChange(hero, colors) al cambiar; onPlay() al confirmar.
  openSelect(heroes, colors, state, onChange, onPlay) {
    const el = this.el.root.querySelector('.select'), list = el.querySelector('.heroes');
    this.selectOpen = true;
    this.selectDrag = 0;
    el.style.display = 'block';
    this.el.root.classList.add('selecting');
    const hex = (c) => '#' + c.toString(16).padStart(6, '0');
    const refresh = () => {
      const h = heroes[state.i];
      list.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === state.i));
      el.querySelector('h2').textContent = h.name;
      el.querySelector('.ep').textContent = h.epithet;
      el.querySelector('.ht').textContent = h.text;
      el.querySelector('.hperk').textContent = h.perkText;
      for (const sw of el.querySelectorAll('.sw')) {
        const k = sw.dataset.k;
        sw.innerHTML = '';
        colors.forEach((c) => {
          const b = document.createElement('button');
          b.style.background = hex(c ?? h.look[k]);
          b.title = c == null ? 'Original' : '';
          b.classList.toggle('on', (state[k] ?? null) === c);
          if (c == null) b.textContent = '·';
          b.onclick = () => { state[k] = c; refresh(); onChange(); };
          sw.appendChild(b);
        });
      }
    };
    list.innerHTML = '';
    heroes.forEach((h, i) => {
      const b = document.createElement('button');
      b.innerHTML = `${h.name}<small>${h.epithet}</small>`;
      b.onclick = () => { state.i = i; state.cloth = state.cape = null; refresh(); onChange(); };
      list.appendChild(b);
    });
    const play = () => {
      if (!this.selectOpen) return;
      this.selectOpen = false;
      el.style.display = 'none';
      this.el.root.classList.remove('selecting');
      window.removeEventListener('keydown', key);
      onPlay();
    };
    const key = (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, KeyD: 1, ArrowLeft: -1, ArrowUp: -1, KeyA: -1 }[e.code];
      if (d) {
        state.i = (state.i + d + heroes.length) % heroes.length;
        state.cloth = state.cape = null;
        refresh();
        onChange();
      } else if (e.code === 'Enter' || e.code === 'Space') play();
    };
    window.addEventListener('keydown', key);
    el.querySelector('.play').onclick = play;
    let dragX = null;
    el.onpointerdown = (e) => { if (e.target === el) dragX = e.clientX; };
    window.addEventListener('pointerup', () => (dragX = null));
    el.onpointermove = (e) => {
      if (dragX == null) return;
      this.selectDrag += (e.clientX - dragX) * 0.01;
      dragX = e.clientX;
    };
    refresh();
  }

  onStart(cb) {
    this.el.start.addEventListener('click', () => this.ready && cb());
  }

  showStart(show, text) {
    this.el.start.style.display = show ? 'grid' : 'none';
    if (text) this.el.start.querySelector('.go').textContent = text;
    if (text && !text.startsWith('CARGANDO')) this.ready = true;
  }

  setClock(html) { (this._clockEl ??= this.el.root.querySelector('.clock')).innerHTML = html; }
  fade(on) { this.el.root.querySelector('.fade').classList.toggle('on', on); }

  toast(title, sub = '', seconds = 4) {
    this.el.t1.textContent = title;
    this.el.t2.textContent = sub;
    this.el.toast.classList.add('show');
    this.toastTimer = seconds;
  }

  // Iconos renderizados de las armas (sustituyen a los símbolos de texto).
  setWeaponIcons(icons) {
    this.wIcons = { ...this.wIcons, ...icons };
    for (const el of this.el.weapons.children) {
      const url = this.wIcons[el.dataset.id];
      if (url) el.querySelector('.ic').innerHTML = `<img src="${url}" alt="">`;
    }
  }

  // Las armas fabricadas no salen en la barra hasta que las tienes.
  refreshWeapons(game) {
    const pl = game.player;
    if (!pl) return;
    // Casillas 1-4: tachadas si el arma se ha roto (hay que volver a fabricarla).
    // («ROTA» solo si alguna vez la tuviste; si no, casilla apagada «por fabricar»).
    pl.hadWeapon ??= new Set();
    for (const el of this.el.weapons.querySelectorAll('[data-fixed]')) {
      const id = el.dataset.id, own = pl.owns(id);
      if (own) pl.hadWeapon.add(id);
      el.classList.toggle('broken', !own && pl.hadWeapon.has(id));
      el.classList.toggle('locked', !own && !pl.hadWeapon.has(id));
    }
    this.el.weapons.querySelector('.fists')?.classList.toggle('on', pl.weapon === 'fist');
    this.refreshDurability(game);
    for (const el of this.el.weapons.querySelectorAll('[data-group]')) {
      // Casillas 5 y 6: muestran la herramienta/arma de su grupo en uso (o la última).
      const k = +el.dataset.group, own = WEAPON_GROUPS[k].filter((id) => pl.owns(id));
      el.classList.toggle('locked', !own.length);
      if (!own.length) continue;
      const id = own.includes(pl.weapon) ? pl.weapon : own.includes(pl.groupSel?.[k]) ? pl.groupSel[k] : own[0];
      const tier = pl.toolTier?.(id), key = id + ':' + tier;
      if (el.dataset.key !== key) {
        el.dataset.id = id;
        el.dataset.key = key;
        const url = this.wIcons?.[tier === 2 ? id + '2' : id];
        el.querySelector('.ic').innerHTML = url ? `<img src="${url}" alt="">` : WEAPONS[id].icon;
        el.querySelector('.nm').textContent = WEAPONS[id].label + (own.length > 1 ? ' ⟳' : '');
      }
      el.classList.toggle('on', pl.weapon === id);
    }
    const bow = this.el.weapons.querySelector('[data-id="bow"]');
    if (bow && game.player) this.arrowChanged(game.player.arrowType ?? 'flecha', game);
  }

  arrowChanged(type, game) {
    const bow = this.el.weapons.querySelector('[data-id="bow"]');
    if (!bow) return;
    let tag = bow.querySelector('.arrow');
    if (!tag) { tag = document.createElement('i'); tag.className = 'arrow'; bow.appendChild(tag); }
    const it = game.ITEMS[type];
    tag.style.display = type === 'flecha' ? 'none' : 'flex';
    if (it && type !== 'flecha') tag.innerHTML = `${it.img ? `<img src="${it.img}">` : ''}<span>${game.inventory.count(type)}</span>`;
  }

  // ---------- Construcción ----------
  showBuild(on, b) {
    const el = this.el.root.querySelector('.build');
    el.classList.toggle('open', on);
    this.el.root.querySelector('.weapons').style.visibility = on ? 'hidden' : '';
    if (!on) return;
    const inv = b.game.inventory, ITEMS = b.game.ITEMS;
    el.querySelector('.bslots').innerHTML = b.order.map((t, i) => {
      const d = b.defs[t];
      const cost = Object.entries(d.cost).map(([id, n]) => `<span class="${inv.count(id) >= n ? 'ok' : 'no'}">${n} ${ITEMS[id].name.split(' ')[0].toLowerCase()}</span>`).join(' ');
      return `<div class="bs ${i === b.sel ? 'on' : ''} ${b.canAfford(t) ? '' : 'cant'}">${b.icons?.[t] ? `<img src="${b.icons[t]}">` : ''}<em>${d.name}</em><small>${cost}</small></div>`;
    }).join('');
  }

  buildStatus(t, aimPiece) {
    const s = t.ok ? (aimPiece ? 'Clic: colocar · X: derribar lo que miras' : 'Clic: colocar') : t.why + (aimPiece ? ' · X: derribar lo que miras' : '');
    if (s === this._bstat) return;
    this._bstat = s;
    this.el.root.querySelector('.bstat').textContent = s;
  }

  // Barra de desgaste bajo cada arma (verde → ámbar → rojo).
  refreshDurability(game) {
    const pl = game.player;
    if (!pl?.heldItem) return;
    for (const el of this.el.weapons.querySelectorAll('.slot')) {
      const id = el.dataset.id, bar = el.querySelector('.dur');
      const f = id && !el.classList.contains('locked') && !el.classList.contains('broken') ? pl.durFrac(pl.heldItem(id)) : null;
      if (!bar) continue;
      bar.style.display = f === null ? 'none' : '';
      if (f !== null) {
        const s = bar.firstChild;
        s.style.width = `${Math.round(f * 100)}%`;
        s.style.background = f > 0.5 ? '#8fc060' : f > 0.2 ? '#e0a830' : '#e04a30';
      }
    }
  }

  weaponChanged(id) {
    for (const el of this.el.weapons.children) el.classList.toggle('on', el.dataset.id === id);
    if (this._game) this.refreshWeapons(this._game);
    this.el.weapons.classList.add('flash');
    clearTimeout(this.wpTimer);
    this.wpTimer = setTimeout(() => this.el.weapons.classList.remove('flash'), 1200);
  }

  staminaFlash() {
    this.el.stBar.classList.add('empty');
    clearTimeout(this.stTimer);
    this.stTimer = setTimeout(() => this.el.stBar.classList.remove('empty'), 900);
  }

  prompt(text) {
    if (this._prompt === text) return;
    this._prompt = text;
    this.el.prompt.innerHTML = text ? `<b>E</b> ${text}` : '';
    this.el.prompt.style.display = text ? 'block' : 'none';
  }

  // Si llega más de lo mismo seguido (troncos, piedras…), se suma a la misma línea.
  itemGained(item, n) {
    this._gains ??= new Map();
    const prev = this._gains.get(item.name);
    if (prev && prev.el.isConnected && !prev.el.classList.contains('out')) {
      prev.n += n;
      prev.el.querySelector('b').textContent = '+' + prev.n;
      clearTimeout(prev.t1); clearTimeout(prev.t2);
      prev.el.classList.remove('bump'); void prev.el.offsetWidth; prev.el.classList.add('bump');
    } else {
      const el = document.createElement('div');
      el.className = 'gain';
      const ic = item.img ? `<img src="${item.img}" alt="">` : `<span style="color:${item.color}">${item.icon}</span>`;
      el.innerHTML = `${ic} ${item.name} <b>+${n}</b>`;
      this.el.gains.appendChild(el);
      this._gains.set(item.name, { el, n });
    }
    const g = this._gains.get(item.name);
    g.t1 = setTimeout(() => g.el.classList.add('out'), 2200);
    g.t2 = setTimeout(() => g.el.remove(), 2800);
  }

  // Historia principal: capítulo y objetivo.
  storyTracker(ch, goal) {
    const e = this.el.root.querySelector('.story');
    const key = ch.n + ch.title + goal;
    if (key === this._storyKey) return;
    this._storyKey = key;
    e.querySelector('.sh').textContent = `${REALM.title} · ${ch.n}`;
    e.querySelector('.st').textContent = ch.title;
    e.querySelector('.sg').textContent = goal;
  }

  questTracker(q, done, total, sideDone = 0, sideTotal = 0) {
    const e = this.el.quest;
    e.style.display = q || done ? 'block' : 'none';
    e.querySelector('.qh').textContent = q ? q.god.toUpperCase() : '';
    e.querySelector('.qt').textContent = q ? q.title : '';
    e.querySelector('.qg').textContent = q ? q.goal : '';
    e.querySelector('.qg').style.display = q ? '' : 'none';
    e.querySelector('.qg').classList.toggle('ready', !!q?.ready);
    e.querySelector('.qc').textContent = `Favores divinos: ${done}/${total} · Encargos: ${sideDone}/${sideTotal}`;
  }

  dialog(god, greek, title, intro, reward, prefix = 'Recompensa: ') {
    const d = this.el.dialog;
    d.querySelector('.dg').textContent = greek;
    d.querySelector('.dn').textContent = god;
    d.querySelector('h2').textContent = title;
    d.querySelector('.di').textContent = `«${intro}»`;
    d.querySelector('.dr').textContent = prefix + reward;
    d.classList.add('open');
    this.dialogOpen = true;
  }

  closeDialog() {
    this.el.dialog.classList.remove('open');
    this.dialogOpen = false;
  }

  riddle(q) {
    const r = this.el.riddle;
    r.classList.toggle('open', !!q);
    if (!q) return;
    r.querySelector('.dn').textContent = q.header ?? 'ΠΥΘΙΑ · El oráculo de Delfos';
    r.querySelector('h2').textContent = q.question;
    r.querySelector('.opts').innerHTML = q.options.map((o, i) => `<div><b>${i + 1}</b> ${o}</div>`).join('');
  }

  // ---------- Inventario ----------

  toggleInventory(open, game) {
    this.invOpen = open;
    this.el.inv.classList.toggle('open', open);
    if (open) this.renderInventory(game);
  }

  inventoryInput(game) {
    const inp = game.input, inv = game.inventory;
    const entries = this.invEntries(game);
    if (inp.wasPressed('back')) this.invSel = Math.min(entries.length - 1, this.invSel + 1);
    if (inp.wasPressed('forward')) this.invSel = Math.max(0, this.invSel - 1);
    if (inp.wasPressed('interact') || inp.wasPressed('jump')) {
      const e = entries[this.invSel];
      if (e?.eqSlot) inv.unequip(e.eqSlot);
      else if (e?.recipe) {
        if (inv.brew(e.recipe)) game.effects.sparks(game.player.object3d.position.clone().setY(game.player.pos.y + 1), 0xffd36a, 12);
      } else if (e) inv.use(e.id);
    }
    if (inp.pressed.size) {
      this.renderInventory(game);
      this.el.inv.querySelector('.list .sel')?.scrollIntoView({ block: 'nearest' });
    }
  }

  invEntries(game) {
    const inv = game.inventory;
    return [
      ...['casco', 'coraza', 'grebas'].map((eqSlot) => ({ eqSlot, id: inv.equipped[eqSlot] })),
      ...inv.list().filter((it) => it.kind !== 'material').map((it) => ({ ...it })),
      ...inv.recipes.map((r) => ({ recipe: r, id: r.out })),
    ];
  }

  renderInventory(game) {
    const inv = game.inventory;
    const entries = this.invEntries(game);
    this.invSel = Math.min(this.invSel, entries.length - 1);
    const ITEMS = game.ITEMS;
    const SLOT = { casco: ['◓', 'Cabeza'], coraza: ['▣', 'Torso'], grebas: ['‖', 'Piernas'] };
    this.el.inv.querySelector('.def').textContent = `· defensa ${inv.defense}`;
    this.el.inv.querySelector('.equip').innerHTML = entries.slice(0, 3).map((e, i) => {
      const a = e.id && ITEMS[e.id];
      return `<div class="it eqslot ${i === this.invSel ? 'sel' : ''} ${a ? '' : 'emptyslot'}"><span class="ic" style="color:${a ? a.color : '#6a5a40'}">${SLOT[e.eqSlot][0]}</span>
        <span class="nm">${a ? a.name : '— nada —'}<small>${SLOT[e.eqSlot][1]}${a ? ' · def ' + a.def + (a.perkText ? ' · ' + a.perkText : '') : ''}</small></span></div>`;
    }).join('');
    const items = entries.filter((e) => !e.recipe && !e.eqSlot);
    // Materiales: cuadrícula de iconos con su cantidad (para fabricar y construir).
    const mats = inv.list().filter((it) => it.kind === 'material');
    this.el.inv.querySelector('.mats').innerHTML = mats.length ? mats.map((m) => `<div class="mt" title="${m.name}">${m.img ? `<img src="${m.img}" alt="">` : `<span style="color:${m.color}">${m.icon}</span>`}<b>${m.n}</b><i>${m.name}</i></div>`).join('')
      : '<p class="empty">Tala árboles, pica rocas y coge piedras sueltas (E).</p>';
    this.el.inv.querySelector('.list').innerHTML = items.length ? items.map((it, j) => {
      const i = 3 + j;
      const a = it.kind === 'armor' ? ITEMS[it.id] : null;
      const cur = a && inv.equipped[a.slot] ? ITEMS[inv.equipped[a.slot]].def : 0;
      const diff = a ? a.def - cur : 0;
      return `<div class="it ${i === this.invSel ? 'sel' : ''} ${it.kind}">${it.img ? `<span class="ic"><img src="${it.img}" alt=""></span>` : `<span class="ic" style="color:${it.color}">${it.icon}</span>`}
      <span class="nm">${it.name}${a ? `<small>def ${a.def} <span class="${diff > 0 ? 'ok' : diff < 0 ? 'no' : ''}">(${diff >= 0 ? '+' : ''}${diff})</span></small>` : ''}</span><span class="n">×${it.n}</span></div>`;
    }).join('') : '<p class="empty">Vacío. Tala árboles, coge piedras (E) y busca hierbas que brillan.</p>';
    const ic = (d) => d.img ? `<span class="ic"><img src="${d.img}" alt=""></span>` : `<span class="ic" style="color:${d.color}">${d.icon}</span>`;
    const rows = inv.recipes.map((r, j) => {
      const i = 3 + items.length + j, def = ITEMS[r.out];
      const needs = Object.entries(r.needs).map(([id, n]) => `<span class="${inv.count(id) >= n ? 'ok' : 'no'}">${n} ${ITEMS[id].name}</span>`).join(' + ');
      return [r.craft, `<div class="it rc ${i === this.invSel ? 'sel' : ''} ${inv.canBrew(r) ? '' : 'cant'}">${ic(def)}
        <span class="nm">${def.name}${r.n > 1 ? ` ×${r.n}` : ''}<small>${needs}</small></span></div>`];
    });
    this.el.inv.querySelector('.recipes.brew').innerHTML = rows.filter((r) => !r[0]).map((r) => r[1]).join('');
    this.el.inv.querySelector('.recipes.craft').innerHTML = rows.filter((r) => r[0]).map((r) => r[1]).join('');
    const sel = entries[this.invSel];
    const def = sel && ITEMS[sel.id];
    const armorInfo = def?.kind === 'armor' ? `<p class="stats">Defensa ${def.def}${def.perkText ? ` · <b>${def.perkText}</b>` : ''}</p>` : '';
    this.el.inv.querySelector('.detail').innerHTML = def ? `<h3 style="color:${def.color}">${def.icon} ${def.name}</h3>${armorInfo}<p>${def.desc}</p>
      <small>${sel.eqSlot ? 'E: quitártela' : def.kind === 'armor' ? 'E: ponértela' : sel.recipe ? (inv.canBrew(sel.recipe) ? (sel.recipe.craft ? 'E: fabricar' : 'E: preparar') : 'Faltan materiales') : def.kind === 'tool' ? (sel.id.startsWith('pico') ? 'E: empuñar (5)' : sel.id === 'clava' ? 'E: empuñar (6)' : 'Mejora permanente') : def.kind === 'ammo' ? 'E: preparar en el arco (o R con el arco)' : def.kind === 'material' ? 'Material: para fabricar (aquí) y construir (B)' : def.kind === 'potion' || sel.id === 'granada' ? 'E: beber / comer' : sel.id === 'ovillo' ? 'E: usar' : ''}</small>` : '';
  }

  showMap(open) {
    this.el.map.classList.toggle('open', open);
  }

  // Marca roja en el borde de la pantalla hacia donde vino el golpe.
  hitDir(angle) {
    const box = this.el.root.querySelector('.hitdirs'), d = document.createElement('i');
    d.style.transform = `translate(-50%, -50%) rotate(${angle}rad) translateY(-34vh)`;
    box.appendChild(d);
    setTimeout(() => d.remove(), 1100);
  }

  hurtFlash() {
    const v = this.el.vignette;
    v.classList.add('hurt');
    requestAnimationFrame(() => requestAnimationFrame(() => v.classList.remove('hurt')));
  }

  damageNumber(pos, amount, crit, onHero) {
    if (onHero) this.hurtFlash();
    this.#float(pos, String(amount), crit ? 'crit' : onHero ? 'hurt' : '');
  }

  floatText(pos, text) {
    this.#float({ x: pos.x, y: pos.y + 1.6, z: pos.z }, text, 'text');
  }

  #float(pos, text, cls) {
    const el = document.createElement('div');
    el.className = 'float ' + cls;
    el.textContent = text;
    this.el.floats.appendChild(el);
    this.floats.push({ el, pos: new THREE.Vector3(pos.x + (Math.random() - 0.5) * 0.4, pos.y, pos.z), t: 0 });
  }

  update(dt, game) {
    // Poca vida: los bordes laten en rojo y suena el corazón.
    const pl = game.player, low = pl && !pl.dead && pl.hp / pl.maxHp < 0.3;
    this.el.vignette.classList.toggle('low', !!low);
    if (low) {
      this._beat = (this._beat ?? 0) - dt;
      if (this._beat <= 0) { this._beat = pl.hp / pl.maxHp < 0.15 ? 0.6 : 0.85; game.ambience?.blip?.('heart'); }
    }
    const p = game.player;
    this.el.hp.style.width = `${(p.hp / p.maxHp) * 100}%`;
    this.el.hpn.textContent = `${Math.ceil(p.hp)}/${p.maxHp}`;
    this.el.st.style.width = `${(p.stamina / p.maxStamina) * 100}%`;
    this.el.stBar.style.width = `${150 + p.maxStamina}px`;
    this.el.stBar.classList.toggle('full', p.stamina >= p.maxStamina && !p.climbing && !p.gliding);
    this.el.stBar.classList.toggle('inf', p.buffs.nectar > 0);
    const b = [];
    if (p.buffs.strength > 0) b.push(`<span title="Kykeón">⚔ ${Math.ceil(p.buffs.strength)}</span>`);
    if (p.buffs.nectar > 0) b.push(`<span title="Néctar">✦ ${Math.ceil(p.buffs.nectar)}</span>`);
    if (p.buffs.drunk > 0) b.push(`<span title="Vino">🍷 ${Math.ceil(p.buffs.drunk)}</span>`);
    if (game.curseT > 0) b.push(`<span class="bad" title="Maldición de Ártemis">☾ ${Math.ceil(game.curseT)}</span>`);
    const bh = b.join('');
    if (bh !== this._buffs) { this._buffs = bh; this.el.buffs.innerHTML = bh; }
    this.el.coins.textContent = game.obols;
    this.el.cross.style.display = p.aiming ? 'block' : 'none';

    if (game.map) {
      if (game.mapOpen) game.map.drawFull();
      else game.map.drawMini();
    }

    const boss = game.activeBoss;
    this.el.boss.style.display = boss ? 'block' : 'none';
    if (boss) {
      this.el.bossName.textContent = boss.name.toUpperCase();
      this.el.bossBar.style.width = `${(boss.hp / boss.maxHp) * 100}%`;
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.el.toast.classList.remove('show');
    }

    const w = innerWidth, h = innerHeight;
    this.floats = this.floats.filter((f) => {
      f.t += dt;
      f.pos.y += dt * 1.2;
      this.v.copy(f.pos).project(this.camera);
      const visible = this.v.z < 1;
      f.el.style.left = `${(this.v.x * 0.5 + 0.5) * w}px`;
      f.el.style.top = `${(-this.v.y * 0.5 + 0.5) * h}px`;
      f.el.style.opacity = visible ? String(Math.min(1, 2.2 - f.t * 2)) : '0';
      if (f.t > 1.1) { f.el.remove(); return false; }
      return true;
    });
  }

  setDebug(text) {
    this.el.debug.textContent = text;
  }
}
