import { Entity } from '../entities/Entity.js';
import { setFlash } from './models.js';

// Cualquier ser con vida: héroe, monstruos, animales.
export class Actor extends Entity {
  constructor(game, { team, maxHp }) {
    super(game);
    this.team = team;          // 'hero' | 'monster' | 'neutral'
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.dead = false;
    this.invuln = 0;
    this.flash = 0;
    this.hurtAnim = 0;
    this.knock = { x: 0, z: 0 };
    this.yaw = 0;              // orientación visual (radianes, 0 = mirando a +z)
    this.rig = null;
    this.height = 1.8;
    game.actors.add(this);
  }

  // hit: { amount, from, dir: {x,z}, knockback, part, kind }
  takeDamage(hit) {
    if (this.dead || this.invuln > 0) return false;
    let amount = this.modifyDamage?.(hit) ?? hit.amount;
    if (this.isBoss && hit.from === this.game.player) amount *= this.game.player.mods?.boss ?? 1; // Teseo
    amount = Math.round(amount);
    this.hp -= amount;
    this.flash = 1;
    this.hurtAnim = 1;
    if (hit.dir && hit.knockback) {
      this.knock.x += hit.dir.x * hit.knockback;
      this.knock.z += hit.dir.z * hit.knockback;
    }
    const p = this.pos;
    this.game.hud.damageNumber({ x: p.x, y: p.y + this.height * 0.6, z: p.z }, amount, hit.crit, this.team === 'hero');
    this.onHurt?.(hit, amount);
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.onDeath?.(hit);
    }
    return true;
  }

  tickCommon(dt) {
    this.invuln = Math.max(0, this.invuln - dt);
    this.hurtAnim = Math.max(0, this.hurtAnim - dt * 4);
    const decay = Math.exp(-8 * dt);
    this.knock.x *= decay;
    this.knock.z *= decay;
  }

  sync(alpha) {
    super.sync(alpha);
    if (this.rig) {
      this.flash = Math.max(0, this.flash - 0.12);
      setFlash(this.rig, this.flash * 0.8);
      this.object3d.rotation.y = this.yaw;
    }
  }

  destroy() {
    this.game.actors.delete(this);
    this.motor?.destroy(this.game);
    super.destroy();
  }
}

// Ángulo de giro más corto hacia `target`, limitado a `maxStep`.
export function turnTowards(current, target, maxStep) {
  let d = target - current;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return current + Math.max(-maxStep, Math.min(maxStep, d));
}
