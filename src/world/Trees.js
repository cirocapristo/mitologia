import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Assets } from './assets.js';

// Árboles "realistas" baratos: tronco torneado con corteza + copa hecha de
// tarjetas de hojas (texturas con transparencia) cuyas normales apuntan hacia
// fuera de la copa, para que la luz la modele como un volumen. Las hojas se
// mecen con el viento en el vertex shader. Todo va instanciado.

export const windUniform = { value: 0 };

// ---------- Texturas de hojas (dibujadas en canvas) ----------

function leafTexture({ palette, leaf = [7, 2.6], count = 260, twigs = 10, needles = false, seed = 1 }) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const col = (k = 1) => {
    const p = palette[Math.floor(r() * palette.length)];
    return `rgb(${p[0] * k | 0},${p[1] * k | 0},${p[2] * k | 0})`;
  };
  ctx.strokeStyle = '#3d2f22';
  for (let i = 0; i < twigs; i++) {
    ctx.lineWidth = 1.5 + r() * 2;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 + (r() - 0.5) * 210, 128 + (r() - 0.5) * 210);
    ctx.stroke();
  }
  // Racimos de hojas: un fondo más oscuro y denso (da cuerpo) y hojas encima.
  const clumps = 11;
  const per = Math.round(count / clumps);
  for (let k = 0; k < clumps; k++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 78;
    const cx = 128 + Math.cos(a) * d, cy = 128 + Math.sin(a) * d;
    const rad = 26 + r() * 16;
    ctx.fillStyle = col(0.55);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rad * 0.75, rad * 0.65, r() * 3, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < per; i++) {
      const la = r() * Math.PI * 2, ld = Math.sqrt(r()) * rad;
      ctx.save();
      ctx.translate(cx + Math.cos(la) * ld, cy + Math.sin(la) * ld);
      ctx.rotate(la + (r() - 0.5) * 1.2);
      // Más claras arriba (luz), más oscuras abajo.
      ctx.fillStyle = col(0.75 + (1 - (cy + Math.sin(la) * ld) / 256) * 0.5 + r() * 0.2);
      if (needles) ctx.fillRect(-leaf[0], -leaf[1] / 2, leaf[0] * 2, leaf[1]);
      else { ctx.beginPath(); ctx.ellipse(0, 0, leaf[0] * (0.7 + r() * 0.6), leaf[1], 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Ramilletes de hojitas (maquia): ramitas finas con hojas ovaladas en pares,
// con su nervio y brillo; sin manchas de fondo, así la silueta es de hojas.
function sprigTexture({ palette, seed = 1 }) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 17; k++) {
    // Ramita curva desde cerca del centro hacia fuera.
    const a0 = r() * Math.PI * 2, len = 70 + r() * 50, bend = (r() - 0.5) * 0.9;
    let x = 128 + Math.cos(a0) * 14, y = 128 + Math.sin(a0) * 14, a = a0;
    const pts = [];
    for (let i = 0; i < 12; i++) { a += bend / 12; x += Math.cos(a) * len / 12; y += Math.sin(a) * len / 12; pts.push([x, y, a]); }
    ctx.strokeStyle = '#4a3a28'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(128 + Math.cos(a0) * 14, 128 + Math.sin(a0) * 14);
    for (const [px, py] of pts) ctx.lineTo(px, py);
    ctx.stroke();
    pts.forEach(([px, py, pa], i) => {
      for (const side of [-1, 1]) {
        const p = palette[Math.floor(r() * palette.length)], l = 0.75 + (1 - py / 256) * 0.45 + r() * 0.15;
        const L = 12 + r() * 5 - i * 0.3, W = 4.8 + r() * 1.6;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(pa + side * (0.7 + r() * 0.4));
        ctx.fillStyle = `rgb(${p[0] * l | 0},${p[1] * l | 0},${p[2] * l | 0})`;
        ctx.beginPath(); ctx.ellipse(L * 0.55, 0, L * 0.6, W, 0, 0, Math.PI * 2); ctx.fill();
        // Nervio central y un brillo (hojas coriáceas).
        ctx.strokeStyle = `rgba(20,30,10,0.45)`; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.moveTo(1, 0); ctx.lineTo(L * 1.05, 0); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,230,0.16)';
        ctx.beginPath(); ctx.ellipse(L * 0.5, -W * 0.35, L * 0.35, W * 0.3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    });
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function leafMaterial(tex, tint = 0xffffff, fade = [1.8, 5.0]) {
  const m = new THREE.MeshStandardMaterial({
    map: tex, color: tint, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.85,
    emissive: 0x1a2410, // un poco de luz que atraviesa las hojas
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
        #else
          vec3 ip = vec3(0.0);
        #endif
        float sway = sin(uWind * 1.3 + ip.x * 0.21 + ip.z * 0.17) * 0.5 + sin(uWind * 3.7 + position.y + ip.x) * 0.15;
        transformed.x += sway * position.y * 0.035;
        transformed.z += sway * position.y * 0.02;`);
    shader.fragmentShader = shader.fragmentShader
      // Sin invertir la normal en la cara trasera: la copa se ilumina como un volumen.
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(vNormal);`)
      // Hojas muy cerca de la cámara: se disuelven (tramado) para no tapar la vista.
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        float camFade = smoothstep(${fade[0].toFixed(2)}, ${fade[1].toFixed(2)}, length(vViewPosition));
        if (camFade < 1.0) {
          vec2 q = floor(gl_FragCoord.xy);
          float dither = fract(dot(q, vec2(0.7548777, 0.5698403)));
          if (dither > camFade) discard;
        }`);
  };
  return m;
}

// Corteza escaneada de verdad (Poly Haven): pino o corteza parda.
function barkMaterial(tint, kind = 'brownBark') {
  const src = Assets.textures[kind];
  const rep = (t) => { const c = t.clone(); c.repeat.set(1, 2.5); c.needsUpdate = true; return c; };
  const arm = rep(src.aoMap);
  return new THREE.MeshStandardMaterial({ map: rep(src.map), normalMap: rep(src.normalMap), normalScale: new THREE.Vector2(1.4, 1.4), aoMap: arm, roughnessMap: arm, color: tint, roughness: 1 });
}

// ---------- Geometrías ----------

// Tarjeta cruzada (dos planos) con normales "esféricas" respecto a un centro.
function card(size, pos, center, rand) {
  const parts = [];
  for (let k = 0; k < 2; k++) {
    const g = new THREE.PlaneGeometry(size, size);
    g.rotateY(k * Math.PI / 2 + rand() * 0.5);
    g.rotateX((rand() - 0.5) * 0.8);
    g.translate(pos.x, pos.y, pos.z);
    parts.push(g);
  }
  const g = mergeGeometries(parts);
  const p = g.attributes.position, n = g.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i) - center.x, (p.getY(i) - center.y) * 1.4, p.getZ(i) - center.z).normalize();
    v.y += 0.35;
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

// Tronco torneado con curvatura y ligera torsión.
function trunkGeometry(h, r0, r1, rand, { bend = 0.3, twist = 0.4, segs = 14 } = {}) {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(new THREE.Vector2(r0 + (r1 - r0) * t + (i === 0 ? r0 * 0.4 : 0), t * h));
  }
  const g = new THREE.LatheGeometry(pts, segs);
  const p = g.attributes.position;
  const bx = (rand() - 0.5) * bend, bz = (rand() - 0.5) * bend;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), t = y / h;
    const a = t * twist;
    const x = p.getX(i), z = p.getZ(i);
    const nx = x * Math.cos(a) - z * Math.sin(a), nz = x * Math.sin(a) + z * Math.cos(a);
    const wob = 1 + Math.sin(Math.atan2(z, x) * 3 + y * 2) * 0.08;
    p.setXYZ(i, nx * wob + bx * t * t * h, y, nz * wob + bz * t * t * h);
  }
  g.computeVertexNormals();
  return { g, top: new THREE.Vector3(bx * h, h, bz * h) };
}

function branch(from, to, r) {
  const d = new THREE.Vector3().subVectors(to, from);
  const g = new THREE.CylinderGeometry(r * 0.5, r, d.length(), 7);
  g.translate(0, d.length() / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  g.translate(from.x, from.y, from.z);
  return g;
}

const strip = (g) => {
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  return g.index ? g.toNonIndexed() : g;
};

// ---------- Especies ----------

export function makeSpecies(rand) {
  const T = {};

  // Ciprés mediterráneo: columna oscura, alta y estrecha.
  {
    const { g: trunk } = trunkGeometry(2.2, 0.22, 0.12, rand, { bend: 0.05 });
    const cards = [];
    const c = new THREE.Vector3(0, 5, 0);
    for (let i = 0; i < 58; i++) {
      const t = rand();
      const y = 0.8 + t * 8.6;
      const rad = 1.15 * Math.sin(Math.min(1, (y - 0.4) / 8.4) * Math.PI) ** 0.7 * (0.55 + rand() * 0.45);
      const a = rand() * Math.PI * 2;
      cards.push(card(1.5 - t * 0.5, new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad), new THREE.Vector3(0, y, 0), rand));
    }
    T.cypress = {
      parts: [
        { geo: strip(trunk), mat: barkMaterial(0xb8a898) },
        { geo: mergeGeometries(cards.map(strip)), mat: leafMaterial(leafTexture({ palette: [[46, 66, 36], [58, 78, 42], [40, 56, 32]], leaf: [9, 3.2], needles: false, count: 330, seed: 3 })) },
      ],
      collider: { h: 1.5, r: 0.3 },
    };
  }

  // Olivo: tronco retorcido y nudoso, copa ancha e irregular plateada.
  {
    const { g: trunk, top } = trunkGeometry(1.9, 0.32, 0.18, rand, { bend: 0.8, twist: 1.6, segs: 14 });
    const parts = [trunk];
    const cards = [];
    for (let b = 0; b < 4; b++) {
      const a = (b / 4) * Math.PI * 2 + rand() * 0.8;
      const end = new THREE.Vector3(top.x + Math.cos(a) * 1.5, top.y + 0.8 + rand() * 0.6, top.z + Math.sin(a) * 1.5);
      parts.push(branch(top.clone().setY(top.y - 0.2), end, 0.11));
      for (let i = 0; i < 13; i++) {
        const p = end.clone().add(new THREE.Vector3((rand() - 0.5) * 2.2, (rand() - 0.3) * 1.3, (rand() - 0.5) * 2.2));
        cards.push(card(1.5 + rand() * 0.5, p, new THREE.Vector3(top.x, top.y + 1, top.z), rand));
      }
    }
    T.olive = {
      parts: [
        { geo: mergeGeometries(parts.map(strip)), mat: barkMaterial(0xd0c8b8) },
        { geo: mergeGeometries(cards.map(strip)), mat: leafMaterial(leafTexture({ palette: [[110, 122, 82], [140, 150, 112], [86, 100, 64], [160, 168, 140]], leaf: [11, 3.2], count: 300, seed: 7 })) },
      ],
      collider: { h: 1.5, r: 0.35 },
    };
  }

  // Abeto de Cefalonia (el abeto griego): pisos de ramas que cuelgan.
  {
    const { g: trunk } = trunkGeometry(8.5, 0.28, 0.06, rand, { bend: 0.1 });
    const cards = [];
    for (let i = 0; i < 70; i++) {
      const t = Math.pow(rand(), 0.8);
      const y = 1.6 + t * 7;
      const rad = (1 - t) * 2.6 + 0.3;
      const a = rand() * Math.PI * 2;
      const r = rad * (0.4 + rand() * 0.6);
      cards.push(card(1.6 - t * 0.6, new THREE.Vector3(Math.cos(a) * r, y - r * 0.25, Math.sin(a) * r), new THREE.Vector3(0, y + 0.5, 0), rand));
    }
    T.pine = {
      parts: [
        { geo: strip(trunk), mat: barkMaterial(0xd8c8b8, 'pineBark') },
        { geo: mergeGeometries(cards.map(strip)), mat: leafMaterial(leafTexture({ palette: [[46, 74, 44], [58, 88, 50], [38, 62, 38]], leaf: [12, 2.4], needles: true, count: 520, twigs: 14, seed: 11 })) },
      ],
      collider: { h: 1.5, r: 0.3 },
    };
  }

  // Pino piñonero: tronco alto y curvado, copa plana en sombrilla.
  {
    const { g: trunk, top } = trunkGeometry(6.5, 0.3, 0.15, rand, { bend: 1.6, twist: 0.3 });
    const parts = [trunk];
    const cards = [];
    for (let b = 0; b < 5; b++) {
      const a = (b / 5) * Math.PI * 2 + rand() * 0.6;
      const end = new THREE.Vector3(top.x + Math.cos(a) * 2.2, top.y + 0.9, top.z + Math.sin(a) * 2.2);
      parts.push(branch(top.clone().setY(top.y - 0.6), end, 0.1));
    }
    for (let i = 0; i < 64; i++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 3.4;
      cards.push(card(1.7, new THREE.Vector3(top.x + Math.cos(a) * r, top.y + 0.9 + (rand() - 0.3) * 0.9 - r * 0.08, top.z + Math.sin(a) * r), new THREE.Vector3(top.x, top.y, top.z), rand));
    }
    T.stonepine = {
      parts: [
        { geo: mergeGeometries(parts.map(strip)), mat: barkMaterial(0xe0c8b0, 'pineBark') },
        { geo: mergeGeometries(cards.map(strip)), mat: leafMaterial(leafTexture({ palette: [[62, 92, 46], [76, 106, 54], [52, 80, 40]], leaf: [13, 2.4], needles: true, count: 520, seed: 19 })) },
      ],
      collider: { h: 1.5, r: 0.3 },
    };
  }

  // Árbol muerto: tronco gris y ramas peladas.
  {
    const { g: trunk, top } = trunkGeometry(3.6, 0.28, 0.08, rand, { bend: 0.6, twist: 1 });
    const parts = [trunk];
    for (let i = 0; i < 6; i++) {
      const y = 1.6 + i * 0.35;
      const a = rand() * Math.PI * 2;
      const from = new THREE.Vector3(top.x * (y / 3.6) ** 2, y, top.z * (y / 3.6) ** 2);
      parts.push(branch(from, from.clone().add(new THREE.Vector3(Math.cos(a) * 1.2, 0.6 + rand() * 0.7, Math.sin(a) * 1.2)), 0.07));
    }
    T.dead = { parts: [{ geo: mergeGeometries(parts.map(strip)), mat: barkMaterial(0xb8b4b0) }], collider: { h: 1.5, r: 0.25 } };
  }

  // Arbusto (maquia mediterránea: lentisco, mirto): matorral de ramitas leñosas
  // que salen de la cepa y se cubren de ramilletes de hojas pequeñas. Las
  // tarjetas, pequeñas y muchas, siguen una cúpula; sus normales, la de la cúpula.
  {
    const stems = [], cards = [], c = new THREE.Vector3(0, 0.35, 0);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rand() * 0.6, r = 0.22 + rand() * 0.25, h = 0.3 + rand() * 0.3;
      const tip = new THREE.Vector3(Math.cos(a) * r, h, Math.sin(a) * r);
      const mid = tip.clone().multiplyScalar(0.5).add(new THREE.Vector3((rand() - 0.5) * 0.12, 0.08, (rand() - 0.5) * 0.12));
      stems.push(i % 2 ? branch(new THREE.Vector3(Math.cos(a) * 0.04, -0.05, Math.sin(a) * 0.04), tip, 0.02)
        : branch(new THREE.Vector3(Math.cos(a) * 0.04, -0.05, Math.sin(a) * 0.04), mid, 0.022));
    }
    for (let i = 0; i < 24; i++) {
      // Puntos sobre una cúpula achatada, más densos arriba y en el borde.
      const a = rand() * Math.PI * 2, el = Math.acos(rand() * 0.92), rad = 0.62 + rand() * 0.22;
      const p = new THREE.Vector3(Math.cos(a) * Math.sin(el) * rad * 1.15, 0.12 + Math.cos(el) * rad * 0.8, Math.sin(a) * Math.sin(el) * rad * 1.15);
      cards.push(card(0.7 + rand() * 0.35, p, c, rand));
    }
    const sprigMat = leafMaterial(sprigTexture({ palette: [[66, 88, 42], [86, 108, 54], [56, 76, 36], [104, 120, 64]], seed: 23 }), 0xffffff, [0.4, 1.2]);
    // Hojitas finas: recorte nítido (la cobertura alfa las tramaba como una rejilla).
    sprigMat.alphaToCoverage = false;
    sprigMat.alphaTest = 0.42;
    T.shrub = {
      parts: [
        { geo: mergeGeometries(stems.map(strip)), mat: barkMaterial(0xb0a08a) },
        { geo: mergeGeometries(cards.map(strip)), mat: sprigMat },
      ],
      collider: null,
    };
  }
  return T;
}

// Instancia todas las piezas de una especie con las mismas matrices.
export function instanceSpecies(spec, items, rand) {
  const mats = items.map((it) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08));
    return new THREE.Matrix4().compose(new THREE.Vector3(it.x, it.y - 0.15, it.z), q, new THREE.Vector3(it.s, it.s * (0.9 + rand() * 0.25), it.s));
  });
  const cols = items.map(() => new THREE.Color().setHSL(0.1, 0.15, 0.75 + rand() * 0.35));
  return spec.parts.map(({ geo, mat }) => {
    const m = new THREE.InstancedMesh(geo, mat, items.length);
    mats.forEach((mm, i) => { m.setMatrixAt(i, mm); m.setColorAt(i, cols[i]); });
    m.castShadow = true;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    return m;
  });
}
