import * as THREE from 'three';
import { Batch, G, mats } from './Decor.js';
import { REGIONS, regionAt, K } from './regions.js';
import { rng } from './noise.js';

// Lo que hace reconocible la tierra de cada dios: objetos propios del mito
// repartidos por su región, y partículas de ambiente (almas en el Hades,
// pétalos en el valle de Afrodita, brasas en la fragua, rayos sobre el Olimpo…).

const m = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
let MM = null;
function materials() {
  if (MM) return MM;
  const D = mats();
  MM = {
    ...D,
    gold: m(0xe0b050, { metalness: 1, roughness: 0.3 }),
    glass: m(0x1a1c22, { roughness: 0.15, metalness: 0.3 }),
    spark: new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x5ab0ff, emissiveIntensity: 2.2 }),
    white: m(0xf0ece0, { roughness: 0.6 }),
    marble: D.stone === undefined ? m(0xeeeae0) : m(0xeeeae0, { roughness: 0.5 }),
    shell: m(0xf2d8c0, { roughness: 0.5 }),
    pink: m(0xe890a8),
    red: m(0xb0202a, { roughness: 0.6 }),
    purple: m(0x4a1a4a, { roughness: 0.4 }),
    green: m(0x3e5a26, { roughness: 1 }),
    darkgreen: m(0x24381a, { roughness: 1 }),
    wheat: m(0xd8b860, { roughness: 1 }),
    poppy: m(0xc81e1e, { roughness: 0.8 }),
    ember: new THREE.MeshStandardMaterial({ color: 0xff7a1a, emissive: 0xff5a10, emissiveIntensity: 2 }),
    iron: m(0x3a3836, { metalness: 0.8, roughness: 0.5 }),
    asph: m(0xf4f0e8, { roughness: 0.7, emissive: 0x404048 }),
    teal: m(0x2a8a8a, { roughness: 0.4 }),
    owl: m(0x8a7a62, { roughness: 1 }),
    eye: new THREE.MeshStandardMaterial({ color: 0xffd040, emissive: 0x806010 }),
    scorch: m(0x16120e, { roughness: 1 }),
    antler: m(0xd8ccb0, { roughness: 0.7 }),
    silver: m(0xd8dce8, { metalness: 1, roughness: 0.25 }),
  };
  return MM;
}

// Cada objeto: función que lo construye en un Batch con origen en el suelo.
const B = {
  // Zeus: rocas vitrificadas por el rayo (fulguritas) y columnas con su águila.
  fulgurite(b, M, r) {
    b.add(G.sph, M.glass, 0, 0.3, 0, r() * 3, 0, 0, 1.4, 0.8, 1.1);
    for (let i = 0; i < 4; i++) b.add(G.box, M.spark, (r() - 0.5) * 0.8, 0.55, (r() - 0.5) * 0.6, r() * 3, 0, (r() - 0.5) * 0.6, 0.6, 0.03, 0.03);
  },
  eagle(b, M) {
    b.add(G.cyl, M.marble, 0, 1.6, 0, 0, 0, 0, 0.5, 3.2, 0.5);
    b.add(G.box, M.marble, 0, 3.25, 0, 0, 0, 0, 0.7, 0.12, 0.7);
    b.add(G.sph, M.gold, 0, 3.55, 0, 0, 0, 0, 0.3, 0.42, 0.3);
    b.add(G.sph, M.gold, 0, 3.85, 0.08, 0, 0, 0, 0.16, 0.16, 0.18);
    b.add(G.cone, M.gold, 0, 3.83, 0.2, 0, Math.PI / 2, 0, 0.06, 0.12, 0.06);
    for (const s of [-1, 1]) b.add(G.box, M.gold, s * 0.45, 3.7, 0, 0, 0, s * 0.5, 0.75, 0.04, 0.28);
  },
  // Poseidón: tridentes clavados, conchas, barcas varadas.
  trident(b, M, r) {
    const tilt = (r() - 0.5) * 0.3;
    b.add(G.cyl, M.teal, 0, 1.1, 0, 0, tilt, 0, 0.06, 2.2, 0.06);
    b.add(G.box, M.teal, 0, 2.2, 0, 0, tilt, 0, 0.5, 0.06, 0.06);
    for (const x of [-0.24, 0, 0.24]) b.add(G.cone, M.teal, x, 2.45, 0, 0, tilt, 0, 0.07, 0.45, 0.07);
  },
  shell(b, M, r) {
    const s = 0.5 + r();
    for (let i = 0; i < 9; i++) b.add(G.cone, M.shell, 0, 0.12 * s, 0, (i - 4) * 0.17, 1.35, 0, 0.12 * s, 0.9 * s, 0.05 * s);
  },
  boat(b, M) {
    b.add(new THREE.CylinderGeometry(1, 1, 1, 12, 1, false, 0, Math.PI), M.wood, 0, 0.05, 0, 0, Math.PI / 2, Math.PI / 2, 0.9, 4.5, 0.6);
    b.add(G.box, M.wood, 0, 0.2, 2.6, 0, 0.4, 0, 0.08, 0.08, 1.4); // remo
  },
  // Hades: asfódelos, montones de calaveras.
  asphodel(b, M, r) {
    for (let i = 0; i < 5; i++) {
      const x = (r() - 0.5) * 0.6, z = (r() - 0.5) * 0.6, h = 0.4 + r() * 0.4;
      b.add(G.cyl, M.darkgreen, x, h / 2, z, 0, 0, 0, 0.02, h, 0.02);
      b.add(G.sph, M.asph, x, h, z, 0, 0, 0, 0.12, 0.18, 0.12);
    }
  },
  skulls(b, M, r) {
    for (let i = 0; i < 7; i++) b.add(G.sph, M.antler, (r() - 0.5) * 0.8, 0.1 + (i > 4 ? 0.2 : 0), (r() - 0.5) * 0.8, r() * 6, 0, 0, 0.26, 0.24, 0.3);
  },
  // Atenea: lechuzas sobre pedestal, ánforas de aceite.
  owl(b, M) {
    b.add(G.box, M.marble, 0, 0.6, 0, 0, 0, 0, 0.7, 1.2, 0.7);
    b.add(G.sph, M.owl, 0, 1.5, 0, 0, 0, 0, 0.45, 0.6, 0.4);
    b.add(G.sph, M.owl, 0, 1.9, 0.02, 0, 0, 0, 0.34, 0.3, 0.32);
    for (const s of [-1, 1]) {
      b.add(G.sph, M.eye, s * 0.08, 1.93, 0.15, 0, 0, 0, 0.1, 0.1, 0.05);
      b.add(G.cone, M.owl, s * 0.12, 2.1, 0, 0, 0, s * -0.3, 0.06, 0.14, 0.06);
    }
  },
  amphorae(b, M, r) {
    for (let i = 0; i < 4; i++) b.add(G.amph, M.clay, (r() - 0.5) * 1.2, -0.05, (r() - 0.5) * 1.2, r() * 6, i === 3 ? 1.4 : 0, 0, 1.3, 1.3, 1.3);
  },
  // Ártemis: tótems de cornamenta, piedras con creciente lunar.
  antlers(b, M) {
    b.add(G.cyl, M.wood, 0, 1, 0, 0, 0, 0, 0.1, 2, 0.1);
    b.add(G.sph, M.antler, 0, 2.05, 0.05, 0, 0, 0, 0.2, 0.22, 0.32);
    for (const s of [-1, 1]) {
      b.add(G.cyl, M.antler, s * 0.18, 2.4, 0, 0, 0, s * -0.5, 0.03, 0.7, 0.03);
      for (let k = 0; k < 3; k++) b.add(G.cyl, M.antler, s * (0.25 + k * 0.08), 2.45 + k * 0.12, 0.05, 0, -0.4, s * 0.3, 0.02, 0.3, 0.02);
    }
  },
  crescent(b, M) {
    b.add(G.box, M.stone, 0, 0.9, 0, 0, 0, 0, 0.5, 1.8, 0.25);
    b.add(new THREE.TorusGeometry(0.3, 0.05, 6, 16, Math.PI * 1.2), M.silver, 0, 1.4, 0.14, 0, 0, Math.PI * 0.4, 1, 1, 1);
  },
  // Apolo: trípodes dorados de Delfos, estelas solares, laureles.
  tripod(b, M) {
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; b.add(G.cyl, M.gold, Math.cos(a) * 0.3, 0.6, Math.sin(a) * 0.3, 0, Math.sin(a) * 0.25, -Math.cos(a) * 0.25, 0.05, 1.3, 0.05); }
    b.add(G.sph, M.gold, 0, 1.25, 0, 0, 0, 0, 0.75, 0.4, 0.75);
    for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.12, 0.02, 6, 12), M.gold, s * 0.38, 1.45, 0, 0, 0, Math.PI / 2, 1, 1, 1);
  },
  sunstele(b, M) {
    b.add(G.box, M.marble, 0, 1.1, 0, 0, 0, 0, 0.45, 2.2, 0.3);
    b.add(G.cyl, M.gold, 0, 2.55, 0, 0, Math.PI / 2, 0, 0.75, 0.06, 0.75);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; b.add(G.cone, M.gold, Math.cos(a) * 0.5, 2.55 + Math.sin(a) * 0.5, 0, 0, 0, a - Math.PI / 2, 0.07, 0.25, 0.02); }
  },
  laurel(b, M, r) {
    for (let i = 0; i < 4; i++) b.add(G.sph, M.darkgreen, (r() - 0.5) * 0.9, 0.5 + r() * 0.5, (r() - 0.5) * 0.9, 0, 0, 0, 0.8, 0.7, 0.8);
    for (let i = 0; i < 6; i++) b.add(G.sph, M.gold, (r() - 0.5) * 1.1, 0.6 + r() * 0.6, (r() - 0.5) * 1.1, 0, 0, 0, 0.06, 0.06, 0.06);
  },
  // Hermes: hermas (pilar con busto) y montones de piedras del caminante (hermaion).
  herm(b, M) {
    b.add(G.box, M.marble, 0, 0.75, 0, 0, 0, 0, 0.38, 1.5, 0.38);
    b.add(G.sph, M.marble, 0, 1.68, 0, 0, 0, 0, 0.3, 0.36, 0.3);
    b.add(G.sph, M.marble, 0, 1.55, 0.09, 0, 0, 0, 0.22, 0.24, 0.16); // barba
    for (const s of [-1, 1]) b.add(G.box, M.marble, s * 0.24, 1.35, 0, 0, 0, 0, 0.1, 0.08, 0.1); // muñones
  },
  cairn(b, M, r) {
    let y = 0;
    for (let i = 0; i < 6; i++) { const s = 0.5 - i * 0.06; b.add(G.sph, M.stone, (r() - 0.5) * 0.1, y + s * 0.3, (r() - 0.5) * 0.1, r() * 6, 0, 0, s, s * 0.6, s * 0.9); y += s * 0.5; }
  },
  // Hefesto: yunques, respiraderos humeantes con brasa.
  anvil(b, M) {
    b.add(G.cyl, M.wood, 0, 0.35, 0, 0, 0, 0, 0.6, 0.7, 0.6);
    b.add(G.box, M.iron, 0, 0.8, 0, 0, 0, 0, 0.9, 0.22, 0.35);
    b.add(G.cone, M.iron, 0.6, 0.85, 0, 0, 0, -Math.PI / 2, 0.15, 0.4, 0.15);
    b.add(G.box, M.iron, 0, 0.62, 0, 0, 0, 0, 0.4, 0.2, 0.25);
  },
  vent(b, M) {
    b.add(G.cone, M.iron, 0, 0.5, 0, 0, 0, 0, 1.6, 1.0, 1.6);
    b.add(G.cyl, M.ember, 0, 1.0, 0, 0, 0, 0, 0.45, 0.06, 0.45);
  },
  // Ares: trofeos de guerra (tropaion), lanzas clavadas, tierra quemada.
  tropaion(b, M) {
    b.add(G.cyl, M.wood, 0, 1.2, 0, 0, 0, 0, 0.12, 2.4, 0.12);
    b.add(G.box, M.wood, 0, 2.0, 0, 0, 0, 0, 1.4, 0.1, 0.1);
    b.add(G.cyl, M.bronze, 0, 1.75, 0, 0, 0, 0, 0.5, 0.65, 0.34); // coraza
    b.add(G.sph, M.bronze, 0, 2.35, 0, 0, 0, 0, 0.28, 0.3, 0.3); // yelmo
    b.add(G.box, M.red, 0, 2.6, 0, 0, 0, 0, 0.05, 0.18, 0.4); // penacho
    b.add(G.cyl, M.bronze, 0.55, 1.6, 0.12, 0, Math.PI / 2, 0, 0.75, 0.06, 0.75); // escudo
  },
  spears(b, M, r) {
    for (let i = 0; i < 5; i++) {
      const x = (r() - 0.5) * 2, z = (r() - 0.5) * 2, rx = (r() - 0.5) * 0.5, rz = (r() - 0.5) * 0.5;
      b.add(G.cyl, M.wood, x, 0.9, z, 0, rx, rz, 0.04, 1.8, 0.04);
    }
  },
  scorch(b, M) { b.add(G.cyl, M.scorch, 0, 0.01, 0, 0, 0, 0, 4, 0.02, 3.2); },
  // Dioniso: emparrados con uvas, máscaras de teatro, tinajas de vino.
  vines(b, M, r) {
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 1.4;
      b.add(G.cyl, M.wood, x, 0.7, 0, 0, 0, 0, 0.07, 1.4, 0.07);
      b.add(G.sph, M.green, x + 0.7, 1.15, 0, 0, 0, 0, 1.3, 0.7, 0.6);
      for (let k = 0; k < 3; k++) b.add(G.sph, M.purple, x + 0.3 + r() * 0.8, 0.85, (r() - 0.5) * 0.4, 0, 0, 0, 0.14, 0.22, 0.14);
    }
    b.add(G.box, M.wood, 0, 1.4, 0, 0, 0, 0, 5.8, 0.05, 0.05);
  },
  mask(b, M) {
    b.add(G.cyl, M.wood, 0, 0.9, 0, 0, 0, 0, 0.08, 1.8, 0.08);
    b.add(G.sph, M.white, 0, 1.95, 0.05, 0, 0, 0, 0.42, 0.52, 0.2);
    for (const s of [-1, 1]) b.add(G.sph, M.darkgreen, s * 0.1, 2.02, 0.14, 0, 0, 0, 0.08, 0.06, 0.05);
    b.add(new THREE.TorusGeometry(0.1, 0.025, 6, 10, Math.PI), M.red, 0, 1.82, 0.14, 0, 0, Math.PI, 1, 1, 1); // sonrisa
  },
  // Hera: granados, pavos reales.
  pomegranate(b, M, r) {
    b.add(G.cyl, M.wood, 0, 0.6, 0, 0, 0, 0, 0.12, 1.2, 0.12);
    b.add(G.sph, M.green, 0, 1.6, 0, 0, 0, 0, 1.8, 1.4, 1.8);
    for (let i = 0; i < 9; i++) { const a = r() * 6.28; b.add(G.sph, M.red, Math.cos(a) * 0.8, 1.3 + r() * 0.7, Math.sin(a) * 0.8, 0, 0, 0, 0.13, 0.13, 0.13); }
  },
  peacock(b, M) {
    b.add(G.sph, M.teal, 0, 0.45, 0, 0, 0, 0, 0.3, 0.35, 0.45);
    b.add(G.cyl, M.teal, 0, 0.75, 0.18, 0, 0.2, 0, 0.06, 0.4, 0.06);
    b.add(G.sph, M.teal, 0, 0.97, 0.22, 0, 0, 0, 0.1, 0.1, 0.12);
    for (let i = 0; i < 11; i++) {
      const a = (i / 10 - 0.5) * 2.4;
      b.add(G.box, M.green, Math.sin(a) * 0.45, 0.6 + Math.cos(a) * 0.45, -0.25, 0, -0.2, -a, 0.12, 0.95, 0.02);
      b.add(G.sph, M.purple, Math.sin(a) * 0.82, 0.6 + Math.cos(a) * 0.82, -0.24, 0, 0, 0, 0.09, 0.09, 0.03);
    }
  },
  // Deméter: trigales, amapolas (su flor), gavillas.
  wheat(b, M, r) {
    for (let i = 0; i < 24; i++) {
      const x = (r() - 0.5) * 2.4, z = (r() - 0.5) * 2.4, h = 0.8 + r() * 0.3;
      b.add(G.box, M.wheat, x, h / 2, z, r() * 3, (r() - 0.5) * 0.2, 0, 0.02, h, 0.02);
      b.add(G.sph, M.wheat, x, h, z, 0, 0, 0, 0.05, 0.16, 0.05);
    }
  },
  poppies(b, M, r) {
    for (let i = 0; i < 9; i++) {
      const x = (r() - 0.5) * 1.6, z = (r() - 0.5) * 1.6, h = 0.3 + r() * 0.25;
      b.add(G.cyl, M.green, x, h / 2, z, 0, 0, 0, 0.015, h, 0.015);
      b.add(G.sph, M.poppy, x, h, z, 0, 0, 0, 0.12, 0.06, 0.12);
    }
  },
  sheaf(b, M) {
    b.add(G.cyl, M.wheat, 0, 0.55, 0, 0, 0, 0, 0.5, 1.1, 0.5);
    b.add(G.cone, M.wheat, 0, 1.25, 0, 0, 0, 0, 0.7, 0.4, 0.7);
    b.add(G.cyl, M.wood, 0, 0.6, 0, 0, 0, 0, 0.53, 0.08, 0.53);
  },
  // Afrodita: rosales, conchas gigantes (nació de la espuma), mirtos.
  roses(b, M, r) {
    for (let i = 0; i < 3; i++) b.add(G.sph, M.darkgreen, (r() - 0.5) * 0.8, 0.45, (r() - 0.5) * 0.8, 0, 0, 0, 0.8, 0.7, 0.8);
    for (let i = 0; i < 10; i++) b.add(G.sph, r() < 0.5 ? M.red : M.pink, (r() - 0.5) * 1.1, 0.5 + r() * 0.35, (r() - 0.5) * 1.1, 0, 0, 0, 0.1, 0.09, 0.1);
  },
  bigshell(b, M) {
    for (let i = 0; i < 11; i++) b.add(G.cone, M.shell, 0, 0.6, 0, (i - 5) * 0.15, 1.1, 0, 0.35, 2.6, 0.12);
    b.add(G.sph, M.white, 0, 0.3, 0.6, 0, 0, 0, 0.3, 0.3, 0.3); // perla
  },
};

// Por región: [objeto, cuántos (antes de escalar), opciones]
// cluster: [mín, máx] piezas por grupo, repartidas en `spread` metros (trigales, viñedos…).
const F = (n, c = [8, 16], spread = 9) => ({ cluster: c, spread, n });
const SIGN = {
  zeus: [['fulgurite', 30, { clear: 1.5, ...F(0, [3, 6], 8) }], ['eagle', 14, { clear: 2, shadow: true }]],
  poseidon: [['trident', 20, { ...F(0, [2, 4], 5) }], ['shell', 30, F()], ['boat', 14, { shore: true, shadow: true }]],
  hades: [['asphodel', 40, F(0, [20, 40], 14)], ['skulls', 25, F(0, [2, 5], 6)]],
  athena: [['owl', 18, { clear: 2, shadow: true }], ['amphorae', 18, F(0, [3, 6], 4)]],
  artemis: [['antlers', 30, { shadow: true }], ['crescent', 16, { shadow: true }]],
  apollo: [['tripod', 18, { shadow: true }], ['sunstele', 14, { shadow: true }], ['laurel', 20, F(0, [6, 12], 10)]],
  hermes: [['herm', 26, { shadow: true }], ['cairn', 30, F(0, [2, 5], 6)]],
  hephaestus: [['anvil', 16], ['vent', 24, { smoke: true }]],
  ares: [['tropaion', 22, { shadow: true }], ['spears', 24, F(0, [4, 9], 9)], ['scorch', 22, F(0, [2, 5], 10)]],
  dionysus: [['vines', 16, { clear: 4, shadow: true, rows: true, ...F(0, [4, 7], 0) }], ['mask', 14], ['amphorae', 16, F(0, [3, 6], 4)]],
  hera: [['pomegranate', 14, { clear: 2.5, shadow: true, ...F(0, [4, 8], 12) }], ['peacock', 18, F(0, [1, 3], 6)]],
  demeter: [['wheat', 18, F(0, [25, 45], 14)], ['poppies', 22, F(0, [10, 20], 10)], ['sheaf', 20, F(0, [3, 6], 8)]],
  aphrodite: [['roses', 20, F(0, [8, 16], 9)], ['bigshell', 12, { shadow: true }]],
};

// Partículas de ambiente por región.
const AMBIENT = {
  hades: { color: 0xc8e0ff, size: 0.5, vy: 0.35, drift: 0.2, opacity: 0.55 },
  aphrodite: { color: 0xff90b0, size: 0.22, vy: -0.6, drift: 0.8, opacity: 0.9 },
  hephaestus: { color: 0xff8a30, size: 0.16, vy: 1.6, drift: 0.4, opacity: 1 },
  demeter: { color: 0xffe080, size: 0.12, vy: 0.05, drift: 0.6, opacity: 0.8 },
  dionysus: { color: 0xc8ff60, size: 0.16, vy: 0.05, drift: 0.5, opacity: 0.9, blink: true },
  artemis: { color: 0xd0e8ff, size: 0.14, vy: 0.04, drift: 0.4, opacity: 0.85, blink: true },
  apollo: { color: 0xffd860, size: 0.12, vy: 0.15, drift: 0.3, opacity: 0.8 },
  poseidon: { color: 0xc0f0ff, size: 0.12, vy: 0.2, drift: 1.2, opacity: 0.6 },
  ares: { color: 0x605a54, size: 0.16, vy: -0.35, drift: 0.3, opacity: 0.7 },
  hera: { color: 0xffe8a0, size: 0.1, vy: 0.1, drift: 0.3, opacity: 0.85, blink: true },
  zeus: { color: 0xffffff, size: 0.1, vy: -0.2, drift: 1.5, opacity: 0.5 },
  athena: { color: 0xf0e8d0, size: 0.08, vy: 0.03, drift: 0.4, opacity: 0.5 },
  hermes: { color: 0xc8b070, size: 0.14, vy: -0.1, drift: 1.6, opacity: 0.7 },
};

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

const N = 500, BOX = 46, BOXY = 24;

const DCELL = 90;

export class RegionDecor {
  constructor(game) {
    this.game = game;
    const M = materials(), P = game.props, T = game.terrain, rand = rng(1717);
    this.smokers = [];
    const scene = game.renderer.scene;
    for (const reg of REGIONS) {
      const list = SIGN[reg.id];
      if (!list) continue;
      for (const [kind, count, opt = {}] of list) {
        // Plantilla del objeto (algo de variedad: 3 variantes).
        const variants = [0, 1, 2].map(() => { const b = new Batch(); B[kind](b, M, rand); return b.parts(); });
        const spots = [[], [], []];
        const want = Math.round(count * K * K * 0.8);
        const yaws = [[], [], []];
        let n = 0;
        const put = (p, yaw) => {
          if (opt.clear && !P.isClear(p.x, p.z, opt.clear)) return;
          if (P.villages.some((v) => Math.hypot(p.x - v.x, p.z - v.z) < v.r)) return;
          if (T.normalAt(p.x, p.z).y < 0.82 || p.y < 1.5) return;
          spots[n % 3].push(p); yaws[n % 3].push(yaw ?? rand() * Math.PI * 2);
          n++;
          if (opt.smoke) this.smokers.push(p);
        };
        for (let t = 0, groups = 0; t < want * 12 && groups < want; t++) {
          let p;
          if (opt.shore) {
            const x = reg.center[0] + (rand() * 2 - 1) * 220 * K, z = reg.center[1] + (rand() * 2 - 1) * 220 * K, y = T.heightAt(x, z);
            p = y > 0.5 && y < 2.2 ? { x, y, z } : null;
          } else p = P.findSpot(rand, 0.85, 2.5, 1, reg.center, 200 * K);
          if (!p || regionAt(p.x, p.z).region.id !== reg.id) continue;
          groups++;
          if (!opt.cluster) { put(p); continue; }
          const [a, b] = opt.cluster, k = a + Math.floor(rand() * (b - a + 1));
          if (opt.rows) {
            // Viñedo: filas paralelas de emparrados.
            const yaw = rand() * Math.PI, c = Math.cos(yaw), s = Math.sin(yaw);
            for (let i = 0; i < k; i++) {
              const lx = 0, lz = (i - k / 2) * 3.2, x = p.x + c * lx + s * lz, z = p.z - s * lx + c * lz;
              put({ x, y: T.heightAt(x, z), z }, yaw + Math.PI / 2);
            }
          } else {
            for (let i = 0; i < k; i++) {
              const ang = rand() * Math.PI * 2, r = Math.sqrt(rand()) * opt.spread;
              const x = p.x + Math.cos(ang) * r, z = p.z + Math.sin(ang) * r;
              put({ x, y: T.heightAt(x, z), z });
            }
          }
        }
        // Por celdas: cada una se oculta de lejos con la vegetación (Props.update)
        // y la cámara descarta las que quedan fuera de la vista.
        variants.forEach((parts, vi) => {
          const byCell = new Map();
          spots[vi].forEach((it, i) => {
            const key = `${Math.floor(it.x / DCELL)},${Math.floor(it.z / DCELL)}`;
            if (!byCell.has(key)) byCell.set(key, []);
            byCell.get(key).push([it, yaws[vi][i]]);
          });
          for (const [key, items] of byCell) {
            const cell = this.cell(key, P, scene);
            const mats = items.map(([it, yaw]) => { const s = 0.85 + rand() * 0.35; return new THREE.Matrix4().compose(new THREE.Vector3(it.x, it.y - 0.05, it.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(s, s, s)); });
            for (const { geo, mat } of parts) {
              const im = new THREE.InstancedMesh(geo, mat, items.length);
              mats.forEach((m, i) => im.setMatrixAt(i, m));
              im.castShadow = !!opt.shadow;
              im.receiveShadow = true;
              im.computeBoundingSphere();
              cell.add(im);
            }
          }
        });
      }
    }
    this.initAmbient(scene);
    this.boltT = 5;
  }

  cell(key, P, scene) {
    this.cells ??= new Map();
    if (!this.cells.has(key)) {
      const [cx, cz] = key.split(',').map(Number), group = new THREE.Group();
      scene.add(group);
      P.cells.push({ group, x: (cx + 0.5) * DCELL, z: (cz + 0.5) * DCELL, fixedShadow: true });
      this.cells.set(key, group);
    }
    return this.cells.get(key);
  }

  initAmbient(scene) {
    const pos = new Float32Array(N * 3);
    this.seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * BOX; pos[i * 3 + 1] = Math.random() * BOXY - 4; pos[i * 3 + 2] = (Math.random() - 0.5) * BOX;
      this.seed[i] = Math.random() * 100;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.amb = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.2, map: dotTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff, opacity: 0.6, fog: true }));
    this.amb.frustumCulled = false;
    scene.add(this.amb);
    this.cfg = { ...AMBIENT.zeus };
    this.color = new THREE.Color();
    this.origin = new THREE.Vector3();
    this.smoke = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.smokers.length * 6 * 3), 3)),
      new THREE.PointsMaterial({ size: 2.4, map: dotTexture(), transparent: true, depthWrite: false, color: 0x5a5450, opacity: 0.35 }));
    this.smoke.frustumCulled = false;
    scene.add(this.smoke);
  }

  update(dt, cam) {
    const t = performance.now() / 1000;
    const rid = regionAt(cam.x, cam.z).region.id;
    const want = AMBIENT[rid] ?? AMBIENT.athena;
    const k = Math.min(1, dt * 1.5);
    for (const key of ['size', 'vy', 'drift', 'opacity']) this.cfg[key] += (want[key] - this.cfg[key]) * k;
    this.cfg.blink = want.blink;
    this.color.set(want.color);
    const mat = this.amb.material;
    mat.color.lerp(this.color, k);
    mat.size = this.cfg.size;
    mat.opacity = this.cfg.opacity * (this.cfg.blink ? 0.75 + Math.sin(t * 3) * 0.25 : 1);
    // Las partículas viven en una caja alrededor de la cámara (se reciclan al salir).
    const a = this.amb.geometry.attributes.position, arr = a.array, c = this.cfg;
    this.amb.position.set(cam.x, cam.y, cam.z);
    const dx = cam.x - this.origin.x, dy = cam.y - this.origin.y, dz = cam.z - this.origin.z;
    this.origin.set(cam.x, cam.y, cam.z);
    for (let i = 0; i < N; i++) {
      const s = this.seed[i], j = i * 3;
      arr[j] += (Math.sin(t * 0.7 + s) * c.drift) * dt - dx;
      arr[j + 1] += c.vy * dt * (0.6 + (s % 1)) - dy;
      arr[j + 2] += (Math.cos(t * 0.6 + s * 1.3) * c.drift) * dt - dz;
      if (arr[j] > BOX / 2) arr[j] -= BOX; else if (arr[j] < -BOX / 2) arr[j] += BOX;
      if (arr[j + 2] > BOX / 2) arr[j + 2] -= BOX; else if (arr[j + 2] < -BOX / 2) arr[j + 2] += BOX;
      if (arr[j + 1] > BOXY - 4) arr[j + 1] -= BOXY; else if (arr[j + 1] < -4) arr[j + 1] += BOXY;
    }
    a.needsUpdate = true;
    // Humo de los respiraderos de la fragua.
    const sp = this.smoke.geometry.attributes.position;
    this.smokers.forEach((p, i) => {
      for (let k2 = 0; k2 < 6; k2++) {
        const ph = ((t * 0.25 + k2 / 6 + i * 0.37) % 1);
        sp.setXYZ(i * 6 + k2, p.x + Math.sin(t + k2) * ph * 1.5, p.y + 1 + ph * 9, p.z + Math.cos(t * 0.8 + k2) * ph * 1.5);
      }
    });
    sp.needsUpdate = true;
    this.lightning(dt, cam, rid);
  }

  // Sobre el Olimpo, Zeus no para quieto: rayos lejanos con destello.
  lightning(dt, cam, rid) {
    const r = this.game.renderer;
    if (this.bolt) {
      this.bolt.life -= dt;
      r.renderer.toneMappingExposure = this.baseExp * (1 + Math.max(0, this.bolt.life) * 4);
      if (this.bolt.life <= 0) { this.bolt.mesh.removeFromParent(); this.bolt = null; r.renderer.toneMappingExposure = this.baseExp; }
      return;
    }
    if (rid !== 'zeus') return;
    this.boltT -= dt;
    if (this.boltT > 0) return;
    this.boltT = 5 + Math.random() * 9;
    const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 180;
    const x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d, y0 = this.game.terrain.heightAt(x, z);
    const pts = [];
    let px = x, pz = z;
    for (let y = y0 + 220; y > y0; y -= 18) { pts.push(new THREE.Vector3(px, y, pz)); px += (Math.random() - 0.5) * 14; pz += (Math.random() - 0.5) * 14; }
    pts.push(new THREE.Vector3(px, y0, pz));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 40, 0.9, 4), new THREE.MeshBasicMaterial({ color: 0xdff0ff, fog: false }));
    r.scene.add(mesh);
    this.baseExp ??= r.renderer.toneMappingExposure;
    this.bolt = { mesh, life: 0.22 };
  }
}
