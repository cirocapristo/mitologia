import * as THREE from 'three';
import { REALM, IS_GREEK } from '../realms/realm.js';
import { RAPIER } from '../physics/Physics.js';
import { Assets, boulderLow } from './assets.js';
import { rng } from './noise.js';
import { K, regionAt } from './regions.js';
import { ItemDrop } from '../combat/ItemDrop.js';

// Física del paisaje:
// · Piedras sueltas (cuerpos dinámicos): se empujan andando, salen volando de
//   un golpe o una flecha y ruedan cuesta abajo. Si van rápido, aplastan.
// · Árboles: se sacuden al golpearlos y se talan (el hacha doble en 3 golpes,
//   la espada en 7). Caen con física y aplastan lo que pillan debajo.
// Solo hay cuerpos dinámicos cerca del héroe; lejos, la piedra «se duerme»
// y se guarda su posición.

const ACTIVE_R = 70, SLEEP_R = 100, MAX_FALLEN = 10, FAR_R = 340;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

export class Nature {
  constructor(game) {
    this.game = game;
    this.world = game.physics.world;
    this.stones = [];
    this.shaking = [];
    this.fallen = [];
    const rand = rng(5150);
    const P = game.props, model = Assets.models.boulder;
    this.stoneGeo = model.geometry;
    this.stoneMat = model.material;
    this.hullPts = model.geometry.attributes.position.array;
    // Piedras sueltas por toda la isla, más en laderas.
    for (let i = 0; i < Math.round(900 * K * K); i++) {
      const p = P.findSpot(rand, 0.6, 3, 3);
      if (!p || !P.isClear(p.x, p.z, 2)) continue;
      const s = 0.45 + Math.pow(rand(), 2) * 1.4;
      this.stones.push({ x: p.x, y: p.y + 0.05, z: p.z, s, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand() * 6.28, 0)), body: null, mesh: null, hitT: 0 });
    }
    // Una sola malla instanciada para las piedras dormidas (lejanas).
    this.far = new THREE.InstancedMesh(this.stoneGeo, this.stoneMat, this.stones.length);
    this.far.castShadow = this.far.receiveShadow = true;
    this.far.frustumCulled = false;
    game.renderer.scene.add(this.far);
    // Las dormidas están a más de 70 m: basta la roca simplificada.
    boulderLow().then((low) => { if (low) this.far.geometry = low; });
    this.tick = 0;
    this.farT = 0;
  }

  // La malla de piedras dormidas solo lleva las cercanas (de lejos las tapa la
  // niebla): se recompone cada poco, no a cada piedra que despierta.
  writeFar(st, i, hide = false) {
    st.farHidden = hide;
    this.farT = 0;
  }

  rebuildFar(pp) {
    let n = 0;
    for (const st of this.stones) {
      if (st.farHidden || Math.abs(st.x - pp.x) > FAR_R || Math.abs(st.z - pp.z) > FAR_R) continue;
      this.far.setMatrixAt(n++, _m.compose(_v.set(st.x, st.y, st.z), st.q, _s.setScalar(st.s)));
    }
    this.far.count = n;
    this.far.instanceMatrix.needsUpdate = true;
  }

  // ---------- Piedras ----------
  wake(st, i) {
    const pts = new Float32Array(this.hullPts.length);
    for (let k = 0; k < pts.length; k++) pts[k] = this.hullPts[k] * st.s;
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(st.x, st.y, st.z).setRotation(st.q)
      .setLinearDamping(0.15).setAngularDamping(0.6).setCanSleep(true).setSleeping(true));
    const desc = (RAPIER.ColliderDesc.convexHull(pts) ?? RAPIER.ColliderDesc.ball(st.s * 0.3)).setDensity(2.4).setFriction(0.9).setRestitution(0.1);
    const col = this.world.createCollider(desc, body);
    this.game.physics.register(col, st, 'stone');
    st.takeDamage = (hit) => { this.push(st, hit.dir ?? { x: 0, z: 0 }, (hit.amount ?? 10) * 0.6); return false; };
    st.body = body;
    st.collider = col;
    st.mesh = new THREE.Mesh(this.stoneGeo, this.stoneMat);
    st.mesh.castShadow = st.mesh.receiveShadow = true;
    st.mesh.scale.setScalar(st.s);
    this.game.renderer.scene.add(st.mesh);
    this.writeFar(st, i, true);
  }

  sleep(st, i) {
    const t = st.body.translation(), r = st.body.rotation();
    st.x = t.x; st.y = t.y; st.z = t.z; st.q.set(r.x, r.y, r.z, r.w);
    this.game.physics.owners.delete(st.collider.handle);
    this.world.removeRigidBody(st.body);
    st.body = st.collider = null;
    st.mesh.removeFromParent();
    st.mesh = null;
    this.writeFar(st, i);
  }

  push(st, dir, strength) {
    if (!st.body) return;
    const m = st.body.mass();
    st.body.wakeUp();
    st.body.applyImpulse({ x: dir.x * strength * m * 0.25, y: strength * m * 0.08, z: dir.z * strength * m * 0.25 }, true);
    st.body.applyTorqueImpulse({ x: dir.z * strength * m * 0.05, y: 0, z: -dir.x * strength * m * 0.05 }, true);
  }

  // ---------- Golpes del héroe (los llama Player al blandir el arma) ----------
  swing(attacker, range, arcDeg, weapon, power) {
    const p = attacker.pos, fx = Math.sin(attacker.yaw), fz = Math.cos(attacker.yaw);
    const cosHalf = Math.cos((arcDeg * Math.PI) / 360);
    const inArc = (x, z, extra) => {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      return d < range + extra && (d < 0.4 || (dx * fx + dz * fz) / d > cosHalf) ? { x: dx / (d || 1), z: dz / (d || 1) } : null;
    };
    for (const st of this.stones) {
      if (!st.body) continue;
      const t = st.body.translation(), dir = inArc(t.x, t.z, st.s * 0.6);
      if (dir && Math.abs(t.y - p.y) < 2) this.push(st, dir, power);
    }
    // Árboles: sacudida y tala.
    const trees = this.game.props.treesNear(p.x, p.z, range + 1.2);
    let hitTree = false;
    if (weapon === 'shovel' && !trees.some((t) => inArc(t.x, t.z, 0.8 * t.s))) return this.dig(attacker) !== false;
    for (const t of trees) {
      if (t.kind === 'rock') {
        if (hitTree || !inArc(t.x, t.z, 0.8 * t.s)) continue;
        hitTree = true;
        // Con el pico se rompe; la clava también, pero a lo bruto (más golpes).
        // A puñetazos también, pero muy despacio (y sin mármol).
        if (weapon === 'pick' || weapon === 'club' || weapon === 'fist') this.mine(t, attacker, weapon === 'club' ? 0.7 : weapon === 'fist' ? 0.18 : 1);
        else this.chip(t, attacker);
        continue;
      }
      if (!t.collider || hitTree) continue;
      if (!inArc(t.x, t.z, 0.6 * t.s)) continue;
      hitTree = true;
      const ht = weapon === 'hatchet' ? attacker.toolTier('hatchet') : 0;
      t.hp = (t.hp ?? (ht === 2 ? 2 : weapon === 'axe' || ht === 1 ? 3 : weapon === 'club' ? 5 : weapon === 'fist' ? 12 : 7)) - 1;
      this.shake(t);
      this.game.effects.sparks(new THREE.Vector3(t.x, p.y + 0.6, t.z), 0xb08050, 8);
      if (t.hp <= 0) this.fell(t, { x: t.x - p.x, z: t.z - p.z });
    }
    return hitTree;
  }

  // Golpear una roca sin pico: saltan esquirlas (piedra y, a veces, pedernal),
  // como al tallar sílex a mano. La roca no se rompe.
  chip(r, who) {
    const g = this.game, p = who.pos;
    const hit = new THREE.Vector3(r.x - Math.sin(who.yaw) * 0.6 * r.s, p.y + 0.5, r.z - Math.cos(who.yaw) * 0.6 * r.s);
    g.effects.sparks(hit, 0xfff0c0, 10);
    g.effects.dust?.(hit, 0xa8a296, 3, 0.6);
    g.ambience?.blip?.('stepStone', 1.6);
    r.chips = (r.chips ?? 0) + 1;
    if (r.chips <= 6) {
      if (Math.random() < 0.5) this.drop('piedra', hit);
      if (Math.random() < 0.4) this.drop('pedernal', hit);
    }
    if (!g.flags.chipHint) {
      g.flags.chipHint = true;
      g.hud.toast('Esquirlas', 'Con armas de filo la roca no se rompe, pero suelta piedras y pedernal. A puñetazos sí se rompe, aunque muy despacio; con un pico (3 de pedernal y 2 palos en el taller, T) va mucho más rápido.', 8);
    }
  }

  // ---------- Pala: arcilla del suelo (sin agujeros: el terreno no cambia) ----------
  dig(who) {
    const g = this.game, fx = Math.sin(who.yaw), fz = Math.cos(who.yaw);
    const x = who.pos.x + fx * 1.4, z = who.pos.z + fz * 1.4, T = g.terrain, y = T.heightAt(x, z);
    const p = new THREE.Vector3(x, y + 0.1, z);
    if (y < 0.2 || T.normalAt(x, z).y < 0.75) { g.effects.sparks(p, 0xd0c8b0, 5); return false; } // agua o roca
    g.effects.dust(p, 0x8a6a48, 6, 0.8);
    const tier = who.toolTier('shovel');
    this.drop('arcilla', p, tier === 2 ? 2 : 1);
    if (Math.random() < 0.08) this.drop('pedernal', p);
    if (Math.random() < 0.05) this.drop('piedra', p);
    if (!g.flags.clay) {
      g.flags.clay = true;
      g.hud.toast('Barro de Prometeo', 'Con arcilla y agua modeló Prometeo a los primeros hombres, y Atenea les sopló el alma. Tú harás tejas (4 de arcilla en cuadrado, en el taller).', 6);
    }
  }

  // ---------- Picar rocas ----------
  drop(item, pos, n = 1) {
    for (let i = 0; i < n; i++) this.game.pickups.push(new ItemDrop(this.game, item, pos));
  }

  mine(r, who, k = 1) {
    const g = this.game, tier = k < 1 ? 1 : who.pickTier ?? 0; // k < 1: a golpe de clava
    const top = new THREE.Vector3(r.x, r.y + r.s * 1.2, r.z);
    g.effects.sparks(top, 0xffe0a0, 10);
    g.effects.dust?.(top, 0x9a948a, 4, 0.6);
    if (!tier) {
      this.chip(r, who);
      return;
    }
    // Cada golpe arranca un poco: la roca encoge.
    r.hp ??= Math.max(2, Math.round((2 + r.s * 3) / (tier === 2 ? 1.8 : 1)));
    r.hp -= k;
    r.s0 ??= r.s;
    const m = r.meshes[0], M = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
    m.getMatrixAt(r.idx, M);
    M.decompose(pos, q, sc);
    if (Math.random() < 0.35 * Math.min(1, k * 1.5)) this.drop('piedra', top); // a puñetazos sueltan menos
    if (r.hp > 0) {
      sc.multiplyScalar(Math.pow(0.9, k)); // encoge según la fuerza del golpe
      m.setMatrixAt(r.idx, M.compose(pos, q, sc));
      m.instanceMatrix.needsUpdate = true;
      return;
    }
    // Rota: polvo, cascotes y lo que llevaba dentro.
    m.setMatrixAt(r.idx, M.makeScale(0, 0, 0));
    m.instanceMatrix.needsUpdate = true;
    r.felled = true;
    if (r.collider) { g.physics.owners.delete(r.collider.handle); this.world.removeRigidBody(r.collider.parent()); r.collider = null; }
    g.effects.dust?.(top, 0xa8a296, 14, 1.4 * r.s0);
    g.cameraRig.shake(0.15);
    const rid = regionAt(r.x, r.z).region.id;
    this.drop('piedra', top, Math.round(2 + r.s0 * 2.5));
    if (Math.random() < 0.45) this.drop('pedernal', top, 1 + (Math.random() < 0.3 ? 1 : 0));
    const high = r.y > 22 || rid === 'hephaestus';
    if (!IS_GREEK) {
      // Roma y el Norte: hierro, sobre todo (y algo de cobre y estaño para las herramientas).
      if (rid === 'hephaestus') { this.drop('obsidiana', top, 1 + Math.round(Math.random())); this.drop(REALM.volcanoDrop[0], top, REALM.volcanoDrop[1]); }
      for (const [item, lo, hi] of REALM.ores) if (Math.random() < (high ? hi : lo)) this.drop(item, top, 1 + (Math.random() < 0.3 ? 1 : 0));
      if (!g.flags.firstOre) { g.flags.firstOre = true; g.hud.toast(...REALM.oreToast, 6); }
    } else {
      if (rid === 'hephaestus') { this.drop('obsidiana', top, 1 + Math.round(Math.random() * 2)); if (Math.random() < 0.6) this.drop('bronce', top); }
      else if (Math.random() < 0.08) this.drop('bronce', top);
      // Menas: cobre (más en montaña y en la tierra de Hefesto) y estaño, más raro.
      if (Math.random() < (high ? 0.6 : 0.35)) this.drop('cobre', top, 1 + (Math.random() < 0.4 ? 1 : 0));
      if (Math.random() < (high ? 0.3 : 0.15)) this.drop('estano', top);
      if (!g.flags.firstOre && g.inventory.count('cobre') === 0) {
        g.flags.firstOre = true;
        g.hud.toast('Cobre y estaño', 'Las rocas guardan menas. Tres de cobre y uno de estaño hacen bronce en el taller (T).', 6);
      }
    }
    if (tier === 2 && (Math.random() < 0.4 || ['athena', 'zeus', 'apollo', 'hera'].includes(rid))) this.drop('marmol', top, 1 + Math.round(Math.random()));
    if (!g.flags.firstRock) {
      g.flags.firstRock = true;
      g.hud.toast('Piedra a piedra', IS_GREEK ? 'Sísifo empujaba la misma roca cuesta arriba por toda la eternidad. Tú al menos te la llevas.' : 'Piedra a piedra se hizo Roma. Bueno, y se hizo en más de un día.', 5);
    }
  }

  // ---------- Piedras sueltas: se cogen con E ----------
  nearestStone(p) {
    let best = null, bd = 1e9;
    for (const st of this.stones) {
      if (!st.body || st.s > 1.0) continue;
      const t = st.body.translation(), d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d < 1.1 + st.s * 0.6 && Math.abs(t.y - p.y) < 1.6 && d < bd) { bd = d; best = st; }
    }
    return best;
  }

  takeStone(st) {
    const g = this.game, t = st.body.translation();
    st.taken = true;
    g.physics.owners.delete(st.collider.handle);
    this.world.removeRigidBody(st.body);
    st.body = st.collider = null;
    st.mesh.removeFromParent();
    st.mesh = null;
    st.farHidden = true;
    g.effects.dust?.(new THREE.Vector3(t.x, t.y, t.z), 0x9a8a70, 5, 0.5);
    g.inventory.add('piedra', st.s < 0.65 ? 1 : 2);
    if (Math.random() < 0.35) g.inventory.add('pedernal', 1);
  }

  // Árbol caído y quieto: se parte en troncos (y fibra, y resina si es pino).
  splitFallen(f) {
    const g = this.game, tr = f.body.translation(), r = f.body.rotation();
    _q.set(r.x, r.y, r.z, r.w);
    const n = Math.max(2, Math.min(7, Math.round(f.H / 2.2)));
    for (let i = 0; i < n; i++) {
      _v.set(0, f.H * (0.15 + 0.6 * (i / n)), 0).applyQuaternion(_q);
      const p = new THREE.Vector3(tr.x + _v.x, tr.y + _v.y + 0.3, tr.z + _v.z);
      this.drop('madera', p);
      if (i % 2 === 0) g.effects.dust?.(p, 0x8a7a5a, 5, 1.2);
    }
    const mid = new THREE.Vector3(tr.x, tr.y + 0.5, tr.z);
    this.drop('fibra', mid, 1 + Math.round(Math.random() * 2));
    if (/pine|cypress/.test(f.tree.kind)) this.drop('resina', mid, 1 + Math.round(Math.random()));
    g.effects.sparks(mid, 0xc8a070, 12);
    this.removeFallen(f);
    this.fallen.splice(this.fallen.indexOf(f), 1);
  }

  shake(t) {
    if (!t.base) {
      t.base = [];
      for (const m of t.meshes) { const b = new THREE.Matrix4(); m.getMatrixAt(t.idx, b); t.base.push(b); }
    }
    const s = this.shaking.find((x) => x.t === t);
    if (s) s.time = 0; else this.shaking.push({ t, time: 0 });
  }

  fell(t, away) {
    const g = this.game;
    t.felled = true;
    this.shaking = this.shaking.filter((x) => x.t !== t);
    // Fuera la instancia y el collider fijo.
    for (const m of t.meshes) { m.setMatrixAt(t.idx, _m.makeScale(0, 0, 0)); m.instanceMatrix.needsUpdate = true; }
    if (t.collider) { g.physics.owners.delete(t.collider.handle); this.world.removeRigidBody(t.collider.parent()); t.collider = null; }
    // Árbol suelto con cuerpo dinámico: tronco (cápsula) + copa (bola).
    const spec = g.props.species[t.kind];
    const group = new THREE.Group();
    let H = 0;
    for (const { geo, mat } of spec.parts) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      geo.computeBoundingBox();
      H = Math.max(H, geo.boundingBox.max.y);
    }
    const base = t.base?.[0] ?? (() => { const b = new THREE.Matrix4(); t.meshes[0].getMatrixAt(t.idx, b); return b; })();
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    base.decompose(pos, quat, scl);
    group.scale.copy(scl);
    H *= scl.y;
    g.renderer.scene.add(group);
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y + 0.05, pos.z).setRotation(quat).setAngularDamping(0.4).setLinearDamping(0.2));
    const r = 0.25 * scl.x;
    this.world.createCollider(RAPIER.ColliderDesc.capsule(H * 0.35, r).setTranslation(0, H * 0.4, 0).setDensity(0.8).setFriction(0.9), body);
    this.world.createCollider(RAPIER.ColliderDesc.ball(Math.min(1.6, H * 0.18)).setTranslation(0, H * 0.78, 0).setDensity(0.15).setFriction(1.2), body);
    // Empujón en la copa, alejándose del leñador.
    const l = Math.hypot(away.x, away.z) || 1, dx = away.x / l, dz = away.z / l, m = body.mass();
    body.applyImpulseAtPoint({ x: dx * m * 2.2, y: 0, z: dz * m * 2.2 }, { x: pos.x, y: pos.y + H * 0.8, z: pos.z }, true);
    const f = { tree: t, group, body, H, t: 0, crushed: new Set([g.player]) }; // al leñador no lo aplasta su árbol
    this.fallen.push(f);
    if (this.fallen.length > MAX_FALLEN) this.removeFallen(this.fallen.shift());
    g.cameraRig.shake(0.25);
    if (!g.flags.timber) {
      g.flags.timber = true;
      g.hud.toast('¡Árbol va!', 'Erisictón taló el bosque sagrado de Deméter y lo condenaron a un hambre infinita. Este no era sagrado. Seguramente.', 6);
    }
  }

  removeFallen(f) {
    f.group.removeFromParent();
    this.world.removeRigidBody(f.body);
  }

  // Daño por aplastamiento a quien esté cerca de un punto.
  crush(x, y, z, r, dmg, seen, dir) {
    const g = this.game;
    for (const a of [g.player, ...g.actors]) {
      if (!a || a.dead || seen.has(a)) continue;
      const q = a.pos;
      if (Math.hypot(q.x - x, q.z - z) < r + (a.radius ?? 0.4) && Math.abs(q.y - y) < r + 1.2) {
        seen.add(a);
        a.takeDamage({ amount: dmg, from: a === g.player ? null : g.player, dir, knockback: 10, kind: 'crush' });
        g.effects.sparks(new THREE.Vector3(q.x, q.y, q.z), 0xc8b090, 10);
      }
    }
  }

  update(dt) {
    const g = this.game, pp = g.player.pos;
    if ((this.farT -= dt) <= 0) { this.farT = 1; this.rebuildFar(pp); }
    // Despertar / dormir piedras según la distancia (repartido entre pasos).
    this.tick = (this.tick + 1) % 8;
    for (let i = this.tick; i < this.stones.length; i += 8) {
      const st = this.stones[i];
      const x = st.body ? st.body.translation().x : st.x, z = st.body ? st.body.translation().z : st.z;
      const d = Math.hypot(x - pp.x, z - pp.z);
      if (st.taken) continue;
      if (!st.body && d < ACTIVE_R) this.wake(st, i);
      else if (st.body && d > SLEEP_R && st.body.isSleeping()) this.sleep(st, i);
    }
    // Piedras rodando: aplastan si van rápidas. Si caen al mar, se hunden y vuelven a su sitio más tarde.
    for (const st of this.stones) {
      if (!st.body || st.body.isSleeping()) continue;
      const v = st.body.linvel(), sp = Math.hypot(v.x, v.y, v.z), t = st.body.translation();
      st.hitT -= dt;
      if (sp > 6 && st.s > 0.6 && st.hitT <= 0) {
        st.seen ??= new Set();
        this.crush(t.x, t.y, t.z, st.s * 0.55, Math.round(sp * st.s * 3), st.seen, { x: v.x / sp, z: v.z / sp });
      } else if (sp < 2) st.seen = null;
      if (t.y < -6) { st.body.setTranslation({ x: st.x, y: st.y + 0.3, z: st.z }, true); st.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }
    }
    // Árboles caídos: aplastan mientras caen; se quitan si te alejas mucho.
    for (const f of [...this.fallen]) {
      f.t += dt;
      const w = f.body.angvel(), spin = Math.hypot(w.x, w.y, w.z);
      if (spin > 0.8 && f.t < 4) {
        const r = f.body.rotation(), tr = f.body.translation();
        _q.set(r.x, r.y, r.z, r.w);
        for (const k of [0.5, 0.8]) {
          _v.set(0, f.H * k, 0).applyQuaternion(_q);
          this.crush(tr.x + _v.x, tr.y + _v.y, tr.z + _v.z, 1.2, 45, f.crushed, { x: _v.x, z: _v.z });
        }
      }
      const tr = f.body.translation(), lv = f.body.linvel();
      if (Math.hypot(tr.x - pp.x, tr.z - pp.z) > 250) { this.removeFallen(f); this.fallen.splice(this.fallen.indexOf(f), 1); continue; }
      // Ya en el suelo y quieto (o pasado un rato): troncos.
      if ((f.t > 1.6 && spin < 0.25 && Math.hypot(lv.x, lv.y, lv.z) < 0.4) || f.t > 6) this.splitFallen(f);
    }
  }

  // Por frame: mallas de piedras y árboles caídos siguen a sus cuerpos; sacudidas.
  sync() {
    for (const st of this.stones) {
      if (!st.body) continue;
      const t = st.body.translation(), r = st.body.rotation();
      st.mesh.position.set(t.x, t.y, t.z);
      st.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
    for (const f of this.fallen) {
      const t = f.body.translation(), r = f.body.rotation();
      f.group.position.set(t.x, t.y, t.z);
      f.group.quaternion.set(r.x, r.y, r.z, r.w);
    }
    const dt = 1 / 60;
    for (const s of [...this.shaking]) {
      s.time += dt;
      const t = s.t, k = Math.max(0, 1 - s.time / 0.9);
      const ang = Math.sin(s.time * 28) * 0.05 * k;
      _q.setFromAxisAngle(_v.set(1, 0, 0.6).normalize(), ang);
      const rot = new THREE.Matrix4().makeRotationFromQuaternion(_q);
      t.meshes.forEach((m, i) => {
        const b = t.base[i];
        const pos = new THREE.Vector3().setFromMatrixPosition(b);
        _m.makeTranslation(pos.x, pos.y, pos.z).multiply(rot).multiply(new THREE.Matrix4().makeTranslation(-pos.x, -pos.y, -pos.z)).multiply(b);
        m.setMatrixAt(t.idx, _m);
        m.instanceMatrix.needsUpdate = true;
      });
      if (k <= 0) this.shaking.splice(this.shaking.indexOf(s), 1);
    }
  }
}
