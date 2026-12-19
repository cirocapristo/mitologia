import * as THREE from 'three';
import { Assets } from '../world/assets.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft, taperTube, bake, furMaterial, skinMaterial, featherTexture, scaleTexture, woolTexture, tiled, furTexture, paint, lumps } from './sculpt.js';
import { wing } from './Pegasus.js';
import { realify, hasHuman } from './realHuman.js';
import { REALM_MODELS, REALM_SLOT } from './realmWeapons.js';
import { REALM, IS_GREEK } from '../realms/realm.js';
import { xiphos, aspis, recurveBow, labrysModel, EMBLEM, shieldField, cyclopsClub, pickModel, heraclesClub, shovelModel, hatchetModel, spearModel, daggerModel } from './weapons.js';

// Rizos: bolitas repartidas sobre una esfera (pelo y barba de estatua griega).
function curls(n, radius, size, accept, seed = 1) {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const geos = [];
  const d = new THREE.Vector3();
  for (let i = 0, tries = 0; i < n && tries < n * 20; tries++) {
    d.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
    if (d.lengthSq() > 1 || d.lengthSq() < 0.01) continue;
    d.normalize();
    if (!accept(d)) continue;
    // Rizo redondeado: vértices soldados para sombreado suave (sin facetas).
    let g = new THREE.IcosahedronGeometry(size * (0.75 + r() * 0.5), size < 0.015 ? 0 : 1); // barba y mechones finos: 20 caras, suavizadas
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    g = mergeVertices(g);
    g.scale(1, 0.85, 1);
    g.translate(d.x * radius, d.y * radius, d.z * radius);
    geos.push(g);
    i++;
  }
  const out = mergeGeometries(geos);
  out.computeVertexNormals();
  // UV mínimas para materiales con mapa (todo el rizo usa el mismo texel).
  out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  return out;
}

// Pliegues: ondula radialmente una pieza torneada, más hacia el bajo.
function pleat(m, amount = 0.08, folds = 16) {
  const p = m.geometry.attributes.position;
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < p.count; i++) { minY = Math.min(minY, p.getY(i)); maxY = Math.max(maxY, p.getY(i)); }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const t = (maxY - y) / (maxY - minY || 1);
    const k = 1 + Math.sin(Math.atan2(x, z) * folds) * amount * t;
    p.setXYZ(i, x * k, y, z * k);
  }
  m.geometry.computeVertexNormals();
  return m;
}

// Lino encolado del linotórax: capas, costuras y una greca roja y negra.
let _linen = null;
export function linenTexture() {
  if (_linen) return _linen;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ddd0b0';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) { g.fillStyle = `rgba(120,100,70,${0.03 + Math.random() * 0.05})`; g.fillRect(0, y, 256, 1); }
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(90,70,40,${Math.random() * 0.06})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1); }
  const meander = (y0, h, col) => {
    g.fillStyle = col; g.fillRect(0, y0, 256, h);
    g.strokeStyle = '#e8d9b4'; g.lineWidth = 2;
    const u = h * 0.8, m = (h - u) / 2;
    for (let x = 0; x < 256; x += u + 4) {
      g.beginPath();
      g.moveTo(x, y0 + m + u); g.lineTo(x, y0 + m); g.lineTo(x + u, y0 + m); g.lineTo(x + u, y0 + m + u * 0.75);
      g.lineTo(x + u * 0.3, y0 + m + u * 0.75); g.lineTo(x + u * 0.3, y0 + m + u * 0.35); g.lineTo(x + u * 0.65, y0 + m + u * 0.35);
      g.stroke();
      g.beginPath(); g.moveTo(x, y0 + m + u); g.lineTo(x + u + 4, y0 + m + u); g.stroke();
    }
  };
  meander(224, 22, '#7a1d14');           // cintura
  g.fillStyle = '#1e1410'; g.fillRect(0, 220, 256, 3); g.fillRect(0, 247, 256, 3);
  meander(84, 14, '#7a1d14');            // pecho
  _linen = new THREE.CanvasTexture(c);
  _linen.colorSpace = THREE.SRGBColorSpace;
  _linen.wrapS = THREE.RepeatWrapping; // la coraza realista da la vuelta al torso
  _linen.anisotropy = 4;
  return _linen;
}

// Modelos procedurales provisionales (hasta tener glTF con animaciones).
// Todos los humanoides comparten el mismo "rig" de pivotes, así que comparten
// las animaciones de animateHumanoid(). El origen es el centro de la cápsula
// física; los pies quedan en y = -footY.

function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...opts });
}
function bronze() {
  return Assets.materials.bronze.clone(); // clon: cada actor puede parpadear al recibir daño
}
function mesh(geo, mat, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}
function limb(len, r0, r1, mat) {
  const g = new THREE.CylinderGeometry(r0, r1, len, 8);
  g.translate(0, -len / 2, 0); // cuelga del pivote
  return mesh(g, mat);
}

// Extremidad con músculo: perfil torneado (más ancho en el primer tercio).
function muscleLimb(len, r0, r1, mat, bulge = 1.15) {
  const pts = [];
  const N = 9;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const r = (r0 + (r1 - r0) * t) * (1 + (bulge - 1) * Math.sin(Math.min(1, t * 1.6) * Math.PI));
    pts.push(new THREE.Vector2(Math.max(0.001, r * Math.sin(Math.max(0.15, Math.min(1, t * 12, (1 - t) * 12)) * Math.PI / 2)), -t * len));
  }
  pts.reverse();
  const g = new THREE.LatheGeometry(pts, 16);
  return mesh(g, mat);
}

function lathe(profile, mat, segs = 18) {
  return mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segs), mat);
}

// Extremidades anatómicas continuas (loft hacia abajo: "ht" delante, "hb" detrás).
// Cada tramo acaba en cúpulas que se solapan en la articulación, así que al
// doblar codo o rodilla no se ve la junta de maniquí ni hacen falta bolas.
// Filas: [fracción del largo (negativa = por encima del pivote, en radios), ancho, delante, detrás] × r.
const LIMBS = {
  upperArm: [[-0.95, 0.35, 0.35, 0.35], [-0.6, 0.95, 0.95, 0.95], [0, 1.18, 1.1, 1.1], [0.22, 1.08, 1.05, 1.08], [0.5, 0.92, 1.08, 1.02], [0.8, 0.84, 0.86, 0.9], [1, 0.8, 0.78, 0.82], ['e', 0.45, 0.42, 0.45]],
  forearm: [[-0.55, 0.38, 0.38, 0.4], [-0.15, 0.82, 0.8, 0.85], [0.18, 0.98, 0.86, 0.84], [0.55, 0.78, 0.64, 0.66], [0.9, 0.62, 0.45, 0.47], [1, 0.6, 0.44, 0.46], ['e', 0.35, 0.3, 0.3]],
  thigh: [[-0.9, 0.6, 0.6, 0.7], [-0.4, 1.32, 1.35, 1.5], [0.12, 1.4, 1.45, 1.35], [0.5, 1.22, 1.3, 1.12], [0.85, 1.0, 1.06, 0.95], [1, 0.96, 1.0, 0.94], ['e', 0.55, 0.6, 0.5]],
  shin: [[-0.65, 0.55, 0.62, 0.5], [-0.15, 0.96, 1.06, 0.92], [0.2, 0.98, 0.88, 1.24], [0.4, 0.92, 0.82, 1.12], [0.75, 0.68, 0.68, 0.72], [0.95, 0.6, 0.62, 0.66], [1, 0.58, 0.6, 0.62], ['e', 0.35, 0.35, 0.35]],
};
function anatLimb(type, len, r, mat, scale = [1, 1]) {
  const rows = LIMBS[type];
  const secs = rows.map(([t, w, f, b], i) => {
    const y = t === 'e' ? -len - r * 0.55 : t < 0 || (i < 2 && t <= 0) ? -t * r : -t * len;
    return { y, w: w * r * scale[0], ht: f * r * scale[1], hb: b * r * scale[1] };
  });
  return mesh(loft(secs, { radial: 18, steps: 3 }), mat);
}

// Labrys: el hacha doble de Creta (la del héroe y la del Minotauro).
function labrys(scale = 1) {
  return labrysModel(scale);
}

// Peinado y barba del héroe según el personaje elegido. El pelo va en parts.hair
// (se oculta bajo el casco); la barba se ve siempre.
function heroHair(head, parts, look) {
  const style = look.hair ?? 'curls';
  const hairMat = std(look.hairColor ?? 0x24160e, { roughness: 0.75 });
  const hair = new THREE.Group();
  // Casquete inclinado hacia atrás: baja por la nuca y deja libre la frente.
  const cap = mesh(new THREE.SphereGeometry(0.126, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
  cap.rotation.x = -0.5;
  cap.scale.set(0.93, 1.07, 1.03);
  hair.add(cap);
  const face = (d) => !(d.z > 0.45 && d.y < 0.55) && !(Math.abs(d.x) > 0.85 && d.y < 0.1);
  if (style === 'curls' || style === 'pilos') {
    const c = mesh(curls(190, 0.129, 0.016, (d) => d.y > -0.35 && face(d), 7), hairMat);
    c.scale.set(0.92, 1.05, 1.02);
    hair.add(c);
  }
  if (style === 'long') {
    const c = mesh(curls(140, 0.129, 0.014, (d) => d.y > -0.2 && face(d), 11), hairMat);
    c.scale.set(0.92, 1.05, 1.02);
    const back = mesh(new THREE.CapsuleGeometry(0.1, 0.16, 4, 10), hairMat);
    back.position.set(0, -0.13, -0.07);
    back.scale.set(1.05, 1, 0.5);
    back.rotation.x = 0.18;
    hair.add(c, back);
  }
  if (style === 'braid' || style === 'bun' || style === 'short') {
    // Mechones finos sobre el casquete: textura de pelo recogido.
    const c = mesh(curls(170, 0.127, 0.0105, (d) => d.y > -0.25 && face(d) && !(d.z > 0.3 && d.y < 0.62), 13), hairMat);
    c.scale.set(0.92, 1.05, 1.02);
    c.rotation.x = -0.25;
    hair.add(c);
  }
  if (style === 'braid') {
    // Trenza que cae por la espalda.
    for (let i = 0; i < 7; i++) {
      const k = mesh(new THREE.SphereGeometry(0.04 - i * 0.003, 8, 6), hairMat);
      k.position.set(0, -0.04 - i * 0.055, -0.13 - Math.min(i, 2) * 0.02);
      k.scale.set(1, 1.3, 1);
      hair.add(k);
    }
  }
  if (style === 'bun') {
    const bun = mesh(new THREE.SphereGeometry(0.06, 10, 8), hairMat);
    bun.position.set(0, 0.07, -0.12);
    const band = mesh(new THREE.TorusGeometry(0.125, 0.01, 5, 24), std(0xffc35a, { metalness: 1, roughness: 0.3 }));
    band.rotation.x = Math.PI / 2 - 0.35;
    band.position.y = 0.05;
    hair.add(bun, band);
  }
  if (style === 'pilos') {
    // Pilos: gorro cónico de fieltro de los marinos.
    const hat = mesh(new THREE.ConeGeometry(0.135, 0.2, 16), std(0x7a6a4a, { roughness: 1 }));
    hat.position.y = 0.15;
    hair.add(hat);
  }
  hair.visible = false;
  head.add(hair);
  parts.hair.push(hair);
  const beard = look.beard ?? 'short';
  if (beard !== 'none' && !look.female) {
    const full = beard === 'full';
    // Barba: manto que sigue la mandíbula esculpida, rizos pequeños encima y bigote.
    const shell = mesh(sculptHead(false, full ? 1.1 : 1.06, [-0.25, Math.PI + 0.5, Math.PI * (full ? 0.58 : 0.62), Math.PI * (full ? 0.42 : 0.38)]), hairMat);
    shell.material.side = THREE.DoubleSide;
    // Hueco para la boca: los vértices de delante se esconden dentro de la cara.
    const sp = shell.geometry.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
      if (z > 0.05 && Math.abs(x) < 0.03 && y > -0.074) sp.setXYZ(i, x * 0.85, y, z * 0.85);
    }
    shell.geometry.computeVertexNormals();
    if (full) shell.scale.set(1, 1.12, 1);
    const tufts = mesh(curls(full ? 120 : 80, full ? 0.128 : 0.122, full ? 0.013 : 0.01, (d) => d.z > -0.05 && d.y < -0.38 && !(d.z > 0.85 && d.y > -0.6), 3), hairMat);
    tufts.scale.set(0.83, full ? 1.2 : 1.08, 1);
    const mous = mesh(new THREE.TorusGeometry(0.02, 0.0055, 5, 14, Math.PI), hairMat);
    mous.position.set(0, -0.042, 0.123);
    mous.rotation.x = -0.25;
    mous.scale.set(1.1, 0.55, 1);
    head.add(shell, tufts, mous);
  }
}

// ---------- Anatomía del héroe ----------
const g2 = (x, y, sx, sy) => Math.exp(-(x * x) / (2 * sx * sx) - (y * y) / (2 * sy * sy));

// Cabeza esculpida: una esfera densa deformada (cuencas, cejas, nariz, pómulos,
// labios, mentón y mandíbula). x derecha, y arriba, z hacia delante.
function sculptHead(female, inflate = 1, range = null, cyclops = false) {
  const geo = range ? new THREE.SphereGeometry(0.125 * inflate, 40, 16, ...range) : new THREE.SphereGeometry(0.125, 48, 36);
  const p = geo.attributes.position, v = new THREE.Vector3();
  const k = female ? 0.7 : 1;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.x *= 0.83; v.y *= 1.08; v.z *= 0.98;
    const front = THREE.MathUtils.smoothstep(v.z / 0.125, 0.1, 0.65);
    const ax = Math.abs(v.x), y = v.y;
    // Mandíbula y mentón: más estrecha abajo, barbilla adelantada.
    const low = THREE.MathUtils.smoothstep(-y, 0.0, 0.12);
    v.x *= 1 - low * (female ? 0.36 : 0.28);
    v.z *= 1 - low * 0.18 * (1 - front);
    let d = 0;
    if (cyclops) {
      // Una sola cuenca enorme bajo un ceño corrido.
      d -= 0.02 * g2(v.x, y - 0.016, 0.026, 0.019);
      d += 0.016 * g2(v.x, y - 0.05, 0.05, 0.011);
      d += 0.006 * g2(ax - 0.05, y - 0.02, 0.02, 0.03);
    } else {
      d -= 0.011 * g2(ax - 0.041, y - 0.012, 0.017, 0.012);         // cuencas de los ojos
      d += 0.009 * k * g2(ax - 0.04, y - 0.038, 0.03, 0.008);       // arco de las cejas
    }
    d += 0.007 * g2(ax - 0.062, y + 0.018, 0.018, 0.016);           // pómulos
    // Nariz: tabique que crece hacia la punta.
    const t = THREE.MathUtils.clamp((0.03 - y) / 0.058, 0, 1);
    d += 0.006 * g2(ax - 0.013, y + 0.026, 0.008, 0.007);           // aletas de la nariz
    const nw = cyclops ? 1.6 : 1, nm = cyclops ? THREE.MathUtils.smoothstep(-y, -0.004, 0.012) : 1;
    d += (0.007 + 0.036 * t * t) * (female ? 0.8 : 1) * nm * g2(v.x, 0, (0.0085 + t * 0.008) * nw, 1) * (y < 0.035 && y > -0.032 ? 1 : g2(0, y + 0.03, 1, 0.006));
    d -= 0.006 * g2(v.x, y + 0.036, 0.006, 0.004);                   // surco bajo la nariz
    d += (female ? 0.007 : 0.005) * g2(v.x, y + 0.05, 0.016, 0.006); // labios
    d -= 0.004 * g2(v.x, y + 0.057, 0.02, 0.0025);                   // comisura
    d += 0.008 * g2(v.x, y + 0.085, 0.02, 0.012) * (female ? 0.7 : 1); // mentón
    v.z += d * front;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Altura z de la superficie de la cara en (x, y): para colocar ojos y labios.
function faceZ(geo, x, y) {
  const p = geo.attributes.position;
  let best = 1, z = 0.1;
  for (let i = 0; i < p.count; i++) {
    if (p.getZ(i) <= 0) continue;
    const d = (p.getX(i) - x) ** 2 + (p.getY(i) - y) ** 2;
    if (d < best) { best = d; z = p.getZ(i); }
  }
  return z;
}

function face(head, skin, look, eyes) {
  const female = !!look.female;
  const geo = sculptHead(female);
  head.add(mesh(geo, skin));
  const white = std(0xd6cdbf, { roughness: 0.2 });
  const iris = std(look.eyeColor ?? 0x3a2414, { roughness: 0.2, emissive: 0x000000 });
  const pupil = std(0x050404, { roughness: 0.1 });
  const brow = std(look.hairColor ?? 0x24160e, { roughness: 0.9 });
  for (const s of [-1, 1]) {
    const x = s * 0.041, y = 0.012, z = faceZ(geo, x, y);
    const e = mesh(new THREE.SphereGeometry(0.0145, 14, 10), white, false);
    e.position.set(x, y, z - 0.0118);
    e.scale.set(1.05, 0.72, 1);
    const ir = mesh(new THREE.SphereGeometry(0.0072, 12, 8), iris, false);
    ir.position.set(x, y - 0.0005, z + 0.002);
    ir.scale.z = 0.4;
    const pu = mesh(new THREE.SphereGeometry(0.0035, 8, 6), pupil, false);
    pu.position.set(x, y - 0.0005, z + 0.0045);
    pu.scale.z = 0.4;
    // Párpado superior: media cáscara de piel sobre el ojo.
    const lid = mesh(new THREE.SphereGeometry(0.0156, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), skin, false);
    lid.position.set(x, y + 0.001, z - 0.0115);
    lid.scale.set(1.15, 0.85, 1.05);
    lid.rotation.x = -0.1;
    // Párpado inferior: deja ver menos esclerótica (mirada menos de dibujo).
    const low = mesh(new THREE.SphereGeometry(0.0154, 14, 6, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.32), skin, false);
    low.position.set(x, y + 0.0005, z - 0.0118);
    low.scale.set(1.12, 0.8, 1.04);
    head.add(e, ir, pu, lid, low);
    (head.userData.lids ??= []).push(lid);
    eyes.push(ir);
    // Ceja.
    const b = mesh(new THREE.CapsuleGeometry(female ? 0.002 : 0.003, 0.024, 2, 6), brow, false);
    b.rotation.z = Math.PI / 2;
    b.scale.z = 0.5;
    const bw = new THREE.Group();
    bw.add(b);
    bw.position.set(s * 0.042, 0.036, faceZ(geo, s * 0.042, 0.036) - 0.0015);
    head.add(bw);
    bw.rotation.set(-0.25, -s * 0.35, s * (female ? -0.12 : -0.05));
    // Oreja: concha aplanada con hélix.
    const ear = mesh(new THREE.SphereGeometry(0.02, 10, 8), skin);
    ear.scale.set(0.35, 1.25, 0.8);
    ear.position.set(s * 0.104, 0.002, -0.008);
    ear.rotation.y = s * 0.35;
    const lobe = mesh(new THREE.TorusGeometry(0.014, 0.004, 5, 12), skin);
    lobe.position.set(s * 0.108, 0.004, -0.008);
    lobe.rotation.y = s * 1.2;
    lobe.scale.y = 1.6;
    head.add(ear, lobe);
  }
  // Color de los labios (fino, sobre la forma esculpida).
  const lipC = new THREE.Color(look.skin ?? 0xa8765a).lerp(new THREE.Color(0x8a3a34), female ? 0.45 : 0.3);
  const lips = mesh(new THREE.CapsuleGeometry(0.0045, 0.022, 3, 8), std(lipC.getHex(), { roughness: 0.4 }), false);
  lips.rotation.z = Math.PI / 2;
  lips.position.set(0, -0.051, faceZ(geo, 0, -0.051) - 0.0035);
  lips.scale.set(1, 1, 0.6);
  head.add(lips);
}

// Mano: palma redondeada, cuatro dedos que se curvan hacia la palma (tres
// falanges cada uno), nudillos y pulgar oponible. Una sola geometría.
function handGeometry(r, side) {
  const parts = [];
  const palm = new THREE.SphereGeometry(1, 12, 10);
  palm.scale(r * 0.3, r * 0.62, r * 0.56);
  palm.translate(0, -r * 0.6, 0);
  parts.push(palm);
  for (let i = 0; i < 4; i++) {
    const L = r * (0.78 + (i === 1 ? 0.1 : i === 2 ? 0.05 : i === 3 ? -0.14 : 0));
    const z = (1.5 - i) * r * 0.26, w = r * (0.12 - (i === 3 ? 0.015 : 0));
    const x0 = side * r * 0.02, y0 = -r * 1.12, curl = side * 0.55;
    // Falanges: cada tramo se dobla un poco más hacia la palma (x = side).
    const pts = [[x0, y0 + r * 0.06, z]];
    let x = x0, y = y0, a = 0;
    for (const f of [0.45, 0.32, 0.23]) {
      a += curl * 0.55;
      x += Math.sin(a) * L * f;
      y -= Math.cos(Math.abs(a)) * L * f;
      pts.push([x, y, z * 0.95]);
    }
    parts.push(taperTube(pts, w, w * 0.75, 8, 6).toNonIndexed());
    const kn = new THREE.SphereGeometry(w * 1.1, 6, 5);
    kn.translate(x0, y0 + r * 0.02, z);
    parts.push(kn.toNonIndexed());
  }
  const th = taperTube([[side * r * 0.1, -r * 0.3, r * 0.32], [side * r * 0.2, -r * 0.55, r * 0.55], [side * r * 0.28, -r * 0.8, r * 0.58], [side * r * 0.33, -r * 0.98, r * 0.48]], r * 0.17, r * 0.11, 8, 6);
  parts.push(th.toNonIndexed());
  return mergeGeometries(parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
    return n;
  }));
}

// Pie con sandalia (suela, tiras) o descalzo.
function footMesh(r, skin, leather, bare) {
  const g = new THREE.Group();
  // Pie esculpido: talón, empeine alto, arco, metatarsos y dedos.
  const foot = mesh(loft([
    { z: -0.95 * r, y: 0.05 * r, w: 0.3 * r, ht: 0.3 * r },
    { z: -0.75 * r, y: 0.1 * r, w: 0.5 * r, ht: 0.55 * r, hb: 0.45 * r },
    { z: 0.0, y: 0.35 * r, w: 0.58 * r, ht: 0.85 * r, hb: 0.7 * r },
    { z: 1.2 * r, y: 0.0, w: 0.68 * r, ht: 0.5 * r, hb: 0.38 * r },
    { z: 2.15 * r, y: -0.12 * r, w: 0.78 * r, ht: 0.28 * r, hb: 0.25 * r, sq: 2.4 },
    { z: 2.8 * r, y: -0.16 * r, w: 0.7 * r, ht: 0.2 * r, hb: 0.2 * r, sq: 2.6 },
    { z: 2.95 * r, y: -0.17 * r, w: 0.3 * r, ht: 0.1 * r },
  ], { radial: 16, steps: 3 }), skin);
  g.add(foot);
  // Dedos: el gordo y cuatro menores.
  for (let i = 0; i < 5; i++) {
    const t = mesh(new THREE.SphereGeometry(r * (i ? 0.13 - i * 0.012 : 0.2), 8, 6), skin);
    t.position.set(r * (-0.48 + i * 0.25) * 1.0, -r * 0.2, r * (2.85 - i * i * 0.04));
    t.scale.set(1, 0.75, 1.2);
    g.add(t);
  }
  if (!bare) {
    // Suela con la silueta del pie.
    const sh = new THREE.Shape();
    sh.moveTo(0, -1.2 * r);
    sh.bezierCurveTo(0.75 * r, -1.2 * r, 0.6 * r, 0.6 * r, 0.85 * r, 1.9 * r);
    sh.bezierCurveTo(0.95 * r, 3.3 * r, -0.95 * r, 3.4 * r, -0.85 * r, 1.9 * r);
    sh.bezierCurveTo(-0.6 * r, 0.6 * r, -0.75 * r, -1.2 * r, 0, -1.2 * r);
    const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 10 });
    sg.rotateX(Math.PI / 2);
    const sole = mesh(sg, leather);
    sole.position.y = -r * 0.36;
    g.add(sole);
    // Tiras cruzadas sobre el empeine y alrededor del tobillo.
    for (const [zz, rr, rx] of [[r * 1.9, 0.62, -0.25], [r * 0.9, 0.72, -0.45]]) {
      const st = mesh(new THREE.TorusGeometry(r * rr, r * 0.07, 5, 18, Math.PI), leather);
      st.position.set(0, -r * 0.3, zz);
      st.rotation.x = rx;
      st.scale.set(1.12, 0.85, 1);
      g.add(st);
    }
    const ank = mesh(new THREE.TorusGeometry(r * 0.66, r * 0.08, 5, 18), leather);
    ank.rotation.x = Math.PI / 2;
    ank.position.set(0, r * 0.95, -r * 0.05);
    g.add(ank);
  }
  return g;
}

// Torso desnudo musculado (cíclope, Minotauro): pectorales, abdomen, trapecios,
// surco de la columna y omóplatos esculpidos sobre un loft vertical.
function brawnyTorso(R, belly, female = false) {
  const b = belly ? 1 : 0, fw = female ? 0.9 : 1;
  const g = loft(female ? [
    { y: -0.02, w: R * 0.9, ht: R * 0.6, hb: R * 0.62 },
    { y: 0.16, w: R * 0.76, ht: R * 0.54, hb: R * 0.58 },
    { y: 0.32, w: R * 0.86, ht: R * 0.58, hb: R * 0.66 },
    { y: 0.5, w: R * 1.02, ht: R * 0.66, hb: R * 0.74 },
    { y: 0.63, w: R * 1.02, ht: R * 0.64, hb: R * 0.6 },
    { y: 0.72, w: R * 0.58, ht: R * 0.42, hb: R * 0.38 },
    { y: 0.77, w: R * 0.2, ht: R * 0.15, hb: R * 0.15 },
  ] : [
    { y: -0.02, w: R * 0.86, ht: R * 0.62, hb: R * (0.66 + b * 0.12) },
    { y: 0.14, w: R * (0.84 + b * 0.14), ht: R * 0.62, hb: R * (0.68 + b * 0.42) },
    { y: 0.3, w: R * (1.0 + b * 0.1), ht: R * 0.68, hb: R * (0.76 + b * 0.36) },
    { y: 0.5, w: R * 1.17, ht: R * 0.74, hb: R * 0.82 },
    { y: 0.63, w: R * 1.12, ht: R * 0.72, hb: R * 0.66 },
    { y: 0.72, w: R * 0.62, ht: R * 0.46, hb: R * 0.4 },
    { y: 0.77, w: R * 0.2, ht: R * 0.15, hb: R * 0.15 },
  ], { radial: 28, steps: 5, deform(v, n) {
    const ax = Math.abs(v.x) / R, y = v.y, front = Math.max(0, n.z), back = Math.max(0, -n.z);
    let d = 0;
    if (female) {
      d += 0.05 * R * 4 * front * g2(ax - 0.4, y - 0.47, 0.22, 0.06);        // busto
    } else {
      d += 0.035 * R * 4 * front * g2(ax - 0.42, y - 0.5, 0.3, 0.07);        // pectorales
      d -= 0.012 * R * 4 * front * g2(ax - 0.4, y - 0.42, 0.35, 0.015);      // borde inferior del pectoral
    }
    if (female) {
      d -= 0.004 * R * 4 * front * g2(ax, y - 0.2, 0.03, 0.15);
    } else if (!belly) {
      for (const yy of [0.12, 0.22, 0.32]) d += 0.006 * R * 4 * front * g2(ax - 0.16, y - yy, 0.11, 0.035); // abdominales
      d -= 0.006 * R * 4 * front * g2(ax, y - 0.22, 0.035, 0.2);           // línea alba
    } else {
      d -= 0.01 * R * 4 * front * g2(ax, y - 0.2, 0.05, 0.02);             // ombligo
    }
    d += 0.03 * fw * R * 4 * back * g2(ax - 0.3, y - 0.66, 0.4, 0.08);     // trapecios
    d += 0.014 * R * 4 * back * g2(ax - 0.45, y - 0.48, 0.18, 0.08);       // omóplatos
    d -= 0.012 * R * 4 * back * g2(ax, y - 0.35, 0.06, 0.3);               // columna
    v.addScaledVector(n, d);
  } });
  return g;
}

// Cabeza de toro del Minotauro: cráneo ancho, morro, papada, cuernos que se afinan.
function bullHead(head, skin, metal, eyes) {
  const g = loft([
    { z: -0.19, y: 0.05, w: 0.05, ht: 0.05 },
    { z: -0.12, y: 0.06, w: 0.15, ht: 0.15, hb: 0.15 },
    { z: 0.0, y: 0.05, w: 0.175, ht: 0.16, hb: 0.17 },
    { z: 0.12, y: 0.0, w: 0.14, ht: 0.13, hb: 0.13 },
    { z: 0.23, y: -0.07, w: 0.11, ht: 0.1, hb: 0.1 },
    { z: 0.31, y: -0.11, w: 0.105, ht: 0.085, hb: 0.09, sq: 2.6 },
    { z: 0.345, y: -0.12, w: 0.09, ht: 0.07, hb: 0.07, sq: 2.6 },
    { z: 0.355, y: -0.12, w: 0.02, ht: 0.02 },
  ], { radial: 22, steps: 4, deform(v, n) {
    v.addScaledVector(n, 0.012 * g2(Math.abs(v.x) - 0.11, v.y - 0.06, 0.03, 0.03) * (v.z > -0.02 && v.z < 0.1 ? 1 : 0.3)); // arcos de los ojos
    v.addScaledVector(n, -0.01 * g2(v.x, v.z - 0.2, 0.025, 0.06) * (v.y > -0.05 ? 1 : 0));  // surco del hocico
  } });
  head.add(mesh(g, skin));
  const dark = std(0x241a16, { roughness: 0.35 });
  const nose = mesh(new THREE.SphereGeometry(0.075, 16, 10), dark);
  nose.position.set(0, -0.12, 0.325);
  nose.scale.set(1.25, 0.82, 0.5);
  const ring = mesh(new THREE.TorusGeometry(0.045, 0.008, 8, 20), metal);
  ring.position.set(0, -0.18, 0.345);
  head.add(nose, ring);
  // Mechón rizado entre los cuernos.
  const tuft = mesh(curls(60, 0.1, 0.022, (d) => d.y > 0.3, 5), std(0x1a120e, { roughness: 1 }));
  tuft.position.set(0, 0.1, -0.02);
  head.add(tuft);
  const horn = std(0xe9dfc8, { roughness: 0.45 });
  const hornTip = std(0x3a3028, { roughness: 0.35 });
  for (const x of [-1, 1]) {
    const h = mesh(taperTube([[x * 0.1, 0.13, -0.03], [x * 0.25, 0.17, -0.02], [x * 0.37, 0.27, 0.04], [x * 0.38, 0.42, 0.1]], 0.045, 0.012, 20, 10), horn);
    const tip = mesh(taperTube([[x * 0.38, 0.4, 0.095], [x * 0.375, 0.47, 0.115]], 0.016, 0.002, 4, 8), hornTip);
    head.add(h, tip);
    for (let i = 0; i < 4; i++) { // anillos de crecimiento
      const r = mesh(new THREE.TorusGeometry(0.044 - i * 0.004, 0.004, 5, 14), horn);
      r.position.set(x * (0.13 + i * 0.035), 0.14 + i * 0.008, -0.03);
      r.rotation.y = Math.PI / 2;
      head.add(r);
    }
    const ear = mesh(new THREE.SphereGeometry(0.06, 12, 8), skin);
    ear.scale.set(1.5, 0.45, 0.75);
    ear.position.set(x * 0.2, 0.06, -0.06);
    ear.rotation.z = -x * 0.3;
    const nostril = mesh(new THREE.SphereGeometry(0.016, 8, 6), std(0x050404));
    nostril.position.set(x * 0.038, -0.115, 0.36);
    head.add(ear, nostril);
    const white = mesh(new THREE.SphereGeometry(0.03, 12, 10), std(0xc9b8a0, { roughness: 0.2 }), false);
    white.position.set(x * 0.125, 0.04, 0.085);
    const e = mesh(new THREE.SphereGeometry(0.024, 12, 10), std(0x1a0a06, { roughness: 0.1, emissive: 0x000000 }), false);
    e.position.set(x * 0.132, 0.04, 0.095);
    head.add(white, e);
    eyes.push(e);
  }
}

// Cabeza del cíclope: la cabeza esculpida del héroe con un único ojo central,
// ceño corrido, nariz ancha, barba y pelo enmarañados.
function cyclopsHead(head, skin, eyes) {
  const S = 1.6;
  const inner = new THREE.Group();
  inner.scale.setScalar(S);
  inner.position.y = 0.06;
  head.add(inner);
  const geo = sculptHead(false, 1, null, true);
  inner.add(mesh(geo, skin));
  const z = faceZ(geo, 0, 0.016);
  const white = mesh(new THREE.SphereGeometry(0.03, 20, 14), std(0xe0d8c8, { roughness: 0.15 }), false);
  white.position.set(0, 0.016, z - 0.02);
  white.scale.set(1.15, 0.85, 1);
  const iris = mesh(new THREE.SphereGeometry(0.014, 16, 12), std(0x5a3a12, { roughness: 0.15, emissive: 0x000000 }), false);
  iris.position.set(0, 0.015, z + 0.0055);
  iris.scale.z = 0.45;
  const pupil = mesh(new THREE.SphereGeometry(0.0065, 10, 8), std(0x040303, { roughness: 0.1 }), false);
  pupil.position.set(0, 0.015, z + 0.0105);
  pupil.scale.z = 0.4;
  const lid = mesh(new THREE.SphereGeometry(0.032, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.38), skin, false);
  lid.position.set(0, 0.018, z - 0.021);
  lid.scale.set(1.18, 0.9, 1.05);
  inner.add(white, iris, pupil, lid);
  head.userData.lids = [lid];
  eyes.push(iris);
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.022, 10, 8), skin);
    ear.scale.set(0.38, 1.3, 0.85);
    ear.position.set(s * 0.104, 0.0, -0.01);
    ear.rotation.y = s * 0.4;
    inner.add(ear);
  }
  const parts = { hair: [] };
  heroHair(inner, parts, { hair: 'curls', hairColor: 0x2a1c12, beard: 'full' });
  for (const h of parts.hair) h.visible = true;
}

export function humanoid(kind = 'hero', look = {}) {
  const P = {
    hero: { skin: 0xa8765a, cloth: 0x7a2318, limbR: 0.058, torsoR: 0.19, legLen: 0.86, armLen: 0.62 },
    spartos: { skin: 0xd8ccb0, cloth: 0x3a3328, limbR: 0.032, torsoR: 0.15, legLen: 0.86, armLen: 0.62 },
    cyclops: { skin: 0x9c7a5c, cloth: 0x4f3a24, limbR: 0.1, torsoR: 0.3, legLen: 0.7, armLen: 0.7 },
    minotaur: { skin: 0x6a4a36, cloth: 0x5a1e14, limbR: 0.085, torsoR: 0.27, legLen: 0.82, armLen: 0.7 },
  }[kind];
  if (kind === 'hero') {
    // Aspecto del héroe elegido: tez, ropa y complexión.
    const b = (look.build ?? 1) * (look.female ? 0.9 : 1);
    Object.assign(P, { skin: look.skin ?? P.skin, cloth: look.cloth ?? P.cloth, torsoR: P.torsoR * b, limbR: P.limbR * (look.female ? 0.86 : b) });
  }
  const furry = kind === 'minotaur';
  // Piel: brillo suave y un velo rojizo en los bordes (luz que atraviesa la piel).
  // Minotauro: pelaje de toro. Espartos: hueso poroso.
  const skin = kind === 'hero' || kind === 'cyclops' ? skinMaterial(P.skin, kind === 'cyclops' ? { bumpScale: 0.4, roughness: 0.6 } : {})
    : furry ? (() => { const t = tiled(furTexture(), 5, 5); return std(P.skin, { roughness: 1, map: t, bumpMap: t, bumpScale: 1.4 }); })()
    : (() => { const t = tiled(furTexture(), 2, 2); return std(P.skin, { roughness: 0.7, bumpMap: t, bumpScale: 0.8 }); })();
  // Polifemo era pastor: taparrabos de vellón.
  const fleece = kind === 'cyclops' ? tiled(woolTexture(), 3, 2) : null;
  const cloth = std(kind === 'cyclops' ? 0xcabd9c : P.cloth, { roughness: 0.95, side: THREE.DoubleSide, ...(fleece ? { map: fleece, bumpMap: fleece, bumpScale: 2 } : {}) }); // el torno deja las caras hacia dentro
  const leather = std(0x5b3a22, { roughness: 0.85 });
  const metal = bronze();

  const root = new THREE.Group();
  const body = new THREE.Group(); // se inclina/rueda entero (esquiva, muerte)
  root.add(body);
  // Piezas de armadura (el héroe las cambia al equiparse).
  const parts = { helm: [], crest: [], chest: [], shoulders: [], greaves: [], hair: [] };
  const hips = new THREE.Group();
  hips.position.y = P.legLen - 0.9;
  body.add(hips);

  // --- Piernas: muslo, rodilla, espinilla, pie ---
  const thigh = P.legLen * 0.5, shin = P.legLen * 0.5;
  const legL = new THREE.Group(), legR = new THREE.Group();
  const kneeL = new THREE.Group(), kneeR = new THREE.Group();
  legL.position.set(-0.1, 0, 0);
  legR.position.set(0.1, 0, 0);
  for (const [leg, knee] of [[legL, kneeL], [legR, kneeR]]) {
    leg.add(kind === 'spartos' ? muscleLimb(thigh, P.limbR * 1.45, P.limbR * 1.05, skin, 1.12) : anatLimb('thigh', thigh, P.limbR, skin));
    knee.position.y = -thigh;
    leg.add(knee);
    knee.add(kind === 'spartos' ? muscleLimb(shin, P.limbR * 1.08, P.limbR * 0.75, skin, 1.18) : anatLimb('shin', shin, P.limbR, skin));
    if (kind === 'hero' || kind === 'spartos') {
      // Grebas de bronce sobre la espinilla.
      const greave = lathe([[P.limbR * 1.25, -shin * 0.92], [P.limbR * 1.45, -shin * 0.55], [P.limbR * 1.35, -shin * 0.1]], metal, 12);
      knee.add(greave);
      parts.greaves.push(greave);
    }
    // Jasón, el «monosándalos»: perdió una sandalia en el Anauro.
    const bare = look.oneSandal && leg === legL;
    const foot = kind === 'hero' ? footMesh(P.limbR, skin, leather, bare)
      : mesh(new THREE.BoxGeometry(P.limbR * 1.7, 0.045, furry ? 0.12 : 0.2), furry ? std(0x151210, { roughness: 0.6 }) : leather);
    foot.position.set(0, -shin - (kind === 'hero' ? 0.035 : 0.02), furry ? 0.02 : kind === 'hero' ? 0.0 : 0.05);
    // Rodilla: rótula redondeada que tapa la junta.
    knee.add(foot);
    if (look.talaria) {
      // Talarias: alitas de Hermes en los tobillos.
      const wing = mesh(new THREE.ConeGeometry(0.035, 0.16, 4), std(0xf4efe2, { roughness: 0.8 }));
      const side = leg === legL ? -1 : 1;
      wing.position.set(side * P.limbR * 1.2, -shin * 0.85, -0.04);
      wing.rotation.set(-1.1, 0, side * 0.5);
      wing.scale.set(1, 1, 0.25);
      knee.add(wing);
    }
    hips.add(leg);
  }

  // --- Torso ---
  const torso = new THREE.Group();
  hips.add(torso);
  let skirtMesh = null;
  const R = P.torsoR;
  if (kind === 'spartos') {
    const pelvis = mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 12), skin);
    pelvis.rotation.x = Math.PI / 2;
    torso.add(pelvis);
    const skirt = lathe([[R * 1.0, 0.05], [R * 1.3, -0.25]], cloth);
    torso.add(skirt);
    const spine = mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.6, 6), skin);
    spine.position.set(0, 0.35, -0.04);
    torso.add(spine);
    for (let i = 0; i < 5; i++) {
      const rib = mesh(new THREE.TorusGeometry(0.13 - i * 0.012, 0.014, 5, 14, Math.PI * 1.6), skin);
      rib.rotation.set(Math.PI / 2, 0, Math.PI * 0.7);
      rib.position.y = 0.58 - i * 0.075;
      torso.add(rib);
    }
  } else {
    // Faldellín (quitón) y torso torneado.
    // Quitón: corto en los guerreros, hasta la rodilla en las heroínas.
    // Los dioses visten peplo o himation hasta los tobillos.
    const hem = kind !== 'hero' ? -0.3 : look.robe ? -0.84 : look.female ? -0.47 : -0.38;
    const flare = look.robe ? 1.75 : look.female ? 1.65 : 1.42;
    const skirt = pleat(lathe([[R * 0.95, 0.08], [R * 1.05, -0.05], [R * 1.2, -0.17], [R * 1.35, -0.3], [R * flare, hem]].slice(0, hem < -0.3 ? 5 : 4), cloth, 40), 0.09, 18);
    torso.add(skirt);
    skirtMesh = skirt;
    // Torso anatómico: desnudo, bajo el linotórax o como coraza musculada
    // (la thórax stadía de bronce reproducía los músculos del pecho).
    const chest = mesh(brawnyTorso(R, kind === 'cyclops', kind === 'hero' && !!look.female), kind === 'hero' ? metal : skin);
    torso.add(chest);
    parts.chest.push(chest);
    if (kind === 'hero') {
      // Pteruges: tiras de cuero bajo la coraza.
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const strip = mesh(new THREE.BoxGeometry(0.055, 0.2, 0.012), leather);
        strip.position.set(Math.sin(a) * R * 0.98, -0.06, Math.cos(a) * R * 0.75);
        strip.rotation.y = a;
        strip.rotation.x = Math.cos(a) * 0.12;
        strip.userData.pteryx = true;
        torso.add(strip);
      }
      // Hombreras.
      for (const x of [-1, 1]) {
        const sp = mesh(new THREE.SphereGeometry(R * 0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal);
        sp.position.set(x * R * 1.05, 0.6, 0);
        sp.scale.set(1, 0.6, 0.9);
        torso.add(sp);
        parts.shoulders.push(sp);
      }
    }
    if (look.belt) {
      // El cinturón (zóster) de Hipólita, regalo de Ares.
      const belt = mesh(new THREE.TorusGeometry(R * 1.0, 0.022, 6, 28), std(0xffc35a, { metalness: 1, roughness: 0.3 }));
      belt.rotation.x = Math.PI / 2;
      belt.scale.set(1, 0.74, 1);
      belt.position.y = 0.1;
      belt.userData.belt = true;
      torso.add(belt);
    }
    if (look.lyre) {
      // Lira de concha de tortuga colgada a la cadera.
      const lyre = new THREE.Group();
      const shell = mesh(new THREE.SphereGeometry(0.07, 10, 8), std(0x6a4a24, { roughness: 0.6 }));
      shell.scale.set(1, 0.8, 0.4);
      lyre.add(shell);
      for (const x of [-1, 1]) {
        const arm = mesh(new THREE.TorusGeometry(0.1, 0.009, 5, 10, Math.PI * 0.5), std(0xd8c49a, { roughness: 0.5 }));
        arm.position.set(x * 0.1, 0.02, 0);
        arm.rotation.z = x > 0 ? 0 : Math.PI / 2;
        lyre.add(arm);
      }
      const bar = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 5), std(0x5a3b22));
      bar.rotation.z = Math.PI / 2;
      bar.position.y = 0.12;
      lyre.add(bar);
      for (let i = 0; i < 5; i++) {
        const st = mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.12, 3), std(0xf0e8d0), false);
        st.position.set(-0.04 + i * 0.02, 0.06, 0.02);
        lyre.add(st);
      }
      lyre.position.set(-R * 1.15, -0.02, -0.06);
      lyre.rotation.set(0, -Math.PI / 2, 0.25);
      torso.add(lyre);
    }
  }

  const neck = new THREE.Group();
  neck.position.y = 0.72;
  torso.add(neck);
  const nr = { hero: [0.058, 0.075], cyclops: [0.1, 0.13], minotaur: [0.1, 0.14] }[kind] ?? [0.055, 0.065];
  // Cuello que se abre en los trapecios (loft vertical: "ht" = nuca, "hb" = garganta).
  const neckMesh = mesh(loft([
    { y: -0.07, w: nr[1] * 1.9, ht: nr[1] * 0.9, hb: nr[1] * 0.75 },
    { y: -0.01, w: nr[1] * 1.15, ht: nr[1] * 0.95, hb: nr[1] * 0.85 },
    { y: 0.06, w: nr[0], ht: nr[0] * 0.98, hb: nr[0] * 0.95 },
    { y: 0.14, w: nr[0] * 0.95, ht: nr[0] * 0.9, hb: nr[0] * 0.9 },
    { y: 0.16, w: nr[0] * 0.5, ht: nr[0] * 0.5 },
  ], { radial: 18, steps: 3 }), skin);
  if (kind !== 'spartos') neck.add(neckMesh);
  const head = new THREE.Group();
  head.position.y = 0.16;
  neck.add(head);

  const eyes = [];
  if (furry) {
    bullHead(head, skin, metal, eyes);
  } else if (kind === 'cyclops') {
    cyclopsHead(head, skin, eyes);
  } else {
    if (kind === 'hero') face(head, skin, look, eyes);
    if (kind === 'spartos') {
      const skull = mesh(new THREE.SphereGeometry(0.125, 18, 14), skin);
      skull.scale.set(0.9, 1.05, 1);
      head.add(skull);
    }
    if (kind !== 'hero') {
      for (const x of [-0.042, 0.042]) {
        const e = mesh(new THREE.SphereGeometry(0.02, 8, 6), std(kind === 'spartos' ? 0x111111 : 0x2a1a10, { emissive: 0x000000 }), false);
        e.position.set(x, 0.02, 0.108);
        head.add(e);
        eyes.push(e);
      }
    }
    if (kind === 'hero' || kind === 'spartos') {
      // Casco corintio: calota, carrilleras y nasal; cimera de crin.
      const helm = lathe([[0.001, 0.16], [0.09, 0.15], [0.14, 0.09], [0.15, 0.0], [0.145, -0.07]], metal, 20);
      helm.scale.z = 1.08;
      head.add(helm);
      parts.helm.push(helm);
      for (const x of [-1, 1]) {
        const cheek = mesh(new THREE.BoxGeometry(0.03, 0.15, 0.1), metal);
        cheek.position.set(x * 0.11, -0.08, 0.07);
        cheek.rotation.y = x * 0.35;
        head.add(cheek);
        parts.helm.push(cheek);
      }
      const nasal = mesh(new THREE.BoxGeometry(0.025, 0.09, 0.02), metal);
      nasal.position.set(0, -0.02, 0.15);
      head.add(nasal);
      parts.helm.push(nasal);
      const crestMat = std(kind === 'hero' ? 0x9c1c14 : 0x1e1c18, { roughness: 1 });
      const crest = mesh(new THREE.TorusGeometry(0.17, 0.04, 6, 20, Math.PI), crestMat);
      crest.rotation.y = Math.PI / 2;
      crest.scale.set(0.45, 1.05, 1);
      crest.position.set(0, 0.07, -0.02);
      head.add(crest);
      const tail = mesh(new THREE.BoxGeometry(0.03, 0.3, 0.06), crestMat);
      tail.position.set(0, -0.03, -0.19);
      tail.rotation.x = 0.25;
      head.add(tail);
      parts.crest.push(crest, tail);
      if (kind === 'hero') heroHair(head, parts, look);
    }
  }

  // --- Brazos: hombro, codo, antebrazo, mano ---
  const armL = new THREE.Group(), armR = new THREE.Group();
  const elbowL = new THREE.Group(), elbowR = new THREE.Group();
  // Hombros pegados al torso (antes quedaba un hueco de maniquí).
  const shoulderX = R + (kind === 'hero' ? 0.035 : 0.06) + (kind === 'cyclops' ? 0.06 : furry ? 0.04 : 0);
  armL.position.set(-shoulderX, 0.6, 0);
  armR.position.set(shoulderX, 0.6, 0);
  const upper = P.armLen * 0.5, fore = P.armLen * 0.5;
  const side0 = (arm) => (arm === armL ? 1 : -1); // hacia el cuerpo
  for (const [arm, elbow] of [[armL, elbowL], [armR, elbowR]]) {
    // El primer hijo del brazo debe ser la piel (Player lo usa como material de piel).
    arm.add(kind === 'spartos' ? muscleLimb(upper, P.limbR * 1.1, P.limbR * 0.85, skin, 1.22) : anatLimb('upperArm', upper, P.limbR, skin));
    elbow.position.y = -upper;
    arm.add(elbow);
    elbow.add(kind === 'spartos' ? muscleLimb(fore, P.limbR * 0.9, P.limbR * 0.62, skin, 1.12) : anatLimb('forearm', fore, P.limbR, skin));
    if (kind !== 'spartos') {
      // Deltoides que envuelve el hombro y lo une al torso.
      const delt = mesh(new THREE.SphereGeometry(P.limbR * 1.2, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), skin);
      delt.scale.set(1.08, 1.2, 1.12);
      delt.position.set(side0(arm) * P.limbR * 0.2, -P.limbR * 0.35, 0);
      delt.rotation.z = side0(arm) * 0.3;
      arm.add(delt);
    }
    if (kind === 'hero') {
      const bracer = lathe([[P.limbR * 0.78, -fore * 0.95], [P.limbR * 0.9, -fore * 0.5]], leather, 10);
      elbow.add(bracer);
    }
    const side = arm === armL ? 1 : -1; // hacia el cuerpo
    const human = kind !== 'spartos';
    const hand = human ? mesh(handGeometry(P.limbR * 1.05, side), skin) : mesh(new THREE.SphereGeometry(P.limbR * 0.95, 8, 6), skin);
    if (!human) hand.scale.set(0.8, 1.2, 1);
    hand.position.y = human ? -fore + P.limbR * 0.2 : -fore - P.limbR * 0.6;
    elbow.add(hand);
    torso.add(arm);
  }
  const handR = new THREE.Group();
  handR.position.y = -fore;
  elbowR.add(handR);
  const handL = new THREE.Group();
  handL.position.y = -fore;
  elbowL.add(handL);

  // Capa (clámide) del héroe.
  let cape = null;
  if (kind === 'hero') {
    // Trapecio con pliegues, curvado alrededor de la espalda.
    const g = new THREE.PlaneGeometry(0.4, 0.78, 8, 8);
    const cp = g.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i), y = cp.getY(i), t = (0.39 - y) / 0.78; // 0 arriba, 1 abajo
      const w = 0.62 + t * 0.55;
      cp.setXYZ(i, x * w, y - 0.39, -Math.pow(x * 2.2, 2) * 0.12 * (1 - t * 0.5) + Math.sin(x * 38) * 0.012 * t);
    }
    g.computeVertexNormals();
    cape = mesh(g, std(look.cape ?? 0x5a1410, { roughness: 1, side: THREE.DoubleSide }));
    cape.position.set(0, 0.64, -R * 0.82);
    torso.add(cape);
  }

  // --- Armas ---
  let weapon = null, shield = null, bow = null, shieldArm = null;
  if (kind === 'cyclops') {
    const club = cyclopsClub(); // tronco de acebuche nudoso
    weapon = new THREE.Group();
    weapon.add(club);
    weapon.rotation.x = Math.PI / 2;
    handR.add(weapon);
  } else if (furry) {
    weapon = labrys(1.9);
    handR.add(weapon);
  } else {
    weapon = xiphos(kind === 'hero' ? 0.62 : 0.5);
    weapon.rotation.x = Math.PI / 2;
    handR.add(weapon);

    // Aspis (escudo hoplita): cóncavo, con reborde.
    // Escudo con el emblema de cada héroe (los espartos, la serpiente del dragón).
    const emblem = look.emblem ?? (kind === 'spartos' ? 'snake' : EMBLEM[look.model] ?? 'lambda');
    const field = look.shieldField ?? shieldField(emblem);
    const makeShield = () => aspis(emblem, field);
    shield = makeShield();
    if (kind === 'spartos') {
      shield.rotation.z = Math.PI / 2;
      shield.position.set(-0.06, -0.02, 0.05);
      handL.add(shield);
    } else {
      shield.rotation.x = Math.PI / 2;
      shield.position.set(0, 0.35, -0.3);
      torso.add(shield);
      shieldArm = makeShield();
      shieldArm.rotation.x = Math.PI / 2;
      shieldArm.position.set(-0.02, 0.1, 0.1);
      elbowL.add(shieldArm);
    }
  }
  let axe = null;
  if (kind === 'hero') {
    axe = labrys(1);
    axe.visible = false;
    handR.add(axe);
  }
  let tools = null;
  if (kind === 'hero') {
    tools = {
      'pick:1': pickModel(1), 'pick:2': pickModel(2), 'shovel:1': shovelModel(1), 'shovel:2': shovelModel(2),
      'hatchet:1': hatchetModel(1), 'hatchet:2': hatchetModel(2), club: heraclesClub(), spear: spearModel(), dagger: daggerModel(),
    };
    for (const o of Object.values(tools)) { o.visible = false; handR.add(o); }
  }
  // Roma y el Norte: sus armas en la mano (las de mano derecha, el arco y el escudo).
  let altBows = null, altShields = null;
  if (kind === 'hero' && !IS_GREEK) {
    altBows = {}; altShields = {};
    for (const w of Object.values(REALM.weapons ?? {})) for (const id of w.needs ?? []) {
      const make = REALM_MODELS[id];
      if (!make) continue;
      const slot = REALM_SLOT[id], o = make();
      o.visible = false;
      if (slot === 'bow') { handL.add(o); altBows[id] = o; } else if (slot === 'shield') {
        o.rotation.x = Math.PI / 2;
        o.position.set(-0.02, 0.1, 0.1);
        elbowL.add(o); altShields[id] = o;
      } else { handR.add(o); tools['it:' + id] = o; }
    }
  }
  if (kind === 'hero') {
    bow = recurveBow();
    bow.visible = false;
    handL.add(bow);
  }

  const rig = { lids: head.userData.lids, blinkSeed: Math.random() * 10, parts, root, body, hips, torso, neck, head, armL, armR, elbowL, elbowR, legL, legR, kneeL, kneeR, handR, handL, weapon, axe, tools, altBows, altShields, shield, shieldArm, bow, cape, eyes, footY: 0.9 };
  rig.torsoR = R;
  rig.skirt = skirtMesh;
  rig.clothMat = cloth;
  // Humano realista (MakeHuman) si el personaje tiene modelo cargado.
  if (look.model && hasHuman(look.model)) {
    realify(rig, look.model, look);
    // Monstruos: torso desnudo, solo el taparrabos (vellón del pastor, faldellín del toro).
    if (kind !== 'hero' && rig.real) {
      for (const m of [...rig.parts.tunic, ...rig.parts.chest, ...rig.parts.pteruges]) if (m) m.visible = false;
      for (const k of [kneeL, kneeR]) for (const c of k.children) c.visible = false; // suelas, pezuñas y tobilleras procedurales
    }
  }
  rig.materials = collectMaterials(root);
  return rig;
}

export function collectMaterials(root) {
  const set = new Set();
  root.traverse((o) => o.material && set.add(o.material));
  return [...set];
}

// ---------- Animación procedural ----------
// s: { move (0..1), phase, air, attack: {t (0..1), variant}, aim, dodge (0..1), hurt (0..1), dead (0..1) }
const _qa = new THREE.Quaternion(), _qe = new THREE.Quaternion(), _qs = new THREE.Quaternion(), _mb = new THREE.Matrix4();
const _el = new THREE.Vector3(), _ha = new THREE.Vector3(), _A = new THREE.Vector3(), _N = new THREE.Vector3(), _Z = new THREE.Vector3(), _o = new THREE.Vector3();
function gripShield(rig, sa) {
  // Todo en el marco del torso (que va casi derecho): hombro → codo → mano.
  _qa.setFromEuler(rig.armL.rotation);
  _qe.copy(_qa).multiply(_qs.setFromEuler(rig.elbowL.rotation));
  _el.copy(rig.elbowL.position).applyQuaternion(_qa).add(rig.armL.position);
  _ha.copy(rig.handL.position).applyQuaternion(_qe).add(_el);
  _A.subVectors(_ha, _el).normalize(); // eje del antebrazo (codo → mano)
  // Cara del escudo: horizontal y hacia fuera del cuerpo (desde el centro del
  // torso hacia el antebrazo, con algo de adelante), perpendicular al antebrazo.
  _o.addVectors(_el, _ha).multiplyScalar(0.5);
  _o.y = 0; _o.z += 0.06;
  _N.copy(_o).addScaledVector(_A, -_o.dot(_A));
  if (_N.lengthSq() < 1e-4) _N.set(-1, 0, 0);
  _N.normalize();
  _Z.crossVectors(_A, _N);
  _mb.makeBasis(_A, _N, _Z); // x del escudo = hacia la antilabe, y = cara
  _qs.setFromRotationMatrix(_mb).premultiply(_qe.invert()); // al marco del codo
  sa.quaternion.copy(_qs);
  // La antilabe (x = 0,31; y = 0,03) en la mano; el brazo, dentro del cuenco.
  const k = sa.userData.k ?? 1;
  sa.position.copy(rig.handL.position).sub(new THREE.Vector3(0.31 * k, 0.035 * k, 0).applyQuaternion(_qs));
}

export function animateHumanoid(rig, s) {
  const k = (a, b, t) => a + (b - a) * t;
  const sw = Math.sin(s.phase) * s.move, m = s.move, u = s.phase;
  // Ciclo de carrera. Convenio: rotation.x > 0 lleva el pie (o la mano) hacia
  // atrás. La pierna izquierda va hacia atrás (apoyo) cuando cos(u) > 0 y
  // avanza en el aire cuando cos(u) < 0: la rodilla se dobla al recoger la
  // pierna, no al apoyarla. La derecha va media vuelta por detrás.
  const legX = (v) => (Math.sin(v) * 0.75 - 0.1) * m;
  const kneeX = (v) => (Math.max(0, -Math.cos(v + 0.4)) * (0.5 + 0.9 * m) + Math.max(0, Math.cos(v)) * 0.3) * m + 0.05;
  const lxL = legX(u), lxR = legX(u + Math.PI), kxL = kneeX(u), kxR = kneeX(u + Math.PI);
  // set() completo: otras poses (montar a Pegaso) abren las piernas en Z.
  rig.legL.rotation.set(lxL, 0, 0);
  rig.legR.rotation.set(lxR, 0, 0);
  rig.kneeL.rotation.x = kxL;
  rig.kneeR.rotation.x = kxR;
  // Tobillos (solo en los cuerpos realistas): pie plano al apoyar, punta abajo al despegar.
  const footX = (v, lx, kx) => { const st = THREE.MathUtils.clamp(Math.cos(v) * 2, 0, 1); return -(lx + kx) * 0.8 * st + (0.3 * Math.sin(v) - 0.05) * m * (1 - st); };
  if (rig.footL) rig.footL.rotation.x = footX(u, lxL, kxL);
  if (rig.footR) rig.footR.rotation.x = footX(u + Math.PI, lxR, kxR);
  // Brazos contrarios a las piernas, codos doblados al correr.
  rig.armL.rotation.set(-Math.sin(u) * 0.55 * m + 0.04 * m, 0, -0.1 - 0.05 * m);
  rig.armR.rotation.set(Math.sin(u) * 0.55 * m + 0.04 * m, 0, 0.1 + 0.05 * m);
  rig.elbowL.rotation.set(-0.15 - m * (0.8 + 0.35 * Math.max(0, Math.sin(u))), 0, 0);
  rig.elbowR.rotation.set(-0.15 - m * (0.8 + 0.35 * Math.max(0, -Math.sin(u))), 0, 0);
  // Con escudo embrazado, el brazo izquierdo no se balancea: lo lleva firme,
  // algo separado del cuerpo, para que el escudo no atraviese cadera ni piernas.
  if (rig.shieldArm?.visible) {
    rig.armL.rotation.set(-0.08 - 0.09 * m, 0, -0.3 - 0.12 * m); // en reposo, el escudo descansa más pegado
    rig.elbowL.rotation.set(-0.35 - 0.1 * m, 0, 0);
    // Y la espada se balancea por fuera, sin cruzarse por delante del escudo.
    rig.armR.rotation.set(Math.sin(u) * 0.35 * m, 0, 0.1 + 0.25 * m);
    rig.elbowR.rotation.set(-0.15 - m * (0.45 + 0.2 * Math.max(0, -Math.sin(u))), 0, 0);
  }
  rig.baseHipY ??= rig.hips.position.y;
  // Más alto en la fase de vuelo (piernas abiertas), más bajo en el apoyo.
  rig.hips.position.y = rig.baseHipY + (Math.abs(Math.sin(u)) * 0.05 - 0.03) * m;
  // La pelvis gira con la pierna que avanza y los hombros la compensan.
  rig.hips.rotation.set(0, -Math.sin(u) * 0.12 * m, 0);
  rig.torso.rotation.set(m * 0.14, Math.sin(u) * 0.22 * m, 0);
  rig.body.rotation.set(0, 0, 0);
  rig.body.position.set(0, 0, 0);
  // Vida en reposo: respiración, brazos que se mecen y parpadeo.
  const now = performance.now() / 1000 + (rig.blinkSeed ?? 0);
  const still = 1 - Math.min(1, s.move * 2);
  const br = Math.sin(now * 1.7);
  rig.torso.rotation.x += br * 0.012 * still;
  rig.armL.rotation.z -= (0.02 + br * 0.015) * still;
  rig.armR.rotation.z += (0.02 + br * 0.015) * still;
  rig.neck.rotation.set(-br * 0.01 * still, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  // Quieto, el peso pasa despacio de una pierna a otra: la cadera se ladea,
  // la rodilla libre se afloja y los hombros compensan.
  if (still > 0 && !s.air && !s.frozen) {
    const w = Math.sin(now * 0.33) * still, ws = Math.abs(w);
    rig.hips.position.x = w * 0.022;
    rig.hips.rotation.z = -w * 0.045;
    rig.torso.rotation.z = w * 0.05;
    rig.neck.rotation.z = -w * 0.02;
    if (w > 0) rig.kneeR.rotation.x += ws * 0.16; else rig.kneeL.rotation.x += ws * 0.16;
    if (w > 0) rig.legR.rotation.x -= ws * 0.06; else rig.legL.rotation.x -= ws * 0.06;
  } else rig.hips.position.x = 0;
  // Al girar corriendo, el cuerpo se inclina hacia dentro de la curva.
  if (s.lean) rig.body.rotation.z = s.lean;
  // Aterrizaje: las rodillas amortiguan y la cadera baja un momento.
  if (s.land > 0) {
    const l = Math.sin(Math.min(1, s.land) * Math.PI);
    rig.kneeL.rotation.x += l * 0.6; rig.kneeR.rotation.x += l * 0.6;
    rig.legL.rotation.x -= l * 0.35; rig.legR.rotation.x -= l * 0.35;
    rig.hips.position.y -= l * 0.09;
    rig.torso.rotation.x += l * 0.18;
  }
  // Mirada: la cabeza se vuelve (cuello y cabeza a medias) hacia lo que mira.
  if (s.look) {
    const yy = THREE.MathUtils.clamp(s.look.yaw, -1.1, 1.1), pp = THREE.MathUtils.clamp(s.look.pitch, -0.45, 0.45);
    rig.neck.rotation.y = yy * 0.4;
    rig.head.rotation.set(pp, yy * 0.6, 0);
  }
  if (rig.lids) {
    const closed = (now % 4.1) < 0.12 || (now % 9.7) < 0.1;
    for (const l of rig.lids) l.rotation.x = closed ? 1.25 : -0.1;
  }

  if (s.air) {
    rig.legL.rotation.x = -0.6;
    rig.legR.rotation.x = 0.25;
    rig.kneeL.rotation.x = 0.9;
    rig.kneeR.rotation.x = 0.5;
    rig.armL.rotation.z = -0.5;
    rig.armR.rotation.z = 0.5;
  }

  if (s.climb !== undefined && s.climb !== null) {
    // Escalada: brazos arriba alternando, piernas empujando.
    const c = Math.sin(s.climb);
    rig.armL.rotation.set(-2.6 + c * 0.5, 0, -0.25);
    rig.armR.rotation.set(-2.6 - c * 0.5, 0, 0.25);
    rig.legL.rotation.x = -0.5 - c * 0.45;
    rig.legR.rotation.x = -0.5 + c * 0.45;
    rig.kneeL.rotation.x = 0.9 + c * 0.5;
    rig.kneeR.rotation.x = 0.9 - c * 0.5;
    rig.elbowL.rotation.x = -0.4 - c * 0.3;
    rig.elbowR.rotation.x = -0.4 + c * 0.3;
    rig.torso.rotation.x = -0.1;
  }

  if (s.glide) {
    // Planeo: brazos en cruz, cuerpo tumbado.
    rig.body.rotation.x = 1.05;
    rig.body.position.y = 0.55;
    rig.armL.rotation.set(-0.1, 0, -1.45);
    rig.armR.rotation.set(-0.1, 0, 1.45);
    rig.legL.rotation.x = 0.1;
    rig.legR.rotation.x = -0.05;
  }

  if (s.aim) {
    rig.torso.rotation.y = 0.9;
    rig.armL.rotation.set(-Math.PI / 2, 0, -0.9);
    rig.armR.rotation.set(-Math.PI / 2 + 0.1, 0, 0.6);
    rig.elbowL.rotation.x = 0;
    rig.elbowR.rotation.x = -1.6;
  }

  if (s.block) {
    // Guardia: antebrazo cruzado delante del pecho, escudo de frente.
    rig.armL.rotation.set(-0.6, 1.5, -0.4);
    rig.elbowL.rotation.x = -1.5;
    rig.armR.rotation.set(-0.5, 0, 0.25);
    rig.kneeL.rotation.x = rig.kneeR.rotation.x = 0.35;
    rig.torso.rotation.y = -0.2;
    rig.torso.rotation.x = 0.15;
  }

  if (s.attack) {
    const t = s.attack.t;
    const wind = Math.min(1, t / 0.3), strike = THREE.MathUtils.smoothstep(t, 0.3, 0.55);
    if (s.attack.variant === 3) {
      // Barrido pesado a dos manos (hacha).
      const sweep = k(k(0, 1.7, wind), -1.5, strike);
      rig.armR.rotation.set(-1.3, 0, sweep * 0.6);
      rig.armL.rotation.set(-1.3, 0, sweep * 0.6 + 0.5);
      rig.torso.rotation.y = sweep;
      rig.torso.rotation.x = 0.15;
    } else if (s.attack.variant === 4) {
      // Golpe de escudo.
      // Desde la guardia: recoge el escudo y lo empuja al frente con el antebrazo cruzado.
      rig.armL.rotation.set(k(k(-0.6, -0.25, wind), -1.15, strike), 1.5, -0.4);
      rig.elbowL.rotation.x = k(k(-1.5, -1.7, wind), -0.95, strike);
      rig.torso.rotation.y = k(k(0, 0.5, wind), -0.4, strike);
      rig.body.position.z = 0.25 * strike;
    } else if (s.attack.variant === 2) {
      // Golpe vertical descendente.
      rig.armR.rotation.set(k(k(0, -2.9, wind), 0.3, strike), 0, 0.15);
      if (rig.shieldArm?.visible) { rig.armL.rotation.set(-0.6, 1.5, -0.4); rig.elbowL.rotation.x = -1.5; } // el escudo, en guardia
      else rig.armL.rotation.set(k(k(0, -2.6, wind), 0.2, strike), 0, -0.15);
      rig.torso.rotation.x = k(-0.2 * wind, 0.4, strike);
    } else {
      const dir = s.attack.variant === 0 ? 1 : -1;
      rig.armR.rotation.set(-1.5, 0, k(k(0, 1.3 * dir, wind), -1.1 * dir, strike));
      rig.torso.rotation.y = k(k(0, 0.6 * dir, wind), -0.7 * dir, strike);
    }
  }

  if (s.dodge > 0) {
    rig.body.rotation.x = s.dodge * Math.PI * 2;
    rig.body.position.y = -0.35 * Math.sin(s.dodge * Math.PI);
    rig.legL.rotation.x = rig.legR.rotation.x = -1.2;
    rig.kneeL.rotation.x = rig.kneeR.rotation.x = 1.8;
    rig.elbowL.rotation.x = rig.elbowR.rotation.x = -1.4;
  }
  if (rig.cape) {
    // La capa ondea hacia atrás con la velocidad.
    const t = performance.now() / 1000;
    rig.cape.rotation.x = 0.08 + s.move * 0.55 + (s.air ? 0.5 : 0) + Math.sin(t * 3 + s.phase) * 0.05 * (0.3 + s.move);
  }
  if (s.hurt > 0) rig.torso.rotation.x -= s.hurt * 0.5;
  if (s.dead > 0) {
    rig.body.rotation.x = -s.dead * Math.PI / 2;
    rig.body.position.y = -s.dead * 0.6;
  }
  // Escudo embrazado como un hoplita: el antebrazo pasa por la brazalera del
  // centro (porpax) y la mano agarra la cuerda junto al borde (antilabe). El
  // escudo va solidario con el antebrazo y gira sobre él para quedar con la
  // cara hacia fuera (al costado al correr, de frente en guardia).
  const sa = rig.shieldArm;
  if (sa && sa.parent === rig.elbowL && sa.visible) gripShield(rig, sa);
}

export function setFlash(rig, amount, color = 0xffffff) {
  for (const m of rig.materials) {
    if (!m.emissive) continue;
    m.userData.baseEmissive ??= m.emissive.clone();
    if (amount > 0) m.emissive.set(color).multiplyScalar(amount);
    else m.emissive.copy(m.userData.baseEmissive);
  }
}

// Alas de Dédalo: las mismas alas de plumas de verdad que Pegaso (hueso en tres
// tramos, remeras y coberteras que se pliegan), en blanco cera y más pequeñas.
// «frame» las tumba en horizontal cuando el cuerpo se echa hacia delante al planear.
export function wingsModel() {
  const g = new THREE.Group();
  const frame = new THREE.Group();
  frame.rotation.x = -1.12;
  g.add(frame);
  g.userData.wings = [];
  for (const side of [-1, 1]) {
    const w = wing(side, 0xf3ece0, 0xdcc394, { roughness: 0.7 });
    w.root.scale.setScalar(0.7);
    w.root.position.x = side * 0.09;
    frame.add(w.root);
    g.userData.wings.push({ ...w, side });
  }
  g.position.set(0, 0.5, -0.17);
  g.visible = false;
  return g;
}

// Arpía: rostro y hombros de mujer, cuerpo de plumas, alas y patas de rapaz.
export function harpyModel() {
  const fTex = tiled(featherTexture(), 3, 3);
  const feather = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, map: fTex, bumpMap: fTex, bumpScale: 1.5, roughness: 0.95 });
  const skin = skinMaterial(0xb08a70);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  // Plumaje del cuerpo (loft vertical: "ht" = espalda, "hb" = pecho).
  const plum = mesh(loft([
    { y: -0.46, z: -0.12, w: 0.03, ht: 0.03 },
    { y: -0.38, z: -0.06, w: 0.12, ht: 0.1, hb: 0.12 },
    { y: -0.2, w: 0.17, ht: 0.14, hb: 0.17 },
    { y: 0.0, w: 0.17, ht: 0.13, hb: 0.15 },
    { y: 0.16, w: 0.165, ht: 0.11, hb: 0.12 },
    { y: 0.24, w: 0.12, ht: 0.08, hb: 0.08 },
    { y: 0.27, w: 0.05, ht: 0.04 },
  ], { radial: 22, shade: [0x5a4434, 0x8a7258], belly: -0.2 }), feather);
  body.add(plum);
  // Hombros, cuello y escote de piel sobre el plumaje.
  const torso = mesh(loft([
    { y: 0.1, w: 0.12, ht: 0.08, hb: 0.085 },
    { y: 0.2, w: 0.155, ht: 0.085, hb: 0.08 },
    { y: 0.27, w: 0.15, ht: 0.075, hb: 0.07 },
    { y: 0.32, w: 0.06, ht: 0.05, hb: 0.05 },
    { y: 0.4, w: 0.045, ht: 0.045, hb: 0.042 },
    { y: 0.43, w: 0.04, ht: 0.04 },
  ], { radial: 20 }), skin);
  body.add(torso);
  // Gorguera de plumas que tapa la unión.
  const ruffle = mesh(curls(120, 0.16, 0.03, (d) => Math.abs(d.y) < 0.25, 9), feather);
  paint(ruffle.geometry, 0x6a5440);
  ruffle.position.y = 0.16;
  ruffle.scale.set(1.05, 0.6, 0.8);
  body.add(ruffle);
  const head = new THREE.Group();
  head.position.set(0, 0.52, 0.01);
  head.scale.setScalar(0.95);
  body.add(head);
  const eyes = [];
  face(head, skin, { female: true, skin: 0xb08a70, hairColor: 0x15100c, eyeColor: 0x6a1a0a }, eyes);
  const parts = { hair: [] };
  heroHair(head, parts, { hair: 'long', hairColor: 0x15100c, female: true, beard: 'none' });
  for (const h of parts.hair) h.visible = true;
  // Alas de plumas oscuras (horneadas: dos mallas por ala).
  const wings = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.12 * side, 0.22, -0.08);
    const w = wing(side, 0x4a3a2c, 0x221a14);
    w.root.scale.setScalar(0.5);
    w.root.rotation.x = 0.2;
    w.segs[1].rotation.y = -side * 0.15;
    w.segs[2].rotation.y = -side * 0.25;
    const tmp = new THREE.Group();
    tmp.add(w.root);
    pivot.add(bake(tmp));
    body.add(pivot);
    wings.push(pivot);
  }
  // Cola en abanico.
  const tailMat = std(0x3a2c22, { roughness: 0.9, side: THREE.DoubleSide });
  for (let i = -3; i <= 3; i++) {
    const f = mesh(new THREE.PlaneGeometry(0.07, 0.38), tailMat);
    f.geometry.translate(0, -0.19, 0);
    f.position.set(0, -0.4, -0.13);
    f.rotation.set(0.5, 0, i * 0.16);
    body.add(f);
  }
  // Patas de rapaz: muslo de plumas, tarso escamoso, dedos y garras.
  const sTex = tiled(scaleTexture(), 1, 4);
  const scaly = std(0xb09a5a, { map: sTex, bumpMap: sTex, bumpScale: 1, roughness: 0.6 });
  const claw = std(0x1a1612, { roughness: 0.3 });
  const talons = [];
  for (const x of [-0.08, 0.08]) {
    const leg = new THREE.Group();
    leg.position.set(x, -0.28, 0.03);
    const thigh = mesh(new THREE.SphereGeometry(0.075, 12, 10), feather);
    thigh.scale.set(0.9, 1.4, 1);
    paint(thigh.geometry, 0x5a4434);
    const tars = mesh(loft([{ y: -0.05, w: 0.024, ht: 0.026 }, { y: -0.2, w: 0.018, ht: 0.02 }, { y: -0.3, w: 0.02, ht: 0.022 }, { y: -0.31, w: 0.01, ht: 0.01 }], { radial: 10, steps: 3 }), scaly);
    leg.add(thigh, tars);
    for (const a of [-0.5, 0, 0.5, Math.PI]) {
      const len = a === Math.PI ? 0.06 : 0.085;
      const dx = Math.sin(a), dz = Math.cos(a);
      const toe = mesh(taperTube([[0, -0.3, 0], [dx * len * 0.6, -0.31, dz * len * 0.6], [dx * len, -0.315, dz * len]], 0.012, 0.009, 4, 6), scaly);
      const c = mesh(taperTube([[dx * len, -0.315, dz * len], [dx * (len + 0.025), -0.32, dz * (len + 0.025)], [dx * (len + 0.035), -0.345, dz * (len + 0.035)]], 0.008, 0.0008, 6, 6), claw);
      leg.add(toe, c);
    }
    body.add(leg);
    talons.push(leg);
  }
  const rig = { root, body, head, wings, talons, eyes };
  rig.materials = collectMaterials(root);
  return rig;
}

// Patas de cuadrúpedo: loft hacia abajo con rodilla/corvejón y pezuña.
// pts: [[y, z, ancho, fondo]]; "ht" mira hacia delante.
function quadLeg(pts, mat, hoofMat, hoofH = 0.05) {
  const g = new THREE.Group();
  const secs = pts.map(([y, z, w, d]) => ({ y, z, w, ht: d, hb: d }));
  // Cúpula arriba: la pata entra redondeada en el cuerpo, sin tapa plana.
  const [y0, z0, w0, d0] = pts[0];
  secs.unshift({ y: y0 + w0 * 0.9, z: z0, w: w0 * 0.25, ht: d0 * 0.25 }, { y: y0 + w0 * 0.55, z: z0, w: w0 * 0.75, ht: d0 * 0.75 });
  const last = pts[pts.length - 1];
  secs.push({ y: last[0] - 0.005, z: last[1], w: last[2] * 0.5, ht: last[3] * 0.5 });
  g.add(mesh(loft(secs, { radial: 12, steps: 3 }), mat));
  if (hoofMat) {
    const hoof = mesh(new THREE.CylinderGeometry(last[2] * 0.95, last[2] * 1.2, hoofH, 12), hoofMat);
    hoof.position.set(0, last[0] - hoofH / 2, last[1] + last[2] * 0.15);
    hoof.scale.z = 1.25;
    g.add(hoof);
  }
  return g;
}

export function sheepModel() {
  const wTex = tiled(woolTexture(), 4, 3);
  const wool = std(0xe4dccb, { roughness: 1, map: wTex, bumpMap: wTex, bumpScale: 1.2 });
  const faceM = furMaterial(2, 2, { roughness: 0.85 });
  const hoofM = std(0x1a1612, { roughness: 0.5 });
  const root = new THREE.Group();
  const body = mesh(loft([
    { z: -0.6, y: 0.22, w: 0.08, ht: 0.08 },
    { z: -0.5, y: 0.22, w: 0.32, ht: 0.32, hb: 0.3 },
    { z: -0.1, y: 0.24, w: 0.4, ht: 0.38, hb: 0.36 },
    { z: 0.3, y: 0.25, w: 0.37, ht: 0.37, hb: 0.33 },
    { z: 0.52, y: 0.3, w: 0.24, ht: 0.26, hb: 0.24 },
    { z: 0.6, y: 0.33, w: 0.08, ht: 0.08 },
  ], { radial: 40, steps: 8, deform: (v, n) => lumps(v, n, 0.07, 22) }), wool);
  root.add(body);
  const head = new THREE.Group();
  head.position.set(0, 0.38, 0.58);
  head.add(mesh(loft([
    { z: -0.1, y: 0.04, w: 0.03, ht: 0.03 },
    { z: -0.04, y: 0.04, w: 0.1, ht: 0.11, hb: 0.1 },
    { z: 0.07, y: -0.01, w: 0.085, ht: 0.085, hb: 0.085 },
    { z: 0.18, y: -0.06, w: 0.055, ht: 0.06, hb: 0.055 },
    { z: 0.23, y: -0.08, w: 0.045, ht: 0.045, hb: 0.045 },
    { z: 0.245, y: -0.08, w: 0.015, ht: 0.015 },
  ], { radial: 16, shade: [0x2a2420, 0x231e1a] }), faceM));
  const cap = mesh(curls(45, 0.085, 0.022, (d) => d.y > 0.35, 4), wool);
  cap.position.set(0, 0.06, -0.04);
  head.add(cap);
  for (const x of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.05, 10, 6), faceM);
    paint(ear.geometry, 0x2a2420);
    ear.scale.set(1.4, 0.32, 0.6);
    ear.position.set(x * 0.12, 0.02, -0.03);
    ear.rotation.z = x * 0.35;
    const eye = mesh(new THREE.SphereGeometry(0.014, 10, 8), std(0x3a2a10, { roughness: 0.1 }));
    eye.position.set(x * 0.07, 0.02, 0.03);
    head.add(ear, eye);
  }
  root.add(head);
  const legs = [];
  const legM = furMaterial(1, 3, { roughness: 0.85 });
  for (const [x, z] of [[-0.18, 0.35], [0.18, 0.35], [-0.18, -0.35], [0.18, -0.35]]) {
    const l = quadLeg([[0, 0, 0.05, 0.055], [-0.15, 0, 0.032, 0.035], [-0.22, 0, 0.034, 0.036], [-0.36, 0.005, 0.026, 0.028]], legM, hoofM, 0.04);
    paint(l.children[0].geometry, 0x2a2420);
    l.position.set(x, 0, z);
    root.add(l);
    legs.push(l);
  }
  return { root, head, legs, materials: collectMaterials(root) };
}

// La cierva de Cerinea: esbelta, pelaje leonado con vientre claro, cornamenta de oro.
export function deerModel() {
  const hide = furMaterial(5, 5, { roughness: 0.9 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd36a, metalness: 1, roughness: 0.25, emissive: 0x6a4a00, emissiveIntensity: 0.6 });
  const hoofM = std(0x1a1410, { roughness: 0.4 });
  const shade = [0xa0703f, 0xe6d8c0];
  const root = new THREE.Group();
  root.add(mesh(loft([
    { z: -0.62, y: 0.32, w: 0.05, ht: 0.05 },
    { z: -0.55, y: 0.31, w: 0.16, ht: 0.18, hb: 0.2 },
    { z: -0.36, y: 0.3, w: 0.19, ht: 0.2, hb: 0.23 },
    { z: -0.08, y: 0.26, w: 0.19, ht: 0.19, hb: 0.24 },
    { z: 0.25, y: 0.28, w: 0.18, ht: 0.2, hb: 0.24 },
    { z: 0.43, y: 0.37, w: 0.13, ht: 0.15, hb: 0.17 },
    { z: 0.53, y: 0.55, w: 0.085, ht: 0.09, hb: 0.11 },
    { z: 0.62, y: 0.77, w: 0.065, ht: 0.07, hb: 0.075 },
    { z: 0.67, y: 0.88, w: 0.055, ht: 0.055 },
  ], { radial: 22, steps: 5, shade, belly: -0.25 }), hide));
  // Cola corta con envés blanco.
  const tail = mesh(new THREE.SphereGeometry(0.05, 10, 8), std(0xf0e8dc, { roughness: 1 }));
  tail.position.set(0, 0.42, -0.6);
  tail.scale.set(0.8, 1.4, 0.6);
  tail.rotation.x = -0.5;
  root.add(tail);
  const head = new THREE.Group();
  head.position.set(0, 0.9, 0.68);
  head.add(mesh(loft([
    { z: -0.09, y: 0.02, w: 0.03, ht: 0.03 },
    { z: -0.04, y: 0.02, w: 0.08, ht: 0.085, hb: 0.07 },
    { z: 0.06, y: -0.01, w: 0.068, ht: 0.065, hb: 0.06 },
    { z: 0.17, y: -0.04, w: 0.042, ht: 0.045, hb: 0.04 },
    { z: 0.24, y: -0.055, w: 0.032, ht: 0.032, hb: 0.03 },
    { z: 0.255, y: -0.055, w: 0.012, ht: 0.012 },
  ], { radial: 18, shade, belly: 0.3 }), hide));
  const nose = mesh(new THREE.SphereGeometry(0.026, 10, 8), std(0x1a1410, { roughness: 0.25 }));
  nose.position.set(0, -0.05, 0.245);
  nose.scale.set(1, 0.7, 0.6);
  head.add(nose);
  for (const side of [-1, 1]) {
    const ear = mesh(paint(new THREE.SphereGeometry(0.045, 12, 8), 0x9a6a3c), hide);
    ear.geometry.translate(0, 0.045, 0);
    ear.scale.set(0.55, 1.5, 0.28);
    ear.position.set(side * 0.06, 0.07, -0.06);
    ear.rotation.set(-0.4, 0, -side * 0.9);
    const eye = mesh(new THREE.SphereGeometry(0.018, 12, 8), std(0x0e0a08, { roughness: 0.05 }));
    eye.position.set(side * 0.062, 0.02, 0.03);
    head.add(ear, eye);
    // Cornamenta de oro: vara curva con candiles.
    const beam = [[side * 0.04, 0.07, -0.04], [side * 0.1, 0.22, -0.08], [side * 0.16, 0.36, -0.04], [side * 0.15, 0.5, 0.04]];
    head.add(mesh(taperTube(beam, 0.016, 0.006, 14, 7), gold));
    for (const [t, dx, dy, dz] of [[0.15, 0.02, 0.06, 0.1], [0.45, 0.06, 0.1, 0.04], [0.7, -0.03, 0.12, -0.04]]) {
      const b = new THREE.CatmullRomCurve3(beam.map((p) => new THREE.Vector3(...p))).getPointAt(t);
      head.add(mesh(taperTube([[b.x, b.y, b.z], [b.x + side * dx * 0.5, b.y + dy * 0.6, b.z + dz * 0.6], [b.x + side * dx, b.y + dy, b.z + dz]], 0.01, 0.003, 5, 6), gold));
    }
  }
  root.add(head);
  const legs = [];
  for (const [x, z, back] of [[-0.1, 0.32, 0], [0.1, 0.32, 0], [-0.1, -0.42, 1], [0.1, -0.42, 1]]) {
    const pts = back
      ? [[0.12, -0.02, 0.075, 0.12], [-0.12, -0.04, 0.07, 0.08], [-0.3, -0.08, 0.03, 0.04], [-0.36, -0.06, 0.028, 0.035], [-0.62, -0.01, 0.02, 0.022], [-0.66, 0, 0.022, 0.025], [-0.72, 0.01, 0.018, 0.022]]
      : [[0.1, 0.02, 0.06, 0.085], [-0.12, 0.0, 0.05, 0.06], [-0.32, 0.0, 0.03, 0.032], [-0.38, 0.005, 0.03, 0.032], [-0.62, 0.0, 0.019, 0.022], [-0.66, 0.0, 0.022, 0.025], [-0.72, 0.01, 0.018, 0.022]];
    const l = quadLeg(pts, hide, hoofM, 0.04);
    const g = l.children[0].geometry, cnt = g.attributes.position.count, py = g.attributes.position;
    const c = new THREE.Color(), a = new THREE.Color(shade[0]), b = new THREE.Color(0xc8a878), arr = [];
    for (let i = 0; i < cnt; i++) { c.copy(a).lerp(b, THREE.MathUtils.smoothstep(-py.getY(i), 0.1, 0.5)); arr.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
    l.position.set(x, 0.1, z);
    root.add(l);
    legs.push(l);
  }
  return { root, head, legs, materials: collectMaterials(root) };
}

// Jabalí: cruz alta y cuartos traseros bajos, cerdas en el lomo, jeta y colmillos.
export function boarModel() {
  const hide = furMaterial(6, 6, { bumpScale: 1.8 });
  const shade = [0x5e4a3a, 0x4a3a2e];
  const bristle = std(0x16110e, { roughness: 1 });
  const tusk = std(0xeee4cc, { roughness: 0.35 });
  const hoofM = std(0x14100c, { roughness: 0.45 });
  const root = new THREE.Group();
  root.add(mesh(loft([
    { z: -0.7, y: 0.02, w: 0.06, ht: 0.06 },
    { z: -0.62, y: 0.03, w: 0.25, ht: 0.27, hb: 0.25 },
    { z: -0.32, y: 0.06, w: 0.32, ht: 0.32, hb: 0.3 },
    { z: 0.0, y: 0.08, w: 0.34, ht: 0.37, hb: 0.32 },
    { z: 0.3, y: 0.1, w: 0.33, ht: 0.41, hb: 0.3 },
    { z: 0.52, y: 0.07, w: 0.27, ht: 0.33, hb: 0.26 },
    { z: 0.62, y: 0.05, w: 0.12, ht: 0.12 },
  ], { radial: 24, steps: 5, shade, belly: 0.1 }), hide));
  // Crin de cerdas a lo largo del espinazo.
  const geos = [];
  let s = 3;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 90; i++) {
    const t = r(), z = -0.45 + t * 1.0;
    const y = 0.06 + 0.3 + Math.sin(Math.min(1, (z + 0.6) / 1.0) * Math.PI * 0.9) * 0.12;
    const g = new THREE.ConeGeometry(0.018, 0.09 + r() * 0.08 * (z > 0 ? 1.4 : 1), 4);
    g.translate(0, 0.05, 0);
    g.rotateX(-0.6 + r() * 0.3);
    g.rotateZ((r() - 0.5) * 0.8);
    g.translate((r() - 0.5) * 0.08, y, z);
    geos.push(g);
  }
  root.add(mesh(mergeGeometries(geos), bristle));
  const head = new THREE.Group();
  head.position.set(0, 0.08, 0.55);
  head.add(mesh(loft([
    { z: -0.12, y: 0.06, w: 0.06, ht: 0.06 },
    { z: -0.03, y: 0.05, w: 0.21, ht: 0.24, hb: 0.22 },
    { z: 0.15, y: 0.0, w: 0.18, ht: 0.18, hb: 0.17 },
    { z: 0.32, y: -0.04, w: 0.115, ht: 0.11, hb: 0.1 },
    { z: 0.44, y: -0.06, w: 0.085, ht: 0.078, hb: 0.072 },
    { z: 0.5, y: -0.06, w: 0.08, ht: 0.07, hb: 0.068 },
    { z: 0.505, y: -0.06, w: 0.03, ht: 0.03 },
  ], { radial: 20, shade, belly: 0.2 }), hide));
  const snout = mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.03, 18), std(0x5a4038, { roughness: 0.4 }));
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.06, 0.505);
  snout.scale.set(1.05, 1, 0.85);
  head.add(snout);
  for (const x of [-1, 1]) {
    const n = mesh(new THREE.SphereGeometry(0.016, 8, 6), std(0x0a0806));
    n.position.set(x * 0.028, -0.062, 0.52);
    n.scale.z = 0.4;
    const t = mesh(taperTube([[x * 0.06, -0.1, 0.42], [x * 0.095, -0.07, 0.44], [x * 0.11, -0.01, 0.42], [x * 0.09, 0.03, 0.39]], 0.014, 0.003, 12, 7), tusk);
    const ear = mesh(new THREE.ConeGeometry(0.065, 0.16, 10), hide);
    paint(ear.geometry, 0x4a3a2e);
    ear.scale.set(1, 1, 0.45);
    ear.position.set(x * 0.13, 0.2, 0.02);
    ear.rotation.set(-0.4, 0, -x * 0.35);
    const eye = mesh(new THREE.SphereGeometry(0.02, 10, 8), std(0x200000, { emissive: 0x400000, roughness: 0.1 }));
    eye.position.set(x * 0.135, 0.08, 0.2);
    head.add(n, t, ear, eye);
  }
  root.add(head);
  const legs = [];
  for (const [x, z, back] of [[-0.19, 0.35, 0], [0.19, 0.35, 0], [-0.19, -0.38, 1], [0.19, -0.38, 1]]) {
    const pts = back
      ? [[0.12, -0.02, 0.12, 0.15], [-0.08, -0.03, 0.08, 0.09], [-0.2, -0.05, 0.045, 0.05], [-0.36, -0.01, 0.035, 0.04], [-0.38, 0, 0.036, 0.04]]
      : [[0.12, 0.02, 0.11, 0.12], [-0.08, 0.01, 0.07, 0.075], [-0.2, 0.0, 0.045, 0.05], [-0.36, 0.01, 0.035, 0.04], [-0.38, 0.01, 0.036, 0.04]];
    const l = quadLeg(pts, hide, hoofM, 0.04);
    paint(l.children[0].geometry, 0x4a3a2e);
    l.position.set(x, -0.15, z);
    root.add(l);
    legs.push(l);
  }
  return { root, head, legs, materials: collectMaterials(root) };
}
