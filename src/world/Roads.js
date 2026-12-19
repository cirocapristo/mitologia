// Red de caminos de tierra entre los altares, al estilo de Fenyx Rising.
// Cada camino se traza con A* sobre la rejilla de alturas: evita el mar, los
// acantilados y las pendientes fuertes, y prefiere reutilizar caminos ya
// trazados (así se forman cruces y troncales naturales). Después se suaviza,
// se excava en el terreno y se pinta en una máscara de alta resolución.

export const ROAD_HALF = 1.8;       // semianchura del firme (m)
const MASK_RES = 2048;              // máscara del camino: ~0.7 m por píxel

export function buildRoads(T, waypoints, avoid) {
  const S = T.N + 1, step = T.step, half = T.size / 2;
  const H = T.heights;
  const onRoad = new Uint8Array(S * S);
  const paths = [];

  // --- Grafo: árbol de expansión mínima desde el punto de inicio + algunos atajos ---
  const n = waypoints.length;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const inTree = [0];
  const edges = [];
  while (inTree.length < n) {
    let best = null;
    for (const i of inTree) for (let j = 0; j < n; j++) {
      if (inTree.includes(j)) continue;
      const d = dist(waypoints[i], waypoints[j]);
      if (!best || d < best.d) best = { i, j, d };
    }
    inTree.push(best.j);
    edges.push([best.i, best.j]);
  }
  // Atajos: une cada extremo (grado 1) con su vecino más cercano no unido.
  const deg = new Array(n).fill(0);
  for (const [a, b] of edges) { deg[a]++; deg[b]++; }
  for (let i = 0; i < n; i++) {
    if (deg[i] !== 1) continue;
    let best = -1, bd = Infinity;
    for (let j = 0; j < n; j++) {
      if (j === i || edges.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) continue;
      const d = dist(waypoints[i], waypoints[j]);
      if (d < bd && d < 520) { bd = d; best = j; }
    }
    if (best >= 0) { edges.push([i, best]); deg[i]++; deg[best]++; }
  }

  // --- A* ---
  const g = new Float32Array(S * S);
  const came = new Int32Array(S * S);
  const closed = new Uint8Array(S * S);
  const blocked = new Uint8Array(S * S);
  for (let ix = 0; ix < S; ix++) for (let iz = 0; iz < S; iz++) {
    const x = -half + ix * step, z = -half + iz * step;
    if (H[ix * S + iz] < 1.4 || avoid(x, z)) blocked[ix * S + iz] = 1;
  }
  const toCell = (p) => Math.round((p.x + half) / step) * S + Math.round((p.z + half) / step);
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  function astar(from, to) {
    g.fill(Infinity);
    closed.fill(0);
    const start = toCell(from), goal = toCell(to);
    const gx = Math.floor(goal / S), gz = goal % S;
    const heap = new Heap();
    g[start] = 0;
    came[start] = -1;
    heap.push(start, 0);
    while (heap.size) {
      const c = heap.pop();
      if (c === goal) break;
      if (closed[c]) continue;
      closed[c] = 1;
      const cx = Math.floor(c / S), cz = c % S;
      for (const [dx, dz] of DIRS) {
        const nx = cx + dx, nz = cz + dz;
        if (nx < 1 || nz < 1 || nx >= S - 1 || nz >= S - 1) continue;
        const k = nx * S + nz;
        if (closed[k] || (blocked[k] && k !== goal)) continue;
        const len = (dx && dz ? Math.SQRT2 : 1) * step;
        const slope = Math.abs(H[k] - H[c]) / len;
        if (slope > 0.55) continue;                    // demasiado empinado
        let cost = len * (1 + 30 * slope * slope);
        if (onRoad[k]) cost *= 0.35;                   // reaprovechar caminos
        const ng = g[c] + cost;
        if (ng < g[k]) {
          g[k] = ng;
          came[k] = c;
          heap.push(k, ng + Math.hypot(nx - gx, nz - gz) * step * 0.75);
        }
      }
    }
    if (!isFinite(g[goal])) return null;
    const cells = [];
    for (let c = goal; c !== -1; c = came[c]) cells.push(c);
    return cells.reverse();
  }

  for (const [a, b] of edges) {
    const cells = astar(waypoints[a], waypoints[b]);
    if (!cells) continue;
    for (const c of cells) onRoad[c] = 1;
    // Celdas -> puntos del mundo, suavizados (Chaikin) y remuestreados cada metro.
    let pts = cells.filter((_, i) => i % 2 === 0 || i === cells.length - 1)
      .map((c) => ({ x: -half + Math.floor(c / S) * step, z: -half + (c % S) * step }));
    for (let it = 0; it < 3; it++) pts = chaikin(pts);
    pts = resample(pts, 1);
    paths.push({ from: a, to: b, pts });
  }

  // --- Perfil del camino: alturas suavizadas a lo largo del recorrido ---
  for (const p of paths) {
    const raw = p.pts.map((q) => T.heightAt(q.x, q.z));
    const W = 9;
    p.pts.forEach((q, i) => {
      let s = 0, c = 0;
      for (let k = -W; k <= W; k++) {
        const v = raw[Math.min(raw.length - 1, Math.max(0, i + k))];
        s += v; c++;
      }
      q.y = s / c;
    });
  }

  // --- Excavar el terreno: aplana una franja y suaviza los taludes ---
  const best = new Float32Array(S * S).fill(Infinity);
  const target = new Float32Array(S * S);
  const R = 9;
  for (const p of paths) {
    for (let i = 0; i < p.pts.length; i += 2) {
      const q = p.pts[i];
      const x0 = Math.floor((q.x - R + half) / step), x1 = Math.ceil((q.x + R + half) / step);
      const z0 = Math.floor((q.z - R + half) / step), z1 = Math.ceil((q.z + R + half) / step);
      for (let ix = Math.max(0, x0); ix <= Math.min(S - 1, x1); ix++) {
        for (let iz = Math.max(0, z0); iz <= Math.min(S - 1, z1); iz++) {
          const d = Math.hypot(-half + ix * step - q.x, -half + iz * step - q.z);
          const k = ix * S + iz;
          if (d < best[k]) { best[k] = d; target[k] = q.y; }
        }
      }
    }
  }
  for (let k = 0; k < S * S; k++) {
    if (!isFinite(best[k])) continue;
    const w = smooth(R, ROAD_HALF + 1.5, best[k]);
    H[k] = H[k] * (1 - w) + (target[k] - 0.12) * w;
  }

  // --- Máscara de alta resolución (para el shader del suelo y la hierba) ---
  const mask = new Uint8Array(MASK_RES * MASK_RES);
  const px = T.size / MASK_RES;
  const rad = ROAD_HALF + 1.4;
  const rp = Math.ceil(rad / px);
  for (const p of paths) {
    for (const q of p.pts) {
      const cx = Math.floor((q.x + half) / px), cz = Math.floor((q.z + half) / px);
      for (let dz = -rp; dz <= rp; dz++) for (let dx = -rp; dx <= rp; dx++) {
        const x = cx + dx, z = cz + dz;
        if (x < 0 || z < 0 || x >= MASK_RES || z >= MASK_RES) continue;
        const d = Math.hypot(dx, dz) * px;
        const v = Math.round(255 * smooth(rad, ROAD_HALF - 0.4, d));
        const k = z * MASK_RES + x;
        if (v > mask[k]) mask[k] = v;
      }
    }
  }

  return {
    paths, mask, maskRes: MASK_RES, edges,
    // Valor de la máscara (0..1) en (x, z).
    at(x, z) {
      const mx = Math.floor((x + half) / px), mz = Math.floor((z + half) / px);
      if (mx < 0 || mz < 0 || mx >= MASK_RES || mz >= MASK_RES) return 0;
      return mask[mz * MASK_RES + mx] / 255;
    },
  };
}

function chaikin(pts) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    out.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 });
    out.push({ x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function resample(pts, spacing) {
  const out = [pts[0]];
  let carry = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    let t = spacing - carry;
    while (t <= len) {
      out.push({ x: a.x + (b.x - a.x) * (t / len), z: a.z + (b.z - a.z) * (t / len) });
      t += spacing;
    }
    carry = len - (t - spacing);
  }
  return out;
}

function smooth(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// Montículo binario mínimo (índices de celda con prioridad).
class Heap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  push(key, pri) {
    const k = this.k, p = this.p;
    let i = k.length;
    k.push(key); p.push(pri);
    while (i > 0) {
      const par = (i - 1) >> 1;
      if (p[par] <= pri) break;
      k[i] = k[par]; p[i] = p[par];
      i = par;
    }
    k[i] = key; p[i] = pri;
  }
  pop() {
    const k = this.k, p = this.p;
    const top = k[0];
    const lk = k.pop(), lp = p.pop();
    if (k.length) {
      let i = 0;
      const n = k.length;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && p[c + 1] < p[c]) c++;
        if (p[c] >= lp) break;
        k[i] = k[c]; p[i] = p[c];
        i = c;
      }
      k[i] = lk; p[i] = lp;
    }
    return top;
  }
}
