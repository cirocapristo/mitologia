import * as THREE from 'three';
import { hideRealLegs } from './realHuman.js';
import { Enemy } from './Enemy.js';
import { Motor } from './Motor.js';
import { humanoid, animateHumanoid, collectMaterials } from './models.js';
import { meleeSweep } from '../combat/melee.js';
import { Spartos } from './Spartos.js';
import { wing } from './Pegasus.js';
import { Assets } from '../world/assets.js';
import { scaleTexture, tiled } from './sculpt.js';

const SCALE = 1.6;

// Euríale, la gorgona inmortal, hermana de Medusa. Cuerpo de mujer, cola de
// serpiente, alas de oro y serpientes por cabellos.
// · Su MIRADA petrifica: aparta la vista (gira la cámara) o bloquea con el
//   escudo bruñido de cara a ella para devolvérsela: entonces es ella la que se
//   vuelve piedra unos segundos y la harpe la hiere de verdad.
export class Gorgon extends Enemy {
  constructor(game, x, z) {
    super(game, { x, z, maxHp: 1100, aggroRange: 45, leashRange: 140, drops: { obol: [40, 60], ambrosia: 1 } });
    this.isBoss = true;
    this.name = 'Euríale';
    this.radius = 0.4 * SCALE;
    const y = game.terrain.heightAt(x, z) + 0.95 * SCALE;
    this.motor = new Motor(game, this, { x, y, z, radius: 0.4 * SCALE, halfHeight: 0.55 * SCALE });
    this.body = this.motor.body;
    this.rig = gorgonModel();
    this.rig.root.scale.setScalar(SCALE);
    this.object3d = this.rig.root;
    game.renderer.scene.add(this.object3d);
    this.gazeCd = 6;
    this.summoned = false;
    this.phase = 0;
    this.snapshot();
  }

  modifyDamage(hit) {
    const g = this.game;
    if (!g.inventory.count('harpe')) {
      if (!this._warned) { this._warned = true; g.hud.toast('Es inmortal', 'El bronce rebota en sus escamas. Solo la harpe de adamante puede herirla.', 4); }
      return 0;
    }
    if (this.state === 'stone') { hit.crit = true; return hit.amount * 2.6; }
    if (!this._hint) { this._hint = true; g.hud.floatText(this.pos, 'Apenas la arañas: devuélvele su mirada'); }
    return hit.amount * 0.35;
  }

  stagger(t) {
    if (this.state === 'stone' || this.state === 'gaze') return;
    if (t >= 1.4) super.stagger(0.5);
  }

  think(dt) {
    const m = this.motor, g = this.game;
    this.target = this.pickTarget();
    const d = this.target ? this.distTo(this.target) : Infinity;
    let speed = 0;
    this.gazeCd -= dt;
    if (!this.summoned && this.hp < this.maxHp * 0.5) {
      // Las estatuas de sus víctimas se levantan a defenderla.
      this.summoned = true;
      const p = this.pos;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        new Spartos(g, p.x + Math.cos(a) * 7, p.z + Math.sin(a) * 7, { emerge: true, variant: 'shade' });
      }
      g.hud.toast('¡Sus víctimas se levantan!', 'Los petrificados obedecen todavía a su mirada.', 4);
    }
    switch (this.state) {
      case 'idle':
        if (this.target) {
          this.setState('chase');
          g.hud.toast('Euríale', '«Perseo mató a mi hermana dormida. Yo no duermo nunca.»', 6);
        }
        break;
      case 'chase':
        if (!this.target) { this.setState('idle'); break; }
        this.faceTarget(dt, 3);
        speed = 5;
        if (this.gazeCd <= 0 && d < 40) {
          this.setState('gaze');
          if (!g.flags.gazeHint) {
            g.flags.gazeHint = true;
            g.hud.toast('¡Sus ojos se encienden!', 'No la mires: gira la cámara. O bloquea de cara a ella con el escudo bruñido.', 5);
          } else g.hud.floatText(this.pos, '¡La mirada!');
        } else if (d < 4.2) this.setState('windup');
        break;
      case 'gaze':
        this.faceTarget(dt, 5);
        if (this.stateT > 1.9) { this.resolveGaze(); }
        break;
      case 'windup':
        this.faceTarget(dt, 3);
        if (this.stateT > 0.55) this.setState('strike');
        break;
      case 'strike':
        if (!this.struck && this.stateT > 0.1) {
          this.struck = true;
          meleeSweep(g, this, { range: 4.2, arcDeg: 150, damage: 24, knockback: 12, height: 2.6 });
        }
        if (this.stateT > 0.45) { this.struck = false; this.setState('recover'); }
        break;
      case 'recover':
        if (this.stateT > 0.8) this.setState('chase');
        break;
      case 'stone':
        if (this.stateT > 5.5) { this.setStone(false); this.setState('chase'); }
        break;
      case 'stunned':
        if (this.stateT > this.stunT) this.setState('chase');
        break;
    }
    m.vel.x = Math.sin(this.yaw) * speed + this.knock.x * 0.2;
    m.vel.z = Math.cos(this.yaw) * speed + this.knock.z * 0.2;
    m.move(dt);
    this.phase += dt * (1.5 + speed * 0.6);
  }

  // Al acabar de cargar la mirada: ¿la devuelves, la esquivas o te petrifica?
  resolveGaze() {
    const g = this.game, pl = g.player, p = this.pos, q = pl.pos;
    this.gazeCd = 8 + Math.random() * 3;
    const d = this.distTo(pl);
    if (d > 45 || pl.dead) { this.setState('chase'); return; }
    const tx = (p.x - q.x) / (d || 1), tz = (p.z - q.z) / (d || 1);
    const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw);
    const cy = g.cameraRig.yaw, cx = -Math.sin(cy), cz = -Math.cos(cy); // la cámara mira hacia -(sin, cos)
    const facing = fx * tx + fz * tz > 0.4;
    const looking = cx * tx + cz * tz > 0.25;
    if (pl.blocking && facing && g.inventory.count('escudo_espejo')) {
      g.effects.sparks(new THREE.Vector3(q.x, q.y + 1, q.z), 0xe8ffe8, 30);
      g.cameraRig.shake(0.4);
      g.hud.toast('¡Reflejada!', 'Euríale se ve en el escudo bruñido… y se convierte en piedra.', 3);
      this.setStone(true);
      this.setState('stone');
    } else if (looking) {
      pl.petrify(2.6);
      pl.takeDamage({ amount: 18, from: this, kind: 'gaze' });
      g.hud.toast('Te has convertido en piedra', 'Como tantos antes que tú. Aparta la vista o usa el escudo.', 3);
      this.setState('recover');
    } else {
      g.hud.floatText(q, 'No la has mirado');
      this.setState('chase');
    }
  }

  setStone(on) {
    const marble = Assets.materials.marble;
    this.object3d.traverse((o) => {
      if (!o.isMesh) return;
      if (on) { o.userData.mat ??= o.material; o.material = marble; } else if (o.userData.mat) o.material = o.userData.mat;
    });
  }

  // La estatua de Euríale se queda en la isla como trofeo.
  destroy() {
    const statue = this.object3d;
    super.destroy();
    if (!this.petrified) return;
    if (statue && !statue.parent) this.game.renderer.scene.add(statue);
    statue.visible = true;
  }

  updateDead() {
    if (!this.petrified) {
      // Vencida por su propio reflejo: queda como estatua para siempre.
      this.petrified = true;
      this.setStone(true);
      this.rig.glow.material.opacity = 0;
    }
    this.motor.vel.x = this.motor.vel.z = 0;
    this.motor.move(1 / 60);
  }

  sync(alpha) {
    super.sync(alpha);
    const st = this.state, r = this.rig, t = performance.now() / 1000;
    if (st === 'stone' || this.petrified) return; // estatua: pose congelada
    const atk = st === 'windup' ? { t: this.stateT / 0.55 * 0.3, variant: 0 }
      : st === 'strike' ? { t: 0.3 + this.stateT / 0.45 * 0.7, variant: 0 } : null;
    animateHumanoid(r, { move: 0, phase: 0, attack: atk, hurt: this.hurtAnim * 0.3, dead: this.dead ? Math.min(1, this.deadT) : 0 });
    // Cola: ondula como una serpiente.
    r.tail.forEach((s, i) => { s.rotation.y = Math.sin(this.phase * 1.4 - i * 0.55) * 0.28; });
    r.snakes.forEach((s, i) => { s.rotation.z = Math.sin(t * 4 + i) * 0.25; s.rotation.x = Math.cos(t * 3.3 + i * 1.7) * 0.2; });
    for (const w of r.wings) {
      // Alas medio plegadas, en hoz, que se abren al lanzar la mirada.
      const f = st === 'gaze' ? 0.15 : 0.45, s = w.side;
      // Plano del ala hacia delante (se ve de frente, no de canto) y alzada en V.
      w.root.rotation.order = 'YXZ';
      w.root.rotation.set(1.25, s * 0.35, s * (Math.sin(t * 2) * 0.1 + (st === 'gaze' ? 0.75 : 0.55)));
      if (w.segs) {
        w.segs[1].rotation.y = s * f * 1.6;
        w.segs[2].rotation.y = -s * f * 1.2;
        for (const m of w.feathers ?? []) m.morphTargetInfluences[0] = f * 0.5;
      }
    }
    // Mirada: los ojos y un halo verde que crecen mientras carga.
    const k = st === 'gaze' ? Math.min(1, this.stateT / 1.9) : 0;
    for (const e of r.eyes) e.material.emissive.setRGB(0.6 + k * 4, 1.2 + k * 5, 0.3 + k);
    r.glow.material.opacity = k * 0.9;
    r.glow.scale.setScalar(0.3 + k * 0.7);
    if (st === 'gaze') r.torso.rotation.x = -0.15;
  }
}

function gorgonModel() {
  const rig = humanoid('hero', { model: 'hipolita', skinTint: 1, skin: 0x6a9a52, cloth: 0x2a3a2a, cape: 0x1a2a1a, hair: 'short', hairColor: 0x2e4a24, female: true, robe: false, eyeColor: 0x9aff6a });
  const P = rig.parts;
  for (const m of [...P.helm, ...P.crest, ...P.greaves, ...P.shoulders]) m.visible = false;
  for (const m of P.hair) m.visible = !rig.real; // con cuerpo realista, solo serpientes
  if (rig.real) { hideRealLegs(rig); if (rig.skirt) rig.skirt.visible = false; }
  for (const m of P.chest) m.material = new THREE.MeshStandardMaterial({ color: 0x8a7a3a, metalness: 0.6, roughness: 0.45 }); // peto de escamas de bronce
  rig.weapon.visible = rig.axe.visible = rig.bow.visible = rig.shield.visible = rig.shieldArm.visible = false;
  rig.legL.visible = rig.legR.visible = false;
  // Cola de serpiente que sale de las caderas y se arrastra detrás.
  const sc = tiled(scaleTexture(), 3, 2);
  const scale = new THREE.MeshStandardMaterial({ color: 0x4a6a3a, roughness: 0.45, metalness: 0.15, map: sc, bumpMap: sc, bumpScale: 1.2 });
  const belly = new THREE.MeshStandardMaterial({ color: 0xb8b070, roughness: 0.6 });
  rig.tail = [];
  let parent = rig.hips;
  for (let i = 0; i < 14; i++) {
    const seg = new THREE.Group();
    const r = 0.2 * (1 - i / 16);
    seg.position.set(0, i === 0 ? -0.35 : 0, i === 0 ? 0 : -0.22);
    if (i === 0) seg.rotation.x = -1.2;
    if (i === 1) seg.rotation.x = 1.2 - 0.0;
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), scale);
    m.scale.set(1, 0.85, 2.3); // segmentos solapados: un solo cuerpo continuo
    m.castShadow = true;
    const b = new THREE.Mesh(new THREE.SphereGeometry(r * 0.9, 10, 6), belly);
    b.scale.set(0.9, 0.6, 2.2);
    b.position.y = -r * 0.35;
    seg.add(m, b);
    parent.add(seg);
    parent = seg;
    rig.tail.push(seg);
  }
  // Serpientes por cabellos.
  const snakeMat = new THREE.MeshStandardMaterial({ color: 0x3e6a2a, roughness: 0.4 });
  rig.snakes = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, el = 0.35 + (i % 3) * 0.25;
    const g = new THREE.Group();
    g.position.set(Math.cos(a) * 0.1 * Math.cos(el), 0.06 + Math.sin(el) * 0.08, Math.sin(a) * 0.1 * Math.cos(el) - 0.02);
    g.rotation.y = -a + Math.PI / 2;
    const pts = [];
    for (let k = 0; k <= 8; k++) pts.push(new THREE.Vector3(Math.sin(k * 0.9) * 0.025, Math.sin(el) * k * 0.012, k * 0.022));
    const body = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.01, 5), snakeMat);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), snakeMat);
    head.position.copy(pts[8]);
    head.scale.set(1, 0.7, 1.5);
    g.add(body, head);
    if (rig.real) { g.scale.setScalar(1.45); g.position.multiplyScalar(1.12); g.position.y -= 0.01; }
    rig.head.add(g);
    rig.snakes.push(g);
  }
  // Alas de oro.
  rig.wings = [];
  for (const side of [-1, 1]) {
    const w = wing(side, 0xc8a050, 0xe8c070, { metalness: 0.7, roughness: 0.35 });
    w.root.scale.setScalar(0.45);
    w.root.position.set(side * 0.1, 0.62, -0.15);
    w.root.rotation.y = side * 0.4;
    rig.torso.add(w.root);
    rig.wings.push({ ...w, side });
  }
  // Halo de la mirada.
  const gc = document.createElement('canvas');
  gc.width = gc.height = 64;
  const gx = gc.getContext('2d'), gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), color: 0x9aff6a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.position.set(0, 0.02, 0.15);
  rig.head.add(glow);
  rig.glow = glow;
  rig.materials = collectMaterials(rig.root);
  return rig;
}
