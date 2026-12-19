// Base de toda entidad: cuerpo físico opcional + objeto 3D opcional.
// Ciclo por paso fijo: snapshot() -> update(dt) -> world.step() -> afterStep(dt)
// Por frame: sync(alpha) interpola la posición entre el paso anterior y el actual.
export class Entity {
  constructor(game) {
    this.game = game;
    this.body = null;
    this.object3d = null;
    this.alive = true;
    this.prev = { x: 0, y: 0, z: 0 };
  }

  update(_dt) {}
  afterStep(_dt) {}

  get pos() {
    return this.body ? this.body.translation() : this.object3d.position;
  }

  snapshot() {
    if (!this.body) return;
    const t = this.body.translation();
    this.prev.x = t.x; this.prev.y = t.y; this.prev.z = t.z;
  }

  sync(alpha = 1) {
    if (!this.body || !this.object3d) return;
    const t = this.body.translation(), p = this.prev;
    this.object3d.position.set(p.x + (t.x - p.x) * alpha, p.y + (t.y - p.y) * alpha, p.z + (t.z - p.z) * alpha);
  }

  teleport(x, y, z) {
    this.body.setTranslation({ x, y, z }, true);
    this.prev.x = x; this.prev.y = y; this.prev.z = z;
  }

  destroy() {
    if (!this.alive) return;
    this.alive = false;
    if (this.body) this.game.physics.remove(this.body);
    if (this.object3d) this.object3d.removeFromParent();
  }
}
