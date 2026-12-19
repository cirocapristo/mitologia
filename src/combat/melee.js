// Barrido cuerpo a cuerpo: daña a los actores dentro de un sector circular.
// Más barato y predecible que colliders de arma para un juego de acción.
export function meleeSweep(game, attacker, { range, arcDeg, damage, knockback = 6, height = 2.5, filter, extra = {} }) {
  const p = attacker.pos;
  const fx = Math.sin(attacker.yaw), fz = Math.cos(attacker.yaw);
  const cosHalf = Math.cos((arcDeg * Math.PI) / 360);
  let hits = 0;
  for (const a of game.actors) {
    if (a === attacker || a.dead) continue;
    if (filter ? !filter(a) : a.team === attacker.team) continue;
    const q = a.pos;
    const dx = q.x - p.x, dz = q.z - p.z, dy = q.y - p.y;
    const reach = range + (a.radius ?? 0.4);
    const d = Math.hypot(dx, dz);
    if (d > reach || Math.abs(dy) > height + (a.height ?? 1.8) / 2) continue;
    if (d > 0.3 && (dx * fx + dz * fz) / d < cosHalf) continue;
    const dir = d > 0.01 ? { x: dx / d, z: dz / d } : { x: fx, z: fz };
    if (a.takeDamage({ amount: damage, from: attacker, dir, knockback, kind: 'melee', ...extra })) hits++;
  }
  return hits;
}

// Actor más cercano que cumple el filtro dentro de un radio (y opcionalmente de un cono).
export function nearestActor(game, from, radius, filter, { yaw, arcDeg } = {}) {
  const p = from.pos;
  let best = null, bestD = radius;
  const cosHalf = arcDeg ? Math.cos((arcDeg * Math.PI) / 360) : -2;
  for (const a of game.actors) {
    if (a === from || a.dead || !filter(a)) continue;
    const q = a.pos;
    const dx = q.x - p.x, dz = q.z - p.z;
    const d = Math.hypot(dx, dz, q.y - p.y);
    if (d >= bestD) continue;
    if (yaw !== undefined && d > 0.3 && (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / Math.hypot(dx, dz) < cosHalf) continue;
    best = a;
    bestD = d;
  }
  return best;
}
