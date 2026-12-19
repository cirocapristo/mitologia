import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Herramientas de modelado orgánico: cuerpos "lofteados" (secciones elípticas
// a lo largo de un eje, interpoladas con suavidad), cuernos que se afinan,
// texturas procedurales de pelo, piel y plumas, y horneado de grupos.

const lerp = THREE.MathUtils.lerp;
const cr = (p0, p1, p2, p3, t) => {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
};

// sections: [{ x?, y, z, w, ht, hb?, sq? }] — centro, medio ancho, alto por
// arriba (ht) y por abajo (hb). El ancho siempre va en x (simetría bilateral).
// En un loft vertical (hacia +y), "arriba" es -z y "abajo" +z; hacia -y, al revés.
// opts: radial, steps, shade: [colorArriba, colorAbajo], belly (0..1: altura del cambio).
export function loft(sections, opts = {}) {
  const radial = opts.radial ?? 20, steps = opts.steps ?? 4;
  const S = sections.map((s) => ({ x: 0, y: 0, z: 0, hb: s.ht, sq: 2, ...s }));
  const keys = ['x', 'y', 'z', 'w', 'ht', 'hb', 'sq'];
  const rings = [];
  for (let i = 0; i < S.length - 1; i++) {
    const a = S[Math.max(0, i - 1)], b = S[i], c = S[i + 1], d = S[Math.min(S.length - 1, i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps, r = {};
      for (const key of keys) r[key] = cr(a[key], b[key], c[key], d[key], t);
      rings.push(r);
    }
  }
  rings.push({ ...S[S.length - 1] });
  const n = rings.length;
  const C = rings.map((r) => new THREE.Vector3(r.x, r.y, r.z));
  let total = 0;
  const len = [0];
  for (let i = 1; i < n; i++) len.push((total += C[i].distanceTo(C[i - 1])));
  const pos = [], uv = [], col = [], idx = [];
  const top = new THREE.Color(opts.shade?.[0] ?? 0xffffff), bot = new THREE.Color(opts.shade?.[1] ?? 0xffffff);
  const belly = opts.belly ?? 0.35, tmp = new THREE.Color();
  const T = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < n; i++) {
    const r = rings[i];
    T.subVectors(C[Math.min(n - 1, i + 1)], C[Math.max(0, i - 1)]).normalize();
    side.copy(X).addScaledVector(T, -X.dot(T)).normalize();
    up.crossVectors(T, side).normalize();
    for (let j = 0; j <= radial; j++) {
      const a = -Math.PI / 2 + (j / radial) * Math.PI * 2;
      const co = Math.cos(a), si = Math.sin(a), e = 2 / r.sq;
      const px = Math.sign(co) * Math.pow(Math.abs(co), e) * r.w;
      const py = Math.sign(si) * Math.pow(Math.abs(si), e) * (si >= 0 ? r.ht : r.hb);
      pos.push(C[i].x + side.x * px + up.x * py, C[i].y + side.y * px + up.y * py, C[i].z + side.z * px + up.z * py);
      uv.push(j / radial, len[i] / (total || 1));
      const f = THREE.MathUtils.smoothstep(si, -belly - 0.35, -belly + 0.35);
      tmp.copy(bot).lerp(top, f);
      col.push(tmp.r, tmp.g, tmp.b);
    }
  }
  const W = radial + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * W + j, b = a + 1, c = a + W, d = c + 1;
      idx.push(a, b, c, b, d, c); // normales hacia fuera
    }
  }
  // Tapas: un vértice central por triángulo, con la u de su gajo (evita saltos
  // de UV que el relieve convierte en triángulos negros).
  for (const [ring, flip] of [[0, true], [n - 1, false]]) {
    const k = ring * W;
    for (let j = 0; j < radial; j++) {
      const ci = pos.length / 3;
      pos.push(C[ring].x, C[ring].y, C[ring].z);
      uv.push((j + 0.5) / radial, ring ? 1 : 0);
      col.push(col[k * 3], col[k * 3 + 1], col[k * 3 + 2]);
      const a = ring * W + j, b = a + 1;
      flip ? idx.push(ci, b, a) : idx.push(ci, a, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (opts.shade) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Costura: promedia las normales del primer y último vértice de cada anillo.
  const nr = g.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = i * W, b = a + radial;
    v.fromBufferAttribute(nr, a).add(w.fromBufferAttribute(nr, b)).normalize();
    nr.setXYZ(a, v.x, v.y, v.z);
    nr.setXYZ(b, v.x, v.y, v.z);
  }
  if (opts.deform) {
    // deform(v, normal): desplaza cada vértice (músculos, costillas, bultos).
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      w.fromBufferAttribute(nr, i);
      opts.deform(v, w);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
  }
  return g;
}

// Cuerno, colmillo o garra: tubo por una curva que se afina hasta la punta.
export function taperTube(points, r0, r1 = r0 * 0.08, segs = 16, radial = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, c = curve.getPointAt(t), r = lerp(r0, r1, Math.pow(t, 0.85));
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

// Hornea un grupo estático en una malla por material (menos llamadas de dibujo).
export function bake(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.morphAttributes = {}; // (las alas plegables traen morph targets)
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g);
  });
  const out = new THREE.Group();
  for (const [m, gs] of byMat) {
    const x = new THREE.Mesh(mergeGeometries(gs), m);
    x.castShadow = true;
    x.receiveShadow = true;
    out.add(x);
  }
  return out;
}

// ---------- Texturas procedurales (una sola vez, compartidas) ----------
let rnd = 12345;
const R = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
const cache = {};
function canvasTex(key, size, draw) {
  if (cache[key]) return cache[key];
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return (cache[key] = t);
}

// Pelo: trazos cortos en la dirección del pelaje (v), claros sobre fondo claro.
export function furTexture() {
  return canvasTex('fur', 256, (g, s) => {
    g.fillStyle = '#d8d8d8';
    g.fillRect(0, 0, s, s);
    g.lineCap = 'round';
    for (let i = 0; i < 5200; i++) {
      const x = R() * s, y = R() * s, l = 5 + R() * 12, v = 150 + R() * 105 | 0;
      g.strokeStyle = `rgb(${v},${v},${v})`;
      g.lineWidth = 0.8 + R() * 1.2;
      for (const dx of [0, s, -s]) for (const dy of [0, s, -s]) {
        g.beginPath();
        g.moveTo(x + dx, y + dy);
        g.lineTo(x + dx + (R() - 0.5) * 3, y + dy + l);
        g.stroke();
      }
    }
  });
}

// Piel: moteado suave y poros finos (para relieve y variación de tono).
export function skinTexture() {
  return canvasTex('skin', 256, (g, s) => {
    g.fillStyle = '#f2f2f2';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) {
      const v = 215 + R() * 40 | 0, r = 6 + R() * 22;
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
      gr.addColorStop(0, `rgba(${v},${v - 6},${v - 8},0.12)`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.save();
      g.translate(R() * s, R() * s);
      g.fillStyle = gr;
      g.fillRect(-r, -r, r * 2, r * 2);
      g.restore();
    }
    for (let i = 0; i < 9000; i++) {
      const v = 200 + R() * 45 | 0;
      g.fillStyle = `rgba(${v},${v},${v},0.35)`;
      g.fillRect(R() * s, R() * s, 1, 1);
    }
  });
}

// Plumas superpuestas en escama (cuerpo de la arpía).
export function featherTexture() {
  return canvasTex('feather', 256, (g, s) => {
    g.fillStyle = '#9a9a9a';
    g.fillRect(0, 0, s, s);
    const rows = 10, cols = 8, w = s / cols, h = s / rows;
    for (let r = rows; r >= -1; r--) for (let c = -1; c <= cols; c++) {
      const x = c * w + (r % 2) * w / 2, y = r * h;
      const v = 170 + R() * 70 | 0;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.strokeStyle = 'rgba(40,40,40,0.55)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(x - w * 0.55, y);
      g.quadraticCurveTo(x - w * 0.5, y + h * 1.5, x, y + h * 1.9);
      g.quadraticCurveTo(x + w * 0.5, y + h * 1.5, x + w * 0.55, y);
      g.closePath();
      g.fill();
      g.stroke();
      g.strokeStyle = 'rgba(60,60,60,0.35)';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + h * 1.7); g.stroke();
    }
  });
}

// Escamas pequeñas (patas de ave, colas de serpiente).
export function scaleTexture() {
  return canvasTex('scales', 128, (g, s) => {
    g.fillStyle = '#c8c8c8';
    g.fillRect(0, 0, s, s);
    const n = 8, w = s / n;
    for (let r = 0; r <= n * 2; r++) for (let c = -1; c <= n; c++) {
      const x = c * w + (r % 2) * w / 2, y = r * w / 2;
      const v = 175 + R() * 60 | 0;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.strokeStyle = 'rgba(50,50,50,0.6)';
      g.beginPath();
      g.ellipse(x, y, w * 0.52, w * 0.42, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
  });
}

// Lana: rizos pequeños.
export function woolTexture() {
  return canvasTex('wool', 256, (g, s) => {
    g.fillStyle = '#ececec';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2200; i++) {
      const x = R() * s, y = R() * s, r = 2 + R() * 4, v = 200 + R() * 55 | 0;
      g.strokeStyle = `rgb(${v},${v},${v})`;
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(x, y, r, R() * 6, R() * 6 + 4.5);
      g.stroke();
    }
  });
}

// Textura con repetición propia (comparte la imagen).
export function tiled(tex, rx, ry = rx) {
  const t = tex.clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

// Material de pelaje: color por vértice (lomo/vientre) × trazos de pelo, con relieve.
export function furMaterial(rx = 4, ry = 4, o = {}) {
  const t = tiled(furTexture(), rx, ry);
  return new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, map: t, bumpMap: t, bumpScale: 1.2, roughness: 0.95, ...o });
}

// Piel humana: subsuperficie aproximada con sheen rojizo, moteado y poros.
export function skinMaterial(color, o = {}) {
  const t = tiled(skinTexture(), 3, 3);
  return new THREE.MeshPhysicalMaterial({
    color, map: t, bumpMap: t, bumpScale: 0.25, roughness: 0.6, sheen: 0.22, sheenColor: 0xff8a70,
    sheenRoughness: 0.5, specularIntensity: 0.4, ...o,
  });
}

// Color por vértice uniforme (para piezas con materiales de vertexColors).
export function paint(geo, hex) {
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

// Bultos suaves (vellón, músculos): suma de senos, determinista.
export function lumps(v, n, amp, freq = 30) {
  const f = Math.sin(v.x * freq + 1.3) * Math.sin(v.y * freq * 1.1 + 0.7) * Math.sin(v.z * freq * 0.9 + 2.1);
  const g = Math.sin(v.x * freq * 2.3 + 4) * Math.sin(v.y * freq * 2.1) * Math.sin(v.z * freq * 1.9 + 1);
  v.addScaledVector(n, amp * (Math.abs(f) * 0.8 + Math.abs(g) * 0.4));
}
