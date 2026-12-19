import * as THREE from 'three';

// Ropa para los humanos realistas. En vez de piezas rígidas pegadas al rig,
// cada prenda se genera a partir de la propia piel del modelo (una capa
// separada unos milímetros) y lleva los mismos pesos de hueso: se dobla,
// gira y respira exactamente igual que el cuerpo, sin atravesarlo.
//   · quitón (túnica) con mangas cortas
//   · coraza musculada (thórax stadíos), con grosor y canto
//   · falda plisada que sigue a los muslos al andar
//   · pteruges de cuero bajo la coraza
//   · sandalias de tiras con suela

const GROUP = (n) => /^(pelvis|spine_0\d|clavicle_[lr])$/.test(n) ? 0
  : /^(upperarm|lowerarm|hand_|index|middle|ring|pinky|thumb)/.test(n) ? 1
  : /^(thigh|calf)/.test(n) ? 2
  : /^(foot|ball)/.test(n) ? 3
  : /^(neck|head)/.test(n) ? 4 : 5;

export function analyseBody(body) {
  const g = body.geometry, bones = body.skeleton.bones;
  const grp = bones.map((b) => GROUP(b.name));
  const SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, n = g.attributes.position.count;
  const W = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    W[i * 6 + grp[SI.getX(i)]] += SW.getX(i);
    W[i * 6 + grp[SI.getY(i)]] += SW.getY(i);
    W[i * 6 + grp[SI.getZ(i)]] += SW.getZ(i);
    W[i * 6 + grp[SI.getW(i)]] += SW.getW(i);
  }
  const boneIndex = new Map(bones.map((b, i) => [b.name, i]));
  return { body, g, P: g.attributes.position, N: g.attributes.normal, SI, SW, W, n, idx: g.index.array, boneIndex };
}
const w = (I, i, k) => I.W[i * 6 + k];

// ---------- Texturas ----------
const texCache = new Map();
function canvasTex(key, size, draw, repeat = true) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(key, t);
  return t;
}

// Tejido de lana/lino teñido: trama fina y una cenefa en el borde inferior (v≈0).
export function clothTexture(hex, border = true) {
  return canvasTex(`cloth${hex}${border}`, 256, (g, S) => {
    const col = new THREE.Color(hex);
    g.fillStyle = '#' + col.getHexString();
    g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 2) { g.fillStyle = `rgba(0,0,0,${0.04 + Math.random() * 0.05})`; g.fillRect(0, y, S, 1); }
    for (let x = 0; x < S; x += 2) { g.fillStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.03})`; g.fillRect(x, 0, 1, S); }
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.07})`; g.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random() * 4, 1); }
    if (!border) return;
    // Cenefa de greca en el bajo (abajo del lienzo = v pequeño).
    const dark = col.clone().multiplyScalar(0.35), light = new THREE.Color(0xe8d6a8);
    const y0 = S - 30, h = 22;
    g.fillStyle = '#' + dark.getHexString();
    g.fillRect(0, y0 - 4, S, h + 8);
    g.strokeStyle = '#' + light.getHexString();
    g.lineWidth = 2;
    const u = 16;
    for (let x = 0; x < S; x += 32) {
      g.beginPath();
      g.moveTo(x, y0 + h); g.lineTo(x, y0 + 3); g.lineTo(x + u, y0 + 3); g.lineTo(x + u, y0 + h - 5);
      g.lineTo(x + u * 0.4, y0 + h - 5); g.lineTo(x + u * 0.4, y0 + 9); g.lineTo(x + u * 0.7, y0 + 9);
      g.stroke();
      g.beginPath(); g.moveTo(x, y0 + h); g.lineTo(x + 32, y0 + h); g.stroke();
    }
  });
}

function strapTexture() {
  // Sandalia: canto de la suela abajo, tiras cruzadas y una tira al tobillo.
  return canvasTex('straps', 256, (g, S) => {
    g.clearRect(0, 0, S, S);
    const leather = (x0, y0, x1, y1, wd) => {
      g.strokeStyle = '#6a4424'; g.lineWidth = wd; g.lineCap = 'butt';
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.strokeStyle = 'rgba(30,18,8,0.6)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x0, y0 - wd / 2 + 1); g.lineTo(x1, y1 - wd / 2 + 1); g.stroke();
    };
    g.fillStyle = '#4a2e18'; g.fillRect(0, S * 0.86, S, S * 0.14);         // canto de la suela
    for (const o of [-S, 0, S]) { leather(o, S * 0.86, o + S, S * 0.28, 22); leather(o + S, S * 0.86, o, S * 0.28, 22); }
    leather(0, S * 0.2, S, S * 0.2, 26);                                     // tira del tobillo
  }, false);
}

// ---------- Capa sobre la piel ----------
// keep(i): vértice del cuerpo incluido. Opciones:
//   off, minOff, maxOff: separación de la piel; smooth: pasadas de alisado
//   (envuelve concavidades como haría la tela sin meterse en el cuerpo);
//   edgeSmooth: alisado del borde; thickness: grosor con canto;
//   center [cx,cz], uRep, v(y): proyección cilíndrica de las UV.
export function shell(I, keep, o) {
  const { P, N, idx } = I;
  const ok = new Uint8Array(I.n);
  for (let i = 0; i < I.n; i++) ok[i] = keep(i) ? 1 : 0;
  const tri = [];
  for (let t = 0; t < idx.length; t += 3) if (ok[idx[t]] && ok[idx[t + 1]] && ok[idx[t + 2]]) tri.push(idx[t], idx[t + 1], idx[t + 2]);
  if (!tri.length) return null;
  const map = new Map(), used = [];
  for (const v of tri) if (!map.has(v)) { map.set(v, used.length); used.push(v); }
  const m = used.length, T = tri.map((v) => map.get(v));
  // Vecinos y bordes.
  const edges = new Map();
  for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = T[t + e], b = T[t + (e + 1) % 3], key = a < b ? a * m + b : b * m + a;
    edges.set(key, (edges.get(key) ?? 0) + 1);
  }
  const nb = Array.from({ length: m }, () => []), bnb = Array.from({ length: m }, () => []);
  for (const [key, c] of edges) {
    const a = Math.floor(key / m), b = key % m;
    nb[a].push(b); nb[b].push(a);
    if (c === 1) { bnb[a].push(b); bnb[b].push(a); }
  }
  const B = new Float32Array(m * 3), Nn = new Float32Array(m * 3);
  used.forEach((v, i) => {
    B[i * 3] = P.getX(v); B[i * 3 + 1] = P.getY(v); B[i * 3 + 2] = P.getZ(v);
    Nn[i * 3] = N.getX(v); Nn[i * 3 + 1] = N.getY(v); Nn[i * 3 + 2] = N.getZ(v);
  });
  let p = new Float32Array(m * 3);
  const offAt = (i) => (o.offAt ? o.offAt(B[i * 3], B[i * 3 + 1], B[i * 3 + 2]) : o.off);
  for (let i = 0; i < m; i++) for (let c = 0; c < 3; c++) p[i * 3 + c] = B[i * 3 + c] + Nn[i * 3 + c] * offAt(i);
  const constrain = (q, i) => {
    const dx = q[i * 3] - B[i * 3], dy = q[i * 3 + 1] - B[i * 3 + 1], dz = q[i * 3 + 2] - B[i * 3 + 2];
    const d = dx * Nn[i * 3] + dy * Nn[i * 3 + 1] + dz * Nn[i * 3 + 2];
    const lo = o.minOff ?? offAt(i) * 0.8, hi = o.maxOff ?? offAt(i) + 0.03;
    const dc = Math.min(hi, Math.max(lo, d)) - d;
    q[i * 3] += Nn[i * 3] * dc; q[i * 3 + 1] += Nn[i * 3 + 1] * dc; q[i * 3 + 2] += Nn[i * 3 + 2] * dc;
  };
  const relax = (list, iters, k) => {
    for (let it = 0; it < iters; it++) {
      const q = new Float32Array(p);
      for (let i = 0; i < m; i++) {
        const L = list[i];
        if (!L.length || (list === nb && bnb[i].length)) continue;
        let x = 0, y = 0, z = 0;
        for (const j of L) { x += p[j * 3]; y += p[j * 3 + 1]; z += p[j * 3 + 2]; }
        x /= L.length; y /= L.length; z /= L.length;
        q[i * 3] += (x - q[i * 3]) * k; q[i * 3 + 1] += (y - q[i * 3 + 1]) * k; q[i * 3 + 2] += (z - q[i * 3 + 2]) * k;
        constrain(q, i);
      }
      p = q;
    }
  };
  relax(nb, o.smooth ?? 0, 0.6);
  relax(bnb, o.edgeSmooth ?? 6, 0.5); // bordes sin dientes de sierra
  relax(nb, 1, 0.3);

  // Normales de la capa (antes de partir la costura de las UV).
  const nrm = faceNormals(p, T, m);

  // Grosor: capa interior invertida y canto en los bordes.
  let pos = p, tris = T, src = used, count = m;
  if (o.thickness) {
    const th = o.thickness;
    pos = new Float32Array(m * 6);
    pos.set(p);
    for (let i = 0; i < m; i++) for (let c = 0; c < 3; c++) pos[(m + i) * 3 + c] = p[i * 3 + c] - nrm[i * 3 + c] * th;
    tris = [...T];
    for (let t = 0; t < T.length; t += 3) tris.push(T[t] + m, T[t + 2] + m, T[t + 1] + m);
    for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = T[t + e], b = T[t + (e + 1) % 3], key = a < b ? a * m + b : b * m + a;
      if (edges.get(key) !== 1) continue;
      tris.push(b, a, a + m, b, a + m, b + m); // mismo sentido que el triángulo exterior
    }
    src = [...used, ...used];
    count = m * 2;
    const n2 = new Float32Array(m * 6);
    n2.set(nrm);
    for (let i = 0; i < m * 3; i++) n2[m * 3 + i] = -nrm[i];
    return build(I, pos, n2, tris, src, count, o, true);
  }
  return build(I, pos, nrm, tris, src, count, o, false);
}

function faceNormals(p, T, m) {
  const n = new Float32Array(m * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < T.length; t += 3) {
    a.fromArray(p, T[t] * 3); b.fromArray(p, T[t + 1] * 3); c.fromArray(p, T[t + 2] * 3);
    c.sub(b); a.sub(b); c.cross(a);
    for (let k = 0; k < 3; k++) { n[T[t + k] * 3] += c.x; n[T[t + k] * 3 + 1] += c.y; n[T[t + k] * 3 + 2] += c.z; }
  }
  for (let i = 0; i < m; i++) {
    const l = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1;
    n[i * 3] /= l; n[i * 3 + 1] /= l; n[i * 3 + 2] /= l;
  }
  return n;
}

// Geometría final: UV cilíndricas (partiendo los triángulos de la costura) y
// pesos copiados de los vértices de origen del cuerpo.
function build(I, pos, nrm, T, src, count, o, recomputeRim) {
  const [cx, cz] = o.center ?? [0, 0], U = o.uvFn ? Infinity : o.uRep ?? 3;
  const uv = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    if (o.uvFn) { const [a, b] = o.uvFn(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); uv[i * 2] = a; uv[i * 2 + 1] = b; continue; }
    const x = pos[i * 3] - cx, z = pos[i * 3 + 2] - cz;
    uv[i * 2] = (Math.atan2(x, z) / (Math.PI * 2) + 0.5) * U;
    uv[i * 2 + 1] = o.v ? o.v(pos[i * 3 + 1]) : pos[i * 3 + 1] * 4;
  }
  const P = [...pos], Nr = [...nrm], UV = [...uv], S = [...src], dup = new Map();
  const idx = [];
  for (let t = 0; t < T.length; t += 3) {
    const tv = [T[t], T[t + 1], T[t + 2]];
    const us = tv.map((v) => uv[v * 2]);
    const cross = Math.max(...us) - Math.min(...us) > U / 2;
    for (const v of tv) {
      if (cross && uv[v * 2] < U / 2) {
        if (!dup.has(v)) {
          dup.set(v, P.length / 3);
          P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
          Nr.push(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]);
          UV.push(uv[v * 2] + U, uv[v * 2 + 1]);
          S.push(src[v]);
        }
        idx.push(dup.get(v));
      } else idx.push(v);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(Nr, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  copySkin(I, geo, S);
  geo.setIndex(idx);
  if (recomputeRim) geo.computeVertexNormals(); // el canto necesita normales propias
  return geo;
}

function copySkin(I, geo, src) {
  const SI = I.SI, SW = I.SW, n = src.length;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  src.forEach((v, i) => {
    si[i * 4] = SI.getX(v); si[i * 4 + 1] = SI.getY(v); si[i * 4 + 2] = SI.getZ(v); si[i * 4 + 3] = SI.getW(v);
    sw[i * 4] = SW.getX(v); sw[i * 4 + 1] = SW.getY(v); sw[i * 4 + 2] = SW.getZ(v); sw[i * 4 + 3] = SW.getW(v);
  });
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
}

export function skinned(I, geo, mat, shadow = true) {
  const m = new THREE.SkinnedMesh(geo, mat);
  m.bind(I.body.skeleton, I.body.bindMatrix);
  m.frustumCulled = false;
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

// Radio del cuerpo por sectores a una altura dada (para faldas y cinturones).
function sectorRadii(I, y, cx, cz, sectors, dy = 0.02, groups = [0, 2]) {
  const r = new Float32Array(sectors);
  const { P } = I;
  for (let i = 0; i < I.n; i++) {
    const vy = P.getY(i);
    if (Math.abs(vy - y) > dy) continue;
    if (!groups.some((k) => w(I, i, k) > 0.5)) continue;
    const x = P.getX(i) - cx, z = P.getZ(i) - cz;
    const k = Math.floor(((Math.atan2(x, z) / (Math.PI * 2) + 0.5) * sectors)) % sectors;
    r[k] = Math.max(r[k], Math.hypot(x, z));
  }
  // Huecos (sectores sin vértices) y suavizado circular.
  const out = new Float32Array(sectors);
  for (let k = 0; k < sectors; k++) {
    let s = 0, c = 0;
    for (let d = -2; d <= 2; d++) { const v = r[(k + d + sectors) % sectors]; if (v > 0) { s += v; c++; } }
    out[k] = c ? s / c : 0;
  }
  const mx = Math.max(...out);
  for (let k = 0; k < sectors; k++) if (!out[k]) out[k] = mx * 0.8;
  return out;
}

// ---------- Vestir un cuerpo ----------
// M(nombre): posición de un hueso en el espacio de la malla (pies en y = 0).
export function dress(I, M, look, opts = {}) {
  const out = {};
  const bi = (n) => I.boneIndex.get(n);
  const pelvis = M('pelvis'), sp1 = M('spine_01'), sp2 = M('spine_02'), neck = M('neck_01');
  const L = M('thigh_l').x > 0 ? 'l' : 'r', Rs = L === 'l' ? 'r' : 'l'; // L: muslo en +x
  const thighP = M('thigh_' + L), thighN = M('thigh_' + Rs), calf = M('calf_' + L);
  const cx = 0, cz = (pelvis.z + sp2.z) / 2;
  const waist = sp1.y + (sp2.y - sp1.y) * 0.3;
  const female = !!look.female;
  const shoulderX = Math.abs(M('upperarm_l').x);
  const { P } = I;

  // Quitón: torso y mangas cortas hasta medio brazo.
  const ua = { l: M('upperarm_l'), r: M('upperarm_r') };
  const sleeve = female ? 0.09 : 0.11;
  const inSleeve = (i) => {
    if (w(I, i, 1) < 0.4) return false;
    const x = P.getX(i), s = x > 0 === ua.l.x > 0 ? ua.l : ua.r;
    return Math.hypot(x - s.x, P.getY(i) - s.y, P.getZ(i) - s.z) < sleeve && P.getY(i) > s.y - 0.12;
  };
  const neckY = neck.y;
  const neckline = (i) => {
    const y = P.getY(i), z = P.getZ(i) - cz;
    if (w(I, i, 4) > 0.2) return true;
    return z > 0.02 && y > neckY - (female ? 0.075 : 0.06) + Math.abs(P.getX(i)) * 0.4; // escote redondo delante
  };
  const tunicKeep = (i) => {
    const y = P.getY(i);
    if (y < waist - 0.06 || neckline(i)) return false;
    if (w(I, i, 2) > 0.5 || w(I, i, 3) > 0.2) return false;
    return w(I, i, 0) >= 0.5 || inSleeve(i);
  };
  const vTunic = (y) => (y - (waist - 0.06)) * 3.2 - 0.02;
  const tg = shell(I, tunicKeep, { off: 0.0055, minOff: 0.0045, maxOff: female ? 0.05 : 0.035, smooth: female ? 14 : 8, edgeSmooth: 8, center: [cx, cz], uRep: 4, v: vTunic });
  if (tg) {
    // Pliegues verticales suaves del lino.
    const p = tg.attributes.position, uv = tg.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const a = uv.getX(i) * Math.PI * 2 * 5, k = 0.0025 * Math.sin(a) * Math.max(0, (neckY - p.getY(i)) / 0.4);
      const x = p.getX(i) - cx, z = p.getZ(i) - cz, l = Math.hypot(x, z) || 1;
      p.setXYZ(i, p.getX(i) + (x / l) * k, p.getY(i), p.getZ(i) + (z / l) * k);
    }
    tg.computeVertexNormals();
    out.tunicMat = new THREE.MeshStandardMaterial({ map: clothTexture(look.cloth ?? 0x8a2a1a, false), roughness: 0.92, side: THREE.DoubleSide });
    out.tunic = skinned(I, tg, out.tunicMat);
  }

  // Coraza: tronco sin brazos, hombros incluidos. Gruesa y con canto.
  const cTop = neckY - 0.025, cBot = waist - 0.075;
  const cuirassKeep = (i) => {
    const y = P.getY(i);
    if (y < cBot || w(I, i, 4) > 0.12 || w(I, i, 1) > 0.3 || w(I, i, 2) > 0.3) return false;
    if (P.getZ(i) - cz > 0.02 && y > cTop - 0.03 + Math.abs(P.getX(i)) * 0.5) return false; // escotadura del cuello
    return w(I, i, 0) >= 0.6;
  };
  const cg = shell(I, cuirassKeep, {
    off: 0.016, minOff: 0.013, maxOff: 0.05, smooth: female ? 18 : 5, edgeSmooth: 10, thickness: 0.006,
    center: [cx, cz], uRep: 3, v: (y) => 0.04 + 0.9 * (y - cBot) / (cTop - cBot),
    // La coraza se abre un poco en la cintura (como el borde de una campana).
    offAt: (x, y) => 0.016 + Math.max(0, (waist - 0.02 - y)) * 0.25,
  });
  if (cg) out.cuirass = skinned(I, cg, new THREE.MeshStandardMaterial({ color: 0xb08040, metalness: 1, roughness: 0.35 }));

  // Falda plisada (cosida bajo el quitón): de la cintura al bajo.
  const legLen = thighP.y - calf.y;
  const hemY = look.robe ? M('foot_' + L).y + 0.03 : female ? calf.y + legLen * 0.12 : thighP.y - legLen * (opts.short ? 0.35 : 0.48);
  out.skirt = skinned(I, skirtGeometry(I, { top: waist + 0.02, hem: hemY, cx, cz, pleats: look.robe ? 26 : 22, flare: look.robe ? 0.11 : female ? 0.07 : 0.055, bones: [bi('pelvis'), bi('spine_01'), bi('thigh_' + L), bi('thigh_' + Rs)], robe: !!look.robe }),
    new THREE.MeshStandardMaterial({ map: clothTexture(look.cloth ?? 0x8a2a1a, true), roughness: 0.9, side: THREE.DoubleSide }));

  // Pteruges: dos filas de tiras de cuero que asoman bajo la coraza.
  out.pteruges = skinned(I, pterugesGeometry(I, { y: cBot + 0.015, cx, cz, len: Math.min(0.2, (waist - hemY) * 0.55), bones: [bi('pelvis'), bi('spine_01'), bi('thigh_' + L), bi('thigh_' + Rs)] }),
    new THREE.MeshStandardMaterial({ map: pteryxTexture(), alphaTest: 0.5, roughness: 0.75, side: THREE.DoubleSide }));

  // Cinturón de oro (el zóster de Hipólita).
  if (look.belt) {
    const S = 48, rr = sectorRadii(I, waist, cx, cz, S, 0.015, [0]);
    const pts = [];
    for (let k = 0; k <= S; k++) { const a = (k / S - 0.5) * Math.PI * 2, r = rr[k % S] + 0.022; pts.push(new THREE.Vector3(cx + Math.sin(a) * r, waist, cz + Math.cos(a) * r)); }
    const tg2 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, 0.014, 6, true);
    tg2.scale(1, 1.6, 1);
    tg2.translate(0, -waist * 0.6, 0);
    rigidSkin(tg2, bi('spine_01'));
    out.belt = skinned(I, tg2, new THREE.MeshStandardMaterial({ color: 0xffc35a, metalness: 1, roughness: 0.3 }));
  }

  // Sandalias (Jasón, el monosándalos, solo lleva la derecha).
  out.sandals = [];
  for (const s of ['l', 'r']) {
    if (look.barefoot || (look.oneSandal && M('foot_' + s).x > 0)) continue;
    const f = M('foot_' + s), ball = M('ball_' + s);
    const high = look.sandal === 'high' ? 0.2 : 0.11;
    const keep = (i) => {
      const x = P.getX(i);
      if ((x > 0) !== (f.x > 0) || P.getY(i) > high) return false;
      if (P.getZ(i) > ball.z + 0.035) return false; // dedos al aire
      return w(I, i, 3) > 0.3 || (w(I, i, 2) > 0.3 && P.getY(i) < high);
    };
    const geo = shell(I, keep, { off: 0.003, minOff: 0.0025, maxOff: 0.01, smooth: 2, edgeSmooth: 3, center: [f.x, (f.z + ball.z) / 2], uRep: 3, v: (y) => 1 - y / high });
    if (!geo) continue;
    out.sandals.push(skinned(I, geo, new THREE.MeshStandardMaterial({ map: strapTexture(), alphaTest: 0.5, roughness: 0.7, side: THREE.DoubleSide }), false));
    const sole = soleGeometry(I, f.x > 0, ball.z + 0.05);
    if (sole) out.sandals.push(skinned(I, sole, new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.85 })));
  }
  return out;
}

function rigidSkin(geo, bone) {
  const n = geo.attributes.position.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { si[i * 4] = bone; sw[i * 4] = 1; }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
}

// Pesos de falda: arriba sigue a la cintura; hacia el bajo, cada lado se va con su muslo.
function clothWeights(x, t, robe) {
  const a = Math.min(robe ? 0.55 : 0.75, Math.pow(Math.max(0, t), 1.3) * (robe ? 0.6 : 0.85));
  const s = 1 / (1 + Math.exp(-x / 0.035)); // 1 en +x
  const top = Math.max(0, 1 - t * 4) * 0.5;
  return [Math.max(0, 1 - a - top), top, a * s, a * (1 - s)];
}

function skirtGeometry(I, o) {
  const S = 72, rows = 16, { top, hem, cx, cz } = o;
  // Perfil del cuerpo por sectores, cada vez más ancho hacia abajo (tela que cae).
  const prof = [];
  let acc = null;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, y = top + (hem - top) * Math.pow(t, 0.85);
    const r = y > hem + 0.02 ? sectorRadii(I, y, cx, cz, S, 0.02) : acc;
    acc = acc ? acc.map((v, k) => Math.max(v, r ? r[k] : v)) : r;
    prof.push({ y, t, r: Float32Array.from(acc) });
  }
  const pos = [], uv = [], si = [], sw = [], idx = [];
  for (let j = 0; j <= rows; j++) {
    const { y, t, r } = prof[j];
    for (let k = 0; k <= S; k++) {
      const a = (k / S - 0.5) * Math.PI * 2;
      const pl = Math.sin(a * o.pleats), pleat = Math.sign(pl) * Math.pow(Math.abs(pl), 0.6) * 0.008 * Math.min(1, t * 2.5);
      const rad = r[k % S] + 0.014 + o.flare * Math.pow(t, 1.4) + pleat;
      const x = cx + Math.sin(a) * rad, z = cz + Math.cos(a) * rad;
      pos.push(x, y - (t > 0.98 ? Math.sin(a * 3) * 0.006 : 0), z);
      uv.push((k / S) * 4, (y - hem) / (top - hem)); // v: 0 en el bajo (cenefa), 1 arriba
      const W = clothWeights(x - cx, t, o.robe);
      si.push(...o.bones); sw.push(...W);
    }
  }
  for (let j = 0; j < rows; j++) for (let k = 0; k < S; k++) {
    const a = j * (S + 1) + k, b = a + S + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  fixSeamNormals(geo, S, rows);
  return geo;
}

// La primera y la última columna son el mismo sitio: misma normal.
function fixSeamNormals(geo, S, rows) {
  const n = geo.attributes.normal;
  for (let j = 0; j <= rows; j++) {
    const a = j * (S + 1), b = a + S;
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
}

function pteryxTexture() {
  return canvasTex('pteryx', 128, (g, S) => {
    g.clearRect(0, 0, S, S);
    g.fillStyle = '#5a3a1e';
    g.fillRect(6, 0, S - 12, S * 0.82);
    g.beginPath(); g.ellipse(S / 2, S * 0.82, S / 2 - 6, S * 0.12, 0, 0, Math.PI); g.fill();
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.15})`; g.fillRect(6 + Math.random() * (S - 12), Math.random() * S * 0.9, 2, 1); }
    g.strokeStyle = '#2a1a0c'; g.lineWidth = 3; g.strokeRect(10, -4, S - 20, S * 0.86);
    // Flecos al final.
    g.strokeStyle = '#7a5a34'; g.lineWidth = 1.5;
    for (let x = 14; x < S - 12; x += 8) { g.beginPath(); g.moveTo(x, S * 0.8); g.lineTo(x, S * 0.98); g.stroke(); }
  }, false);
}

function pterugesGeometry(I, o) {
  const S = 48, rr = sectorRadii(I, o.y, o.cx, o.cz, S, 0.02, [0]);
  const pos = [], uv = [], si = [], sw = [], idx = [];
  for (let layer = 0; layer < 2; layer++) {
    const n = 16, len = o.len * (layer ? 1 : 0.78), off = layer ? 0.5 : 0;
    for (let s = 0; s < n; s++) {
      const a0 = ((s + off) / n - 0.5) * Math.PI * 2, half = Math.PI / n * 0.92;
      const base = pos.length / 3;
      for (let j = 0; j <= 3; j++) {
        const t = j / 3, y = o.y - len * t;
        for (const e of [-1, 1]) {
          const a = a0 + e * half, k = Math.floor(((a / (Math.PI * 2)) + 0.5) * S + S) % S;
          const r = rr[k] + 0.03 + layer * 0.006 + t * 0.05;
          const x = o.cx + Math.sin(a) * r, z = o.cz + Math.cos(a) * r;
          pos.push(x, y, z);
          uv.push(e < 0 ? 0 : 1, 1 - t);
          si.push(...o.bones); sw.push(...clothWeights(x - o.cx, 0.25 + t * 0.6, false));
        }
      }
      for (let j = 0; j < 3; j++) { const a = base + j * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Suela: contorno convexo de la planta del pie, extruido 1,2 cm.
function soleGeometry(I, posX, zMax) {
  const { P } = I, pts = [], src = [];
  for (let i = 0; i < I.n; i++) {
    if ((P.getX(i) > 0) !== posX || P.getY(i) > 0.02 || P.getZ(i) > zMax + 0.04) continue;
    if (w(I, i, 3) < 0.3) continue;
    pts.push([P.getX(i), P.getZ(i)]); src.push(i);
  }
  if (pts.length < 6) return null;
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of [...pts].reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  const hull = [...lo.slice(0, -1), ...hi.slice(0, -1)];
  // Un poco más grande que el pie.
  const c = hull.reduce((s, p) => [s[0] + p[0] / hull.length, s[1] + p[1] / hull.length], [0, 0]);
  const shape = new THREE.Shape(hull.map(([x, z]) => new THREE.Vector2(c[0] + (x - c[0]) * 1.06, c[1] + (z - c[1]) * 1.04)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1, curveSegments: 1 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.008, 0);
  // Pesos del vértice de la planta más cercano.
  const p = geo.attributes.position, near = [];
  for (let i = 0; i < p.count; i++) {
    let best = 0, bd = 1e9;
    for (let k = 0; k < src.length; k++) { const d = (P.getX(src[k]) - p.getX(i)) ** 2 + (P.getZ(src[k]) - p.getZ(i)) ** 2; if (d < bd) { bd = d; best = src[k]; } }
    near.push(best);
  }
  copySkin(I, geo, near);
  return geo;
}
