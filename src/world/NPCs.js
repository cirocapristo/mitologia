import * as THREE from 'three';
import { RAPIER } from '../physics/Physics.js';
import { Assets } from './assets.js';
import { figureModel, pose } from './gods.js';
import { REGION_BY_ID, regionAt, K } from './regions.js';
import { rng } from './noise.js';
import { REALM, IS_GREEK } from '../realms/realm.js';

// Personajes del mito repartidos por la isla. Dan las misiones secundarias.
// Sobre la cabeza: «!» si tienen un encargo, «?» si ya puedes entregárselo.
const NPCS = [
  {
    id: 'fineo', name: 'Fineo', epithet: 'Rey ciego de Tracia', region: 'hermes',
    look: { model: 'viejo', skin: 0xb08a6a, cloth: 0x4a2a5a, cape: 0x2a1a3a, hair: 'long', hairColor: 0xc8c4bc, beard: 'full', robe: true },
    chest: 'cloth', right: 'staff', pose: [-0.55, 0.15, -0.9, -0.15, -0.2, -0.3],
  },
  {
    id: 'sisifo', name: 'Sísifo', epithet: 'El más astuto de los mortales', region: 'hades', boulder: true,
    look: { model: 'hombre', skin: 0x9a6a4c, cloth: 0x5a4a3a, cape: 0x3a2a1a, hair: 'curls', hairColor: 0x2a1a10, beard: 'short', build: 1.1 },
    chest: 'skin', pose: [-1.3, 0.3, -0.4, -1.3, -0.3, -0.4],
  },
  {
    id: 'tantalo', name: 'Tántalo', epithet: 'Rey de Sípilo', region: 'hades',
    look: { model: 'zeus', skin: 0xa07a5a, cloth: 0x6a5a2a, cape: 0x4a3a1a, hair: 'long', hairColor: 0x3a2a1a, beard: 'full' },
    chest: 'skin', pose: [-2.7, 0.2, -0.1, -0.2, -0.2, -0.3],
  },
  {
    id: 'dedalo', name: 'Dédalo', epithet: 'El artesano de Atenas', region: 'athena',
    look: { model: 'viejo', skin: 0xb08060, cloth: 0x7a6a4a, cape: 0x4a3a2a, hair: 'short', hairColor: 0x9a948a, beard: 'full', robe: true },
    chest: 'cloth', right: 'hammer', pose: [-0.55, 0.15, -0.9, -0.15, -0.2, -0.3],
  },
  {
    id: 'ariadna', name: 'Ariadna', epithet: 'Princesa de Creta', region: 'dionysus',
    look: { model: 'medea', skin: 0xc8987a, cloth: 0xc8a050, cape: 0x8a2a3a, hair: 'long', hairColor: 0x7a3216, female: true, robe: true },
    chest: 'cloth', pose: [-0.2, 0.15, -0.3, -0.6, -0.2, -1.2],
  },
  {
    id: 'meleagro', name: 'Meleagro', epithet: 'Príncipe de Calidón', region: 'artemis',
    look: { model: 'teseo', skin: 0xa87454, cloth: 0x4a5a2a, cape: 0x6a4a2a, hair: 'curls', hairColor: 0x5a3a1a, beard: 'short' },
    chest: 'cloth', right: 'spear', pose: [-0.55, 0.15, -0.9, -0.15, -0.2, -0.3],
  },
  {
    id: 'pandora', name: 'Pandora', epithet: 'La que todo lo dio', region: 'demeter',
    look: { model: 'diosa', skin: 0xd0a888, cloth: 0xe0d0c0, cape: 0xa06a8a, hair: 'bun', hairColor: 0x3a2414, female: true, robe: true },
    chest: 'cloth', pose: [-0.25, 0.15, -0.3, -0.25, -0.15, -0.3],
  },
];

function markerTexture(ch, color) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.font = 'bold 54px Georgia, serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineWidth = 6;
  x.strokeStyle = 'rgba(20,12,4,0.8)';
  x.strokeText(ch, 32, 34);
  x.fillStyle = color;
  x.fillText(ch, 32, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class NPCs {
  constructor(game) {
    this.game = game;
    this.list = [];
    const P = game.props, T = game.terrain, rand = rng(404);
    this.marks = {
      '!': new THREE.SpriteMaterial({ map: markerTexture('!', '#ffd36a'), depthTest: false, fog: false }),
      '?': new THREE.SpriteMaterial({ map: markerTexture('?', '#9ff0ff'), depthTest: false, fog: false }),
    };
    for (const d of IS_GREEK ? NPCS : REALM.npcs) { // cada mundo, sus personajes
      const c = REGION_BY_ID[d.region].center;
      let p = null;
      for (let t = 0; t < 60 && !p; t++) {
        const q = P.findSpot(rand, 0.92, 3, 20, c, 110 * K);
        if (q && regionAt(q.x, q.z).region.id === d.region && !this.list.some((n) => Math.hypot(n.x - q.x, n.z - q.z) < 60)) p = q;
      }
      p ??= P.findSpot(rand, 0.85, 3, 80, c, 160 * K);
      if (!p) continue;
      const rig = figureModel(d);
      rig.root.position.set(p.x, p.y + 0.9, p.z);
      rig.root.rotation.y = rand() * Math.PI * 2;
      game.renderer.scene.add(rig.root);
      P.fixedCollider(RAPIER.ColliderDesc.cylinder(0.9, 0.4), { x: p.x, y: p.y + 0.9, z: p.z });
      const mark = new THREE.Sprite(this.marks['!']);
      mark.scale.setScalar(0.7);
      mark.position.set(p.x, p.y + 2.5, p.z);
      mark.renderOrder = 10;
      game.renderer.scene.add(mark);
      const npc = { ...d, x: p.x, y: p.y, z: p.z, rig, mark, yaw: rig.root.rotation.y };
      this.list.push(npc);
      if (d.boulder) {
        // La piedra de Sísifo, junto a él; la cima de su loma es el objetivo.
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 2), Assets.materials.rock);
        b.position.set(p.x + 1.8, p.y + 0.9, p.z);
        b.castShadow = true;
        game.renderer.scene.add(b);
        P.spots.sisifo_cima = P.highest(p.x, p.z, 70);
      }
    }
    this.placeSpots(rand);
  }

  get(id) {
    return this.list.find((n) => n.id === id);
  }

  // Lugares de las misiones: la orilla de Ícaro y la tinaja de Pandora.
  placeSpots(rand) {
    const P = this.game.props, T = this.game.terrain;
    if (!IS_GREEK) return; // Ícaro y Pandora son cosa de Grecia
    // Ícaro: una playa (altura 0,6-2 m) de la costa de Poseidón o de Apolo.
    for (const rid of ['poseidon', 'aphrodite', 'apollo']) {
      const c = REGION_BY_ID[rid].center;
      for (let t = 0; t < 400 && !P.spots.icaro; t++) {
        const x = c[0] + (rand() * 2 - 1) * 200 * K, z = c[1] + (rand() * 2 - 1) * 200 * K;
        const y = T.heightAt(x, z);
        if (y > 0.6 && y < 2 && T.normalAt(x, z).y > 0.9) P.spots.icaro = { x, y, z };
      }
      if (P.spots.icaro) break;
    }
    const ic = P.spots.icaro;
    if (ic) {
      const feather = new THREE.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.8, side: THREE.DoubleSide });
      for (let i = 0; i < 9; i++) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.5), feather);
        f.position.set(ic.x + (rand() - 0.5) * 6, ic.y + 0.05, ic.z + (rand() - 0.5) * 6);
        f.rotation.set(-Math.PI / 2, 0, rand() * 6);
        this.game.renderer.scene.add(f);
      }
    }
    // Pandora: la tinaja (pithos), escondida a cierta distancia de ella.
    const pan = this.get('pandora');
    if (pan) {
      const p = P.findSpot(rand, 0.9, 3, 200, [pan.x, pan.z], 90) ?? { x: pan.x + 30, y: T.heightAt(pan.x + 30, pan.z), z: pan.z };
      const pts = [[0.05, 0], [0.32, 0.1], [0.5, 0.5], [0.45, 0.95], [0.22, 1.15], [0.25, 1.25], [0.2, 1.28]].map(([x, y]) => new THREE.Vector2(x, y));
      const jar = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), new THREE.MeshStandardMaterial({ color: 0xa8582e, roughness: 0.85 }));
      jar.position.set(p.x, p.y - 0.05, p.z);
      jar.castShadow = true;
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 16), jar.material);
      lid.position.set(p.x + 0.5, p.y + 0.03, p.z + 0.2);
      lid.rotation.z = 1.2;
      this.game.renderer.scene.add(jar, lid);
      P.spots.pithos = { x: p.x, y: p.y, z: p.z };
    }
  }

  nearest(p) {
    let best = null, bd = 3.4;
    for (const n of this.list) {
      const d = Math.hypot(n.x - p.x, n.z - p.z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  update(dt, cam) {
    const q = this.game.quests, pl = this.game.player.pos, t = performance.now() / 1000;
    for (const n of this.list) {
      const near = Math.hypot(n.x - cam.x, n.z - cam.z) < 150;
      n.rig.root.visible = near;
      const st = q.byNpc[n.id]?.state;
      n.mark.visible = near && (st === 'available' || st === 'ready');
      if (st === 'ready') n.mark.material = this.marks['?'];
      else n.mark.material = this.marks['!'];
      n.mark.position.y = n.y + 2.5 + Math.sin(t * 2.5 + n.x) * 0.08;
      if (!near) continue;
      pose(n.rig, n, t + n.x, 1);
      // Se vuelve hacia ti cuando te acercas: primero con la mirada, luego el cuerpo.
      const d = Math.hypot(pl.x - n.x, pl.z - n.z);
      const want = Math.atan2(pl.x - n.x, pl.z - n.z);
      if (d < 10) {
        let dd = want - n.yaw; dd = Math.atan2(Math.sin(dd), Math.cos(dd));
        n.yaw += dd * Math.min(1, dt * 1.6);
        n.rig.root.rotation.y = n.yaw;
      }
      // La cabeza te sigue desde algo más lejos (y vuelve despacio a su sitio).
      let rel = want - n.yaw; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const watch = d < 16 && Math.abs(rel) < 1.9 ? 1 : 0;
      n.lookK = (n.lookK ?? 0) + (watch - (n.lookK ?? 0)) * Math.min(1, dt * 2.5);
      if (n.lookK > 0.01) {
        const yy = THREE.MathUtils.clamp(rel, -1.1, 1.1) * n.lookK, pp = THREE.MathUtils.clamp(Math.atan2(n.y - pl.y + 0.6, d) * 0.6, -0.3, 0.35) * n.lookK;
        n.rig.neck.rotation.y = yy * 0.4;
        n.rig.head.rotation.set(pp, yy * 0.6, 0);
      }
    }
  }
}
