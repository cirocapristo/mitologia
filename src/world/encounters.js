import { Spartos } from '../actors/Spartos.js';
import { Harpy } from '../actors/Harpy.js';
import { Cyclops } from '../actors/Cyclops.js';
import { Sheep } from '../actors/Sheep.js';
import { Hind } from '../actors/Hind.js';
import { Minotaur } from '../actors/Minotaur.js';
import { Boar } from '../actors/Boar.js';
import { Wolf } from '../actors/Wolf.js';
import { Centaur } from '../actors/Centaur.js';
import { adorn } from '../actors/regionGear.js';
import { regionAt, REGION_BY_ID, K } from './regions.js';
import { rng } from './noise.js';
import { CONFIG } from '../config.js';
import { REALM_ID } from '../realms/realm.js';

// Zonas del mapa. Al entrar por primera vez se anuncian y despiertan sus
// criaturas. Cuando se limpian y el héroe se aleja, se rearman.
export const ZONES = [
  {
    id: 'ares', name: 'Campo de Ares', sub: 'La tierra aún guarda dientes de dragón',
    at: ['ares', 20, 30], trigger: 26,
    spawn: (g, z) => [new Spartos(g, z.x, z.z, { emerge: true })],
  },
  {
    id: 'strofades', name: 'Estrófades', sub: 'Aquí anidan las raptoras',
    at: ['zeus', -150, 90], trigger: 40,
    spawn: (g, z) => [new Harpy(g, z.x, z.z)],
  },
  {
    id: 'polifemo', name: 'Cueva de Polifemo', sub: 'Huele a oveja y a queso',
    at: ['poseidon', 0, 0], trigger: 45,
    setup: (g, z) => ring(7, 9, z).map(([x, zz]) => new Sheep(g, x, zz)),
    spawn: (g, z) => [new Cyclops(g, z.x + 6, z.z - 6)],
  },
  {
    id: 'cerinea', name: 'Claro de la cierva', sub: 'Cuernos de oro, pezuñas de bronce',
    at: ['artemis', -30, 20], trigger: 30,
    setup: (g, z) => [new Hind(g, z.x, z.z)],
    spawn: () => [],
  },
  {
    id: 'aqueronte', name: 'Puertas del Hades', sub: 'Las sombras no tienen prisa, pero tampoco olvidan',
    spot: 'hadesGate', trigger: 30,
    spawn: (g, z) => [new Spartos(g, z.x, z.z, { emerge: true, variant: 'shade' })],
  },
  {
    id: 'fragua', name: 'Fragua de Hefesto', sub: 'Talos fue el primero. No el último',
    spot: 'anvil', trigger: 28,
    spawn: (g, z) => [new Spartos(g, z.x, z.z, { emerge: false, variant: 'automaton' })],
  },
  {
    id: 'hermai', name: 'Cruce de caminos', sub: 'Las harpías también saben leer las hermas',
    at: ['hermes', 40, -30], trigger: 35,
    spawn: (g, z) => [new Harpy(g, z.x, z.z)],
  },
];

// Campamentos de monstruos por región: { región: [[tipo, cuántos], ...] }.
// Solo existen cerca del héroe; si se limpian, rebrotan al rato (y lejos de ti).
const CAMPS = {
  zeus: [['harpy', 2], ['wolves', 3], ['centaur', 1]],
  demeter: [['wolves', 3], ['bandit', 4], ['centaur', 1]],
  poseidon: [['harpy', 2], ['bandit', 4], ['spartos', 2]],
  aphrodite: [['wolves', 2], ['bandit', 3], ['centaur', 2]],
  artemis: [['wolves', 5], ['centaur', 3]],
  hades: [['shade', 6], ['wolves', 1]],
  athena: [['spartos', 3], ['bandit', 3]],
  apollo: [['harpy', 2], ['wolves', 2], ['centaur', 2]],
  hermes: [['harpy', 1], ['bandit', 5], ['wolves', 2]],
  hephaestus: [['automaton', 5]],
  ares: [['spartos', 6], ['bandit', 2], ['wolves', 1]],
  dionysus: [['centaur', 4], ['bandit', 2]],
  hera: [['harpy', 1], ['wolves', 2], ['centaur', 2]],
};
const CAMP_NEAR = 115, CAMP_FAR = 230, CAMP_RESPAWN = 240;

// ---------- Roma y el Norte: sus propias criaturas ----------
const ZONES_REALM = {
  roman: [
    { id: 'tarpeya', name: 'Roca Tarpeya', sub: 'De aquí despeñaban a los traidores. Algunos no se fueron del todo', at: ['zeus', -150, 90], trigger: 40,
      spawn: (g, z) => [new Spartos(g, z.x, z.z, { emerge: true, variant: 'shade' })] },
    { id: 'caco', name: 'Cueva de Caco', sub: 'Huellas de bueyes que entran… caminando hacia atrás', at: ['hephaestus', -70, 110], trigger: 40,
      spawn: (g, z) => [new Cyclops(g, z.x + 6, z.z - 6)] },
    { id: 'averno', name: 'Boca del Averno', sub: '«Facilis descensus Averno»: bajar es fácil. Lo difícil es volver', spot: 'hadesGate', trigger: 30,
      spawn: (g, z) => [new Spartos(g, z.x, z.z, { emerge: true, variant: 'shade' })] },
    { id: 'fragua', name: 'Fragua de Vulcano', sub: 'Aquí se forjaron las armas de Eneas', spot: 'anvil', trigger: 28,
      spawn: (g, z) => [new Spartos(g, z.x, z.z, { emerge: false, variant: 'automaton' })] },
    { id: 'celeno', name: 'Nido de Celeno', sub: 'La harpía que maldijo a Eneas: «comeréis hasta las mesas»', at: ['poseidon', 40, -30], trigger: 38,
      spawn: (g, z) => [new Harpy(g, z.x, z.z)] },
    { id: 'nemi', name: 'Espejo de Diana', sub: 'El lago de Nemi, quieto como un espejo', at: ['artemis', -30, 20], trigger: 30,
      setup: (g, z) => [new Hind(g, z.x, z.z)], spawn: () => [] },
  ],
  norse: [
    { id: 'haugr', name: 'Túmulo del rey', sub: 'Los draugar guardan su oro aunque lleven siglos muertos', at: ['ares', 20, 30], trigger: 28,
      spawn: (g, z) => [new Spartos(g, z.x, z.z, { emerge: true, variant: 'draugr' })] },
    { id: 'trol', name: 'Cueva del trol', sub: 'Huele a oveja y a piedra mojada. Si sale el sol, mejor', at: ['zeus', -150, 90], trigger: 45,
      setup: (g, z) => ring(6, 9, z).map(([x, zz]) => new Sheep(g, x, zz)),
      spawn: (g, z) => [new Cyclops(g, z.x + 6, z.z - 6)] },
    { id: 'helgrind', name: 'Helgrind', sub: 'La verja de Hel. Módgudr guarda el puente y pregunta tu nombre', spot: 'hadesGate', trigger: 30,
      spawn: (g, z) => [new Spartos(g, z.x, z.z, { emerge: true, variant: 'shade' })] },
    { id: 'muspel', name: 'Brasas de Muspel', sub: 'Aquí espera Surtr con su espada de fuego', spot: 'anvil', trigger: 28,
      spawn: (g, z) => [new Spartos(g, z.x, z.z, { emerge: false, variant: 'ember' })] },
    { id: 'eikthyrnir', name: 'Claro de Eikþyrnir', sub: 'De sus cuernos gotea el agua de todos los ríos', at: ['artemis', -30, 20], trigger: 30,
      setup: (g, z) => [new Hind(g, z.x, z.z)], spawn: () => [] },
    { id: 'vargr', name: 'Bosque de los lobos', sub: 'Los hijos de Fenrir no esperan al Ragnarök', at: ['hermes', 40, -30], trigger: 35,
      spawn: (g, z) => { const pack = []; return ring(2, 6, z).map(([x, zz], i) => new Wolf(g, x, zz, pack, { alpha: i === 0 })); } },
  ],
};
const CAMPS_REALM = {
  roman: {
    zeus: [['bandit', 3], ['wolves', 3]], demeter: [['wolves', 3], ['bandit', 4]], poseidon: [['harpy', 2], ['bandit', 4]],
    aphrodite: [['wolves', 2], ['bandit', 3]], artemis: [['wolves', 5], ['bandit', 2]], hades: [['shade', 6], ['wolves', 1]],
    athena: [['spartos', 3], ['bandit', 3]], apollo: [['bandit', 3], ['wolves', 2]], hermes: [['bandit', 5], ['wolves', 2]],
    hephaestus: [['automaton', 5]], ares: [['spartos', 5], ['bandit', 3]], dionysus: [['bandit', 4], ['wolves', 2]], hera: [['wolves', 2], ['bandit', 2]],
  },
  norse: {
    zeus: [['draugr', 3], ['wolves', 3]], demeter: [['wolves', 3], ['bandit', 4]], poseidon: [['draugr', 3], ['bandit', 3]],
    aphrodite: [['wolves', 3], ['bandit', 2]], artemis: [['wolves', 6]], hades: [['shade', 5], ['draugr', 2]],
    athena: [['draugr', 3], ['bandit', 3]], apollo: [['wolves', 2], ['draugr', 2]], hermes: [['bandit', 4], ['wolves', 3]],
    hephaestus: [['ember', 5]], ares: [['draugr', 5], ['bandit', 2]], dionysus: [['bandit', 3], ['wolves', 2]], hera: [['wolves', 3], ['draugr', 2]],
  },
};

function spawnCamp(g, c) {
  const n = c.n, out = [];
  if (c.kind === 'wolves') {
    const pack = [];
    ring(n, 6, c).forEach(([x, z], i) => out.push(new Wolf(g, x, z, pack, { alpha: i === 0 && c.alpha })));
  } else if (c.kind === 'centaur') {
    for (const [x, z] of ring(n, 12, c)) out.push(new Centaur(g, x, z));
  } else if (c.kind === 'harpy') {
    for (const [x, z] of ring(n, 12, c)) out.push(new Harpy(g, x, z));
  } else {
    for (const [x, z] of ring(n, 10, c)) out.push(new Spartos(g, x, z, { emerge: false, variant: c.kind }));
  }
  const rid = regionAt(c.x, c.z).region.id;
  for (const a of out) { a.snapshot(); adorn(a, rid); }
  return out;
}

function ring(n, radius, c) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [c.x + Math.cos(a) * radius, c.z + Math.sin(a) * radius];
  });
}

export class Encounters {
  constructor(game) {
    this.game = game;
    this.zones = (ZONES_REALM[REALM_ID] ?? ZONES).map((z) => {
      let x, zz;
      const spot = z.spot && game.props.spots[z.spot];
      if (spot) { x = spot.x + 6; zz = spot.z + 6; } else {
        const c = REGION_BY_ID[z.at[0]].center;
        x = c[0] + z.at[1]; zz = c[1] + z.at[2];
      }
      const p = landPoint(game.terrain, x, zz);
      return { ...z, x: p.x, z: p.z, visited: false, alive: [], armed: true };
    });
    for (const z of this.zones) z.setup?.(game, z);

    // Campamentos repartidos por todas las regiones.
    const rand = rng(77);
    this.camps = [];
    const avoid = [CONFIG.world.spawn, ...game.props.altars, ...(game.npcs?.list ?? [])];
    for (const [rid, list] of Object.entries(CAMPS_REALM[REALM_ID] ?? CAMPS)) {
      const c = REGION_BY_ID[rid].center;
      for (const [kind, count] of list) {
        let placed = 0;
        for (let i = 0; i < 400 && placed < Math.floor(count * K * 0.3); i++) { // pocos enemigos
          const p = game.props.findSpot(rand, 0.85, 4, 3, c, 170 * K);
          if (!p || regionAt(p.x, p.z).region.id !== rid) continue;
          if (avoid.some((o, k) => Math.hypot(p.x - o.x, p.z - o.z) < (k === 0 ? 90 : 35))) continue;
          if (this.camps.some((o) => Math.hypot(p.x - o.x, p.z - o.z) < 45)) continue;
          if (game.props.villages.some((v) => Math.hypot(p.x - v.x, p.z - v.z) < 70)) continue;
          if (!game.props.isClear(p.x, p.z, 9) && i < 300) continue;
          // Grupos pequeños: casi siempre uno solo; los lobos, como mucho en pareja.
          const n = kind === 'wolves' ? 1 + (rand() < 0.5 ? 1 : 0) : 1 + (rand() < 0.2 ? 1 : 0);
          this.camps.push({ x: p.x, z: p.z, kind, n, alpha: kind === 'wolves' && rand() < 0.35, alive: [], cleared: 0, live: false });
          placed++;
        }
      }
    }
  }

  // Aparecen al acercarte; se esfuman (sin pelea) al alejarte; rebrotan tras limpiarse.
  updateCamps(dt) {
    const g = this.game, pp = g.player.pos, now = performance.now() / 1000;
    for (const c of this.camps) {
      const d = Math.hypot(pp.x - c.x, pp.z - c.z);
      if (c.live) {
        c.alive = c.alive.filter((a) => !a.dead);
        if (!c.alive.length) { c.live = false; c.cleared = now; continue; }
        if (d > CAMP_FAR && c.alive.every((a) => !a.target)) {
          for (const a of c.alive) a.destroy();
          c.alive = [];
          c.live = false;
        }
      } else if (d < CAMP_NEAR && d > 40 && (!c.cleared || now - c.cleared > CAMP_RESPAWN)) {
        c.live = true;
        c.alive = spawnCamp(g, c);
      }
    }
  }

  // Encuentros errantes: de vez en cuando aparece algo cerca (fuera de la vista).
  roam(dt) {
    const g = this.game, pl = g.player, pp = pl.pos;
    this.roamT = (this.roamT ?? 150) - dt;
    if (this.roamers) {
      this.roamers = this.roamers.filter((a) => {
        if (a.dead) return false;
        if (a.distTo(pl) > 260) { a.destroy(); return false; }
        return true;
      });
      if (this.roamers.length) return;
    }
    if (this.roamT > 0 || pl.dead || g.activeBoss) return;
    if (Math.hypot(pp.x - CONFIG.world.spawn.x, pp.z - CONFIG.world.spawn.z) < 90) { this.roamT = 10; return; }
    // Punto a 45-65 m, a la espalda o en un costado de la cámara.
    const camYaw = g.cameraRig.yaw;
    let spot = null;
    for (let t = 0; t < 25 && !spot; t++) {
      const a = camYaw + (Math.random() - 0.5) * 2.4; // la cámara mira hacia -(sin, cos): esto queda detrás
      const r = 45 + Math.random() * 20;
      const x = pp.x + Math.sin(a) * r, z = pp.z + Math.cos(a) * r;
      const y = g.terrain.heightAt(x, z);
      if (y < 3 || g.terrain.normalAt(x, z).y < 0.85) continue;
      spot = { x, z };
    }
    if (!spot) { this.roamT = 8; return; }
    this.roamT = 150 + Math.random() * 90;
    const region = regionAt(spot.x, spot.z).region.id;
    const wild = ['artemis', 'dionysus', 'demeter', 'hera', 'aphrodite', 'apollo'].includes(region);
    const roll = Math.random();
    if (REALM_ID !== 'greek') {
      // Roma y el Norte: sin minotauros; jabalíes, lobos, muertos… y algún trol.
      const north = REALM_ID === 'norse';
      if (roll < 0.3 && wild) {
        this.roamers = [new Boar(g, spot.x, spot.z)];
        g.hud.toast('Ramas que crujen', 'Algo grande hoza la tierra no muy lejos.', 3.5);
      } else if (roll < 0.58 && region !== 'hades' && region !== 'hephaestus') {
        const pack = [];
        this.roamers = ring(2, 6, spot).map(([x, z], i) => new Wolf(g, x, z, pack, { alpha: i === 0 && Math.random() < 0.3 }));
        g.hud.toast('Aullidos', north ? 'Los hijos de Fenrir te han olido.' : 'Un par de lobos te ha olido. No todos son como la de Rómulo.', 3);
      } else if (roll < 0.9 || !north) {
        const variant = region === 'hades' ? 'shade' : region === 'hephaestus' ? (north ? 'ember' : 'automaton') : north ? 'draugr' : (roll < 0.75 ? 'bandit' : 'spartos');
        this.roamers = [new Spartos(g, spot.x, spot.z, { emerge: variant !== 'bandit', variant })];
      } else {
        this.roamers = [new Cyclops(g, spot.x, spot.z)];
        g.hud.toast('La tierra tiembla', 'Un trol baja de la montaña. Ojalá saliera el sol.', 3.5);
      }
      for (const a of this.roamers) { a.snapshot(); adorn(a, region); }
      return;
    }
    if (roll < 0.4) {
      this.roamers = [new Minotaur(g, spot.x, spot.z)];
      g.hud.toast('Un bramido', 'Algo enorme resopla cerca. Huele a establo… y a sangre.', 3.5);
    } else if (roll < 0.65 && wild) {
      this.roamers = [new Boar(g, spot.x, spot.z)];
      g.hud.toast('Ramas que crujen', 'Algo grande hoza la tierra no muy lejos.', 3.5);
    } else if (roll < 0.7 && region !== 'hades' && region !== 'hephaestus') {
      const pack = [];
      this.roamers = ring(2, 6, spot).map(([x, z], i) => new Wolf(g, x, z, pack, { alpha: i === 0 && Math.random() < 0.3 }));
      g.hud.toast('Aullidos', 'Un par de lobos te ha olido.', 3);
    } else if (roll < 0.87) {
      const variant = region === 'hades' ? 'shade' : region === 'hephaestus' ? 'automaton' : 'spartos';
      this.roamers = [new Spartos(g, spot.x, spot.z, { emerge: true, variant })];
    } else {
      this.roamers = [new Harpy(g, spot.x, spot.z)];
    }
    for (const a of this.roamers) { a.snapshot(); adorn(a, region); }
  }

  update(dt = 1 / 60) {
    this.roam(dt);
    this.updateCamps(dt);
    const pp = this.game.player.pos;
    for (const z of this.zones) {
      const d = Math.hypot(pp.x - z.x, pp.z - z.z);
      z.alive = z.alive.filter((a) => !a.dead);
      if (d < z.trigger && z.armed) {
        z.armed = false;
        if (!z.visited) this.game.hud.toast(z.name, z.sub);
        z.visited = true;
        z.alive = z.spawn(this.game, z);
        const rid = regionAt(z.x, z.z).region.id;
        for (const a of z.alive) adorn(a, rid);
      }
      if (!z.armed && z.alive.length === 0 && d > 150) z.armed = true;
    }
  }
}

// Si el punto cae en el mar, lo acerca al centro de la isla.
function landPoint(terrain, x, z) {
  for (let k = 1; k > 0; k -= 0.02) {
    if (terrain.heightAt(x * k, z * k) > 3) return { x: x * k, z: z * k };
  }
  return { x: 0, z: 0 };
}
