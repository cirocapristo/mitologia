import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAPIER } from '../physics/Physics.js';
import { Assets } from './assets.js';
import { rng } from './noise.js';
import { REALM } from '../realms/realm.js';

// Decoración del mundo: aldeas (casas encaladas con tejas, patios, tinajas,
// huertos, pozos, almiares) y la ambientación de cada campamento de monstruos
// (tiendas, hogueras, empalizadas, huesos, armas clavadas…).
// Todo se agrupa en una malla por material y lugar: pocas llamadas de dibujo.

const MAT = {};
export function mats() {
  if (MAT.plaster) return MAT;
  const A = Assets.materials, T = Assets.textures;
  const tex = (t, rx, ry) => { const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; };
  // Casas de cada mundo: encaladas (Grecia), de ladrillo y teja (Roma) o de
  // madera con tejado de turba (el Norte).
  const H = REALM.houses ?? {};
  MAT.plaster = new THREE.MeshStandardMaterial({ color: H.plaster ?? 0xe6ddcc, roughness: 0.95, normalMap: tex(H.wall === 'wood' ? T.wood.normalMap : T.rock.normalMap, H.wall === 'wood' ? 1 : 0.5, H.wall === 'wood' ? 3 : 0.5), normalScale: new THREE.Vector2(H.wall === 'wood' ? 0.9 : 0.25, H.wall === 'wood' ? 0.9 : 0.25) });
  MAT.roof = new THREE.MeshStandardMaterial({ color: H.roof ?? 0xa85a38, roughness: H.wall === 'wood' ? 1 : 0.8, normalMap: tex(H.wall === 'wood' ? T.grass.normalMap : T.wood.normalMap, 1, 4), normalScale: new THREE.Vector2(0.8, 0.8) });
  MAT.wood = A.wood;
  MAT.dark = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.9 });
  MAT.stone = A.rock;
  MAT.clay = new THREE.MeshStandardMaterial({ color: 0xa8603a, roughness: 0.85 });
  MAT.straw = new THREE.MeshStandardMaterial({ color: 0xc8a858, roughness: 1 });
  MAT.leaf = new THREE.MeshStandardMaterial({ color: 0x4a6a2a, roughness: 1 });
  MAT.cloth = new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 1, side: THREE.DoubleSide });
  MAT.hide = new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 1, side: THREE.DoubleSide });
  MAT.bone = new THREE.MeshStandardMaterial({ color: 0xe0d8c0, roughness: 0.7 });
  MAT.bronze = A.bronze;
  MAT.ash = new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 1 });
  MAT.fire = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
  MAT.banner = new THREE.MeshStandardMaterial({ color: 0x7a1a14, roughness: 1, side: THREE.DoubleSide });
  return MAT;
}

// Acumula geometrías por material y las fusiona al final.
export class Batch {
  constructor() { this.by = new Map(); }
  add(geo, mat, x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone());
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz)));
    if (!this.by.has(mat)) this.by.set(mat, []);
    this.by.get(mat).push(g);
  }
  // [{ geo, mat }] fusionadas, para instanciar.
  parts() {
    return [...this.by].map(([mat, list]) => ({ geo: mergeGeometries(list), mat }));
  }

  build(shadow = true) {
    const group = new THREE.Group();
    for (const [mat, list] of this.by) {
      const m = new THREE.Mesh(mergeGeometries(list), mat);
      m.castShadow = shadow && mat !== MAT.fire;
      m.receiveShadow = mat !== MAT.fire;
      group.add(m);
    }
    return group;
  }
}

// Geometrías base (se reutilizan; Batch.add las clona).
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  cone: new THREE.ConeGeometry(0.5, 1, 10),
  sph: new THREE.SphereGeometry(0.5, 10, 8),
  tent: new THREE.ConeGeometry(1, 1, 4, 1, true),
  amph: new THREE.LatheGeometry([[0.02, 0], [0.16, 0.06], [0.24, 0.3], [0.22, 0.55], [0.1, 0.72], [0.08, 0.86], [0.11, 0.9]].map(([x, y]) => new THREE.Vector2(x, y)), 12),
  roof: (() => { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 0.42); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); return g; })(),
};

export class Decor {
  constructor(game) {
    this.game = game;
    this.fires = [];
    mats();
    const rand = rng(911);
    for (const v of game.props.villages) this.village(v, rand);
    for (const c of game.encounters.camps) this.camp(c, rand);
  }

  ground(x, z) { return this.game.terrain.heightAt(x, z); }

  place(batch, x, z, colliders = []) {
    const group = batch.build();
    this.game.props.root.add(group);
    this.game.props.cells.push({ group, x, z });
    for (const [desc, pos, rot] of colliders) this.game.props.fixedCollider(desc, pos, rot);
  }

  // ---------- Aldeas ----------
  village(v, rand) {
    const b = new Batch(), cols = [];
    const n = 3 + Math.floor(rand() * 4), base = rand() * Math.PI * 2;
    const houses = [];
    for (let i = 0; i < n; i++) {
      const a = base + (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.4, r = 9 + rand() * 7;
      const x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r;
      const yaw = Math.atan2(v.x - x, v.z - z); // la puerta mira a la plaza
      houses.push({ x, z, yaw });
      this.house(b, cols, x, z, yaw, rand);
    }
    // Plaza: pozo, tinajas, almiar, huerto, cercas.
    const wy = this.ground(v.x, v.z);
    b.add(G.cyl, MAT.stone, v.x, wy + 0.35, v.z, 0, 0, 0, 1.6, 0.8, 1.6);
    b.add(G.cyl, MAT.dark, v.x, wy + 0.76, v.z, 0, 0, 0, 1.2, 0.04, 1.2);
    for (const s of [-1, 1]) b.add(G.box, MAT.wood, v.x + s * 0.75, wy + 1.2, v.z, 0, 0, 0, 0.1, 1.3, 0.1);
    b.add(G.box, MAT.wood, v.x, wy + 1.85, v.z, 0, 0, 0, 1.7, 0.1, 0.1);
    cols.push([RAPIER.ColliderDesc.cylinder(0.4, 0.85), { x: v.x, y: wy + 0.4, z: v.z }]);
    for (let i = 0; i < 6 + Math.floor(rand() * 6); i++) {
      const h = houses[Math.floor(rand() * houses.length)];
      const x = h.x + Math.sin(h.yaw) * 3.2 + (rand() - 0.5) * 3, z = h.z + Math.cos(h.yaw) * 3.2 + (rand() - 0.5) * 3;
      const s = 0.8 + rand() * 0.7;
      b.add(G.amph, MAT.clay, x, this.ground(x, z) - 0.05, z, rand() * 6, rand() < 0.15 ? 1.4 : 0, 0, s, s, s);
    }
    // Almiar y huerto fuera del corro de casas.
    const fa = base + Math.PI / n, fx = v.x + Math.cos(fa) * (v.r + 4), fz = v.z + Math.sin(fa) * (v.r + 4);
    const hy = this.ground(fx, fz);
    b.add(G.sph, MAT.straw, fx, hy + 0.6, fz, 0, 0, 0, 2.6, 2.2, 2.6);
    b.add(G.cone, MAT.straw, fx, hy + 1.9, fz, 0, 0, 0, 2.2, 1.2, 2.2);
    const ga = fa + 0.9, gx = v.x + Math.cos(ga) * (v.r + 5), gz = v.z + Math.sin(ga) * (v.r + 5), gyaw = rand() * 3;
    for (let row = -3; row <= 3; row++) {
      for (let k = -4; k <= 4; k++) {
        const lx = row * 0.9, lz = k * 0.7;
        const x = gx + Math.cos(gyaw) * lx + Math.sin(gyaw) * lz, z = gz - Math.sin(gyaw) * lx + Math.cos(gyaw) * lz;
        const y = this.ground(x, z);
        if (k === -4) b.add(G.box, MAT.dark, x, y + 0.02, z + 0, gyaw, 0, 0, 0.5, 0.12, 6.2); // surco
        b.add(G.sph, MAT.leaf, x, y + 0.18, z, 0, 0, 0, 0.42, 0.32, 0.42);
      }
    }
    // Cerca de estacas alrededor del huerto.
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2, x = gx + Math.cos(a) * 5.2, z = gz + Math.sin(a) * 4.4;
      b.add(G.box, MAT.wood, x, this.ground(x, z) + 0.45, z, a, 0, (rand() - 0.5) * 0.1, 0.08, 0.9, 0.08);
    }
    this.place(b, v.x, v.z, cols);
  }

  house(b, cols, x, z, yaw, rand) {
    const long = REALM.houses?.long; // casa larga vikinga: estrecha, larga y baja
    const w = (4 + rand() * 2.2) * (long ? 2.1 : 1), d = 3.6 + rand() * 1.6, h = (2.5 + rand() * 0.7) * (long ? 0.75 : 1);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const at = (lx, lz) => [x + c * lx + s * lz, z - s * lx + c * lz];
    // Base a la altura de la esquina más baja; zócalo de piedra que entra en el suelo.
    let y0 = Infinity;
    for (const [lx, lz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) y0 = Math.min(y0, this.ground(...at(lx, lz)));
    const yMax = Math.max(...[[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].map(([lx, lz]) => this.ground(...at(lx, lz))));
    const plinth = yMax - y0 + 0.4;
    b.add(G.box, MAT.stone, x, y0 - 0.6 + (plinth + 0.6) / 2, z, yaw, 0, 0, w + 0.2, plinth + 0.6, d + 0.2);
    const fy = y0 + plinth - 0.2;
    b.add(G.box, MAT.plaster, x, fy + h / 2, z, yaw, 0, 0, w, h, d);
    // Tejado a dos aguas con alero.
    b.add(G.roof, MAT.roof, x, fy + h, z, yaw + Math.PI / 2, 0, 0, d + 0.7, w * 0.9, w + 0.5);
    b.add(G.box, MAT.wood, x, fy + h + 0.02, z, yaw, 0, 0, w + 0.5, 0.08, d + 0.7);
    // Puerta, ventanucos y viga del dintel.
    const [dx, dz] = at(rand() < 0.5 ? 0 : -w * 0.2, d / 2 + 0.01);
    b.add(G.box, MAT.dark, dx, fy + 0.95, dz, yaw, 0, 0, 0.9, 1.9, 0.06);
    (this.windows ??= []).push({ x: dx + Math.sin(yaw) * 0.04, y: fy + 0.95, z: dz + Math.cos(yaw) * 0.04, yaw, w: 0.86, h: 1.85, seed: Math.abs(Math.sin(dx * 12.9898 + dz * 78.233) * 43758.5453) % 1, door: true });
    b.add(G.box, MAT.wood, dx, fy + 1.95, dz, yaw, 0, 0, 1.2, 0.14, 0.12);
    for (const lx of [-w * 0.32, w * 0.32]) {
      const [wx, wz] = at(lx, d / 2 + 0.01);
      if (rand() < 0.7) {
        b.add(G.box, MAT.dark, wx, fy + h * 0.68, wz, yaw, 0, 0, 0.45, 0.4, 0.06);
        // Ventanuco: de noche se ve la lumbre de dentro (Ambience).
        const [gx, gz] = at(lx, d / 2 + 0.05);
        (this.windows ??= []).push({ x: gx, y: fy + h * 0.68, z: gz, yaw, w: 0.4, h: 0.35, seed: Math.abs(Math.sin(gx * 12.9898 + gz * 78.233) * 43758.5453) % 1 });
      }
    }
    // A veces, un porche de madera.
    if (rand() < 0.45) {
      for (const lx of [-w / 2 + 0.2, w / 2 - 0.2]) {
        const [px, pz] = at(lx, d / 2 + 1.4);
        b.add(G.cyl, MAT.wood, px, fy + 1.1, pz, 0, 0, 0, 0.16, 2.3, 0.16);
      }
      const [px, pz] = at(0, d / 2 + 0.75);
      b.add(G.box, MAT.roof, px, fy + 2.3, pz, yaw, -0.2, 0, w, 0.08, 1.7);
    }
    cols.push([RAPIER.ColliderDesc.cuboid(w / 2, (h + plinth) / 2, d / 2), { x, y: y0 + (h + plinth) / 2, z }, yaw]);
  }

  // ---------- Campamentos de monstruos ----------
  camp(c, rand) {
    const b = new Batch(), cols = [];
    const y = this.ground(c.x, c.z);
    const fire = (x, z) => {
      const fy = this.ground(x, z);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; b.add(G.sph, MAT.stone, x + Math.cos(a) * 0.7, fy + 0.05, z + Math.sin(a) * 0.7, 0, 0, 0, 0.3, 0.22, 0.3); }
      b.add(G.cyl, MAT.ash, x, fy + 0.02, z, 0, 0, 0, 1.2, 0.04, 1.2);
      for (let i = 0; i < 4; i++) b.add(G.cyl, MAT.dark, x, fy + 0.15, z, i * 0.8, Math.PI / 2 - 0.35, 0, 0.12, 1.1, 0.12);
      this.fires.push({ x, y: fy, z });
    };
    const tent = (x, z, s, mat) => {
      const ty = this.ground(x, z);
      b.add(G.tent, mat, x, ty + s * 0.9, z, rand() * 3, 0, 0, s * 1.3, s * 1.8, s * 1.3);
      b.add(G.cyl, MAT.wood, x, ty + s * 1.0, z, 0, 0, 0, 0.06, s * 2.1, 0.06);
      cols.push([RAPIER.ColliderDesc.cylinder(s * 0.6, s * 0.9), { x, y: ty + s * 0.6, z }]);
    };
    const bones = (x, z, n) => {
      for (let i = 0; i < n; i++) {
        const bx = x + (rand() - 0.5) * 3, bz = z + (rand() - 0.5) * 3;
        b.add(G.cyl, MAT.bone, bx, this.ground(bx, bz) + 0.04, bz, rand() * 6, Math.PI / 2, 0, 0.05, 0.4 + rand() * 0.4, 0.05);
      }
      b.add(G.sph, MAT.bone, x, this.ground(x, z) + 0.1, z, rand() * 6, 0, 0, 0.26, 0.22, 0.3); // calavera
    };
    const stakes = (r, from, to, h = 1.8) => {
      for (let a = from; a < to; a += 0.16) {
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        b.add(G.cone, MAT.wood, x, this.ground(x, z) + h / 2 - 0.2, z, 0, (rand() - 0.5) * 0.15, (rand() - 0.5) * 0.15, 0.2, h, 0.2);
      }
    };
    const a0 = rand() * Math.PI * 2;
    const off = (a, r) => [c.x + Math.cos(a0 + a) * r, c.z + Math.sin(a0 + a) * r];
    switch (c.kind) {
      case 'bandit':
        fire(c.x, c.z);
        tent(...off(0.5, 6), 1.3, MAT.cloth);
        tent(...off(2.2, 6.5), 1.1, MAT.hide);
        if (rand() < 0.6) tent(...off(4, 6), 1.2, MAT.cloth);
        stakes(10, a0 + 1.0, a0 + 1.0 + Math.PI * 1.3);
        for (let i = 0; i < 5; i++) { const [x, z] = off(3 + i * 0.25, 3.5); b.add(G.box, MAT.wood, x, this.ground(x, z) + 0.3, z, rand() * 3, 0, 0, 0.6, 0.6, 0.6); }
        for (let i = 0; i < 4; i++) { const [x, z] = off(5.4 + i * 0.15, 4); b.add(G.amph, MAT.clay, x, this.ground(x, z) - 0.05, z, rand() * 6, i === 3 ? 1.4 : 0, 0); }
        bones(...off(1.5, 8), 4);
        break;
      case 'centaur':
        fire(c.x, c.z);
        for (let i = 0; i < 3; i++) { const [x, z] = off(i * 2.1, 5); b.add(G.box, MAT.hide, x, this.ground(x, z) + 0.03, z, rand() * 3, 0, 0, 2.2, 0.04, 1.6); }
        for (let i = 0; i < 8; i++) { const [x, z] = off(1 + i * 0.3, 3.2); b.add(G.amph, MAT.clay, x, this.ground(x, z) - 0.05, z, rand() * 6, rand() < 0.4 ? 1.5 : 0, 0, 1.2, 1.2, 1.2); }
        bones(...off(3.5, 6), 6);
        break;
      case 'wolves': {
        // Cubil: rocas, huesos, un tronco caído.
        bones(c.x, c.z, 10);
        bones(...off(2, 3), 5);
        const [lx, lz] = off(4, 4);
        b.add(G.cyl, MAT.dark, lx, this.ground(lx, lz) + 0.3, lz, rand() * 3, Math.PI / 2, 0, 0.6, 4.5, 0.6);
        break;
      }
      case 'spartos': case 'shade': case 'automaton': {
        // Campo de batalla: armas clavadas, escudos caídos, un estandarte.
        for (let i = 0; i < 10; i++) {
          const [x, z] = off(rand() * 6.28, 2 + rand() * 7), gy = this.ground(x, z);
          if (rand() < 0.5) b.add(G.box, MAT.bronze, x, gy + 0.5, z, rand() * 3, (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.4, 0.06, 1.1, 0.03);
          else b.add(G.cyl, MAT.bronze, x, gy + 0.05, z, 0, (rand() - 0.5) * 0.3, (rand() - 0.5) * 0.3, 0.9, 0.06, 0.9);
        }
        const [px, pz] = off(1, 4), py = this.ground(px, pz);
        b.add(G.cyl, MAT.wood, px, py + 1.8, pz, 0, 0.06, 0, 0.08, 3.6, 0.08);
        b.add(G.box, MAT.banner, px + 0.45, py + 3.0, pz, 0, 0, 0, 0.9, 1.3, 0.02);
        bones(...off(3, 5), 8);
        if (c.kind === 'automaton') fire(c.x, c.z); // brasa de fragua
        break;
      }
      default:
        bones(c.x, c.z, 5);
    }
    this.place(b, c.x, c.z, cols);
    void y;
  }

  // Llamas de las hogueras: se dibujan como sprites aditivos que bailan.
  initFires(scene) {
    if (this.fireMesh || !this.fires.length) return;
    const geo = new THREE.ConeGeometry(0.35, 1, 8, 1, true);
    geo.translate(0, 0.5, 0);
    this.fireMesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), this.fires.length * 2);
    this.fireMesh.frustumCulled = false;
    scene.add(this.fireMesh);
  }

  update(cam) {
    this.initFires(this.game.renderer.scene);
    if (!this.fireMesh) return;
    const t = performance.now() / 1000, m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    let i = 0;
    for (const f of this.fires) {
      const near = Math.hypot(f.x - cam.x, f.z - cam.z) < 300;
      for (let k = 0; k < 2; k++) {
        const h = near ? (k ? 0.7 : 1.1) * (1 + Math.sin(t * 9 + f.x + k * 2) * 0.15 + Math.sin(t * 23 + f.z) * 0.08) : 0;
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t * (k ? -2 : 1.5));
        m.compose(p.set(f.x, f.y + 0.1, f.z), q, s.set(k ? 0.7 : 1, h, k ? 0.7 : 1));
        this.fireMesh.setMatrixAt(i++, m);
      }
    }
    this.fireMesh.instanceMatrix.needsUpdate = true;
  }
}
