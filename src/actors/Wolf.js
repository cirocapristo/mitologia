import * as THREE from 'three';
import { loft, furMaterial, paint } from './sculpt.js';
import { Enemy } from './Enemy.js';
import { Motor } from './Motor.js';
import { collectMaterials } from './models.js';

// Lobos de Licaón. El rey de Arcadia sirvió carne humana a Zeus para ver si
// de verdad era un dios; Zeus lo convirtió en lobo, y a sus hijos con él.
// Cazan en manada: te rodean y se turnan para lanzarse. El agazapo avisa.
export class Wolf extends Enemy {
  constructor(game, x, z, pack = null, { alpha = false } = {}) {
    super(game, { x, z, maxHp: alpha ? 90 : 40, aggroRange: 26, leashRange: 70, drops: { obol: [1, 3], ambrosia: 0.12 } });
    this.alpha = alpha;
    this.name = alpha ? 'Licaón' : 'Lobo';
    this.isBoss = false;
    this.radius = 0.4;
    const y = game.terrain.heightAt(x, z) + 0.65;
    this.motor = new Motor(game, this, { x, y, z, radius: 0.4, halfHeight: 0.2 });
    this.body = this.motor.body;
    this.rig = wolfModel(alpha);
    this.object3d = this.rig.root;
    game.renderer.scene.add(this.object3d);
    this.pack = pack ?? [];
    this.pack.push(this);
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.phase = Math.random() * 6;
    this.attackCd = 0.5 + Math.random() * 1.5;
    this.yaw = Math.random() * Math.PI * 2;
    this.snapshot();
  }

  // Si uno te ve, te ve toda la manada.
  pickTarget() {
    const t = super.pickTarget();
    if (t || this.target) return t;
    const pl = this.game.player;
    if (!pl.dead && this.pack.some((w) => w !== this && !w.dead && w.target === pl) && this.distTo(pl) < 60) return pl;
    return null;
  }

  think(dt) {
    const m = this.motor, g = this.game;
    const had = this.target;
    this.target = this.pickTarget();
    if (this.target && !had && this.alpha && !g.flags.lycaon) {
      g.flags.lycaon = true;
      g.hud.toast('Aúllan los lobos de Licaón', 'Sirvió carne humana a Zeus para ponerlo a prueba. Ahora caza a cuatro patas.', 5);
    }
    let speed = 0;
    this.attackCd -= dt;
    const d = this.target ? this.distTo(this.target) : Infinity;
    switch (this.state) {
      case 'idle':
        if (this.target) { this.setState('chase'); break; }
        // Merodea despacio cerca de su cubil.
        this.wanderT -= dt;
        if (this.wanderT <= 0) {
          this.wanderT = 3 + Math.random() * 5;
          this.wanderTo = Math.random() < 0.6 ? { x: this.home.x + (Math.random() - 0.5) * 16, z: this.home.z + (Math.random() - 0.5) * 16 } : null;
        }
        if (this.wanderTo) {
          const dx = this.wanderTo.x - this.pos.x, dz = this.wanderTo.z - this.pos.z;
          if (Math.hypot(dx, dz) > 1.5) { this.turnTo(Math.atan2(dx, dz), dt, 3); speed = 1.6; } else this.wanderTo = null;
        }
        break;
      case 'chase': {
        if (!this.target) { this.setState('idle'); break; }
        const p = this.pos, q = this.target.pos;
        const to = Math.atan2(q.x - p.x, q.z - p.z);
        // Solo uno ataca a la vez; el resto rodea a 4-5 m.
        const attackers = this.pack.filter((w) => !w.dead && (w.state === 'crouch' || w.state === 'lunge')).length;
        if (d > 7) { this.turnTo(to, dt, 6); speed = 7.5; } else if (this.attackCd <= 0 && attackers < 1 && (d > 5 || this.mayAttack(1.6))) {
          // Le toca: se acerca de frente y se agazapa a 4 m.
          this.turnTo(to, dt, 8);
          speed = 6;
          if (d < 4.2 && this.mayAttack(1.6)) this.setState('crouch');
        } else {
          // Circular alrededor de la presa.
          const ring = d < 4 ? to + Math.PI * 0.75 * this.side : to + Math.PI * 0.5 * this.side;
          this.turnTo(ring, dt, 6);
          speed = 4.2;
          if (Math.random() < dt * 0.3) this.side *= -1;
        }
        break;
      }
      case 'crouch': // agazapado: el aviso
        this.faceTarget(dt, 8);
        if (!this.target) { this.setState('idle'); break; }
        if (this.stateT > 0.5) { this.bit = false; this.setState('lunge'); }
        break;
      case 'lunge': {
        speed = this.stateT < 0.4 ? 12 : 3;
        const pl = g.player;
        if (!this.bit && !pl.dead && this.distTo(pl) < 1.5 && Math.abs(this.pos.y - pl.pos.y) < 1.6) {
          this.bit = true;
          pl.takeDamage({ amount: this.alpha ? 14 : 8, from: this, dir: { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }, knockback: 6, kind: 'melee' });
        }
        if (this.stateT > 0.6) { this.attackCd = 1.5 + Math.random() * 2; this.side = Math.random() < 0.5 ? -1 : 1; this.setState('chase'); }
        break;
      }
      case 'stunned':
        if (this.stateT > this.stunT) this.setState('chase');
        break;
    }
    m.vel.x = Math.sin(this.yaw) * speed + this.knock.x;
    m.vel.z = Math.cos(this.yaw) * speed + this.knock.z;
    m.move(dt);
    this.speed = speed;
    this.phase += dt * (2 + speed * 1.7);
  }

  turnTo(a, dt, rate) {
    let dd = a - this.yaw;
    dd = Math.atan2(Math.sin(dd), Math.cos(dd));
    this.yaw += Math.max(-rate * dt, Math.min(rate * dt, dd));
  }

  updateDead() {
    this.motor.vel.x = this.motor.vel.z = 0;
    this.motor.move(1 / 60);
  }

  sync(alpha) {
    super.sync(alpha);
    const r = this.rig, run = Math.min(1, (this.speed ?? 0) / 7);
    const gallop = run > 0.5;
    r.legs.forEach((l, i) => {
      const front = i < 2, off = gallop ? (front ? 0 : Math.PI * 0.6) + (i % 2) * 0.4 : (i % 2 ? Math.PI : 0) + (front ? 0 : Math.PI / 2);
      l.rotation.x = Math.sin(this.phase + off) * (0.2 + run * 0.6);
    });
    r.body.rotation.x = gallop ? Math.sin(this.phase) * 0.08 : 0;
    const crouch = this.state === 'crouch' ? Math.min(1, this.stateT * 4) : 0;
    r.body.position.y = r.baseY - crouch * 0.14;
    r.head.rotation.x = crouch * 0.35 + (this.state === 'lunge' ? -0.3 : 0);
    r.jaw.rotation.x = this.state === 'lunge' || crouch > 0.5 ? 0.5 : 0.05;
    r.tail.rotation.x = this.target ? -0.2 + Math.sin(this.phase * 0.5) * 0.1 : 0.5;
    if (this.dead) r.body.rotation.z = Math.min(1, this.deadT * 2) * Math.PI / 2;
  }
}

// Lobo con pelaje: cuerpo en segmentos, hocico, orejas, cola tupida.
function wolfModel(alpha) {
  // Pelaje con trazos y relieve; lomo oscuro y vientre claro (color por vértice).
  const shade = alpha ? [0x2e2a26, 0x5a5048] : [0x6e665c, 0xc4bcac];
  const fur = furMaterial(5, 5, { bumpScale: 1.6 });
  const belly = fur;
  const dark = new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.6 });
  const eyeM = new THREE.MeshStandardMaterial({ color: 0xffc040, emissive: alpha ? 0xff4010 : 0x806010, emissiveIntensity: alpha ? 1.5 : 0.6 });
  const m = (g, mat, x, y, z) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = true; return o; };
  const S = alpha ? 1.35 : 1;
  // El origen del actor es el centro de la cápsula (0,6 m sobre el suelo).
  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.position.y = -0.6;
  root.add(inner);
  const body = new THREE.Group();
  body.position.y = 0.32;
  inner.add(body);
  // Tronco: pecho ancho, cintura estrecha, cuartos traseros.
  const trunk = m(loft([
    { z: -0.5, y: 0.12, w: 0.04, ht: 0.04 },
    { z: -0.44, y: 0.12, w: 0.13, ht: 0.15, hb: 0.15 },
    { z: -0.28, y: 0.12, w: 0.15, ht: 0.16, hb: 0.15 },
    { z: -0.06, y: 0.11, w: 0.14, ht: 0.15, hb: 0.11 },
    { z: 0.18, y: 0.1, w: 0.17, ht: 0.18, hb: 0.21 },
    { z: 0.34, y: 0.17, w: 0.19, ht: 0.22, hb: 0.2 },
    { z: 0.44, y: 0.25, w: 0.14, ht: 0.15, hb: 0.15 },
    { z: 0.5, y: 0.28, w: 0.05, ht: 0.05 },
  ], { radial: 22, steps: 5, shade, belly: -0.35 }), fur, 0, 0, 0);
  body.add(trunk);
  // Cabeza.
  const head = new THREE.Group();
  head.position.set(0, 0.28, 0.46);
  // Cráneo ancho con stop marcado y hocico largo.
  const skull = m(loft([
    { z: -0.11, y: 0.0, w: 0.04, ht: 0.04 },
    { z: -0.06, y: 0.01, w: 0.11, ht: 0.1, hb: 0.09 },
    { z: 0.04, y: 0.0, w: 0.1, ht: 0.085, hb: 0.08 },
    { z: 0.11, y: -0.02, w: 0.06, ht: 0.05, hb: 0.045 },
    { z: 0.22, y: -0.025, w: 0.038, ht: 0.035, hb: 0.03 },
    { z: 0.255, y: -0.025, w: 0.03, ht: 0.028, hb: 0.024 },
    { z: 0.262, y: -0.025, w: 0.01, ht: 0.01 },
  ], { radial: 18, shade, belly: 0.25 }), fur, 0, 0, 0);
  const nose = m(new THREE.SphereGeometry(0.024, 10, 8), dark, 0, -0.012, 0.255); nose.scale.set(1.2, 0.85, 0.8);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.06, 0.06);
  const jm = m(loft([{ z: -0.02, w: 0.05, ht: 0.03 }, { z: 0.1, w: 0.035, ht: 0.022 }, { z: 0.17, w: 0.024, ht: 0.016 }, { z: 0.175, w: 0.01, ht: 0.01 }], { radial: 12, steps: 3 }), fur, 0, 0.0, 0.0);
  paint(jm.geometry, shade[1]);
  jaw.add(jm);
  head.add(skull, nose, jaw);
  for (const x of [-1, 1]) {
    const ear = m(paint(new THREE.ConeGeometry(0.045, 0.12, 10), shade[0]), fur, x * 0.065, 0.1, -0.04); ear.rotation.z = -x * 0.25; ear.scale.z = 0.5;
    const eye = m(new THREE.SphereGeometry(0.018, 8, 6), eyeM, x * 0.06, 0.03, 0.09);
    head.add(ear, eye);
  }
  body.add(head);
  // Cola tupida.
  const tail = new THREE.Group(); tail.position.set(0, 0.16, -0.48);
  const tm = m(loft([{ y: 0.02, w: 0.04, ht: 0.04 }, { y: -0.08, w: 0.06, ht: 0.06 }, { y: -0.24, w: 0.07, ht: 0.07 }, { y: -0.36, w: 0.04, ht: 0.04 }, { y: -0.38, w: 0.01, ht: 0.01 }], { radial: 12, steps: 3, shade: [shade[0], shade[0]] }), fur, 0, 0, 0); tm.rotation.x = -0.6;
  tail.add(tm);
  body.add(tail);
  // Patas con codo/corvejón.
  const legs = [];
  for (const [x, z, back] of [[-0.085, 0.27, 0], [0.085, 0.27, 0], [-0.085, -0.33, 1], [0.085, -0.33, 1]]) {
    const leg = new THREE.Group(); leg.position.set(x, 0.05, z);
    const pts = back
      ? [{ y: 0.13, w: 0.015, ht: 0.02 }, { y: 0.1, w: 0.045, ht: 0.07 }, { y: 0.06, z: 0.0, w: 0.055, ht: 0.09 }, { y: -0.1, z: -0.05, w: 0.045, ht: 0.05 }, { y: -0.18, z: -0.08, w: 0.025, ht: 0.03 }, { y: -0.34, z: -0.02, w: 0.02, ht: 0.022 }, { y: -0.36, z: 0.0, w: 0.01, ht: 0.01 }]
      : [{ y: 0.12, w: 0.012, ht: 0.018 }, { y: 0.095, w: 0.035, ht: 0.055 }, { y: 0.06, w: 0.045, ht: 0.07 }, { y: -0.1, w: 0.035, ht: 0.04 }, { y: -0.2, z: 0.005, w: 0.024, ht: 0.026 }, { y: -0.34, z: 0.01, w: 0.021, ht: 0.022 }, { y: -0.36, z: 0.01, w: 0.01, ht: 0.01 }];
    const up = m(loft(pts, { radial: 10, steps: 3 }), fur, 0, 0, 0);
    // Patas: del tono del costado arriba a más oscuro abajo.
    const pa = up.geometry.attributes.position, ca = new Float32Array(pa.count * 3), c = new THREE.Color();
    const c0 = new THREE.Color(shade[0]).lerp(new THREE.Color(shade[1]), 0.5), c1 = new THREE.Color(shade[0]).multiplyScalar(0.7);
    for (let i = 0; i < pa.count; i++) { c.copy(c0).lerp(c1, THREE.MathUtils.smoothstep(-pa.getY(i), -0.05, 0.3)); c.toArray(ca, i * 3); }
    up.geometry.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    const low = new THREE.Group();
    const paw = m(new THREE.SphereGeometry(0.035, 8, 6), dark, 0, -0.37, 0.03); paw.scale.set(1, 0.6, 1.4);
    leg.add(up, low, paw);
    body.add(leg);
    legs.push(leg);
  }
  inner.scale.setScalar(S);
  return { root, body, head, jaw, tail, legs, baseY: 0.32, materials: collectMaterials(root) };
}
