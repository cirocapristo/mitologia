import * as THREE from 'three';
import { Assets } from '../world/assets.js';
import { REALM_MODELS } from './realmWeapons.js';
import { pickModel, heraclesClub, arrowModel, shovelModel, hatchetModel, spearModel, daggerModel, xiphos, labrysModel, recurveBow, aspis } from './weapons.js';

// Modelos 3D de los materiales y objetos fabricados: los que saltan al talar o
// picar (y vuelan hacia ti) y los que se fotografían para los iconos del zurrón.

const mats = new Map();
const M = (k, f) => mats.get(k) ?? mats.set(k, f()).get(k);
const mesh = (g, m) => { const x = new THREE.Mesh(g, m); x.castShadow = true; return x; };

// Anillos de crecimiento para la cara cortada del tronco.
function ringsTexture() {
  return M('ringsTex', () => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grd.addColorStop(0, '#c8a070'); grd.addColorStop(0.85, '#b88a58'); grd.addColorStop(0.9, '#5a3a20'); grd.addColorStop(1, '#3a2614');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    for (let r = 4; r < 56; r += 3 + Math.random() * 3) {
      g.strokeStyle = `rgba(90,58,30,${0.25 + Math.random() * 0.3})`; g.lineWidth = 1 + Math.random();
      g.beginPath(); g.ellipse(64 + Math.random(), 64, r, r * (0.96 + Math.random() * 0.06), 0, 0, 7); g.stroke();
    }
    // Grietas radiales de secado.
    g.strokeStyle = 'rgba(40,24,10,0.6)';
    for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28; g.beginPath(); g.moveTo(64 + Math.cos(a) * 10, 64 + Math.sin(a) * 10); g.lineTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); g.stroke(); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

const bark = () => M('bark', () => {
  const t = Assets.textures.brownBark;
  return new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1 });
});
const ends = () => M('ends', () => new THREE.MeshStandardMaterial({ map: ringsTexture(), roughness: 0.9 }));
const rock = () => Assets.models.boulder.material;
const marble = () => Assets.materials.marble;
const straw = () => M('straw', () => new THREE.MeshStandardMaterial({ color: 0xc8b078, roughness: 0.9 }));
const rope = () => M('rope', () => new THREE.MeshStandardMaterial({ color: 0xb09a6a, roughness: 0.95 }));
const glossy = (color, k) => M(k, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 }));

// Tronco cortado: corteza en el costado, anillos en los cortes.
export function logModel(len = 0.55, r = 0.1) {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(r, r * 1.08, len, 14, 1);
  // Corteza irregular.
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(a * 5 + p.getY(i) * 9) * 0.05;
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.2, uv.getY(i) * len * 1.5);
  g.add(mesh(geo, [bark(), ends(), ends()]));
  g.rotation.z = Math.PI / 2;
  const o = new THREE.Group();
  o.add(g);
  return o;
}

function rockChunk(s, mat) {
  const m = mesh(Assets.models.boulder.geometry, mat);
  m.scale.setScalar(s);
  return m;
}

function knap(color, key, s = 1) {
  const g = new THREE.IcosahedronGeometry(0.08 * s, 1).toNonIndexed();
  const p = g.attributes.position;
  for (let t = 0; t < p.count; t += 3) {
    const k = 0.85 + Math.random() * 0.25;
    for (let j = 0; j < 3; j++) p.setXYZ(t + j, p.getX(t + j) * k * 1.4, p.getY(t + j) * k * 0.6, p.getZ(t + j) * k);
  }
  g.computeVertexNormals();
  return mesh(g, glossy(color, key));
}

const MODELS = {
  madera: () => logModel(),
  palo: () => {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const s = mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.6, 6), bark());
      s.rotation.set(Math.PI / 2, 0, (i - 1) * 0.25);
      s.position.set((i - 1) * 0.03, i === 1 ? 0.025 : 0, 0);
      g.add(s);
    }
    return g;
  },
  fibra: () => {
    // Haz de fibras de corteza (líber) atado por el centro.
    const g = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const f = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.42 + Math.random() * 0.1, 4), straw());
      f.rotation.set(Math.PI / 2 + (Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3);
      f.position.set((Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.03, 0);
      g.add(f);
    }
    const tie = mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 14), rope());
    g.add(tie);
    return g;
  },
  cuerda: () => {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const t = mesh(new THREE.TorusGeometry(0.09 - i * 0.004, 0.012, 8, 24), rope());
      t.rotation.x = Math.PI / 2;
      t.position.y = i * 0.022;
      g.add(t);
    }
    return g;
  },
  resina: () => {
    const m = mesh(new THREE.IcosahedronGeometry(0.06, 2), M('resin', () => new THREE.MeshPhysicalMaterial({ color: 0xd88a1a, roughness: 0.12, clearcoat: 1, emissive: 0x4a2000, emissiveIntensity: 0.4 })));
    m.scale.set(1.2, 0.8, 1);
    return m;
  },
  piedra: () => rockChunk(0.14, rock()),
  marmol: () => rockChunk(0.14, marble()),
  pedernal: () => knap(0x5a4e44, 'flint'),
  obsidiana: () => knap(0x08060c, 'obsidian'),
  // Mena de hierro: piedra rojiza de óxido con vetas oscuras.
  hierro: () => {
    const g = new THREE.Group();
    g.add(rockChunk(0.11, M('ironOre', () => new THREE.MeshStandardMaterial({ color: 0x7a4a34, metalness: 0.4, roughness: 0.7 }))));
    for (let i = 0; i < 3; i++) {
      const p = rockChunk(0.04, M('magnetite', () => new THREE.MeshStandardMaterial({ color: 0x2a2a2e, metalness: 0.8, roughness: 0.4 })));
      p.position.set(Math.cos(i * 2.1) * 0.06, 0.03 + i * 0.01, Math.sin(i * 2.1) * 0.06);
      g.add(p);
    }
    return g;
  },
  // Barra de acero.
  acero: () => {
    const m = mesh(new THREE.BoxGeometry(0.22, 0.04, 0.06), M('steelBar', () => new THREE.MeshStandardMaterial({ color: 0xb8c0cc, metalness: 1, roughness: 0.25 })));
    return m;
  },
  // Piel curtida, enrollada y atada.
  cuero: () => {
    const g = new THREE.Group();
    const roll = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 12), M('hide', () => new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.9 })));
    roll.rotation.z = Math.PI / 2;
    g.add(roll);
    for (const x of [-0.07, 0.07]) { const t = mesh(new THREE.TorusGeometry(0.062, 0.008, 5, 12), rope()); t.rotation.y = Math.PI / 2; t.position.x = x; g.add(t); }
    return g;
  },
  // Rama dorada de la Sibila.
  rama_dorada: () => {
    const g = new THREE.Group(), gold = M('goldBough', () => new THREE.MeshStandardMaterial({ color: 0xffc850, metalness: 1, roughness: 0.25, emissive: 0x6a4a00 }));
    const stem = mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.4, 5), gold); stem.position.y = 0.2; g.add(stem);
    for (let i = 0; i < 8; i++) { const l = mesh(new THREE.SphereGeometry(0.03, 6, 4).scale(1, 0.25, 2), gold); l.position.set(Math.cos(i * 2.3) * 0.04, 0.12 + i * 0.035, Math.sin(i * 2.3) * 0.04); l.rotation.y = i * 2.3; g.add(l); }
    return g;
  },
  // Penates: dos figurillas de terracota.
  penates: () => {
    const g = new THREE.Group(), tc = M('terracotta', () => new THREE.MeshStandardMaterial({ color: 0xb8683e, roughness: 0.85 }));
    for (const x of [-0.05, 0.05]) {
      const b = mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.14, 8), tc); b.position.set(x, 0.07, 0); g.add(b);
      const h = mesh(new THREE.SphereGeometry(0.025, 8, 6), tc); h.position.set(x, 0.16, 0); g.add(h);
    }
    return g;
  },
  // Gjallarhorn.
  cuerno: () => {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector3(Math.sin(t * 2.2) * 0.14, t * 0.36, 0)); }
    return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.035, 8), M('hornM', () => new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.45 })));
  },
  // Andvaranaut.
  anillo: () => mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 20), M('ringGold', () => new THREE.MeshStandardMaterial({ color: 0xffd36a, metalness: 1, roughness: 0.2, emissive: 0x4a3000 }))),
  // Pepita de cobre con pátina verde (malaquita).
  cobre: () => {
    const g = new THREE.Group();
    g.add(rockChunk(0.11, M('copper', () => new THREE.MeshStandardMaterial({ color: 0xc06a38, metalness: 0.9, roughness: 0.38 }))));
    for (let i = 0; i < 3; i++) {
      const p = rockChunk(0.045, M('malachite', () => new THREE.MeshStandardMaterial({ color: 0x2f8a5a, roughness: 0.7 })));
      p.position.set(Math.cos(i * 2.1) * 0.06, 0.03 + i * 0.01, Math.sin(i * 2.1) * 0.06);
      g.add(p);
    }
    return g;
  },
  // Casiterita: cristales oscuros, pesados y brillantes.
  estano: () => {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const k = knap(0x2a2420, 'cassiterite', 0.55);
      k.position.set(Math.cos(i * 1.7) * 0.05, i * 0.012, Math.sin(i * 1.7) * 0.05);
      k.rotation.set(i, i * 2, 0);
      g.add(k);
    }
    return g;
  },
  bronce: () => {
    // Lingote de bronce «piel de buey» en miniatura.
    const sh = new THREE.Shape();
    sh.moveTo(-0.1, -0.06); sh.quadraticCurveTo(0, -0.04, 0.1, -0.06); sh.quadraticCurveTo(0.08, 0, 0.1, 0.06);
    sh.quadraticCurveTo(0, 0.04, -0.1, 0.06); sh.quadraticCurveTo(-0.08, 0, -0.1, -0.06);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 });
    geo.rotateX(-Math.PI / 2);
    return mesh(geo, M('ingot', () => new THREE.MeshStandardMaterial({ color: 0xc08040, metalness: 1, roughness: 0.4 })));
  },
  espada: () => xiphos(),
  labrys: () => labrysModel(),
  arco: () => recurveBow(),
  escudo: () => aspis(),
  pico_piedra: () => pickModel(1),
  pico_bronce: () => pickModel(2),
  clava: () => heraclesClub(),
  pala_piedra: () => shovelModel(1),
  pala_bronce: () => shovelModel(2),
  hacha_piedra: () => hatchetModel(1),
  hacha_bronce: () => hatchetModel(2),
  lanza: () => spearModel(),
  daga_obsidiana: () => daggerModel(),
  arcilla: () => {
    const m = mesh(new THREE.IcosahedronGeometry(0.08, 2), M('clay', () => new THREE.MeshStandardMaterial({ color: 0xa8603c, roughness: 0.95 })));
    m.scale.set(1.2, 0.75, 1);
    return m;
  },
  teja: () => {
    // Teja curva (imbrex) de barro cocido.
    const g = new THREE.CylinderGeometry(0.07, 0.08, 0.3, 12, 1, true, 0, Math.PI);
    g.rotateZ(Math.PI / 2);
    const m = mesh(g, M('tileM', () => new THREE.MeshStandardMaterial({ color: 0xc0623e, roughness: 0.7, side: THREE.DoubleSide })));
    return m;
  },
  flecha_obsidiana: () => arrowModel('obsidian'),
  flecha_ignea: () => arrowModel('fire'),
  flecha_hidra: () => arrowModel('hydra'),
};

Object.assign(MODELS, REALM_MODELS); // armas de Roma y del Norte

export function hasItemModel(id) { return !!MODELS[id]; }
export function itemModel(id) { return MODELS[id]?.() ?? null; }
