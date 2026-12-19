import * as THREE from 'three';
import { arrowModel, doru } from '../actors/weapons.js';
import { ItemDrop } from './ItemDrop.js';
import { CONFIG } from '../config.js';

// Proyectil balístico (flecha o piedra). Se integra a mano y en cada paso lanza
// un rayo del punto anterior al nuevo: no atraviesa nada aunque vaya rápido.
export class Projectile {
  constructor(game, { kind, owner, pos, vel, damage = 0, variant = 'flecha', dot = null, item = 'lanza' }) {
    this.item = item; // la lanza que se recoge (dory, pilum, spjót…)
    this.game = game;
    this.kind = kind;
    this.owner = owner;
    this.pos = new THREE.Vector3(pos.x, pos.y, pos.z);
    this.prevPos = this.pos.clone();
    this.vel = new THREE.Vector3(vel.x, vel.y, vel.z);
    this.damage = damage;
    this.dot = dot;
    this.variant = variant;
    this.life = 6;
    this.stuck = false;
    this.alive = true;

    this.object3d = kind === 'arrow' ? arrowMesh(variant) : kind === 'spear' ? spearMesh() : stoneMesh();
    if (kind === 'spear') this.life = 12;
    this.object3d.position.copy(this.pos);
    game.renderer.scene.add(this.object3d);
  }

  update(dt) {
    this.life -= dt;
    if (this.life <= 0) {
      // Una lanza que nunca tocó nada (al mar…) vuelve a aparecer junto a ti.
      if (this.kind === 'spear' && !this.stuck) this.game.pickups.push(new ItemDrop(this.game, this.item, this.owner.pos));
      return this.destroy();
    }
    if (this.stuck) return;

    this.prevPos.copy(this.pos);
    this.vel.y += CONFIG.physics.gravity * (this.kind === 'arrow' ? 0.35 : this.kind === 'spear' ? 0.5 : 0.8) * dt;
    const step = this.vel.clone().multiplyScalar(dt);
    const len = step.length();
    const dir = step.clone().divideScalar(len);
    const hit = this.game.physics.raycast(this.pos, dir, len, {
      excludeCollider: this.owner.motor?.collider,
    });
    if (!hit) {
      this.pos.add(step);
      return;
    }
    this.pos.set(hit.point.x, hit.point.y, hit.point.z);
    const target = hit.entity;
    if (this.kind === 'spear') {
      // La lanza hiere (o se clava) y queda en el suelo para recogerla.
      if (target?.takeDamage && !target.dead) this.game.onProjectileHit(this, target, hit);
      const at = this.pos.clone().addScaledVector(dir, -0.3);
      this.game.pickups.push(new ItemDrop(this.game, this.item, at));
      return this.destroy();
    }
    if (target?.takeDamage && !target.dead) {
      this.game.onProjectileHit(this, target, hit);
      this.destroy();
    } else if (this.kind === 'arrow') {
      this.stuck = true; // queda clavada en el suelo o la piedra
      this.life = 8;
      this.pos.addScaledVector(dir, 0.25);
    } else {
      this.destroy();
    }
  }

  sync(alpha) {
    if (this.stuck) {
      this.object3d.position.copy(this.pos);
      return;
    }
    this.object3d.position.lerpVectors(this.prevPos, this.pos, alpha);
    if ((this.kind === 'arrow' || this.kind === 'spear') && this.vel.lengthSq() > 0.01) {
      this.object3d.lookAt(this.object3d.position.clone().add(this.vel));
    } else {
      this.object3d.rotation.x += 0.2;
    }
  }

  destroy() {
    this.alive = false;
    this.object3d.removeFromParent();
  }
}

let stoneGeo, stoneMat;
const VARIANT = { flecha: 'bronze', flecha_obsidiana: 'obsidian', flecha_ignea: 'fire', flecha_hidra: 'hydra', flecha_verbena: 'bronze', flecha_ambar: 'obsidian' };
let flameTex;
function arrowMesh(variant) {
  // Punta, asta de caña y tres plumas (geometría compartida por variante).
  const g = arrowModel(VARIANT[variant] ?? 'bronze');
  g.scale.setScalar(1.15);
  if (variant === 'flecha_ignea') {
    // Llama en la estopa: sprite aditivo que parpadea (se anima en onBeforeRender).
    flameTex ??= (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'), gr = x.createRadialGradient(32, 40, 2, 32, 36, 30);
      gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(0.3, 'rgba(255,170,50,0.9)'); gr.addColorStop(1, 'rgba(255,60,0,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(2, 1.6, 1.2) }));
    f.position.z = -0.08;
    f.scale.setScalar(0.22);
    f.onBeforeRender = () => { const k = 0.85 + Math.random() * 0.3; f.scale.set(0.2 * k, 0.26 * k, 1); };
    g.add(f);
  }
  return g;
}
function stoneMesh() {
  stoneGeo ??= new THREE.DodecahedronGeometry(0.12, 0);
  stoneMat ??= new THREE.MeshStandardMaterial({ color: 0x8a8070, roughness: 1 });
  const m = new THREE.Mesh(stoneGeo, stoneMat);
  m.castShadow = true;
  return m;
}

// Lanza en vuelo: el asta apunta en la dirección del movimiento (+z).
function spearMesh() {
  const inner = doru(1.9);
  const hold = new THREE.Group();
  hold.rotation.x = Math.PI / 2;
  hold.add(inner);
  const g = new THREE.Group();
  g.add(hold);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
