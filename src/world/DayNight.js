import * as THREE from 'three';
import { REALM_ID } from '../realms/realm.js';

const CLOCK_NAMES = {
  greek: ['Ἠώς · alba', 'Ἡμέρα · día', 'Ἑσπέρα · tarde', 'Νύξ · noche'],
  roman: ['Aurora · alba', 'Dies · día', 'Vesper · tarde', 'Nox · noche'],
  norse: ['Dellingr · alba', 'Dagr · día', 'Kveld · tarde', 'Nótt · noche'],
};

// Día y noche. El sol y la luna recorren el cielo como en Grecia (latitud 38°
// N, finales de verano): sombras que giran y se alargan, amanecer y atardecer
// anaranjados, y de noche luna con sus fases (iluminada por el sol de verdad),
// la Vía Láctea y las estrellas reales, que giran alrededor de la Polar.
// Las constelaciones son mitos: si miras una un rato, se dibuja y te cuenta
// quién es. Las estrellas fugaces salen de Perseo (las Perseidas).
//
// Un día dura ~19 minutos (las horas de noche pasan el doble de rápido).
// Junto a una hoguera, de noche, puedes dormir hasta el alba.
// Consola: game.daynight.set(21.5) pone las 21:30.

const LAT = THREE.MathUtils.degToRad(38);
const SUN_RA = 10.67, SUN_DEC = 8; // finales de agosto
const NOON = 13; // horario de verano
const R = 1850;
const D2R = Math.PI / 180;

// Estrellas brillantes: [nombre, AR°, Dec°, magnitud, color]
const STARS = [
  // Orión
  ['Betelgeuse', 88.79, 7.41, 0.5, 0xffb07a], ['Rigel', 78.63, -8.2, 0.13, 0xb8d0ff], ['Bellatrix', 81.28, 6.35, 1.64, 0xc8d8ff],
  ['Mintaka', 83.0, -0.3, 2.23, 0xc8d8ff], ['Alnilam', 84.05, -1.2, 1.69, 0xc8d8ff], ['Alnitak', 85.19, -1.94, 1.77, 0xc8d8ff],
  ['Saiph', 86.94, -9.67, 2.07, 0xc8d8ff], ['Meissa', 83.78, 9.93, 3.39, 0xd8e0ff],
  // Osa Mayor
  ['Dubhe', 165.93, 61.75, 1.79, 0xffd8a0], ['Merak', 165.46, 56.38, 2.37], ['Phecda', 178.46, 53.69, 2.44], ['Megrez', 183.86, 57.03, 3.31],
  ['Alioth', 193.51, 55.96, 1.77], ['Mizar', 200.98, 54.93, 2.27], ['Alkaid', 206.89, 49.31, 1.86],
  // Casiopea
  ['Caph', 2.29, 59.15, 2.27], ['Schedar', 10.13, 56.54, 2.24, 0xffd8a8], ['Navi', 14.18, 60.72, 2.15], ['Ruchbah', 21.45, 60.24, 2.68], ['Segin', 28.6, 63.67, 3.37],
  // Andrómeda y Pegaso
  ['Alpheratz', 2.1, 29.09, 2.06], ['DeltaAnd', 9.83, 30.86, 3.27], ['Mirach', 17.43, 35.62, 2.05, 0xffc890], ['Almach', 30.97, 42.33, 2.1, 0xffd0a0],
  ['Markab', 346.19, 15.21, 2.49], ['Scheat', 345.94, 28.08, 2.42, 0xffc8a0], ['Algenib', 3.31, 15.18, 2.83], ['Homam', 340.75, 10.83, 3.4], ['Biham', 332.55, 6.2, 3.5], ['Enif', 326.05, 9.88, 2.38, 0xffc890],
  // Perseo
  ['Mirfak', 51.08, 49.86, 1.79, 0xfff0d8], ['Algol', 47.04, 40.96, 2.1], ['DeltaPer', 55.73, 47.79, 3.0], ['EpsPer', 59.46, 40.01, 2.9], ['GammaPer', 46.2, 53.51, 2.9], ['ZetaPer', 58.53, 31.88, 2.85],
  // Pléyades (y Pléyone, casi invisible)
  ['Alcyone', 56.87, 24.11, 2.87, 0xd8e4ff], ['Atlas', 57.29, 24.05, 3.62, 0xd8e4ff], ['Electra', 56.22, 24.11, 3.7, 0xd8e4ff], ['Maia', 56.46, 24.37, 3.87, 0xd8e4ff],
  ['Merope', 56.58, 23.95, 4.18, 0xd8e4ff], ['Taygeta', 56.3, 24.47, 4.3, 0xd8e4ff], ['Pleione', 57.3, 24.14, 5.05, 0xd8e4ff],
  // Tauro
  ['Aldebaran', 68.98, 16.51, 0.86, 0xffa868], ['Elnath', 81.57, 28.61, 1.65], ['Ain', 67.15, 19.18, 3.5], ['GammaTau', 64.95, 15.63, 3.65], ['DeltaTau', 65.73, 17.54, 3.76],
  // Cisne, Lira, Águila
  ['Deneb', 310.36, 45.28, 1.25], ['Sadr', 305.56, 40.26, 2.23, 0xfff0d0], ['Gienah', 311.55, 33.97, 2.48], ['DeltaCyg', 296.24, 45.13, 2.87], ['Albireo', 292.68, 27.96, 3.05, 0xffd090],
  ['Vega', 279.23, 38.78, 0.03, 0xd8e4ff], ['Sheliak', 282.52, 33.36, 3.5], ['Sulafat', 284.74, 32.69, 3.25], ['ZetaLyr', 281.19, 37.6, 4.3],
  ['Altair', 297.7, 8.87, 0.76], ['Tarazed', 296.56, 10.61, 2.72, 0xffc890], ['Alshain', 298.83, 6.41, 3.71],
  // Escorpio
  ['Antares', 247.35, -26.43, 1.0, 0xff8a5a], ['Dschubba', 240.08, -22.62, 2.3, 0xc8d8ff], ['Acrab', 241.36, -19.81, 2.6, 0xc8d8ff], ['PiSco', 239.71, -26.11, 2.9],
  ['TauSco', 248.97, -28.22, 2.8], ['EpsSco', 252.54, -34.29, 2.3], ['MuSco', 252.97, -38.05, 3.0], ['Sargas', 264.33, -43.0, 1.86], ['Shaula', 263.4, -37.1, 1.6, 0xc8d8ff],
  // Osa Menor
  ['Polaris', 37.95, 89.26, 1.98, 0xfff0d0], ['Yildun', 263.05, 86.59, 4.35], ['EpsUMi', 251.49, 82.04, 4.2], ['ZetaUMi', 236.01, 77.79, 4.3], ['Kochab', 222.68, 74.16, 2.08, 0xffc080], ['Pherkad', 230.18, 71.83, 3.0],
  // Sueltas brillantes
  ['Sirius', 101.29, -16.72, -1.46, 0xe0ecff], ['Procyon', 114.83, 5.22, 0.34], ['Capella', 79.17, 45.99, 0.08, 0xfff0c0], ['Arcturus', 213.92, 19.18, -0.05, 0xffc080],
  ['Spica', 201.3, -11.16, 1.0, 0xc8d8ff], ['Regulus', 152.09, 11.97, 1.35], ['Castor', 113.65, 31.89, 1.58], ['Pollux', 116.33, 28.03, 1.14, 0xffd090], ['Fomalhaut', 344.41, -29.62, 1.16],
];

const CONST = [
  { name: 'Orión', lines: [['Meissa', 'Betelgeuse'], ['Meissa', 'Bellatrix'], ['Betelgeuse', 'Alnitak'], ['Bellatrix', 'Mintaka'], ['Mintaka', 'Alnilam'], ['Alnilam', 'Alnitak'], ['Alnitak', 'Saiph'], ['Mintaka', 'Rigel']],
    text: 'El gran cazador. Presumió de que mataría a todas las fieras de la tierra y Gea le mandó un escorpión. Por eso, cuando Escorpio sale por el este, Orión se esconde por el oeste.' },
  { name: 'La Osa Mayor', lines: [['Dubhe', 'Merak'], ['Merak', 'Phecda'], ['Phecda', 'Megrez'], ['Megrez', 'Dubhe'], ['Megrez', 'Alioth'], ['Alioth', 'Mizar'], ['Mizar', 'Alkaid']],
    text: 'Calisto, la compañera de Ártemis a la que Hera convirtió en osa. Zeus la subió al cielo… y Hera pidió al Océano que nunca la dejara bañarse: por eso no se pone jamás.' },
  { name: 'Casiopea', lines: [['Caph', 'Schedar'], ['Schedar', 'Navi'], ['Navi', 'Ruchbah'], ['Ruchbah', 'Segin']],
    text: 'La reina que presumió de ser más bella que las nereidas. Poseidón la castigó a dar vueltas alrededor del polo, la mitad de la noche cabeza abajo en su trono.' },
  { name: 'Andrómeda', lines: [['Alpheratz', 'DeltaAnd'], ['DeltaAnd', 'Mirach'], ['Mirach', 'Almach']],
    text: 'Su hija, encadenada a una roca para el monstruo Ceto. Perseo, que volvía de matar a Medusa, la salvó. En el cielo sigue con los brazos extendidos.' },
  { name: 'Pegaso', lines: [['Markab', 'Scheat'], ['Scheat', 'Alpheratz'], ['Alpheratz', 'Algenib'], ['Algenib', 'Markab'], ['Markab', 'Homam'], ['Homam', 'Biham'], ['Biham', 'Enif']],
    text: 'El caballo alado que nació de la sangre de Medusa. Sí, ese que te lleva a ti. Su gran cuadrado es lo más fácil de encontrar en las noches de otoño.' },
  { name: 'Perseo', lines: [['GammaPer', 'Mirfak'], ['Mirfak', 'DeltaPer'], ['DeltaPer', 'EpsPer'], ['EpsPer', 'ZetaPer'], ['Mirfak', 'Algol']],
    text: 'El héroe, con la cabeza de Medusa en la mano: la estrella Algol, «el demonio», que de verdad parpadea cada tres noches. Las estrellas fugaces de agosto salen de aquí.' },
  { name: 'Las Pléyades', lines: [],
    text: 'Las siete hijas de Atlas. Orión las persiguió y Zeus las convirtió en palomas y luego en estrellas. Solo se ven seis: dicen que Mérope se esconde por haberse casado con un mortal.' },
  { name: 'Tauro', lines: [['Aldebaran', 'GammaTau'], ['GammaTau', 'DeltaTau'], ['DeltaTau', 'Ain'], ['Ain', 'Elnath']],
    text: 'El toro blanco en que se convirtió Zeus para llevarse a Europa por el mar hasta Creta. Aldebarán es su ojo rojo.' },
  { name: 'El Cisne', lines: [['Deneb', 'Sadr'], ['Sadr', 'Albireo'], ['Gienah', 'Sadr'], ['Sadr', 'DeltaCyg']],
    text: 'Zeus otra vez, convertido en cisne para acercarse a Leda. De aquel huevo nacieron Helena, Clitemnestra y los Dioscuros. Vuela a lo largo de la Vía Láctea.' },
  { name: 'La Lira', lines: [['Vega', 'ZetaLyr'], ['ZetaLyr', 'Sheliak'], ['Sheliak', 'Sulafat'], ['Sulafat', 'ZetaLyr']],
    text: 'La lira de Orfeo. Cuando las ménades lo despedazaron, las Musas la subieron al cielo. Vega es la estrella más brillante del verano.' },
  { name: 'El Águila', lines: [['Tarazed', 'Altair'], ['Altair', 'Alshain']],
    text: 'El águila de Zeus, la que le llevaba los rayos y raptó al joven Ganimedes para que sirviera el néctar en el Olimpo.' },
  { name: 'Escorpio', lines: [['Acrab', 'Dschubba'], ['Dschubba', 'PiSco'], ['Dschubba', 'Antares'], ['Antares', 'TauSco'], ['TauSco', 'EpsSco'], ['EpsSco', 'MuSco'], ['MuSco', 'Sargas'], ['Sargas', 'Shaula']],
    text: 'El escorpión que mató a Orión. Zeus los puso en lados opuestos del cielo para que nunca vuelvan a encontrarse.' },
  { name: 'La Osa Menor', lines: [['Polaris', 'Yildun'], ['Yildun', 'EpsUMi'], ['EpsUMi', 'ZetaUMi'], ['ZetaUMi', 'Kochab'], ['Kochab', 'Pherkad']],
    text: 'Arcas, el hijo de Calisto, casi mató a su madre osa cazando. Zeus lo hizo osezno y lo puso a su lado. En su cola, la Polar: los marinos fenicios se guiaban por ella.' },
];

// Celeste (x hacia AR 0, z hacia el polo) → mundo (norte = -z, este = +x).
const M0 = new THREE.Vector3(0, Math.cos(LAT), Math.sin(LAT));  // ecuador en el meridiano (sur)
const W0 = new THREE.Vector3(-1, 0, 0);                         // oeste
const P0 = new THREE.Vector3(0, Math.sin(LAT), -Math.cos(LAT)); // polo norte celeste
const cel = (raDeg, decDeg) => {
  const a = raDeg * D2R, d = decDeg * D2R;
  return new THREE.Vector3(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d));
};

function moonTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c8c4bc'; g.fillRect(0, 0, 256, 256);
  // Mares (basalto oscuro) en las posiciones aproximadas de la cara visible.
  for (const [x, y, r] of [[100, 80, 38], [140, 70, 30], [160, 110, 34], [90, 125, 30], [120, 150, 26], [70, 95, 22], [175, 150, 18], [115, 105, 20]]) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(70,72,78,0.75)'); gr.addColorStop(0.7, 'rgba(85,86,90,0.5)'); gr.addColorStop(1, 'rgba(90,90,90,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // Cráteres con rayos (Tycho abajo).
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, r = 1 + Math.random() * 5;
    g.fillStyle = `rgba(60,60,60,${0.15 + Math.random() * 0.2})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = `rgba(255,255,255,${0.1 + Math.random() * 0.15})`; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.6, 0, 7); g.fill();
  }
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28; g.beginPath(); g.moveTo(125, 200); g.lineTo(125 + Math.cos(a) * 90, 200 + Math.sin(a) * 90); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class DayNight {
  constructor(game) {
    this.game = game;
    this.hour = 9.5;
    this.dayN = 0;
    this.elong = 140; // ángulo luna-sol (fase): creciente gibosa
    this.speed = 1;
    this.sunDir = new THREE.Vector3();
    this.moonDir = new THREE.Vector3();
    this.cel = new THREE.Matrix3();
    this.celInv = new THREE.Matrix3();
    const r = game.renderer;
    r.skyState = { fogMul: new THREE.Color(1, 1, 1), lightColor: new THREE.Color(0xffe7c4), lightI: 1, envK: 1, skyK: 1, shadowK: 1, exposure: 1 };
    this.uni = { uRot: { value: new THREE.Matrix3() }, uNight: { value: 0 }, uTime: { value: 0 }, uAlgol: { value: 1 }, uStorm: { value: 0 } };
    this.initStars();
    this.initMoon();
    this.initMeteor();
    this.lookT = new Map();
    this.update(0);
  }

  set(h) { this.hour = ((h % 24) + 24) % 24; this.update(0); }

  // ---------- Estrellas brillantes y constelaciones ----------
  initStars() {
    const n = STARS.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), mag = new Float32Array(n), varr = new Float32Array(n);
    this.byName = {};
    STARS.forEach(([name, ra, dec, m, c], i) => {
      const v = cel(ra, dec);
      this.byName[name] = v;
      pos.set([v.x, v.y, v.z], i * 3);
      const cc = new THREE.Color(c ?? 0xf4f0ff);
      col.set([cc.r, cc.g, cc.b], i * 3);
      mag[i] = m;
      varr[i] = name === 'Algol' ? 1 : 0;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('mag', new THREE.BufferAttribute(mag, 1));
    g.setAttribute('varr', new THREE.BufferAttribute(varr, 1));
    const vs = `
      uniform mat3 uRot; uniform float uNight, uTime, uAlgol, uStorm;
      attribute float mag, varr; attribute vec3 color;
      varying vec3 vCol; varying float vA;
      void main() {
        vec3 w = uRot * position;
        float m = mix(mag, mag + 1.3, varr * (1.0 - uAlgol)); // Algol se apaga
        float b = clamp(pow(10.0, -0.4 * (m - 2.2)), 0.12, 3.0);
        // Centelleo: más cerca del horizonte (más aire), más baila.
        float tw = 1.0 + sin(uTime * (7.0 + fract(mag * 13.1) * 9.0) + mag * 50.0) * mix(0.08, 0.35, 1.0 - smoothstep(0.0, 0.5, w.y));
        vA = uNight * smoothstep(-0.02, 0.15, w.y) * (1.0 - uStorm) * min(1.0, b * tw);
        vCol = color * (0.8 + 0.4 * min(b, 1.5));
        gl_PointSize = clamp(2.2 + b * 3.2, 2.0, 9.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + w * ${R.toFixed(1)}, 1.0);
      }`;
    const fs = `
      varying vec3 vCol; varying float vA;
      void main() {
        vec2 d = gl_PointCoord - 0.5; float r = length(d);
        float core = smoothstep(0.5, 0.0, r);
        gl_FragColor = vec4(vCol * (core * core * 2.2), vA * core);
      }`;
    this.stars = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.uni, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -999;
    this.game.renderer.scene.add(this.stars);
    // Líneas de constelación (aparecen al mirarlas un rato).
    const lp = [], lc = [];
    CONST.forEach((c, k) => {
      for (const [a, b] of c.lines) { const A = this.byName[a], B = this.byName[b]; lp.push(A.x, A.y, A.z, B.x, B.y, B.z); lc.push(k, k); }
      const members = new Set(c.lines.flat());
      if (c.name === 'Las Pléyades') ['Alcyone', 'Atlas', 'Electra', 'Maia', 'Merope', 'Taygeta'].forEach((s) => members.add(s));
      c.center = [...members].reduce((s, m) => s.add(this.byName[m]), new THREE.Vector3()).normalize();
    });
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    lg.setAttribute('cid', new THREE.Float32BufferAttribute(lc, 1));
    this.showU = { value: new Float32Array(16) };
    this.lines = new THREE.LineSegments(lg, new THREE.ShaderMaterial({
      uniforms: { ...this.uni, uShow: this.showU },
      vertexShader: `uniform mat3 uRot; uniform float uNight; uniform float uShow[16]; attribute float cid; varying float vA;
        void main() { vec3 w = uRot * position; vA = uShow[int(cid + 0.5)] * uNight * smoothstep(-0.02, 0.15, w.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + w * ${(R - 5).toFixed(1)}, 1.0); }`,
      fragmentShader: `varying float vA; void main() { gl_FragColor = vec4(vec3(0.75, 0.82, 1.0), vA * 0.45); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }));
    this.lines.frustumCulled = false;
    this.lines.renderOrder = -999;
    this.game.renderer.scene.add(this.lines);
  }

  // ---------- Luna: una esfera iluminada por el sol (las fases salen solas) ----------
  initMoon() {
    this.moonU = { uSun: { value: new THREE.Vector3() }, map: { value: moonTexture() }, uFade: { value: 1 }, uLow: { value: 0 } };
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(26, 32, 20), new THREE.ShaderMaterial({
      uniforms: this.moonU,
      vertexShader: `varying vec3 vN; varying vec2 vUv; void main() { vN = normalize(position); vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uSun; uniform sampler2D map; uniform float uFade, uLow; varying vec3 vN; varying vec2 vUv;
        void main() {
          vec3 alb = texture2D(map, vUv).rgb;
          float lit = smoothstep(-0.04, 0.12, dot(vN, uSun));
          vec3 col = alb * (lit * 2.4 + 0.025); // + luz cenicienta
          col *= mix(vec3(1.0), vec3(1.0, 0.68, 0.42), uLow); // anaranjada junto al horizonte
          gl_FragColor = vec4(col, uFade);
        }`,
      transparent: true, depthWrite: false, fog: false,
    }));
    this.moon.frustumCulled = false;
    this.moon.renderOrder = -998;
    this.game.renderer.scene.add(this.moon);
  }

  // ---------- Estrella fugaz ----------
  initMeteor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1.6, 1.6, 1.8, 0, 0, 0]), 3));
    this.meteor = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.meteor.frustumCulled = false;
    this.meteor.visible = false;
    this.meteor.renderOrder = -997;
    this.game.renderer.scene.add(this.meteor);
    this.meteorT = 8;
  }

  // ---------- Cada fotograma ----------
  update(dt) {
    const g = this.game, r = g.renderer, S = r.skyState;
    const day0 = this.sunDir.y > 0;
    // El tiempo corre (de noche, el doble de rápido). Con menús abiertos no.
    const menu = g.paused || g.mapOpen || g.hud?.invOpen || g.hud?.dialogOpen || g.workshop?.open || g.selecting;
    if (!menu) {
      const night = this.sunDir.y < -0.05;
      this.hour += dt * this.speed / (night ? 30 : 60);
      if (this.hour >= 24) { this.hour -= 24; this.dayN++; this.elong = (this.elong + 12.2) % 360; }
    }
    const h = this.hour;
    const lst = ((h - NOON) + SUN_RA) * 15; // hora sidérea local en grados
    const L = lst * D2R, cL = Math.cos(L), sL = Math.sin(L);
    // Columnas: celeste → mundo.
    const c0 = M0.clone().multiplyScalar(cL).addScaledVector(W0, sL);
    const c1 = M0.clone().multiplyScalar(sL).addScaledVector(W0, -cL);
    this.cel.set(c0.x, c1.x, P0.x, c0.y, c1.y, P0.y, c0.z, c1.z, P0.z);
    this.celInv.copy(this.cel).transpose();
    this.uni.uRot.value.copy(this.cel);
    this.sunDir.copy(cel(SUN_RA * 15, SUN_DEC)).applyMatrix3(this.cel).normalize();
    this.moonDir.copy(cel(SUN_RA * 15 + this.elong, SUN_DEC - 3 * Math.sin(this.elong * D2R))).applyMatrix3(this.cel).normalize();
    const e = this.sunDir.y, me = this.moonDir.y;
    const illum = (1 - Math.cos(this.elong * D2R)) / 2;
    const ss = THREE.MathUtils.smoothstep;
    const dayK = ss(e, -0.1, 0.08), nightK = 1 - ss(e, -0.2, -0.02);
    const dusk = ss(e, -0.16, 0.0) * (1 - ss(e, 0.06, 0.32));
    const moonUp = ss(me, -0.02, 0.12) * illum;
    this.nightK = nightK;

    // Luz direccional: el sol, o la luna si el sol ya se ha puesto.
    const useSun = e > -0.04;
    const ld = useSun ? this.sunDir : this.moonDir;
    r.sunOffset.copy(ld).multiplyScalar(100);
    if (r.sunOffset.y < 4) r.sunOffset.y = 4; // que la sombra no se haga infinita
    if (useSun) {
      const warm = ss(e, 0.0, 0.4);
      S.lightColor.setRGB(1, 0.42 + 0.49 * warm, 0.18 + 0.59 * warm);
      S.lightI = ss(e, -0.04, 0.14) * (0.6 + 0.4 * ss(e, 0.1, 0.5));
      S.shadowK = 1;
    } else {
      S.lightColor.setRGB(0.62, 0.72, 1.0);
      S.lightI = 0.11 * moonUp;
      S.shadowK = 0.75;
    }
    S.envK = 0.07 + 0.93 * dayK + 0.06 * moonUp * nightK;
    S.skyK = 0.2 + 0.8 * ss(e, -0.12, 0.2);
    S.exposure = 1 + 0.55 * nightK;
    // Calima: cálida al alba y al ocaso, azul oscura de noche.
    const n = new THREE.Color(0.05 + 0.04 * moonUp, 0.07 + 0.05 * moonUp, 0.12 + 0.07 * moonUp);
    const fb = 0.4 + 0.6 * ss(e, -0.08, 0.3);
    S.fogMul.setRGB(fb, fb, fb).lerp(new THREE.Color(1.05, 0.72, 0.56).multiplyScalar(fb), dusk * 0.8).lerp(n, nightK);

    // Cielo.
    const u = r.dome?.material.uniforms;
    const w = r.weather?.w ?? 0;
    if (u) {
      u.uSunDir.value.copy(this.sunDir);
      u.uDay.value = dayK;
      u.uDusk.value = dusk * (1 - w * 0.8);
      u.uNight.value = nightK;
      u.uCel.value.copy(this.celInv);
      u.uMoonDir.value.copy(this.moonDir);
      u.uMoonLit.value = moonUp;
      u.uTime.value = performance.now() / 1000;
      // El arcoíris, siempre en el punto antisolar.
      u.uAnti.value.copy(this.sunDir).negate();
    }
    this.uni.uNight.value = nightK;
    this.uni.uTime.value = performance.now() / 1000;
    this.uni.uStorm.value = w;
    // Algol: eclipse de unas horas cada «tres noches» (aquí, cada 69 horas de juego).
    const ph = ((this.dayN * 24 + h) % 69) / 69;
    this.uni.uAlgol.value = 1 - Math.exp(-Math.pow((ph - 0.5) * 60, 2));
    // Luna.
    const cam = r.camera.position;
    this.moon.position.copy(cam).addScaledVector(this.moonDir, R);
    this.moonU.uSun.value.copy(this.sunDir);
    this.moonU.uFade.value = ss(me, -0.03, 0.03) * (1 - w * 0.85) * (0.35 + 0.65 * (1 - dayK * 0.6));
    this.moonU.uLow.value = 1 - ss(me, 0.02, 0.25);
    this.moon.visible = me > -0.05;
    // Mar más oscuro de noche.
    this.seaK = 0.25 + 0.75 * ss(e, -0.15, 0.15);

    // Sombras de nubes: se mueven con el viento; con tormenta el cielo
    // está cubierto entero (no hay manchas) y de noche no hay sol.
    const cu = this.game.renderer.cloudU;
    if (cu) {
      const now = performance.now() / 1000;
      cu.value.x = now * 3.2; cu.value.y = now * 1.4;
      cu.value.z = 0.62 * ss(e, 0.02, 0.2) * (1 - ss(w, 0.3, 0.8));
    }
    this._cloudT = (this._cloudT ?? 0) - dt;
    if (this._cloudT <= 0) { this._cloudT = 3; this.game.renderer.installClouds?.(); }
    this.updateLook(dt, nightK, w);
    this.updateMeteor(dt, nightK, w, cam);
    this.updateEvents(day0);
    this.updateClock();
  }

  // Mirar una constelación: se dibuja y, la primera vez, cuenta su mito.
  updateLook(dt, nightK, w) {
    const g = this.game, dir = new THREE.Vector3();
    g.renderer.camera.getWorldDirection(dir);
    const s = dir.clone().applyMatrix3(this.celInv);
    CONST.forEach((c, k) => {
      const ang = Math.acos(THREE.MathUtils.clamp(s.dot(c.center), -1, 1));
      const wc = c.center.clone().applyMatrix3(this.cel);
      const on = nightK > 0.6 && w < 0.4 && wc.y > 0.08 && ang < 0.17;
      const t = (this.lookT.get(k) ?? 0) + (on ? dt : -dt * 2);
      this.lookT.set(k, THREE.MathUtils.clamp(t, 0, 3));
      this.showU.value[k] = THREE.MathUtils.smoothstep(t, 0.6, 1.6);
      if (on && t > 1.6 && !g.flags['star_' + k]) {
        g.flags['star_' + k] = true;
        g.hud.toast(c.name, c.text, 7);
      }
    });
  }

  updateMeteor(dt, nightK, w, cam) {
    const m = this.meteor;
    if (m.visible) {
      this.mT += dt;
      const k = this.mT / 0.7;
      if (k >= 1) { m.visible = false; return; }
      const head = this.mA.clone().lerp(this.mB, k), tail = this.mA.clone().lerp(this.mB, Math.max(0, k - 0.3));
      const p = m.geometry.attributes.position;
      p.setXYZ(0, ...head.multiplyScalar(R - 20).add(cam).toArray());
      p.setXYZ(1, ...tail.multiplyScalar(R - 20).add(cam).toArray());
      p.needsUpdate = true;
      m.material.opacity = Math.sin(k * Math.PI) * nightK;
      return;
    }
    if (nightK < 0.7 || w > 0.3) return;
    this.meteorT -= dt;
    if (this.meteorT > 0) return;
    this.meteorT = 6 + Math.random() * 22;
    // Perseidas: desde el radiante en Perseo hacia fuera.
    const rad = cel(48, 58).applyMatrix3(this.cel);
    const start = rad.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.4, Math.random() - 0.5).multiplyScalar(0.9)).normalize();
    if (start.y < 0.15) return;
    const away = start.clone().sub(rad).normalize();
    this.mA = start;
    this.mB = start.clone().addScaledVector(away, 0.18 + Math.random() * 0.15).normalize();
    this.mT = 0;
    m.visible = true;
  }

  // Avisos homéricos al alba, al ocaso y la primera noche.
  updateEvents(day0) {
    const g = this.game, f = g.flags, e = this.sunDir.y, hud = g.hud;
    if (!hud || g.selecting) return;
    if (this._prevE !== undefined) {
      if (this._prevE < 0 && e >= 0 && !f.dawn) { f.dawn = true; hud.toast('Ἠὼς ῥοδοδάκτυλος', 'Eos, la de rosados dedos, abre las puertas del cielo al carro de su hermano Helios.', 6); }
      if (this._prevE > 0.02 && e <= 0.02 && !f.dusk) { f.dusk = true; hud.toast('Helios se retira', 'Su carro de fuego baja al Océano, por el oeste. Esta noche dormirá en una copa de oro que lo devuelve al este.', 6); }
      if (this._prevE > -0.15 && e <= -0.15 && !f.nightFirst) { f.nightFirst = true; hud.toast('Selene', 'La luna sale con su carro de plata. Mira arriba: cada constelación es un mito. Junto a una hoguera puedes dormir hasta el alba (E).', 7); }
    }
    this._prevE = e;
  }

  updateClock() {
    const hud = this.game.hud;
    if (!hud) return;
    const h = this.hour, hh = Math.floor(h), mm = Math.floor((h - hh) * 60 / 10) * 10;
    // Cada mundo nombra las horas a su manera (Aurora/Dies…; Dagr/Nótt, que en las sagas cabalgan por el cielo).
    const N = CLOCK_NAMES[REALM_ID] ?? CLOCK_NAMES.greek;
    const name = h >= 5.5 && h < 8 ? N[0] : h >= 8 && h < 18.5 ? N[1] : h >= 18.5 && h < 21 ? N[2] : N[3];
    const txt = `${this.sunDir.y > 0 ? '☀' : '☾'} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} <small>${name}</small>`;
    if (txt !== this._clock) { this._clock = txt; hud.setClock?.(txt); }
  }

  canSleep() { return this.sunDir.y < -0.02; }

  // Descansar de día junto al fuego hasta que anochece (para misiones nocturnas).
  restUntilNight() {
    const g = this.game;
    g.hud.fade?.(true);
    setTimeout(() => {
      this.set(21);
      g.player.heal(g.player.maxHp * 0.5);
      g.hud.fade?.(false);
      g.hud.toast('Nyx', 'La Noche, más antigua que los dioses (hasta Zeus le tenía miedo), extiende su manto.', 5);
    }, 1400);
  }

  // Dormir junto al fuego: fundido a negro y se despierta al alba.
  sleep() {
    const g = this.game;
    g.hud.fade?.(true);
    setTimeout(() => {
      this.set(6.6);
      if (this.hour > 6.6) this.dayN++;
      g.player.heal(g.player.maxHp);
      g.hud.fade?.(false);
      g.hud.toast('Hipnos', 'El dios del sueño, hermano gemelo de Tánatos, te cierra los ojos un rato. Esta vez, solo un rato. Despiertas con toda la vida.', 6);
    }, 1400);
  }
}
