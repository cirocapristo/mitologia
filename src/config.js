// Parámetros globales de juego. Unidades: metros, segundos.
import { REALM } from './realms/realm.js';
const WORLD = 3000;

export const CONFIG = {
  physics: {
    gravity: -24,
    fixedDt: 1 / 60,
    maxSubSteps: 5,
  },
  world: {
    size: WORLD,      // la isla mide size × size metros
    resolution: 620,  // subdivisiones del terreno (físico y visual) ≈ 4,8 m
    seed: 11,
    spawn: { x: 14 * (WORLD / 2000), z: 414 * (WORLD / 2000) }, // (diseñado para 2 km)
    snowLine: REALM.world.snowLine ?? 120, // en el Norte nieva mucho más abajo
  },
  player: {
    radius: 0.35,
    halfHeight: 0.55, // mitad de la parte cilíndrica: altura total 1.8 m
    walkSpeed: 5.5,
    sprintSpeed: 9,
    accel: 45,
    airAccel: 14,
    jumpSpeed: 9,
    airJumps: 1, // doble salto
    coyoteTime: 0.12,
    jumpBuffer: 0.12,
    maxFallSpeed: 40,
    dodgeSpeed: 15,
    dodgeTime: 0.28,
    dodgeCooldown: 0.45,
    maxHealth: 100,
    hurtInvuln: 0.6,
    maxStamina: 100,
    staminaRegen: 28,
    climbSpeed: 3.2,
    climbCost: 9,       // vigor por segundo escalando
    climbJumpCost: 18,
    glideCost: 6,       // vigor por segundo planeando
    glideFall: 2.6,     // velocidad máxima de caída planeando
    glideSpeed: 12,
  },
  combat: {
    sword: { damage: [12, 12, 24], range: 2.5, arc: 120, comboWindow: 0.45 },
    bow: { damage: 18, speed: 55, cooldown: 0.35 },
    stone: { speed: 22, cooldown: 1.2 },
  },
  camera: {
    fov: 55,
    distance: 5.5,
    height: 1.5,
    sensitivity: 0.0024,
    aimDistance: 2.4,
    aimShoulder: 0.75,
    aimFov: 42,
  },
  debug: false,
};
