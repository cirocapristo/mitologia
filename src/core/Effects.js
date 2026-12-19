import * as THREE from 'three';

// Efectos breves: ondas de choque y chispas de impacto.
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 48);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.sparkGeo = new THREE.IcosahedronGeometry(0.06, 0);
  }

  shockwave(pos, radius) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: 0xd8c7a0, transparent: true, opacity: 0.8, depthWrite: false }));
    m.position.copy(pos).y += 0.15;
    this.scene.add(m);
    this.items.push({ m, t: 0, dur: 0.5, update: (k) => { m.scale.setScalar(0.5 + k * radius); m.material.opacity = 0.8 * (1 - k); } });
  }

  // Polvo: bocanadas suaves que crecen, suben un poco y se desvanecen.
  dust(pos, color = 0x9a948a, n = 6, size = 1) {
    this.dustTex ??= (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    for (let i = 0; i < n; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dustTex, color, transparent: true, depthWrite: false, opacity: 0.6 }));
      m.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * size, (Math.random() - 0.3) * size * 0.5, (Math.random() - 0.5) * size));
      const v = new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.4 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2).multiplyScalar(size);
      const s0 = (0.4 + Math.random() * 0.4) * size;
      this.scene.add(m);
      this.items.push({ m, t: 0, dur: 1 + Math.random() * 0.6, update: (k, dt) => {
        m.position.addScaledVector(v, dt); v.multiplyScalar(0.96);
        m.scale.setScalar(s0 * (1 + k * 2.2)); m.material.opacity = 0.55 * (1 - k) * Math.min(1, k * 8);
      } });
    }
  }

  sparks(pos, color = 0xffd27a, n = 8) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.sparkGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
      m.position.copy(pos);
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 4);
      this.scene.add(m);
      this.items.push({ m, t: 0, dur: 0.35, update: (k, dt) => { m.position.addScaledVector(v, dt); v.y -= 15 * dt; m.material.opacity = 1 - k; } });
    }
  }

  update(dt) {
    this.items = this.items.filter((it) => {
      it.t += dt;
      const k = Math.min(1, it.t / it.dur);
      it.update(k, dt);
      if (k >= 1) {
        it.m.removeFromParent();
        it.m.material.dispose();
        return false;
      }
      return true;
    });
  }
}
