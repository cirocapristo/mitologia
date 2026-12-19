import * as THREE from 'three';
import { RAPIER } from '../physics/Physics.js';
import { Assets } from '../world/assets.js';
import { REGION_BY_ID, K } from '../world/regions.js';
import { figureModel, pose } from '../world/gods.js';
import { humanoid } from '../actors/models.js';
import { Gorgon } from '../actors/Gorgon.js';
import { Spartos } from '../actors/Spartos.js';
import { Harpy } from '../actors/Harpy.js';
import { rng } from '../world/noise.js';
import { REALM, NEXT_REALM, IS_GREEK } from '../realms/realm.js';
import { Portal } from './Portal.js';

// Historia principal: «La mirada de piedra».
// Euríale, la gorgona inmortal, quiere vengar a su hermana Medusa: ha
// petrificado a los trece dioses del Olimpo.
const CHAPTERS = [
  { n: 'Prólogo', title: 'Dioses de piedra' },
  { n: 'Capítulo I', title: 'Las armas de Perseo' },
  { n: 'Capítulo II', title: 'La isla de Sarpedón' },
  { n: 'Capítulo III', title: 'Euríale' },
  { n: 'Epílogo', title: 'El Olimpo despierta' },
];
const NEED_GODS = 3;

// Reliquias de Perseo: dónde están y quién las guarda.
const RELICS = [
  { item: 'ojo_grayas', region: 'hades', name: 'Ojo de las Grayas', take: 'Quitarles el ojo a las Grayas', graeae: true,
    after: 'Se lo arrebatas mientras se lo pasan, como hizo Perseo. Chillan: «¡La isla de Sarpedón, al suroeste, más allá de la costa!»',
    guards: (g, s) => ring(3, 6, s).map(([x, z]) => new Harpy(g, x, z)) },
  { item: 'escudo_espejo', region: 'athena', name: 'Escudo bruñido', take: 'Tomar el escudo bruñido de Atenea',
    after: 'Atenea se lo prestó a Perseo para que mirara a Medusa solo en su reflejo. Bloquea de cara a la Gorgona y se la devolverás.',
    guards: (g, s) => ring(4, 6, s).map(([x, z]) => new Spartos(g, x, z, { emerge: true })) },
  { item: 'harpe', region: 'hermes', name: 'Harpe de Hermes', take: 'Tomar la harpe de adamante',
    after: 'La hoz que hiere a los inmortales. Con ella Perseo cortó la cabeza de Medusa.',
    guards: (g, s) => [...ring(2, 7, s).map(([x, z]) => new Harpy(g, x, z)), ...ring(3, 5, s).map(([x, z]) => new Spartos(g, x, z, { emerge: true }))] },
];

function ring(n, r, c) {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + 0.3; return [c.x + Math.cos(a) * r, c.z + Math.sin(a) * r]; });
}

function relicMesh(item) {
  const g = new THREE.Group();
  if (item === 'ojo_grayas') {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), new THREE.MeshStandardMaterial({ color: 0xf0ece0, roughness: 0.2 }));
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 10), new THREE.MeshStandardMaterial({ color: 0x5aa08a, emissive: 0x1a4a3a, roughness: 0.2 }));
    iris.position.z = 0.11; iris.scale.z = 0.5;
    g.add(eye, iris);
  } else if (item === 'escudo_espejo') {
    const pts = [[0.001, 0.07], [0.2, 0.06], [0.36, 0.025], [0.42, 0], [0.43, -0.015]].map(([x, y]) => new THREE.Vector2(x, y));
    const sh = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), new THREE.MeshStandardMaterial({ color: 0xf4f0e8, metalness: 1, roughness: 0.05, envMapIntensity: 2 }));
    sh.rotation.x = Math.PI / 2;
    g.add(sh);
  } else {
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.lineTo(0.03, 0.55); s.quadraticCurveTo(0.35, 0.85, 0.15, 0.95); s.quadraticCurveTo(0.25, 0.75, 0.0, 0.62); s.lineTo(-0.03, 0); s.closePath();
    const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.015, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0xd8e0f0, metalness: 1, roughness: 0.15 }));
    blade.position.y = -0.45;
    g.add(blade);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export class Story {
  constructor(game) {
    this.game = game;
    this.chapter = 0;
    this.boss = null;
    this.warnedIsle = false;
    const P = game.props, T = game.terrain, rand = rng(1313);
    const scene = game.renderer.scene;
    if (!IS_GREEK) {
      // Roma y el Norte: sin reliquias ni gorgona; solo los trece dioses.
      this.relics = [];
      this.isle = { x: 1e9, z: 1e9 };
      return;
    }
    // Santuarios de las reliquias.
    this.relics = RELICS.map((r) => {
      const c = REGION_BY_ID[r.region].center;
      const near = r.item === 'escudo_espejo' && P.spots.acropolis ? [P.spots.acropolis.x, P.spots.acropolis.z] : c;
      const p = P.findSpot(rand, 0.92, 3, 300, near, (r.item === 'escudo_espejo' ? 45 : 120) * K) ?? P.findSpot(rand, 0.85, 3, 200, c, 180 * K);
      const grp = new THREE.Group();
      grp.position.set(p.x, p.y, p.z);
      const mesh = relicMesh(r.item);
      if (r.graeae) {
        // Las tres Grayas, encorvadas alrededor de una hoguera, pasándose el ojo.
        const hag = { look: { model: 'anciana', skin: 0x9a9088, cloth: 0x5a5650, cape: 0x3a3834, hair: 'long', hairColor: 0xb8b4ac, female: true, robe: true }, chest: 'cloth', pose: [-1.2, 0.3, -0.9, -0.3, -0.2, -0.6] };
        r.hags = [];
        for (let i = 0; i < 3; i++) {
          const rig = figureModel(hag);
          const a = (i / 3) * Math.PI * 2;
          rig.root.position.set(Math.cos(a) * 1.4, 0.9, Math.sin(a) * 1.4);
          rig.root.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
          rig.root.scale.setScalar(0.9);
          for (const e of rig.eyes) e.visible = false; // no tienen ojos propios
          grp.add(rig.root);
          r.hags.push(rig);
        }
        const fire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 8), new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.85 }));
        fire.position.y = 0.45;
        grp.add(fire);
        r.fire = fire;
        mesh.position.set(0, 1.6, 0);
      } else {
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.1, 16), Assets.materials.marble);
        ped.position.y = 0.55;
        ped.castShadow = ped.receiveShadow = true;
        grp.add(ped);
        mesh.position.y = 1.75;
        P.fixedCollider(RAPIER.ColliderDesc.cylinder(0.55, 0.6), { x: p.x, y: p.y + 0.55, z: p.z });
      }
      grp.add(mesh);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 400, 10, 1, true), new THREE.MeshBasicMaterial({
        color: 0xb88aff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
      }));
      beam.position.y = 200;
      beam.visible = false;
      grp.add(beam);
      scene.add(grp);
      return { ...r, x: p.x, y: p.y, z: p.z, grp, mesh, beam, taken: false, guarded: false };
    });
    this.buildIsle(rand);
  }

  // Isla de Sarpedón: víctimas petrificadas, columnas rotas y la guarida.
  buildIsle(rand) {
    const T = this.game.terrain, c = REGION_BY_ID.gorgons.center;
    this.isle = { x: c[0], z: c[1] };
    const stone = Assets.materials.marble.clone();
    stone.color.set(0x9a9890);
    const poses = [[-2.4, 0.3, -0.4, -1.8, -0.5, -0.2], [-1.4, 0.2, -0.3, -0.3, -0.2, -1.3], [-0.6, 0.6, -1.2, -1.6, -0.2, -0.4]];
    for (let i = 0; i < 9; i++) {
      const a = rand() * Math.PI * 2, r = 12 + rand() * 45;
      const x = c[0] + Math.cos(a) * r, z = c[1] + Math.sin(a) * r, y = T.heightAt(x, z);
      if (y < 1) continue;
      const rig = humanoid('hero', { model: rand() < 0.5 ? 'hombre' : 'joven', hair: 'curls', beard: rand() < 0.6 ? 'short' : 'none' });
      for (const m of rig.parts.hair) m.visible = rand() < 0.4;
      for (const m of [...rig.parts.helm, ...rig.parts.crest]) m.visible = !rig.parts.hair[0].visible;
      rig.bow.visible = rig.axe.visible = rig.shield.visible = false;
      const pz = poses[i % 3];
      rig.armR.rotation.set(pz[0], 0, pz[1]); rig.elbowR.rotation.x = pz[2];
      rig.armL.rotation.set(pz[3], 0, pz[4]); rig.elbowL.rotation.x = pz[5];
      rig.legL.rotation.x = -0.4; rig.legR.rotation.x = 0.3; rig.torso.rotation.x = -0.15;
      rig.root.traverse((o) => { if (o.isMesh) o.material = stone; });
      rig.root.position.set(x, y + 0.88, z);
      rig.root.rotation.y = Math.atan2(c[0] - x, c[1] - z) + Math.PI + (rand() - 0.5); // huyendo de la guarida
      this.game.renderer.scene.add(rig.root);
    }
    for (let i = 0; i < 7; i++) {
      const a = rand() * Math.PI * 2, r = 8 + rand() * 18;
      const x = c[0] + Math.cos(a) * r, z = c[1] + Math.sin(a) * r, y = T.heightAt(x, z);
      const h = 1 + rand() * 4;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, h, 14), stone);
      const fallen = rand() < 0.3;
      col.position.set(x, fallen ? y + 0.4 : y + h / 2 - 0.2, z);
      col.rotation.z = fallen ? Math.PI / 2 : (rand() - 0.5) * 0.15;
      col.castShadow = col.receiveShadow = true;
      this.game.renderer.scene.add(col);
    }
  }

  begin() {
    if (!IS_GREEK) { const I = REALM.intro; this.game.hud.dialog(REALM.title, I[0], I[1], I[2], I[3], ''); return; }
    this.game.hud.dialog('ΜΥΘΟΣ', 'Prólogo', 'La mirada de piedra',
      'Euríale, la gorgona inmortal, nunca perdonó a los dioses que ayudaron a Perseo a matar a su hermana Medusa. Una noche subió al Olimpo y los miró a todos a los ojos. Ahora los trece son estatuas en sus altares. Gánate su favor: donde hay fe, el mármol cede.',
      `Libera a ${NEED_GODS} dioses para empezar`);
  }

  freedGods() {
    return this.game.props.altars.filter((a) => a.god).length;
  }

  goal() {
    const n = this.freedGods();
    if (this.portal) return this.portal.mode === 'portal' ? `Cruza el portal: ${REALM.portal.dest}` : 'Los tres mundos son libres';
    if (!IS_GREEK) return REALM.goal(n);
    switch (this.chapter) {
      case 0: return `Libera a ${NEED_GODS} dioses completando sus misiones: ${Math.min(this.freedGods(), NEED_GODS)}/${NEED_GODS}`;
      case 1: return this.relics.map((r) => `${r.taken ? '✓' : '·'} ${r.name}`).join('   ');
      case 2: return 'Llama a Pegaso (F) y vuela a la isla, al suroeste';
      case 3: return 'Derrota a Euríale';
      default: return `Dioses libres: ${this.freedGods()}/13 · La isla es tuya`;
    }
  }

  target() {
    if (this.portal) return this.portal.target();
    if (this.chapter === 1) {
      const p = this.game.player.pos;
      let best = null, bd = Infinity;
      for (const r of this.relics) {
        if (r.taken) continue;
        const d = Math.hypot(r.x - p.x, r.z - p.z);
        if (d < bd) { bd = d; best = r; }
      }
      return best;
    }
    if (this.chapter === 2 || this.chapter === 3) return this.boss && !this.boss.dead ? this.boss.pos : this.isle;
    return null;
  }

  advance(to) {
    this.chapter = to;
    const g = this.game, ch = CHAPTERS[to];
    if (to === 1) {
      g.hud.dialog('Atenea', 'Los dioses liberados', ch.title,
        'Fue Euríale, la hermana de Medusa. Es inmortal: el bronce no la hiere. Necesitarás lo mismo que Perseo: el ojo de las Grayas para encontrarla, mi escudo bruñido para devolverle la mirada y la harpe de Hermes para herirla.',
        'Reúne las tres reliquias (haces de luz violeta)');
    } else if (to === 2) {
      g.hud.toast(`${ch.n}: ${ch.title}`, 'Tienes las armas de Perseo. La gorgona espera en su isla, más allá del mar.', 6);
      g.discoveredRegions.add('gorgons');
    } else if (to === 3) {
      g.hud.toast(`${ch.n}: ${ch.title}`, 'Las estatuas de la isla te miran. Algunas aún tienen cara de sorpresa.', 5);
    } else if (to === 4) {
      g.hud.dialog('Zeus', 'Padre de dioses y hombres', 'El Olimpo despierta',
        'Euríale vuelve a ser piedra, esta vez para siempre: su propia mirada la ha vencido. El mármol se resquebraja en todos los altares. Ningún mortal había hecho tanto por nosotros desde Heracles… y a él le dimos un sitio en el Olimpo. Piénsatelo.',
        'Los trece dioses vuelven a la vida');
      // Despiertan uno tras otro.
      this.wakeQueue = g.props.altars.filter((a) => !a.god).map((a) => a.region.id);
      this.wakeT = 2;
    }
  }

  take(r) {
    const g = this.game;
    r.taken = true;
    r.mesh.visible = false;
    r.beam.visible = false;
    g.inventory.add(r.item, 1, true);
    g.hud.toast(r.name, r.after, 6);
    if (r.graeae) g.discoveredRegions.add('gorgons');
    if (this.relics.every((x) => x.taken)) this.advance(2);
  }

  nearestRelic(p) {
    if (this.chapter !== 1) return null;
    return this.relics.find((r) => !r.taken && Math.hypot(r.x - p.x, r.z - p.z) < (r.graeae ? 3.5 : 2.6)) ?? null;
  }

  spawnShades(s, n) {
    if (!s) return;
    for (const [x, z] of ring(n, 5, s)) new Spartos(this.game, x, z, { emerge: true, variant: 'shade' });
  }

  onKill(e) {
    if (e === this.boss) {
      this.game.hud.toast('Euríale ha caído', 'Inmortal, pero no invulnerable a sí misma.', 6);
      this.advance(4);
    }
  }

  update(dt) {
    const g = this.game, p = g.player.pos;
    if (IS_GREEK && this.chapter === 0 && this.freedGods() >= NEED_GODS) this.advance(1);
    // Los trece libres (y despiertos): portal al mundo siguiente, o el final.
    if (!this.portal && this.freedGods() >= 13 && !this.wakeQueue?.length && !g.hud.dialogOpen) {
      this.portalT = (this.portalT ?? 2.5) - dt;
      if (this.portalT <= 0) this.portal = new Portal(g, NEXT_REALM ? 'portal' : 'ending');
    }
    this.portal?.update(dt);
    for (const r of this.relics) {
      r.beam.visible = this.chapter === 1 && !r.taken;
      r.mesh.rotation.y += dt * 1.2;
      if (r.fire) r.fire.scale.y = 1 + Math.sin(performance.now() / 110) * 0.15;
      // Los guardianes aparecen al acercarte por primera vez.
      if (this.chapter === 1 && !r.guarded && !r.taken && Math.hypot(r.x - p.x, r.z - p.z) < 30) {
        r.guarded = true;
        r.guards(g, r);
        g.hud.floatText(p, `¡Guardianes de la reliquia!`);
      }
      if (r.hags) r.hags.forEach((h, i) => pose(h, { pose: [-1.2, 0.3, -0.9, -0.3, -0.2, -0.6] }, performance.now() / 1000 + i * 2, 1));
    }
    const di = Math.hypot(p.x - this.isle.x, p.z - this.isle.z);
    if (di < 110) {
      if (this.chapter < 2 && !this.warnedIsle) {
        this.warnedIsle = true;
        g.hud.toast('Una voz sisea entre las rocas', '«Sin las armas de Perseo solo serás una estatua más en mi jardín.»', 5);
      }
      if (this.chapter === 2) {
        this.boss = new Gorgon(g, this.isle.x + 4, this.isle.z + 4);
        this.boss.snapshot();
        this.advance(3);
      }
    }
    if (this.wakeQueue?.length) {
      this.wakeT -= dt;
      if (this.wakeT <= 0) { this.wakeT = 0.8; g.props.awaken(this.wakeQueue.shift()); }
    }
    g.hud.storyTracker(IS_GREEK ? CHAPTERS[this.chapter] : { n: REALM.name, title: REALM.intro[1] }, this.goal());
  }
}
