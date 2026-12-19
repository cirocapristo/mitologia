import { RAPIER } from '../physics/Physics.js';
import { CONFIG } from '../config.js';

// Movimiento de personaje sobre el suelo con el KinematicCharacterController:
// gravedad, rampas, escalones y empuje. Lo usan el héroe y los enemigos de a pie.
export class Motor {
  constructor(game, owner, { x, y, z, radius, halfHeight }) {
    const { world } = game.physics;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z));
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(halfHeight, radius), this.body);
    game.physics.register(this.collider, owner, 'actor');

    this.controller = world.createCharacterController(0.03);
    this.controller.setUp({ x: 0, y: 1, z: 0 });
    this.controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((40 * Math.PI) / 180);
    this.controller.enableAutostep(0.45, 0.2, false);
    this.controller.enableSnapToGround(0.4);
    this.controller.setApplyImpulsesToDynamicBodies(true);

    this.vel = { x: 0, y: 0, z: 0 };
    this.grounded = false;
    this.footOffset = halfHeight + radius;
  }

  // Mueve con la velocidad actual (this.vel) aplicando gravedad.
  // Devuelve el desplazamiento realizado.
  move(dt, { gravity = true, collideActors = true } = {}) {
    if (gravity) {
      if (this.grounded && this.vel.y <= 0) this.vel.y = -2;
      else this.vel.y = Math.max(this.vel.y + CONFIG.physics.gravity * dt, -CONFIG.player.maxFallSpeed);
    }
    const desired = { x: this.vel.x * dt, y: this.vel.y * dt, z: this.vel.z * dt };
    this.controller.computeColliderMovement(
      this.collider, desired,
      // Los actores son cuerpos cinemáticos: con collideActors=false solo cuenta el escenario fijo.
      // (Con flags y no con predicado: el predicado no siempre se respeta.)
      collideActors ? RAPIER.QueryFilterFlags.EXCLUDE_SENSORS
        : RAPIER.QueryFilterFlags.EXCLUDE_SENSORS | RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC | RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC,
    );
    const m = this.controller.computedMovement();
    const wasRising = this.vel.y > 0;
    this.grounded = this.controller.computedGrounded();
    if (wasRising && m.y < desired.y - 1e-4) this.vel.y = 0; // techo
    const t = this.body.translation();
    this.body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    return m;
  }

  destroy(game) {
    game.physics.world.removeCharacterController(this.controller);
  }
}
