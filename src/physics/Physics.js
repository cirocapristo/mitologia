import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../config.js';

const IDENTITY = { x: 0, y: 0, z: 0, w: 1 };

// Envoltorio del mundo físico 3D. Cada collider puede tener un "dueño"
// (entidad) y una etiqueta de parte (p. ej. 'eye' en el cíclope).
export class Physics {
  constructor() {
    this.world = new RAPIER.World({ x: 0, y: CONFIG.physics.gravity, z: 0 });
    this.world.timestep = CONFIG.physics.fixedDt;
    this.owners = new Map(); // collider.handle -> { entity, part }
  }

  step() {
    this.world.step();
  }

  register(collider, entity, part = null) {
    this.owners.set(collider.handle, { entity, part });
  }

  ownerOf(collider) {
    return this.owners.get(collider.handle) ?? null;
  }

  // Entidades cuyo collider toca una esfera.
  overlapSphere(pos, radius, exclude) {
    const found = new Set();
    this.world.intersectionsWithShape(pos, IDENTITY, new RAPIER.Ball(radius), (c) => {
      const o = this.ownerOf(c);
      if (o && o.entity !== exclude) found.add(o.entity);
      return true;
    });
    return found;
  }

  // Rayo: devuelve { point, distance, normal, entity, part, collider } o null.
  raycast(origin, dir, maxDist, { excludeCollider, excludeBody, predicate } = {}) {
    const ray = new RAPIER.Ray(origin, dir);
    const hit = this.world.castRayAndGetNormal(
      ray, maxDist, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined,
      excludeCollider, excludeBody, predicate,
    );
    if (!hit) return null;
    const t = hit.timeOfImpact;
    const o = this.ownerOf(hit.collider);
    return {
      distance: t,
      point: { x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t },
      normal: hit.normal,
      entity: o?.entity ?? null,
      part: o?.part ?? null,
      collider: hit.collider,
    };
  }

  remove(body) {
    for (let i = 0; i < body.numColliders(); i++) this.owners.delete(body.collider(i).handle);
    this.world.removeRigidBody(body);
  }

  dispose() {
    this.world.free();
    this.owners.clear();
  }
}

export { RAPIER };
