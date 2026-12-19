import * as THREE from 'three';
import { regionAt } from './regions.js';
import { fireSprites } from './Building.js';

// Vida del mundo, sin fantasía de más:
//  · Paisaje sonoro sintetizado: cigarras de día (el sonido del verano griego),
//    grillos de noche, olas cerca de la costa, viento en las alturas, la
//    lechuza, cencerros de ovejas y pasos que suenan distinto según el suelo.
//  · Luciérnagas sobre la hierba en las noches despejadas.
//  · La lechuza de Atenea, posada en un árbol de noche; te sigue con la cabeza.
//  · Delfines saltando cerca de la costa de día.
//  · Huellas en tierra y arena, polvo al correr y salpicaduras en charcos.
//  · Hojas que caen de los árboles con el viento.
//  · Los braseros de los altares arden de verdad y alumbran de noche.
//  · Bruma en los valles al amanecer.

const ss = THREE.MathUtils.smoothstep;
const NFF = 110, NPRINT = 70, NLEAF = 36, NDOLPH = 4;

function noiseBuffer(ctx, secs = 2) {
  const len = ctx.sampleRate * secs, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function footTexture() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath(); g.ellipse(16, 22, 9, 17, 0, 0, 7); g.fill(); // planta (sandalia)
  g.beginPath(); g.ellipse(16, 50, 7, 10, 0, 0, 7); g.fill(); // talón
  const t = new THREE.CanvasTexture(c);
  return t;
}

function leafTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(16, 1); g.quadraticCurveTo(29, 16, 16, 31); g.quadraticCurveTo(3, 16, 16, 1); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(16, 2); g.lineTo(16, 30); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Lechuza (Athene noctua: pequeña, parda moteada, ojos amarillos).
function owlModel() {
  const g = new THREE.Group();
  const brown = new THREE.MeshStandardMaterial({ color: 0x6e5a44, roughness: 0.95 });
  const pale = new THREE.MeshStandardMaterial({ color: 0xb8a68a, roughness: 0.95 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), brown);
  body.scale.set(1, 1.35, 0.95); body.position.y = 0.16;
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), pale);
  belly.scale.set(0.9, 1.2, 0.6); belly.position.set(0, 0.14, 0.06);
  const head = new THREE.Group(); head.position.y = 0.34;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10), brown);
  skull.scale.set(1.08, 0.92, 1);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), pale);
  face.rotation.x = Math.PI / 2; face.position.z = 0.04; face.scale.set(1.05, 1, 0.5);
  const eyeM = new THREE.MeshStandardMaterial({ color: 0xffcf3a, emissive: 0xffb020, emissiveIntensity: 0.6, roughness: 0.2 });
  const pupilM = new THREE.MeshBasicMaterial({ color: 0x050505 });
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), eyeM); e.position.set(0.038 * s, 0.01, 0.088);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), pupilM); p.position.set(0.038 * s, 0.01, 0.11);
    head.add(e, p);
  }
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 6), new THREE.MeshStandardMaterial({ color: 0x8c8470 }));
  beak.rotation.x = Math.PI / 2 + 0.5; beak.position.set(0, -0.025, 0.1);
  head.add(skull, face, beak);
  const wingL = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), brown);
  wingL.scale.set(0.35, 1.2, 0.9); wingL.position.set(-0.115, 0.15, -0.01);
  const wingR = wingL.clone(); wingR.position.x = 0.115;
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 6), brown); tail.position.set(0, 0.0, -0.08); tail.rotation.x = -2.6;
  const footM = new THREE.MeshStandardMaterial({ color: 0x9a9070 });
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 5), footM); f.position.set(0.04 * s, 0.0, 0.03); g.add(f); }
  g.add(body, belly, head, wingL, wingR, tail);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { root: g, head, wingL, wingR };
}

// Delfín mular: cuerpo fusiforme, gris oscuro por arriba y claro por abajo.
function dolphinModel() {
  // Perfil (cola → cabeza): pedúnculo caudal fino, máximo grosor tras la cabeza, melón.
  const prof = [[0, 0.025], [0.1, 0.05], [0.22, 0.1], [0.4, 0.2], [0.55, 0.27], [0.68, 0.3], [0.8, 0.27], [0.88, 0.22], [0.94, 0.15], [0.98, 0.08], [1, 0.01]];
  const pts = prof.map(([t, r]) => new THREE.Vector2(r, t * 2.4));
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.scale(0.82, 1, 1); // algo aplanado de lado
  geo.rotateX(Math.PI / 2); // eje a lo largo de z (cabeza en +z)
  geo.translate(0, 0, -1.2);
  // Contrasombreado por color de vértice.
  const pos = geo.attributes.position, col = [];
  for (let i = 0; i < pos.count; i++) { const k = ss(pos.getY(i), -0.14, 0.08); col.push(0.42 - 0.38 * k, 0.44 - 0.39 * k, 0.47 - 0.4 * k); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.0 });
  const g = new THREE.Group();
  const body = new THREE.Mesh(geo, m);
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a3036, roughness: 0.35, side: THREE.DoubleSide });
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.42, 4), dark);
  fin.scale.set(0.3, 1, 1.5); fin.position.set(0, 0.42, -0.05); fin.rotation.x = -0.55;
  // Aleta caudal en media luna, horizontal.
  const fs = new THREE.Shape();
  fs.moveTo(0, 0.05); fs.quadraticCurveTo(0.18, 0.0, 0.38, -0.2); fs.quadraticCurveTo(0.2, -0.12, 0.0, -0.1);
  fs.quadraticCurveTo(-0.2, -0.12, -0.38, -0.2); fs.quadraticCurveTo(-0.18, 0.0, 0, 0.05);
  const fg = new THREE.ExtrudeGeometry(fs, { depth: 0.025, bevelEnabled: false });
  fg.rotateX(Math.PI / 2); fg.translate(0, 0.012, 0);
  const fluke = new THREE.Mesh(fg, dark);
  fluke.position.set(0, 0, -1.12);
  const flip = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.16), dark);
  flip.position.set(0, -0.14, 0.45); flip.rotation.x = 0.3;
  const beak = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.07, 0.24, 8), m);
  beak.rotation.x = Math.PI / 2; beak.position.set(0, -0.06, 1.24);
  g.add(body, fin, fluke, flip, beak);
  return g;
}

export class Ambience {
  constructor(game) {
    this.game = game;
    const scene = game.renderer.scene;
    this.t = 0;

    // ---- Luciérnagas ----
    const fg = new THREE.BufferGeometry();
    this.ffPos = new Float32Array(NFF * 3);
    this.ff = Array.from({ length: NFF }, () => ({ p: new THREE.Vector3(), base: 0, ph: Math.random() * 20, sp: 0.5 + Math.random(), alive: false }));
    fg.setAttribute('position', new THREE.BufferAttribute(this.ffPos, 3));
    fg.setAttribute('ph', new THREE.BufferAttribute(new Float32Array(NFF).map(() => Math.random() * 30), 1));
    this.ffU = { uTime: { value: 0 }, uK: { value: 0 } };
    this.fireflies = new THREE.Points(fg, new THREE.ShaderMaterial({
      uniforms: this.ffU,
      vertexShader: `uniform float uTime, uK; attribute float ph; varying float vA;
        void main() {
          // Destello lento y apagado largo, como Lampyris de verdad.
          float c = fract(uTime * 0.22 + ph * 0.137);
          vA = uK * smoothstep(0.0, 0.08, c) * (1.0 - smoothstep(0.12, 0.3, c));
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(90.0 / -mv.z, 2.0, 14.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying float vA; void main() { float r = length(gl_PointCoord - 0.5); float k = smoothstep(0.5, 0.0, r);
        gl_FragColor = vec4(vec3(0.75, 1.0, 0.35) * (k * k * 4.0), vA * k); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }));
    this.fireflies.frustumCulled = false;
    this.fireflies.visible = false;
    scene.add(this.fireflies);

    // ---- Huellas ----
    this.printFade = new Float32Array(NPRINT);
    const pg = new THREE.PlaneGeometry(0.11, 0.25);
    pg.rotateX(-Math.PI / 2);
    pg.setAttribute('aFade', new THREE.InstancedBufferAttribute(this.printFade, 1));
    this.prints = new THREE.InstancedMesh(pg, new THREE.ShaderMaterial({
      uniforms: { map: { value: footTexture() } },
      vertexShader: `attribute float aFade; varying float vF; varying vec2 vUv;
        void main() { vF = aFade; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D map; varying float vF; varying vec2 vUv;
        void main() { float a = texture2D(map, vUv).r * vF; if (a < 0.01) discard; gl_FragColor = vec4(0.1, 0.075, 0.05, min(1.0, a) * 0.62); }`,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }), NPRINT);
    this.prints.frustumCulled = false;
    this.prints.renderOrder = 2;
    for (let i = 0; i < NPRINT; i++) this.prints.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
    scene.add(this.prints);
    this.printI = 0;
    this.stride = 0;
    this.foot = 1;
    this._last = null;

    // ---- Hojas que caen ----
    this.leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.09), new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }), NLEAF);
    this.leaves.frustumCulled = false;
    this.lf = Array.from({ length: NLEAF }, (_, i) => {
      this.leaves.setColorAt(i, new THREE.Color().setHSL(0.18 - Math.random() * 0.1, 0.45, 0.32 + Math.random() * 0.2));
      return { p: new THREE.Vector3(), v: new THREE.Vector3(), rot: new THREE.Euler(), sp: new THREE.Vector3(), life: 0, ground: 0, alive: false };
    });
    scene.add(this.leaves);

    // ---- Lechuza ----
    this.owl = owlModel();
    this.owl.root.visible = false;
    scene.add(this.owl.root);
    this.owlS = { tree: null, fly: 0, cool: 0, hoot: 8 };

    // ---- Delfines ----
    this.dolphins = Array.from({ length: NDOLPH }, (_, i) => {
      const m = dolphinModel(); m.visible = false; scene.add(m);
      return { m, ph: i * 0.9 + Math.random(), off: new THREE.Vector3((i - 1.5) * 2.4, 0, (Math.random() - 0.5) * 3), jumpT: -1, next: 2 + Math.random() * 6 };
    });
    this.pod = { c: new THREE.Vector3(), dir: 0, active: false, search: 0 };

    // ---- Braseros de los altares ----
    this.braziers = [];
    for (const a of game.props.altars ?? []) {
      const f = a.flame;
      if (!f) continue;
      f.visible = false;
      const s = fireSprites();
      s.position.copy(f.position).y -= 0.55;
      s.scale.setScalar(1.5);
      f.parent.add(s);
      const w = new THREE.Vector3(); s.getWorldPosition(w);
      this.braziers.push({ s, w });
    }
    this.brazLight = new THREE.PointLight(0xff8a3a, 0, 22, 1.6);
    scene.add(this.brazLight);
  }

  // ---------- Ventanas encendidas de noche ----------
  // Un brillo cálido y tembloroso (lumbre, lucernas de aceite) en ventanucos y
  // puertas de las casas. Unas se apagan tarde, otras pronto, como en un pueblo.
  initWindows() {
    const list = this.game.decor?.windows;
    if (!list?.length) return false;
    const geo = new THREE.PlaneGeometry(1, 1);
    const seeds = new Float32Array(list.length).map((_, i) => list[i].seed);
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    geo.setAttribute('aDoor', new THREE.InstancedBufferAttribute(new Float32Array(list.map((w) => (w.door ? 1 : 0))), 1));
    this.winU = { uNight: { value: 0 }, uTime: { value: 0 }, uHour: { value: 0 } };
    const mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      uniforms: this.winU,
      vertexShader: `attribute float aSeed, aDoor; varying float vS, vD; varying vec2 vUv;
        void main() { vS = aSeed; vD = aDoor; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uNight, uTime, uHour; varying float vS, vD; varying vec2 vUv;
        void main() {
          // Hora de apagar: entre las 22 y las 2 según la casa; las puertas, antes.
          float off = 22.0 + vS * 4.0 - vD * 1.5;
          float h = uHour < 12.0 ? uHour + 24.0 : uHour;
          float on = step(h, off) * step(0.25, vS + vD * 0.5);
          float flick = 0.85 + 0.1 * sin(uTime * (7.0 + vS * 5.0) + vS * 40.0) + 0.05 * sin(uTime * 19.0 + vS * 9.0);
          vec2 d = abs(vUv - 0.5) * 2.0;
          float edge = (1.0 - smoothstep(0.55, 1.0, max(d.x, d.y)));
          float g = mix(edge, edge * smoothstep(1.0, 0.0, vUv.y) * 0.7, vD); // la puerta: luz que sale por abajo
          vec3 col = vec3(1.0, 0.42, 0.1) * 1.25 * flick;
          gl_FragColor = vec4(col * g * on * uNight, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }), list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    list.forEach((w, i) => { q.setFromAxisAngle(up, w.yaw); mesh.setMatrixAt(i, m.compose(new THREE.Vector3(w.x, w.y, w.z), q, new THREE.Vector3(w.w, w.h, 1))); });
    mesh.frustumCulled = false;
    mesh.visible = false;
    this.game.renderer.scene.add(mesh);
    this.windowsMesh = mesh;
    return true;
  }

  // ---------- Sonido ----------
  audio() {
    const ctx = this.game.weather?.audio?.();
    if (!ctx || ctx.state !== 'running') return null;
    if (this.nodes) return ctx;
    const nb = noiseBuffer(ctx);
    const loop = (filterType, freq, q) => {
      const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.loopStart = Math.random();
      const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      s.connect(f).connect(g); s.start();
      return { s, f, g };
    };
    this.master = ctx.createGain(); this.master.gain.value = 0.55; this.master.connect(this.game.weather.out ?? ctx.destination);
    // Cigarras: ruido agudo modulado a ~45 Hz (el «zzzz» que pulsa).
    const cic = loop('bandpass', 5400, 4);
    const am = ctx.createGain(); am.gain.value = 0.5;
    const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 46;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.5; lfo.connect(lfoG).connect(am.gain); lfo.start();
    cic.g.disconnect(); cic.f.disconnect(); cic.f.connect(am).connect(cic.g).connect(this.master);
    // Grillos: tono a 4,4 kHz con trinos (moduladores lentos y rápidos).
    const cr = ctx.createOscillator(); cr.frequency.value = 4400;
    const crG = ctx.createGain(); crG.gain.value = 0;
    const tr = ctx.createGain(); tr.gain.value = 0;
    const lf1 = ctx.createOscillator(); lf1.type = 'square'; lf1.frequency.value = 32;
    const lf1g = ctx.createGain(); lf1g.gain.value = 0.5; lf1.connect(lf1g).connect(tr.gain);
    cr.connect(tr).connect(crG).connect(this.master); cr.start(); lf1.start();
    // Olas y viento.
    const waves = loop('lowpass', 520, 0.5); waves.g.connect(this.master);
    const wind = loop('bandpass', 380, 0.6); wind.g.connect(this.master);
    this.nodes = { cic, cr: { g: crG }, waves, wind };
    return ctx;
  }

  blip(type, gain = 1) {
    const ctx = this.audio();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (type === 'step' || type === 'stepGrass' || type === 'stepStone' || type === 'splash') {
      this.stepBuf ??= noiseBuffer(ctx, 0.3);
      const s = ctx.createBufferSource(); s.buffer = this.stepBuf;
      const f = ctx.createBiquadFilter();
      f.type = type === 'stepGrass' || type === 'splash' ? 'bandpass' : 'lowpass';
      f.frequency.value = { step: 700, stepGrass: 2600, stepStone: 1800, splash: 1400 }[type] * (0.85 + Math.random() * 0.3);
      f.Q.value = type === 'splash' ? 0.7 : 1;
      const g = ctx.createGain(), dur = type === 'splash' ? 0.22 : 0.09;
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.25 * gain, now + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      s.connect(f).connect(g).connect(this.master); s.start(now, Math.random() * 0.1, dur + 0.02);
    } else if (type === 'heart') {
      // Latido: «pum-pum» grave.
      [0, 0.16].forEach((t0, i) => {
        const o = ctx.createOscillator(); o.frequency.setValueAtTime(62 - i * 8, now + t0); o.frequency.exponentialRampToValueAtTime(38, now + t0 + 0.14);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, now + t0); g.gain.exponentialRampToValueAtTime(0.35 - i * 0.12, now + t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, now + t0 + 0.16);
        o.connect(g).connect(this.master); o.start(now + t0); o.stop(now + t0 + 0.2);
      });
    } else if (type === 'hoot') {
      // «Uuu… u-uu»: dos notas suaves y descendentes.
      [[0, 0.45], [0.75, 0.16], [0.98, 0.5]].forEach(([t0, d]) => {
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(410, now + t0); o.frequency.linearRampToValueAtTime(370, now + t0 + d);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, now + t0); g.gain.linearRampToValueAtTime(0.09 * gain, now + t0 + 0.06); g.gain.linearRampToValueAtTime(0.0001, now + t0 + d);
        o.connect(g).connect(this.master); o.start(now + t0); o.stop(now + t0 + d + 0.05);
      });
    } else if (type === 'bell') {
      // Cencerro: parciales inarmónicos con caída rápida.
      const f0 = 620 + Math.random() * 180;
      [1, 2.32, 3.9, 5.1].forEach((k, i) => {
        const o = ctx.createOscillator(); o.frequency.value = f0 * k;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.05 * gain / (i + 1), now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.5 / (1 + i * 0.4));
        o.connect(g).connect(this.master); o.start(now); o.stop(now + 0.6);
      });
    }
  }

  update(dt) {
    const g = this.game, pl = g.player, pp = pl.pos, T = g.terrain, D = g.daynight;
    if (!pl || !D) return;
    this.t += dt;
    const t = this.t;
    const rid = regionAt(pp.x, pp.z).region.id;
    const lively = rid !== 'hades' && rid !== 'hephaestus' && rid !== 'gorgons';
    const night = D.nightK ?? 0, sunY = D.sunDir.y, w = g.weather?.w ?? 0, rain = g.weather?.rain ?? 0;
    const day = ss(sunY, 0.05, 0.3);
    const menu = g.paused || g.mapOpen || g.hud?.invOpen || g.workshop?.open;

    this.updateSound(dt, { lively, night, day, w, rain, menu });
    this.updateFireflies(dt, { lively, night, rain });
    this.updateSteps(dt, rain);
    this.updateLeaves(dt, { lively, w });
    this.updateOwl(dt, { lively, night });
    this.updateDolphins(dt, { day, w });
    this.updateBraziers(dt, night);
    if (!this.windowsMesh && !this._winTried) this._winTried = !this.initWindows() ? false : true;
    if (this.windowsMesh) {
      const k = ss(night, 0.25, 0.7);
      this.windowsMesh.visible = k > 0.01;
      this.winU.uNight.value = k; this.winU.uTime.value = t; this.winU.uHour.value = D.hour;
    }
    // Bruma de valle al alba (más niebla entre las 5:30 y las 9).
    const h = D.hour, mist = ss(h, 5.2, 6.4) * (1 - ss(h, 7.6, 9.2)) * (1 - w);
    const S = g.renderer.skyState;
    if (S) S.fogAdd = mist * 0.006 * (1 - ss(pp.y, 10, 40));
  }

  updateSound(dt, { lively, night, day, w, rain, menu }) {
    const ctx = this.audio();
    if (!ctx) return;
    const now = ctx.currentTime, g = this.game, pp = g.player.pos, T = g.terrain;
    const set = (node, v, tc = 0.8) => node.gain.setTargetAtTime(menu ? 0 : v, now, tc);
    // Cerca de árboles y con calor: cigarras a ráfagas.
    this._treeT = (this._treeT ?? 0) - dt;
    if (this._treeT <= 0) { this._treeT = 1; this.trees = g.props.treesNear(pp.x, pp.z, 22).filter((o) => o.kind !== 'rock').length; }
    this._cicBurst = (this._cicBurst ?? 0) - dt;
    if (this._cicBurst <= 0) { this._cicBurst = 3 + Math.random() * 8; this._cicOn = Math.random() < 0.7; }
    const cic = lively ? day * (1 - rain) * Math.min(1, this.trees / 4) * (this._cicOn ? 1 : 0.25) : 0;
    set(this.nodes.cic.g, cic * 0.05, this._cicOn ? 0.6 : 1.5);
    // Grillos: noches sin lluvia, sobre hierba.
    const grass = T.grassAt(pp.x, pp.z);
    set(this.nodes.cr.g, lively ? night * (1 - rain) * (0.4 + 0.6 * grass) * 0.012 : 0, 1.2);
    // Olas: según lo cerca que está el mar (muestreo en anillo).
    this._seaT = (this._seaT ?? 0) - dt;
    if (this._seaT <= 0) {
      this._seaT = 0.7;
      let best = 99;
      for (const r of [12, 30, 55]) for (let k = 0; k < 8; k++) {
        const a = k / 8 * Math.PI * 2;
        if (T.heightAt(pp.x + Math.cos(a) * r, pp.z + Math.sin(a) * r) < 0) best = Math.min(best, r);
      }
      this.seaNear = best < 99 ? 1 - ss(best, 12, 60) : 0;
    }
    const swell = 0.6 + 0.4 * Math.sin(this.t * 0.55) * Math.sin(this.t * 0.23 + 1);
    set(this.nodes.waves.g, this.seaNear * swell * 0.16 * (1 + w), 0.4);
    // Viento: altura, velocidad (volando con Pegaso) y tormenta.
    const v = g.player.motor?.vel, spd = v ? Math.hypot(v.x, v.z) : 0;
    const alt = ss(pp.y - Math.max(0, T.heightAt(pp.x, pp.z)), 3, 40);
    const windK = 0.15 + 0.5 * ss(pp.y, 30, 120) + 0.6 * alt * ss(spd, 6, 25) + w * 0.8;
    this.nodes.wind.f.frequency.setTargetAtTime(300 + 260 * Math.sin(this.t * 0.31) ** 2 + windK * 200, now, 1);
    set(this.nodes.wind.g, Math.min(0.12, windK * 0.045), 1);
    // Cencerros de ovejas cercanas.
    this._bellT = (this._bellT ?? 2) - dt;
    if (this._bellT <= 0 && !menu) {
      this._bellT = 0.6 + Math.random() * 2.5;
      let near = 1e9;
      for (const a of g.actors) if (a.isSheep && !a.dead) { const q = a.pos; near = Math.min(near, Math.hypot(q.x - pp.x, q.z - pp.z)); }
      if (near < 45) this.blip('bell', 1 - near / 45);
    }
  }

  updateFireflies(dt, { lively, night, rain }) {
    const k = lively ? ss(night, 0.5, 0.9) * (1 - ss(rain, 0.05, 0.3)) : 0;
    this.ffU.uK.value = k;
    this.ffU.uTime.value = this.t;
    this.fireflies.visible = k > 0.01;
    if (!this.fireflies.visible) return;
    const pp = this.game.player.pos, T = this.game.terrain, P = this.ffPos;
    for (let i = 0; i < NFF; i++) {
      const f = this.ff[i];
      if (!f.alive || Math.hypot(f.p.x - pp.x, f.p.z - pp.z) > 34) {
        f.alive = false;
        for (let tries = 0; tries < 4 && !f.alive; tries++) {
          const a = Math.random() * 6.28, r = 4 + Math.random() * 28, x = pp.x + Math.cos(a) * r, z = pp.z + Math.sin(a) * r;
          if (T.grassAt(x, z) > 0.35 && T.heightAt(x, z) > 0.5) { f.p.set(x, 0, z); f.alive = true; }
        }
      }
      if (!f.alive) { P[i * 3 + 1] = -1000; continue; }
      const s = this.t * 0.3 * f.sp + f.ph;
      f.p.x += Math.sin(s * 1.3) * dt * 0.5; f.p.z += Math.cos(s * 1.1) * dt * 0.5;
      f.p.y = T.heightAt(f.p.x, f.p.z) + 0.5 + 0.7 * (0.5 + 0.5 * Math.sin(s * 0.7));
      P[i * 3] = f.p.x; P[i * 3 + 1] = f.p.y; P[i * 3 + 2] = f.p.z;
    }
    this.fireflies.geometry.attributes.position.needsUpdate = true;
  }

  // Pasos: suenan, dejan huella en tierra o arena y salpican si hay charcos.
  updateSteps(dt, rain) {
    const g = this.game, pl = g.player, m = pl.motor, T = g.terrain;
    // Las huellas se borran poco a poco (antes con lluvia).
    let dirty = false;
    for (let i = 0; i < NPRINT; i++) if (this.printFade[i] > 0) { this.printFade[i] = Math.max(0, this.printFade[i] - dt * (1 / 40 + rain * 0.15)); dirty = true; }
    if (dirty) this.prints.geometry.attributes.aFade.needsUpdate = true;
    if (!m || pl.riding || pl.dead || pl.climbing) { this._last = null; return; }
    const p = (this._pv ??= new THREE.Vector3()).copy(pl.pos);
    if (!m.grounded) { this._wasAir = true; this._last = null; return; }
    if (!this._last) { this._last = p.clone(); if (this._wasAir) { this._wasAir = false; this.footfall(p, 1.4, rain); } return; }
    const d = Math.hypot(p.x - this._last.x, p.z - this._last.z);
    this._last.copy(p);
    if (d > 2) return; // teletransporte
    const spd = d / Math.max(dt, 1e-3);
    if (spd < 0.5) return;
    this.stride += d;
    const len = spd > 7 ? 1.05 : 0.78;
    if (this.stride < len) return;
    this.stride = 0;
    this.foot *= -1;
    this.footfall(p, spd > 7 ? 1.2 : 0.8, rain, spd > 7);
  }

  footfall(p, gain, rain, running = false) {
    const g = this.game, T = g.terrain, pl = g.player;
    const yaw = pl.yaw ?? 0, side = this.foot * 0.12;
    const x = p.x + Math.cos(yaw) * side, z = p.z - Math.sin(yaw) * side;
    const y = T.heightAt(x, z);
    const road = T.roadAt?.(x, z) ?? 0;
    const soft = road > 0.3 || y < 2.2 || T.grassAt(x, z) < 0.35; // camino, playa o tierra
    const grass = soft ? 0 : T.grassAt(x, z);
    const water = y < 0.15 || (g.weather?.wet ?? 0) > 0.55 && Math.random() < 0.6;
    const n = T.normalAt?.(x, z);
    const rocky = n ? n.y < 0.8 : false;
    if (water) {
      this.blip('splash', gain);
      g.effects.dust(new THREE.Vector3(x, Math.max(y, 0) + 0.05, z), 0xdfe8ee, running ? 3 : 2, 0.35);
    } else this.blip(rocky ? 'stepStone' : grass > 0.4 ? 'stepGrass' : 'step', gain * (grass > 0.4 ? 0.6 : 1));
    if (running && grass < 0.4 && !water && !rocky) g.effects.dust(new THREE.Vector3(x, y + 0.1, z), 0xb0a080, 1, 0.5);
    // Huella: solo en tierra blanda (sin hierba ni roca).
    if (soft && !rocky && y > 0.05 && Math.abs(p.y - (y + 0.9)) < 1.6) {
      const i = this.printI = (this.printI + 1) % NPRINT;
      const q = new THREE.Quaternion();
      if (n) q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
      q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
      this.prints.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, T.surfaceAt(x, z) + 0.025, z), q, new THREE.Vector3(this.foot, 1, 1)));
      this.prints.instanceMatrix.needsUpdate = true;
      this.printFade[i] = 1 + road * 0.3;
      this.prints.geometry.attributes.aFade.needsUpdate = true;
    }
  }

  updateLeaves(dt, { lively, w }) {
    const g = this.game, pp = new THREE.Vector3().copy(g.player.pos), T = g.terrain, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1);
    const wind = new THREE.Vector3(0.6 + w * 2.5, 0, 0.3 + w);
    this._leafT = (this._leafT ?? 0) - dt;
    if (lively && this._leafT <= 0) {
      this._leafT = 0.25 / (1 + w * 4);
      const f = this.lf.find((l) => !l.alive);
      const trees = f && g.props.treesNear(pp.x, pp.z, 18).filter((o) => o.kind !== 'rock');
      if (f && trees.length) {
        const tr = trees[Math.floor(Math.random() * trees.length)];
        const top = (tr.meshes[0].geometry.boundingBox ?? (tr.meshes[0].geometry.computeBoundingBox(), tr.meshes[0].geometry.boundingBox)).max.y * tr.s;
        f.p.set(tr.x + (Math.random() - 0.5) * 3, tr.y + top * (0.55 + Math.random() * 0.4), tr.z + (Math.random() - 0.5) * 3);
        f.v.set(0, -0.6, 0); f.rot.set(Math.random() * 6, Math.random() * 6, 0); f.sp.set(2 + Math.random() * 3, 1 + Math.random() * 2, 0);
        f.life = 0; f.ground = T.heightAt(f.p.x, f.p.z); f.alive = true;
      }
    }
    let any = false;
    this.lf.forEach((f, i) => {
      if (!f.alive) { M.makeScale(0, 0, 0); this.leaves.setMatrixAt(i, M); return; }
      any = true;
      f.life += dt;
      if (f.p.y > f.ground + 0.03) {
        // Caída en zigzag: planea de lado a lado.
        const sway = Math.sin(f.life * f.sp.x) * 0.9;
        f.p.x += (wind.x + sway * Math.cos(f.life)) * dt; f.p.z += (wind.z + sway * Math.sin(f.life)) * dt;
        f.p.y -= (0.55 + 0.35 * Math.abs(Math.cos(f.life * f.sp.x))) * dt;
        f.rot.x += dt * f.sp.y; f.rot.z = sway * 0.8;
        f.ground = T.heightAt(f.p.x, f.p.z);
      } else { f.rot.x = -Math.PI / 2; f.rot.z = 0; if (f.life > 30) f.alive = false; }
      if (f.p.distanceTo(pp) > 40) f.alive = false;
      Q.setFromEuler(f.rot);
      M.compose(f.p, Q, S.setScalar(f.life > 25 ? Math.max(0, 1 - (f.life - 25) / 5) : 1));
      this.leaves.setMatrixAt(i, M);
    });
    this.leaves.visible = any;
    this.leaves.instanceMatrix.needsUpdate = true;
  }

  updateOwl(dt, { lively, night }) {
    const g = this.game, pp = new THREE.Vector3().copy(g.player.pos), O = this.owl, s = this.owlS;
    s.cool -= dt;
    if (!lively || night < 0.6) { O.root.visible = false; s.tree = null; return; }
    // Elegir un árbol a media distancia.
    if (!s.tree && s.cool <= 0) {
      s.cool = 4;
      const trees = g.props.treesNear(pp.x, pp.z, 32).filter((o) => o.kind !== 'rock' && Math.hypot(o.x - pp.x, o.z - pp.z) > 12);
      if (trees.length) {
        const tr = trees[Math.floor(Math.random() * trees.length)];
        const geo = tr.meshes[0].geometry; geo.boundingBox ?? geo.computeBoundingBox();
        const top = geo.boundingBox.max.y * tr.s;
        const a = Math.atan2(pp.x - tr.x, pp.z - tr.z);
        s.tree = tr;
        s.perch = new THREE.Vector3(tr.x + Math.sin(a) * 0.35 * tr.s, tr.y + Math.min(top * 0.5, 4.5), tr.z + Math.cos(a) * 0.35 * tr.s);
        s.fly = 0;
        O.root.position.copy(s.perch);
        O.root.rotation.y = a;
        O.root.scale.setScalar(1.25);
      }
    }
    if (!s.tree) { O.root.visible = false; return; }
    O.root.visible = true;
    const d = O.root.position.distanceTo(pp);
    if (s.fly > 0) {
      // Vuelo silencioso hacia lo oscuro.
      s.fly += dt;
      const dir = new THREE.Vector3(Math.sin(O.root.rotation.y), 0, Math.cos(O.root.rotation.y));
      O.root.position.addScaledVector(dir, dt * 7).y += dt * (2.5 + s.fly);
      const f = Math.sin(s.fly * 22) * 0.9;
      O.wingL.rotation.z = f; O.wingR.rotation.z = -f;
      O.wingL.scale.set(0.35, 1.2, 2); O.wingR.scale.set(0.35, 1.2, 2);
      if (s.fly > 4) { s.tree = null; s.cool = 25; O.wingL.scale.set(0.35, 1.2, 0.9); O.wingR.scale.set(0.35, 1.2, 0.9); O.wingL.rotation.z = O.wingR.rotation.z = 0; }
      return;
    }
    // Gira la cabeza hacia ti (hasta 120°, como las de verdad, de golpe).
    const want = Math.atan2(pp.x - O.root.position.x, pp.z - O.root.position.z) - O.root.rotation.y;
    const wa = THREE.MathUtils.clamp(Math.atan2(Math.sin(want), Math.cos(want)), -2.1, 2.1);
    O.head.rotation.y += (wa - O.head.rotation.y) * Math.min(1, dt * 6);
    O.head.rotation.z = Math.sin(this.t * 0.7) * 0.15 * (d < 20 ? 1 : 0.3); // ladea la cabeza, curiosa
    if (d < 14 && !g.flags.owl) {
      g.flags.owl = true;
      g.hud.toast('Γλαῦξ', 'La lechuza de Atenea. Ve en la oscuridad lo que nadie ve: por eso es el ave de la sabiduría. En Atenas las monedas de plata llevaban su cara.', 7);
    }
    if (d < 5.5) { s.fly = 0.001; this.blip('step', 0.2); }
    s.hoot -= dt;
    if (s.hoot <= 0) { s.hoot = 9 + Math.random() * 14; if (d < 60) this.blip('hoot', 1.2 - d / 60); }
  }

  updateDolphins(dt, { day, w }) {
    const g = this.game, pp = new THREE.Vector3().copy(g.player.pos), T = g.terrain, P = this.pod;
    P.search -= dt;
    if (P.search <= 0) {
      P.search = 6;
      const far = !P.active || P.c.distanceTo(new THREE.Vector3(pp.x, 0, pp.z)) > 170;
      if (far) {
        P.active = false;
        if (day > 0.3 && w < 0.4) {
          for (let k = 0; k < 16; k++) {
            const a = Math.random() * 6.28, r = 45 + Math.random() * 90, x = pp.x + Math.cos(a) * r, z = pp.z + Math.sin(a) * r;
            if (T.heightAt(x, z) < -6) { P.c.set(x, 0, z); P.dir = Math.random() * 6.28; P.active = true; break; }
          }
        }
      }
      if (day < 0.2 || w > 0.5) P.active = false;
    }
    const ahead = new THREE.Vector3(Math.sin(P.dir), 0, Math.cos(P.dir));
    if (P.active) {
      // Nadan en línea; giran si se acercan a la orilla.
      const nx = P.c.x + ahead.x * 12, nz = P.c.z + ahead.z * 12;
      if (T.heightAt(nx, nz) > -4) P.dir += dt * 0.9;
      P.c.addScaledVector(ahead, dt * 4.5);
    }
    let seen = false;
    for (const d of this.dolphins) {
      if (!P.active) { d.m.visible = false; continue; }
      d.next -= dt;
      if (d.jumpT < 0 && d.next <= 0) { d.jumpT = 0; d.next = 3 + Math.random() * 7; }
      const right = new THREE.Vector3(ahead.z, 0, -ahead.x);
      const base = P.c.clone().addScaledVector(right, d.off.x).addScaledVector(ahead, d.off.z + Math.sin(this.t * 0.4 + d.ph) * 1.5);
      if (d.jumpT >= 0) {
        // Salto: arco de ~1,1 s, entra de cabeza.
        d.jumpT += dt;
        const k = d.jumpT / 1.1;
        if (k >= 1) { d.jumpT = -1; g.effects.dust(base.clone().addScaledVector(ahead, 2.8), 0xeef4f8, 5, 0.8); d.m.visible = false; continue; }
        if (d.jumpT - dt <= 0) g.effects.dust(base.clone().addScaledVector(ahead, -2.8), 0xeef4f8, 4, 0.7);
        const y = Math.sin(k * Math.PI) * 1.9 - 0.4;
        d.m.position.copy(base).addScaledVector(ahead, (k - 0.5) * 5.6).setY(y);
        d.m.rotation.set(0, P.dir, 0);
        d.m.rotateX(-Math.cos(k * Math.PI) * 0.85);
        d.m.visible = true;
        seen ||= d.m.position.distanceTo(pp) < 120;
      } else {
        // Asoma el lomo y la aleta al respirar.
        const br = Math.sin(this.t * 1.3 + d.ph * 3);
        d.m.position.copy(base).setY(-0.42 + Math.max(0, br) * 0.22);
        d.m.rotation.set(-br * 0.12, P.dir, 0);
        d.m.visible = br > 0.2;
      }
    }
    if (seen && !g.flags.dolphins) {
      g.flags.dolphins = true;
      g.hud.toast('Δελφῖνες', 'Dicen que eran piratas tirrenos: raptaron a Dioniso, el dios llenó el barco de hiedra y, al saltar por la borda, se volvieron delfines. Desde entonces ayudan a los marineros.', 7);
    }
  }

  updateBraziers(dt, night) {
    const t = this.t, pp = new THREE.Vector3().copy(this.game.player.pos);
    let best = null, bd = 60;
    for (const b of this.braziers) {
      const d = b.w.distanceTo(pp);
      if (d < bd) { bd = d; best = b; }
      if (d > 120) continue;
      for (const s of b.s.children) {
        const u = s.userData, k = 0.8 + 0.25 * Math.sin(t * 9 + u.ph) + 0.15 * Math.sin(t * 23 + u.ph * 2);
        s.position.set(u.x + Math.sin(t * 3 + u.ph) * 0.04, 0.35 * k * u.s, u.z);
        s.scale.set(0.55 * u.s * (0.9 + 0.1 * k), 1.1 * u.s * k, 1);
      }
    }
    const L = this.brazLight;
    if (best) {
      L.position.copy(best.w).y += 0.8;
      L.intensity = (6 + 20 * night) * (1 + 0.15 * Math.sin(t * 11) + 0.08 * Math.sin(t * 29)) * Math.min(1, (60 - bd) / 15);
      this._spT = (this._spT ?? 0) - dt;
      if (this._spT <= 0 && bd < 40) { this._spT = 0.5; if (Math.random() < 0.5) this.game.effects.sparks(best.w.clone().setY(best.w.y + 0.6), 0xffa040, 1); }
    } else L.intensity = 0;
  }
}
