import * as THREE from 'three';
import { RAPIER } from '../physics/Physics.js';
import { Assets, boulderLow } from './assets.js';
import { rng } from './noise.js';
import { lumpy, shadowed } from './geometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_HALF } from './Roads.js';
import { makeSpecies, instanceSpecies, windUniform } from './Trees.js';
import { regionAt, REGIONS, REGION_BY_ID, K } from './regions.js';
import { CONFIG } from '../config.js';
import { GODS, godModel, pose } from './gods.js';
import { inSite } from './Parthenon.js';
import { REALM, REALM_ID, IS_GREEK } from '../realms/realm.js';

// Decorado del mundo con colisiones: altares de los dioses, templos, ruinas,
// lugares emblemáticos y vegetación por región. La vegetación se instancia por
// celdas de 175 m para que las lejanas se puedan ocultar (rendimiento).
const CELL = 110;
// Límite del bosque: en el Norte los pinos suben bien entrados en la nieve.
const TREE_LINE = CONFIG.world.snowLine + (REALM.world.fjords ? 70 : -6);

export class Props {
  constructor(game, terrain) {
    this.game = game;
    this.terrain = terrain;
    this.root = new THREE.Group();
    game.renderer.scene.add(this.root);
    this.temples = [];   // para el mapa
    this.altars = [];    // { region, x, y, z, beam, stone, god… }
    this._v = new THREE.Vector3();
    this.spots = {};     // puntos con nombre para misiones
    this.cells = [];     // grupos de vegetación por celda
    const rand = rng(23);

    this.roadside(rand);
    for (const r of REGIONS) if (!r.isle) this.altar(r, rand);
    this.landmarks(rand);
    for (let i = 0; i < Math.round(36 * K * K); i++) {
      const p = this.findSpot(rand, 0.9, 4);
      const v = this.terrain.volcano;
      if (p && Math.hypot(p.x - v.x, p.z - v.z) > v.r + 10) this.ruinCluster(p.x, p.z, rand);
    }
    this.planVillages(rand);
    this.forest(rand);
  }

  // Aldeas: se reservan antes del bosque para que no crezcan árboles dentro.
  planVillages(rand) {
    this.villages = [];
    const avoid = [CONFIG.world.spawn, ...this.altars];
    for (const r of REGIONS) {
      if (r.isle || r.id === 'hades') continue;
      const want = Math.round((r.id === 'hephaestus' ? 1 : 2.4) * K);
      for (let t = 0, n = 0; t < 200 && n < want; t++) {
        const p = this.findSpot(rand, 0.95, 4, 3, r.center, 190 * K);
        if (!p || regionAt(p.x, p.z).region.id !== r.id) continue;
        if (avoid.some((o, i) => Math.hypot(p.x - o.x, p.z - o.z) < (i === 0 ? 25 : 40))) continue;
        if (this.villages.some((v) => Math.hypot(p.x - v.x, p.z - v.z) < 140)) continue;
        if (inSite(p.x, p.z, 45)) continue; // ni casas pegadas al Partenón
        if (this.nearRoad(p.x, p.z, 12)) continue;
        this.villages.push({ ...p, region: r.id, r: 22 + rand() * 6 });
        n++;
      }
    }
  }

  // Árboles (y rocas) cerca de un punto.
  treesNear(x, z, r) {
    const out = [], C = 8, cx = Math.floor(x / C), cz = Math.floor(z / C), k = Math.ceil(r / C);
    for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) {
      for (const o of this.obstacles.get(`${cx + i},${cz + j}`) ?? []) if (o.meshes && !o.felled && Math.hypot(o.x - x, o.z - z) < r) out.push(o);
    }
    return out;
  }

  // ¿Hay árboles o rocas a menos de r metros? (para campamentos y adornos)
  isClear(x, z, r) {
    const C = 8, cx = Math.floor(x / C), cz = Math.floor(z / C), k = Math.ceil(r / C);
    for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) {
      for (const o of this.obstacles.get(`${cx + i},${cz + j}`) ?? []) if (Math.hypot(o.x - x, o.z - z) < r) return false;
    }
    return true;
  }

  // Oculta la vegetación de celdas lejanas (la niebla ya las tapa).
  update(cam) {
    windUniform.value = performance.now() / 1000;
    for (const c of this.cells) {
      const d = Math.hypot(c.x - cam.x, c.z - cam.z);
      c.group.visible = d < 330; // más allá, la niebla ya lo tapa casi del todo
      // Rocas: la malla escaneada solo de cerca; de lejos, la simplificada.
      if (c.rocks && this.rockLow) { const g = d < 90 ? c.rockHi : this.rockLow; if (c.rocks.geometry !== g) c.rocks.geometry = g; }
      // Solo las celdas cercanas proyectan sombra (el mapa de sombras cubre ~30 m).
      const cast = d < 75; // el mapa de sombras solo cubre ±32 m alrededor del héroe
      if (!c.fixedShadow && c.cast !== cast) { c.cast = cast; c.group.traverse((o) => { o.castShadow = cast; }); }
    }
    for (const a of this.altars) a.flame.scale.y = 1 + Math.sin(performance.now() / 120 + a.x) * 0.15;
    this.updateGods(cam);
  }

  // ---------- Dioses que despiertan ----------

  // El mármol se vuelve carne de la cabeza a los pies, con una franja de luz.
  awaken(regionId) {
    const a = this.altars.find((x) => x.region.id === regionId);
    if (!a || a.god) return;
    const god = godModel(regionId);
    god.root.position.copy(a.stone.root.position);
    god.root.scale.copy(a.stone.root.scale);
    a.group.add(god.root);
    a.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(a.stone.root);
    a.y0 = box.min.y - 0.05;
    a.y1 = box.max.y + 0.05;
    a.fleshPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -a.y1);
    a.stonePlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), a.y1);
    for (const m of god.materials) { m.clippingPlanes = [a.fleshPlane]; m.clipShadows = true; m.needsUpdate = true; }
    a.marble.clippingPlanes = [a.stonePlane];
    a.marble.clipShadows = true;
    a.marble.needsUpdate = true;
    god.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    // Anillo de luz dorada que baja por la estatua.
    const c = box.getCenter(new THREE.Vector3());
    a.ring = new THREE.Mesh(new THREE.TorusGeometry(Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 0.42, 0.06, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    a.ring.rotation.x = Math.PI / 2;
    a.ring.position.set(c.x, a.y1, c.z);
    this.game.renderer.scene.add(a.ring);
    a.center = c;
    a.god = god;
    a.wake = 0;
    a.look = 0;
    a.turn = 0;
  }

  updateGods(cam) {
    const now = performance.now() / 1000;
    const dt = Math.min(0.1, now - (this._godT ?? now));
    this._godT = now;
    const pl = this.game.player?.pos;
    for (const a of this.altars) {
      if (!a.god) continue;
      const D = GODS[a.region.id];
      if (a.wake >= 0 && a.wake < 1) {
        a.wake = Math.min(1, a.wake + dt / 3.2);
        const k = a.wake * a.wake * (3 - 2 * a.wake);
        const h = a.y1 - (a.y1 - a.y0) * k;
        a.fleshPlane.constant = -h;
        a.stonePlane.constant = h;
        a.ring.position.y = h;
        a.ring.scale.setScalar(1 + Math.sin(a.wake * 40) * 0.04);
        a.ring.material.opacity = Math.min(1, (1 - a.wake) * 4) * 0.9;
        if (Math.random() < dt * 12) {
          const r = 0.9 + Math.random() * 0.5, t = Math.random() * Math.PI * 2;
          this.game.effects.sparks(new THREE.Vector3(a.center.x + Math.cos(t) * r, h, a.center.z + Math.sin(t) * r), 0xffd36a, 4);
        }
        if (a.wake >= 1) {
          // Fin: fuera el mármol; el dios queda completo.
          a.group.remove(a.stone.root);
          this.game.renderer.scene.remove(a.ring);
          a.ring.geometry.dispose();
          a.fleshPlane.constant = 1e6; // sin recorte
          this.game.effects.shockwave(new THREE.Vector3(a.center.x, a.y0, a.center.z), 6);
          this.game.cameraRig.shake(0.35);
          this.game.hud.toast(`${a.region.god} vuelve a la vida`, D.line, 5);
        }
      }
      const near = Math.hypot(a.x - cam.x, a.z - cam.z) < 160;
      if (!near) continue;
      const alive = Math.min(1, Math.max(0, a.wake - 0.6) / 0.4);
      pose(a.god, D, now + a.x, alive);
      // Te sigue con la mirada (y se gira un poco hacia ti si estás cerca).
      if (pl && alive > 0) {
        const v = a.god.root.worldToLocal(this._v.set(pl.x, pl.y + 1, pl.z));
        const ang = Math.atan2(v.x, v.z) + a.god.root.rotation.y;
        const dist = Math.hypot(pl.x - a.x, pl.z - a.z);
        const wantTurn = dist < 30 ? THREE.MathUtils.clamp(ang, -0.7, 0.7) : 0;
        a.turn += (wantTurn - a.turn) * Math.min(1, dt * 1.5);
        a.god.root.rotation.y = a.turn * alive;
        const wantLook = dist < 45 ? THREE.MathUtils.clamp(ang - a.turn, -0.8, 0.8) : Math.sin(now * 0.3 + a.x) * 0.4;
        a.look += (wantLook - a.look) * Math.min(1, dt * 3);
        a.god.head.rotation.y = a.look * alive;
        a.god.head.rotation.x = dist < 45 ? THREE.MathUtils.clamp(-Math.atan2(v.y - 0.9, Math.hypot(v.x, v.z)), -0.3, 0.45) * alive : 0;
      }
    }
  }

  // Busca un punto en tierra con poca pendiente (opcionalmente cerca de un centro).
  findSpot(rand, minNormalY = 0.9, minHeight = 3, tries = 30, near = null, radius = 0) {
    const half = this.terrain.size * 0.45;
    const n = new THREE.Vector3();
    for (let t = 0; t < tries; t++) {
      const x = near ? near[0] + (rand() * 2 - 1) * radius : (rand() * 2 - 1) * half;
      const z = near ? near[1] + (rand() * 2 - 1) * radius : (rand() * 2 - 1) * half;
      const y = this.terrain.heightAt(x, z);
      if (y < minHeight) continue;
      if (this.terrain.normalAt(x, z, n).y < minNormalY) continue;
      if (this.nearRoad(x, z, 2.2)) continue;
      if (inSite(x, z, 6)) continue; // el recinto del Partenón
      return { x, y, z };
    }
    return null;
  }

  nearRoad(x, z, r) {
    const T = this.terrain;
    return T.roadAt(x, z) > 0.02 || T.roadAt(x + r, z) > 0.02 || T.roadAt(x - r, z) > 0.02 || T.roadAt(x, z + r) > 0.02 || T.roadAt(x, z - r) > 0.02;
  }

  // ---------- Caminos: mojones de piedra y carteles ----------

  roadside(rand) {
    const T = this.terrain, roads = T.roads, M = Assets.materials;
    const stones = [];
    const signs = [];
    const label = (i) => {
      const w = T.waypoints[i];
      const r = REGION_BY_ID[w.id];
      return r ? { greek: r.greek, name: r.god } : { greek: 'ΟΙΚΟΣ', name: 'Inicio' };
    };
    for (const path of roads.paths) {
      const pts = path.pts;
      for (let i = 4; i < pts.length - 4; i += 7 + Math.floor(rand() * 6)) {
        const a = pts[i], b = pts[i + 1];
        const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
        const side = rand() < 0.5 ? -1 : 1, off = ROAD_HALF + 0.3 + rand() * 0.8;
        const x = a.x - (dz / l) * off * side, z = a.z + (dx / l) * off * side;
        stones.push({ x, y: T.heightAt(x, z), z, s: 0.18 + rand() * 0.3 });
      }
      // Cartel a la salida de cada extremo, señalando hacia el otro.
      for (const [idx, toward, dir] of [[14, path.to, 1], [pts.length - 15, path.from, -1]]) {
        if (idx < 2 || idx >= pts.length - 2) continue;
        const a = pts[idx], b = pts[idx + dir];
        if (signs.some((s) => Math.hypot(s.x - a.x, s.z - a.z) < 8)) continue;
        const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
        const x = a.x - (dz / l) * (ROAD_HALF + 0.9), z = a.z + (dx / l) * (ROAD_HALF + 0.9);
        signs.push({ x, z });
        this.signpost(x, T.heightAt(x, z), z, Math.atan2(dx, dz), label(toward));
      }
    }
    // Piedras planas escaneadas junto a los caminos.
    const fs = Assets.models.flatStone;
    const geo = fs.geometry.clone().scale(2.4, 3.5, 2.4).translate(0, -0.06, 0);
    this.root.add(instanced(geo, fs.material, stones, rand, 0));
  }

  signpost(x, y, z, yaw, { greek, name }) {
    const M = Assets.materials;
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.3, 7), M.wood);
    post.position.y = 1.15;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#6b4a2b'; ctx.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 8; i++) { ctx.fillStyle = `rgba(30,18,8,${0.1 + Math.random() * 0.15})`; ctx.fillRect(0, Math.random() * 64, 256, 1 + Math.random() * 2); }
    ctx.fillStyle = '#f1e2c0';
    ctx.font = '600 26px Georgia, serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(greek, 14, 22);
    ctx.font = 'italic 18px Georgia, serif';
    ctx.fillText(name + '  ➜', 14, 48);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.34, 0.05), [M.wood, M.wood, M.wood, M.wood,
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })]);
    // El cartel apunta en la dirección del camino.
    board.position.set(0, 1.95, 0);
    board.rotation.y = Math.PI / 2;
    board.position.z = 0.5;
    const arm = new THREE.Group();
    arm.add(board);
    g.add(post, arm);
    g.position.set(x, y - 0.1, z);
    g.rotation.y = yaw;
    this.root.add(shadowed(g));
    this.fixedCollider(RAPIER.ColliderDesc.cylinder(1.1, 0.12), { x, y: y + 1.1, z });
  }

  // Punto más alto en un radio (cimas).
  highest(cx, cz, radius) {
    let best = { x: cx, z: cz, y: -Infinity };
    for (let x = cx - radius; x <= cx + radius; x += 4) {
      for (let z = cz - radius; z <= cz + radius; z += 4) {
        const y = this.terrain.heightAt(x, z);
        if (y > best.y) best = { x, y, z };
      }
    }
    return best;
  }

  fixedCollider(desc, pos, rotY = 0) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    const body = this.game.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(pos.x, pos.y, pos.z).setRotation(q),
    );
    const c = this.game.physics.world.createCollider(desc, body);
    this.game.physics.register(c, this, 'prop');
    return c;
  }

  // ---------- Altares de los dioses ----------

  altar(region, rand) {
    const M = Assets.materials;
    // Junto al final de su camino.
    const w = this.terrain.waypoints.find((q) => q.id === region.id);
    const c = [w.x, w.z];
    const p = this.findSpot(rand, 0.9, 3, 120, c, 14) ?? this.findSpot(rand, 0.85, 3, 80, c, 45) ?? this.findSpot(rand, 0.8, 3, 80, c, 90);
    if (!p) return;
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    // Mira hacia el centro de la isla.
    g.rotation.y = Math.atan2(-p.x, -p.z);
    // Plataforma y pedestal con el nombre del dios en griego.
    const stoneM = REALM_ID === 'norse' ? M.rock : M.marble; // en el Norte, piedra de los fiordos
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 2, 24), stoneM);
    base.position.y = -0.6;
    const ped = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 2.2), stoneM);
    ped.position.set(0, 1.5, -1.2);
    const name = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.45), inscriptionMaterial(region.greek, 512));
    name.position.set(0, 1.6, -0.09);
    g.add(base, ped, name);
    // Estatua de mármol del dios, con su atributo (cobra vida al ganarte su favor).
    const rig = godModel(region.id);
    const marble = M.marble.clone();
    if (REALM.statue === 'ice') {
      // Helados por los gigantes de escarcha: hielo azul en vez de mármol.
      marble.color.set(0xbfe4f6); marble.roughness = 0.12; marble.metalness = 0.05;
      marble.emissive = new THREE.Color(0x0c2a3a); marble.transparent = true; marble.opacity = 0.88;
      marble.map = null; marble.needsUpdate = true;
    }
    rig.root.traverse((o) => { if (o.isMesh) o.material = marble; });
    rig.root.scale.setScalar(2.2);
    rig.root.position.set(0, 2.6 + 0.9 * 2.2, -1.2);
    g.add(rig.root);
    // Brasero con fuego.
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.3, 0.5, 16), M.bronze);
    bowl.position.set(2.3, 1.2, 1.2);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.0, 8), M.bronze);
    stand.position.set(2.3, 0.6, 1.2);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 10), new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.85 }));
    flame.position.set(2.3, 1.95, 1.2);
    g.add(bowl, stand, flame);
    // Haz de luz visible desde lejos (lo enciende el sistema de misiones).
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 400, 12, 1, true), new THREE.MeshBasicMaterial({
      color: 0xffd36a, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    }));
    beam.position.y = 200;
    beam.visible = false;
    g.add(beam);
    this.root.add(shadowed(g));
    beam.castShadow = false;
    flame.castShadow = false;
    this.fixedCollider(RAPIER.ColliderDesc.cylinder(1, 4.4), { x: p.x, y: p.y - 0.6, z: p.z });
    const pedW = new THREE.Vector3(0, 1.5, -1.2).applyEuler(g.rotation).add(g.position);
    this.fixedCollider(RAPIER.ColliderDesc.cuboid(1.1, 1.1 + 2.2, 1.1), pedW, g.rotation.y);
    this.altars.push({ region, x: p.x, y: p.y, z: p.z, beam, flame, group: g, stone: rig, marble, god: null, wake: -1 });
  }

  // ---------- Lugares emblemáticos ----------

  landmarks(rand) {
    const M = Assets.materials;
    const R = REGION_BY_ID;
    const at = (id, r = 60, ny = 0.9) => this.findSpot(rand, ny, 3, 120, R[id].center, r);

    // Olimpo: templo en la cima.
    const top = this.highest(R.zeus.center[0], R.zeus.center[1], 140 * K);
    this.shrine(top.x, top.z, 0.3, { inscription: REALM.inscriptions?.summit ?? 'ΟΛΥΜΠΟΣ' });
    this.spots.olympus = top;

    // Delfos: el templo de Apolo con la inscripción.
    const del = at('apollo', 90, 0.93);
    if (del) { this.shrine(del.x, del.z, Math.atan2(-del.x, -del.z), { inscription: REALM.inscriptions?.delphi ?? 'ΓΝΩΘΙ ΣΕΑΥΤΟΝ' }); this.spots.delphi = del; }

    // Acrópolis: Partenón en lo alto de la meseta, con su lechuza.
    const ac = R.athena.center;
    const par = this.shrine(ac[0], ac[1], 0.5, { intact: true, inscription: REALM_ID === 'norse' ? 'ÞING' : undefined });
    const owl = owlMesh();
    if (REALM_ID === 'norse') owl.position.set(0, par.userData.top + 0.05, 0); // en el Thing, sobre la piedra de la ley
    else owl.position.set(-2, 1.05 + 6.5 + 1.5 + 0.05, 2.6);
    par.add(owl);
    par.updateMatrixWorld(true);
    const ow = owl.getWorldPosition(new THREE.Vector3());
    this.spots.owl = { x: ow.x, y: ow.y, z: ow.z };
    this.spots.acropolis = { x: ac[0], y: this.terrain.heightAt(ac[0], ac[1]), z: ac[1] };

    // Otras ruinas de templos.
    for (const id of ['demeter', 'ares', 'hera']) {
      const p = at(id, 110, 0.93);
      if (p) this.shrine(p.x, p.z, rand() * Math.PI, {});
    }

    // Hermas en las encrucijadas.
    const hc = R.hermes.center;
    for (let i = 0; i < 14; i++) {
      const t = i / 13, x = hc[0] * (0.45 + t * 0.6) + Math.sin(i * 1.7) * 6, z = hc[1] * (0.45 + t * 0.6) + Math.cos(i * 1.3) * 6;
      const y = this.terrain.heightAt(x, z);
      if (y < 2) continue;
      if (REALM_ID === 'norse') {
        // Piedras rúnicas junto al camino (en lugar de hermas).
        const rs = runestone(rand);
        rs.position.set(x, y - 0.2, z);
        rs.rotation.y = rand() * Math.PI;
        this.root.add(shadowed(rs));
        this.fixedCollider(RAPIER.ColliderDesc.cuboid(0.45, 1, 0.2), { x, y: y + 0.9, z });
        continue;
      }
      const herm = new THREE.Group();
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.6, 0.45), M.marble);
      pillar.position.y = 0.8;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), M.marble);
      head.position.y = 1.8;
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 8), M.marble);
      beard.rotation.x = Math.PI;
      beard.position.set(0, 1.6, 0.1);
      herm.add(pillar, head, beard);
      herm.position.set(x, y - 0.1, z);
      herm.rotation.y = rand() * Math.PI;
      this.root.add(shadowed(herm));
      this.fixedCollider(RAPIER.ColliderDesc.cuboid(0.25, 1, 0.25), { x, y: y + 0.9, z });
    }

    // Viñedos de Dioniso: hileras de vides.
    const dc = R.dionysus.center, vines = [];
    for (let row = -6; row <= 6; row++) {
      for (let k = -14; k <= 14; k++) {
        const x = dc[0] + k * 2.2, z = dc[1] + 30 + row * 3.2;
        const y = this.terrain.heightAt(x, z);
        if (y > 2.5 && this.terrain.normalAt(x, z).y > 0.85) vines.push({ x, y, z, s: 0.55 + rand() * 0.2 });
      }
    }
    const vine = lumpy(new THREE.IcosahedronGeometry(1, 1), 0.35, rand);
    if (REALM_ID === 'norse') { vine.scale(1.3, 1.2, 1.3); vine.translate(0, 1.9, 0); } // manzanos jóvenes de Iðunn
    else { vine.scale(0.9, 1.1, 0.6); vine.translate(0, 1, 0); }
    this.root.add(instanced(vine, foliage(REALM_ID === 'norse' ? 0x506a2a : 0x4c5e24), REALM_ID === 'norse' ? vines.filter((_, i) => i % 3 === 0) : vines, rand, 0));

    // Jardín de las Hespérides: el árbol de las manzanas de oro.
    const hg = at('hera', 50, 0.93);
    if (hg) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 3, 8), foliage(0x5a4330));
      trunk.position.y = 1.5;
      const crown = new THREE.Mesh(lumpy(new THREE.IcosahedronGeometry(2.6, 2), 0.3, rand), foliage(0x3e5a2a));
      crown.position.y = 4.4;
      tree.add(trunk, crown);
      const gold = new THREE.MeshStandardMaterial({ color: 0xffd36a, metalness: 1, roughness: 0.2, emissive: 0x7a5200, emissiveIntensity: 0.8 });
      for (let i = 0; i < 14; i++) {
        const a = rand() * Math.PI * 2, e = rand() * 1.2 - 0.3;
        const apple = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), gold);
        apple.position.set(Math.cos(a) * 2.4 * Math.cos(e), 4.4 + Math.sin(e) * 2.2, Math.sin(a) * 2.4 * Math.cos(e));
        tree.add(apple);
      }
      tree.position.set(hg.x, hg.y, hg.z);
      this.root.add(shadowed(tree));
      this.fixedCollider(RAPIER.ColliderDesc.cylinder(1.5, 0.5), { x: hg.x, y: hg.y + 1.5, z: hg.z });
      this.spots.hesperides = hg;
    }

    // Puerta del Inframundo en los Prados de Asfódelos.
    const hd = at('hades', 70, 0.9);
    if (hd) {
      const gate = new THREE.Group();
      for (const sx of [-2.4, 2.4]) {
        const rock = new THREE.Mesh(lumpy(new THREE.IcosahedronGeometry(1.6, 1), 0.3, rand), M.rock);
        rock.scale.set(1, 2.4, 1);
        rock.position.set(sx, 2.6, 0);
        gate.add(rock);
      }
      const lintel = new THREE.Mesh(lumpy(new THREE.IcosahedronGeometry(1.6, 1), 0.3, rand), M.rock);
      lintel.scale.set(2.6, 0.9, 1.1);
      lintel.position.y = 6;
      const dark = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.2), new THREE.MeshBasicMaterial({ color: 0x050405 }));
      dark.position.set(0, 2.6, -0.3);
      gate.add(lintel, dark);
      gate.position.set(hd.x, hd.y - 0.3, hd.z);
      gate.rotation.y = Math.atan2(-hd.x, -hd.z);
      this.root.add(shadowed(gate));
      this.spots.hadesGate = hd;
    }

    // La concha de Afrodita en su playa.
    for (let t = 0; t < 200; t++) {
      const c = R.aphrodite.center;
      const x = c[0] + (rand() - 0.5) * 200, z = c[1] + (rand() - 0.5) * 200;
      const y = this.terrain.heightAt(x, z);
      if (y > 0.6 && y < 2 && REALM_ID === 'norse') { this.spots.shell = { x, y, z }; break; }
      if (y > 0.6 && y < 2) {
        const shell = new THREE.Mesh(new THREE.SphereGeometry(2.2, 24, 8, 0, Math.PI, 0, Math.PI / 2),
          new THREE.MeshStandardMaterial({ color: 0xf3dccd, roughness: 0.5, side: THREE.DoubleSide }));
        const sp = shell.geometry.attributes.position;
        for (let i = 0; i < sp.count; i++) {
          const a = Math.atan2(sp.getZ(i), sp.getX(i));
          const f = 1 + 0.06 * Math.abs(Math.sin(a * 9));
          sp.setXYZ(i, sp.getX(i) * f, sp.getY(i) * f, sp.getZ(i) * f);
        }
        shell.geometry.computeVertexNormals();
        shell.rotation.set(-0.5, rand() * 6, 0);
        shell.position.set(x, y + 0.2, z);
        this.root.add(shadowed(shell));
        this.spots.shell = { x, y, z };
        break;
      }
    }

    // Yunque de Hefesto en el borde del cráter.
    const v = this.terrain.volcano;
    const rimX = v.x + v.r + 4, rimZ = v.z;
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.6, 0.6), new THREE.MeshStandardMaterial({ color: 0x3a3a3c, metalness: 1, roughness: 0.5 }));
    anvil.position.set(rimX, this.terrain.heightAt(rimX, rimZ) + 0.7, rimZ);
    this.root.add(shadowed(anvil));
    this.spots.anvil = { x: rimX, y: anvil.position.y, z: rimZ };
  }

  // ---------- Arquitectura ----------

  // Santuario: templo de columnas (Grecia, Roma) o círculo de piedras (el Norte).
  shrine(cx, cz, rot, opts = {}) {
    return REALM_ID === 'norse' ? this.stoneRing(cx, cz, rot, opts) : this.temple(cx, cz, rot, opts);
  }

  // Círculo de piedras alzadas con una piedra rúnica en el centro (vé, lugar sagrado).
  stoneRing(cx, cz, rot, { inscription } = {}) {
    const M = Assets.materials, r = rng(Math.round(cx * 13 + cz * 7));
    const g = new THREE.Group();
    const y = this.terrain.heightAt(cx, cz);
    g.position.set(cx, y, cz);
    g.rotation.y = rot;
    this.temples.push({ x: cx, z: cz, inscription: !!inscription });
    const n = 9, R = 7.5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, h = 2.6 + r() * 1.6;
      const lx = Math.cos(a) * R, lz = Math.sin(a) * R;
      const wy = this.terrain.heightAt(cx + lx * Math.cos(rot) + lz * Math.sin(rot), cz - lx * Math.sin(rot) + lz * Math.cos(rot)) - y;
      const st = new THREE.Mesh(lumpy(new THREE.BoxGeometry(1.0, h, 0.6, 2, 3, 2), 0.15, r), M.rock);
      st.position.set(lx, wy + h / 2 - 0.4, lz);
      st.rotation.set((r() - 0.5) * 0.12, -a + Math.PI / 2, (r() - 0.5) * 0.12);
      g.add(st);
      const w = new THREE.Vector3(lx, 0, lz).applyEuler(g.rotation).add(g.position);
      this.fixedCollider(RAPIER.ColliderDesc.cuboid(0.5, h / 2, 0.3), { x: w.x, y: y + wy + h / 2 - 0.4, z: w.z }, rot - a + Math.PI / 2);
    }
    const rs = runestone(r, inscription, 1.6);
    g.add(rs);
    g.userData.top = rs.userData.top;
    this.fixedCollider(RAPIER.ColliderDesc.cuboid(0.75, rs.userData.top / 2, 0.3), { x: cx, y: y + rs.userData.top / 2, z: cz }, rot);
    this.root.add(shadowed(g));
    return g;
  }

  temple(cx, cz, rot, { inscription, intact = false } = {}) {
    const M = Assets.materials;
    const g = new THREE.Group();
    const spacing = 2.8, n = 6, len = spacing * (n - 1) + 3, wid = 8;
    let y = Infinity;
    for (const dx of [-len / 2, len / 2]) for (const dz of [-wid / 2, wid / 2]) {
      const wx = cx + dx * Math.cos(rot) + dz * Math.sin(rot), wz = cz - dx * Math.sin(rot) + dz * Math.cos(rot);
      y = Math.min(y, this.terrain.heightAt(wx, wz));
    }
    g.position.set(cx, y, cz);
    g.rotation.y = rot;
    this.temples.push({ x: cx, z: cz, inscription: !!inscription });
    const local = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyEuler(g.rotation).add(g.position);

    // Estilóbato de tres escalones, hundido en el terreno.
    for (let i = 0; i < 3; i++) {
      const w = len + 2 - i, d = wid - i * 0.8, top = 0.35 * (i + 1);
      const step = new THREE.Mesh(new THREE.BoxGeometry(w, 3, d), M.marble);
      step.position.set(0, top - 1.5, 0);
      g.add(step);
      this.fixedCollider(RAPIER.ColliderDesc.cuboid(w / 2, 1.5, d / 2), local(0, top - 1.5, 0), rot);
    }
    const top = 1.05, colH = 6.5;
    const r = rng(Math.round(cx * 31 + cz * 17));
    const standing = [];
    for (const row of [-2.6, 2.6]) {
      for (let i = 0; i < n; i++) {
        const lx = -len / 2 + 1.5 + i * spacing;
        const broken = !inscription && !intact && r() < (row > 0 ? 0.3 : 0.55) || (inscription && row < 0 && i % 2 === 1);
        const h = broken ? 1.5 + r() * 4 : colH;
        const c = column({ h, broken });
        c.position.set(lx, top, row);
        g.add(c);
        this.fixedCollider(RAPIER.ColliderDesc.cylinder(h / 2, 0.55), local(lx, top + h / 2, row), rot);
        if (!broken && row > 0) standing.push(i);
      }
    }
    // Arquitrabe sobre la fila delantera (con inscripción si la hay).
    const archLen = spacing * (inscription ? 5 : 3) + 1.6;
    const archX = -len / 2 + 1.5 + spacing * (inscription ? 2.5 : 1.5);
    const arch = new THREE.Mesh(new THREE.BoxGeometry(archLen, 0.9, 1.6), M.marble);
    arch.position.set(archX, top + colH + 1.03, 2.6);
    g.add(arch);
    this.fixedCollider(RAPIER.ColliderDesc.cuboid(archLen / 2, 0.45, 0.8), local(archX, top + colH + 1.03, 2.6), rot);
    if (inscription) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(archLen * 0.8, 0.6), inscriptionMaterial(inscription));
      plate.position.set(archX, top + colH + 1.03, 2.6 + 0.81);
      g.add(plate);
    }
    // Tambores caídos.
    for (let i = 0; i < 3; i++) {
      const drum = new THREE.Mesh(shaftGeometry(0.55, 1.2 + r()), M.marble);
      drum.rotation.set(0, r() * Math.PI, Math.PI / 2);
      drum.position.set((r() - 0.5) * len, top + 0.5, wid / 2 + 1.5 + r() * 2);
      g.add(drum);
    }
    this.root.add(shadowed(g));
    return g;
  }

  ruinCluster(cx, cz, rand) {
    if (REALM_ID === 'norse') {
      // Piedras hincadas en barco (skibssætning): tumbas de reyes del mar.
      const n = 10 + Math.floor(rand() * 6), L = 7 + rand() * 5, W = 2.4 + rand(), rot = rand() * Math.PI;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2, lx = Math.cos(t) * L, lz = Math.sin(t) * W * (0.4 + 0.6 * Math.abs(Math.sin(t)));
        const x = cx + lx * Math.cos(rot) - lz * Math.sin(rot), z = cz + lx * Math.sin(rot) + lz * Math.cos(rot);
        const h = (Math.abs(Math.cos(t)) > 0.95 ? 2.4 : 0.9 + rand() * 0.6);
        const st = new THREE.Mesh(lumpy(new THREE.BoxGeometry(0.6, h, 0.45, 2, 3, 2), 0.12, rand), Assets.materials.rock);
        const y = this.terrain.heightAt(x, z);
        st.position.set(x, y + h / 2 - 0.25, z);
        st.rotation.set((rand() - 0.5) * 0.1, rot + t, (rand() - 0.5) * 0.1);
        this.root.add(shadowed(st));
      }
      return;
    }
    for (let i = 0; i < 3 + Math.floor(rand() * 3); i++) {
      const x = cx + (rand() - 0.5) * 9, z = cz + (rand() - 0.5) * 9;
      const broken = rand() < 0.75;
      const h = broken ? 1 + rand() * 4 : 6;
      const c = column({ h, broken, tilt: (rand() - 0.5) * 0.1 });
      const y = this.terrain.heightAt(x, z) - 0.4;
      c.position.set(x, y, z);
      this.root.add(c);
      this.fixedCollider(RAPIER.ColliderDesc.cylinder(h / 2, 0.55), { x, y: y + h / 2, z });
    }
  }

  // ---------- Vegetación y rocas ----------

  forest(rand) {
    const M = Assets.materials;
    const species = makeSpecies(rand);
    this.species = species;
    // Roca escaneada (rock_07), con la base algo enterrada. Tamaño ~ el de antes (2,2·s).
    const boulder = Assets.models.boulder;
    const rockGeo = boulder.geometry.clone().scale(2.4, 2.6, 2.4).translate(0, -0.3, 0);
    const kinds = [...Object.keys(species), 'rock'];
    const cells = new Map(); // "cx,cz" -> { especie: [items] }
    const push = (kind, it) => {
      const key = `${Math.floor(it.x / CELL)},${Math.floor(it.z / CELL)}`;
      if (!cells.has(key)) cells.set(key, Object.fromEntries(kinds.map((k) => [k, []])));
      cells.get(key)[kind].push(it);
      return it;
    };
    const v = this.terrain.volcano;
    this.obstacles = new Map();
    const mark = (it) => {
      const key = `${Math.floor(it.x / 8)},${Math.floor(it.z / 8)}`;
      if (!this.obstacles.has(key)) this.obstacles.set(key, []);
      this.obstacles.get(key).push(it);
    };
    for (let i = 0; i < Math.round(22000 * K * K); i++) {
      const p = this.findSpot(rand, 0.78, 2.5, 3);
      if (!p || p.y > TREE_LINE) continue;
      if (this.villages.some((vl) => Math.hypot(p.x - vl.x, p.z - vl.z) < vl.r)) continue;
      if (Math.hypot(p.x - v.x, p.z - v.z) < v.r + 8) continue; // nada dentro del cráter
      const { region } = regionAt(p.x, p.z);
      const f = region.flora;
      if (rand() < f.rocks * 0.12) {
        // En pendiente se entierra más, para que no asome el hueco de la base del escaneo.
        const s = 0.4 + rand() * 1.8, ny = this.terrain.normalAt(p.x, p.z).y;
        mark(push('rock', { ...p, y: p.y - (1 - ny) * s * 2.2, s }));
        continue;
      }
      // Maquia: arbustos bajos casi en todas partes menos en tierras quemadas.
      if (rand() < 0.3 * Math.min(1, region.lush + 0.25) && region.id !== 'hades') { push('shrub', { ...p, s: 0.7 + rand() * 0.7 }); continue; }
      if (rand() > f.density * 0.5) continue;
      let r = rand(), kind = 'olive';
      for (const [k, prob] of Object.entries(f.mix)) { if ((r -= prob) <= 0) { kind = k; break; } }
      // En costas y prados bajos, el pino es piñonero.
      if (kind === 'pine' && p.y < 25 && rand() < 0.6) kind = 'stonepine';
      mark(push(kind, { ...p, s: 0.75 + rand() * 0.55 }));
    }

    boulderLow().then((low) => { if (low) this.rockLow = low.clone().scale(2.4, 2.6, 2.4).translate(0, -0.3, 0); });
    for (const [key, items] of cells) {
      const [cx, cz] = key.split(',').map(Number);
      let cellRocks = null;
      const group = new THREE.Group();
      for (const kind of Object.keys(species)) {
        if (!items[kind].length) continue;
        const meshes = instanceSpecies(species[kind], items[kind], rand);
        for (const m of meshes) group.add(m);
        // Cada árbol recuerda su instancia y su collider: se puede sacudir y talar.
        items[kind].forEach((t, i) => { t.kind = kind; t.meshes = meshes; t.idx = i; });
        const col = species[kind].collider;
        if (col) for (const t of items[kind]) t.collider = this.fixedCollider(RAPIER.ColliderDesc.cylinder(col.h, col.r * t.s), { x: t.x, y: t.y + col.h, z: t.z });
      }
      if (items.rock.length) {
        const rm = instanced(rockGeo, boulder.material, items.rock, rand, 0);
        group.add(rm);
        cellRocks = rm;
        // Cada roca recuerda su instancia y su collider: se puede picar.
        items.rock.forEach((r, i) => {
          r.kind = 'rock'; r.meshes = [rm]; r.idx = i;
          if (r.s > 0.7) r.collider = this.fixedCollider(RAPIER.ColliderDesc.ball(r.s * 0.75), { x: r.x, y: r.y - 0.45 * r.s + 0.2, z: r.z });
        });
      }
      this.root.add(group);
      this.cells.push({ group, x: (cx + 0.5) * CELL, z: (cz + 0.5) * CELL, rocks: cellRocks, rockHi: rockGeo });
    }
  }
}

function instanced(geometry, material, items, rand, sink, stretchY = 1) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  items.forEach((it, i) => {
    q.setFromEuler(e.set((rand() - 0.5) * 0.15, rand() * Math.PI * 2, (rand() - 0.5) * 0.15));
    m.compose(new THREE.Vector3(it.x, it.y - sink * it.s, it.z), q, new THREE.Vector3(it.s, it.s * stretchY, it.s));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.setHSL(0, 0, 0.8 + rand() * 0.4));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function foliage(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
}

export function shaftGeometry(r, h) {
  const g = new THREE.CylinderGeometry(r * 0.86, r, h, 48, Math.max(1, Math.round(h * 2)), true);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const f = 1 - 0.05 * Math.pow(Math.abs(Math.cos(10 * Math.atan2(z, x))), 0.5); // 20 estrías dóricas
    p.setX(i, x * f);
    p.setZ(i, z * f);
    uv.setXY(i, uv.getX(i) * Math.PI * r, uv.getY(i) * h * 0.5);
  }
  g.computeVertexNormals();
  g.translate(0, h / 2, 0);
  return g;
}

function column({ r = 0.55, h = 6, broken = false, tilt = 0 }) {
  const M = Assets.materials;
  const g = new THREE.Group();
  g.add(new THREE.Mesh(shaftGeometry(r, h), M.marble));
  if (!broken) {
    const echinus = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.3, r * 0.86, 0.32, 32), M.marble);
    echinus.position.y = h + 0.16;
    const abacus = new THREE.Mesh(new THREE.BoxGeometry(r * 2.8, 0.26, r * 2.8), M.marble);
    abacus.position.y = h + 0.45;
    g.add(echinus, abacus);
  }
  g.rotation.z = tilt;
  return shadowed(g);
}

// Piedra rúnica: losa de granito con una banda de runas pintadas en rojo (como en
// Jelling). Las runas se dibujan a trazos (no dependen de ninguna fuente).
function runestone(rand, label = null, s = 1) {
  const g = new THREE.Group();
  const h = 2.1 * s, w = 1.0 * s;
  const geo = lumpy(new THREE.BoxGeometry(w, h, 0.4 * s, 2, 4, 1), 0.06, rand);
  geo.translate(0, h / 2, 0);
  const st = new THREE.Mesh(geo, Assets.materials.rock);
  g.add(st);
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const x = c.getContext('2d');
  x.strokeStyle = 'rgba(150,30,20,0.9)'; x.lineWidth = 5; x.lineCap = 'round';
  // Banda en forma de serpiente con runas dentro.
  x.beginPath(); x.moveTo(20, 240); x.bezierCurveTo(0, 120, 30, 20, 64, 14); x.bezierCurveTo(98, 20, 128, 120, 108, 240); x.stroke();
  const runes = [[[0, 0, 0, 1], [0, 0.3, 0.6, 0]], [[0, 0, 0, 1], [0, 0, 0.6, 0.3], [0.6, 0.3, 0, 0.6]], [[0.3, 0, 0.3, 1], [0, 0.25, 0.6, 0.55]], [[0, 0, 0, 1], [0.6, 0, 0.6, 1], [0, 0, 0.6, 0.5], [0.6, 0, 0, 0.5]], [[0.3, 0, 0.3, 1], [0.3, 0.15, 0, 0.4], [0.3, 0.15, 0.6, 0.4]]];
  x.lineWidth = 3.5;
  for (let i = 0; i < 6; i++) {
    const R = runes[Math.floor(rand() * runes.length)], ox = 46 + (i % 2) * 18, oy = 50 + i * 30;
    for (const [a, b, cc, d] of R) { x.beginPath(); x.moveTo(ox + a * 20, oy + b * 24); x.lineTo(ox + cc * 20, oy + d * 24); x.stroke(); }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, h * 0.92), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }));
  face.position.set(0, h * 0.5, 0.21 * s + 0.02);
  g.add(face);
  if (label) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.6, 0.36 * s), inscriptionMaterial(label, 512));
    plate.position.set(0, 0.35 * s, -0.22 * s - 0.02);
    plate.rotation.y = Math.PI;
    g.add(plate);
  }
  g.userData.top = h;
  return g;
}

// Letras cinceladas: texto oscuro sobre transparente, para superponer al mármol.
function inscriptionMaterial(text, width = 1024) {
  const c = document.createElement('canvas');
  c.width = width; c.height = 96;
  const ctx = c.getContext('2d');
  ctx.font = '600 64px "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = '14px';
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillText(text, width / 2 + 1, 51); // brillo del borde inferior del surco
  ctx.fillStyle = 'rgba(40,30,20,0.85)';
  ctx.fillText(text, width / 2, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
}

// Lechuza de Atenea (γλαυκῶπις): pequeña, atenta, casi escondida.
function owlMesh() {
  const g = new THREE.Group();
  const feathers = new THREE.MeshStandardMaterial({ color: 0x8a7558, roughness: 1 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), feathers);
  body.scale.set(1, 1.3, 0.9);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), feathers);
  head.position.y = 0.32;
  g.add(body, head);
  for (const x of [-0.07, 0.07]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd8b030, emissive: 0x4a3500 }));
    eye.position.set(x, 0.34, 0.13);
    g.add(eye);
  }
  return g;
}
