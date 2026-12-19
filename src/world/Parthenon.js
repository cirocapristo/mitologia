import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAPIER } from '../physics/Physics.js';
import { Assets } from './assets.js';
import { K } from './regions.js';
import { GODS, figureModel } from './gods.js';
import { IS_GREEK } from '../realms/realm.js';

// ============================================================================
// El Partenón (447–432 a. C.), reconstruido a escala 1:1 con las medidas del
// edificio real (levantamientos de Penrose, Orlandos y Korres):
//   · estilóbato de 30,88 × 69,50 m sobre tres escalones (crepidoma);
//   · dórico octástilo períptero: 8 × 17 columnas de 10,43 m, Ø 1,905 m abajo
//     y 1,48 m arriba, 20 estrías, éntasis; intercolumnio 4,296 m, contraído
//     a 3,68 m en las esquinas;
//   · entablamento: arquitrabe 1,35 m, friso de triglifos y 92 metopas 1,35 m,
//     geison; frontones de 28,55 m con 3,45 m de altura en el centro;
//   · naos de 29,8 × 19,2 m con columnata dórica de dos pisos en U y la
//     Atenea Pártenos de Fidias (oro y marfil) ante su estanque; opistodomo con
//     cuatro columnas; pórticos hexástilos; friso jónico de las Panateneas.
//   · Refinamientos ópticos: el suelo se curva (11 cm en los lados largos,
//     6 cm en los cortos), las columnas se inclinan hacia dentro y las de las
//     esquinas son más gruesas. Casi no hay una línea recta.
// Eje este-oeste como el real; la entrada (y la rampa) mira al este (+x).
// ============================================================================

export const SITE = { x: 70 * K, z: 244 * K };
const L = 34.75, W = 15.44;            // semiejes del estilóbato
const COL_H = 10.43, R0 = 0.9525, R1 = 0.74;
const ARCH = 1.35, FRIEZE = 1.35, GEISON = 0.6;
const Y_ARCH = COL_H, Y_FRIEZE = COL_H + ARCH, Y_GEISON = Y_FRIEZE + FRIEZE, Y_CORN = Y_GEISON + GEISON; // 13.73
const PED_H = 3.45;
const CREPIS = 1.59;                   // tres escalones de 0,53
const FACE = W - 0.05, FACE_X = L - 0.05; // plano del arquitrabe
const OVER = 0.62;                     // vuelo del geison
const FLAT = { hx: 50, hz: 27, blend: 16 }; // explanada que se allana en el terreno

// Curvatura del estilóbato (y de todo lo que se apoya en él).
const curv = (x, z) => 0.11 * (1 - (x / L) ** 2) + 0.06 * (1 - (z / W) ** 2); // 0 en las esquinas

// ¿Está (x, z) dentro del recinto? (para que no crezcan árboles ni aparezcan ruinas).
export function inSite(x, z, m = 0) {
  if (!IS_GREEK) return false; // el Partenón solo está en Grecia
  return Math.abs(x - SITE.x) < FLAT.hx + m && Math.abs(z - SITE.z) < FLAT.hz + m;
}

// Allana la explanada en el relieve (antes de crear la física y la malla).
export function flattenSite(T) {
  if (!IS_GREEK) return;
  const S = T.N + 1, h = T.heights;
  const ix0 = Math.floor((SITE.x - FLAT.hx - FLAT.blend + T.size / 2) / T.step), ix1 = Math.ceil((SITE.x + FLAT.hx + FLAT.blend + T.size / 2) / T.step);
  const iz0 = Math.floor((SITE.z - FLAT.hz - FLAT.blend + T.size / 2) / T.step), iz1 = Math.ceil((SITE.z + FLAT.hz + FLAT.blend + T.size / 2) / T.step);
  let sum = 0, n = 0;
  const cell = [];
  for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
    const x = -T.size / 2 + ix * T.step, z = -T.size / 2 + iz * T.step;
    const dx = Math.max(0, Math.abs(x - SITE.x) - FLAT.hx), dz = Math.max(0, Math.abs(z - SITE.z) - FLAT.hz);
    const d = Math.hypot(dx, dz);
    if (d === 0) { sum += h[ix * S + iz]; n++; }
    if (d < FLAT.blend) cell.push([ix * S + iz, d]);
  }
  const level = sum / Math.max(1, n) + 0.4;
  for (const [k, d] of cell) {
    const t = d / FLAT.blend, w = 1 - t * t * (3 - 2 * t);
    h[k] = h[k] * (1 - w) + level * w;
  }
  SITE.ground = level;
}

// Sin hierba sobre el enlosado (después de calcular la máscara de hierba).
export function clearSiteGrass(T) {
  if (!IS_GREEK) return;
  const S = T.N + 1;
  for (let ix = 0; ix < S; ix++) {
    const x = -T.size / 2 + ix * T.step;
    if (Math.abs(x - SITE.x) > L + 8) continue;
    for (let iz = 0; iz < S; iz++) {
      const z = -T.size / 2 + iz * T.step;
      if (Math.abs(z - SITE.z) < W + 6) T.grassMask[ix * S + iz] *= 0.05;
    }
  }
}

// ---------------------------------------------------------------------------
// Utilidades de geometría
// ---------------------------------------------------------------------------

// UV en metros según la cara (para que la textura del mármol no se estire).
function worldUV(geo, s = 1 / 2.4) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ay >= ax && ay >= az) uv.set([x * s, z * s], i * 2);
    else if (ax >= az) uv.set([z * s, y * s], i * 2);
    else uv.set([x * s, y * s], i * 2);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function box(w, h, d, x, y, z, seg = true) {
  const g = new THREE.BoxGeometry(w, h, d, seg ? Math.max(1, Math.ceil(w / 3)) : 1, 1, seg ? Math.max(1, Math.ceil(d / 3)) : 1);
  g.translate(x, y, z);
  return g;
}

// Aplica la curvatura del estilóbato a una geometría ya colocada.
function bend(geo) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + curv(p.getX(i), p.getZ(i)));
  return geo;
}

// Columna dórica estriada: fuste con éntasis + collarino + equino + ábaco.
function doricColumn(flutes = 20, perFlute = 4, rings = 8, segEch = 32) {
  const shaftTop = COL_H - 0.35 - 0.52;
  const pos = [], uv = [], idx = [];
  const ring = perFlute + 1, depth = 0.052;
  for (let j = 0; j <= rings; j++) {
    const t = j / rings, y = t * shaftTop;
    const r = R0 + (R1 - R0) * t + 0.018 * 4 * t * (1 - t) * (1 - 0.3 * t); // éntasis
    for (let f = 0; f < flutes; f++) {
      for (let k = 0; k <= perFlute; k++) {
        const u = k / perFlute, a = ((f + u) / flutes) * Math.PI * 2;
        const dd = depth * (r / R0) * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)); // estría (arco)
        pos.push(Math.cos(a) * (r - dd), y, Math.sin(a) * (r - dd));
        uv.push(((f + u) / flutes) * 2.4, y / 2.4);
      }
    }
  }
  const perRing = flutes * ring;
  for (let j = 0; j < rings; j++) for (let f = 0; f < flutes; f++) for (let k = 0; k < perFlute; k++) {
    const a = j * perRing + f * ring + k, b = a + 1, c = a + perRing, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const shaft = new THREE.BufferGeometry();
  shaft.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shaft.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shaft.setIndex(idx);
  shaft.computeVertexNormals();
  // Equino con tres anillos (anuli) y el hipotraquelio.
  const prof = [];
  const yE = shaftTop;
  prof.push(new THREE.Vector2(R1 - 0.03, yE - 0.06), new THREE.Vector2(R1 - 0.045, yE - 0.02), new THREE.Vector2(R1 - 0.01, yE));
  for (let i = 0; i < 3; i++) { const yy = yE + 0.03 + i * 0.045; prof.push(new THREE.Vector2(R1 + 0.02 + i * 0.012, yy), new THREE.Vector2(R1 + 0.005 + i * 0.012, yy + 0.022)); }
  const e0 = yE + 0.16, eH = 0.36;
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    prof.push(new THREE.Vector2(R1 + 0.04 + (1.0 - R1 - 0.04) * Math.sin((t * Math.PI) / 2) ** 0.8, e0 + t * eH * (0.65 + 0.35 * t)));
  }
  prof.push(new THREE.Vector2(0.2, e0 + eH));
  const ech = new THREE.LatheGeometry(prof, segEch);
  ech.deleteAttribute('uv');
  const aba = new THREE.BoxGeometry(2.05, 0.35, 2.05);
  aba.translate(0, COL_H - 0.175, 0);
  worldUV(ech); worldUV(aba);
  // (las normales se calcularon con índices: suaves dentro de cada estría, vivas en las aristas)
  return mergeGeometries([shaft, ech, aba].map((g) => (g.index ? g.toNonIndexed() : g)), false);
}

// Versión lejana: prisma de 20 caras (las estrías se adivinan por el sombreado).
function doricColumnFar() {
  const shaft = new THREE.CylinderGeometry(R1, R0, COL_H - 0.87, 20, 1);
  shaft.translate(0, (COL_H - 0.87) / 2, 0);
  const ech = new THREE.CylinderGeometry(1.0, R1, 0.52, 16, 1);
  ech.translate(0, COL_H - 0.35 - 0.26, 0);
  const aba = new THREE.BoxGeometry(2.05, 0.35, 2.05);
  aba.translate(0, COL_H - 0.175, 0);
  return mergeGeometries([shaft, ech, aba].map((g) => g.toNonIndexed()), false);
}

// Columna lisa y esbelta (interior, opistodomo).
function plainColumn(r0, r1, h) {
  const s = new THREE.CylinderGeometry(r1, r0, h, 16, 1);
  s.translate(0, h / 2, 0);
  const cap = new THREE.BoxGeometry(r0 * 2.3, 0.25, r0 * 2.3);
  cap.translate(0, h - 0.125, 0);
  return mergeGeometries([s.toNonIndexed(), cap.toNonIndexed()], false);
}

// ---------------------------------------------------------------------------
// Texturas pintadas a mano (canvas): relieves y policromía
// ---------------------------------------------------------------------------

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// A partir de una silueta en gris (altura), mapa de color + mapa de normales.
function relief(w, h, draw, bg, fg = [236, 226, 206], strength = 2.5) {
  const hc = canvas(w, h), hx = hc.getContext('2d');
  hx.fillStyle = '#000'; hx.fillRect(0, 0, w, h);
  draw(hx);
  // Suavizado para que el relieve tenga volumen.
  const bc = canvas(w, h), bx = bc.getContext('2d');
  bx.filter = 'blur(2.2px)';
  bx.drawImage(hc, 0, 0);
  const H = bx.getImageData(0, 0, w, h).data, S = hx.getImageData(0, 0, w, h).data;
  const cc = canvas(w, h), cx = cc.getContext('2d'), col = cx.createImageData(w, h);
  const nc = canvas(w, h), nx = nc.getContext('2d'), nor = nx.createImageData(w, h);
  const at = (x, y) => H[(Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, v = at(x, y), s = S[i] / 255;
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    nor.data.set([((-dx / l) * 0.5 + 0.5) * 255, ((dy / l) * 0.5 + 0.5) * 255, (1 / l) * 255 * 0.5 + 127, 255], i);
    const k = Math.min(1, s * 1.4), shade = 0.82 + 0.18 * v;
    col.data.set([(bg[0] * (1 - k) + fg[0] * k * shade), (bg[1] * (1 - k) + fg[1] * k * shade), (bg[2] * (1 - k) + fg[2] * k * shade), 255], i);
  }
  cx.putImageData(col, 0, 0);
  nx.putImageData(nor, 0, 0);
  const map = new THREE.CanvasTexture(cc), normalMap = new THREE.CanvasTexture(nc);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, normalMap]) { t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; }
  return { map, normalMap };
}

// Figuras para los relieves: trazos gruesos con extremos redondeados.
function limb(c, x0, y0, len, ang, w) {
  const x1 = x0 + Math.sin(ang) * len, y1 = y0 + Math.cos(ang) * len;
  c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  return [x1, y1];
}
function human(c, x, y, s, o = {}) {
  const { lean = 0, a1 = 0.4, a2 = -0.5, l1 = 0.25, l2 = -0.25, shield = false, spear = false, cloak = false, tone = 1 } = o;
  c.strokeStyle = c.fillStyle = `rgb(${255 * tone},${255 * tone},${255 * tone})`;
  c.lineCap = 'round';
  const hip = [x, y - s * 0.5];
  limb(c, hip[0], hip[1], s * 0.27, Math.PI - l1, s * 0.09);
  const k1 = [hip[0] - Math.sin(l1) * s * 0.27, hip[1] + Math.cos(l1) * s * 0.27];
  limb(c, k1[0], k1[1], s * 0.25, Math.PI - l1 * 0.3, s * 0.075);
  const k2 = [hip[0] - Math.sin(l2) * s * 0.27, hip[1] + Math.cos(l2) * s * 0.27];
  limb(c, hip[0], hip[1], s * 0.27, Math.PI - l2, s * 0.09);
  limb(c, k2[0], k2[1], s * 0.25, Math.PI - l2 * 0.3, s * 0.075);
  const sh = [x + Math.sin(lean) * s * 0.32, hip[1] - Math.cos(lean) * s * 0.32];
  c.lineWidth = s * 0.16; c.beginPath(); c.moveTo(hip[0], hip[1]); c.lineTo(sh[0], sh[1]); c.stroke();
  if (cloak) { c.beginPath(); c.moveTo(sh[0], sh[1]); c.quadraticCurveTo(sh[0] - s * 0.3, sh[1] + s * 0.2, sh[0] - s * 0.35, sh[1] + s * 0.45); c.lineTo(sh[0] - s * 0.1, sh[1] + s * 0.1); c.fill(); }
  c.beginPath(); c.arc(sh[0] + Math.sin(lean) * s * 0.1, sh[1] - s * 0.1, s * 0.075, 0, Math.PI * 2); c.fill();
  const h1 = limb(c, sh[0], sh[1], s * 0.33, Math.PI + a1, s * 0.06);
  const h2 = limb(c, sh[0], sh[1], s * 0.33, Math.PI + a2, s * 0.06);
  if (shield) { c.beginPath(); c.arc(h2[0], h2[1], s * 0.17, 0, Math.PI * 2); c.fill(); }
  if (spear) { c.lineWidth = s * 0.025; c.beginPath(); c.moveTo(h1[0] - Math.sin(a1 + 1.2) * s * 0.5, h1[1] + Math.cos(a1 + 1.2) * s * 0.5); c.lineTo(h1[0] + Math.sin(a1 + 1.2) * s * 0.4, h1[1] - Math.cos(a1 + 1.2) * s * 0.4); c.stroke(); }
}
function horse(c, x, y, s, { rear = 0, dir = 1, tone = 1 } = {}) {
  c.strokeStyle = c.fillStyle = `rgb(${255 * tone},${255 * tone},${255 * tone})`;
  c.lineCap = 'round';
  c.save(); c.translate(x, y - s * 0.55); c.scale(dir, 1); c.rotate(-rear);
  c.beginPath(); c.ellipse(0, 0, s * 0.42, s * 0.16, 0, 0, Math.PI * 2); c.fill();
  c.lineWidth = s * 0.13; c.beginPath(); c.moveTo(s * 0.32, -s * 0.05); c.lineTo(s * 0.5, -s * 0.38); c.stroke();
  c.beginPath(); c.ellipse(s * 0.58, -s * 0.38, s * 0.13, s * 0.06, 0.5, 0, Math.PI * 2); c.fill();
  c.lineWidth = s * 0.06;
  const legs = rear > 0.2 ? [[-0.3, 0.1], [-0.2, -0.1], [0.3, -1.3], [0.22, -1.0]] : [[-0.3, 0.25], [-0.22, -0.2], [0.3, -0.25], [0.24, 0.3]];
  for (const [lx, la] of legs) limb(c, lx * s, s * 0.08, s * 0.5, la, s * 0.06);
  c.lineWidth = s * 0.05; c.beginPath(); c.moveTo(-s * 0.42, -s * 0.02); c.quadraticCurveTo(-s * 0.6, s * 0.1, -s * 0.55, s * 0.35); c.stroke();
  c.restore();
}

// Ocho metopas (centauromaquia, amazonomaquia, gigantomaquia, Ilioupersis).
function metopeAtlas() {
  const N = 8, S = 256;
  return relief(S * N, S, (c) => {
    for (let i = 0; i < N; i++) {
      c.save(); c.translate(i * S, 0);
      const g = S * 0.92;
      if (i < 3) { // Centauro contra lapita
        horse(c, S * 0.38, g, S * 0.62, { rear: 0.35 - i * 0.12, dir: i % 2 ? -1 : 1 });
        human(c, S * (i % 2 ? 0.58 : 0.25), g - S * 0.4, S * 0.48, { lean: 0.2, a1: -2.4, a2: -1.2, l1: 0, l2: 0 });
        human(c, S * (i % 2 ? 0.26 : 0.72), g, S * 0.8, { lean: i % 2 ? 0.35 : -0.35, a1: i % 2 ? -1.9 : 1.9, a2: 0.5, l1: 0.5, l2: -0.4, cloak: true });
      } else if (i < 5) { // Amazona a caballo contra griego
        horse(c, S * 0.4, g, S * 0.6, { rear: i === 3 ? 0.3 : 0.1, dir: i === 3 ? 1 : -1 });
        human(c, S * 0.38, g - S * 0.33, S * 0.45, { lean: 0.1, a1: -2.6, a2: -0.6, l1: 0.6, l2: -0.6, spear: true });
        human(c, S * (i === 3 ? 0.78 : 0.2), g, S * 0.78, { lean: i === 3 ? -0.4 : 0.4, a1: 2.2, a2: -0.6, l1: 0.6, l2: -0.3, shield: true });
      } else if (i < 7) { // Un dios contra un gigante caído
        human(c, S * 0.36, g, S * 0.85, { lean: 0.3, a1: -2.5, a2: 0.9, l1: 0.7, l2: -0.5, cloak: true, spear: i === 5 });
        c.save(); c.translate(S * 0.72, g - S * 0.1); c.rotate(i === 5 ? 1.0 : 0.7);
        human(c, 0, 0, S * 0.72, { lean: 0.2, a1: 1.6, a2: -1.2, l1: 0.9, l2: 0.1, shield: true });
        c.restore();
      } else { // Menelao y Helena (la Ilioupersis)
        human(c, S * 0.32, g, S * 0.8, { lean: 0.2, a1: -2.0, a2: 0.6, l1: 0.4, l2: -0.3, shield: true });
        human(c, S * 0.7, g, S * 0.78, { lean: -0.15, a1: -0.4, a2: 0.4, l1: 0.1, l2: -0.1, cloak: true });
      }
      c.restore();
    }
  }, [128, 34, 28]);
}

// Friso jónico: la procesión de las Panateneas (jinetes, carros, portadores).
function panathenaicFrieze() {
  const w = 2048, h = 256;
  return relief(w, h, (c) => {
    let x = 30, i = 0;
    while (x < w - 60) {
      const k = i % 7;
      if (k < 4) { // la cabalgata: jinetes solapados
        horse(c, x, h * 0.96, h * 0.72, { rear: k % 2 ? 0.12 : 0.04 });
        human(c, x - 4, h * 0.96 - h * 0.38, h * 0.55, { lean: -0.05, a1: -1.4, a2: -0.9, l1: 0.9, l2: -0.8, cloak: k === 1 });
        x += 150;
      } else if (k === 4) { // portadores de hidrias
        for (let j = 0; j < 3; j++) { human(c, x + j * 48, h * 0.96, h * 0.86, { lean: 0.05, a1: -2.8, a2: 0.2, l1: 0.25, l2: -0.2 }); c.beginPath(); c.ellipse(x + j * 48 + 6, h * 0.08, 16, 20, 0, 0, Math.PI * 2); c.fill(); }
        x += 150;
      } else if (k === 5) { // la vaca para el sacrificio
        human(c, x, h * 0.96, h * 0.86, { lean: 0.1, a1: -0.6, a2: 0.3, l1: 0.3, l2: -0.2, cloak: true });
        c.save(); c.translate(x + 90, h * 0.96 - h * 0.42); c.beginPath(); c.ellipse(0, 0, 60, 30, 0, 0, Math.PI * 2); c.fill();
        c.lineWidth = 14; for (const lx of [-42, -30, 34, 46]) { c.beginPath(); c.moveTo(lx, 10); c.lineTo(lx, 72); c.stroke(); }
        c.beginPath(); c.ellipse(70, -12, 22, 14, 0.4, 0, Math.PI * 2); c.fill(); c.restore();
        x += 190;
      } else { // un marshal (magistrado) con manto, quieto
        human(c, x, h * 0.96, h * 0.88, { lean: -0.05, a1: -0.15, a2: 0.15, l1: 0.05, l2: -0.05, cloak: true });
        x += 70;
      }
      i++;
    }
  }, [38, 62, 118]);
}

// Moldura pintada del geison (meandro y ovas).
function meanderTexture() {
  const c = canvas(512, 64), x = c.getContext('2d');
  x.fillStyle = '#a8322a'; x.fillRect(0, 0, 512, 64);
  x.fillStyle = '#23365e'; x.fillRect(0, 0, 512, 12); x.fillRect(0, 52, 512, 12);
  x.strokeStyle = '#e8d8b0'; x.lineWidth = 5;
  for (let i = 0; i < 8; i++) {
    const o = i * 64 + 8;
    x.beginPath(); x.moveTo(o, 44); x.lineTo(o, 20); x.lineTo(o + 40, 20); x.lineTo(o + 40, 38); x.lineTo(o + 18, 38); x.lineTo(o + 18, 30); x.lineTo(o + 28, 30); x.stroke();
    x.beginPath(); x.moveTo(o + 40, 44); x.lineTo(o + 60, 44); x.stroke();
  }
  x.fillStyle = '#d8b050';
  for (let i = 0; i < 32; i++) { x.beginPath(); x.ellipse(i * 16 + 8, 6, 5, 4, 0, 0, Math.PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}

// Artesonado del techo del peristilo: casetones azules con estrellas de oro.
function cofferTexture() {
  const c = canvas(256, 256), x = c.getContext('2d');
  x.fillStyle = '#ddd2bc'; x.fillRect(0, 0, 256, 256);
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const o = 14 + i * 128, p = 14 + j * 128;
    x.fillStyle = '#b8ac94'; x.fillRect(o, p, 100, 100);
    x.fillStyle = '#9a3028'; x.fillRect(o + 8, p + 8, 84, 84);
    x.fillStyle = '#1d3566'; x.fillRect(o + 16, p + 16, 68, 68);
    x.fillStyle = '#e0b44c'; x.save(); x.translate(o + 50, p + 50); x.beginPath();
    for (let k = 0; k < 16; k++) { const r = k % 2 ? 7 : 20, a = (k / 16) * Math.PI * 2; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    x.fill(); x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Tejas de mármol (canales y cobijas): relieve del tejado.
function tileNormal() {
  const c = canvas(128, 128), x = c.getContext('2d'), img = x.createImageData(128, 128);
  for (let i = 0; i < 128; i++) for (let j = 0; j < 128; j++) {
    const u = (i % 64) / 64, ridge = u < 0.18 ? Math.cos(((u - 0.09) / 0.09) * Math.PI / 2) : 0;
    const dx = u < 0.18 ? -Math.sin(((u - 0.09) / 0.09) * Math.PI / 2) * 0.8 : 0;
    const step = (j % 32) < 2 ? -0.6 : 0;
    const l = Math.hypot(dx, step, 1);
    img.data.set([(dx / l * 0.5 + 0.5) * 255, (step / l * 0.5 + 0.5) * 255, (1 / l) * 127 + 128, 255], (j * 128 + i) * 4);
    void ridge;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Mármol del Pentélico: fondo cálido con nubes suaves y alguna veta gris.
function marbleTexture() {
  const S = 512, c = canvas(S, S), x = c.getContext('2d'), img = x.createImageData(S, S);
  const n = (u, v, f) => Math.sin(u * f + Math.sin(v * f * 0.7) * 1.3) * Math.cos(v * f * 0.9 + Math.sin(u * f * 0.6));
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = (i / S) * Math.PI * 2, v = (j / S) * Math.PI * 2;
    const cloud = 0.5 * n(u, v, 2) + 0.3 * n(u + 1, v + 2, 5) + 0.2 * n(u + 3, v, 11);
    const vein = Math.pow(1 - Math.abs(Math.sin(u * 3 + v * 2 + cloud * 2.2)), 18);
    const k = 1 + cloud * 0.035 - vein * 0.1;
    img.data.set([242 * k, 232 * k, 214 * k, 255], (j * S + i) * 4);
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// Oclusión de la luz indirecta (cielo/entorno) bajo el techo del templo, en
// coordenadas locales: peristilo en penumbra, naos oscura salvo junto a las puertas.
function interiorShade(mat, origin, minK = 0) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = function (sh, r) {
    prev?.call(this, sh, r);
    sh.uniforms.uParthO = { value: origin };
    sh.vertexShader = 'varying vec3 vParthW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 pW = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        pW = instanceMatrix * pW;
      #endif
      vParthW = (modelMatrix * pW).xyz;`);
    sh.fragmentShader = `varying vec3 vParthW;
uniform vec3 uParthO;
float parthOcc(vec3 p) {
  if (p.y > 13.05 || abs(p.x) > 35.4 || abs(p.z) > 16.1) return 1.0;
  float k = mix(1.0, 0.45, smoothstep(35.2, 33.2, abs(p.x)) * smoothstep(16.0, 14.0, abs(p.z)));
  if (abs(p.x) < 23.4 && abs(p.z) < 10.75) {
    float door = p.x > -7.65 ? exp(-(23.45 - p.x) / 7.0) : exp(-(p.x + 23.45) / 5.0);
    door *= 0.4 + 0.6 * smoothstep(8.0, 1.0, abs(p.z));
    k = 0.12 + 0.5 * door;
  }
  return max(k, ${minK.toFixed(2)});
}
` + sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float kO = parthOcc(vParthW - uParthO); reflectedLight.indirectDiffuse *= kO; reflectedLight.indirectSpecular *= kO; }`);
  };
  const key = mat.customProgramCacheKey.call(mat);
  mat.customProgramCacheKey = () => key + '|parth' + minK;
  mat.needsUpdate = true;
}

// Palmeta (antefijas y acroteras).
function palmetteGeo(h, lobes = 7, depth = 0.08) {
  const s = new THREE.Shape();
  s.moveTo(-h * 0.22, 0);
  for (let i = 0; i <= lobes; i++) {
    const a = -1.15 + (i / lobes) * 2.3;
    const r = h * (0.75 + 0.25 * Math.cos(a * 1.2));
    const am = a - 1.15 / lobes;
    if (i > 0) s.quadraticCurveTo(Math.sin(am) * r * 0.55, h * 0.25 + Math.cos(am) * r * 0.55, Math.sin(a) * r * 0.62, h * 0.18 + Math.cos(a) * r * 0.78);
    else s.lineTo(Math.sin(a) * r * 0.62, h * 0.18 + Math.cos(a) * r * 0.78);
  }
  s.lineTo(h * 0.22, 0);
  s.lineTo(-h * 0.22, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: depth * 0.3, bevelThickness: depth * 0.3, bevelSegments: 1, curveSegments: 3 });
  g.translate(0, 0, -depth / 2);
  return g;
}

// ---------------------------------------------------------------------------

export class Parthenon {
  constructor(game) {
    this.game = game;
    const T = game.terrain;
    this.ground = SITE.ground ?? T.heightAt(SITE.x, SITE.z);
    const root = new THREE.Group();
    root.position.set(SITE.x, this.ground + CREPIS + 0.2, SITE.z);
    this.root = root;
    game.renderer.scene.add(root);
    this.y0 = root.position.y;

    // Mármol pentélico recién labrado: blanco cálido, liso, con vetas suaves.
    const marble = new THREE.MeshStandardMaterial({ map: marbleTexture(), roughness: 0.5, normalMap: Assets.textures.marble?.normalMap ?? null, normalScale: new THREE.Vector2(0.12, 0.12) });
    this.mat = {
      marble,
      blue: new THREE.MeshStandardMaterial({ color: 0x1b2640, roughness: 0.75 }),
      red: new THREE.MeshStandardMaterial({ color: 0x9a3028, roughness: 0.8 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xd8a848, metalness: 1, roughness: 0.28, envMapIntensity: 1.6 }),
      ivory: new THREE.MeshStandardMaterial({ color: 0xeee0c4, roughness: 0.42, envMapIntensity: 1.2 }),
      bronze: Assets.materials.bronze.clone(),
    };
    this.build();
    this.colliders();
    // Penumbra bajo el techo: la luz del cielo no entra igual en el peristilo ni en la naos.
    const seen = new Set();
    root.traverse((o) => {
      if (!o.isMesh || seen.has(o.material) || o.material === this.roofMat) return;
      seen.add(o.material);
      interiorShade(o.material, root.position, o.material === this.mat.gold || o.material === this.mat.ivory ? 0.5 : 0);
    });
    game.props.temples.push({ x: SITE.x, z: SITE.z, inscription: false });
    game.props.spots.parthenon = { x: SITE.x, y: this.y0, z: SITE.z };
  }

  add(geo, mat, { cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast; m.receiveShadow = receive;
    this.root.add(m);
    return m;
  }

  instanced(geo, mat, mats, cast = true) {
    const m = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach((x, i) => m.setMatrixAt(i, x));
    m.castShadow = cast; m.receiveShadow = true;
    m.computeBoundingSphere();
    this.root.add(m);
    return m;
  }

  build() {
    const M = this.mat, parts = [];
    const P = (g) => { parts.push(g); return g; };

    // --- Crepidoma: euthynteria y tres escalones ---
    P(box(2 * L + 4.6, 1.2, 2 * W + 4.6, 0, -CREPIS - 0.6 + 0.02 - 0.2, 0));
    for (let i = 0; i < 3; i++) {
      const g = 0.7 * (2 - i) + 0, top = -CREPIS + 0.53 * (i + 1);
      P(box(2 * L + 2 * g, 0.53, 2 * W + 2 * g, 0, top - 0.265, 0));
    }
    // Rampa del este (por ella subía la procesión).
    const rampLen = 9.5, rampH = CREPIS + 0.2;
    const ramp = new THREE.BoxGeometry(Math.hypot(rampLen, rampH), 0.5, 7, 4, 1, 2);
    ramp.translate(0, -0.25, 0);
    ramp.rotateZ(-Math.atan2(rampH, rampLen));
    ramp.translate(L + rampLen / 2 - 0.1, -rampH / 2, 0);
    P(ramp);
    this.rampInfo = { len: rampLen, h: rampH };

    // --- Columnas del peristilo ---
    const axes = (half, nNorm) => { // posiciones de los ejes con contracción en las esquinas
      const a = [half];
      let p = half - 3.68;
      a.push(p);
      for (let i = 0; i < nNorm; i++) { p -= 4.296; a.push(p); }
      return a;
    };
    const zA = axes(14.42, 2); zA.push(...zA.slice().reverse().map((v) => -v));
    const zAxes = [...new Set(zA.map((v) => +v.toFixed(3)))].sort((a, b) => a - b);
    const xA = axes(33.752, 6); xA.push(...xA.slice().reverse().map((v) => -v));
    const xAxes = [...new Set(xA.map((v) => +v.toFixed(3)))].sort((a, b) => a - b);
    this.zAxes = zAxes; this.xAxes = xAxes;
    const cols = [];
    for (const x of xAxes) for (const z of zAxes) {
      if (Math.abs(x) < 33 && Math.abs(z) < 14) continue;
      cols.push([x, z]);
    }
    const mtx = [], q = new THREE.Quaternion(), e = new THREE.Euler();
    for (const [x, z] of cols) {
      const corner = Math.abs(x) > 33 && Math.abs(z) > 14;
      // Inclinación hacia dentro (~7 cm en lo alto).
      const tilt = 0.07 / COL_H;
      e.set(Math.abs(z) > 14 ? -Math.sign(z) * tilt : 0, 0, Math.abs(x) > 33 ? Math.sign(x) * tilt : 0);
      q.setFromEuler(e);
      const s = corner ? 1.022 : 1;
      mtx.push(new THREE.Matrix4().compose(new THREE.Vector3(x, curv(x, z), z), q, new THREE.Vector3(s, 1, s)));
    }
    this.colPos = cols;
    // Pórticos hexástilos (pronaos y opistodomo), sobre el estilóbato de la cella.
    const porch = [];
    for (const x of [27.4, -27.4]) for (let i = 0; i < 6; i++) porch.push([x, -10.25 + i * 4.1]);
    for (const [x, z] of porch) mtx.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.7 + curv(x, z), z), q.identity(), new THREE.Vector3(0.89, 0.96, 0.89)));
    this.porchPos = porch;
    this.colNear = this.instanced(doricColumn(), M.marble, mtx);
    this.colFar = this.instanced(doricColumnFar(), M.marble, mtx);
    this.colFar.visible = false;

    // --- Entablamento: arquitrabe, friso, geison (anillos rectangulares) ---
    const ring = (y0, h, outZ, outX, depth) => {
      P(box(2 * outX, h, depth, 0, y0 + h / 2, outZ - depth / 2));
      P(box(2 * outX, h, depth, 0, y0 + h / 2, -outZ + depth / 2));
      P(box(depth, h, 2 * outZ - 2 * depth, outX - depth / 2, y0 + h / 2, 0));
      P(box(depth, h, 2 * outZ - 2 * depth, -outX + depth / 2, y0 + h / 2, 0));
    };
    ring(Y_ARCH, ARCH - 0.2, FACE, FACE_X, 1.7);
    ring(Y_ARCH + ARCH - 0.2, 0.2, FACE + 0.04, FACE_X + 0.04, 1.75); // tenia
    ring(Y_FRIEZE, FRIEZE, FACE - 0.08, FACE_X - 0.08, 1.6);           // fondo de metopas (retranqueado)
    ring(Y_GEISON, GEISON, FACE + OVER, FACE_X + OVER, 2.4);
    // Techo del peristilo y de la naos (casetones pintados por debajo).
    const ceil = new THREE.PlaneGeometry(2 * FACE_X - 2, 2 * FACE - 2);
    ceil.rotateX(Math.PI / 2);
    ceil.translate(0, Y_GEISON - 0.02, 0);
    const ct = cofferTexture(), rx = (2 * FACE_X - 2) / 1.9, rz = (2 * FACE - 2) / 1.9;
    const cuv = ceil.attributes.uv;
    for (let i = 0; i < cuv.count; i++) cuv.setXY(i, cuv.getX(i) * rx, cuv.getY(i) * rz);
    this.add(bend(ceil), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.9 }), { cast: false });

    // --- Triglifos, régulas con gotas y mútulos ---
    const trig = [], reg = [], mut = [], metopes = Array.from({ length: 8 }, () => []);
    const side = (axesL, half, faceOut, alongX) => {
      const t = [];
      for (let i = 0; i < axesL.length; i++) {
        let a = axesL[i];
        if (i === 0) a = -half + 0.42; else if (i === axesL.length - 1) a = half - 0.42;
        t.push(a);
        if (i < axesL.length - 1) t.push((axesL[i] + axesL[i + 1]) / 2);
      }
      for (const s of [1, -1]) {
        const put = (u, y, w, h, d, out, list) => {
          const p = alongX ? new THREE.Vector3(u, y, s * out) : new THREE.Vector3(s * out, y, u);
          p.y += curv(p.x, p.z);
          const rq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), alongX ? (s > 0 ? 0 : Math.PI) : (s > 0 ? Math.PI / 2 : -Math.PI / 2));
          list.push(new THREE.Matrix4().compose(p, rq, new THREE.Vector3(w, h, d)));
        };
        for (const u of t) {
          put(u, Y_FRIEZE + FRIEZE / 2, 1, 1, 1, faceOut - 0.05, trig);
          put(u, Y_ARCH + ARCH - 0.2 - 0.04, 1, 1, 1, faceOut + 0.02, reg);
        }
        // mútulos: uno sobre cada triglifo y cada metopa
        for (let i = 0; i < t.length; i++) {
          put(t[i], Y_GEISON - 0.04, 1, 1, 1, faceOut + OVER * 0.55, mut);
          if (i < t.length - 1) put((t[i] + t[i + 1]) / 2, Y_GEISON - 0.04, 1, 1, 1, faceOut + OVER * 0.55, mut);
        }
        for (let i = 0; i < t.length - 1; i++) {
          const u = (t[i] + t[i + 1]) / 2, w = t[i + 1] - t[i] - 0.84;
          const k = (Math.abs(Math.round(u * 7)) + (alongX ? 0 : 3) + (s > 0 ? 0 : 5)) % 8;
          put(u, Y_FRIEZE + 0.6, w, 1.2, 1, faceOut - 0.079, metopes[k]);
        }
      }
      return t.length;
    };
    side(xAxes, FACE_X, FACE, true);
    side(zAxes, FACE, FACE_X, false);
    // Triglifo: tres glifos verticales (dos canales enteros y dos medios).
    const tg = [];
    for (const [x0, w] of [[-0.42, 0.07], [-0.24, 0.14], [0.03, 0.14], [0.29, 0.13]].map(([a, b]) => [a + b / 2 - 0.02, b])) tg.push(box(w, FRIEZE - 0.02, 0.12, x0 + 0.04, 0, 0, false));
    tg.push(box(0.84, 0.1, 0.13, 0, FRIEZE / 2 - 0.06, 0, false));
    tg.push(box(0.84, FRIEZE - 0.02, 0.06, 0, 0, -0.04, false));
    this.instanced(mergeGeometries(tg.map((g) => g.toNonIndexed())), M.blue, trig);
    const rg = [box(0.84, 0.06, 0.06, 0, 0, 0, false)];
    for (let i = 0; i < 6; i++) { const c = new THREE.CylinderGeometry(0.035, 0.045, 0.06, 6); c.translate(-0.35 + i * 0.14, -0.06, 0); rg.push(c); }
    this.instanced(mergeGeometries(rg.map((g) => g.toNonIndexed())), M.blue, reg, false);
    const mg = [box(0.8, 0.06, 0.55, 0, 0, 0, false)];
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const c = new THREE.BoxGeometry(0.06, 0.05, 0.06); c.translate(-0.3 + i * 0.12, -0.05, -0.18 + r * 0.18); mg.push(c); } // gotas (de abajo apenas se ven)
    this.instanced(mergeGeometries(mg.map((g) => g.toNonIndexed())), M.blue, mut, false);
    // Metopas en relieve (8 diseños).
    const atlas = metopeAtlas();
    const metMat = new THREE.MeshStandardMaterial({ map: atlas.map, normalMap: atlas.normalMap, roughness: 0.75 });
    metopes.forEach((list, k) => {
      const g = new THREE.PlaneGeometry(1, 1);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / 8);
      this.instanced(g, metMat, list, false);
    });

    // --- Molduras pintadas del geison (frente horizontal y frontones) ---
    const mt = meanderTexture();
    const meander = new THREE.MeshStandardMaterial({ map: mt, roughness: 0.8 });
    const strips = [];
    const strip = (len, x, y, z, ry, ang = 0) => {
      const g = new THREE.PlaneGeometry(len, 0.32, Math.ceil(len / 3), 1);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 1.6);
      g.rotateZ(ang); g.rotateY(ry); g.translate(x, y, z);
      strips.push(g);
    };
    strip(2 * (FACE_X + OVER), 0, Y_GEISON + 0.4, FACE + OVER + 0.01, 0);
    strip(2 * (FACE_X + OVER), 0, Y_GEISON + 0.4, -FACE - OVER - 0.01, Math.PI);
    strip(2 * (FACE + OVER), FACE_X + OVER + 0.01, Y_GEISON + 0.4, 0, Math.PI / 2);
    strip(2 * (FACE + OVER), -FACE_X - OVER - 0.01, Y_GEISON + 0.4, 0, -Math.PI / 2);

    // --- Frontones: tímpano retranqueado, geison inclinado y estatuas ---
    const slope = Math.atan2(PED_H, FACE + OVER), rakeLen = Math.hypot(FACE + OVER, PED_H);
    for (const s of [1, -1]) {
      const tri = new THREE.Shape();
      tri.moveTo(-FACE + 0.3, 0); tri.lineTo(FACE - 0.3, 0); tri.lineTo(0, PED_H - 0.25); tri.closePath();
      const tg2 = new THREE.ExtrudeGeometry(tri, { depth: 0.8, bevelEnabled: false });
      tg2.rotateY(Math.PI / 2);
      tg2.translate(s * (FACE_X - 0.9) - (s > 0 ? 0.8 : 0) + (s > 0 ? 0 : 0), Y_CORN, 0);
      P(tg2);
      // Repisa del frontón (donde se apoyan las estatuas).
      P(box(1.3, 0.12, 2 * FACE, s * (FACE_X - 0.25), Y_CORN + 0.06, 0, false));
      for (const zs of [1, -1]) {
        const rk = new THREE.BoxGeometry(1.6, 0.62, rakeLen, 1, 1, 6);
        rk.rotateX(zs * slope);
        rk.translate(s * (FACE_X + OVER - 0.8), Y_CORN + PED_H / 2 + 0.22, zs * (FACE + OVER) / 2);
        P(rk);
        strip(rakeLen, s * (FACE_X + OVER + 0.01), Y_CORN + PED_H / 2 + 0.42, zs * (FACE + OVER) / 2, s > 0 ? Math.PI / 2 : -Math.PI / 2, (s > 0 ? zs : -zs) * slope);
      }
    }
    const sm = mergeGeometries(strips.map((g) => g.toNonIndexed()));
    this.add(bend(sm), meander, { cast: false });

    // --- Tejado de tejas de mármol ---
    const tn = tileNormal();
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc6, roughness: 0.7, normalMap: tn, normalScale: new THREE.Vector2(1.2, 1.2) });
    const roofParts = [];
    for (const zs of [1, -1]) {
      const r = new THREE.BoxGeometry(2 * (FACE_X + OVER) - 0.2, 0.4, rakeLen + 0.1, 12, 1, 4);
      const uv = r.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (2 * FACE_X) / 1.38, uv.getY(i) * rakeLen / 1.38);
      r.rotateX(zs * slope);
      r.translate(-0.0, Y_CORN + PED_H / 2 + 0.2, zs * (FACE + OVER) / 2);
      roofParts.push(r);
    }
    this.add(bend(mergeGeometries(roofParts.map((g) => g.toNonIndexed()))), roofMat);
    this.roofMat = roofMat;
    // Antefijas a lo largo de los aleros y acroteras.
    const ante = [], pg = palmetteGeo(0.55, 7, 0.05);
    for (const zs of [1, -1]) for (let x = -FACE_X - OVER + 0.5; x < FACE_X + OVER - 0.3; x += 0.69) {
      ante.push(new THREE.Matrix4().compose(new THREE.Vector3(x, Y_CORN + curv(x, FACE) + 0.05, zs * (FACE + OVER - 0.05)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), zs > 0 ? 0 : Math.PI), new THREE.Vector3(1, 1, 1)));
    }
    this.instanced(worldUV(pg.toNonIndexed()), M.marble, ante, false);
    const acroParts = [];
    for (const s of [1, -1]) {
      const big = palmetteGeo(3.6, 11, 0.3);
      big.rotateY(Math.PI / 2); big.translate(s * (FACE_X + OVER - 0.6), Y_CORN + PED_H + 0.45, 0);
      acroParts.push(big);
      for (const zs of [1, -1]) {
        const sm2 = palmetteGeo(1.9, 9, 0.25);
        sm2.rotateY(Math.PI / 2); sm2.translate(s * (FACE_X + OVER - 0.6), Y_CORN + 0.25, zs * (FACE + OVER - 0.5));
        acroParts.push(sm2);
      }
    }
    this.add(bend(worldUV(mergeGeometries(acroParts.map((g) => g.toNonIndexed())))), M.marble);

    // --- Cella: estilóbato propio, muros, antas, puertas ---
    const CW = 10.8, WT = 1.2, CX = 23.45, ANTA = 25.6, DOOR = 2.45, DOOR_H = 9.8, WALL_TOP = Y_GEISON - 0.02;
    P(box(2 * 28.6, 0.35, 2 * 11.9 + 0.7, 0, 0.175, 0));
    P(box(2 * 28.6 - 0.7, 0.35, 2 * 11.9, 0, 0.525, 0));
    const wall = (w, h, d, x, y, z) => P(box(w, h, d, x, y, z));
    const wy = 0.7, wh = WALL_TOP - 0.7;
    for (const zs of [1, -1]) wall(2 * ANTA, wh, WT, 0, wy + wh / 2, zs * (CW - WT / 2));
    for (const xs of [1, -1]) {
      const segW = CW - WT - DOOR;
      for (const zs of [1, -1]) wall(WT, wh, segW, xs * (CX - WT / 2), wy + wh / 2, zs * (DOOR + segW / 2));
      wall(WT, wh - DOOR_H, 2 * DOOR, xs * (CX - WT / 2), wy + DOOR_H + (wh - DOOR_H) / 2, 0);
    }
    const crossX = -7.65 - WT / 2;
    wall(WT, wh, 2 * (CW - WT), crossX, wy + wh / 2, 0);
    // Entablamento de los pórticos (arquitrabe sobre las 6 columnas).
    const porchTop = 0.7 + COL_H * 0.96;
    for (const xs of [1, -1]) {
      P(box(1.7, 0.9, 2 * 11.9, xs * 27.4, porchTop + 0.45, 0));
      P(box(27.4 - ANTA + 1, WALL_TOP - porchTop - 0.9, 2 * 11.9, xs * (27.4 + ANTA) / 2, porchTop + 0.9 + (WALL_TOP - porchTop - 0.9) / 2, 0));
      for (const zs of [1, -1]) P(box(27.4 - ANTA + 0.85, 0.9, 1.0, xs * (27.4 + ANTA) / 2, porchTop + 0.45, zs * 11.3));
    }
    this.cella = { CW, WT, CX, ANTA, DOOR, DOOR_H, WALL_TOP, crossX, porchTop };
    // Friso jónico de las Panateneas sobre los muros y los pórticos.
    const pf = panathenaicFrieze();
    const friezeMat = new THREE.MeshStandardMaterial({ map: pf.map, normalMap: pf.normalMap, roughness: 0.75 });
    const fz = [];
    const fstrip = (len, x, z, ry, y = porchTop + 0.9 + 0.5) => {
      const g = new THREE.PlaneGeometry(len, 1.0, Math.ceil(len / 4), 1);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 8);
      g.rotateY(ry); g.translate(x, y, z);
      fz.push(g);
    };
    fstrip(2 * ANTA, 0, CW + 0.01, 0);
    fstrip(2 * ANTA, 0, -CW - 0.01, Math.PI);
    fstrip(2 * 11.9, 27.4 + 0.51, 0, Math.PI / 2);
    fstrip(2 * 11.9, -27.4 - 0.51, 0, -Math.PI / 2);
    this.add(bend(mergeGeometries(fz.map((g) => g.toNonIndexed()))), friezeMat, { cast: false });

    // Puertas de la naos: hojas de madera chapadas en bronce, abiertas hacia dentro.
    const leaves = [];
    for (const zs of [1, -1]) {
      const d = new THREE.BoxGeometry(0.15, DOOR_H - 0.1, DOOR - 0.05);
      d.translate(0, 0, -zs * (DOOR - 0.05) / 2);
      d.rotateY(zs * 1.2);
      d.translate(CX - WT - 0.1, 0.7 + DOOR_H / 2, zs * DOOR);
      leaves.push(d);
    }
    this.add(mergeGeometries(leaves.map((g) => g.toNonIndexed())), M.bronze);

    // --- Interior: columnata en U de dos pisos ---
    const inner = [], innerUp = [];
    const lowH = 6.4, upH = WALL_TOP - 0.7 - lowH - 0.55;
    const ins = [];
    for (let i = 0; i < 10; i++) for (const zs of [1, -1]) ins.push([-5.9 + i * 3.0, zs * 6.9]);
    for (const z of [-3.45, 0, 3.45]) ins.push([-5.9, z]);
    for (const [x, z] of ins) {
      inner.push(new THREE.Matrix4().makeTranslation(x, 0.7, z));
      innerUp.push(new THREE.Matrix4().makeTranslation(x, 0.7 + lowH + 0.55, z));
    }
    this.innerPos = ins;
    this.instanced(worldUV(plainColumn(0.55, 0.46, lowH)), M.marble, inner);
    this.instanced(worldUV(plainColumn(0.4, 0.34, upH)), M.marble, innerUp);
    // Arquitrabe intermedio entre los dos pisos.
    for (const zs of [1, -1]) P(box(28.2, 0.55, 1.0, -5.9 + 13.5, 0.7 + lowH + 0.275, zs * 6.9));
    P(box(1.0, 0.55, 13.8, -5.9, 0.7 + lowH + 0.275, 0));
    // Opistodomo: cuatro columnas (jónicas en el original).
    const opi = [];
    for (const x of [-12.6, -18.2]) for (const z of [-4.6, 4.6]) opi.push([x, z]);
    this.opiPos = opi;
    this.instanced(worldUV(plainColumn(0.5, 0.44, WALL_TOP - 0.7)), M.marble, opi.map(([x, z]) => new THREE.Matrix4().makeTranslation(x, 0.7, z)));

    // Todo lo estructural, de una vez (una sola llamada de dibujo).
    const all = mergeGeometries(parts.map((g) => { const n = g.index ? g.toNonIndexed() : g; return n; }), false);
    worldUV(all);
    this.add(bend(all), M.marble);

    this.statues();
  }

  // Atenea Pártenos de oro y marfil, su estanque y las estatuas de los frontones.
  statues() {
    const M = this.mat;
    // Basa (nacimiento de Pandora en relieve, aquí liso) y estanque.
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.2, 8.06), M.marble);
    base.position.set(-1.6, 0.7 + 0.6, 0);
    const pool = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.05, 6.2), new THREE.MeshStandardMaterial({ color: 0x0d1418, roughness: 0.03, metalness: 0.2, envMapIntensity: 2 }));
    pool.position.set(4.8, 0.62, 0);
    const rim = new THREE.Mesh(worldUV(new THREE.BoxGeometry(6.1, 0.1, 6.8).toNonIndexed()), new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.4 }));
    rim.position.set(4.8, 0.66, 0);
    pool.position.y = 0.72;
    for (const m of [base, rim, pool]) { m.castShadow = m !== pool; m.receiveShadow = true; this.root.add(m); }
    // La diosa (oro en las vestiduras, marfil en la piel).
    const ath = figureModel(GODS.athena);
    const skin = ath.armL.children[0].material;
    ath.root.traverse((o) => { if (o.isMesh) { o.material = o.material === skin ? M.ivory : M.gold; o.castShadow = true; o.receiveShadow = true; } });
    const s = 5.5;
    ath.root.scale.setScalar(s);
    ath.root.position.set(-1.6, 0.7 + 1.2 + 0.9 * s, 0);
    ath.root.rotation.y = Math.PI / 2; // mira al este, a la puerta
    this.root.add(ath.root);
    this.athena = ath;

    // Frontón este: el nacimiento de Atenea; oeste: la disputa con Poseidón.
    const stone = this.mat.marble;
    const ped = (x, ry, list) => {
      for (const [id, z, sc] of list) {
        const avail = PED_H * (1 - (Math.abs(z) + 0.4) / (FACE + 0.3)) - 0.3;
        const k = Math.min(sc, avail / 1.85);
        // Figura procedural (ligera): a 15 m de altura no se distingue de la realista.
        const d = GODS[id], f = figureModel({ ...d, look: { ...d.look, model: undefined } });
        f.root.traverse((o) => { if (o.isMesh) { o.material = stone; o.castShadow = true; o.receiveShadow = true; } });
        f.root.scale.setScalar(k);
        f.root.position.set(x, Y_CORN + 0.12 + 0.9 * k + curv(x, z), z);
        f.root.rotation.y = ry;
        this.pedFigs.add(f.root);
      }
    };
    this.pedFigs = new THREE.Group();
    this.root.add(this.pedFigs);
    ped(FACE_X - 0.35, Math.PI / 2, [['zeus', 0, 1.7], ['athena', -2.5, 1.6], ['hephaestus', 2.5, 1.6], ['hera', -6.4, 1.2], ['dionysus', 6.4, 1.2]]);
    ped(-FACE_X + 0.35, -Math.PI / 2, [['athena', 1.6, 1.7], ['poseidon', -1.6, 1.7], ['hermes', 5.6, 1.25], ['aphrodite', -5.6, 1.25], ['apollo', 9.4, 0.8]]);
    // El olivo que hizo brotar Atenea, entre los dos.
    const olive = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.6, 6), stone);
    trunk.position.y = 0.8;
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 1), stone);
    crown.position.y = 1.9; crown.scale.set(1, 0.7, 0.8);
    olive.add(trunk, crown);
    olive.position.set(-FACE_X + 0.5, Y_CORN + 0.12, 0);
    this.pedFigs.add(olive);
    // Todo el grupo escultórico en una sola malla (cada figura tiene decenas de piezas).
    this.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert(), geos = [];
    const shown = (o) => { for (let p = o; p && p !== this.pedFigs; p = p.parent) if (!p.visible) return false; return true; };
    this.pedFigs.traverse((o) => {
      if (!o.isMesh || !shown(o)) return;
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      const keep = new THREE.BufferGeometry();
      keep.setAttribute('position', g.attributes.position);
      if (g.attributes.normal) keep.setAttribute('normal', g.attributes.normal); else keep.computeVertexNormals();
      keep.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      geos.push(keep);
    });
    this.root.remove(this.pedFigs);
    const merged = worldUV(mergeGeometries(geos, false), 1 / 0.8);
    this.pedFigs = new THREE.Mesh(merged, stone);
    this.pedFigs.receiveShadow = true;
    this.root.add(this.pedFigs);
  }

  colliders() {
    const W0 = this.game.physics.world, root = this.root;
    const make = (desc, lx, ly, lz, q = new THREE.Quaternion()) => {
      const p = new THREE.Vector3(lx, ly, lz).add(root.position);
      const body = W0.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x, p.y, p.z).setRotation(q));
      const c = W0.createCollider(desc, body);
      this.game.physics.register(c, this.game.props, 'prop');
    };
    const cub = (hx, hy, hz, x, y, z) => make(RAPIER.ColliderDesc.cuboid(hx, hy, hz), x, y, z);
    // Crepidoma (escalones de 53 cm: hay que subir por la rampa… o trepar).
    cub(L + 2.3, 0.6, W + 2.3, 0, -CREPIS - 0.6 - 0.18, 0);
    for (let i = 0; i < 3; i++) {
      const g = 0.7 * (2 - i), top = -CREPIS + 0.53 * (i + 1);
      cub(L + g, 0.265 + (i === 2 ? 0.06 : 0), W + g, 0, top - 0.265 + (i === 2 ? 0.06 : 0), 0);
    }
    const { len, h } = this.rampInfo;
    const ang = Math.atan2(h, len);
    make(RAPIER.ColliderDesc.cuboid(Math.hypot(len, h) / 2, 0.25, 3.5), L + len / 2 - 0.1 + Math.sin(ang) * 0.25 * 0, -h / 2 - 0.25 * Math.cos(ang) + 0.06, 0,
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -ang));
    // Columnas.
    for (const [x, z] of this.colPos) make(RAPIER.ColliderDesc.cylinder(COL_H / 2, R0), x, COL_H / 2 + 0.12, z);
    for (const [x, z] of this.porchPos) make(RAPIER.ColliderDesc.cylinder(COL_H * 0.48, R0 * 0.89), x, 0.7 + COL_H * 0.48, z);
    for (const [x, z] of this.innerPos) make(RAPIER.ColliderDesc.cylinder(6, 0.52), x, 0.7 + 6, z);
    for (const [x, z] of this.opiPos) make(RAPIER.ColliderDesc.cylinder(6, 0.5), x, 0.7 + 6, z);
    // Entablamento y tejado (se puede trepar y andar por encima).
    const top = Y_ARCH, hh = (Y_CORN - top) / 2;
    cub(FACE_X + 0.3, hh, 0.9, 0, top + hh, FACE - 0.9);
    cub(FACE_X + 0.3, hh, 0.9, 0, top + hh, -FACE + 0.9);
    cub(0.9, hh, FACE, FACE_X - 0.9, top + hh, 0);
    cub(0.9, hh, FACE, -FACE_X + 0.9, top + hh, 0);
    cub(FACE_X, 0.3, FACE, 0, Y_GEISON + 0.3, 0);
    const slope = Math.atan2(PED_H, FACE + OVER), rl = Math.hypot(FACE + OVER, PED_H);
    for (const zs of [1, -1]) make(RAPIER.ColliderDesc.cuboid(FACE_X + OVER, 0.3, rl / 2), 0, Y_CORN + PED_H / 2 + 0.15, zs * (FACE + OVER) / 2,
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), zs * slope));
    // Cella.
    const c = this.cella, wy = 0.7, wh = c.WALL_TOP - 0.7;
    cub(28.6, 0.35, 11.9, 0, 0.35, 0);
    for (const zs of [1, -1]) cub(c.ANTA, wh / 2, c.WT / 2, 0, wy + wh / 2, zs * (c.CW - c.WT / 2));
    const segW = c.CW - c.WT - c.DOOR;
    for (const xs of [1, -1]) {
      for (const zs of [1, -1]) cub(c.WT / 2, wh / 2, segW / 2, xs * (c.CX - c.WT / 2), wy + wh / 2, zs * (c.DOOR + segW / 2));
      cub(c.WT / 2, (wh - c.DOOR_H) / 2, c.DOOR, xs * (c.CX - c.WT / 2), wy + c.DOOR_H + (wh - c.DOOR_H) / 2, 0);
      cub(1.0, (c.WALL_TOP - c.porchTop) / 2, 11.9, xs * 27.4, c.porchTop + (c.WALL_TOP - c.porchTop) / 2, 0);
    }
    cub(c.WT / 2, wh / 2, c.CW - c.WT, c.crossX, wy + wh / 2, 0);
    // Estatua y su basa.
    cub(2.05, 0.6, 4.03, -1.6, 0.7 + 0.6, 0);
    make(RAPIER.ColliderDesc.cylinder(4.5, 1.6), -1.6, 0.7 + 1.2 + 4.5, 0);
  }

  update() {
    const g = this.game, cam = g.renderer.camera.position;
    const d = Math.hypot(cam.x - SITE.x, cam.z - SITE.z);
    const near = d < 170;
    this.colNear.visible = near;
    this.colFar.visible = !near;
    // Estatuas: las de los frontones hasta 260 m; la Pártenos (dentro) hasta 90 m.
    this.pedFigs.visible = d < 260;
    this.athena.root.visible = d < 90;
    const p = g.player?.pos;
    if (!p || g.selecting) return;
    const lx = p.x - SITE.x, lz = p.z - SITE.z, dp = Math.hypot(lx, lz);
    if (dp < 75 && !g.flags.parthenon) {
      g.flags.parthenon = true;
      g.hud.toast('Παρθενών', 'El templo de Atenea Pártenos, la virgen (447–432 a. C.): Ictino y Calícrates lo trazaron, Fidias dirigió las esculturas. Casi no tiene una línea recta: el suelo se arquea y las columnas se inclinan y engordan para que el ojo lo vea perfecto.', 9);
    }
    if (!g.flags.parthenos && lx > -7.6 && lx < 22 && Math.abs(lz) < 9.5 && p.y > this.y0) {
      g.flags.parthenos = true;
      g.hud.toast('Ἀθηνᾶ Παρθένος', 'Doce metros de oro y marfil, obra de Fidias. El estanque de delante mantenía húmedo el marfil y reflejaba la luz de la puerta sobre la diosa.', 8);
    }
  }
}
