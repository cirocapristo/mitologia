import * as THREE from 'three';
import { Batch, G } from '../world/Decor.js';

// El «detallito» de cada enemigo: lleva en la cabeza algo del dios de la
// tierra donde nació. Diseñado para una cabeza de ~0,11 m de radio con la cara
// hacia +z; se escala para lobos, centauros, cíclopes…

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
let M = null;
function mats() {
  M ??= {
    gold: mat(0xe8b850, { metalness: 1, roughness: 0.3 }),
    bolt: new THREE.MeshStandardMaterial({ color: 0xbfe6ff, emissive: 0x6ab8ff, emissiveIntensity: 2.5 }),
    coral: mat(0xe0603a), weed: mat(0x2a6a3a, { side: THREE.DoubleSide }),
    iron: mat(0x26242a, { metalness: 0.7, roughness: 0.4 }), white: mat(0xf4f0e8, { emissive: 0x303038 }),
    owl: mat(0x8a7a62, { roughness: 1 }), eye: new THREE.MeshStandardMaterial({ color: 0xffd040, emissive: 0xa07010 }),
    antler: mat(0xd8ccb0), laurel: mat(0x3a5a22), wing: mat(0xf8f4ec, { side: THREE.DoubleSide }),
    bronze: mat(0xb07a40, { metalness: 1, roughness: 0.4 }), ember: new THREE.MeshStandardMaterial({ color: 0xff7020, emissive: 0xff5010, emissiveIntensity: 2.5 }),
    red: mat(0xb01818, { roughness: 0.9 }), ivy: mat(0x2e5a1e), grape: mat(0x4a1a4a, { roughness: 0.3 }),
    teal: mat(0x1a7a7a, { side: THREE.DoubleSide }), purple: mat(0x3a1a6a), wheat: mat(0xd8b860, { roughness: 1 }),
    rose: mat(0xc8203a), pink: mat(0xf090b0),
  };
  return M;
}

const ring = (n, r, y, fn) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; fn(Math.cos(a) * r, y, Math.sin(a) * r, a); } };

const GEAR = {
  zeus(b, m) { // rayo dorado como cresta y chispa azul
    const pts = [[0, 0.1], [0.04, 0.2], [-0.02, 0.21], [0.03, 0.32]];
    for (let i = 0; i < 3; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], l = Math.hypot(x1 - x0, y1 - y0);
      b.add(G.box, m.gold, (x0 + x1) / 2, (y0 + y1) / 2, 0, 0, 0, -Math.atan2(x1 - x0, y1 - y0), 0.025, l, 0.02);
    }
    b.add(G.sph, m.bolt, 0.03, 0.33, 0, 0, 0, 0, 0.05, 0.05, 0.05);
  },
  poseidon(b, m) { // corona de coral y algas
    ring(5, 0.1, 0.08, (x, y, z, a) => b.add(G.cone, m.coral, x, y + 0.05, z, a, 0, 0, 0.03, 0.12, 0.03));
    for (const s of [-1, 0, 1]) b.add(G.box, m.weed, s * 0.05, -0.02, -0.11, 0, 0.2, 0, 0.04, 0.2, 0.01);
  },
  hades(b, m) { // corona de hierro con púas y un asfódelo
    b.add(new THREE.TorusGeometry(0.105, 0.012, 6, 16), m.iron, 0, 0.07, 0, 0, Math.PI / 2, 0);
    ring(7, 0.105, 0.09, (x, y, z) => b.add(G.cone, m.iron, x, y + 0.03, z, 0, 0, 0, 0.025, 0.07, 0.025));
    b.add(G.sph, m.white, 0.09, 0.08, 0.06, 0, 0, 0, 0.05, 0.03, 0.05);
  },
  athena(b, m) { // una lechucita posada en la cabeza
    b.add(G.sph, m.owl, 0, 0.17, 0, 0, 0, 0, 0.08, 0.1, 0.07);
    b.add(G.sph, m.owl, 0, 0.25, 0.01, 0, 0, 0, 0.065, 0.06, 0.06);
    for (const s of [-1, 1]) b.add(G.sph, m.eye, s * 0.018, 0.255, 0.04, 0, 0, 0, 0.022, 0.022, 0.012);
  },
  artemis(b, m) { // cornamenta de ciervo
    for (const s of [-1, 1]) {
      b.add(G.cyl, m.antler, s * 0.07, 0.18, 0, 0, 0, s * -0.45, 0.012, 0.18, 0.012);
      b.add(G.cyl, m.antler, s * 0.12, 0.26, 0.02, 0, -0.5, s * -0.2, 0.01, 0.09, 0.01);
      b.add(G.cyl, m.antler, s * 0.13, 0.3, -0.02, 0, 0.4, s * -0.6, 0.009, 0.08, 0.009);
    }
  },
  apollo(b, m) { // corona de laurel con bayas doradas
    ring(12, 0.108, 0.06, (x, y, z, a) => b.add(G.sph, m.laurel, x, y, z, -a, 0, 0.6, 0.035, 0.012, 0.02));
    ring(4, 0.11, 0.07, (x, y, z) => b.add(G.sph, m.gold, x, y, z, 0, 0, 0, 0.016, 0.016, 0.016));
  },
  hermes(b, m) { // alitas en las sienes
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) b.add(G.box, m.wing, s * (0.12 + k * 0.012), 0.05 + k * 0.025, -0.02 - k * 0.02, 0, 0.3, s * (-0.7 + k * 0.15), 0.012, 0.11 - k * 0.02, 0.04);
  },
  hephaestus(b, m) { // casquete de bronce con brasas
    b.add(G.sph, m.bronze, 0, 0.04, -0.01, 0, 0, 0, 0.24, 0.14, 0.24);
    ring(4, 0.06, 0.12, (x, y, z) => b.add(G.sph, m.ember, x, y, z, 0, 0, 0, 0.025, 0.025, 0.025));
  },
  ares(b, m) { // penacho rojo de crin de caballo
    b.add(G.box, m.red, 0, 0.16, -0.02, 0, 0, 0, 0.03, 0.12, 0.26);
    b.add(G.box, m.red, 0, 0.12, -0.16, 0, 0.6, 0, 0.03, 0.14, 0.06);
  },
  dionysus(b, m) { // corona de hiedra y un racimo
    ring(10, 0.108, 0.06, (x, y, z, a) => b.add(G.sph, m.ivy, x, y, z, -a, 0, 0, 0.04, 0.012, 0.035));
    for (let k = 0; k < 6; k++) b.add(G.sph, m.grape, 0.11 + (k % 2) * 0.015, 0.02 - Math.floor(k / 2) * 0.02, 0.03, 0, 0, 0, 0.018, 0.018, 0.018);
  },
  hera(b, m) { // abanico de plumas de pavo real
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 1.6;
      b.add(G.box, m.teal, Math.sin(a) * 0.08, 0.15 + Math.cos(a) * 0.08, -0.08, 0, -0.3, -a, 0.02, 0.18, 0.006);
      b.add(G.sph, m.purple, Math.sin(a) * 0.16, 0.15 + Math.cos(a) * 0.16, -0.08, 0, 0, 0, 0.018, 0.018, 0.006);
    }
  },
  demeter(b, m) { // espigas de trigo
    ring(7, 0.1, 0.08, (x, y, z) => { b.add(G.box, m.wheat, x, y + 0.04, z, 0, 0, 0, 0.006, 0.1, 0.006); b.add(G.sph, m.wheat, x, y + 0.1, z, 0, 0, 0, 0.012, 0.035, 0.012); });
  },
  aphrodite(b, m) { // corona de rosas
    ring(8, 0.106, 0.065, (x, y, z, a) => b.add(G.sph, a % 2 < 1 ? m.rose : m.pink, x, y, z, 0, 0, 0, 0.028, 0.022, 0.028));
  },
};

// Cabeza y escala según el tipo de enemigo.
function anchor(actor) {
  const r = actor.rig;
  if (!r) return null;
  const n = actor.constructor.name;
  if (n === 'Centaur') return { head: r.man.head, s: 1 };
  if (n === 'Wolf') return { head: r.head, s: 1.05, y: 0.02 };
  if (n === 'Harpy') return { head: r.head, s: 1.1 };
  if (n === 'Boar') return { head: r.head, s: 1.6, y: 0.05, z: 0.1 };
  return r.head ? { head: r.head, s: 1 } : null;
}

const cache = new Map();
export function adorn(actor, regionId) {
  const fn = GEAR[regionId];
  const a = anchor(actor);
  if (!fn || !a?.head || actor.adorned) return;
  actor.adorned = regionId;
  if (!cache.has(regionId)) { const b = new Batch(); fn(b, mats()); cache.set(regionId, b.parts()); }
  const g = new THREE.Group();
  for (const { geo, mat: mm } of cache.get(regionId)) g.add(new THREE.Mesh(geo, mm));
  g.scale.setScalar(a.s);
  g.position.set(0, a.y ?? 0, a.z ?? 0);
  a.head.add(g);
}
