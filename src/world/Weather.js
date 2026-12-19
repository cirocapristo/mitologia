import * as THREE from 'three';
import { regionAt } from './regions.js';
import { wetUniforms } from './Terrain.js';

// El clima de Zeus: de vez en cuando el cielo se cubre, llueve, caen rayos
// (con su trueno, que llega tarde según la distancia) y al escampar Iris, la
// mensajera de los dioses, tiende su arco en el cielo opuesto al sol.
//
// Ciclo: despejado → se nubla → tormenta → escampa → arcoíris → despejado.
// En el Hades, la fragua y la isla de las Gorgonas no llueve (allí no hay cielo
// para Iris). game.weather.force('storm' | 'rainbow' | 'clear') para probar.

const N = 7000, BOX = 36, H = 22;
const STATES = {
  clear: { w: 0, next: 'gather', dur: [240, 420] },
  gather: { w: 0.55, next: 'storm', dur: [35, 45] },
  storm: { w: 1, next: 'clearing', dur: [70, 100] },
  clearing: { w: 0.25, next: 'rainbow', dur: [20, 25] },
  rainbow: { w: 0, next: 'clear', dur: [70, 90] },
};
const rnd = (a, b) => a + Math.random() * (b - a);

export class Weather {
  constructor(game) {
    this.game = game;
    this.state = 'clear';
    this.t = 150; // primera tormenta a los pocos minutos de partida
    this.w = 0; // tormenta (visual)
    this.rain = 0; // lluvia que cae
    this.wet = 0; // suelo mojado (tarda en secarse)
    this.bow = 0;
    this.flash = 0;
    this.boltT = 4;
    this.boltLife = 0;
    this.flashes = [];
    this.thunders = [];
    this.renderer = game.renderer;
    this.renderer.weather = { w: 0, flash: 0, bow: 0 };
    this.initRain();
    this.bolt = null;
  }

  force(s) { this.state = s; this.t = STATES[s].dur[1]; if (s === 'rainbow') this.announced = false; }

  // ---------- Lluvia: rayas en una caja que sigue a la cámara (todo en GPU) ----------
  initRain() {
    const pos = new Float32Array(N * 2 * 3), seed = new Float32Array(N * 2 * 4), end = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const s = [Math.random() * BOX, Math.random() * H, Math.random() * BOX, Math.random()];
      for (let k = 0; k < 2; k++) { seed.set(s, (i * 2 + k) * 4); end[i * 2 + k] = k; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.rainU = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uWind: { value: new THREE.Vector2(1.6, 0.7) }, uLight: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.rainU,
      vertexShader: `
        attribute vec4 aSeed; attribute float aEnd;
        uniform float uTime, uAmt; uniform vec3 uCam; uniform vec2 uWind;
        varying float vA;
        void main() {
          float sp = 11.0 + aSeed.w * 4.0;
          vec3 vel = vec3(uWind.x, -sp, uWind.y);
          vec3 box = vec3(${BOX.toFixed(1)}, ${H.toFixed(1)}, ${BOX.toFixed(1)});
          vec3 p = mod(aSeed.xyz + vel * uTime - uCam + box * 0.5, box) - box * 0.5;
          p.y += 4.0;
          // Cola de la raya, a lo largo de la velocidad (más larga cuanto más rápida).
          p -= normalize(vel) * aEnd * (0.45 + aSeed.w * 0.25);
          float edge = 1.0 - smoothstep(0.32, 0.5, max(abs(p.x), abs(p.z)) / box.x);
          vA = step(aSeed.w, uAmt) * edge * (aEnd > 0.5 ? 0.0 : 1.0) * 0.55 + step(aSeed.w, uAmt) * edge * aEnd * 0.0;
          vA = step(aSeed.w, uAmt) * edge * mix(0.5, 0.05, aEnd);
          gl_Position = projectionMatrix * viewMatrix * vec4(p + uCam, 1.0);
        }`,
      fragmentShader: `
        uniform float uLight; varying float vA;
        void main() { gl_FragColor = vec4(vec3(0.72, 0.76, 0.82) * uLight, vA); }`,
      transparent: true, depthWrite: false,
    });
    this.rainMesh = new THREE.LineSegments(g, mat);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.renderOrder = 5;
    this.game.renderer.scene.add(this.rainMesh);
  }

  // ---------- Rayo: zigzag ramificado, brillante, un instante ----------
  strike(cam) {
    const a = Math.random() * Math.PI * 2, d = rnd(160, 480);
    const T = this.game.terrain;
    const x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d;
    const y0 = Math.max(0, T.heightAt(x, z)), top = y0 + rnd(220, 300);
    const segs = [];
    const zig = (p, q, depth, w) => {
      // Desplazamiento del punto medio, recursivo (con alguna rama lateral).
      const len = p.distanceTo(q);
      if (len < 9 || depth > 7) { segs.push([p, q, w]); return; }
      const m = p.clone().lerp(q, 0.5).add(new THREE.Vector3(rnd(-1, 1), rnd(-0.3, 0.3), rnd(-1, 1)).multiplyScalar(len * 0.22));
      zig(p, m, depth + 1, w);
      zig(m, q, depth + 1, w);
      if (depth > 1 && depth < 5 && Math.random() < 0.28) {
        const b = m.clone().add(new THREE.Vector3(rnd(-1, 1), rnd(-1.2, -0.4), rnd(-1, 1)).multiplyScalar(len * 0.7));
        zig(m, b, depth + 2, w * 0.5);
      }
    };
    zig(new THREE.Vector3(x + rnd(-40, 40), top, z + rnd(-40, 40)), new THREE.Vector3(x, y0, z), 0, 1);
    const geos = segs.map(([p, q, w]) => {
      const dir = q.clone().sub(p), g = new THREE.CylinderGeometry(0.5 * w, 0.5 * w, dir.length(), 4, 1, true);
      g.translate(0, dir.length() / 2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
      g.translate(p.x, p.y, p.z);
      return g;
    });
    if (this.bolt) { this.bolt.geometry.dispose(); this.game.renderer.scene.remove(this.bolt); }
    const merged = new THREE.BufferGeometry();
    // Unir a mano (todas son CylinderGeometry con el mismo formato).
    const parts = geos.map((g) => g.toNonIndexed());
    const total = parts.reduce((s, g) => s + g.attributes.position.count, 0), arr = new Float32Array(total * 3);
    let o = 0;
    for (const g of parts) { arr.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
    merged.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.bolt = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, 3.8, 5), fog: false, toneMapped: false }));
    this.bolt.frustumCulled = false;
    this.game.renderer.scene.add(this.bolt);
    // Parpadeo: dos o tres destellos en un cuarto de segundo.
    this.flashes = [0, 0.07, 0.16, Math.random() < 0.5 ? 0.3 : -1].filter((v) => v >= 0).map((v) => ({ at: v, done: false }));
    this.flashT = 0;
    this.boltLife = 0.42;
    // El trueno llega a la velocidad del sonido.
    this.thunders.push({ at: performance.now() / 1000 + d / 343, near: d < 220 });
  }

  // ---------- Sonido sintetizado (el juego no tiene audio grabado) ----------
  audio() {
    if (this.ctx === undefined) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; }
      if (!this.ctx) return null;
      // Volumen general (Opciones): todo el sonido pasa por aquí.
      this.out = this.ctx.createGain(); this.out.gain.value = this.game.settings?.volume ?? 0.8; this.out.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
      let b = 0;
      for (let i = 0; i < len; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = (Math.random() * 2 - 1) * 0.6 + b * 2; }
      this.noise = buf;
      // Lluvia: ruido filtrado en bucle, volumen según la lluvia.
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.4;
      this.rainGain = this.ctx.createGain(); this.rainGain.gain.value = 0;
      src.connect(f).connect(this.rainGain).connect(this.out);
      src.start();
    }
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  thunder(near) {
    const ctx = this.audio();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime, src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = near ? 0.55 : 0.32;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(near ? 900 : 300, now); f.frequency.exponentialRampToValueAtTime(90, now + 3.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(near ? 0.55 : 0.3, now + (near ? 0.03 : 0.4));
    // Retumbo: varios golpes que se apagan.
    for (let i = 1; i < 5; i++) g.gain.linearRampToValueAtTime((near ? 0.4 : 0.22) * (1 - i / 5) * (0.6 + Math.random() * 0.4), now + 0.4 + i * rnd(0.3, 0.6));
    g.gain.exponentialRampToValueAtTime(0.001, now + 4.5);
    src.connect(f).connect(g).connect(this.out);
    src.start(now, Math.random());
    src.stop(now + 4.6);
  }

  update(dt) {
    const g = this.game, cam = g.renderer.camera.position, now = performance.now() / 1000;
    // Máquina de estados.
    this.t -= dt;
    if (this.t <= 0) {
      this.state = STATES[this.state].next;
      this.t = rnd(...STATES[this.state].dur);
      if (this.state === 'rainbow') this.announced = false;
    }
    const rid = regionAt(cam.x, cam.z).region.id;
    const sky = rid !== 'hades' && rid !== 'hephaestus' && rid !== 'gorgons';
    const target = sky ? STATES[this.state].w : 0;
    this.w += (target - this.w) * Math.min(1, dt * 0.12);
    const rainT = sky && (this.state === 'storm' || this.state === 'gather' && this.t < 12) ? (this.state === 'storm' ? 1 : 0.35) : this.state === 'clearing' && sky ? 0.15 : 0;
    this.rain += (rainT - this.rain) * Math.min(1, dt * 0.25);
    this.wet = this.rain > 0.1 ? Math.min(1, this.wet + dt * 0.03 * this.rain) : Math.max(0, this.wet - dt * 0.012);
    const sunY = g.daynight?.sunDir.y ?? 0.4; // el arcoíris solo con el sol bajo-medio y arriba
    const bowT = sky && sunY > 0.04 && sunY < 0.72 && this.state === 'rainbow' ? Math.min(1, (STATES.rainbow.dur[0] - Math.max(0, this.t - 10)) / 8) * Math.min(1, this.t / 15) : 0;
    this.bow += (Math.max(0, bowT) - this.bow) * Math.min(1, dt * 0.5);
    if (this.state === 'rainbow' && this.bow > 0.4 && !this.announced) {
      this.announced = true;
      g.hud?.toast?.('Ἶρις', 'La mensajera de los dioses tiende su arco sobre la isla', 5);
    }

    // Rayos durante la tormenta.
    if (this.state === 'storm' && sky && this.w > 0.7) {
      this.boltT -= dt;
      if (this.boltT <= 0) { this.boltT = rnd(5, 14); this.strike(cam); }
    }
    this.flash *= Math.exp(-dt * 14);
    if (this.flashes.length) {
      this.flashT += dt;
      for (const f of this.flashes) if (!f.done && this.flashT >= f.at) { f.done = true; this.flash = 1; }
      if (this.flashes.every((f) => f.done) && this.flash < 0.05) this.flashes = [];
    }
    // El rayo queda visible algo menos de medio segundo y parpadea con los destellos.
    this.boltLife -= dt;
    if (this.bolt) { this.bolt.visible = this.boltLife > 0; this.bolt.material.color.setRGB(2 + this.flash * 3, 2.2 + this.flash * 3.2, 3 + this.flash * 3.5); }
    for (const th of this.thunders) if (!th.done && now >= th.at) { th.done = true; this.thunder(th.near); }
    this.thunders = this.thunders.filter((th) => !th.done);

    // Al renderer, al terreno y a la lluvia.
    const R = this.renderer.weather;
    R.w = this.w; R.flash = this.flash; R.bow = this.bow;
    wetUniforms.uWet.value = this.wet;
    wetUniforms.uRain.value = this.rain;
    wetUniforms.uTime.value = now;
    wetUniforms.uSky.value.copy(this.renderer.scene.fog.color).multiplyScalar(1.0 + this.flash * 2);
    this.rainU.uTime.value = now;
    this.rainU.uCam.value.copy(cam);
    this.rainU.uAmt.value = this.rain;
    this.rainU.uLight.value = (this.renderer.dim ?? 1) * 0.8 + this.flash * 1.5;
    this.rainMesh.visible = this.rain > 0.01;
    if (this.rain > 0.01 || this.rainGain) {
      const ctx = this.rain > 0.01 ? this.audio() : this.ctx;
      if (ctx && this.rainGain) this.rainGain.gain.setTargetAtTime(this.rain * 0.12, ctx.currentTime, 0.5);
    }
  }
}
