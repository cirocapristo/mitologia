import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { REALM, realmXZ } from '../realms/realm.js';

// Escala del mundo: las regiones se diseñaron para una isla de 1400 m.
export const K = CONFIG.world.size / 1400;

// Una región por dios: los doce olímpicos y Hades. Cada una tiene un centro y
// un radio de influencia (gaussiana); las transiciones son suaves.
// terrain: forma del relieve · flora: vegetación · herb: hierba recolectable.
const ring = (deg, r) => [Math.round(Math.cos((deg * Math.PI) / 180) * r), Math.round(Math.sin((deg * Math.PI) / 180) * r)];

export const REGIONS = [
  {
    id: 'zeus', god: 'Zeus', greek: 'ΖΕΥΣ', name: 'Monte Olimpo', sub: 'Las nubes se apartan solo para quien él quiere',
    center: [0, -20], sigma: 210, terrain: 'olympus', altarAt: [40, 215],
    tint: [0.85, 0.9, 0.74], rockTint: [0.98, 0.98, 1.02], lush: 0.5, flowers: 0,
    fog: 0xc8d3de, fogDensity: 0.0022, map: '#a7ad98',
    flora: { density: 0.3, mix: { pine: 0.8, cypress: 0.2 }, rocks: 0.6 },
  },
  {
    id: 'demeter', god: 'Deméter', greek: 'ΔΗΜΗΤΗΡ', name: 'Prados de Deméter', sub: 'Mientras ella esté arriba, el trigo crece',
    center: ring(90, 320), sigma: 150, terrain: 'plains',
    tint: [1.0, 0.93, 0.66], rockTint: [1, 1, 1], lush: 0.3, flowers: 0.15,
    fog: 0xb8c4cc, fogDensity: 0.0026, map: '#d1bd78', herb: 'amapola',
    flora: { density: 0.35, mix: { olive: 0.7, cypress: 0.3 }, rocks: 0.2 },
  },
  {
    id: 'poseidon', god: 'Poseidón', greek: 'ΠΟΣΕΙΔΩΝ', name: 'Costa de Poseidón', sub: 'El que sacude la tierra no olvida una ofensa',
    center: ring(120, 440), sigma: 140, terrain: 'coast',
    tint: [1.0, 0.95, 0.78], rockTint: [0.95, 0.97, 1], lush: 0.35, flowers: 0,
    fog: 0xaec8d8, fogDensity: 0.0028, map: '#c4bb90',
    flora: { density: 0.25, mix: { stonepine: 0.5, olive: 0.3, cypress: 0.2 }, rocks: 0.6 },
  },
  {
    id: 'aphrodite', god: 'Afrodita', greek: 'ΑΦΡΟΔΙΤΗ', name: 'Valle de Afrodita', sub: 'Nació de la espuma, y la espuma aún la recuerda',
    center: ring(152, 390), sigma: 140, terrain: 'coast',
    tint: [0.85, 0.95, 0.62], rockTint: [1.05, 0.98, 0.98], lush: 0.85, flowers: 0.6,
    fog: 0xd8c0c8, fogDensity: 0.003, map: '#b9b07a', herb: 'mirto',
    flora: { density: 0.55, mix: { olive: 0.4, cypress: 0.35, stonepine: 0.25 }, rocks: 0.15 },
  },
  {
    id: 'artemis', god: 'Ártemis', greek: 'ΑΡΤΕΜΙΣ', name: 'Bosque de Ártemis', sub: 'Si oyes agua, no mires. Que se lo pregunten a Acteón',
    center: ring(182, 340), sigma: 150, terrain: 'forest',
    tint: [0.58, 0.82, 0.46], rockTint: [0.9, 0.98, 0.9], lush: 1.0, flowers: 0.05,
    fog: 0x9eb29a, fogDensity: 0.0045, map: '#6f8a55',
    flora: { density: 1.0, mix: { pine: 0.6, cypress: 0.3, olive: 0.1 }, rocks: 0.2 },
  },
  {
    id: 'hades', god: 'Hades', greek: 'ΑΙΔΗΣ', name: 'Prados de Asfódelos', sub: 'Aquí nadie tiene prisa. Ya no',
    center: ring(212, 420), sigma: 140, terrain: 'basin',
    tint: [0.62, 0.64, 0.6], rockTint: [0.6, 0.6, 0.65], lush: 0.15, flowers: 0.5,
    fog: 0x6d7070, fogDensity: 0.006, map: '#7d7d78', herb: 'asfodelo',
    flora: { density: 0.35, mix: { dead: 0.8, cypress: 0.2 }, rocks: 0.6 },
  },
  {
    id: 'athena', god: 'Atenea', greek: 'ΑΘΗΝΑ', name: 'Olivares de Atenea', sub: 'Ganó la ciudad con un árbol; el otro solo trajo agua salada',
    center: ring(242, 330), sigma: 140, terrain: 'mesa', altarAt: [45, 85],
    tint: [0.86, 0.9, 0.64], rockTint: [1.02, 1, 0.96], lush: 0.45, flowers: 0.05,
    fog: 0xbcc6c8, fogDensity: 0.0026, map: '#a8ac7a',
    flora: { density: 0.75, mix: { olive: 0.9, cypress: 0.1 }, rocks: 0.4 },
  },
  {
    id: 'apollo', god: 'Apolo', greek: 'ΑΠΟΛΛΩΝ', name: 'Laderas de Delfos', sub: 'El ombligo del mundo. Dos águilas lo confirmaron',
    center: ring(270, 350), sigma: 140, terrain: 'parnassus',
    tint: [0.95, 0.95, 0.65], rockTint: [1.05, 1.02, 0.95], lush: 0.4, flowers: 0.1,
    fog: 0xd4d2c0, fogDensity: 0.0022, map: '#c2b884', herb: 'laurel',
    flora: { density: 0.45, mix: { cypress: 0.6, olive: 0.4 }, rocks: 0.5 },
  },
  {
    id: 'hermes', god: 'Hermes', greek: 'ΕΡΜΗΣ', name: 'Encrucijadas de Hermes', sub: 'A los cuatro días de nacer ya había robado un rebaño',
    center: ring(300, 330), sigma: 140, terrain: 'plains',
    tint: [0.95, 0.92, 0.7], rockTint: [1, 1, 1], lush: 0.35, flowers: 0.05,
    fog: 0xc0c8cc, fogDensity: 0.0024, map: '#c8b987', herb: 'moly',
    flora: { density: 0.3, mix: { olive: 0.4, cypress: 0.3, stonepine: 0.3 }, rocks: 0.3 },
  },
  {
    id: 'hephaestus', god: 'Hefesto', greek: 'ΗΦΑΙΣΤΟΣ', name: 'Forjas de Hefesto', sub: 'Cayó del Olimpo un día entero. Aterrizó cojeando, y trabajando',
    center: ring(330, 370), sigma: 140, terrain: 'volcano', altarAt: [-180, 100],
    tint: [0.55, 0.5, 0.45], rockTint: [0.5, 0.46, 0.44], lush: 0.0, flowers: 0,
    fog: 0x8a7468, fogDensity: 0.0055, map: '#5b4f48',
    flora: { density: 0.15, mix: { dead: 1 }, rocks: 1.0 },
  },
  {
    id: 'ares', god: 'Ares', greek: 'ΑΡΗΣ', name: 'Tierras de Ares', sub: 'Ni su propio padre lo soporta',
    center: ring(0, 350), sigma: 145, terrain: 'terraces',
    tint: [1.08, 0.66, 0.5], rockTint: [1.15, 0.78, 0.62], lush: 0.0, flowers: 0,
    fog: 0xc49c84, fogDensity: 0.0042, map: '#b0704f',
    flora: { density: 0.25, mix: { dead: 1 }, rocks: 0.9 },
  },
  {
    id: 'dionysus', god: 'Dioniso', greek: 'ΔΙΟΝΥΣΟΣ', name: 'Viñedos de Dioniso', sub: 'Los piratas que lo secuestraron aún nadan por ahí, con aletas',
    center: ring(30, 340), sigma: 140, terrain: 'vineyard',
    tint: [0.8, 0.9, 0.55], rockTint: [1, 0.95, 0.95], lush: 0.7, flowers: 0.2,
    fog: 0xc4b8c4, fogDensity: 0.003, map: '#8f9a5e', herb: 'hiedra',
    flora: { density: 0.35, mix: { olive: 0.4, cypress: 0.6 }, rocks: 0.2 },
  },
  {
    id: 'hera', god: 'Hera', greek: 'ΗΡΑ', name: 'Jardín de las Hespérides', sub: 'Un regalo de bodas que nadie debía tocar',
    center: ring(60, 330), sigma: 140, terrain: 'plains',
    tint: [0.72, 0.92, 0.55], rockTint: [1, 1, 1], lush: 0.9, flowers: 0.35,
    fog: 0xb4c6c0, fogDensity: 0.0028, map: '#86a060',
    flora: { density: 0.6, mix: { olive: 0.6, cypress: 0.4 }, rocks: 0.15 },
  },
  {
    // Guarida de las Gorgonas: un islote más allá de la costa (solo se llega volando).
    id: 'gorgons', isle: true, god: 'Euríale', greek: 'ΓΟΡΓΟΝΕΣ', name: 'Isla de Sarpedón', sub: 'Más allá del Océano, donde la mirada se vuelve piedra',
    // Más allá de la costa: su sitio se diseñó para una isla de 2 km y escala con el mar.
    center: [-730 * (CONFIG.world.size / 2000) / K, 720 * (CONFIG.world.size / 2000) / K], sigma: 95 / K, terrain: 'isle',
    tint: [0.5, 0.56, 0.5], rockTint: [0.55, 0.56, 0.58], lush: 0.08, flowers: 0,
    fog: 0x5a6462, fogDensity: 0.007, map: '#5f6660',
    flora: { density: 0.25, mix: { dead: 1 }, rocks: 0.9 },
  },
];
// Otros mundos: los mismos trece «huecos» (cada uno con su relieve), con otro
// dios, nombre y paisaje, y la isla reflejada o girada para que sea otra.
for (const r of REGIONS) {
  Object.assign(r, REALM.regions?.[r.id] ?? {});
  r.symbol ??= r.id;
  r.center = realmXZ(...r.center);
  if (r.altarAt) r.altarAt = realmXZ(...r.altarAt);
}
for (const r of REGIONS) {
  r.center = r.center.map((v) => v * K);
  r.sigma *= K;
  if (r.altarAt) r.altarAt = r.altarAt.map((v) => v * K);
}
export const REGION_BY_ID = Object.fromEntries(REGIONS.map((r) => [r.id, r]));

// Pesos por región en (x, z), normalizados. Array paralelo a REGIONS.
export function regionWeights(x, z, out = new Array(REGIONS.length)) {
  let sum = 0;
  for (let i = 0; i < REGIONS.length; i++) {
    const r = REGIONS[i];
    const dx = x - r.center[0], dz = z - r.center[1];
    const w = Math.exp(-(dx * dx + dz * dz) / (r.sigma * r.sigma));
    out[i] = w;
    sum += w;
  }
  for (let i = 0; i < REGIONS.length; i++) out[i] /= sum || 1;
  return out;
}

export function regionAt(x, z) {
  const w = regionWeights(x, z);
  let best = 0;
  for (let i = 1; i < w.length; i++) if (w[i] > w[best]) best = i;
  return { region: REGIONS[best], weight: w[best], weights: w };
}

export function blend(weights, key, out = [0, 0, 0]) {
  out[0] = out[1] = out[2] = 0;
  REGIONS.forEach((r, i) => {
    for (let k = 0; k < 3; k++) out[k] += r[key][k] * weights[i];
  });
  return out;
}

const _c = new THREE.Color();
export function blendColor(weights, key, out = new THREE.Color()) {
  out.setRGB(0, 0, 0);
  REGIONS.forEach((r, i) => {
    _c.set(r[key]);
    out.r += _c.r * weights[i]; out.g += _c.g * weights[i]; out.b += _c.b * weights[i];
  });
  return out;
}

export function blendScalar(weights, key) {
  return REGIONS.reduce((s, r, i) => s + r[key] * weights[i], 0);
}
