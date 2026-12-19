import { Actor, turnTowards } from './Actor.js';

// Base de enemigos con máquina de estados sencilla:
// idle/wander -> chase -> windup (aviso visible) -> strike -> recover.
// Si están lejos del jugador "duermen" (sin IA ni render) para ahorrar CPU/GPU.
export class Enemy extends Actor {
  constructor(game, opts) {
    super(game, { team: 'monster', maxHp: opts.maxHp });
    this.home = { x: opts.x, z: opts.z };
    this.state = 'idle';
    this.stateT = 0;
    this.target = null;
    this.grudge = null;        // otro actor al que odia (p. ej. tras una piedra)
    this.aggroRange = opts.aggroRange ?? 18;
    this.leashRange = opts.leashRange ?? 45;
    this.wanderT = 0;
    this.wanderTo = null;
    this.drops = opts.drops ?? { obol: [1, 3], ambrosia: 0.25 };
    this.deadT = 0;
    this.sleeping = false;
  }

  setState(s) {
    this.state = s;
    this.stateT = 0;
  }

  pickTarget() {
    const homeD = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
    // El rencor también tiene correa: no persigue a otro monstruo por toda la isla.
    if (this.grudge && !this.grudge.dead && !this.grudge.sleeping && homeD < this.leashRange && this.distTo(this.grudge) < this.aggroRange * 2) return this.grudge;
    this.grudge = null;
    const pl = this.game.player;
    if (pl.dead) return null;
    const d = this.distTo(pl);
    const aggro = this.aggroRange * (pl.stealth ?? 1); // el yelmo de Hades te oculta
    if (this.target === pl) return d < aggro * 2 && homeD < this.leashRange ? pl : null;
    return d < aggro ? pl : null;
  }

  // Turnos de ataque: solo un enemigo normal ataca a la vez; los demás
  // esperan a una distancia prudente (como en las películas, pero creíble:
  // nadie quiere ser el que tropieza con la espada del de al lado).
  mayAttack(hold = 1.4) {
    const g = this.game, now = performance.now() / 1000;
    if (this.isBoss) return true;
    if (now < (this.restUntil ?? 0)) return false;
    const h = g.attackHolder;
    if (h && h !== this && !h.dead && !h.sleeping && now < g.attackUntil) return false;
    if (h !== this || now >= g.attackUntil) this.turnStart = now;
    // Quien acapara el turno lo cede y descansa un poco.
    if (now - this.turnStart > 3.5) { g.attackHolder = null; this.restUntil = now + 2.5; return false; }
    g.attackHolder = this;
    g.attackUntil = now + hold;
    return true;
  }

  distTo(a) {
    const p = this.pos, q = a.pos;
    return Math.hypot(q.x - p.x, q.z - p.z);
  }

  // Sin objetivo y lejos de casa: vuelve andando. Devuelve la velocidad a usar.
  goHome(dt, speed, turn = 3) {
    const p = this.pos, hx = this.home.x - p.x, hz = this.home.z - p.z;
    if (Math.hypot(hx, hz) < 4) return 0;
    this.yaw = turnTowards(this.yaw, Math.atan2(hx, hz), turn * dt);
    return speed;
  }

  faceTarget(dt, speed = 8) {
    if (!this.target) return;
    const p = this.pos, q = this.target.pos;
    this.yaw = turnTowards(this.yaw, Math.atan2(q.x - p.x, q.z - p.z), speed * dt);
  }

  update(dt) {
    const d = this.distTo(this.game.player);
    this.sleeping = d > 140 && !this.dead;
    this.object3d.visible = !this.sleeping;
    if (this.sleeping) return;
    this.tickCommon(dt);
    this.stateT += dt;
    if (this.dead) {
      this.deadT += dt;
      this.updateDead?.(dt);
      if (this.deadT > 3) this.destroy();
      return;
    }
    this.think(dt);
  }

  onHurt(hit) {
    // Un golpe de otro monstruo lo vuelve contra él.
    if (hit.from && hit.from.team === 'monster' && hit.from !== this) this.grudge = hit.from;
    if (hit.stun && !this.dead) this.stagger(hit.stun);
  }

  // Aturdido: no actúa durante t segundos (parada, golpe de escudo, hacha…).
  stagger(t) {
    if (this.dead) return;
    this.stunT = t;
    this.struck = false;
    this.setState('stunned');
  }

  onDeath() {
    this.game.onEnemyKilled(this);
  }
}
