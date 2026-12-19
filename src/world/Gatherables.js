import * as THREE from 'three';
import { ITEMS, GATHER_SPAWNS } from '../game/items.js';
import { REGION_BY_ID, regionAt, K } from './regions.js';
import { rng } from './noise.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Une las piezas de un objeto en una malla por material (menos llamadas de dibujo).
function bake(group) {
  const byMat = new Map();
  group.updateMatrixWorld(true);
  for (const o of group.children) {
    if (!o.isMesh) continue;
    const key = o.material.color.getHexString() + o.material.emissive.getHexString() + o.material.metalness + o.material.side;
    if (!byMat.has(key)) byMat.set(key, { mat: o.material, geos: [] });
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal'].includes(name)) g.deleteAttribute(name);
    g.applyMatrix4(o.matrix);
    byMat.get(key).geos.push(g);
  }
  const out = new THREE.Group();
  for (const { mat, geos } of byMat.values()) out.add(new THREE.Mesh(mergeGeometries(geos), mat));
  for (const o of group.children) if (!o.isMesh) out.add(o);
  out.userData = group.userData;
  return out;
}

// Hierbas y objetos recogibles repartidos por las regiones. Brillan un poco
// para que se vean entre la hierba; reaparecen al cabo de un rato.
const RESPAWN = 180;
import { IS_GREEK } from '../realms/realm.js';

function makeMesh(item, rand) {
  const g = new THREE.Group();
  const def = ITEMS[item];
  const col = new THREE.Color(def.color);
  const petal = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.6 });
  const stem = new THREE.MeshStandardMaterial({ color: 0x3f6a2a, roughness: 1 });
  const look = def.look ?? item; // objetos de otros mundos: se parecen a uno conocido
  if (def.kind === 'herb') {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + rand(), r = 0.1 + rand() * 0.15, h = 0.35 + rand() * 0.25;
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, h, 4), stem);
      s.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
      const f = new THREE.Mesh(item === 'laurel' || item === 'hiedra' || item === 'mirto'
        ? new THREE.SphereGeometry(0.09, 6, 4).scale(1, 0.5, 1.6) : new THREE.IcosahedronGeometry(0.07, 0), petal);
      f.position.set(s.position.x, h, s.position.z);
      g.add(s, f);
    }
  } else if (item === 'uvas' || look === 'berry') {
    for (let i = 0; i < 9; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), petal);
      b.position.set((rand() - 0.5) * 0.14, 0.75 - i * 0.04 - rand() * 0.05, (rand() - 0.5) * 0.14);
      g.add(b);
    }
    const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.14, 5), stem);
    leaf.position.y = 0.85;
    g.add(leaf);
  } else if (item === 'concha') {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), petal);
    sh.scale.set(1, 0.45, 1);
    g.add(sh);
  } else if (item === 'bronce' || look === 'ore' || look === 'amber') {
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Mesh(new THREE.OctahedronGeometry((0.16 + rand() * 0.1) * (look === 'amber' ? 0.5 : 1), 0), look === 'amber'
        ? new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.1, transmission: 0.4, emissive: 0x6a2a00, emissiveIntensity: 0.6 })
        : new THREE.MeshStandardMaterial({ color: col, metalness: look === 'ore' ? 0.6 : 1, roughness: look === 'ore' ? 0.6 : 0.3, emissive: look === 'ore' ? 0x1a1008 : 0x5a2a00, emissiveIntensity: 0.6 }));
      c.position.set((rand() - 0.5) * 0.4, 0.15, (rand() - 0.5) * 0.4);
      c.rotation.set(rand() * 3, rand() * 3, 0);
      c.scale.y = 1.6;
      g.add(c);
    }
  } else if (item === 'pluma' || look === 'feather') {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.7), new THREE.MeshStandardMaterial({ color: look === 'feather' ? col : 0x2c7a6a, emissive: look === 'feather' ? 0x101010 : 0x0a3030, side: THREE.DoubleSide }));
    f.position.y = 0.35;
    f.rotation.z = 0.3;
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), new THREE.MeshStandardMaterial({ color: 0x1a2a8a, emissive: 0x101860, side: THREE.DoubleSide }));
    eye.position.set(0.1, 0.62, 0.01);
    g.add(f);
    if (look !== 'feather') g.add(eye);
  } else if (item === 'granada') {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), petal);
    b.position.y = 0.15;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.08, 6), petal);
    crown.position.y = 0.32;
    g.add(b, crown);
  } else if (look === 'grain') {
    // Haz de espigas.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rand(), r = 0.06 + rand() * 0.08, h = 0.55 + rand() * 0.2;
      const s2 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, h, 4), petal);
      s2.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.1, 2, 5), petal);
      ear.position.set(s2.position.x, h + 0.05, s2.position.z);
      g.add(s2, ear);
    }
  } else if (look === 'honey') {
    // Panal silvestre en un tocón.
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.4, 8), new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1 }));
    stump.position.y = 0.2;
    const comb = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 6), new THREE.MeshStandardMaterial({ color: col, emissive: 0x6a4000, emissiveIntensity: 0.6, roughness: 0.3 }));
    comb.position.y = 0.48;
    g.add(stump, comb);
  } else if (item === 'manzana' || look === 'goldfruit') {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd36a, metalness: 1, roughness: 0.15, emissive: 0x8a6000, emissiveIntensity: 1 });
    const b = new THREE.Mesh(new THREE.SphereGeometry(item === 'manzana' ? 0.2 : 0.11, 16, 12), gold);
    b.position.y = item === 'manzana' ? 0.9 : 0.35;
    g.add(b);
  }
  // Destello: pequeño halo aditivo que delata el objeto a distancia.
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
  glow.scale.setScalar(0.9);
  glow.position.y = 0.45;
  g.userData.glow = glow;
  const baked = bake(g);
  baked.add(glow);
  return baked;
}

let _glow;
function glowTexture() {
  if (_glow) return _glow;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const gr = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 64, 64);
  _glow = new THREE.CanvasTexture(c);
  return _glow;
}

export class Gatherables {
  constructor(game) {
    this.game = game;
    this.nodes = [];
    const T = game.terrain, rand = rng(91);
    const n = new THREE.Vector3();
    for (const sp of GATHER_SPAWNS) {
      const c = REGION_BY_ID[sp.region].center;
      let placed = 0;
      const want = Math.round(sp.n * K);
      for (let t = 0; t < want * 60 && placed < want; t++) {
        const x = c[0] + (rand() * 2 - 1) * 170 * K, z = c[1] + (rand() * 2 - 1) * 170 * K;
        const y = T.heightAt(x, z);
        const { region } = regionAt(x, z);
        if (region.id !== sp.region) continue;
        if (sp.beach ? y < 0.6 || y > 2.2 : y < 2.5) continue;
        if (Math.hypot(x - T.volcano.x, z - T.volcano.z) < T.volcano.r + 4) continue;
        const ny = T.normalAt(x, z, n).y;
        if (sp.steep ? ny > 0.9 : ny < 0.85) continue;
        this.spawn(sp.item, x, y, z, rand);
        placed++;
      }
    }
    // La manzana de oro del jardín de las Hespérides (única, no reaparece).
    const h = game.props.spots.hesperides;
    if (h && IS_GREEK) this.spawn('manzana', h.x + 1.6, h.y, h.z + 0.6, rand, { unique: true });
  }

  spawn(item, x, y, z, rand, { unique = false } = {}) {
    const mesh = makeMesh(item, rand);
    mesh.position.set(x, y - 0.02, z);
    mesh.rotation.y = rand() * Math.PI * 2;
    this.game.renderer.scene.add(mesh);
    this.nodes.push({ item, x, y, z, mesh, respawn: 0, unique });
  }

  // El objeto recogible más cercano al héroe (para el aviso "E · Recoger").
  nearest(p, maxD = 2.4) {
    let best = null, bd = maxD;
    for (const nd of this.nodes) {
      if (nd.respawn > 0) continue;
      const d = Math.hypot(nd.x - p.x, nd.z - p.z);
      if (d < bd && Math.abs(nd.y - p.y) < 2.5) { bd = d; best = nd; }
    }
    return best;
  }

  pick(nd) {
    nd.respawn = nd.unique ? Infinity : RESPAWN;
    nd.mesh.visible = false;
    this.game.effects.sparks(new THREE.Vector3(nd.x, nd.y + 0.4, nd.z), parseInt(ITEMS[nd.item].color.slice(1), 16), 10);
    this.game.inventory.add(nd.item, 1);
    if (nd.item === 'manzana') this.game.onGoldenApple();
  }

  update(dt, cam) {
    const t = performance.now() / 1000;
    for (const nd of this.nodes) {
      if (nd.respawn > 0) {
        nd.respawn -= dt;
        if (nd.respawn <= 0) nd.mesh.visible = true;
        continue;
      }
      const d = Math.hypot(nd.x - cam.x, nd.z - cam.z);
      nd.mesh.visible = d < 140;
      if (nd.mesh.visible) nd.mesh.userData.glow.material.opacity = 0.35 + Math.sin(t * 3 + nd.x) * 0.2;
    }
  }
}
