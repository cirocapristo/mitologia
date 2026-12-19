import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Actor, turnTowards } from './Actor.js';
import { Motor } from './Motor.js';
import { HEROES } from '../game/heroes.js';
import { humanoid, animateHumanoid, wingsModel, collectMaterials, linenTexture } from './models.js';
import { ARMOR } from '../game/items.js';
import { Assets } from '../world/assets.js';
import { meleeSweep, nearestActor } from '../combat/melee.js';
import { Projectile } from '../combat/Projectile.js';
import { WEAPONS, WEAPON_ORDER, WEAPON_GROUPS, DURABILITY } from '../combat/weapons.js';
import { ITEMS } from '../game/items.js';

// El héroe. Movimiento relativo a la cámara, doble salto, esquiva con
// invulnerabilidad, cuatro armas (1-4 o rueda), bloqueo y parada con escudo.
export class Player extends Actor {
  constructor(game, x, y, z) {
    super(game, { team: 'hero', maxHp: CONFIG.player.maxHealth });
    const P = CONFIG.player;
    this.radius = P.radius;
    this.motor = new Motor(game, this, { x, y, z, radius: P.radius, halfHeight: P.halfHeight });
    this.body = this.motor.body;

    this.hero = HEROES[0];
    this.mods = {};
    this.buildRig(this.hero.look);

    this.coyote = 0;
    this.jumpBuffer = 0;
    this.airJumps = P.airJumps;
    this.dodgeT = 0;
    this.dodgeCd = 0;
    this.dodgeDir = { x: 0, z: 1 };
    this.sprintHeld = 0;
    this.attack = null;        // { t, dur, variant, hit, step }
    this.comboIndex = 0;
    this.comboTimer = 0;
    this.queuedAttack = false;
    this.aiming = false;
    this.blocking = false;
    this.blockT = 0;
    this.bowCd = 0;
    this.spearCd = 0;
    this.dur = {}; // durabilidad restante por objeto (espada, pico_bronce…)
    this.stoneCd = 0;
    this.phase = 0;
    this.deadT = 0;
    this.weapon = 'fist'; // se empieza a puñetazos
    this.switchT = 0;

    // Vigor, escalada y planeo.
    this.maxStamina = P.maxStamina;
    this.stamina = this.maxStamina;
    this.staminaDelay = 0;
    this.exhausted = false;
    this.climbing = null;      // { n: normal del muro }
    this.climbPhase = 0;
    this.grabCd = 0;
    this.pushT = 0;
    this.gliding = false;
    this.wingsMelted = false;
    this.wings = wingsModel();
    this.rig.torso.add(this.wings);
    this.baseStealth = 1;

    // Mejoras permanentes (recompensas de los dioses) y efectos de pociones.
    this.solidOnly = (c) => { const o = game.physics.ownerOf(c); return o?.part === 'ground' || o?.part === 'prop'; };
    this.stats = { melee: 1, bow: 1, speed: 1, glide: 1, regen: 0, aegis: false, charon: false };
    this.buffs = { strength: 0, nectar: 0, drunk: 0 };
  }

  buildRig(look) {
    if (this.object3d) this.game.renderer.scene.remove(this.object3d);
    this.rig = humanoid('hero', look);
    this.object3d = this.rig.root;
    this.game.renderer.scene.add(this.object3d);
    if (this.wings) this.rig.torso.add(this.wings);
    this.mane = null;
    this._skin = null;
  }

  // Elegir personaje (antes de empezar): cambia el modelo y las ventajas.
  setHero(def, colors = {}) {
    const P = CONFIG.player, m = def.mods;
    this.hero = def;
    this.mods = m;
    const pos = this.object3d.position.clone(), rot = this.object3d.rotation.y;
    this.buildRig({ ...def.look, ...(colors.cloth != null && { cloth: colors.cloth }), ...(colors.cape != null && { cape: colors.cape }) });
    this.object3d.position.copy(pos);
    this.object3d.rotation.y = rot;
    Object.assign(this.stats, { melee: m.melee ?? 1, bow: m.bow ?? 1, speed: m.speed ?? 1, glide: m.glide ?? 1, regen: m.regen ?? 0 });
    this.maxHp = P.maxHealth + (m.hp ?? 0);
    this.hp = this.maxHp;
    this.armorHp = 0;
    this.maxStamina = P.maxStamina * (m.maxStamina ?? 1);
    this.stamina = this.maxStamina;
    this.baseStealth = m.stealth ?? 1;
    this.applyArmor();
  }

  get armorSpeed() {
    return this.perk('speed') ? 1.05 : 1;
  }

  get meleeMult() {
    return this.stats.melee * (this.buffs.strength > 0 ? 1.4 : 1) * (this.perk('achilles') ? 1.15 : 1);
  }

  perk(p) {
    return this.game.inventory?.hasPerk(p) ?? false;
  }

  // Aplica el equipo del zurrón: aspecto de cada pieza y sus efectos.
  applyArmor() {
    const eq = this.game.inventory.equipped, P = this.rig.parts;
    this._mats ??= {};
    const look = (name) => this._mats[name] ??= ({
      bronze: () => Assets.materials.bronze.clone(),
      gold: () => new THREE.MeshStandardMaterial({ color: 0xffc35a, metalness: 1, roughness: 0.28, envMapIntensity: 1.6 }),
      silver: () => new THREE.MeshStandardMaterial({ color: 0xd8dce4, metalness: 1, roughness: 0.22, envMapIntensity: 1.6 }),
      iron: () => new THREE.MeshStandardMaterial({ color: 0x2c2c34, metalness: 0.85, roughness: 0.4, emissive: 0x0a0a22 }),
      linen: () => new THREE.MeshStandardMaterial({ map: linenTexture(), roughness: 0.92 }),
      lion: () => new THREE.MeshStandardMaterial({ color: 0xb4844a, roughness: 1 }),
      wolf: () => new THREE.MeshStandardMaterial({ color: 0x8a8278, roughness: 1 }),
      bear: () => new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 1 }),
    })[name]();
    const crestMat = (c) => this._mats['crest' + c] ??= new THREE.MeshStandardMaterial({ color: c, roughness: 1 });
    this._skin ??= this.rig.armL.children[0].material;

    const h = eq.casco && ARMOR[eq.casco];
    for (const m of P.helm) { m.visible = !!h; if (h) m.material = look(h.look); }
    for (const m of P.crest) { m.visible = !!h; if (h) m.material = crestMat(h.crest); }
    for (const m of P.hair) m.visible = !h;

    const c = eq.coraza && ARMOR[eq.coraza];
    // Con cuerpo realista, sin coraza se ve un quitón de tela (no un torso de maniquí).
    for (const m of P.chest) m.material = c ? look(c.look) : this.rig.real ? this.rig.clothMat : this._skin;
    // Cuerpo realista: sin coraza se ve el quitón; con ella, también las pteruges.
    if (this.rig.real) for (const m of [...P.chest, ...(P.pteruges ?? [])]) m.visible = !!c;
    const metal = c && ['bronze', 'gold', 'silver', 'iron'].includes(c.look);
    for (const m of P.shoulders) { m.visible = !!metal; if (metal) m.material = look(c.look); }
    // Piel de león: melena sobre los hombros.
    if (!this.mane) {
      this.mane = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.08, 8, 16), look('lion'));
      this.mane.rotation.x = Math.PI / 2;
      this.mane.position.y = 0.68 * (this.rig.torsoScaleY ?? 1);
      this.mane.scale.set(1.05, 1, 0.8);
      this.mane.castShadow = true;
      this.rig.torso.add(this.mane);
    }
    const fur = c && ['lion', 'wolf', 'bear'].includes(c.look);
    if (fur) this.mane.material = look(c.look);
    this.mane.visible = !!fur;

    const g = eq.grebas && ARMOR[eq.grebas];
    for (const m of P.greaves) { m.visible = !!g; if (g) m.material = look(g.look); }

    // Efectos.
    const hpBonus = this.perk('sparta') ? 15 : 0;
    this.maxHp += hpBonus - (this.armorHp ?? 0);
    this.armorHp = hpBonus;
    this.hp = Math.min(this.hp, this.maxHp);
    this.stealth = (this.perk('kynee') ? 0.5 : 1) * (this.baseStealth ?? 1);
    this.rig.materials = collectMaterials(this.rig.root);
  }

  useStamina(n) {
    if (this.buffs.nectar > 0) return true;
    if (this.stamina <= 0) return false;
    this.stamina = Math.max(0, this.stamina - n);
    this.staminaDelay = 0.7;
    if (this.stamina <= 0) {
      this.exhausted = true;
      this.game.hud.staminaFlash();
    }
    return true;
  }

  // Armas fabricadas: solo si están en el zurrón.
  owns(id) {
    const n = WEAPONS[id]?.needs;
    return !n || n.some((it) => this.game.inventory.has(it));
  }

  get pickTier() { return this.toolTier('pick'); }

  // Objeto del zurrón que se está usando para un arma (la de mejor material).
  heldItem(w = this.weapon) {
    const t = { pick: 'pico', shovel: 'pala', hatchet: 'hacha' }[w];
    if (t) { const tier = this.toolTier(w); return tier ? `${t}_${tier === 2 ? 'bronce' : 'piedra'}` : null; }
    // El que tengas de los que pide el arma (en Roma, el gladius; en el Norte, la Ulfberht…).
    const needs = WEAPONS[w]?.needs;
    if (!needs) return null;
    return needs.find((it) => this.game.inventory.has(it)) ?? needs[0];
  }

  durFrac(item) {
    const max = DURABILITY[item];
    return item && max ? Math.max(0, (this.dur[item] ?? max) / max) : null;
  }

  // Desgaste: al llegar a 0 el arma se rompe (y se va del zurrón).
  wear(n = 1, item = this.heldItem()) {
    const max = item && DURABILITY[item];
    if (!max || !this.game.inventory.has(item)) return;
    const left = (this.dur[item] ?? max) - n * (this.stats.wear ?? 1); // Vulcano / Ivaldi: menos desgaste
    this.dur[item] = left;
    const g = this.game;
    if (left > 0) {
      if (left <= max * 0.15 && !this['warned_' + item]) { this['warned_' + item] = true; g.hud.floatText(this.pos, `${ITEMS[item].name}: a punto de romperse`); }
      g.hud.refreshDurability?.(g);
      return;
    }
    // ¡Crac!
    delete this.dur[item];
    this['warned_' + item] = false;
    const p = this.pos, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const at = new THREE.Vector3(p.x + fx * 0.6, p.y + 0.4, p.z + fz * 0.6);
    g.effects.sparks(at, 0xd0c0a0, 16);
    g.effects.dust?.(at, 0x8a7a60, 4, 0.5);
    g.ambience?.blip?.('stepStone', 2);
    g.cameraRig.shake(0.2);
    g.hud.toast(`Se ha roto: ${ITEMS[item].name}`, 'Fabrica otra en el taller (T). Mientras tanto, a puñetazos: también sirven para picar rocas y talar.', 5);
    this.attack = null;
    g.inventory.remove(item, 1);
  }

  // Arma de repuesto si la actual ya no está (la mejor que tengas, o los puños).
  fallbackWeapon() {
    const pref = ['sword', 'spear', 'axe', 'dagger', 'club', 'hatchet', 'pick', 'shovel', 'bow'];
    this.attack = null;
    const id = pref.find((w) => this.owns(w)) ?? 'fist';
    this.weapon = null;
    this.switchWeapon(id);
  }

  // 0 = no la tienes, 1 = de pedernal, 2 = de bronce.
  toolTier(id) {
    const inv = this.game.inventory, n = { pick: 'pico', shovel: 'pala', hatchet: 'hacha' }[id];
    return inv.has(n + '_bronce') ? 2 : inv.has(n + '_piedra') ? 1 : 0;
  }

  // Flechas: las normales no se acaban; las especiales se gastan.
  cycleArrow() {
    const kinds = ['flecha', 'flecha_obsidiana', 'flecha_ignea', 'flecha_hidra', 'flecha_verbena', 'flecha_ambar'].filter((k) => k === 'flecha' || this.game.inventory.has(k));
    this.arrowType = kinds[(kinds.indexOf(this.arrowType ?? 'flecha') + 1) % kinds.length];
    this.game.hud.arrowChanged(this.arrowType, this.game);
  }

  get weaponDef() {
    return WEAPONS[this.weapon];
  }

  switchWeapon(id) {
    if (id === this.weapon || this.attack) return;
    this.weapon = id;
    const k = WEAPONS[id].slot;
    if (WEAPON_GROUPS[k]) { this.groupSel ??= {}; this.groupSel[k] = id; }
    this.switchT = 0.2;
    this.comboTimer = 0;
    this.game.hud.weaponChanged(id);
  }

  update(dt) {
    this.tickCommon(dt);
    const P = CONFIG.player;
    const input = this.game.input;
    const cam = this.game.cameraRig;
    const m = this.motor;

    for (const k in this.buffs) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    if (this.stats.regen && !this.dead) this.heal(this.stats.regen * dt);
    // Fuera de combate (8 s sin recibir golpes) la vida vuelve poco a poco.
    if (!this.dead && this.hp < this.maxHp && performance.now() / 1000 - (this.lastHurt ?? 0) > 8) this.heal(this.maxHp * 0.025 * dt);
    this.staminaDelay -= dt;
    this.grabCd -= dt;
    if (this.stoneT > 0) {
      // Petrificado por la mirada de la Gorgona: inmóvil hasta que el mármol cede.
      this.stoneT -= dt;
      if (this.stoneT <= 0 || this.dead) this.petrify(0);
      m.vel.x = m.vel.z = 0;
      m.move(dt);
      return;
    }
    if (this.riding && this.dead) this.riding.dismount();
    if (this.riding) {
      this.riding.ride(dt);
      return;
    }
    if (this.dead) {
      this.climbing = null;
      this.gliding = false;
      this.deadT += dt;
      m.vel.x = m.vel.z = 0;
      m.move(dt);
      return;
    }

    // --- Cambio de arma: 1-6 o rueda (en modo construcción las usa el constructor) ---
    const building = this.game.building?.active;
    // Un número de arma en modo construcción: se sale del modo y se empuña.
    if (!this.game.quests?.riddleOpen) for (let k = 1; k <= 6; k++) {
      if (!input.wasPressed('weapon' + k)) continue;
      let id = WEAPON_ORDER[k - 1];
      const grp = WEAPON_GROUPS[k];
      if (grp) {
        const own = grp.filter((g) => this.owns(g));
        if (!own.length) continue;
        // Ya en el grupo: la siguiente; si no, la última que usaste de ese grupo.
        id = grp.includes(this.weapon) ? own[(own.indexOf(this.weapon) + 1) % own.length] : (own.includes(this.groupSel?.[k]) ? this.groupSel[k] : own[0]);
      } else if (!this.owns(id)) id = 'fist'; // rota o perdida: a puñetazos
      if (building) this.game.building.toggle(false);
      this.switchWeapon(id);
    }
    const wheel = building ? 0 : input.consumeWheel();
    if (wheel) {
      const own = WEAPON_ORDER.filter((id) => this.owns(id));
      const i = own.indexOf(this.weapon);
      this.switchWeapon(own[(i + Math.sign(wheel) + own.length) % own.length]);
    }
    // R con el arco: cambiar de flecha.
    if (!building && this.weapon === 'bow' && input.wasPressed('rotate')) this.cycleArrow();
    this.switchT -= dt;

    // --- Dirección deseada relativa a la cámara ---
    const sinY = Math.sin(cam.yaw), cosY = Math.cos(cam.yaw);
    const wx = input.move.x * cosY - input.move.y * sinY;
    const wz = -input.move.x * sinY - input.move.y * cosY;
    const moving = Math.hypot(wx, wz) > 0.1;

    // --- Escalada ---
    if (this.climbing) {
      this.updateClimb(dt, input);
      return;
    }
    if (!this.attack && this.dodgeT <= 0 && moving && this.grabCd <= 0 && !this.exhausted) {
      const len = Math.hypot(wx, wz);
      const wall = this.wallAhead(wx / len, wz / len);
      this.pushT = wall ? this.pushT + dt : 0;
      if (wall && (!m.grounded || this.pushT > 0.18)) {
        this.startClimb(wall);
        return;
      }
    } else this.pushT = 0;

    const ready = !this.attack && this.dodgeT <= 0 && this.switchT <= 0;
    const rmb = input.isDown('aim');
    // Clic derecho: apuntar con el arco o con la lanza (para lanzarla); con lo demás, cubrirse con el escudo.
    this.aiming = (this.weapon === 'bow' || this.weapon === 'spear') && rmb && ready;
    const wasBlocking = this.blocking;
    this.blocking = !this.aiming && this.weapon !== 'bow' && rmb && ready && this.owns('shield');
    this.blockT = this.blocking ? (wasBlocking ? this.blockT + dt : 0) : 0;

    this.bowCd -= dt;
    this.spearCd -= dt;
    this.stoneCd -= dt;
    this.dodgeCd -= dt;
    this.comboTimer -= dt;

    // --- Esquiva (toque de Shift) / sprint (mantener) ---
    if (input.isDown('dodge')) this.sprintHeld += dt; else this.sprintHeld = 0;
    if (input.wasPressed('dodge') && this.dodgeCd <= 0 && !this.attack && !this.gliding && this.useStamina(12)) {
      const len = Math.hypot(wx, wz);
      this.dodgeDir = len > 0.1 ? { x: wx / len, z: wz / len } : { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
      this.dodgeT = P.dodgeTime;
      this.dodgeCd = P.dodgeCooldown;
      this.invuln = Math.max(this.invuln, P.dodgeTime);
      this.yaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    }

    // --- Ataque ---
    if (input.wasPressed('attack') && this.switchT <= 0 && !this.game.building?.active && !building) {
      if (this.weapon === 'bow') this.shootArrow();
      else if (this.weapon === 'spear' && this.aiming) this.throwSpear();
      else if (this.attack) this.queuedAttack = true;
      else this.startAttack();
    }
    if (input.wasPressed('stone') && this.stoneCd <= 0) this.throwStone();

    if (this.attack) {
      const a = this.attack, step = a.step, def = this.weaponDef;
      a.t += dt;
      if (!a.hit && a.t >= a.dur * 0.42) {
        a.hit = true;
        const hits = meleeSweep(this.game, this, {
          range: def.range, arcDeg: def.arc, damage: Math.round(step.dmg * this.meleeMult * (ITEMS[this.heldItem()]?.power ?? 1) * (this.weapon === 'sword' && this.game.inventory.has('xiphos_forjado') ? 1.35 : 1)), knockback: step.kb,
          extra: { stun: step.stun, guardBreak: step.guardBreak, weapon: this.weapon },
        });
        const natHit = this.game.nature?.swing(this, def.range, def.arc, this.weapon, step.dmg);
        if (hits || natHit) this.wear(1);
        if (hits) {
          const heavy = step.dmg >= 24;
          this.game.hitStop(heavy ? 0.1 : 0.05);
          this.game.cameraRig.shake(heavy ? 0.4 : 0.15);
        }
      }
      if (a.t >= a.dur) {
        this.attack = null;
        this.comboTimer = CONFIG.combat.sword.comboWindow;
        if (this.queuedAttack) this.startAttack();
      }
    }

    // --- Velocidad horizontal ---
    if (this.dodgeT > 0) {
      this.dodgeT -= dt;
      m.vel.x = this.dodgeDir.x * P.dodgeSpeed;
      m.vel.z = this.dodgeDir.z * P.dodgeSpeed;
    } else {
      const speed = this.attack ? this.weaponDef.moveSpeed
        : this.aiming ? 3 : this.blocking ? 2.2
        : this.sprintHeld > 0.2 && !this.exhausted && moving ? P.sprintSpeed * this.stats.speed * this.armorSpeed : P.walkSpeed * this.stats.speed * this.armorSpeed;
      if (speed > P.walkSpeed * this.stats.speed * this.armorSpeed && m.grounded) this.useStamina(9 * dt);
      const accel = (m.grounded ? P.accel : P.airAccel) * dt;
      m.vel.x += clamp(wx * speed - m.vel.x, accel);
      m.vel.z += clamp(wz * speed - m.vel.z, accel);
      if (this.attack && this.attack.t < this.attack.dur * 0.45) {
        // Pequeña embestida hacia delante al golpear.
        m.vel.x += Math.sin(this.yaw) * 40 * dt;
        m.vel.z += Math.cos(this.yaw) * 40 * dt;
      }
    }
    m.vel.x += this.knock.x;
    m.vel.z += this.knock.z;

    // --- Orientación ---
    if (this.aiming || this.blocking) this.yaw = turnTowards(this.yaw, cam.yaw + Math.PI, 20 * dt);
    else if (!this.attack && this.dodgeT <= 0 && moving) this.yaw = turnTowards(this.yaw, Math.atan2(wx, wz), 14 * dt);

    // --- Salto (coyote + buffer + doble salto) ---
    if (m.grounded) { this.coyote = P.coyoteTime; this.airJumps = P.airJumps; } else this.coyote -= dt;
    this.jumpBuffer = input.wasPressed('jump') ? P.jumpBuffer : this.jumpBuffer - dt;
    if (m.grounded) { this.gliding = false; this.wingsMelted = false; }
    if (this.jumpBuffer > 0 && !this.attack && !this.blocking) {
      if (this.coyote > 0) {
        m.vel.y = P.jumpSpeed; this.coyote = 0; this.jumpBuffer = 0;
      } else if (this.gliding) {
        this.gliding = false; this.jumpBuffer = 0;           // cerrar las alas
      } else if (this.airJumps > 0) {
        m.vel.y = P.jumpSpeed * 0.9; this.airJumps--; this.jumpBuffer = 0;
      } else if (!this.wingsMelted && this.stamina > 0) {
        this.gliding = true; this.jumpBuffer = 0;            // abrir las alas
      }
    }
    if (input.wasReleased('jump') && m.vel.y > 0 && !this.gliding) m.vel.y *= 0.55;

    if (this.gliding) this.updateGlide(dt, wx, wz, moving);

    m.move(dt);
    m.vel.x -= this.knock.x;
    m.vel.z -= this.knock.z;

    if (this.staminaDelay <= 0 && (m.grounded || this.buffs.nectar > 0)) {
      this.stamina = Math.min(this.maxStamina, this.stamina + CONFIG.player.staminaRegen * (this.perk('achaean') ? 1.25 : 1) * (this.mods.stamina ?? 1) * dt);
      if (this.stamina > this.maxStamina * 0.3) this.exhausted = false;
    }

    const hspeed = Math.hypot(m.vel.x, m.vel.z);
    this.phase += hspeed * dt * 1.6;
    this.moveAmount = Math.min(1, (hspeed / P.sprintSpeed) * 1.3);
  }

  // ¿Hay un muro escalable delante? (roca o pared demasiado empinada para andar)
  wallAhead(dx, dz) {
    const p = this.pos;
    const hit = this.game.physics.raycast({ x: p.x, y: p.y + 0.25, z: p.z }, { x: dx, y: 0, z: dz }, this.radius + 0.55, {
      excludeCollider: this.motor.collider, predicate: this.solidOnly,
    });
    if (!hit || hit.normal.y > 0.62) return null;
    return hit;
  }

  startClimb(hit) {
    this.climbing = { n: new THREE.Vector3(hit.normal.x, hit.normal.y, hit.normal.z) };
    this.gliding = false;
    this.attack = null;
    this.airJumps = CONFIG.player.airJumps;
    this.motor.vel.x = this.motor.vel.y = this.motor.vel.z = 0;
  }

  stopClimb(push = 0) {
    const n = this.climbing.n;
    this.climbing = null;
    this.grabCd = 0.35;
    this.motor.vel.x = n.x * push;
    this.motor.vel.z = n.z * push;
  }

  updateClimb(dt, input) {
    const P = CONFIG.player, m = this.motor, p = this.pos;
    const n = this.climbing.n;
    const nh = new THREE.Vector3(n.x, 0, n.z).normalize();
    this.yaw = Math.atan2(-nh.x, -nh.z);

    // Soltarse: Shift, o agotar el vigor.
    if (input.wasPressed('dodge')) return this.stopClimb(4);
    const mv = Math.hypot(input.move.x, input.move.y);
    if (!this.useStamina((mv > 0.1 ? P.climbCost : 3) * dt) || this.stamina <= 0) {
      this.game.hud.floatText(p, 'Sin vigor');
      return this.stopClimb(3);
    }

    // Seguir el muro: rayo hacia él a la altura del pecho.
    const hit = this.game.physics.raycast({ x: p.x, y: p.y + 0.25, z: p.z }, { x: -nh.x, y: 0, z: -nh.z }, this.radius + 0.9, {
      excludeCollider: m.collider, predicate: this.solidOnly,
    });
    if (!hit || hit.normal.y > 0.7) {
      // Cima: impulso para encaramarse.
      this.climbing = null;
      this.grabCd = 0.4;
      m.vel.x = -nh.x * 3.5;
      m.vel.z = -nh.z * 3.5;
      m.vel.y = 6.5;
      m.move(dt);
      return;
    }
    n.lerp(new THREE.Vector3(hit.normal.x, hit.normal.y, hit.normal.z), 0.3).normalize();

    // Abajo del todo: soltarse al tocar suelo.
    if (m.grounded && input.move.y < -0.3) return this.stopClimb(1);

    // Salto de escalada.
    if (input.wasPressed('jump') && this.useStamina(P.climbJumpCost)) {
      const up = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize();
      m.vel.x = up.x * 8 - nh.x * 0.5;
      m.vel.y = up.y * 8;
      m.vel.z = up.z * 8 - nh.z * 0.5;
      this.climbing = null;
      this.grabCd = 0.15;
      m.move(dt);
      return;
    }

    const up = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize();
    const right = new THREE.Vector3(-nh.z, 0, nh.x).negate(); // derecha mirando al muro
    const speed = P.climbSpeed * (this.buffs.nectar > 0 ? 1.4 : 1);
    m.vel.x = (up.x * input.move.y + right.x * input.move.x * 0.8) * speed - nh.x * 1.5;
    m.vel.y = up.y * input.move.y * speed;
    m.vel.z = (up.z * input.move.y + right.z * input.move.x * 0.8) * speed - nh.z * 1.5;
    this.climbPhase += mv * dt * 7;
    m.move(dt, { gravity: false });
    this.moveAmount = 0;
  }

  // Planeo con las alas de Dédalo. Sobre el cráter de Hefesto el aire caliente
  // te sube… pero no subas demasiado: la cera se derrite.
  updateGlide(dt, wx, wz, moving) {
    const P = CONFIG.player, m = this.motor, p = this.pos;
    if (!this.useStamina(P.glideCost * dt) || this.stamina <= 0) { this.gliding = false; return; }
    const speed = P.glideSpeed * this.stats.glide;
    const tx = moving ? wx * speed : Math.sin(this.yaw) * speed * 0.7;
    const tz = moving ? wz * speed : Math.cos(this.yaw) * speed * 0.7;
    m.vel.x += (tx - m.vel.x) * Math.min(1, 2.5 * dt);
    m.vel.z += (tz - m.vel.z) * Math.min(1, 2.5 * dt);
    if (moving) this.yaw = turnTowards(this.yaw, Math.atan2(wx, wz), 3 * dt);
    const v = this.game.terrain.volcano;
    const thermal = v && Math.hypot(p.x - v.x, p.z - v.z) < v.r * 1.4 ? 7 : 0;
    // La gravedad se cancela aquí y la añade Motor.move: dejamos la caída acotada.
    m.vel.y = Math.max(m.vel.y, -P.glideFall);
    if (thermal) m.vel.y = Math.min(m.vel.y + thermal * 3 * dt + 24 * dt, thermal);
    if (p.y > (this.game.props.spots.olympus?.y ?? 240) + 45 && !this.wingsMelted) {
      this.wingsMelted = true;
      this.gliding = false;
      this.game.effects.sparks(new THREE.Vector3(p.x, p.y + 0.5, p.z), 0xfff4e0, 30);
      this.game.hud.toast('Demasiado cerca del sol', 'Dédalo te lo advirtió: ni muy alto, ni muy bajo.', 5);
    }
  }

  startAttack() {
    this.queuedAttack = false;
    const combo = this.weaponDef.combo;
    this.comboIndex = this.comboTimer > 0 ? (this.comboIndex + 1) % combo.length : 0;
    // Autoapuntado suave: gira hacia el enemigo más cercano delante.
    const target = nearestActor(this.game, this, 5, (a) => a.team === 'monster', { yaw: this.yaw, arcDeg: 160 });
    if (target) {
      const p = this.pos, q = target.pos;
      this.yaw = Math.atan2(q.x - p.x, q.z - p.z);
    }
    const step = combo[this.comboIndex];
    this.attack = { t: 0, dur: step.dur, variant: step.variant, hit: false, step };
  }

  // Bloqueo y parada: un golpe frontal se para del todo si la guardia se
  // levantó hace menos de 0.25 s; si no, se reduce. La maza de un cíclope
  // no se para tan fácilmente.
  takeDamage(hit) {
    if (this.dead || this.invuln > 0) return false;
    if (hit.amount < 9000) {
      // Los monstruos pegan menos: el reto está en leerlos, no en aguantar.
      const foe = hit.from && hit.from.team !== 'hero' ? (hit.from.isBoss ? 0.7 : 0.5) : 1;
      hit = { ...hit, amount: Math.max(1, Math.round(hit.amount * foe * this.game.inventory.damageFactor(hit))) };
      this.lastHurt = performance.now() / 1000;
      const f = hit.from?.pos;
      if (f && hit.from !== this) {
        // Ángulo del atacante respecto a la cámara (0 = delante, arriba en pantalla).
        const p = this.pos, cy = this.game.cameraRig.yaw;
        const a = Math.atan2(f.x - p.x, f.z - p.z) - (cy + Math.PI);
        this.game.hud.hitDir?.(-a);
      }
    }
    if (this.blocking && hit.dir) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      if (hit.dir.x * fx + hit.dir.z * fz < -0.3) {
        const p = this.pos;
        const spark = new THREE.Vector3(p.x + fx * 0.6, p.y + 0.4, p.z + fz * 0.6);
        if (this.blockT < (this.stats.aegis ? 0.45 : 0.25) + (this.perk('athena') ? 0.15 : 0) + (this.mods.parry ?? 0) && !hit.from?.isBoss) {
          this.game.effects.sparks(spark, 0xfff0b0, 14);
          this.game.hud.floatText(p, '¡Parada!');
          this.wear(1, this.heldItem('shield'));
          this.game.hitStop(0.12);
          hit.from?.stagger?.(1.8);
          return false;
        }
        this.game.effects.sparks(spark, 0xffd27a, 6);
        this.game.cameraRig.shake(0.15);
        this.wear(1, this.heldItem('shield'));
        const keep = (hit.from?.isBoss ? 0.5 : 0.15) * (this.stats.aegis ? 0.4 : 1);
        this.knock.x += hit.dir.x * (hit.knockback ?? 0) * 0.4;
        this.knock.z += hit.dir.z * (hit.knockback ?? 0) * 0.4;
        this.hp = Math.max(1, this.hp - Math.round(hit.amount * keep));
        this.game.hud.damageNumber({ x: p.x, y: p.y + 1.1, z: p.z }, Math.round(hit.amount * keep), false, true);
        return true;
      }
    }
    return super.takeDamage(hit);
  }

  aimRay() {
    // Dispara hacia donde apunta el centro de la pantalla.
    const cam = this.game.renderer.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const hit = this.game.physics.raycast(cam.position, dir, 200, { excludeCollider: this.motor.collider });
    const target = hit ? new THREE.Vector3(hit.point.x, hit.point.y, hit.point.z) : cam.position.clone().addScaledVector(dir, 200);
    const p = this.pos;
    const origin = new THREE.Vector3(p.x, p.y + 0.55, p.z).addScaledVector(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), 0.5);
    return { origin, dir: target.sub(origin).normalize() };
  }

  shootArrow() {
    if (this.bowCd > 0) return;
    this.bowCd = CONFIG.combat.bow.cooldown;
    const inv = this.game.inventory;
    let type = this.arrowType ?? 'flecha';
    if (type !== 'flecha' && !inv.remove(type, 1)) { type = this.arrowType = 'flecha'; this.game.hud.arrowChanged(type, this.game); }
    const spec = ITEMS[type] ?? {}, comp = inv.has('arco_compuesto');
    const { origin, dir } = this.aimRay();
    this.yaw = Math.atan2(dir.x, dir.z);
    // Maldición de Ártemis: flechas torcidas y débiles.
    const cursed = this.game.curseT > 0;
    if (cursed) dir.add(new THREE.Vector3((Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.12)).normalize();
    this.game.spawnProjectile(new Projectile(this.game, {
      kind: 'arrow', owner: this, pos: origin, vel: dir.multiplyScalar(CONFIG.combat.bow.speed * (comp ? 1.2 : 1)),
      damage: CONFIG.combat.bow.damage * this.stats.bow * (cursed ? 0.5 : 1) * (spec.dmg ?? 1) * (comp ? 1.3 : 1) * (ITEMS[this.heldItem('bow')]?.power ?? 1),
      variant: type, dot: spec.dot,
    }));
    if (type !== 'flecha' && !inv.has(type)) { this.arrowType = 'flecha'; this.game.hud.arrowChanged('flecha', this.game); }
    else if (type !== 'flecha') this.game.hud.arrowChanged(type, this.game);
    this.wear(1, this.heldItem('bow'));
  }

  // Lanzar la lanza (apuntando con clic derecho). Hay que ir a recogerla.
  throwSpear() {
    const it = this.heldItem('spear'), spec = ITEMS[it] ?? {};
    if (this.spearCd > 0 || !this.game.inventory.has(it)) return;
    this.spearCd = 0.8;
    const { origin, dir } = this.aimRay();
    this.yaw = Math.atan2(dir.x, dir.z);
    dir.y += 0.06; dir.normalize();
    origin.y += 0.35;
    this.wear(5, it);
    if (!this.game.inventory.has(it)) return; // se rompió al lanzarla
    this.game.spawnProjectile(new Projectile(this.game, {
      kind: 'spear', item: it, owner: this, pos: origin, vel: dir.multiplyScalar(34), damage: Math.round((spec.throwDmg ?? 40) * this.meleeMult),
    }));
    this.game.inventory.remove(it, 1);
    if (!this.game.flags.spearThrow) {
      this.game.flags.spearThrow = true;
      this.game.hud.toast(`¡${spec.name ?? 'Dory'}!`, it === 'pilum' ? 'El pilum se queda donde cae (y la punta se dobla para que el enemigo no lo devuelva). Ve a recogerlo.' : 'La lanza queda donde cae: ve a recogerla. Aquiles mató a Héctor de un lanzazo… y luego la recuperó.', 5);
    }
  }

  throwStone() {
    this.stoneCd = CONFIG.combat.stone.cooldown;
    const { origin, dir } = this.aimRay();
    dir.y += 0.25;
    dir.normalize();
    this.game.spawnProjectile(new Projectile(this.game, {
      kind: 'stone', owner: this, pos: origin, vel: dir.multiplyScalar(CONFIG.combat.stone.speed), damage: 2,
    }));
  }

  onHurt() {
    this.invuln = CONFIG.player.hurtInvuln;
    this.attack = null;
    this.game.cameraRig.shake(0.3);
  }

  onDeath() {
    this.deadT = 0;
    this.game.onPlayerDeath();
  }

  petrify(t) {
    if (t > 0 && this.riding) this.riding.dismount();
    this.stoneT = t;
    const marble = Assets.materials.marble;
    this.object3d.traverse((o) => {
      if (!o.isMesh) return;
      if (t > 0) { o.userData.mat ??= o.material; o.material = marble; } else if (o.userData.mat) { o.material = o.userData.mat; o.userData.mat = null; }
    });
    if (t > 0) { this.attack = null; this.gliding = false; this.climbing = null; }
  }

  // Teletransporte (ovillo, reaparición): si vas montado, Pegaso se marcha.
  teleport(x, y, z) {
    if (this.riding) { const r = this.riding; this.riding = null; r.state = 'leaving'; }
    super.teleport(x, y, z);
  }

  revive(x, y, z) {
    this.dead = false;
    this.stamina = this.maxStamina;
    this.hp = this.maxHp;
    this.invuln = 2;
    this.teleport(x, y, z);
    this.motor.vel.x = this.motor.vel.y = this.motor.vel.z = 0;
  }

  heal(n) {
    this.hp = Math.min(this.maxHp, this.hp + n);
  }

  sync(alpha) {
    super.sync(alpha);
    if (this.stoneT > 0) return; // estatua: pose congelada
    const a = this.attack, r = this.rig;
    const melee = this.weapon !== 'bow';
    // Armas de Roma o del Norte: su propio modelo sustituye al griego.
    const held = this.heldItem(), alt = r.tools?.['it:' + held];
    r.weapon.visible = this.weapon === 'sword' && !alt;
    r.axe.visible = this.weapon === 'axe' && !alt;
    const bowAlt = r.altBows?.[this.heldItem('bow')];
    r.bow.visible = this.weapon === 'bow' && !bowAlt;
    if (r.altBows) for (const [id, m] of Object.entries(r.altBows)) m.visible = this.weapon === 'bow' && m === bowAlt;
    if (r.tools) {
      // Herramientas y armas fabricadas en la mano (la de pedernal o la de bronce).
      for (const [key, m] of Object.entries(r.tools)) {
        if (key.startsWith('it:')) { m.visible = m === alt; continue; }
        const [id, tier] = key.split(':');
        m.visible = this.weapon === id && !alt && (!tier || +tier === this.toolTier(id));
      }
      // Xiphos forjado: hoja de bronce bruñido.
      if (this.game.inventory.has('xiphos_forjado') && !r.weapon.userData.forged) {
        r.weapon.userData.forged = true;
        r.weapon.traverse((o) => { if (o.isMesh && o.material.metalness === 1 && o.material.color.r > 0.7 && o.material.color.b > 0.7) { o.material = o.material.clone(); o.material.color.set(0xe8b878); o.material.roughness = 0.18; } });
      }
    }
    r.shieldArm.visible = melee && !this.game.selecting && this.owns('shield'); // retrato limpio al elegir héroe
    if (r.altShields) {
      // Escudo propio del mundo: el aspis se oculta pero el brazo sigue en guardia.
      const sh = r.altShields[this.heldItem('shield')];
      for (const c of r.shieldArm.children) c.visible = !sh;
      for (const m of Object.values(r.altShields)) m.visible = r.shieldArm.visible && m === sh;
    }
    r.shield.visible = !melee;
    // Alas: se despliegan al abrirlas (como las de Pegaso), baten suave al planear
    // y se recogen antes de desaparecer al tocar tierra.
    const wt = performance.now() / 1000;
    const wdt = Math.min(0.05, Math.max(0, wt - (this._wingT ?? wt)));
    this._wingT = wt;
    this._wingOpen = THREE.MathUtils.clamp((this._wingOpen ?? 0) + (this.gliding ? 1 : -1) * wdt * 4, 0, 1);
    this.wings.visible = this._wingOpen > 0.01;
    if (this.wings.visible) {
      const open = this._wingOpen * this._wingOpen * (3 - 2 * this._wingOpen), f = 1 - open;
      const beat = Math.sin(wt * 2.6) * 0.07 * open + (this.motor.vel.y > 0 ? Math.sin(wt * 9) * 0.25 : 0);
      for (const w of this.wings.userData.wings) {
        const s = w.side;
        w.root.rotation.order = 'YXZ';
        w.root.rotation.set(f * Math.PI / 2, s * (0.12 + f * 1.3), s * (beat + 0.08 * open) - s * 0.2 * f);
        w.segs[1].rotation.set(0, s * f * 2.95, -s * beat * 0.4);
        w.segs[2].rotation.set(0, -s * f * 2.95, -s * beat * 0.5);
        for (const m of w.feathers) m.morphTargetInfluences[0] = f;
      }
    }
    // Inclinación en las curvas (giro × velocidad), aterrizajes y mirada.
    const dtS = Math.min(0.05, Math.max(1e-3, (performance.now() - (this._lastSync ?? performance.now() - 16)) / 1000));
    this._lastSync = performance.now();
    let dy = this.yaw - (this._prevYaw ?? this.yaw); dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this._prevYaw = this.yaw;
    const sp = Math.hypot(this.motor.vel.x, this.motor.vel.z);
    const leanT = this.motor.grounded && !this.attack ? THREE.MathUtils.clamp(-(dy / dtS) * sp * 0.012, -0.28, 0.28) : 0;
    this._lean = (this._lean ?? 0) + (leanT - (this._lean ?? 0)) * Math.min(1, dtS * 8);
    const grounded = this.motor.grounded;
    if (grounded && this._wasAir && (this._fallV ?? 0) < -6) this._landT = Math.min(1, -this._fallV / 18);
    this._wasAir = !grounded;
    if (!grounded) this._fallV = this.motor.vel.y;
    this._landT = Math.max(0, (this._landT ?? 0) - dtS * 3.5);
    const cam = this.game.cameraRig;
    let ly = cam.yaw + Math.PI - this.yaw; ly = Math.atan2(Math.sin(ly), Math.cos(ly));
    // De cara a la cámara no gira la cabeza del revés: mira al frente.
    const lk = 1 - THREE.MathUtils.smoothstep(Math.abs(ly), 1.6, 2.3);
    animateHumanoid(r, {
      lean: this._lean,
      land: this._landT > 0 ? 1 - this._landT : 0,
      look: this.game.selecting || this.riding ? null : { yaw: ly * lk, pitch: (cam.pitch - 0.3) * 0.5 * lk },
      climb: this.climbing ? this.climbPhase : null,
      glide: this.gliding,
      move: this.moveAmount ?? 0,
      phase: this.phase,
      air: !this.motor.grounded && !this.climbing && !this.game.selecting,
      aim: this.aiming,
      block: this.blocking,
      attack: a ? { t: a.t / a.dur, variant: a.variant } : null,
      dodge: this.dodgeT > 0 ? 1 - this.dodgeT / CONFIG.player.dodgeTime : 0,
      hurt: this.hurtAnim,
      dead: this.dead ? Math.min(1, this.deadT * 2) : 0,
    });
    // Sin atacar ni en guardia, la espada se lleva relajada, con la punta hacia abajo.
    const relax = !a && !this.blocking && !this.aiming ? 0.45 + 0.3 * (1 - (this.moveAmount ?? 0)) : 0;
    r.weapon.rotation.x += (Math.PI / 2 + relax - r.weapon.rotation.x) * Math.min(1, dtS * 12);
    if (this.riding) {
      // A horcajadas sobre Pegaso: piernas abiertas y dobladas, manos en la crin.
      r.legL.rotation.set(-1.15, 0, -0.55);
      r.legR.rotation.set(-1.15, 0, 0.55);
      r.kneeL.rotation.x = r.kneeR.rotation.x = 1.35;
      r.armL.rotation.set(-0.85, 0, -0.15);
      r.armR.rotation.set(-0.85, 0, 0.15);
      r.elbowL.rotation.x = r.elbowR.rotation.x = -0.5;
      r.torso.rotation.x = 0.12 + (this.riding.flying ? 0.15 : 0);
      r.body.rotation.z = (this.riding.flying ? this.riding.bank : 0) * 0.8;
      const s = this.riding.seat();
      this.object3d.position.set(s.x, s.y, s.z);
      this.object3d.rotation.y = this.riding.yaw;
      this.object3d.position.y += this.riding.rig.body.position.y - 1.18; // sube y baja con el galope
      if (r.cape) r.cape.rotation.x = 0.4 + Math.min(1, (this.riding.speed ?? 0) / 20) * 0.9;
    }
    // Parpadeo durante la invulnerabilidad tras recibir daño.
    this.object3d.visible = !(this.invuln > 0 && this.dodgeT <= 0 && !this.dead && Math.floor(this.invuln * 20) % 2);
  }
}

function clamp(v, max) {
  return Math.max(-max, Math.min(max, v));
}
