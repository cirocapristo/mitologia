import * as THREE from 'three';
import { REALM_ID, IS_GREEK } from '../realms/realm.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAPIER } from '../physics/Physics.js';
import { Assets } from './assets.js';
import { shaftGeometry } from './Props.js';
import { ITEMS } from '../game/items.js';

// Construir a la griega: piezas que encajan en una rejilla de 2 m (losas,
// tarimas, muros de sillares, puertas, ventanas, columnas dóricas, tejados de
// tejas con antefijas, escaleras, vallas y hogueras). B entra y sale del modo;
// la rueda o Z eligen pieza, clic la coloca, R la gira y X derriba (te
// devuelve la mitad). No se cava: el terreno no se toca; los muros y suelos
// llevan cimiento por debajo para asentarse en las cuestas.
// Lo construido se guarda en el navegador.

const G = 2, H = 2.6, REACH = 11;
const SAVE_KEY = 'mythos.build.v1' + (IS_GREEK ? '' : '.' + REALM_ID); // cada mundo, sus casas

// ---------- Materiales ----------
let MATS = null;
function mats() {
  if (MATS) return MATS;
  const T = Assets.textures;
  const tex = (set, rep = 1) => {
    const o = {};
    for (const k of ['map', 'normalMap', 'roughnessMap']) { o[k] = set[k].clone(); o[k].repeat.set(rep, rep); o[k].needsUpdate = true; }
    return o;
  };
  MATS = {
    // Caliza dorada: la textura de mármol, entonada cálida, con variación por sillar.
    ashlar: new THREE.MeshStandardMaterial({ ...tex(T.marble, 0.5), color: new THREE.Color().setRGB(2.1, 1.9, 1.55), vertexColors: true, roughness: 1, normalScale: new THREE.Vector2(0.8, 0.8) }),
    marble: new THREE.MeshStandardMaterial({ ...tex(T.marble, 1), color: new THREE.Color().setRGB(2.5, 2.42, 2.25), roughness: 0.85 }),
    footing: new THREE.MeshStandardMaterial({ ...tex(T.rock, 0.6), color: new THREE.Color().setRGB(1.3, 1.25, 1.15), roughness: 1 }),
    wood: new THREE.MeshStandardMaterial({ ...tex(T.wood, 0.5), vertexColors: true, roughness: 1 }),
    bark: new THREE.MeshStandardMaterial({ ...tex(T.brownBark, 1), roughness: 1 }),
    tile: new THREE.MeshStandardMaterial({ color: 0xc0623e, vertexColors: true, roughness: 0.72, normalMap: T.rock.normalMap, normalScale: new THREE.Vector2(0.25, 0.25) }),
    rock: Assets.models.boulder.material,
    char: new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 1 }),
  };
  return MATS;
}

// ---------- Utilidades de geometría ----------
const _c = new THREE.Color();
function tint(g, base, vary = 0.08, warm = 0) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  _c.setRGB(base, base, base);
  const k = 1 + (Math.random() - 0.5) * vary * 2, w = (Math.random() - 0.5) * warm;
  for (let i = 0; i < n; i++) { col[i * 3] = _c.r * k * (1 + w); col[i * 3 + 1] = _c.g * k; col[i * 3 + 2] = _c.b * k * (1 - w); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const clean = (g, keepColor) => {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', ...(keepColor ? ['color'] : [])].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
};
function block(w, h, d, x, y, z, { r = 0.025, base = 1, vary = 0.08, warm = 0.06, rx = 0, ry = 0 } = {}) {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return tint(g, base, vary, warm);
}
function box(w, h, d, x, y, z) {
  return clean(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
}
const merge = (list) => mergeGeometries(list);

// Muro de sillares isódomo (hiladas iguales, juntas alternas), con zócalo
// (ortostatos más altos) y albardilla. hole = { x0, x1, y0, y1 } para puerta o ventana.
function ashlarWall(hole) {
  const out = [], t = 0.42, courses = 6, ch = (H - 0.34 - 0.12) / courses;
  const inHole = (x0, x1, y0, y1) => hole && x1 > hole.x0 + 0.01 && x0 < hole.x1 - 0.01 && y1 > hole.y0 + 0.01 && y0 < hole.y1 - 0.01;
  const course = (y0, hh, minL, maxL, depth, base) => {
    let x = -1 + (Math.random() < 0.5 ? 0 : -0.3);
    const seg = [];
    while (x < 1) { const l = minL + Math.random() * (maxL - minL); seg.push([Math.max(-1, x), Math.min(1, x + l)]); x += l; }
    for (let [a, b] of seg) {
      if (hole && y0 < hole.y1 && y0 + hh > hole.y0) {
        // Recorta el sillar contra el hueco (queda a un lado o al otro).
        if (b <= hole.x0 || a >= hole.x1) { /* fuera */ } else {
          if (a < hole.x0) out.push(block(hole.x0 - a - 0.01, hh - 0.012, depth, (a + hole.x0) / 2, y0 + hh / 2, 0, { base }));
          if (b > hole.x1) out.push(block(b - hole.x1 - 0.01, hh - 0.012, depth, (hole.x1 + b) / 2, y0 + hh / 2, 0, { base }));
          continue;
        }
      }
      if (inHole(a, b, y0, y0 + hh)) continue;
      out.push(block(b - a - 0.012, hh - 0.012, depth * (0.97 + Math.random() * 0.03), (a + b) / 2, y0 + hh / 2, (Math.random() - 0.5) * 0.008, { base }));
    }
  };
  course(0, 0.34, 0.9, 1.2, t + 0.02, 0.92); // ortostatos
  for (let i = 0; i < courses; i++) course(0.34 + i * ch, ch, 0.45, 0.85, t, 1);
  out.push(block(2.04, 0.12, t + 0.08, 0, H - 0.06, 0, { base: 1.04, r: 0.02 })); // albardilla
  return out;
}

// ---------- Piezas ----------
// snap: cell (centro de celda) | edge (borde, gira con la cámara) | corner (esquina)
// top: altura de la cara superior (para apilar encima)
// cls: dos piezas de la misma clase no pueden ocupar el mismo sitio
export const PIECES = {
  losa: { name: 'Losas de piedra', snap: 'cell', cls: 'floor', top: 0.3, cost: { piedra: 3 } },
  tarima: { name: 'Tarima de madera', snap: 'cell', cls: 'floor', top: 0.28, cost: { madera: 2 } },
  muro: { name: 'Muro de sillares', snap: 'edge', cls: 'wall', top: H, cost: { piedra: 4 } },
  puerta: { name: 'Muro con puerta', snap: 'edge', cls: 'wall', top: H, cost: { piedra: 3, madera: 1 } },
  ventana: { name: 'Muro con ventana', snap: 'edge', cls: 'wall', top: H, cost: { piedra: 3, madera: 1 } },
  columna: { name: 'Columna dórica', snap: 'corner', cls: 'column', top: H, cost: { marmol: 2 } },
  tejado: { name: 'Tejado de tejas', snap: 'cell', cls: 'roof', top: 0.95, rot: true, cost: { madera: 1, teja: 4 } },
  escalera: { name: 'Escalera', snap: 'cell', cls: 'stairs', top: H, rot: true, cost: { piedra: 4 } },
  fronton: { name: 'Frontón', snap: 'edge', cls: 'gable', top: 0.95, mirror: true, cost: { piedra: 2, marmol: 1 } },
  valla: { name: 'Valla de madera', snap: 'edge', cls: 'wall', top: 1.1, cost: { palo: 3 } },
  hoguera: { name: 'Hoguera', snap: 'cell', cls: 'fire', top: 0.3, cost: { madera: 2, piedra: 3, pedernal: 1 } },
};
export const PIECE_ORDER = Object.keys(PIECES);

// Cada pieza: lista de [geometría, material] (compartidas) y colisionadores locales.
const BUILT = {};
function buildPiece(type) {
  if (BUILT[type]) return BUILT[type];
  const M = mats(), parts = [], cols = [];
  const add = (geos, mat) => { if (geos.length) parts.push([merge(geos), mat]); };
  const footing = (w, d) => add([box(w, 1.0, d, 0, -0.5, 0)], M.footing);
  switch (type) {
    case 'losa': {
      const s = [];
      for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) s.push(block(0.985, 0.3, 0.985, x, 0.15, z, { r: 0.03, vary: 0.1 }));
      add(s, M.ashlar);
      footing(1.96, 1.96);
      cols.push({ hx: 1, hy: 0.65, hz: 1, y: -0.35 });
      break;
    }
    case 'tarima': {
      const w = [];
      for (let i = 0; i < 10; i++) w.push(block(1.98, 0.06, 0.188, 0, 0.25, -0.9 + i * 0.2, { r: 0.01, vary: 0.14, warm: 0.15, base: 0.95 }));
      for (const z of [-0.7, 0.7]) w.push(block(2, 0.18, 0.16, 0, 0.13, z, { r: 0.015, base: 0.7 }));
      add(w, M.wood);
      const posts = [];
      for (const x of [-0.85, 0.85]) for (const z of [-0.7, 0.7]) posts.push(clean(new THREE.CylinderGeometry(0.07, 0.08, 1.3, 8).translate(x, -0.6, z)));
      add(posts, M.bark);
      cols.push({ hx: 1, hy: 0.14, hz: 1, y: 0.14 });
      break;
    }
    case 'muro':
      add(ashlarWall(null), M.ashlar);
      footing(2, 0.5);
      cols.push({ hx: 1, hy: H / 2 + 0.5, hz: 0.21, y: H / 2 - 0.5 });
      break;
    case 'puerta': {
      const hole = { x0: -0.55, x1: 0.55, y0: 0, y1: 2.12 };
      add(ashlarWall(hole), M.ashlar);
      // Jambas y dintel de mármol; umbral.
      add([
        block(0.12, 2.12, 0.46, -0.61, 1.06, 0, { r: 0.015 }), block(0.12, 2.12, 0.46, 0.61, 1.06, 0, { r: 0.015 }),
        block(1.5, 0.22, 0.48, 0, 2.23, 0, { r: 0.02 }), block(1.1, 0.06, 0.46, 0, 0.03, 0, { r: 0.015 }),
      ].map((g) => clean(g)), M.marble);
      // Hoja de la puerta, entreabierta hacia dentro, de tablones con clavos de bronce.
      const leaf = [];
      for (let i = 0; i < 5; i++) leaf.push(block(0.21, 2.05, 0.05, -0.42 + i * 0.212, 1.06, 0, { r: 0.008, vary: 0.12, warm: 0.12, base: 0.75 }));
      for (const y of [0.4, 1.7]) leaf.push(block(1.04, 0.12, 0.05, 0, y, 0.05, { r: 0.008, base: 0.6 }));
      const lg = merge(leaf);
      lg.translate(0.53, 0, 0); lg.rotateY(-1.1); lg.translate(-0.53, 0, 0.18);
      add([lg], M.wood);
      footing(2, 0.5);
      cols.push({ hx: 0.225, hy: H / 2 + 0.5, hz: 0.21, x: -0.775, y: H / 2 - 0.5 }, { hx: 0.225, hy: H / 2 + 0.5, hz: 0.21, x: 0.775, y: H / 2 - 0.5 }, { hx: 1, hy: 0.24, hz: 0.21, y: 2.36 });
      break;
    }
    case 'ventana': {
      const hole = { x0: -0.38, x1: 0.38, y0: 1.08, y1: 1.86 };
      add(ashlarWall(hole), M.ashlar);
      add([block(0.96, 0.08, 0.5, 0, 1.04, 0, { r: 0.015 }), block(1.0, 0.14, 0.46, 0, 1.93, 0, { r: 0.015 })].map((g) => clean(g)), M.marble);
      // Postigos de madera abiertos.
      const sh = [];
      for (const s of [-1, 1]) {
        const g = merge([block(0.36, 0.74, 0.04, 0, 0, 0, { r: 0.006, vary: 0.1, warm: 0.12, base: 0.8 }), block(0.3, 0.05, 0.03, 0, 0.2, 0.03, { r: 0.005, base: 0.6 }), block(0.3, 0.05, 0.03, 0, -0.2, 0.03, { r: 0.005, base: 0.6 })]);
        g.translate(s * 0.18, 0, 0); g.rotateY(s * 1.35); g.translate(s * 0.4, 1.47, 0.24);
        sh.push(g);
      }
      add(sh, M.wood);
      footing(2, 0.5);
      cols.push({ hx: 1, hy: 0.77 + 0.5, hz: 0.21, y: 0.54 - 0.5 }, { hx: 1, hy: 0.37, hz: 0.21, y: 2.23 }, { hx: 0.31, hy: 0.4, hz: 0.21, x: -0.69, y: 1.47 }, { hx: 0.31, hy: 0.4, hz: 0.21, x: 0.69, y: 1.47 });
      break;
    }
    case 'columna': {
      const r = 0.2, sh = H - 0.16 - 0.24;
      const shaft = clean(shaftGeometry(r, sh).translate(0, 0.16, 0));
      const cap = [
        clean(new THREE.CylinderGeometry(r * 1.35, r * 0.88, 0.14, 32).translate(0, 0.16 + sh + 0.07, 0)),
        clean(new THREE.BoxGeometry(r * 3, 0.1, r * 3).translate(0, H - 0.05, 0)),
        clean(new THREE.BoxGeometry(0.62, 0.16, 0.62).translate(0, 0.08, 0)),
      ];
      add([shaft, ...cap], M.marble);
      add([box(0.7, 1.0, 0.7, 0, -0.5, 0)], M.footing);
      cols.push({ cyl: true, r: r + 0.02, hy: H / 2 + 0.5, y: H / 2 - 0.5 });
      break;
    }
    case 'tejado': {
      // Pendiente de 2 m hacia +z (alero en z=-1, cumbrera en z=+1), 0,95 de subida.
      const rise = 0.95, ang = Math.atan2(rise, 2), L = Math.hypot(2, rise);
      const slope = (g, x, s, lift) => { g.rotateX(-ang); g.translate(x, -1 * Math.sin(-ang) * 0 + (s + 1) / 2 * rise + lift, s); return g; };
      const tiles = [], wood = [];
      // Tejas planas (tegulae) y cobijas semicirculares (imbrices) sobre las juntas.
      for (let row = 0; row < 3; row++) for (let j = 0; j < 4; j++) {
        const s = -1 + (row + 0.5) * (2 / 3);
        tiles.push(slope(tint(new THREE.BoxGeometry(0.49, 0.03, L / 3 + 0.04), 1, 0.12, 0.1), -0.75 + j * 0.5, s, 0.06 + row * 0.004));
      }
      for (let j = 0; j <= 4; j++) for (let row = 0; row < 3; row++) {
        const s = -1 + (row + 0.5) * (2 / 3);
        const im = new THREE.CylinderGeometry(0.075, 0.085, L / 3 + 0.05, 10, 1, true, -Math.PI / 2, Math.PI);
        im.rotateX(Math.PI / 2);
        tiles.push(slope(tint(im, 0.92, 0.12, 0.1), -1 + j * 0.5, s, 0.08));
      }
      // Antefijas: palmetas de barro cocido al final de cada cobija, en el alero.
      const pal = new THREE.Shape();
      pal.moveTo(-0.08, 0); pal.lineTo(0.08, 0);
      for (let k = 0; k <= 8; k++) { const a = Math.PI * (1 - k / 8); pal.lineTo(Math.cos(a) * 0.09 * (k % 2 ? 1.15 : 0.85) * -1 * -1, 0.06 + Math.sin(a) * 0.12 * (k % 2 ? 1 : 0.8)); }
      pal.closePath();
      for (let j = 0; j <= 4; j++) {
        const g = new THREE.ExtrudeGeometry(pal, { depth: 0.02, bevelEnabled: false });
        g.translate(-1 + j * 0.5, 0.08, -1.04);
        tiles.push(tint(g, 0.85, 0.06, 0.1));
      }
      add(tiles.map((g) => clean(g, true)), M.tile);
      // Cabios y tablazón por debajo.
      for (const x of [-0.85, 0, 0.85]) wood.push(slope(tint(new RoundedBoxGeometry(0.12, 0.14, L, 1, 0.01), 0.7), x, 0, -0.02));
      wood.push(slope(tint(new RoundedBoxGeometry(2, 0.03, L, 1, 0.005), 0.85, 0.05), 0, 0, 0.04));
      add(wood.map((g) => clean(g, true)), M.wood);
      cols.push({ hx: 1, hy: 0.06, hz: L / 2, y: rise / 2 + 0.06, rx: -ang });
      break;
    }
    case 'escalera': {
      // 12 peldaños de 0,217 que suben 2,6 m en 4 m (ocupa dos celdas: la suya y la de delante).
      const s = [], n = 12, rise = H / n, run = 4 / n;
      for (let i = 0; i < n; i++) s.push(block(1.8, rise * (i + 1), run, 0, (rise * (i + 1)) / 2, -1 + run * (i + 0.5), { r: 0.02, vary: 0.1 }));
      add(s, M.ashlar);
      // Zancas laterales.
      const side = [];
      for (const x of [-0.95, 0.95]) {
        const sh = new THREE.Shape();
        sh.moveTo(-1, 0); sh.lineTo(3, 0); sh.lineTo(3, H + 0.1); sh.lineTo(3 - run, H + 0.1); sh.lineTo(-1, 0.25); sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false });
        g.rotateY(-Math.PI / 2); g.translate(x + 0.06, 0, 0);
        side.push(clean(g));
      }
      add(side, M.marble);
      add([box(2, 1, 4, 0, -0.5, 1)], M.footing);
      const ang = Math.atan2(H, 4);
      cols.push({ hx: 0.9, hy: 0.1, hz: Math.hypot(4, H) / 2, y: H / 2 - 0.05, z: 1, rx: -ang });
      break;
    }
    case 'fronton': {
      // Medio frontón triangular (R lo refleja): cierra el hastial del tejado.
      // Tímpano de sillares, cornisa inclinada de mármol y una acrótera.
      const tri = new THREE.Shape();
      tri.moveTo(-1, 0); tri.lineTo(1, 0); tri.lineTo(1, 0.95); tri.closePath();
      const g = new THREE.ExtrudeGeometry(tri, { depth: 0.36, bevelEnabled: false });
      g.translate(0, 0, -0.18);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.5);
      add([tint(g, 0.97, 0.03)], M.ashlar);
      const ang = Math.atan2(0.95, 2), L = Math.hypot(2, 0.95);
      const cor = clean(new THREE.BoxGeometry(L + 0.06, 0.12, 0.5).rotateZ(ang).translate(0, 0.475 + 0.05, 0.0));
      const base = clean(new THREE.BoxGeometry(2.02, 0.1, 0.46).translate(0, 0.05, 0));
      const akro = clean(new THREE.ConeGeometry(0.12, 0.3, 4).translate(0.95, 1.12, 0));
      add([cor, base, akro], M.marble);
      cols.push({ hx: 1, hy: 0.05, hz: 0.2, y: 0.475, rz: ang });
      break;
    }
    case 'valla': {
      const p = [];
      for (const x of [-0.95, 0, 0.95]) p.push(clean(new THREE.CylinderGeometry(0.055, 0.065, 1.4, 7).translate(x + (Math.random() - 0.5) * 0.04, 0.45, 0)));
      for (const y of [0.45, 0.9]) {
        const r = new THREE.CylinderGeometry(0.035, 0.04, 2.08, 7, 4);
        const q = r.attributes.position;
        for (let i = 0; i < q.count; i++) q.setX(i, q.getX(i) + Math.sin((q.getY(i) / 2.08 + 0.5) * Math.PI) * 0.025);
        r.computeVertexNormals();
        r.rotateZ(Math.PI / 2); r.translate(0, y, 0.06);
        p.push(clean(r));
      }
      add(p, M.bark);
      cols.push({ hx: 1, hy: 0.55, hz: 0.08, y: 0.55 });
      break;
    }
    case 'hoguera': {
      const st = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2, g = Assets.models.boulder.geometry.clone();
        g.scale(0.15 + Math.random() * 0.05, 0.12, 0.15 + Math.random() * 0.05);
        g.rotateY(Math.random() * 6); g.translate(Math.cos(a) * 0.55, 0.04, Math.sin(a) * 0.55);
        st.push(clean(g));
      }
      add(st, M.rock);
      const logs = [];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2, g = new THREE.CylinderGeometry(0.045, 0.06, 0.8, 7);
        g.translate(0, 0.4, 0); g.rotateZ(0.62); g.rotateY(a); g.translate(Math.cos(a) * -0.05, 0, Math.sin(a) * 0.05);
        logs.push(clean(g));
      }
      add(logs, M.bark);
      add([clean(new THREE.CircleGeometry(0.5, 16).rotateX(-Math.PI / 2).translate(0, 0.02, 0))], M.char);
      cols.push({ hx: 0.6, hy: 0.15, hz: 0.6, y: 0.1 });
      break;
    }
  }
  BUILT[type] = { parts, cols };
  return BUILT[type];
}

function pieceMesh(type, ghostMat) {
  const g = new THREE.Group();
  for (const [geo, mat] of buildPiece(type).parts) {
    const m = new THREE.Mesh(geo, ghostMat ?? mat);
    if (!ghostMat) { m.castShadow = m.receiveShadow = true; }
    g.add(m);
  }
  return g;
}

// Para el icono del HUD.
export function pieceModel(type) { return pieceMesh(type); }

// ---------- Fuego (hoguera) ----------
let flameTex = null;
export function fireSprites() {
  flameTex ??= (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 96, 2, 32, 80, 60);
    gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.25, 'rgba(255,190,70,0.95)'); gr.addColorStop(0.6, 'rgba(255,90,10,0.5)'); gr.addColorStop(1, 'rgba(120,20,0,0)');
    x.fillStyle = gr; x.beginPath(); x.moveTo(32, 0); x.quadraticCurveTo(64, 70, 50, 120); x.lineTo(14, 120); x.quadraticCurveTo(0, 70, 32, 0); x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(1.8, 1.4, 1.1), transparent: true }));
    s.userData = { ph: Math.random() * 10, x: (Math.random() - 0.5) * 0.3, z: (Math.random() - 0.5) * 0.3, s: 0.45 + Math.random() * 0.35 };
    g.add(s);
  }
  return g;
}

export class Building {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.order = PIECE_ORDER;
    this.defs = PIECES;
    this.icons = null;
    this.sel = 0;
    this.rot = 0;
    this.pieces = [];
    this.occ = new Map();
    this.ghostMat = {
      ok: new THREE.MeshBasicMaterial({ color: 0x8cf0b0, transparent: true, opacity: 0.38, depthWrite: false }),
      bad: new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.38, depthWrite: false }),
    };
    this.ghost = null;
    this.ghostType = null;
    // Una sola luz para la hoguera más cercana (añadir luces recompila los shaders).
    this.fireLight = new THREE.PointLight(0xff8a3a, 0, 14, 1.6);
    this.fireLight.castShadow = false;
    game.renderer.scene.add(this.fireLight);
    this.fires = [];
    this.load();
  }

  // ---------- Entrada (en el paso fijo) ----------
  update(dt) {
    const g = this.game, inp = g.input, pl = g.player;
    if (inp.wasPressed('build') && !pl.dead && !pl.riding) this.toggle(!this.active);
    this.updateFires(dt);
    if (!this.active) return;
    if (pl.dead || pl.riding || pl.climbing) return this.toggle(false);
    // Los números siguen siendo de las armas: la pieza se elige con la rueda o con Z.
    const w = inp.consumeWheel() + (inp.pressed.has('KeyZ') ? 1 : 0);
    if (w) this.select((this.sel + Math.sign(w) + PIECE_ORDER.length) % PIECE_ORDER.length);
    if (inp.wasPressed('rotate')) this.rot = (this.rot + 1) % 4;
    this.aim();
    if (inp.wasPressed('attack')) this.place();
    if (inp.wasPressed('demolish')) this.demolish();
  }

  toggle(on) {
    this.active = on;
    if (!on && this.ghost) { this.ghost.removeFromParent(); this.ghost = null; this.ghostType = null; }
    this.game.hud.showBuild(on, this);
    if (on && !this.game.flags.builtHint) {
      this.game.flags.builtHint = true;
      this.game.hud.toast('Constructor', 'Anfión levantó las murallas de Tebas tocando la lira: las piedras se colocaban solas. Tú tendrás que hacer clic.', 5);
    }
  }

  select(i) {
    this.sel = i;
    this.game.hud.showBuild(true, this);
  }

  get type() { return PIECE_ORDER[this.sel]; }

  canAfford(type) {
    const inv = this.game.inventory;
    return Object.entries(PIECES[type].cost).every(([id, n]) => inv.count(id) >= n);
  }

  // ---------- Dónde iría la pieza ----------
  aim() {
    const g = this.game, cam = g.renderer.camera, pl = g.player;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const hit = g.physics.raycast(cam.position, dir, 30, { excludeCollider: pl.motor.collider });
    let P, N = { x: 0, y: 1, z: 0 }, E = null;
    if (hit) { P = new THREE.Vector3(hit.point.x, hit.point.y, hit.point.z); N = hit.normal; E = hit.entity?.isPiece ? hit.entity : null; }
    else { P = cam.position.clone().addScaledVector(dir, 8); P.y = g.terrain.heightAt(P.x, P.z); }
    const type = this.type, def = PIECES[type];
    // Contra la cara de una pieza: un poco hacia fuera (a la celda vecina).
    const onTop = E && N.y > 0.6;
    if (E && !onTop) P.add(new THREE.Vector3(N.x, 0, N.z).multiplyScalar(0.35));
    // Rejilla.
    let x, z, ry = 0, key;
    const camYaw = Math.atan2(dir.x, dir.z);
    if (def.snap === 'cell') {
      const i = Math.floor(P.x / G), j = Math.floor(P.z / G);
      x = (i + 0.5) * G; z = (j + 0.5) * G;
      ry = def.rot ? this.rot * Math.PI / 2 + Math.round(camYaw / (Math.PI / 2)) * Math.PI / 2 : 0;
      key = `${i},${j}`;
    } else if (def.snap === 'corner') {
      const i = Math.round(P.x / G), j = Math.round(P.z / G);
      x = i * G; z = j * G; key = `${i},${j}`;
    } else {
      // El muro mira a la cámara; R lo gira 90°.
      const alongX = (Math.abs(Math.sin(camYaw)) < Math.abs(Math.cos(camYaw))) !== (this.rot % 2 === 1);
      if (alongX) { z = Math.round(P.z / G) * G; x = (Math.floor(P.x / G) + 0.5) * G; ry = 0; key = `x${x},${z}`; }
      else { x = Math.round(P.x / G) * G; z = (Math.floor(P.z / G) + 0.5) * G; ry = Math.PI / 2; key = `z${x},${z}`; }
      if (def.mirror && this.rot >= 2) ry += Math.PI;
    }
    // Altura: encima de una pieza, al nivel de la vecina o sobre el terreno.
    let y;
    if (onTop) y = E.y + PIECES[E.type].top;
    else if (E) y = E.y;
    else {
      const T = g.terrain, r = def.snap === 'edge' ? 1 : def.snap === 'corner' ? 0.3 : 0.9;
      y = -1e9;
      for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, 0]]) y = Math.max(y, T.heightAt(x + dx, z + dz));
      // Alinear con piezas cercanas que estén casi a la misma altura.
      let best = 0.45;
      for (const p of this.pieces) {
        if (Math.abs(p.x - x) > 4.5 || Math.abs(p.z - z) > 4.5) continue;
        for (const lv of [p.y, p.y + PIECES[p.type].top]) if (Math.abs(lv - y) < best) { best = Math.abs(lv - y); y = lv; }
      }
    }
    y = Math.round(y * 100) / 100;
    key = `${def.cls}:${key}:${Math.round(y * 4)}`;
    const far = Math.hypot(x - pl.pos.x, z - pl.pos.z) > REACH;
    const taken = this.occ.has(key);
    const ok = !far && !taken && this.canAfford(type) && g.terrain.heightAt(x, z) > -0.5;
    this.target = { type, x, y, z, ry, key, ok, why: far ? 'Demasiado lejos' : taken ? 'Ya hay algo ahí' : !this.canAfford(type) ? 'Faltan materiales' : '' };
    this.aimPiece = hit?.entity?.isPiece ? hit.entity : null;
    // Fantasma.
    if (this.ghostType !== type) {
      this.ghost?.removeFromParent();
      this.ghost = pieceMesh(type, this.ghostMat.ok);
      this.ghostType = type;
      g.renderer.scene.add(this.ghost);
    }
    const mat = ok ? this.ghostMat.ok : this.ghostMat.bad;
    this.ghost.traverse((o) => { if (o.isMesh) o.material = mat; });
    mat.opacity = 0.3 + Math.sin(performance.now() / 180) * 0.08;
    this.ghost.position.set(x, y, z);
    this.ghost.rotation.y = ry;
    g.hud.buildStatus(this.target, this.aimPiece);
  }

  place() {
    const t = this.target;
    if (!t) return;
    if (!t.ok) { this.game.hud.floatText(this.game.player.pos, t.why); return; }
    const inv = this.game.inventory;
    for (const [id, n] of Object.entries(PIECES[t.type].cost)) inv.remove(id, n);
    this.add(t.type, t.x, t.y, t.z, t.ry, t.key);
    const fx = new THREE.Vector3(t.x, t.y + 0.3, t.z);
    this.game.effects.dust(fx, 0xb8ae98, 8, 1.2);
    this.game.cameraRig.shake(0.08);
    this.save();
    this.game.hud.showBuild(true, this);
  }

  add(type, x, y, z, ry, key) {
    const g = this.game, def = PIECES[type];
    const group = pieceMesh(type);
    group.position.set(x, y, z);
    group.rotation.y = ry;
    g.renderer.scene.add(group);
    const piece = { isPiece: true, type, x, y, z, ry, key, group };
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    const body = g.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(q));
    for (const c of buildPiece(type).cols) {
      const desc = c.cyl ? RAPIER.ColliderDesc.cylinder(c.hy, c.r) : RAPIER.ColliderDesc.cuboid(c.hx, c.hy, c.hz);
      desc.setTranslation(c.x ?? 0, c.y ?? 0, c.z ?? 0);
      if (c.rx) desc.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), c.rx));
      if (c.rz) desc.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), c.rz));
      g.physics.register(g.physics.world.createCollider(desc, body), piece, 'piece');
    }
    piece.body = body;
    if (type === 'hoguera') {
      piece.flames = fireSprites();
      piece.flames.position.y = 0.15;
      group.add(piece.flames);
      this.fires.push(piece);
    }
    this.pieces.push(piece);
    this.occ.set(key, piece);
    return piece;
  }

  demolish() {
    const p = this.aimPiece;
    if (!p) return;
    const g = this.game;
    g.physics.remove(p.body);
    p.group.removeFromParent();
    this.pieces.splice(this.pieces.indexOf(p), 1);
    this.occ.delete(p.key);
    this.fires = this.fires.filter((f) => f !== p);
    for (const [id, n] of Object.entries(PIECES[p.type].cost)) { const back = Math.floor(n / 2); if (back) g.inventory.add(id, back); }
    g.effects.dust(new THREE.Vector3(p.x, p.y + 1, p.z), 0xa8a090, 14, 1.6);
    g.cameraRig.shake(0.15);
    this.aimPiece = null;
    this.save();
  }

  // ---------- Hogueras: llama, chispas, luz y descanso ----------
  updateFires(dt) {
    const g = this.game, pp = g.player.pos, t = performance.now() / 1000;
    let near = null, nd = 40;
    for (const f of this.fires) {
      const d = Math.hypot(f.x - pp.x, f.z - pp.z);
      if (d < nd) { nd = d; near = f; }
      if (d > 120) continue;
      for (const s of f.flames.children) {
        const u = s.userData, k = 0.8 + 0.25 * Math.sin(t * 9 + u.ph) + 0.15 * Math.sin(t * 23 + u.ph * 2);
        s.position.set(u.x + Math.sin(t * 3 + u.ph) * 0.04, 0.35 * k * u.s, u.z);
        s.scale.set(0.55 * u.s * (0.9 + 0.1 * k), 1.1 * u.s * k, 1);
      }
    }
    const L = this.fireLight;
    if (near) {
      L.position.set(near.x, near.y + 0.9, near.z);
      L.intensity = (14 + Math.sin(t * 11) * 2.5 + Math.sin(t * 27) * 1.5) * Math.min(1, (40 - nd) / 10);
      // Humo y pavesas.
      this._smokeT = (this._smokeT ?? 0) - dt;
      if (this._smokeT <= 0 && nd < 60) {
        this._smokeT = 0.35;
        g.effects.dust(new THREE.Vector3(near.x, near.y + 1.2, near.z), 0x5a5550, 1, 0.9);
        if (Math.random() < 0.6) g.effects.sparks(new THREE.Vector3(near.x, near.y + 0.5, near.z), 0xffa040, 2);
      }
      // Junto al fuego se recupera vida.
      if (nd < 3.2 && !g.player.dead && g.player.hp < g.player.maxHp) {
        g.player.heal(4 * dt);
        if (!g.flags.prometheus) {
          g.flags.prometheus = true;
          g.hud.toast('El regalo de Prometeo', 'Robó el fuego del Olimpo para dárselo a los hombres. Zeus lo encadenó a una roca y un águila le come el hígado cada día. Disfruta del calor.', 6);
        }
      }
    } else L.intensity = 0;
  }

  fireNear(p, r) {
    return this.pieces.some((o) => o.type === 'hoguera' && Math.hypot(o.x - p.x, o.z - p.z) < r);
  }

  // ---------- Guardado ----------
  save() {
    clearTimeout(this._saveT);
    this._saveT = setTimeout(() => {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.pieces.map((p) => [p.type, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.ry.toFixed(4), p.key]))); } catch { /* sin espacio */ }
    }, 400);
  }

  load() {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(SAVE_KEY)) ?? []; } catch { /* nada */ }
    for (const [type, x, y, z, ry, key] of list) if (PIECES[type] && !this.occ.has(key)) this.add(type, x, y, z, ry, key);
  }
}

export { ITEMS };
