import * as THREE from 'three';
import { REALM, IS_GREEK } from '../realms/realm.js';
import { RAPIER } from '../physics/Physics.js';
import { Assets } from './assets.js';
import { ITEMS } from '../game/items.js';
import { REGION_BY_ID } from './regions.js';
import { rng } from './noise.js';

// Cofres: los ornamentados guardan armaduras (en lugares con sentido
// mitológico); los sencillos, óbolos, pociones e hierbas.

const LOOT = [
  () => ({ obols: 4 + Math.floor(Math.random() * 8) }),
  () => ({ obols: 2 + Math.floor(Math.random() * 4), item: 'salud', n: 1 }),
  () => ({ obols: 2, item: Math.random() < 0.5 ? 'vino' : 'nectar', n: 1 }),
  () => ({ obols: 3, item: ['amapola', 'laurel', 'mirto', 'moly', 'hiedra'][Math.floor(Math.random() * 5)], n: 2 + Math.floor(Math.random() * 2) }),
  () => ({ obols: 6, item: 'kykeon', n: 1 }),
];

function chestModel(ornate) {
  const M = Assets.materials;
  const band = ornate
    ? new THREE.MeshStandardMaterial({ color: 0xffc35a, metalness: 1, roughness: 0.3, emissive: 0x3a2400 })
    : Assets.materials.bronze.clone();
  const wood = M.wood;
  const g = new THREE.Group();
  const W = 1.0, D = 0.62, H = 0.5;
  const base = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), wood);
  base.position.y = H / 2;
  g.add(base);
  for (const x of [-0.38, 0, 0.38]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, H + 0.02, D + 0.02), band);
    b.position.set(x, H / 2, 0);
    g.add(b);
  }
  // Tapa curva con bisagra en el borde trasero.
  const lid = new THREE.Group();
  lid.position.set(0, H, -D / 2);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(D / 2, D / 2, W, 16, 1, false, 0, Math.PI), wood);
  top.rotation.z = Math.PI / 2;
  top.position.z = D / 2;
  lid.add(top);
  for (const x of [-0.38, 0.38]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(D / 2 + 0.012, D / 2 + 0.012, 0.06, 16, 1, false, 0, Math.PI), band);
    b.rotation.z = Math.PI / 2;
    b.position.set(x, 0, D / 2);
    lid.add(b);
  }
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.05), band);
  lock.position.set(0, -0.04, D + 0.01);
  lid.add(lock);
  g.add(lid);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // Resplandor mientras está cerrado.
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const gr = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.3)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 64, 64);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: ornate ? 0xffd36a : 0xffeecc, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.5 }));
  glow.scale.setScalar(ornate ? 2.6 : 1.6);
  glow.position.y = 0.6;
  g.add(glow);
  return { root: g, lid, glow };
}

export class Chests {
  constructor(game) {
    this.game = game;
    this.list = [];
    const P = game.props, T = game.terrain, R = REGION_BY_ID;
    const rand = rng(57);
    const near = (cx, cz, r, ny = 0.85, minY = 3) => P.findSpot(rand, ny, minY, 150, [cx, cz], r);
    const spots = P.spots;

    // Cofres ornamentados con armaduras.
    const roadFromSpawn = T.roads.paths.find((p) => p.from === 0) ?? T.roads.paths[0];
    const q = roadFromSpawn.pts[Math.min(45, roadFromSpawn.pts.length - 1)];
    const fixed = [
      ['casco_bronce', near(q.x, q.z, 8)],
      ['grebas_bronce', near(R.demeter.center[0], R.demeter.center[1], 80)],
      ['coraza_bronce', near(R.zeus.center[0] + 70, R.zeus.center[1] + 110, 40, 0.8, 20)],
      ['casco_esparta', near(R.ares.center[0] - 20, R.ares.center[1], 60)],
      ['kynee', spots.hadesGate && near(spots.hadesGate.x, spots.hadesGate.z, 10, 0.8)],
      ['casco_atenea', this.mesaTop(rand)],
      ['leon_nemea', near(R.hera.center[0], R.hera.center[1], 90)],
      ['grebas_aqueas', near(R.poseidon.center[0], R.poseidon.center[1], 120, 0.85, 1.5)],
      ['coraza_aquiles', spots.anvil && near(spots.anvil.x + 4, spots.anvil.z + 4, 6, 0.6, 3)],
      ['grebas_aquiles', spots.olympus && near(spots.olympus.x, spots.olympus.z, 14, 0.75, 50)],
    ];
    // Roma y el Norte: mismas posiciones, sus propias armaduras.
    if (!IS_GREEK) fixed.forEach((f, i) => { f[0] = REALM.chests[i] ?? f[0]; });
    for (const [armor, p] of fixed) if (p) this.spawn(p, { armor });

    // Cofres sencillos por toda la isla.
    for (let i = 0; i < 50; i++) {
      const p = P.findSpot(rand, 0.85, 3, 40);
      if (p) this.spawn(p, { loot: LOOT[Math.floor(rand() * LOOT.length)]() });
    }
  }

  mesaTop(rand) {
    // El punto llano más alto de la acrópolis (lejos del Partenón).
    const c = REGION_BY_ID.athena.center, T = this.game.terrain, n = new THREE.Vector3();
    const ac = this.game.props.spots.acropolis ?? { x: c[0], z: c[1] };
    let best = null;
    for (let t = 0; t < 400; t++) {
      const x = ac.x + (rand() - 0.5) * 110, z = ac.z + (rand() - 0.5) * 110;
      const y = T.heightAt(x, z);
      if (T.normalAt(x, z, n).y < 0.88 || Math.hypot(x - ac.x, z - ac.z) < 16) continue;
      if (!best || y > best.y) best = { x, y, z };
    }
    return best;
  }

  spawn(p, { armor = null, loot = null }) {
    const model = chestModel(!!armor);
    const yaw = Math.random() * Math.PI * 2;
    model.root.position.set(p.x, p.y - 0.05, p.z);
    model.root.rotation.y = yaw;
    this.game.renderer.scene.add(model.root);
    const body = this.game.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x, p.y + 0.3, p.z)
      .setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)));
    const col = this.game.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.3, 0.31), body);
    this.game.physics.register(col, this, 'prop');
    this.list.push({ x: p.x, y: p.y, z: p.z, ...model, armor, loot, opened: false, openT: 0 });
  }

  nearest(p, maxD = 2.6) {
    let best = null, bd = maxD;
    for (const c of this.list) {
      if (c.opened) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < bd && Math.abs(c.y - p.y) < 2.5) { bd = d; best = c; }
    }
    return best;
  }

  open(c) {
    const g = this.game;
    c.opened = true;
    c.glow.visible = false;
    g.effects.sparks(new THREE.Vector3(c.x, c.y + 0.7, c.z), c.armor ? 0xffd36a : 0xffeecc, c.armor ? 30 : 14);
    if (c.armor) {
      g.inventory.add(c.armor, 1);
      const a = ITEMS[c.armor];
      g.hud.toast(a.name, `Defensa ${a.def}${a.perkText ? ' · ' + a.perkText : ''}. Pulsa I para ponértela.`, 5);
    } else {
      const l = c.loot;
      if (l.obols) { g.obols += l.obols; g.hud.floatText({ x: c.x, y: c.y + 0.4, z: c.z }, `+${l.obols} óbolos`); }
      if (l.item) g.inventory.add(l.item, l.n);
    }
  }

  update(dt, cam) {
    const t = performance.now() / 1000;
    for (const c of this.list) {
      const vis = Math.hypot(c.x - cam.x, c.z - cam.z) < 200;
      c.root.visible = vis;
      if (!vis) continue;
      if (c.opened && c.openT < 1) {
        c.openT = Math.min(1, c.openT + dt * 1.8);
        const k = 1 - Math.pow(1 - c.openT, 3);
        c.lid.rotation.x = -1.9 * k;
      }
      if (!c.opened) c.glow.material.opacity = 0.35 + Math.sin(t * 2.5 + c.x) * 0.15;
    }
  }
}
