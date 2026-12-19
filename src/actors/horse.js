import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shell, skinned } from './garments.js';

// Cuerpo de caballo realista, de una sola pieza. Se describe como músculos
// (elipsoides y conos redondeados) fundidos con una unión suave de campos de
// distancia; de ese campo sale una malla continua (surface nets) con pesos de
// hueso, así que patas, cuello, cabeza y cola se doblan como un cuerpo vivo y
// no como tubos encajados. Lo usan Pegaso y los centauros.

// ---------- Campos de distancia ----------
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

function sdEllipsoid(x, y, z, r) {
  const k0 = Math.hypot(x / r[0], y / r[1], z / r[2]);
  const k1 = Math.hypot(x / (r[0] * r[0]), y / (r[1] * r[1]), z / (r[2] * r[2]));
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(r[0], r[1], r[2]);
}

// Cono redondeado exacto (Íñigo Quílez).
function sdRoundCone(px, py, pz, a, b, r1, r2) {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const l2 = bax * bax + bay * bay + baz * baz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const pax = px - a[0], pay = py - a[1], paz = pz - a[2];
  const y = pax * bax + pay * bay + paz * baz, z = y - l2;
  const xx = pax * l2 - bax * y, xy = pay * l2 - bay * y, xz = paz * l2 - baz * y;
  const x2 = xx * xx + xy * xy + xz * xz, y2 = y * y * l2, z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

function primDist(p, x, y, z) {
  if (p.type === 'e') {
    const dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2], e = p.inv;
    return sdEllipsoid(e[0] * dx + e[3] * dy + e[6] * dz, e[1] * dx + e[4] * dy + e[7] * dz, e[2] * dx + e[5] * dy + e[8] * dz, p.r);
  }
  return sdRoundCone(x, y, z, p.a, p.b, p.ra, p.rb);
}

// ---------- Esqueleto ----------
const LEGS = [[-0.2, 0.55, true], [0.2, 0.55, true], [-0.2, -0.6, false], [0.2, -0.6, false]];

function makeBones() {
  const B = (name, x = 0, y = 0, z = 0, rx = 0) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z); b.rotation.x = rx; return b; };
  const body = B('body', 0, 1.18, 0);
  const neck = B('neck', 0, 0.18, 0.7, 0.75);
  const head = B('head', 0, 0.8, 0, 1.45);
  body.add(neck); neck.add(head);
  const legs = LEGS.map(([x, z, front], i) => {
    const hip = B('hip' + i, x, -0.08, z), knee = B('knee' + i, 0, front ? -0.6 : -0.55, front ? 0 : -0.06);
    body.add(hip); hip.add(knee);
    return { hip, knee, front, side: x };
  });
  const tail = [];
  let tp = body;
  for (let i = 0; i < 5; i++) {
    const s = i ? B('tail' + i, 0, -0.17, 0, 0.12) : B('tail0', 0, 0.2, -0.95, 0.55);
    tp.add(s); tp = s; tail.push(s);
  }
  return { body, neck, head, legs, tail, list: [body, neck, head, ...legs.flatMap((l) => [l.hip, l.knee]), ...tail] };
}

// ---------- Músculos (en el espacio local de cada hueso) ----------
function anatomy(o) {
  const P = [];
  const E = (bone, c, r, k = 0.08, w = 1) => P.push({ type: 'e', bone, lc: c, r, k, w });
  const C = (bone, a, b, ra, rb, k = 0.04, w = 1) => P.push({ type: 'c', bone, la: a, lb: b, ra, rb, k, w });
  const S = (bone, c, r, k = 0.015) => P.push({ type: 'e', bone, lc: c, r: [r, r, r], k, sub: true, w: 0 });
  // Tronco: barril, pecho, cruz, grupa, vientre y nalgas.
  E('body', [0, 0.0, -0.05], [0.335, 0.36, 0.62], 0.12);
  E('body', [0, 0.05, 0.47], [0.29, 0.37, 0.36], 0.12);
  E('body', [0, 0.1, -0.64], [0.33, 0.35, 0.38], 0.12);
  E('body', [0, 0.27, -0.6], [0.25, 0.13, 0.32], 0.1);
  E('body', [0, 0.33, 0.42], [0.1, 0.12, 0.26], 0.1);
  E('body', [0, -0.17, -0.02], [0.3, 0.22, 0.48], 0.1);
  E('body', [0, -0.06, 0.74], [0.2, 0.24, 0.14], 0.08);
  E('body', [0, 0.02, -0.88], [0.26, 0.28, 0.17], 0.08);
  for (const s of [-1, 1]) {
    E('body', [s * 0.19, 0.06, 0.52], [0.13, 0.27, 0.17], 0.08);      // paletillas
    E('body', [s * 0.13, -0.1, 0.72], [0.1, 0.18, 0.1], 0.06);        // pectorales
    E('body', [s * 0.17, -0.02, -0.7], [0.15, 0.3, 0.24], 0.08);      // ancas
  }
  if (o.neck !== false) {
    // Cuello: hondo y estrecho, con la cresta arqueada.
    E('neck', [0, 0.0, 0.03], [0.17, 0.26, 0.27], 0.1);
    E('neck', [0, 0.28, 0.0], [0.13, 0.22, 0.2], 0.1);
    E('neck', [0, 0.52, -0.01], [0.105, 0.18, 0.15], 0.08);
    E('neck', [0, 0.72, 0.0], [0.09, 0.13, 0.13], 0.07);
    E('neck', [0, 0.33, -0.14], [0.06, 0.4, 0.07], 0.07);
    // Cabeza: frente plana, quijadas redondas, caña nasal larga, belfos.
    E('head', [0, 0.0, -0.02], [0.115, 0.13, 0.11], 0.06);
    E('head', [0, 0.07, 0.07], [0.11, 0.12, 0.11], 0.06);
    E('head', [0, 0.2, 0.0], [0.085, 0.16, 0.095], 0.06);
    E('head', [0, 0.37, 0.005], [0.072, 0.12, 0.082], 0.05);
    E('head', [0, 0.5, 0.02], [0.082, 0.075, 0.085], 0.05);
    E('head', [0, 0.47, 0.085], [0.055, 0.07, 0.04], 0.03);
    for (const s of [-1, 1]) {
      E('head', [s * 0.085, 0.06, -0.05], [0.045, 0.05, 0.04], 0.03); // arcos de las cejas
      E('head', [s * 0.06, 0.18, 0.07], [0.035, 0.14, 0.05], 0.04);   // carrillos
      S('head', [s * 0.046, 0.545, -0.015], 0.022);                    // ollares
    }
  }
  for (let i = 0; i < 4; i++) {
    const hip = 'hip' + i, knee = 'knee' + i;
    if (LEGS[i][2]) {
      E(hip, [0, -0.08, 0.02], [0.12, 0.22, 0.15], 0.08, 0.35);
      C(hip, [0, -0.22, 0.03], [0, -0.56, 0], 0.085, 0.052, 0.05);
      E(hip, [0, -0.32, 0.035], [0.075, 0.14, 0.08], 0.04);
      E(knee, [0, 0, 0.008], [0.052, 0.06, 0.055], 0.03);
      C(knee, [0, -0.03, 0], [0, -0.31, -0.005], 0.04, 0.037, 0.02);
      C(knee, [0, -0.06, -0.032], [0, -0.3, -0.034], 0.022, 0.026, 0.02);
      E(knee, [0, -0.335, -0.012], [0.048, 0.052, 0.057], 0.02);
      C(knee, [0, -0.34, 0], [0, -0.425, 0.028], 0.038, 0.04, 0.02);
    } else {
      E(hip, [0, -0.1, -0.02], [0.14, 0.27, 0.21], 0.08, 0.35);
      C(hip, [0, -0.3, -0.01], [0, -0.52, -0.06], 0.085, 0.05, 0.05);
      E(hip, [0, -0.34, -0.05], [0.065, 0.12, 0.08], 0.04);
      E(knee, [0, 0, -0.005], [0.05, 0.07, 0.065], 0.03);
      E(knee, [0, 0.02, -0.06], [0.03, 0.035, 0.03], 0.02);
      C(knee, [0, -0.04, 0], [0, -0.37, 0], 0.04, 0.037, 0.02);
      C(knee, [0, -0.06, -0.033], [0, -0.35, -0.035], 0.024, 0.026, 0.02);
      E(knee, [0, -0.385, -0.012], [0.048, 0.052, 0.057], 0.02);
      C(knee, [0, -0.39, 0], [0, -0.475, 0.028], 0.038, 0.04, 0.02);
    }
  }
  C('tail0', [0, 0.05, 0], [0, -0.2, 0], 0.065, 0.045, 0.05);
  C('tail1', [0, 0, 0], [0, -0.12, 0], 0.045, 0.03, 0.03);
  return P;
}

// ---------- Rejilla y malla ----------
const H = 0.023, X0 = -0.44, X1 = 0.44, Y0 = -1.15, Y1 = 1.0, Z0 = -1.25, Z1 = 1.85;

function buildField(prims) {
  const nx = Math.ceil((X1 - X0) / H) + 1, ny = Math.ceil((Y1 - Y0) / H) + 1, nz = Math.ceil((Z1 - Z0) / H) + 1;
  const F = new Float32Array(nx * ny * nz).fill(1);
  const at = (i, j, k) => i + nx * (j + ny * k);
  const splat = (p, op) => {
    const ext = p.type === 'e' ? Math.max(...p.r) : Math.max(p.ra, p.rb);
    const lo = p.type === 'e' ? p.c.map((v) => v - ext) : [0, 1, 2].map((c) => Math.min(p.a[c], p.b[c]) - ext);
    const hi = p.type === 'e' ? p.c.map((v) => v + ext) : [0, 1, 2].map((c) => Math.max(p.a[c], p.b[c]) + ext);
    const m = p.k + 2 * H;
    const i0 = Math.max(0, Math.floor((lo[0] - m - X0) / H)), i1 = Math.min(nx - 1, Math.ceil((hi[0] + m - X0) / H));
    const j0 = Math.max(0, Math.floor((lo[1] - m - Y0) / H)), j1 = Math.min(ny - 1, Math.ceil((hi[1] + m - Y0) / H));
    const k0 = Math.max(0, Math.floor((lo[2] - m - Z0) / H)), k1 = Math.min(nz - 1, Math.ceil((hi[2] + m - Z0) / H));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const id = at(i, j, k), d = primDist(p, X0 + i * H, Y0 + j * H, Z0 + k * H);
      F[id] = op(F[id], d, p.k);
    }
  };
  for (const p of prims) if (!p.sub) splat(p, smin);
  for (const p of prims) if (p.sub) splat(p, (f, d, k) => smax(f, -d, k));
  const sample = (x, y, z) => {
    const fx = THREE.MathUtils.clamp((x - X0) / H, 0, nx - 1.001), fy = THREE.MathUtils.clamp((y - Y0) / H, 0, ny - 1.001), fz = THREE.MathUtils.clamp((z - Z0) / H, 0, nz - 1.001);
    const i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k;
    const c = (a, b, c2) => F[at(i + a, j + b, k + c2)];
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
  };
  const grad = (x, y, z, out = new THREE.Vector3()) => {
    const e = H * 0.7;
    return out.set(sample(x + e, y, z) - sample(x - e, y, z), sample(x, y + e, z) - sample(x, y - e, z), sample(x, y, z + e) - sample(x, y, z - e)).normalize();
  };
  return { F, nx, ny, nz, at, sample, grad };
}

// Surface nets: un vértice por celda cortada, un quad por arista cortada.
function surfaceNets(G) {
  const { F, nx, ny, nz, at } = G;
  const cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cid = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos = [];
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { v[c] = F[at(i + corner[c][0], j + corner[c][1], k + corner[c][2])]; if (v[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += corner[a][0] + (corner[b][0] - corner[a][0]) * t;
      sy += corner[a][1] + (corner[b][1] - corner[a][1]) * t;
      sz += corner[a][2] + (corner[b][2] - corner[a][2]) * t;
      n++;
    }
    cell[cid(i, j, k)] = pos.length / 3;
    pos.push(X0 + (i + sx / n) * H, Y0 + (j + sy / n) * H, Z0 + (k + sz / n) * H);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const f0 = F[at(i, j, k)] < 0;
    if (f0 !== (F[at(i + 1, j, k)] < 0)) quad(cell[cid(i, j - 1, k - 1)], cell[cid(i, j, k - 1)], cell[cid(i, j, k)], cell[cid(i, j - 1, k)], f0);
    if (f0 !== (F[at(i, j + 1, k)] < 0)) quad(cell[cid(i - 1, j, k - 1)], cell[cid(i - 1, j, k)], cell[cid(i, j, k)], cell[cid(i, j, k - 1)], f0);
    if (f0 !== (F[at(i, j, k + 1)] < 0)) quad(cell[cid(i - 1, j - 1, k)], cell[cid(i, j - 1, k)], cell[cid(i, j, k)], cell[cid(i - 1, j, k)], f0);
  }
  return { pos: new Float32Array(pos), idx };
}

// Alisado de Taubin (sin encoger) y reproyección suave a la superficie.
function relax(pos, idx, G, iters = 3) {
  const n = pos.length / 3, nb = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3]; nb[a].add(b); nb[b].add(a); }
  const step = (lam) => {
    const q = new Float32Array(pos);
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, z = 0;
      for (const j of nb[i]) { x += pos[j * 3]; y += pos[j * 3 + 1]; z += pos[j * 3 + 2]; }
      const c = nb[i].size || 1;
      q[i * 3] += (x / c - pos[i * 3]) * lam; q[i * 3 + 1] += (y / c - pos[i * 3 + 1]) * lam; q[i * 3 + 2] += (z / c - pos[i * 3 + 2]) * lam;
    }
    pos.set(q);
  };
  for (let it = 0; it < iters; it++) { step(0.5); step(-0.53); }
  const g = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], d = G.sample(x, y, z);
    G.grad(x, y, z, g);
    pos[i * 3] -= g.x * d * 0.8; pos[i * 3 + 1] -= g.y * d * 0.8; pos[i * 3 + 2] -= g.z * d * 0.8;
  }
}

// smoothstep que admite rangos invertidos (a > b), al contrario que el de three.
const ss = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- Ruido para el pelaje tordo ----------
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function worley(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let d = 9;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const X = xi + a, Y = yi + b, Z = zi + c;
    const px = X + hash(X, Y, Z), py = Y + hash(Y, Z, X), pz = Z + hash(Z, X, Y);
    d = Math.min(d, Math.hypot(px - x, py - y, pz - z));
  }
  return d;
}

// ---------- Texturas de pelo y pluma ----------
const texs = new Map();
function hairTexture() {
  if (texs.has('hair')) return texs.get('hair');
  const c = document.createElement('canvas');
  c.width = 128; c.height = 512;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 512);
  for (let i = 0; i < 380; i++) {
    const x = Math.random() * 128, end = 300 + Math.random() * 212, v = 190 + Math.random() * 65 | 0;
    g.strokeStyle = `rgb(${v},${v},${v - 8})`;
    g.lineWidth = 0.8 + Math.random() * 1.6;
    g.beginPath(); g.moveTo(x, 0);
    g.bezierCurveTo(x + (Math.random() - 0.5) * 10, end * 0.3, x + (Math.random() - 0.5) * 14, end * 0.7, x + (Math.random() - 0.5) * 18, end);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texs.set('hair', t);
  return t;
}

// Cinta de pelo que cae desde p0 siguiendo la gravedad y sin meterse en el cuerpo.
function drape(G, p0, dir0, len, segs, opts = {}) {
  const pts = [p0.clone()], d = dir0.clone().normalize(), p = p0.clone(), g = new THREE.Vector3();
  const down = opts.down ?? new THREE.Vector3(0, -1, 0), stiff = opts.stiff ?? 0.75, off = opts.off ?? 0.01;
  for (let s = 0; s < segs; s++) {
    d.lerp(down, 1 - stiff).normalize();
    p.addScaledVector(d, len / segs);
    const f = G.sample(p.x, p.y, p.z);
    if (f < off) { G.grad(p.x, p.y, p.z, g); p.addScaledVector(g, off - f); }
    pts.push(p.clone());
  }
  return pts;
}

function ribbon(G, pts, width, out, opts = {}) {
  const n = pts.length, g = new THREE.Vector3(), t = new THREE.Vector3(), s = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    t.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    G.grad(p.x, p.y, p.z, g);
    s.crossVectors(t, g).normalize();
    if (opts.twist) s.applyAxisAngle(t, opts.twist * (i / n));
    const w = width * (1 - 0.6 * (i / (n - 1)));
    const v = 1 - i / (n - 1);
    out.pos.push(p.x - s.x * w, p.y - s.y * w, p.z - s.z * w, p.x + s.x * w, p.y + s.y * w, p.z + s.z * w);
    out.uv.push(opts.u0 ?? 0, v, opts.u1 ?? 1, v);
    out.t.push(i / (n - 1), i / (n - 1));
    if (i < n - 1) { const b = out.pos.length / 3 - 2; out.idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  }
}

function geoFrom(out) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  geo.setIndex(out.idx);
  geo.computeVertexNormals();
  return geo;
}

// ---------- El caballo ----------
// o: { coat, points (patas), muzzle, mane, hoof (material), dapple, neck: false (centauro) }
const cache = new Map();

export function horseModel(o = {}) {
  const key = JSON.stringify({ ...o, hoof: undefined });
  const bones = makeBones();
  const root = new THREE.Group();
  root.add(bones.body);
  root.updateMatrixWorld(true);
  const bodyInv = new THREE.Matrix4().copy(bones.body.matrixWorld).invert();
  const rest = new Map(bones.list.map((b) => [b.name, new THREE.Matrix4().multiplyMatrices(bodyInv, b.matrixWorld)]));
  const toBody = (bone, v) => new THREE.Vector3(...v).applyMatrix4(rest.get(bone)).toArray();

  let base = cache.get(key);
  if (!base) {
    const prims = anatomy(o);
    for (const p of prims) {
      const m = rest.get(p.bone);
      if (p.type === 'e') {
        p.c = toBody(p.bone, p.lc);
        const r3 = new THREE.Matrix3().setFromMatrix4(m);
        p.inv = r3.clone().transpose().elements; // inversa de una rotación pura
      } else { p.a = toBody(p.bone, p.la); p.b = toBody(p.bone, p.lb); }
    }
    const G = buildField(prims);
    const { pos, idx } = surfaceNets(G);
    relax(pos, idx, G, 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // Pesos: cada vértice sigue a los músculos más cercanos (fundidos en las articulaciones).
    const names = bones.list.map((b) => b.name), n = pos.length / 3;
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    const wb = new Float32Array(names.length);
    const real = prims.filter((p) => !p.sub);
    for (const p of real) p.bi = names.indexOf(p.bone);
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      wb.fill(0);
      const ds = real.map((p) => primDist(p, x, y, z)), dmin = Math.min(...ds);
      real.forEach((p, k) => { const b = p.bi, v = Math.exp(-(ds[k] - dmin) / 0.03) * p.w; if (v > wb[b]) wb[b] = v; });
      const top = [...wb.keys()].sort((a, b) => wb[b] - wb[a]).slice(0, 4), tot = top.reduce((s, b) => s + wb[b], 0) || 1;
      top.forEach((b, k) => { si[i * 4 + k] = b; sw[i * 4 + k] = wb[b] / tot; });
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    // Color: capa, tordo en grupa y costillar, morro oscuro, cabos de las patas.
    const coat = new THREE.Color(o.coat ?? 0xe6e2da), pts = new THREE.Color(o.points ?? o.coat ?? 0xe6e2da), muz = new THREE.Color(o.muzzle ?? 0x5a524c), dap = coat.clone().multiplyScalar(0.72);
    const col = new Float32Array(n * 3), c = new THREE.Color();
    const headM = rest.get('head').clone().invert(), lp = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      c.copy(coat);
      if (o.dapple) {
        const f = worley(x / 0.085, y / 0.085, z / 0.085);
        const region = ss(z, 0.4, -0.2) * ss(y, -0.45, -0.1);
        c.lerp(dap, ss(f, 0.5, 0.95) * 0.55 * region);
      }
      c.lerp(pts, ss(y, -0.55, -0.85));
      if (o.neck !== false) {
        lp.set(x, y, z).applyMatrix4(headM);
        const nearHead = Math.abs(lp.x) < 0.15 && lp.z > -0.16 && lp.z < 0.17 && lp.y > -0.25 && lp.y < 0.7 ? 1 : 0;
        c.lerp(muz, ss(lp.y, 0.36, 0.5) * 0.85 * nearHead);
        const eye = Math.hypot(Math.abs(lp.x) - 0.1, lp.y - 0.07, lp.z + 0.03);
        c.lerp(muz, ss(eye, 0.045, 0.02) * 0.7);
      }
      // Leve sombreado: lomo algo más oscuro que el vientre (como en los caballos claros).
      c.multiplyScalar(1 - ss(y, 0.1, 0.45) * 0.06);
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    base = { geo, G, prims };
    cache.set(key, base);
  }
  const { geo, G } = base;

  // Brillo satinado del pelo corto, del color de la capa.
  const coatMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(o.coat ?? 0xe6e2da).lerp(new THREE.Color(0xffffff), 0.4), specularIntensity: 0.35 });
  const skin = new THREE.SkinnedMesh(geo, coatMat);
  skin.position.copy(bones.body.position);
  root.add(skin);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones.list);
  skin.bind(skeleton);
  skin.castShadow = true;
  skin.receiveShadow = true;
  skin.frustumCulled = false;
  const I = { body: skin, g: geo, P: geo.attributes.position, N: geo.attributes.normal, SI: geo.attributes.skinIndex, SW: geo.attributes.skinWeight, n: geo.attributes.position.count, idx: geo.index.array };

  // Ayudas: pasar puntos del espacio del cuerpo al de un hueso.
  const inv = (bone) => rest.get(bone).clone().invert();
  const attach = (bone, mesh, M = inv(bone)) => { mesh.geometry.applyMatrix4(M); bones[bone]?.add?.(mesh) ?? bones.list.find((b) => b.name === bone).add(mesh); return mesh; };
  const surf = (from, dir) => { // de fuera hacia dentro hasta la piel
    const p = new THREE.Vector3(...from), d = new THREE.Vector3(...dir).normalize();
    for (let s = 0; s < 300; s++) { const f = G.sample(p.x, p.y, p.z); if (f < 0.002) break; p.addScaledVector(d, THREE.MathUtils.clamp(f * 0.8, 0.002, 0.008)); }
    return p;
  };
  const mane = [];
  const maneMat = new THREE.MeshStandardMaterial({ color: o.mane ?? 0xf6eedc, map: hairTexture(), alphaTest: 0.45, roughness: 0.55, side: THREE.DoubleSide });

  if (o.neck !== false) {
    // Crin: cae hacia la derecha desde la cresta del cuello.
    const out = { pos: [], uv: [], idx: [], t: [] };
    const nM = rest.get('neck'), along = new THREE.Vector3(0, 1, 0).transformDirection(nM), crestDir = new THREE.Vector3(0, 0, -1).transformDirection(nM);
    for (let i = 0; i < 22; i++) {
      const ly = 0.84 - i * 0.04;
      for (let k = 0; k < 4; k++) {
        const jit = (k - 1.5) * 0.01;
        const c0 = new THREE.Vector3(jit, ly, -0.45).applyMatrix4(nM);
        const p0 = surf(c0.toArray(), crestDir.clone().negate().toArray()).addScaledVector(crestDir, 0.012);
        const side = k === 3 && i % 3 === 0 ? -1 : 1;
        const len = 0.3 + Math.sin(i * 1.7 + k) * 0.05 + (i < 3 ? -0.08 : 0);
        const dir = new THREE.Vector3(side, 0, 0).addScaledVector(along, -0.25);
        ribbon(G, drape(G, p0, dir, len, 7, { stiff: 0.55, off: 0.01 + k * 0.006 }), 0.05, out, { u0: k * 0.22, u1: k * 0.22 + 0.4 });
      }
    }
    const mg = geoFrom(out);
    const mm = new THREE.Mesh(mg, maneMat);
    mm.castShadow = true;
    attach('neck', mm);
    mane.push(mm);
    // Tupé entre las orejas, sobre la frente.
    const hM = rest.get('head'), fw = new THREE.Vector3(0, 1, 0).transformDirection(hM), up = new THREE.Vector3(0, 0, -1).transformDirection(hM);
    const fo = { pos: [], uv: [], idx: [], t: [] };
    for (let k = 0; k < 5; k++) {
      const p0 = surf(new THREE.Vector3((k - 2) * 0.018, -0.07, -0.3).applyMatrix4(hM).toArray(), up.clone().negate().toArray()).addScaledVector(up, 0.01);
      ribbon(G, drape(G, p0, fw.clone().addScaledVector(up, 0.3), 0.2, 5, { stiff: 0.85, off: 0.012 }), 0.03, fo, { u0: k * 0.15, u1: k * 0.15 + 0.35 });
    }
    const fm = new THREE.Mesh(geoFrom(fo), maneMat);
    attach('head', fm);
    mane.push(fm);
    headParts(bones, rest, G, surf, o, attach);
  }

  // Cola: mechones largos desde el maslo, con pesos a lo largo de la cadena.
  {
    const out = { pos: [], uv: [], idx: [], t: [] };
    const t0 = rest.get('tail1'), base0 = new THREE.Vector3(0, -0.05, 0).applyMatrix4(t0);
    const dir0 = new THREE.Vector3(0, -1, 0).transformDirection(t0);
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2, r = 0.03 + (k % 3) * 0.008;
      const p0 = base0.clone().add(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.4, Math.sin(a) * r));
      const dir = dir0.clone().add(new THREE.Vector3(Math.cos(a) * 0.25, 0, Math.sin(a) * 0.15 - 0.15));
      ribbon(G, drape(G, p0, dir, 0.85 + (k % 5) * 0.05, 9, { stiff: 0.8, off: 0.015 }), 0.05, out, { u0: (k % 4) * 0.2, u1: (k % 4) * 0.2 + 0.4, twist: (k % 2 ? 1 : -1) * 0.6 });
    }
    const tg = geoFrom(out);
    // Pesos: por la distancia de cada vértice a los huesos de la cola.
    const n = tg.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), p = tg.attributes.position;
    const tailIdx = bones.list.map((b, i) => [b, i]).filter(([b]) => b.name.startsWith('tail'));
    const tpos = tailIdx.map(([b]) => new THREE.Vector3().setFromMatrixPosition(rest.get(b.name)));
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i);
      const ds = tpos.map((q, k) => [k, v.distanceTo(q) + (k < 1 ? 0.05 : 0)]).sort((a, b) => a[1] - b[1]).slice(0, 2);
      const w0 = 1 / (ds[0][1] + 0.02), w1 = 1 / (ds[1][1] + 0.02);
      si[i * 4] = tailIdx[ds[0][0]][1]; sw[i * 4] = w0 / (w0 + w1);
      si[i * 4 + 1] = tailIdx[ds[1][0]][1]; sw[i * 4 + 1] = w1 / (w0 + w1);
    }
    tg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    tg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const tm = new THREE.SkinnedMesh(tg, maneMat);
    tm.position.copy(bones.body.position);
    root.add(tm);
    root.updateMatrixWorld(true);
    tm.bind(skeleton);
    tm.frustumCulled = false;
    tm.castShadow = true;
    mane.push(tm);
  }

  // Cascos: pared inclinada, algo de brillo en la tapa.
  const hoofMat = o.hoof ?? new THREE.MeshStandardMaterial({ color: 0xffc35a, metalness: 1, roughness: 0.28 });
  bones.legs.forEach((L) => {
    const y0 = L.front ? -0.418 : -0.468;
    const g = new THREE.LatheGeometry([[0.001, -0.082], [0.06, -0.082], [0.064, -0.074], [0.054, -0.02], [0.047, 0.0], [0.04, 0.004]].map(([r, y]) => new THREE.Vector2(r, y)), 18);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) * 1.12 + (y + 0.082) * -0.22 + 0.03); }
    g.computeVertexNormals();
    g.translate(0, y0, 0);
    const h = new THREE.Mesh(g, hoofMat);
    h.castShadow = true;
    L.knee.add(h);
  });

  // Sudadero de lana roja con greca de oro, ajustado al lomo (capa sobre la piel).
  if (o.saddle !== false) {
    const top = G.sample(0, 0.36, 0);
    const pad = shell(I, (i) => {
      const x = I.P.getX(i), y = I.P.getY(i), z = I.P.getZ(i);
      return z > -0.3 && z < 0.3 && y > 0.12 - Math.abs(z) * 0.2 && Math.abs(x) < 0.4;
    }, { off: 0.012, minOff: 0.01, maxOff: 0.03, smooth: 6, edgeSmooth: 8, uvFn: (x, y, z) => [Math.atan2(x, y + 0.05) / Math.PI + 0.5, (z + 0.3) / 0.6] });
    void top;
    if (pad) skin.parent.add(skinned(I, pad, new THREE.MeshStandardMaterial({ map: saddleTexture(), roughness: 0.9, side: THREE.DoubleSide })));
  }

  root.updateMatrixWorld(true);
  return { root, body: bones.body, neck: bones.neck, head: bones.head, legs: bones.legs, tail: bones.tail, mane, skin, G, rest, surf };
}

function saddleTexture() {
  if (texs.has('saddle')) return texs.get('saddle');
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#7e1812'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,120,90'},${Math.random() * 0.07})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  // Greca de oro en los cuatro bordes.
  g.strokeStyle = '#e8b850'; g.lineWidth = 3;
  const band = (horiz, at) => {
    for (let s = 0; s < 256; s += 18) {
      g.beginPath();
      const P = (u, v) => (horiz ? [s + u, at + v] : [at + v, s + u]);
      g.moveTo(...P(0, 12)); g.lineTo(...P(0, 0)); g.lineTo(...P(12, 0)); g.lineTo(...P(12, 9)); g.lineTo(...P(5, 9)); g.lineTo(...P(5, 4)); g.lineTo(...P(9, 4));
      g.stroke();
    }
  };
  band(true, 8); band(true, 236); band(false, 8); band(false, 236);
  g.fillStyle = '#e8b850';
  g.fillRect(0, 26, 256, 3); g.fillRect(0, 227, 256, 3); g.fillRect(26, 0, 3, 256); g.fillRect(227, 0, 3, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texs.set('saddle', t);
  return t;
}

// Ojos, orejas y la brida de oro (la que Atenea dio a Belerofonte).
function headParts(bones, rest, G, surf, o, attach) {
  const hM = rest.get('head'), hI = hM.clone().invert();
  const L = (v) => new THREE.Vector3(...v).applyMatrix4(hM);
  const toHead = (v) => v.clone().applyMatrix4(hI);
  const head = bones.head;
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x1e120a, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03 });
  for (const s of [-1, 1]) {
    const side = new THREE.Vector3(s, 0, 0).transformDirection(hM);
    const p = surf(L([s * 0.3, 0.075, -0.035]).toArray(), side.clone().negate().toArray());
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 10), eyeMat);
    eye.position.copy(toHead(p.addScaledVector(side, -0.006)));
    eye.scale.set(0.7, 1.15, 1);
    head.add(eye);
    // Párpado: anillo de la misma piel oscura.
    const lid = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 6, 18), new THREE.MeshStandardMaterial({ color: o.muzzle ?? 0x5a524c, roughness: 0.7 }));
    lid.position.copy(eye.position);
    lid.rotation.y = Math.PI / 2;
    lid.scale.set(1.15, 0.8, 1);
    head.add(lid);
    // Oreja: cuenco alargado, abierto hacia delante.
    const eg = new THREE.ConeGeometry(0.04, 0.15, 12, 5, true, Math.PI * 0.75, Math.PI * 1.5);
    const ep = eg.attributes.position;
    for (let i = 0; i < ep.count; i++) { const y = ep.getY(i), t = (y + 0.075) / 0.15; ep.setX(i, ep.getX(i) * (1.15 - 0.4 * t * t)); ep.setZ(i, ep.getZ(i) * 0.7 + t * t * 0.03); } // hoja ancha, punta curvada hacia dentro
    eg.computeVertexNormals();
    const ear = new THREE.Mesh(eg, new THREE.MeshStandardMaterial({ color: new THREE.Color(o.coat ?? 0xe6e2da).multiplyScalar(0.9), roughness: 0.7, side: THREE.DoubleSide }));
    const base = surf(L([s * 0.06, -0.06, -0.35]).toArray(), new THREE.Vector3(0, 0, 1).transformDirection(hM).toArray());
    ear.position.copy(toHead(base)).add(new THREE.Vector3(0, 0, -0.06));
    ear.rotation.set(-1.95, s * 0.35, s * 0.2);
    ear.castShadow = true;
    head.add(ear);
  }
  // Brida: muserola, carrilleras, frontalera y testera.
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc35a, metalness: 1, roughness: 0.28 });
  const strap = new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.6 });
  const ring = (ly, a0, a1, n = 24, lift = 0.007) => {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + (a1 - a0) * (i / n), d = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
      const from = L([d.x * 0.4, ly, d.z * 0.4]), dir = d.clone().negate().transformDirection(hM);
      const p = surf(from.toArray(), dir.toArray());
      p.add(d.clone().transformDirection(hM).multiplyScalar(lift));
      pts.push(toHead(p));
    }
    return pts;
  };
  const tube = (pts, r, m, closed = false) => {
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), pts.length * 3, r, 6, closed), m);
    t.castShadow = true;
    head.add(t);
  };
  tube(ring(0.36, 0, Math.PI * 2, 28).slice(0, -1), 0.008, strap, true);   // muserola
  tube(ring(-0.06, 0, Math.PI * 2, 28).slice(0, -1), 0.008, strap, true);  // testera y ahogadero
  tube(ring(0.0, -Math.PI * 0.42, Math.PI * 0.42, 14), 0.0075, gold);      // frontalera de oro
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8, ly = -0.06 + t * 0.42, lz = -0.02 + t * 0.02;
      const from = L([s * 0.4, ly, lz]), p = surf(from.toArray(), new THREE.Vector3(-s, 0, 0).transformDirection(hM).toArray());
      p.add(new THREE.Vector3(s, 0, 0).transformDirection(hM).multiplyScalar(0.007));
      pts.push(toHead(p));
    }
    tube(pts, 0.008, strap);
    // Rosetas y anillas del bocado, de oro.
    for (const q of [pts[0], pts[pts.length - 1]]) { const r = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), gold); r.position.copy(q); r.scale.set(0.5, 1, 1); head.add(r); }
    const bit = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 16), gold);
    const bp = surf(L([s * 0.3, 0.5, 0.06]).toArray(), new THREE.Vector3(-s, 0, 0).transformDirection(hM).toArray());
    bit.position.copy(toHead(bp)).add(new THREE.Vector3(s * 0.006, 0, 0));
    bit.rotation.y = Math.PI / 2;
    head.add(bit);
  }
}

// ---------- Alas con plumas de verdad ----------
function featherTexture() {
  if (texs.has('feather')) return texs.get('feather');
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 256);
  // Vexilo asimétrico (más estrecho por el borde de ataque), con barbas en diagonal.
  g.save();
  g.beginPath();
  g.moveTo(30, 250);
  g.bezierCurveTo(4, 200, 6, 60, 26, 4);
  g.lineTo(34, 2);
  g.bezierCurveTo(62, 50, 62, 200, 34, 250);
  g.closePath();
  g.clip();
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#f2efe8'); grd.addColorStop(0.8, '#ffffff'); grd.addColorStop(1, '#e8e2d6');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 256);
  for (let y = -40; y < 300; y += 3) {
    g.strokeStyle = `rgba(150,140,125,${0.15 + Math.random() * 0.2})`; g.lineWidth = 1;
    g.beginPath(); g.moveTo(31, y); g.lineTo(0, y + 26); g.stroke();
    g.beginPath(); g.moveTo(32, y); g.lineTo(64, y + 26); g.stroke();
  }
  // Muescas: barbas separadas aquí y allá.
  for (let i = 0; i < 6; i++) { const y = 30 + Math.random() * 190, s = Math.random() < 0.5 ? -1 : 1; g.clearRect(32 + s * 14 - 6, y, 12, 2); }
  g.restore();
  g.strokeStyle = '#c8c0b0'; g.lineWidth = 2.2;                  // raquis
  g.beginPath(); g.moveTo(31, 256); g.quadraticCurveTo(30, 120, 30, 4); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texs.set('feather', t);
  return t;
}

// Pluma: tira curvada que apunta hacia -z (atrás), en el plano del ala.
function featherGeo(len, w) {
  const g = new THREE.PlaneGeometry(w, len, 1, 5);
  g.translate(0, len / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / len; p.setZ(i, t * t * len * 0.07 + Math.abs(p.getX(i)) * 0.15); }
  g.rotateX(-Math.PI / 2);
  g.scale(1, 1, 1);
  g.computeVertexNormals();
  return g;
}

export function featheredWing(side, color = 0xece8de, tipColor = 0xe8dcc0, extra = {}) {
  const tex = featherTexture();
  const white = new THREE.MeshStandardMaterial({ color, map: tex, alphaTest: 0.5, roughness: 0.8, side: THREE.DoubleSide, ...extra });
  const tip = new THREE.MeshStandardMaterial({ color: tipColor, map: tex, alphaTest: 0.5, roughness: 0.75, side: THREE.DoubleSide, ...extra });
  const boneMat = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
  const root = new THREE.Group();
  const segs = [];
  const lens = [0.7, 0.8, 0.75];
  let parent = root;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
  // Cada pluma tiene dos posiciones: abierta (en abanico) y plegada (alineada con
  // el hueso, apilada). El ala pasa de una a otra con un morph target.
  const feathers = [];
  const add = (list, geo, x, y, z, ry, fold, stack, lenScale) => {
    const o = geo.clone().applyMatrix4(m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, ry, 0)), sc.set(1, 1, 1)));
    const f = geo.clone().applyMatrix4(m4.compose(new THREE.Vector3(x, y + stack, z * 0.3), q.setFromEuler(e.set(0, fold, 0)), sc.set(1, 1, lenScale)));
    list.push([o, f]);
  };
  const merged = (list, mat) => {
    const g = mergeGeometries(list.map(([o]) => o)), f = mergeGeometries(list.map(([, x]) => x));
    g.morphAttributes.position = [f.attributes.position];
    g.morphAttributes.normal = [f.attributes.normal];
    const m = new THREE.Mesh(g, mat);
    m.morphTargetInfluences = [0];
    m.castShadow = true;
    feathers.push(m);
    return m;
  };
  for (let k = 0; k < 3; k++) {
    const seg = new THREE.Group();
    if (k > 0) seg.position.x = side * lens[k - 1];
    parent.add(seg);
    const bone = new THREE.Mesh(new THREE.CapsuleGeometry(0.045 - k * 0.01, lens[k], 3, 8), boneMat);
    bone.rotation.z = Math.PI / 2;
    bone.position.x = side * lens[k] / 2;
    bone.castShadow = true;
    seg.add(bone);
    const flight = [], coverts = [];
    // Plegada, cada tramo apunta hacia atrás del caballo: el brazo hacia fuera, el
    // antebrazo (doblado) hacia dentro, la mano (doblada otra vez) hacia fuera.
    const fold = (k === 1 ? 1 : -1) * side * Math.PI / 2;
    // Remeras: terciarias y secundarias en el brazo, primarias en abanico en la mano.
    const n = k === 2 ? 10 : k === 1 ? 10 : 8;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const len = k === 2 ? 0.95 + t * 0.45 : k === 1 ? 0.88 + t * 0.05 : 0.62 + t * 0.2;
      const ry = side * (k === 2 ? -0.1 - t * 0.85 : -0.04);
      add(flight, featherGeo(len, k === 2 ? 0.2 : 0.24), side * lens[k] * t, -0.012 - i * 0.0015, 0.0, ry, fold, -0.004 * i - k * 0.03, 0.7);
    }
    // Coberteras mayores y menores, encima, y las marginales sobre el hueso.
    for (const [frac, row, w] of [[0.5, 0.012, 0.2], [0.3, 0.024, 0.17], [0.16, 0.034, 0.13]]) {
      const m = Math.round((k === 2 ? 7 : 9) * (1 + row * 10));
      for (let i = 0; i < m; i++) {
        const t = (i + 0.5) / m, base = k === 2 ? 0.95 + t * 0.45 : k === 1 ? 0.9 : 0.7;
        add(coverts, featherGeo(base * frac, w), side * lens[k] * t, row, 0.035 - row * 0.4, side * (k === 2 ? -0.1 - t * 0.6 : -0.06), fold, row * 0.6 - k * 0.03, 0.8);
      }
    }
    seg.add(merged(flight, k === 2 ? tip : white), merged(coverts, white));
    segs.push(seg);
    parent = seg;
  }
  return { root, segs, feathers };

}
