import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { horseModel, featheredWing } from './horse.js';

// Pegaso: el caballo alado nacido del cuello de Medusa. Se le llama con F,
// se monta con E y vuela por toda la isla. Hijo de Poseidón: galopa sobre el mar.

// Pegaso: cuerpo de caballo realista (horse.js), tordo muy claro, crin y cola
// color crema, cascos y brida de oro, y alas de plumas.
export const wing = featheredWing;

export function pegasusModel() {
  const h = horseModel({ coat: 0xf4f1ea, points: 0xe2ddd4, muzzle: 0x4e4844, mane: 0xf6eedc, dapple: true });
  const wings = [];
  for (const side of [-1, 1]) {
    const w = featheredWing(side);
    w.root.position.set(side * 0.2, 0.36, 0.3);
    h.body.add(w.root);
    wings.push({ ...w, side });
  }
  return { root: h.root, body: h.body, neck: h.neck, head: h.head, legs: h.legs, wings, tail: h.tail, mane: h.mane };
}

export class Pegasus {
  constructor(game) {
    this.game = game;
    this.rig = pegasusModel();
    this.root = this.rig.root;
    this.root.visible = false;
    game.renderer.scene.add(this.root);
    this.state = 'away';      // away | arriving | idle | ridden | leaving
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.flying = false;
    this.phase = 0;
    this.flap = 0;
    this.bank = 0;
    this.cooldown = 0;
    this.idleT = 0;
    this.metOnce = false;
    this.target = new THREE.Vector3();
  }

  ground(x, z) {
    // Sobre el mar galopa por encima del agua (hijo de Poseidón).
    return Math.max(this.game.terrain.heightAt(x, z), 0.15);
  }

  // F: silbido. Baja del cielo y se posa a tu lado.
  call() {
    const g = this.game, p = g.player.pos;
    if (this.state === 'ridden') return;
    if (this.cooldown > 0) { g.hud.floatText(p, 'Pegaso aún no se ha repuesto del tábano'); return; }
    if (this.state === 'idle' || this.state === 'arriving') {
      if (this.distTo(p) < 6) this.mount();
      return;
    }
    const a = Math.random() * Math.PI * 2;
    this.pos.set(p.x + Math.cos(a) * 70, p.y + 45, p.z + Math.sin(a) * 70);
    this.vel.set(0, 0, 0);
    this.state = 'arriving';
    this.lock = false;
    this.flying = true;
    this.root.visible = true;
    g.hud.floatText(p, '♪ ¡Silbas!');
    if (!this.metOnce) {
      this.metOnce = true;
      g.hud.toast('ΠΗΓΑΣΟΣ', 'Nació del cuello de Medusa cuando Perseo la decapitó. Donde golpea con el casco, brota agua.', 6);
    }
  }

  distTo(p) { return Math.hypot(this.pos.x - p.x, this.pos.z - p.z); }

  canMount(p) { return (this.state === 'idle' || this.state === 'arriving') && !this.flying && this.distTo(p) < 6; }

  mount() {
    const pl = this.game.player;
    this.state = 'ridden';
    pl.riding = this;
    pl.gliding = false;
    pl.climbing = null;
    pl.attack = null;
    this.game.hud.toast('A lomos de Pegaso', 'Espacio: alzar el vuelo / subir · C: bajar · Shift: más rápido · E: desmontar', 5);
  }

  dismount(launch = null) {
    const pl = this.game.player;
    pl.riding = null;
    const s = Math.sin(this.yaw + Math.PI / 2), c = Math.cos(this.yaw + Math.PI / 2);
    const x = this.pos.x + s * 1.3, z = this.pos.z + c * 1.3;
    const y = Math.max(this.pos.y + 1.2, this.game.terrain.heightAt(x, z) + 1.0);
    pl.teleport(x, y, z);
    pl.motor.vel.x = launch?.x ?? 0;
    pl.motor.vel.y = launch?.y ?? 0;
    pl.motor.vel.z = launch?.z ?? 0;
    this.state = launch ? 'leaving' : this.flying ? 'leaving' : 'idle';
    this.idleT = 0;
  }

  // Control mientras lo montas (lo llama Player.update).
  ride(dt) {
    const g = this.game, inp = g.input, cam = g.cameraRig;
    if (inp.wasPressed('interact') || inp.wasPressed('pegasus')) {
      this.dismount();
      return;
    }
    const sinY = Math.sin(cam.yaw), cosY = Math.cos(cam.yaw);
    const wx = inp.move.x * cosY - inp.move.y * sinY;
    const wz = -inp.move.x * sinY - inp.move.y * cosY;
    const moving = Math.hypot(wx, wz) > 0.1;
    const fast = inp.isDown('dodge');
    const gy = this.ground(this.pos.x, this.pos.z);

    if (!this.flying && inp.wasPressed('jump')) {
      this.flying = true;
      this.vel.y = 9;
      this.flap = 1;
    }
    const speed = this.flying ? (fast ? 34 : 21) : (fast ? 19 : 11);
    const accel = (this.flying ? 9 : 14) * dt;
    this.vel.x += THREE.MathUtils.clamp(wx * speed - this.vel.x, -speed * accel, speed * accel);
    this.vel.z += THREE.MathUtils.clamp(wz * speed - this.vel.z, -speed * accel, speed * accel);
    if (this.flying) {
      const up = inp.isDown('jump'), down = inp.isDown('descend');
      const vyT = up ? 9 : down ? -14 : -1.2;
      this.vel.y += (vyT - this.vel.y) * Math.min(1, dt * 2.5);
      if (up && this.flap < 0.2) this.flap = 1;
    } else {
      this.vel.y = 0;
    }
    this.integrate(dt, gy, moving);

    // Belerofonte quiso subir al Olimpo a lomos de Pegaso. Zeus mandó un tábano.
    const alt = this.pos.y - gy;
    if (this.pos.y > 330 || alt > 160) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      this.dismount({ x: -fx * 6, y: 4, z: -fz * 6 });
      this.cooldown = 25;
      g.cameraRig.shake(0.6);
      g.hud.toast('¡Un tábano de Zeus!', 'Belerofonte también quiso subir al Olimpo volando. Acabó cojo y solo. Pegaso se espanta.', 6);
      return;
    }
    // El jinete va en la silla: su cuerpo físico sigue al caballo.
    const pl = g.player;
    pl.motor.body.setNextKinematicTranslation(this.seat());
    pl.motor.vel.x = pl.motor.vel.y = pl.motor.vel.z = 0;
    pl.yaw = this.yaw;
  }

  seat() {
    return { x: this.pos.x - Math.sin(this.yaw) * 0.05, y: this.pos.y + 1.62, z: this.pos.z - Math.cos(this.yaw) * 0.05 };
  }

  integrate(dt, gy, moving) {
    const h = Math.hypot(this.vel.x, this.vel.z);
    if (h > 0.6) {
      const want = Math.atan2(this.vel.x, this.vel.z);
      let d = want - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const turn = d * Math.min(1, dt * (this.flying ? 2.5 : 5));
      this.yaw += turn;
      this.bank += (THREE.MathUtils.clamp(-turn / dt * 0.25, -0.6, 0.6) - this.bank) * Math.min(1, dt * 4);
    } else this.bank *= 0.9;
    this.pos.addScaledVector(this.vel, dt);
    // Límites de la isla (un poco más allá de la costa).
    const lim = CONFIG.world.size * 0.56;
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -lim, lim);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, -lim, lim);
    const g2 = this.ground(this.pos.x, this.pos.z);
    if (this.pos.y <= g2) {
      this.pos.y = g2;
      if (this.flying && this.vel.y <= 0) this.land();
      if (this.vel.y < 0) this.vel.y = 0;
    } else if (!this.flying) {
      // Bajando una ladera: pegado al suelo; si es un cortado, cae planeando.
      if (this.pos.y - g2 < 1.2) this.pos.y = g2; else { this.flying = true; this.vel.y = Math.min(this.vel.y, 0); }
    }
    this.phase += dt * (this.flying ? 0 : Math.min(h, 20) * 0.75);
    this.speed = h;
    this.moving = moving;
  }

  land() {
    this.flying = false;
    this.game.effects.shockwave(new THREE.Vector3(this.pos.x, this.pos.y + 0.05, this.pos.z), 3);
    // Hipocrene: la fuente de las Musas brotó de una coz de Pegaso.
    if (!this.hippocrene && this.game.terrain.heightAt(this.pos.x, this.pos.z) > 0.5) {
      this.hippocrene = true;
      this.game.effects.sparks(new THREE.Vector3(this.pos.x, this.pos.y + 0.3, this.pos.z), 0x9fd8ff, 40);
      this.game.player.heal(999);
      this.game.hud.toast('Hipocrene', 'Brota agua donde ha golpeado su casco: la fuente de las Musas. Bebes y te curas.', 5);
    }
  }

  // Comportamiento sin jinete (lo llama Game.fixedUpdate).
  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.flap = Math.max(0, this.flap - dt * 1.6);
    if (this.state === 'away' || this.state === 'ridden') return;
    const p = this.game.player.pos;
    if (this.state === 'arriving') {
      // Planea hacia un punto junto a ti y se posa.
      // Punto de aterrizaje a 3 m de ti; se fija en la aproximación final.
      if (!this.lock) {
        const a = Math.atan2(this.pos.x - p.x, this.pos.z - p.z);
        this.target.set(p.x + Math.sin(a) * 3.2, 0, p.z + Math.cos(a) * 3.2);
        this.target.y = this.ground(this.target.x, this.target.z);
        if (Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 25) this.lock = true;
      }
      const dx = this.target.x - this.pos.x, dz = this.target.z - this.pos.z, dh = Math.hypot(dx, dz);
      const sp = Math.min(24, dh * 1.2 + 0.5);
      if (this.flying) {
        const k = Math.min(1, dt * (dh < 15 ? 5 : 2)); // frena en la aproximación final
        this.vel.x += (dx / (dh || 1) * sp - this.vel.x) * k;
        this.vel.z += (dz / (dh || 1) * sp - this.vel.z) * k;
        // Desciende para tocar tierra justo al llegar.
        const vyT = THREE.MathUtils.clamp((this.target.y - this.pos.y) / Math.max(0.7, dh / sp), -16, 6);
        this.vel.y += (vyT - this.vel.y) * Math.min(1, dt * 3);
        if (this.flap < 0.2 && Math.random() < dt * 2) this.flap = 1;
      } else {
        this.vel.x *= 0.85; this.vel.z *= 0.85;
        if (dh < 0.8 || this.speed < 0.3) this.state = 'idle';
      }
      this.integrate(dt, this.target.y, true);
      if (!this.flying && dh < 1.5) this.state = 'idle';
      return;
    }
    if (this.state === 'idle') {
      this.vel.set(0, 0, 0);
      this.speed = 0;
      this.flying = false;
      this.pos.y = this.ground(this.pos.x, this.pos.z);
      // Mira hacia ti, despacio.
      const want = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
      let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      if (this.distTo(p) < 12) this.yaw += d * Math.min(1, dt * 0.8);
      this.idleT += dt;
      if (this.distTo(p) > 90 || this.idleT > 120) this.state = 'leaving';
      return;
    }
    if (this.state === 'leaving') {
      // Se aleja hacia las nubes.
      this.flying = true;
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      this.vel.x += (fx * 22 - this.vel.x) * Math.min(1, dt);
      this.vel.z += (fz * 22 - this.vel.z) * Math.min(1, dt);
      this.vel.y += (10 - this.vel.y) * Math.min(1, dt);
      this.pos.addScaledVector(this.vel, dt);
      if (this.flap < 0.2) this.flap = 1;
      if (this.pos.y - p.y > 120 || this.distTo(p) > 250) { this.state = 'away'; this.root.visible = false; }
    }
  }

  // Animación (por frame).
  sync(time) {
    if (this.state === 'away') return;
    const r = this.rig;
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, this.yaw, 0);
    const v = this.speed ?? 0;
    const air = this.flying;
    // Cabeceo según suba o baje; alabeo en los giros.
    const pitch = air ? THREE.MathUtils.clamp(-this.vel.y * 0.04, -0.45, 0.45) : 0;
    r.body.rotation.set(pitch, 0, air ? this.bank : this.bank * 0.3);
    const gallop = Math.min(1, v / 6);
    const ph = this.phase;
    r.body.position.y = 1.18 + (air ? 0 : Math.abs(Math.sin(ph)) * 0.08 * gallop) + (air ? Math.sin(time * 2) * 0.05 : 0);
    for (const L of r.legs) {
      if (air) {
        // En vuelo: patas delanteras recogidas, traseras estiradas.
        L.hip.rotation.x = L.front ? -0.7 : 0.6;
        L.knee.rotation.x = L.front ? 1.6 : 0.4;
      } else {
        const off = (L.front ? 0 : Math.PI * 0.9) + (L.side > 0 ? 0.35 : 0);
        const s = Math.sin(ph + off);
        L.hip.rotation.x = s * 0.6 * gallop;
        L.knee.rotation.x = (L.front ? Math.max(0, -Math.cos(ph + off)) * 1.3 : -Math.max(0, Math.cos(ph + off)) * 0.6) * gallop;
      }
    }
    r.neck.rotation.x = 0.75 + (air ? 0.3 : Math.sin(ph * 2) * 0.06 * gallop) + (this.state === 'idle' ? Math.sin(time * 0.6) * 0.06 : 0);
    // Alas: batir al despegar/subir, extendidas al planear y plegadas en tierra.
    for (const w of r.wings) {
      const s = w.side;
      let open, beat;
      if (air) {
        open = 1;
        beat = Math.sin(time * 9) * (0.25 + this.flap * 0.65);
      } else {
        open = this.state === 'arriving' ? 1 : 0;
        beat = 0;
      }
      // Plegadas: el ala se tumba hacia atrás sobre el flanco y se pliega en zigzag.
      // Plegada: barrida hacia atrás, girada sobre su eje hasta quedar de canto
      // contra el costado, con los tramos doblados en zigzag y las plumas recogidas.
      const f = 1 - open;
      w.root.rotation.order = 'YXZ';
      w.root.rotation.set(f * Math.PI / 2, s * (0.15 + f * 1.3), s * (beat - 0.1 * open) - s * 0.2 * f);
      w.root.position.x = s * (0.2 + f * 0.16);
      w.root.position.y = 0.36 - f * 0.08;
      w.segs[1].rotation.set(0, s * f * 2.95, -s * beat * 0.4);
      w.segs[2].rotation.set(0, -s * f * 2.95, -s * beat * 0.5);
      for (const m of w.feathers ?? []) m.morphTargetInfluences[0] = f;
    }
    r.tail.forEach((t, i) => { t.rotation.z = Math.sin(time * 3 - i * 0.7) * (0.08 + gallop * 0.12); });
  }
}
