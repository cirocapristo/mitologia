import * as THREE from 'three';
import { taperTube } from './sculpt.js';

// Armas de Roma y del Norte. Misma convención que las griegas (weapons.js):
// se modelan a lo largo de +y desde el puño (y = 0) y el grupo se gira para
// que apunten hacia delante en la mano. Escudos: cara hacia +y (como el aspis).

const mats = new Map();
const M = (k, f) => mats.get(k) ?? mats.set(k, f()).get(k);
const mesh = (g, m) => { const x = new THREE.Mesh(g, m); x.castShadow = true; x.receiveShadow = true; return x; };
const iron = () => M('iron', () => new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 1, roughness: 0.32, envMapIntensity: 1.2 }));
const steel = () => M('steel', () => new THREE.MeshStandardMaterial({ color: 0xd0d6e0, metalness: 1, roughness: 0.2, envMapIntensity: 1.4 }));
const brass = () => M('brass', () => new THREE.MeshStandardMaterial({ color: 0xc8a050, metalness: 1, roughness: 0.3 }));
const wood = () => M('wood', () => new THREE.MeshStandardMaterial({ color: 0x7a5432, roughness: 0.75 }));
const dark = () => M('dwood', () => new THREE.MeshStandardMaterial({ color: 0x4a3018, roughness: 0.7 }));
const bone = () => M('bone', () => new THREE.MeshStandardMaterial({ color: 0xe0d6bc, roughness: 0.6 }));
const leather = () => M('leather', () => new THREE.MeshStandardMaterial({ color: 0x4a2c16, roughness: 0.85 }));

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Hoja plana con perfil (lista de [y, media anchura]) y algo de grosor.
function blade(profile, thick, mat) {
  const sh = new THREE.Shape();
  sh.moveTo(-profile[0][1], profile[0][0]);
  for (const [y, w] of profile) sh.lineTo(-w, y);
  for (let i = profile.length - 1; i >= 0; i--) sh.lineTo(profile[i][1], profile[i][0]);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.6, bevelSize: thick * 0.9, bevelSegments: 1, curveSegments: 4 });
  geo.translate(0, 0, -thick / 2);
  return mesh(geo, mat);
}

function hilt(g, { guard, grip = leather(), pommel = wood(), gripLen = 0.11, guardW = 0.09 }) {
  const gd = mesh(new THREE.BoxGeometry(guardW, 0.028, 0.04), guard ?? wood());
  gd.position.y = 0.075; g.add(gd);
  const gr = mesh(new THREE.CylinderGeometry(0.017, 0.018, gripLen, 10), grip);
  gr.position.y = 0.075 - 0.014 - gripLen / 2; g.add(gr);
  const pm = mesh(new THREE.SphereGeometry(0.026, 10, 8), pommel);
  pm.position.y = 0.075 - 0.028 - gripLen; pm.scale.set(1.2, 0.8, 1); g.add(pm);
}

const hand = (g) => { const o = new THREE.Group(); o.add(g); o.rotation.x = Math.PI / 2; return o; };

// ---------- Roma ----------

// Gladius de tipo Pompeya: hoja recta y ancha, punta triangular corta.
export function gladius() {
  const g = new THREE.Group();
  const b = blade([[0.09, 0.026], [0.42, 0.026], [0.5, 0.012], [0.53, 0.0005]], 0.006, iron());
  g.add(b);
  const fuller = mesh(new THREE.BoxGeometry(0.006, 0.3, 0.012), M('fuller', () => new THREE.MeshStandardMaterial({ color: 0x8a8e96, metalness: 1, roughness: 0.4 })));
  fuller.position.y = 0.26; g.add(fuller);
  hilt(g, { guard: bone(), grip: bone(), pommel: bone(), guardW: 0.085 });
  return hand(g);
}

// Pilum: asta de madera y un vástago de hierro largo y fino con punta piramidal.
export function pilum() {
  const g = new THREE.Group();
  const shaft = mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.25, 8), wood());
  shaft.position.y = 0.2; g.add(shaft);
  const block = mesh(new THREE.BoxGeometry(0.045, 0.1, 0.045), wood());
  block.position.y = 0.85; g.add(block);
  const shank = mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.6, 6), iron());
  shank.position.y = 1.2; g.add(shank);
  const tip = mesh(new THREE.ConeGeometry(0.018, 0.08, 4), iron());
  tip.position.y = 1.54; g.add(tip);
  const butt = mesh(new THREE.ConeGeometry(0.02, 0.06, 6), iron());
  butt.position.y = -0.44; butt.rotation.x = Math.PI; g.add(butt);
  return hand(g);
}

// Pugio: hoja en forma de hoja de árbol con nervio, empuñadura con abultamiento.
export function pugio() {
  const g = new THREE.Group();
  g.add(blade([[0.085, 0.024], [0.14, 0.032], [0.2, 0.024], [0.27, 0.0005]], 0.005, iron()));
  hilt(g, { guard: brass(), grip: dark(), pommel: brass(), gripLen: 0.09, guardW: 0.07 });
  return hand(g);
}

// Securis: hacha de un filo, la de las fasces de los lictores.
export function securis() {
  const g = new THREE.Group();
  const haft = mesh(new THREE.CylinderGeometry(0.019, 0.024, 0.8, 10), wood());
  haft.position.y = 0.3; g.add(haft);
  const sh = new THREE.Shape();
  sh.moveTo(0, -0.04); sh.lineTo(0.1, -0.05); sh.quadraticCurveTo(0.22, -0.14, 0.25, -0.1);
  sh.quadraticCurveTo(0.29, 0, 0.25, 0.1); sh.quadraticCurveTo(0.22, 0.14, 0.1, 0.05); sh.lineTo(0, 0.04);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 10 });
  geo.translate(0, 0, -0.011);
  const head = mesh(geo, iron()); head.position.y = 0.62; g.add(head);
  const eye = mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.09, 12), iron()); eye.position.y = 0.62; g.add(eye);
  // Varillas atadas (un guiño a las fasces).
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, r = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.34, 4), M('birch', () => new THREE.MeshStandardMaterial({ color: 0xc8b48a, roughness: 0.9 })));
    r.position.set(Math.cos(a) * 0.03, 0.25, Math.sin(a) * 0.03); g.add(r);
  }
  const tie = mesh(new THREE.TorusGeometry(0.034, 0.006, 5, 12), M('redtie', () => new THREE.MeshStandardMaterial({ color: 0x8a1a14, roughness: 0.9 })));
  tie.rotation.x = Math.PI / 2; tie.position.y = 0.25; g.add(tie);
  return hand(g);
}

// Scutum: rectangular y curvo, rojo, con los rayos de Júpiter y alas en oro.
export function scutum() {
  const g = new THREE.Group();
  const H = 0.95, W = 0.64, R = 0.55, th = W / R;
  const tex = canvasTex(256, 384, (x, w, h) => {
    x.fillStyle = '#9a1e16'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#e0b850'; x.lineWidth = 10; x.strokeRect(10, 10, w - 20, h - 20);
    x.fillStyle = '#e0b850';
    // Alas y rayos en cruz alrededor del umbo.
    for (const s of [-1, 1]) {
      x.beginPath(); x.moveTo(w / 2, h / 2); x.quadraticCurveTo(w / 2 + s * 90, h / 2 - 70, w / 2 + s * 110, h / 2 - 20); x.quadraticCurveTo(w / 2 + s * 60, h / 2 - 10, w / 2, h / 2); x.fill();
      x.beginPath(); x.moveTo(w / 2, h / 2); x.quadraticCurveTo(w / 2 + s * 90, h / 2 + 70, w / 2 + s * 110, h / 2 + 20); x.quadraticCurveTo(w / 2 + s * 60, h / 2 + 10, w / 2, h / 2); x.fill();
    }
    x.lineWidth = 6; x.strokeStyle = '#e0b850';
    for (const s of [-1, 1]) { x.beginPath(); x.moveTo(w / 2, h / 2 + s * 30); x.lineTo(w / 2 + 12, h / 2 + s * 80); x.lineTo(w / 2 - 12, h / 2 + s * 110); x.lineTo(w / 2, h / 2 + s * 165); x.stroke(); }
  });
  // Panel curvo: trozo de cilindro (eje a lo largo de x), con la cara hacia +y.
  const geo = new THREE.CylinderGeometry(R, R, H, 20, 1, true, -th / 2, th);
  geo.rotateX(Math.PI / 2); // eje del cilindro a lo largo de z (el lado largo)
  geo.rotateZ(Math.PI);     // la cara convexa hacia +y
  geo.translate(0, -R + 0.06, 0);
  const face = mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, side: THREE.DoubleSide }));
  face.userData.painted = true;
  g.add(face);
  const boss = mesh(new THREE.SphereGeometry(0.08, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), iron());
  boss.position.y = 0.06; g.add(boss);
  return g;
}

// ---------- El Norte ----------

// Espada tipo Ulfberht: hoja larga con acanaladura, pomo de lóbulos.
export function ulfberht() {
  const g = new THREE.Group();
  g.add(blade([[0.09, 0.025], [0.6, 0.021], [0.7, 0.012], [0.74, 0.0005]], 0.006, steel()));
  const fuller = mesh(new THREE.BoxGeometry(0.008, 0.48, 0.012), M('nfuller', () => new THREE.MeshStandardMaterial({ color: 0x9098a4, metalness: 1, roughness: 0.35 })));
  fuller.position.y = 0.36; g.add(fuller);
  hilt(g, { guard: brass(), grip: leather(), pommel: brass(), guardW: 0.12, gripLen: 0.1 });
  return hand(g);
}

// Hacha danesa: hoja ancha y fina en un mango muy largo.
export function daneAxe() {
  const g = new THREE.Group();
  const haft = mesh(new THREE.CylinderGeometry(0.018, 0.024, 1.25, 10), wood());
  haft.position.y = 0.45; g.add(haft);
  const sh = new THREE.Shape();
  sh.moveTo(0, -0.035); sh.lineTo(0.08, -0.04); sh.quadraticCurveTo(0.16, -0.2, 0.22, -0.2);
  sh.quadraticCurveTo(0.27, 0, 0.22, 0.16); sh.quadraticCurveTo(0.15, 0.12, 0.08, 0.04); sh.lineTo(0, 0.035);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.01, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1, curveSegments: 12 });
  geo.translate(0, 0, -0.005);
  const head = mesh(geo, steel()); head.position.y = 1.0; g.add(head);
  return hand(g);
}

// Seax: cuchillo largo de un filo, lomo quebrado.
export function seax() {
  const g = new THREE.Group();
  const sh = new THREE.Shape();
  sh.moveTo(-0.014, 0.085); sh.lineTo(-0.016, 0.26); sh.lineTo(0.0, 0.33); sh.lineTo(0.022, 0.2); sh.lineTo(0.02, 0.085);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 1 });
  geo.translate(0, 0, -0.003);
  g.add(mesh(geo, steel()));
  const grip = mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.12, 8), M('antlerGrip', () => new THREE.MeshStandardMaterial({ color: 0xc8b898, roughness: 0.6 })));
  grip.position.y = 0.02; g.add(grip);
  const cap = mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.02, 8), brass()); cap.position.y = 0.085; g.add(cap);
  return hand(g);
}

// Spjót: lanza de punta ancha en forma de hoja, con alas en el cubo.
export function spjot() {
  const g = new THREE.Group();
  const shaft = mesh(new THREE.CylinderGeometry(0.017, 0.021, 1.8, 8), wood());
  shaft.position.y = 0.45; g.add(shaft);
  const head = blade([[0, 0.012], [0.08, 0.03], [0.2, 0.022], [0.3, 0.0005]], 0.006, steel());
  head.position.y = 1.35; g.add(head);
  for (const s of [1, -1]) { const w = mesh(new THREE.BoxGeometry(0.05, 0.015, 0.008), steel()); w.position.set(s * 0.03, 1.35, 0); g.add(w); }
  return hand(g);
}

// Martillo de guerra: cabeza de acero grande, mango corto envuelto en cuero.
export function warHammer() {
  const g = new THREE.Group();
  const haft = mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.55, 10), wood());
  haft.position.y = 0.2; g.add(haft);
  const wrap = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.15, 10), leather()); wrap.position.y = 0.0; g.add(wrap);
  const head = mesh(new THREE.BoxGeometry(0.22, 0.12, 0.12), steel()); head.position.y = 0.48; g.add(head);
  for (const s of [1, -1]) { const k = mesh(new THREE.BoxGeometry(0.02, 0.14, 0.14), brass()); k.position.set(s * 0.11, 0.48, 0); g.add(k); }
  // Un nudo trenzado en la cara, al estilo de Urnes.
  const knot = mesh(new THREE.TorusKnotGeometry(0.03, 0.006, 40, 5, 2, 3), brass()); knot.position.set(0, 0.48, 0.062); knot.scale.z = 0.3; g.add(knot);
  return hand(g);
}

// Escudo redondo de tablas de tilo pintadas, borde de cuero y umbo de hierro.
export function roundShield(R = 0.45) {
  const g = new THREE.Group();
  const tex = canvasTex(256, 256, (x, w) => {
    const cols = ['#b83a22', '#e8dcc0'];
    for (let i = 0; i < 8; i++) {
      x.fillStyle = cols[i % 2];
      x.beginPath(); x.moveTo(w / 2, w / 2); x.arc(w / 2, w / 2, w / 2, (i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2); x.fill();
    }
    x.strokeStyle = 'rgba(40,24,10,0.35)'; x.lineWidth = 2;
    for (let k = 0; k < w; k += 26) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, w); x.stroke(); } // tablas
  });
  const face = mesh(new THREE.CylinderGeometry(R, R, 0.02, 40), [
    M('rimLeather', () => new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.8 })),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }),
    M('shieldBack', () => new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.9 })),
  ]);
  face.userData.painted = true;
  face.position.y = 0.04;
  g.add(face);
  const rim = mesh(new THREE.TorusGeometry(R, 0.012, 6, 40), M('rimLeather', () => null)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.04; g.add(rim);
  const boss = mesh(new THREE.SphereGeometry(0.08, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), iron()); boss.position.y = 0.05; g.add(boss);
  return g;
}

// Arco largo de tejo: una sola pieza en D, con la albura clara por delante.
export function yewBow() {
  const g = new THREE.Group();
  const limb = (s) => [[0, 0], [0.01, s * 0.2], [0.04, s * 0.45], [0.08, s * 0.7], [0.1, s * 0.82]].map(([x, y]) => [x - 0.05, y, 0]);
  const yew = M('yew', () => new THREE.MeshStandardMaterial({ color: 0xc08040, roughness: 0.55 }));
  for (const s of [1, -1]) g.add(mesh(taperTube(limb(s), 0.016, 0.006, 24, 8), yew));
  const grip = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 10), leather()); grip.position.x = -0.05; g.add(grip);
  const str = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 1.64, 4), M('string', () => new THREE.MeshStandardMaterial({ color: 0xe2d6b8, roughness: 0.9 })));
  str.position.x = 0.05; g.add(str);
  return g;
}

// Modelo por objeto (para la mano, los iconos y lo que cae al suelo).
export const REALM_MODELS = {
  gladius, pilum, pugio, securis, scutum,
  ulfberht, hacha_danesa: daneAxe, seax, spjot, martillo: warHammer, escudo_redondo: () => roundShield(), arco_tejo: yewBow,
};
// Arma que usa cada objeto (para saber en qué mano y cómo se lleva).
export const REALM_SLOT = {
  gladius: 'sword', securis: 'axe', scutum: 'shield', pilum: 'spear', pugio: 'dagger',
  ulfberht: 'sword', hacha_danesa: 'axe', escudo_redondo: 'shield', spjot: 'spear', seax: 'dagger', martillo: 'club', arco_tejo: 'bow',
};
