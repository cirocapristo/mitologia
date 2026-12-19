import { ITEMS, RECIPES, ARMOR } from './items.js';
import { REALM_ID, IS_GREEK } from '../realms/realm.js';

// Inventario: recuento de objetos, elaboración de pociones y su uso.
export class Inventory {
  constructor(game) {
    this.game = game;
    this.items = new Map();
    this.equipped = { casco: null, coraza: 'linotorax', grebas: null };
    this.add('salud', 2, true);
    // Se empieza sin armas, a puñetazos: todo se fabrica en el taller.
  }

  // ---------- Equipo ----------

  get defense() {
    return Object.values(this.equipped).reduce((s, id) => s + (id ? ARMOR[id].def : 0), 0);
  }

  hasPerk(p) {
    return Object.values(this.equipped).some((id) => id && ARMOR[id].perk === p);
  }

  // Multiplicador del daño recibido según la armadura (y sus efectos).
  damageFactor(hit, from) {
    const d = this.defense;
    let f = 1 - d / (d + 28);
    if (this.hasPerk('nemea') && hit.amount >= 25) f *= 0.7;
    // Panoplia de Aquiles completa: por la espalda, el talón.
    if (this.hasPerk('achilles') && this.hasPerk('achilles_legs') && hit.dir) {
      const pl = this.game.player;
      const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw);
      if (hit.dir.x * fx + hit.dir.z * fz > 0.5) {
        f *= 2;
        if (!this.game.flags.talon) {
          this.game.flags.talon = true;
          this.game.hud.toast('¡El talón!', 'Tetis lo sujetó por ahí al bañarlo en la Estigia. Paris apuntó bien.', 4.5);
        }
      }
    }
    return f;
  }

  equip(id) {
    const a = ARMOR[id];
    if (!a || !this.count(id)) return false;
    const prev = this.equipped[a.slot];
    this.remove(id, 1);
    if (prev) this.add(prev, 1, true);
    this.equipped[a.slot] = id;
    this.game.player.applyArmor();
    this.game.hud.floatText(this.game.player.pos, `${a.name} · defensa ${this.defense}`);
    return true;
  }

  unequip(slot) {
    const prev = this.equipped[slot];
    if (!prev) return false;
    this.equipped[slot] = null;
    this.add(prev, 1, true);
    this.game.player.applyArmor();
    return true;
  }

  count(id) {
    return this.items.get(id) ?? 0;
  }

  add(id, n = 1, silent = false) {
    this.items.set(id, this.count(id) + n);
    if (!silent) this.game.hud.itemGained(ITEMS[id], n);
    this.game.quests?.onInventoryChanged();
    this.game.onInventoryChanged?.();
  }

  remove(id, n = 1) {
    if (this.count(id) < n) return false;
    const left = this.count(id) - n;
    if (left) this.items.set(id, left); else this.items.delete(id);
    this.game.quests?.onInventoryChanged();
    return true;
  }

  canBrew(recipe) {
    if (recipe.once && this.count(recipe.out)) return false;
    return Object.entries(recipe.needs).every(([id, n]) => this.count(id) >= n);
  }

  brew(recipe) {
    if (!this.canBrew(recipe)) return false;
    for (const [id, n] of Object.entries(recipe.needs)) this.remove(id, n);
    this.add(recipe.out, recipe.n ?? 1);
    return true;
  }

  // Lista ordenada para la interfaz.
  list() {
    const order = { armor: 0, tool: 1, ammo: 2, potion: 3, relic: 4, herb: 5, loot: 6, material: 7 };
    return [...this.items.entries()]
      .map(([id, n]) => ({ id, n, ...ITEMS[id] }))
      .sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name));
  }

  // Las recetas de objetos únicos ya hechos no se vuelven a mostrar.
  get recipes() {
    return RECIPES.filter((r) => !(r.once && this.count(r.out)));
  }

  has(id) { return this.count(id) > 0; }

  // Usar/beber un objeto. Devuelve true si se consumió.
  use(id) {
    const g = this.game, pl = g.player, hud = g.hud;
    if (!this.count(id) || pl.dead) return false;
    switch (id) {
      case 'salud':
        if (pl.hp >= pl.maxHp) return hud.floatText(pl.pos, 'Ya estás sano'), false;
        pl.heal(50); hud.floatText(pl.pos, '+50');
        break;
      case 'vino':
        pl.heal(30); pl.buffs.drunk = 20; hud.floatText(pl.pos, IS_GREEK ? '+30 · ¡Ἐν οἴνῳ ἀλήθεια!' : REALM_ID === 'roman' ? '+30 · In vino veritas' : '+30 · Skál!');
        break;
      case 'nectar':
        pl.stamina = pl.maxStamina; pl.buffs.nectar = 45; hud.floatText(pl.pos, `${ITEMS.nectar.name}: vigor sin fin`);
        break;
      case 'kykeon':
        pl.buffs.strength = 60; hud.floatText(pl.pos, `${ITEMS.kykeon.name}: +40% fuerza`);
        break;
      case 'antidoto':
        if (g.curseT > 0) { g.curseT = 0; hud.toast('Maldición rota', 'Ártemis mira hacia otro lado. Por ahora.', 3.5); }
        pl.heal(20); hud.floatText(pl.pos, IS_GREEK ? '+20 · Moly' : '+20');
        break;
      case 'granada':
        pl.heal(10);
        if (!g.flags.ateGranada) {
          g.flags.ateGranada = true;
          hud.toast('Has comido del Inframundo', 'Ahora una parte de ti tendrá que volver aquí cada año.', 5);
        } else hud.floatText(pl.pos, '+10');
        break;
      case 'ovillo': {
        // Reliquia: no se gasta. Te lleva al altar descubierto más cercano.
        const sp = g.respawnPoint();
        pl.teleport(sp.x, sp.y, sp.z);
        g.cameraRig.snapTo(sp);
        hud.toast('Sigues el hilo', 'Y el hilo te devuelve, como a Teseo.', 2.5);
        return true;
      }
      case 'pico_piedra': case 'pico_bronce': g.hud.toggleInventory(false, g); pl.switchWeapon('pick'); return true;
      case 'clava': case 'martillo': g.hud.toggleInventory(false, g); pl.switchWeapon('club'); return true;
      case 'flecha_obsidiana': case 'flecha_ignea': case 'flecha_hidra': case 'flecha_verbena': case 'flecha_ambar':
        pl.arrowType = id; hud.arrowChanged(id, g); hud.floatText(pl.pos, ITEMS[id].name); return true;
      default:
        if (ARMOR[id]) return this.equip(id);
        return false;
    }
    this.remove(id, 1);
    g.effects.sparks(pl.object3d.position.clone().setY(pl.pos.y + 0.5), ITEMS[id].color ? parseInt(ITEMS[id].color.slice(1), 16) : 0xffffff, 10);
    return true;
  }
}
