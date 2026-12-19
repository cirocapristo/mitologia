import * as THREE from 'three';
import { taperTube } from './sculpt.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Armas griegas con algo más de verdad: xiphos de hoja de laurel con nervio
// central, aspis (escudo hoplita) de bronce con su emblema pintado (episema)
// y el asa por dentro, arco compuesto recurvado y labrys cretense.

const mats = new Map();
const M = (key, make) => mats.get(key) ?? mats.set(key, make()).get(key);
const iron = () => M('iron', () => new THREE.MeshStandardMaterial({ color: 0xc4c8cc, metalness: 1, roughness: 0.26, envMapIntensity: 1.3 }));
const bronze = () => M('bronze', () => new THREE.MeshStandardMaterial({ color: 0xc08a48, metalness: 1, roughness: 0.32, envMapIntensity: 1.3 }));
const wood = () => M('wood', () => new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xffffff, roughness: 0.75 }));
const leather = () => M('leather', () => new THREE.MeshStandardMaterial({ map: wrapTexture(), bumpMap: wrapTexture(), bumpScale: 2, roughness: 0.8 }));
const cord = () => M('cord', () => new THREE.MeshStandardMaterial({ color: 0xe2d6b8, roughness: 0.9 }));
const horn = () => M('horn', () => new THREE.MeshStandardMaterial({ map: woodTexture('#3a2414', '#1e120a'), roughness: 0.5 }));

const mesh = (g, m) => { const x = new THREE.Mesh(g, m); x.castShadow = true; x.receiveShadow = true; return x; };

function canvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const texs = new Map();
function woodTexture(a = '#7a5432', b = '#4a3018') {
  return texs.get('wood' + a) ?? texs.set('wood' + a, canvas(128, (g, S) => {
    g.fillStyle = a; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = b; g.globalAlpha = 0.15 + Math.random() * 0.3; g.lineWidth = 1 + Math.random() * 2;
      const x = Math.random() * S;
      g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, S * 0.3, x - 6, S * 0.6, x + 2, S); g.stroke();
    }
    g.globalAlpha = 1;
  })).get('wood' + a);
}

function wrapTexture() {
  // Tira de cuero enrollada en diagonal.
  return texs.get('wrap') ?? texs.set('wrap', canvas(64, (g, S) => {
    g.fillStyle = '#4a2c16'; g.fillRect(0, 0, S, S);
    for (let k = -S; k < S * 2; k += 10) {
      g.strokeStyle = '#2a180a'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, k); g.lineTo(S, k + S * 0.35); g.stroke();
      g.strokeStyle = 'rgba(255,220,180,0.12)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, k + 4); g.lineTo(S, k + 4 + S * 0.35); g.stroke();
    }
  })).get('wrap');
}

// ---------- Xiphos ----------
function bladeGeometry(L) {
  const rings = 28, pos = [];
  const ring = (t) => {
    let w = 0.019 + 0.012 * Math.pow(Math.sin(Math.PI * THREE.MathUtils.clamp((t - 0.12) / 0.78, 0, 1)), 1.2);
    if (t < 0.12) w = 0.021 - t * 0.016;                    // talón algo más ancho que la cintura
    if (t > 0.72) w *= Math.sqrt(Math.max(0, (1 - t) / 0.28));
    const h = 0.0058 * (1 - 0.55 * t);
    // Diamante con biseles: filo, bisel, nervio central.
    return [[-w, 0], [-w * 0.42, h * 0.8], [0, h], [w * 0.42, h * 0.8], [w, 0], [w * 0.42, -h * 0.8], [0, -h], [-w * 0.42, -h * 0.8]];
  };
  const R = [];
  for (let i = 0; i <= rings; i++) { const t = i / rings; R.push({ y: 0.1 + t * L, p: ring(t) }); }
  for (let i = 0; i < rings; i++) for (let k = 0; k < 8; k++) {
    const a = R[i], b = R[i + 1], k2 = (k + 1) % 8;
    const v = (r, j) => [r.p[j][0], r.y, r.p[j][1]];
    pos.push(...v(a, k), ...v(b, k), ...v(a, k2), ...v(b, k), ...v(b, k2), ...v(a, k2));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals(); // sin índices: aristas vivas en el filo y el nervio
  return g;
}

export function xiphos(L = 0.62) {
  const w = new THREE.Group();
  const blade = mesh(bladeGeometry(L), iron());
  // Guarda en media luna de bronce.
  const gs = new THREE.Shape();
  gs.moveTo(-0.058, 0.004);
  gs.quadraticCurveTo(0, -0.026, 0.058, 0.004);
  gs.lineTo(0.052, 0.02);
  gs.quadraticCurveTo(0, 0.0, -0.052, 0.02);
  gs.closePath();
  const gg = new THREE.ExtrudeGeometry(gs, { depth: 0.026, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 8 });
  gg.translate(0, 0.078, -0.013);
  const guard = mesh(gg, bronze());
  // Empuñadura de madera forrada de cuero, abombada en el centro.
  const grip = mesh(new THREE.LatheGeometry([[0.013, -0.03], [0.016, 0.0], [0.0175, 0.03], [0.016, 0.06], [0.013, 0.085]].map(([r, y]) => new THREE.Vector2(r, y)), 10), leather());
  // Pomo en forma de seta.
  const pommel = mesh(new THREE.LatheGeometry([[0.001, -0.062], [0.018, -0.06], [0.026, -0.05], [0.024, -0.04], [0.012, -0.032], [0.01, -0.028]].map(([r, y]) => new THREE.Vector2(r, y)), 14), bronze());
  w.add(blade, guard, grip, pommel);
  for (const x of [-0.035, 0.035]) {
    const rivet = mesh(new THREE.SphereGeometry(0.0045, 6, 4), bronze());
    rivet.position.set(x, 0.09, 0.015);
    w.add(rivet);
  }
  return w;
}

// ---------- Aspis ----------
// Emblemas pintados en figuras negras: cada héroe lleva el suyo.
export const EMBLEM = {
  teseo: 'labyrinth', heracles: 'club', aquiles: 'sun', odiseo: 'dolphin', hipolita: 'crescent', atalanta: 'crescent',
  perseo: 'gorgon', jason: 'snake', medea: 'snake', orfeo: 'lyre', diomedes: 'star', zeus: 'star', hombre: 'lambda', joven: 'lambda',
};

// Color del campo pintado según el emblema (figuras negras sobre ocre, crema o rojo).
export const shieldField = (emblem) => (['labyrinth', 'gorgon', 'sun', 'lyre'].includes(emblem) ? '#c8a26a' : emblem === 'dolphin' || emblem === 'crescent' ? '#d8c8a0' : '#8a2c18');

function emblemTexture(kind, field) {
  const key = 'emb' + kind + field;
  if (texs.has(key)) return texs.get(key);
  const t = canvas(512, (g, S) => {
    const c = S / 2;
    g.fillStyle = field; g.fillRect(0, 0, S, S);
    // Pátina y desconchones.
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,240,210'},${Math.random() * 0.06})`; g.fillRect(Math.random() * S, Math.random() * S, 2 + Math.random() * 5, 1 + Math.random() * 3); }
    g.strokeStyle = '#e8d8b0'; g.lineWidth = 6;
    g.beginPath(); g.arc(c, c, S * 0.47, 0, Math.PI * 2); g.stroke();
    const ink = '#15100c';
    g.fillStyle = ink; g.strokeStyle = ink; g.lineCap = 'round'; g.lineJoin = 'round';
    const P = (x, y) => [c + x * S * 0.36, c - y * S * 0.36];
    const path = (pts, close = true) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...P(...p)) : g.moveTo(...P(...p)))); if (close) g.closePath(); };
    switch (kind) {
      case 'labyrinth': { // meandro en espiral cuadrada: el laberinto de Dédalo
        g.lineWidth = S * 0.05;
        const pts = [[0, 0]];
        let x = 0, y = 0, len = 0.17, dir = 0;
        for (let i = 0; i < 11; i++) {
          x += [1, 0, -1, 0][dir] * len; y += [0, 1, 0, -1][dir] * len;
          pts.push([x, y]); dir = (dir + 1) % 4; if (i % 2) len += 0.17;
        }
        path(pts.map(([a, b]) => [Math.max(-0.92, Math.min(0.92, a)), Math.max(-0.92, Math.min(0.92, b))]), false); g.stroke();
        break;
      }
      case 'club': { // la maza de acebuche de Heracles
        g.beginPath();
        g.moveTo(...P(-0.08, -0.85)); g.lineTo(...P(0.08, -0.85));
        g.quadraticCurveTo(...P(0.2, 0.2), ...P(0.3, 0.75));
        g.quadraticCurveTo(...P(0, 0.98), ...P(-0.3, 0.75));
        g.quadraticCurveTo(...P(-0.2, 0.2), ...P(-0.08, -0.85));
        g.fill();
        g.fillStyle = field;
        for (const [x, y] of [[0.12, 0.5], [-0.15, 0.3], [0.05, 0.05], [-0.06, 0.68]]) { g.beginPath(); g.arc(...P(x, y), S * 0.018, 0, Math.PI * 2); g.fill(); }
        break;
      }
      case 'sun': {
        g.beginPath(); g.arc(c, c, S * 0.12, 0, Math.PI * 2); g.fill();
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2, r0 = 0.42, r1 = i % 2 ? 0.75 : 0.92;
          path([[Math.cos(a - 0.09) * r0, Math.sin(a - 0.09) * r0], [Math.cos(a) * r1, Math.sin(a) * r1], [Math.cos(a + 0.09) * r0, Math.sin(a + 0.09) * r0]]); g.fill();
        }
        break;
      }
      case 'dolphin': { // el delfín del escudo de Odiseo
        g.beginPath();
        g.moveTo(...P(-0.85, 0.05));
        g.bezierCurveTo(...P(-0.5, 0.55), ...P(0.3, 0.6), ...P(0.7, 0.15));
        g.lineTo(...P(0.92, 0.12)); g.lineTo(...P(0.72, 0.02));
        g.bezierCurveTo(...P(0.3, -0.25), ...P(-0.3, -0.2), ...P(-0.62, -0.02));
        g.lineTo(...P(-0.85, -0.35)); g.lineTo(...P(-0.72, 0.02)); g.lineTo(...P(-0.92, 0.3));
        g.closePath(); g.fill();
        path([[-0.05, 0.45], [0.12, 0.78], [0.18, 0.42]]); g.fill();     // aleta dorsal
        path([[0.0, -0.12], [-0.12, -0.42], [0.18, -0.15]]); g.fill();   // aleta pectoral
        g.fillStyle = field; g.beginPath(); g.arc(...P(0.5, 0.2), S * 0.014, 0, Math.PI * 2); g.fill();
        break;
      }
      case 'crescent': {
        g.beginPath(); g.arc(c, c, S * 0.3, 0, Math.PI * 2); g.fill();
        g.fillStyle = field; g.beginPath(); g.arc(c + S * 0.11, c - S * 0.05, S * 0.26, 0, Math.PI * 2); g.fill();
        break;
      }
      case 'gorgon': { // gorgoneion: la cabeza de Medusa
        g.lineWidth = S * 0.02;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          g.beginPath();
          for (let k = 0; k <= 10; k++) { const r = 0.42 + k * 0.05, aa = a + Math.sin(k * 1.3) * 0.12; const p = P(Math.cos(aa) * r, Math.sin(aa) * r); k ? g.lineTo(...p) : g.moveTo(...p); }
          g.stroke();
        }
        g.beginPath(); g.arc(c, c, S * 0.16, 0, Math.PI * 2); g.fill();
        g.fillStyle = field;
        for (const x of [-0.17, 0.17]) { g.beginPath(); g.arc(...P(x, 0.1), S * 0.04, 0, Math.PI * 2); g.fill(); }
        g.fillRect(c - S * 0.08, c + S * 0.06, S * 0.16, S * 0.03);
        g.fillStyle = '#8a1a10'; path([[-0.05, -0.2], [0, -0.42], [0.05, -0.2]]); g.fill(); // la lengua fuera
        break;
      }
      case 'snake': { // la serpiente (los espartos nacieron de los dientes del dragón)
        g.lineWidth = S * 0.085;
        g.beginPath();
        for (let k = 0; k <= 40; k++) { const t = k / 40, p = P(-0.8 + t * 1.5, Math.sin(t * Math.PI * 2.5) * 0.5 * (1 - t * 0.4)); k ? g.lineTo(...p) : g.moveTo(...p); }
        g.stroke();
        g.beginPath(); g.ellipse(...P(0.76, 0.3), S * 0.09, S * 0.06, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#8a1a10'; g.lineWidth = S * 0.012; path([[0.86, 0.3], [0.97, 0.34], [1.0, 0.3], [0.97, 0.26]], false); g.stroke();
        break;
      }
      case 'lyre': {
        g.lineWidth = S * 0.045;
        g.beginPath(); g.moveTo(...P(-0.45, 0.7)); g.bezierCurveTo(...P(-0.6, 0.0), ...P(-0.4, -0.55), ...P(0, -0.55));
        g.bezierCurveTo(...P(0.4, -0.55), ...P(0.6, 0.0), ...P(0.45, 0.7)); g.stroke();
        path([[-0.5, 0.55], [0.5, 0.55]], false); g.stroke();
        g.lineWidth = S * 0.01;
        for (let i = -2; i <= 2; i++) { path([[i * 0.08, 0.55], [i * 0.06, -0.5]], false); g.stroke(); }
        break;
      }
      case 'star': {
        g.beginPath();
        for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 0.3 : 0.85; const p = P(Math.cos(a) * r, Math.sin(a) * r); i ? g.lineTo(...p) : g.moveTo(...p); }
        g.closePath(); g.fill();
        break;
      }
      default: { // lambda: el escudo de Lacedemonia
        g.lineWidth = S * 0.09;
        path([[-0.55, -0.7], [0, 0.72], [0.55, -0.7]], false); g.stroke();
      }
    }
  });
  texs.set(key, t);
  return t;
}

// El torno de three orienta las caras según el orden del perfil: se da de fuera hacia el eje.
const lathe = (pts, segs = 40) => new THREE.LatheGeometry([...pts].reverse().map(([r, y]) => new THREE.Vector2(r, y)), segs);

export function aspis(emblem = 'lambda', field = '#8a2c18', R = 0.43) {
  const g = new THREE.Group();
  const k = R / 0.43;
  // Cara abombada (pintada), borde de bronce plano (ítys) y el cuenco interior de madera.
  const faceProf = [[0.0005, 0.088], [0.08, 0.086], [0.16, 0.078], [0.24, 0.066], [0.31, 0.05], [0.36, 0.034], [0.385, 0.024]].map(([r, y]) => [r * k, y * k]);
  const face = lathe(faceProf, 48);
  const p = face.attributes.position, uv = face.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / (2 * 0.395 * k), 0.5 - p.getZ(i) / (2 * 0.395 * k));
  const faceMat = new THREE.MeshStandardMaterial({ map: emblemTexture(emblem, field), roughness: 0.55, metalness: 0.05 });
  const faceMesh = mesh(face, faceMat);
  faceMesh.userData.painted = true;
  const rim = mesh(lathe([[0.383, 0.026], [0.395, 0.026], [0.43, 0.014], [0.438, 0.004], [0.434, -0.006], [0.41, -0.008], [0.385, -0.002]].map(([r, y]) => [r * k, y * k]), 48), bronze());
  const back = mesh(lathe([[0.385, -0.002], [0.33, 0.026], [0.24, 0.048], [0.12, 0.062], [0.0005, 0.066]].map(([r, y]) => [r * k, y * k]), 32), wood());
  g.add(faceMesh, rim, back);
  // Asas: el porpax (brazalera de bronce en el centro) y la antilabe (cuerda junto al borde).
  const porpax = mesh(new THREE.TorusGeometry(0.06 * k, 0.012 * k, 6, 16, Math.PI), bronze());
  porpax.rotation.set(0, 0, Math.PI); // medio aro hacia dentro del cuenco
  porpax.position.y = 0.064 * k;
  const antilabe = mesh(new THREE.TorusGeometry(0.035 * k, 0.006 * k, 5, 12, Math.PI), cord());
  antilabe.rotation.set(0, Math.PI / 2, Math.PI);
  antilabe.position.set(0.31 * k, 0.03 * k, 0);
  g.add(porpax, antilabe);
  return g;
}

// ---------- Arco compuesto recurvado (escita) ----------
export function recurveBow() {
  const g = new THREE.Group();
  const limb = (s) => [[0, 0], [0.005, s * 0.08], [0.05, s * 0.24], [0.12, s * 0.4], [0.17, s * 0.5], [0.155, s * 0.56]].map(([x, y]) => [x - 0.06, y, 0]);
  for (const s of [1, -1]) g.add(mesh(taperTube(limb(s), 0.017, 0.006, 24, 8), horn()));
  // Puños de cuero y puntas de hueso.
  const grip = mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.13, 10), leather());
  grip.position.x = -0.06;
  g.add(grip);
  for (const s of [1, -1]) {
    const tip = mesh(new THREE.SphereGeometry(0.009, 6, 5), cord());
    tip.position.set(0.155 - 0.06, s * 0.56, 0);
    g.add(tip);
  }
  // Cuerda tensa de punta a punta (pegada a la curva de las palas).
  const str = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 1.12, 4), cord());
  str.position.x = 0.105;
  g.add(str);
  return g;
}

// ---------- Labrys ----------
export function labrysModel(scale = 1) {
  const axe = new THREE.Group();
  const haft = mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.0, 10), wood());
  haft.position.y = 0.38;
  axe.add(haft);
  for (const y of [-0.08, 0.02]) {
    const band = mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.05, 10), leather());
    band.position.y = y;
    axe.add(band);
  }
  for (const side of [-1, 1]) {
    // Hoja en media luna: cuello estrecho junto al mango y filo muy abierto.
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.07);
    sh.quadraticCurveTo(side * 0.1, -0.06, side * 0.18, -0.15);
    sh.lineTo(side * 0.3, -0.27);
    sh.quadraticCurveTo(side * 0.44, 0, side * 0.3, 0.27);
    sh.lineTo(side * 0.18, 0.15);
    sh.quadraticCurveTo(side * 0.1, 0.06, 0, 0.07);
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.014, bevelSegments: 2, curveSegments: 12 });
    geo.translate(0, 0, -0.008);
    const blade = mesh(geo, bronze());
    blade.position.y = 0.76;
    axe.add(blade);
  }
  // Manguito central y remate.
  const socket = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.17, 12), bronze());
  socket.position.y = 0.76;
  const cap = mesh(new THREE.SphereGeometry(0.035, 10, 8), bronze());
  cap.position.y = 0.88;
  axe.add(socket, cap);
  axe.scale.setScalar(scale);
  axe.rotation.x = Math.PI / 2;
  return axe;
}

// ---------- Astas: dory, tridente, bidente ----------
// Asta de fresno (vertical, centrada en el origen) con un remate arriba.
function shaft(len, top, woodMat = wood()) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.017, 0.021, len, 8), woodMat));
  // Agarre forrado en el centro.
  const grip = mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.26, 8), leather());
  g.add(grip);
  if (top) { top.position.y = len / 2; g.add(top); }
  g.userData.staff = true;
  return g;
}

// Punta de hoja de laurel con nervio, y su cubo de enmangue.
function leafHead(L = 0.26, W = 0.045, m = bronze()) {
  const g = new THREE.Group();
  const pos = [], rings = 14;
  for (let i = 0; i < rings; i++) for (let k = 0; k < 4; k++) {
    const ring = (t) => {
      const w = W * Math.sin(Math.PI * Math.min(1, t * 1.25)) ** 0.8 * (t > 0.8 ? (1 - t) / 0.2 : 1), h = 0.008 * (1 - t * 0.7);
      return [[-w, 0], [0, h], [w, 0], [0, -h]].map(([x, z]) => [x, 0.05 + t * L, z]);
    };
    const a = ring(i / rings), b = ring((i + 1) / rings), k2 = (k + 1) % 4;
    pos.push(...a[k], ...b[k], ...a[k2], ...b[k], ...b[k2], ...a[k2]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  g.add(mesh(geo, m));
  g.add(mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.1, 8), m)).children.at(-1).position.y = 0.02;
  return g;
}

export function doru(len = 2.2) {
  const s = shaft(len, leafHead(0.28, 0.045, iron()));
  // Regatón de bronce (sauroter): la lanza se clavaba en el suelo y servía de repuesto.
  const butt = mesh(new THREE.ConeGeometry(0.02, 0.16, 4), bronze());
  butt.rotation.x = Math.PI;
  butt.position.y = -len / 2 - 0.07;
  s.add(butt);
  return s;
}

// Púas con lengüeta (para que el pez no se escape): tridente de Poseidón, bidente de Hades.
function forks(n, spread, m) {
  const g = new THREE.Group();
  const yoke = mesh(taperTube([[-spread, 0.12, 0], [-spread * 0.6, 0.03, 0], [0, 0, 0], [spread * 0.6, 0.03, 0], [spread, 0.12, 0]], 0.016, 0.016, 16, 6), m);
  g.add(yoke);
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : -spread + (2 * spread * i) / (n - 1);
    const y0 = Math.abs(x) > 0.01 ? 0.12 : 0.0;
    const p = mesh(taperTube([[x, y0, 0], [x * 1.02, y0 + 0.18, 0], [x * 1.0, y0 + 0.3, 0]], 0.014, 0.002, 6, 6), m);
    const barb = mesh(new THREE.ConeGeometry(0.012, 0.06, 4), m);
    barb.position.set(x + (x >= 0 ? -0.012 : 0.012), y0 + 0.22, 0);
    barb.rotation.z = x >= 0 ? 0.5 : -0.5;
    g.add(p, barb);
  }
  const socket = mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.12, 8), m);
  socket.position.y = -0.04;
  g.add(socket);
  return g;
}

export const trident = (gold) => shaft(2.0, forks(3, 0.085, gold));
export const bident = (dark) => shaft(1.9, forks(2, 0.06, dark), M('darkwood', () => new THREE.MeshStandardMaterial({ map: woodTexture('#2a1e18', '#120c08'), roughness: 0.7 })));

// ---------- Flechas ----------
// Una sola geometría compartida por todas las flechas (punta de bronce de
// tres aletas, asta de caña y tres plumas). La punta queda en el origen,
// mirando hacia +z.

const _arrows = {};
const HEADS = {
  bronze: () => bronze(),
  obsidian: () => M('obsidian', () => new THREE.MeshPhysicalMaterial({ color: 0x0c0a10, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 })),
  fire: () => M('tow', () => new THREE.MeshStandardMaterial({ color: 0x3a2a1a, emissive: 0xff5a10, emissiveIntensity: 1.2, roughness: 1 })),
  hydra: () => M('hydra', () => new THREE.MeshStandardMaterial({ color: 0x5aa040, metalness: 0.6, roughness: 0.3, emissive: 0x1a4a08, emissiveIntensity: 0.6 })),
};
// Flecha: punta de tres aletas, asta de caña y tres plumas. variant cambia la
// punta (bronce, obsidiana, estopa ardiendo o untada con veneno de la Hidra).
export function arrowModel(variant = 'bronze') {
  let _arrow = _arrows[variant];
  if (!_arrow) {
    const parts = { bronze: [], wood: [], feather: [] };
    const sh = new THREE.CylinderGeometry(0.0055, 0.0055, 0.72, 6);
    sh.rotateX(Math.PI / 2); sh.translate(0, 0, -0.42);
    parts.wood.push(sh);
    for (let k = 0; k < 3; k++) {
      const blade = new THREE.BufferGeometry();
      blade.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.04, 0, 0.014, -0.03, 0, 0, -0.05, 0, 0, 0.04, 0, 0, -0.05, 0, 0.014, -0.03], 3));
      blade.computeVertexNormals();
      blade.rotateZ((k / 3) * Math.PI * 2);
      parts.bronze.push(blade);
      const f = new THREE.PlaneGeometry(0.11, 0.022, 3, 1);
      const p = f.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, (p.getY(i) + 0.011) * (0.4 + 0.6 * (0.5 - p.getX(i) / 0.11)));
      f.rotateY(Math.PI / 2); f.translate(0, 0.004, -0.72);
      f.rotateZ((k / 3) * Math.PI * 2 + Math.PI / 6);
      parts.feather.push(f);
    }
    const socket = new THREE.CylinderGeometry(0.004, 0.007, 0.05, 6);
    socket.rotateX(Math.PI / 2); socket.translate(0, 0, -0.06);
    parts.bronze.push(socket);
    _arrow = [
      [mergeAll(parts.wood), M('reed', () => new THREE.MeshStandardMaterial({ color: 0xb89868, roughness: 0.7 }))],
      [mergeAll(parts.bronze), HEADS[variant]()],
      [mergeAll(parts.feather), M('fletch', () => new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.9, side: THREE.DoubleSide }))],
    ];
    if (variant === 'fire') {
      // Estopa empapada en resina atada tras la punta.
      const tow = new THREE.SphereGeometry(0.02, 8, 6).scale(1, 1, 2.2).translate(0, 0, -0.1);
      _arrow.push([tow, HEADS.fire()]);
    }
    _arrows[variant] = _arrow;
  }
  const g = new THREE.Group();
  for (const [geo, m] of _arrow) { const x = new THREE.Mesh(geo, m); x.castShadow = true; g.add(x); }
  return g;
}

// ---------- Herramientas fabricadas ----------
const stoneMat = () => M('knap', () => new THREE.MeshStandardMaterial({ color: 0x6a6258, roughness: 0.55, metalness: 0.05 }));

// Lasca de pedernal tallada: perfil en hoja con facetas (cada vértice movido
// un poco, normales sin suavizar: se ven las caras de la talla).
function knappedHead(len, wid, thick, seed = 1) {
  let r = seed;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const g = new THREE.OctahedronGeometry(1, 2).toNonIndexed();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x * wid * (1 - Math.max(0, y) * 0.55), y * len, z * thick);
  }
  // Facetas: desplazar cada triángulo entero hacia dentro al azar.
  for (let t = 0; t < p.count; t += 3) {
    const k = 1 - rnd() * 0.12;
    for (let j = 0; j < 3; j++) p.setXYZ(t + j, p.getX(t + j) * k, p.getY(t + j), p.getZ(t + j) * (0.9 + rnd() * 0.2));
  }
  g.computeVertexNormals();
  return g;
}

// Pico (σκαπάνη): mango de fresno y cabeza de pedernal atada con cuerda (tier 1)
// o de bronce fundido de dos puntas (tier 2). Mango a lo largo de y, cabeza en x.
export function pickModel(tier = 1) {
  const g = new THREE.Group();
  const haft = mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.82, 10), wood());
  haft.position.y = 0.33;
  g.add(haft);
  const grip = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.16, 10), leather());
  grip.position.y = -0.02;
  g.add(grip);
  if (tier === 1) {
    const head = mesh(knappedHead(0.17, 0.045, 0.03, 7), stoneMat());
    head.rotation.z = -Math.PI / 2;
    head.position.set(0.1, 0.7, 0);
    const back = mesh(knappedHead(0.07, 0.04, 0.03, 3), stoneMat());
    back.rotation.z = Math.PI / 2;
    back.position.set(-0.05, 0.7, 0);
    g.add(head, back);
    // Ligadura en cruz.
    for (const a of [-0.6, 0.6]) {
      const lash = mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 14), cord());
      lash.position.y = 0.7;
      lash.rotation.set(Math.PI / 2, a, 0);
      g.add(lash);
    }
  } else {
    // Cabeza de bronce: una punta y una azuela, con su ojo para el mango.
    const prof = new THREE.Shape();
    prof.moveTo(-0.16, -0.012);
    prof.quadraticCurveTo(-0.05, -0.035, 0, -0.035);
    prof.quadraticCurveTo(0.1, -0.03, 0.27, -0.004);
    prof.lineTo(0.27, 0.004);
    prof.quadraticCurveTo(0.1, 0.035, 0, 0.04);
    prof.quadraticCurveTo(-0.05, 0.04, -0.16, 0.03);
    prof.closePath();
    const geo = new THREE.ExtrudeGeometry(prof, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 10 });
    geo.translate(0, 0, -0.015);
    const head = mesh(geo, bronze());
    head.position.y = 0.7;
    const eye = mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.09, 12), bronze());
    eye.position.y = 0.7;
    g.add(head, eye);
  }
  g.rotation.x = Math.PI / 2;
  return g;
}

// Clava de Heracles: acebuche arrancado de raíz en Nemea, más corto y manejable
// que la maza del cíclope, con la empuñadura vendada.
export function heraclesClub() {
  const g = cyclopsClub();
  g.scale.setScalar(0.62);
  const wrap = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 10), leather());
  wrap.position.y = 0.12;
  g.add(wrap);
  // Para que el mango quede en la mano (y = 0) y la cabeza hacia delante.
  g.position.y = -0.06;
  const out = new THREE.Group();
  out.add(g);
  out.rotation.x = Math.PI / 2;
  return out;
}

function mergeAll(gs) {
  const list = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of list) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  for (const g of list) if (!g.attributes.normal) g.computeVertexNormals();
  return mergeGeometries(list);
}

// ---------- Maza del cíclope: tronco de acebuche con nudos ----------
export function cyclopsClub() {
  const g = new THREE.Group();
  const prof = [[0.055, 0], [0.06, 0.25], [0.075, 0.6], [0.11, 0.95], [0.15, 1.2], [0.14, 1.35], [0.09, 1.43], [0.001, 1.46]];
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 14, 0, Math.PI * 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const k = 1 + 0.12 * Math.sin(a * 3 + y * 7) * Math.min(1, y) + 0.08 * Math.sin(a * 5 - y * 13);
    p.setXYZ(i, x * k, y, z * k);
  }
  geo.computeVertexNormals();
  g.add(mesh(geo, M('olive', () => new THREE.MeshStandardMaterial({ map: woodTexture('#5a4430', '#2e2014'), roughness: 0.95 }))));
  // Muñones de ramas cortadas.
  for (const [y, a] of [[0.7, 0.5], [1.0, 2.6], [1.18, 4.4], [0.45, 3.8]]) {
    const knot = mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.09, 6), M('olive', () => null));
    knot.position.set(Math.cos(a) * 0.1, y, Math.sin(a) * 0.1);
    knot.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2);
    g.add(knot);
  }
  return g;
}

// Pala (ἄμη): hoja de pedernal tallado (tier 1) o de bronce (tier 2) en un mango largo.
export function shovelModel(tier = 1) {
  const g = new THREE.Group();
  const haft = mesh(new THREE.CylinderGeometry(0.017, 0.022, 0.95, 10), wood());
  haft.position.y = 0.4;
  const grip = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 10), leather());
  grip.position.y = -0.02;
  g.add(haft, grip);
  const sh = new THREE.Shape();
  sh.moveTo(-0.075, 0); sh.lineTo(0.075, 0);
  sh.quadraticCurveTo(0.085, 0.14, 0.03, 0.22); sh.quadraticCurveTo(0, 0.24, -0.03, 0.22);
  sh.quadraticCurveTo(-0.085, 0.14, -0.075, 0);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: tier === 2 ? 0.008 : 0.018, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.005, bevelSegments: 2, curveSegments: 10 });
  geo.translate(0, 0, -0.008);
  const blade = mesh(geo, tier === 2 ? bronze() : stoneMat());
  blade.position.y = 0.86;
  g.add(blade);
  const lash = mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.07, 10), tier === 2 ? bronze() : cord());
  lash.position.y = 0.84;
  g.add(lash);
  g.rotation.x = Math.PI / 2;
  return g;
}

// Hacha de mano (πέλεκυς): cabeza de un solo filo, más ligera que la labrys.
export function hatchetModel(tier = 1) {
  const g = new THREE.Group();
  const haft = mesh(new THREE.CylinderGeometry(0.018, 0.023, 0.62, 10), wood());
  haft.position.y = 0.24;
  const grip = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 10), leather());
  grip.position.y = -0.02;
  g.add(haft, grip);
  if (tier === 1) {
    const head = mesh(knappedHead(0.11, 0.06, 0.028, 11), stoneMat());
    head.rotation.z = -Math.PI / 2;
    head.position.set(0.08, 0.5, 0);
    g.add(head);
    for (const a of [-0.6, 0.6]) {
      const lash = mesh(new THREE.TorusGeometry(0.028, 0.007, 6, 14), cord());
      lash.position.y = 0.5;
      lash.rotation.set(Math.PI / 2, a, 0);
      g.add(lash);
    }
  } else {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.03); sh.lineTo(0.08, -0.035); sh.quadraticCurveTo(0.17, -0.09, 0.19, -0.07);
    sh.quadraticCurveTo(0.21, 0, 0.19, 0.07); sh.quadraticCurveTo(0.17, 0.09, 0.08, 0.035); sh.lineTo(0, 0.03);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.005, bevelSegments: 2, curveSegments: 10 });
    geo.translate(0, 0, -0.01);
    const head = mesh(geo, bronze());
    head.position.y = 0.5;
    const eye = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 12), bronze());
    eye.position.y = 0.5;
    g.add(head, eye);
  }
  g.rotation.x = Math.PI / 2;
  return g;
}

// Daga de obsidiana: hoja de cristal volcánico tallada a presión y empuñadura de hueso y cuero.
export function daggerModel() {
  const g = new THREE.Group();
  const blade = mesh(knappedHead(0.2, 0.032, 0.012, 5), M('obsidianBlade', () => new THREE.MeshPhysicalMaterial({ color: 0x0c0a10, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04 })));
  blade.position.y = 0.27;
  const guard = mesh(new THREE.BoxGeometry(0.08, 0.02, 0.03), bronze());
  guard.position.y = 0.075;
  const grip = mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.11, 10), leather());
  grip.position.y = 0.02;
  const pommel = mesh(new THREE.SphereGeometry(0.022, 10, 8), bronze());
  pommel.position.y = -0.04;
  g.add(blade, guard, grip, pommel);
  g.rotation.x = Math.PI / 2;
  return g;
}

// Lanza (δόρυ) en la mano: el asta pasa por el puño, con más punta por delante.
export function spearModel() {
  const s = doru(1.9);
  s.position.y = 0.45;
  const g = new THREE.Group();
  g.add(s);
  g.rotation.x = Math.PI / 2;
  return g;
}
