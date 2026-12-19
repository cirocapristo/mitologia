import * as THREE from 'three';
import { humanoid, animateHumanoid, collectMaterials } from '../actors/models.js';
import { doru, trident, bident } from '../actors/weapons.js';
import { REALM, IS_GREEK } from '../realms/realm.js';

// Los trece dioses de los altares: primero estatuas de mármol y, al ganarte su
// favor, de carne y hueso. Cada uno con su aspecto, su atributo y su pose.
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
const gold = () => std(0xffc35a, { metalness: 1, roughness: 0.3 });
const M = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; return m; };

// Bastón vertical (sujeto por el centro) con un remate arriba.
function staff(len, top, wood = 0x5a3b22) {
  const g = new THREE.Group();
  g.add(M(new THREE.CylinderGeometry(0.018, 0.022, len, 6), std(wood)));
  if (top) { top.position.y = len / 2; g.add(top); }
  g.userData.staff = true;
  return g;
}
function prongs(n, spread, mat) {
  const g = new THREE.Group();
  const bar = M(new THREE.BoxGeometry(spread * 2 + 0.03, 0.025, 0.025), mat);
  g.add(bar);
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : -spread + (2 * spread * i) / (n - 1);
    const p = M(new THREE.ConeGeometry(0.018, 0.22, 6), mat);
    p.position.set(x, 0.12, 0);
    g.add(p);
  }
  return g;
}

const ATTR = {
  // Rayo forjado por los cíclopes: zigzag dorado incandescente.
  thunderbolt() {
    const s = new THREE.Shape();
    s.moveTo(0, 0.5); s.lineTo(0.09, 0.12); s.lineTo(0.02, 0.1); s.lineTo(0.07, -0.25);
    s.lineTo(-0.02, -0.5); s.lineTo(0.0, -0.12); s.lineTo(-0.08, -0.1); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false });
    g.translate(0, 0, -0.015);
    return M(g, std(0xffe9a0, { emissive: 0xffc040, emissiveIntensity: 2.2, metalness: 0.6, roughness: 0.3 }));
  },
  staff: () => staff(1.7, null, 0x6a4a2a), // bastón de caminante
  trident: () => trident(gold()),
  bident: () => bident(std(0x2c2c34, { metalness: 0.9, roughness: 0.4 })),
  spear: () => doru(2.1),
  // Cetro de Hera rematado en una flor de loto (y un cuco: así la cortejó Zeus).
  sceptre() {
    const top = new THREE.Group();
    const lotus = M(new THREE.ConeGeometry(0.06, 0.1, 8, 1, true), gold());
    lotus.rotation.x = Math.PI;
    const bird = M(new THREE.SphereGeometry(0.04, 8, 6), std(0x6a6a7a));
    bird.position.y = 0.07; bird.scale.set(0.8, 0.8, 1.4);
    top.add(lotus, bird);
    return staff(1.5, top, 0xc8a050);
  },
  // Tirso: caña de hinojo con piña y hiedra.
  thyrsus() {
    const top = M(new THREE.SphereGeometry(0.06, 8, 8), std(0x6a5030, { roughness: 1 }));
    top.scale.set(1, 1.6, 1);
    const ivy = M(new THREE.TorusGeometry(0.035, 0.015, 5, 10), std(0x2e5a22));
    ivy.rotation.x = Math.PI / 2; ivy.position.y = -0.08; top.add(ivy);
    return staff(1.6, top, 0x9a8a50);
  },
  // Caduceo: dos serpientes enroscadas y alas.
  caduceus() {
    const top = new THREE.Group();
    const snake = std(0x5a6a2a, { roughness: 0.5 });
    for (const s of [1, -1]) {
      const pts = [];
      for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(new THREE.Vector3(Math.sin(t * 9 + (s > 0 ? 0 : Math.PI)) * 0.045, -0.4 + t * 0.4, Math.cos(t * 9 + (s > 0 ? 0 : Math.PI)) * 0.045)); }
      top.add(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.012, 5), snake));
    }
    for (const s of [1, -1]) {
      const w = M(new THREE.ConeGeometry(0.04, 0.16, 4), std(0xf4efe2));
      w.position.set(s * 0.07, 0.02, 0); w.rotation.z = -s * 1.1; w.scale.z = 0.25;
      top.add(w);
    }
    return staff(0.9, top, 0xc8a050);
  },
  hammer() {
    const g = new THREE.Group();
    g.add(M(new THREE.CylinderGeometry(0.02, 0.024, 0.55, 6), std(0x4a3020)));
    const head = M(new THREE.BoxGeometry(0.2, 0.09, 0.09), std(0x3a3a40, { metalness: 0.9, roughness: 0.45 }));
    head.position.y = 0.28; g.add(head);
    g.userData.staff = true;
    return g;
  },
  // La manzana de oro de la discordia: «para la más bella».
  apple() {
    const a = M(new THREE.SphereGeometry(0.07, 14, 10), std(0xffc840, { metalness: 0.9, roughness: 0.25, emissive: 0x6a4000 }));
    a.scale.y = 0.9;
    return a;
  },
  wheat() {
    const g = new THREE.Group();
    const stalk = std(0xd8b860, { roughness: 1 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const st = M(new THREE.CylinderGeometry(0.004, 0.004, 0.6, 3), stalk);
      st.rotation.set(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12);
      const ear = M(new THREE.CapsuleGeometry(0.014, 0.08, 2, 5), stalk);
      ear.position.y = 0.33; st.add(ear);
      g.add(st);
    }
    g.userData.staff = true;
    return g;
  },
  // Antorcha de Vesta: el fuego que no se apaga.
  torch() {
    const top = new THREE.Group();
    top.add(M(new THREE.CylinderGeometry(0.045, 0.03, 0.08, 8), std(0x5a3a1a)));
    const f = M(new THREE.ConeGeometry(0.05, 0.16, 8), std(0xffc060, { emissive: 0xff8020, emissiveIntensity: 2.5 }));
    f.position.y = 0.11; f.castShadow = false; top.add(f);
    return staff(0.55, top, 0x6a4a2a);
  },
  // Llave de Jano: abre y cierra las puertas del templo (guerra y paz).
  key() {
    const g = new THREE.Group(), m = gold();
    g.add(M(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), m));
    const bow = M(new THREE.TorusGeometry(0.04, 0.01, 6, 14), m); bow.position.y = -0.17; g.add(bow);
    for (const [y, w] of [[0.12, 0.05], [0.08, 0.035]]) { const b = M(new THREE.BoxGeometry(w, 0.02, 0.01), m); b.position.set(w / 2, y, 0); g.add(b); }
    g.userData.staff = true;
    return g;
  },
  // Cornucopia de Plutón, el rico: lo que hay bajo tierra es suyo.
  cornucopia() {
    const pts = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector3(Math.sin(t * 1.6) * 0.14, t * 0.32 - 0.12, 0)); }
    const g = new THREE.Group();
    const horn = M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.05, 8), gold());
    g.add(horn);
    for (let i = 0; i < 5; i++) { const f = M(new THREE.SphereGeometry(0.03, 8, 6), std([0xa3202a, 0xe0c040, 0x6a2a6e][i % 3])); f.position.set(0.14 + (i - 2) * 0.02, 0.2 + (i % 2) * 0.03, (i - 2) * 0.015); g.add(f); }
    return g;
  },
  // Rueca de Frigg: hila las nubes.
  distaff() {
    const wool = M(new THREE.SphereGeometry(0.07, 10, 8), std(0xf0ece0, { roughness: 1 }));
    wool.scale.y = 1.6;
    return staff(1.1, wool, 0x8a6a3a);
  },
  // Remo de Njörðr.
  oar() {
    const blade = M(new THREE.BoxGeometry(0.14, 0.4, 0.02), std(0x7a5a3a));
    blade.position.y = 0.15;
    return staff(1.8, blade, 0x8a6a4a);
  },
  // Asta de ciervo de Freyr (con ella mató al gigante Beli).
  antler() {
    const g = new THREE.Group(), m = std(0xd8ccb0, { roughness: 0.8 });
    const main = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; main.push(new THREE.Vector3(Math.sin(t * 1.2) * 0.12, t * 0.6 - 0.1, 0)); }
    g.add(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(main), 12, 0.018, 6), m));
    for (const t of [0.35, 0.6, 0.85]) {
      const p = main[Math.round(t * 10)], tine = M(new THREE.ConeGeometry(0.012, 0.14, 6), m);
      tine.position.set(p.x + 0.04, p.y + 0.04, 0); tine.rotation.z = -0.9; g.add(tine);
    }
    return g;
  },
  // Espada vikinga (Týr la lleva en la izquierda).
  sword() {
    const g = new THREE.Group(), steel = std(0xc8d0dc, { metalness: 1, roughness: 0.25 });
    const blade = M(new THREE.BoxGeometry(0.05, 0.7, 0.012), steel); blade.position.y = 0.45; g.add(blade);
    const guard = M(new THREE.BoxGeometry(0.16, 0.03, 0.04), std(0x8a6a3a, { metalness: 0.8, roughness: 0.4 })); guard.position.y = 0.09; g.add(guard);
    const grip = M(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 8), std(0x3a2414)); grip.position.y = 0.02; g.add(grip);
    const pom = M(new THREE.SphereGeometry(0.03, 8, 6), guard.material); pom.position.y = -0.05; pom.scale.set(1.4, 0.8, 0.8); g.add(pom);
    g.rotation.x = Math.PI / 2;
    return g;
  },
  // Gjallarhorn: el cuerno que anunciará el Ragnarök.
  horn() {
    const pts = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector3(Math.sin(t * 2.2) * 0.12, t * 0.36 - 0.1, 0)); }
    const g = new THREE.Group();
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.03, 8);
    g.add(M(geo, std(0xe8dcc0, { roughness: 0.45 })));
    const rim = M(new THREE.TorusGeometry(0.035, 0.008, 6, 14), gold()); rim.position.copy(pts[14]); rim.rotation.x = Math.PI / 2; g.add(rim);
    return g;
  },
  // Fuego de Loki en la palma.
  flame() {
    const g = new THREE.Group();
    const f = M(new THREE.ConeGeometry(0.07, 0.22, 8), std(0xffb040, { emissive: 0xff6010, emissiveIntensity: 3, transparent: true, opacity: 0.9 }));
    f.position.y = 0.14; f.castShadow = false; g.add(f);
    const c = M(new THREE.SphereGeometry(0.05, 8, 6), std(0xfff0a0, { emissive: 0xffc040, emissiveIntensity: 3 }));
    c.position.y = 0.06; c.castShadow = false; g.add(c);
    return g;
  },
  // Mjölnir: mango corto (culpa de Loki, que picó al enano mientras lo forjaba).
  mjolnir() {
    const g = new THREE.Group(), iron = std(0x6a6e78, { metalness: 0.9, roughness: 0.4 });
    g.add(M(new THREE.CylinderGeometry(0.02, 0.024, 0.26, 8), std(0x3a2414)));
    const head = M(new THREE.BoxGeometry(0.24, 0.13, 0.13), iron); head.position.y = 0.17; g.add(head);
    for (const s of [1, -1]) { const k = M(new THREE.BoxGeometry(0.02, 0.15, 0.15), std(0xa8803a, { metalness: 1, roughness: 0.3 })); k.position.set(s * 0.12, 0.17, 0); g.add(k); }
    g.userData.staff = true;
    return g;
  },
  // Kántaros: la copa de asas altas de Dioniso, con vino.
  kantharos() {
    const pts = [[0.001, 0], [0.03, 0.01], [0.015, 0.04], [0.02, 0.06], [0.06, 0.1], [0.065, 0.16]].map(([x, y]) => new THREE.Vector2(x, y));
    const c = M(new THREE.LatheGeometry(pts, 14), std(0x1c1410, { roughness: 0.35, side: THREE.DoubleSide }));
    const wine = M(new THREE.CircleGeometry(0.058, 14), std(0x4a0a18, { roughness: 0.1 }));
    wine.rotation.x = -Math.PI / 2; wine.position.y = 0.145; c.add(wine);
    for (const s of [1, -1]) {
      const h = M(new THREE.TorusGeometry(0.04, 0.006, 4, 10, Math.PI), c.material);
      h.position.set(s * 0.07, 0.13, 0); h.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2; c.add(h);
    }
    c.position.y = -0.04;
    return c;
  },
};

// Adornos de cabeza.
const HEAD = {
  laurel(head) { // corona de laurel de Apolo (Dafne)
    const w = M(new THREE.TorusGeometry(0.13, 0.018, 5, 24), std(0x3a5a22, { roughness: 0.9 }));
    w.rotation.x = Math.PI / 2 - 0.25; w.position.y = 0.06; head.add(w);
  },
  ivy(head) { // hiedra y uvas de Dioniso
    const w = M(new THREE.TorusGeometry(0.13, 0.02, 5, 24), std(0x2e5a22));
    w.rotation.x = Math.PI / 2 - 0.2; w.position.y = 0.06; head.add(w);
    for (const s of [1, -1]) {
      const g = M(new THREE.SphereGeometry(0.03, 8, 6), std(0x3a1040, { roughness: 0.3 }));
      g.position.set(s * 0.12, -0.02, 0.02); g.scale.y = 1.4; head.add(g);
    }
  },
  crescent(head) { // creciente lunar de Ártemis
    const c = M(new THREE.TorusGeometry(0.05, 0.012, 5, 14, Math.PI * 1.3), std(0xe8eef8, { metalness: 1, roughness: 0.2, emissive: 0x303848 }));
    c.position.set(0, 0.15, 0.05); c.rotation.z = Math.PI * 0.85; head.add(c);
  },
  diadem(head) { // diadema (stéphane) de Hera
    const d = M(new THREE.CylinderGeometry(0.13, 0.125, 0.06, 20, 1, true, -1.2, 2.4), gold());
    d.position.set(0, 0.09, 0); d.material.side = THREE.DoubleSide; head.add(d);
  },
  petasos(head) { // sombrero alado de Hermes
    const hat = new THREE.Group();
    hat.add(M(new THREE.CylinderGeometry(0.2, 0.21, 0.02, 18), std(0x8a7a5a, { roughness: 1 })));
    const crown = M(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hat.children[0].material);
    hat.add(crown);
    for (const s of [1, -1]) {
      const w = M(new THREE.ConeGeometry(0.04, 0.18, 4), std(0xf4efe2));
      w.position.set(s * 0.13, 0.07, -0.02); w.rotation.set(-0.6, 0, -s * 0.9); w.scale.z = 0.25; hat.add(w);
    }
    hat.position.y = 0.09; head.add(hat);
  },
};

Object.assign(HEAD, {
  veil(head) { // velo (Vesta, Juno, Frigg)
    const v = M(new THREE.SphereGeometry(0.16, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), std(0xe8e0d0, { roughness: 1, side: THREE.DoubleSide }));
    v.position.set(0, 0.0, -0.01); v.scale.set(1, 1.1, 1.05); head.add(v);
    const back = M(new THREE.CylinderGeometry(0.15, 0.19, 0.3, 14, 1, true, Math.PI * 0.55, Math.PI * 0.9), v.material);
    back.position.set(0, -0.14, -0.02); head.add(back);
  },
  wheat(head) { // corona de espigas (Ceres)
    const w = M(new THREE.TorusGeometry(0.13, 0.022, 5, 24), std(0xd8b860, { roughness: 1 }));
    w.rotation.x = Math.PI / 2 - 0.25; w.position.y = 0.06; head.add(w);
  },
  janus(head) { // la otra cara de Jano, mirando atrás
    const m = std(0xd8b070, { metalness: 0.6, roughness: 0.35 });
    const face = M(new THREE.SphereGeometry(0.1, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), m);
    face.rotation.x = -Math.PI / 2; face.position.set(0, -0.01, -0.07); face.scale.set(0.95, 1.1, 0.6); head.add(face);
    const nose = M(new THREE.ConeGeometry(0.018, 0.05, 6), m); nose.rotation.x = -Math.PI / 2; nose.position.set(0, -0.01, -0.15); head.add(nose);
    const beard = M(new THREE.ConeGeometry(0.07, 0.12, 8), m); beard.rotation.x = Math.PI; beard.position.set(0, -0.12, -0.08); head.add(beard);
  },
  odin(head) { // sombrero de ala ancha del caminante y el parche del ojo que dio a Mímir
    const felt = std(0x3a3a44, { roughness: 1 });
    const brim = M(new THREE.CylinderGeometry(0.28, 0.29, 0.015, 20), felt); brim.position.y = 0.08; head.add(brim);
    const crown = M(new THREE.ConeGeometry(0.13, 0.2, 14), felt); crown.position.y = 0.17; head.add(crown);
    const patch = M(new THREE.CircleGeometry(0.03, 10), std(0x101010)); patch.position.set(0.045, 0.02, 0.125); head.add(patch);
    const strap = M(new THREE.TorusGeometry(0.13, 0.005, 4, 20), patch.material); strap.rotation.set(Math.PI / 2 - 0.3, 0, 0.35); strap.position.y = 0.03; head.add(strap);
  },
  furhood(head) { // capucha de piel (Skaði)
    const fur = std(0xd8d4cc, { roughness: 1 });
    const h = M(new THREE.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), fur); h.position.y = 0.0; h.scale.set(1, 1.05, 1.08); head.add(h);
    const rim = M(new THREE.TorusGeometry(0.13, 0.04, 6, 18), fur); rim.position.set(0, -0.01, 0.06); rim.rotation.x = 0.2; head.add(rim);
  },
  crownDark(head) { // corona de hierro de Hel
    const m = std(0x2a2a30, { metalness: 0.9, roughness: 0.4 });
    const band = M(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 16, 1, true), m); band.position.y = 0.09; band.material.side = THREE.DoubleSide; head.add(band);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, sp = M(new THREE.ConeGeometry(0.015, 0.08, 4), m); sp.position.set(Math.sin(a) * 0.13, 0.14, Math.cos(a) * 0.13); head.add(sp); }
  },
});

// Hugin y Munin, los cuervos de Odín.
function raven() {
  const g = new THREE.Group(), f = std(0x141418, { roughness: 0.6 });
  const body = M(new THREE.SphereGeometry(0.06, 10, 8), f); body.scale.set(0.8, 0.9, 1.4);
  const head = M(new THREE.SphereGeometry(0.04, 10, 8), f); head.position.set(0, 0.06, 0.06);
  const beak = M(new THREE.ConeGeometry(0.014, 0.06, 6), std(0x202020)); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.055, 0.12);
  const tail = M(new THREE.BoxGeometry(0.05, 0.01, 0.1), f); tail.position.set(0, -0.01, -0.1); tail.rotation.x = 0.4;
  g.add(body, head, beak, tail);
  return g;
}

// Lechuza de Atenea, posada en el hombro.
function owl() {
  const g = new THREE.Group();
  const f = std(0x8a7458, { roughness: 1 });
  const body = M(new THREE.SphereGeometry(0.06, 10, 8), f); body.scale.set(0.9, 1.2, 0.9);
  const head = M(new THREE.SphereGeometry(0.045, 10, 8), f); head.position.y = 0.08;
  g.add(body, head);
  for (const s of [1, -1]) {
    const e = M(new THREE.SphereGeometry(0.014, 6, 5), std(0xffc030, { emissive: 0x6a4000 }));
    e.position.set(s * 0.018, 0.085, 0.038); g.add(e);
    const ear = M(new THREE.ConeGeometry(0.012, 0.03, 4), f); ear.position.set(s * 0.028, 0.125, 0); g.add(ear);
  }
  return g;
}

// look: como en heroes.js. chest: 'cloth' | 'skin' | 'metal'. right/left: atributo en cada mano.
// pose: [armR.x, armR.z, elbowR.x, armL.x, armL.z, elbowL.x]
export const GODS = {
  zeus: { look: { model: 'zeus', skin: 0xb08060, cloth: 0xe8e2d4, cape: 0x4a2a6a, hair: 'long', hairColor: 0xd8d4cc, beard: 'full', build: 1.14, robe: true }, chest: 'skin', right: 'thunderbolt', pose: [-2.6, 0.25, -0.2, -0.2, -0.2, -0.3], line: 'Zeus vuelve a sentir el trueno en la mano. Las nubes se apartan.' },
  hera: { look: { model: 'diosa', skin: 0xc4987a, cloth: 0x6a1a4a, cape: 0x1e4a7a, hair: 'bun', hairColor: 0x2a1a10, female: true, robe: true }, chest: 'cloth', right: 'sceptre', head: 'diadem', pose: [-0.55, 0.15, -0.9, -0.15, -0.2, -0.4], line: 'Hera respira de nuevo. Y ya está mirando qué ha hecho Zeus mientras tanto.' },
  poseidon: { look: { model: 'zeus', skin: 0x9a7058, cloth: 0x1a4a6a, cape: 0x0e2a3a, hair: 'long', hairColor: 0x2a3a3a, beard: 'full', build: 1.12 }, chest: 'skin', right: 'trident', pose: [-0.55, 0.15, -0.9, -0.2, -0.25, -0.3], line: 'Poseidón golpea el suelo con el tridente. Tiembla la isla entera.' },
  demeter: { look: { model: 'diosa', skin: 0xc09070, cloth: 0x5a6a2a, cape: 0xc8a040, hair: 'braid', hairColor: 0xb08a4a, female: true, robe: true }, chest: 'cloth', left: 'wheat', pose: [-0.25, 0.2, -0.4, -0.6, -0.3, -1.3], line: 'Deméter despierta y el trigo se dora a su alrededor.' },
  aphrodite: { look: { model: 'diosa', skin: 0xd8b09a, cloth: 0xe0a0b0, cape: 0xf4efe6, hair: 'long', hairColor: 0xd0a050, female: true, robe: true }, chest: 'cloth', right: 'apple', pose: [-1.3, 0.2, -0.9, -0.15, -0.25, -0.3], line: 'Afrodita sonríe. Todavía guarda la manzana de oro.' },
  artemis: { look: { model: 'atalanta', skin: 0xc09070, cloth: 0x6a7a5a, cape: 0x3a4a2a, hair: 'braid', hairColor: 0x7a3216, female: true }, chest: 'cloth', bow: true, head: 'crescent', pose: [-0.2, 0.15, -0.3, -0.25, -0.15, -0.2], line: 'Ártemis tensa el arco por puro hábito. Los ciervos huyen.' },
  hades: { look: { model: 'hombre', skin: 0x9a8a80, cloth: 0x141418, cape: 0x2a0a10, hair: 'long', hairColor: 0x0a0a0c, beard: 'full', build: 1.1, robe: true }, chest: 'cloth', right: 'bident', pose: [-0.55, 0.15, -0.9, -0.15, -0.2, -0.3], line: 'Hades abre los ojos. No parece contento de estar al sol.' },
  athena: { look: { model: 'hipolita', emblem: 'gorgon', skin: 0xc4987a, cloth: 0xe0d8c4, cape: 0x2a3a5a, hair: 'long', hairColor: 0x3a2414, female: true, robe: true }, chest: 'metal', helm: 0x1e3a6a, shield: true, right: 'spear', owl: true, pose: [-0.55, 0.15, -0.9, -0.9, 0.5, -1.1], line: 'Atenea baja la lanza. La lechuza parpadea por primera vez en siglos.' },
  apollo: { look: { model: 'aquiles', skin: 0xc8987a, cloth: 0xf0ead8, cape: 0xd0a040, hair: 'long', hairColor: 0xd8b060, beard: 'none', lyre: true }, chest: 'skin', head: 'laurel', bow: true, pose: [-0.2, 0.15, -0.3, -0.25, -0.15, -0.2], line: 'Apolo despierta. El sol parece brillar un poco más.' },
  hermes: { look: { model: 'perseo', skin: 0xb88a68, cloth: 0x8a6a2a, cape: 0x3a5a8a, hair: 'short', hairColor: 0x3a2414, beard: 'none', talaria: true }, chest: 'skin', right: 'caduceus', head: 'petasos', pose: [-1.0, 0.2, -0.8, -0.2, -0.3, -0.3], line: 'Hermes ya está estirando las piernas. Tiene recados atrasados.' },
  hephaestus: { look: { model: 'heracles', skin: 0x7a5a44, cloth: 0x4a3020, cape: 0x2a1a10, hair: 'pilos', hairColor: 0x1a1410, beard: 'full', build: 1.18 }, chest: 'skin', right: 'hammer', pose: [-0.9, 0.2, -1.2, -0.15, -0.25, -0.4], line: 'Hefesto se despereza y ya busca su yunque. Huele a hollín.' },
  ares: { look: { model: 'diomedes', emblem: 'snake', skin: 0xa0704e, cloth: 0x8a1a10, cape: 0x5a0a08, hair: 'curls', hairColor: 0x1a1410, beard: 'short', build: 1.1 }, chest: 'metal', helm: 0xb01810, greaves: true, shield: true, right: 'spear', pose: [-0.55, 0.15, -0.9, -0.9, 0.5, -1.1], line: 'Ares despierta con ganas de pelea. Como siempre.' },
  dionysus: { look: { model: 'orfeo', skin: 0xc4987a, cloth: 0x5a2a6a, cape: 0xa07a3a, hair: 'long', hairColor: 0x2a1a10, beard: 'none', robe: true }, chest: 'cloth', right: 'thyrsus', left: 'kantharos', head: 'ivy', pose: [-0.55, 0.15, -0.9, -0.9, -0.15, -0.9], line: 'Dioniso despierta, alza la copa y huele a vino de repente.' },
};

// En Roma y en el Norte, los mismos altares con otros dioses.
if (!IS_GREEK) Object.assign(GODS, REALM.gods);

// Construye el modelo de un dios (en carne y hueso).
export function godModel(id) {
  const rig = figureModel(GODS[id] ?? GODS.zeus);
  rig.godId = id;
  return rig;
}

// Figura vestida a partir de una definición (dioses y personajes del mundo).
export function figureModel(d) {
  const rig = humanoid('hero', d.look);
  const P = rig.parts;
  const skin = rig.armL.children[0].material;
  const clothMat = std(d.look.cloth, { roughness: 0.9 });
  for (const m of P.chest) m.material = d.chest === 'skin' ? skin : d.chest === 'cloth' ? clothMat : m.material;
  // Cuerpo realista: el torso desnudo es el del propio modelo.
  if (rig.real) {
    for (const m of [...P.chest, ...(P.pteruges ?? [])]) m.visible = d.chest === 'metal';
    for (const m of P.tunic ?? []) m.visible = d.chest !== 'skin';
  }
  for (const m of P.shoulders) m.visible = d.chest === 'metal';
  for (const m of P.greaves) m.visible = !!d.greaves;
  for (const m of [...P.helm, ...P.crest]) m.visible = !!d.helm;
  if (d.helm) for (const m of P.crest) m.material = std(d.helm, { roughness: 1 });
  for (const m of P.hair) m.visible = !d.helm;
  if (d.chest === 'skin' && !rig.real) {
    // Torso de estatua clásica: se esculpe el propio pecho (pectorales,
    // esternón y abdominales), sin piezas pegadas.
    const k = d.look.build ?? 1;
    const g2 = (x, y, sx, sy) => Math.exp(-(x * x) / (2 * sx * sx) - (y * y) / (2 * sy * sy));
    for (const chest of P.chest) {
      const geo = chest.geometry.clone(), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if (z <= 0) continue;
        const ax = Math.abs(x) / k;
        let b = 0.028 * g2(ax - 0.078, y - 0.5, 0.05, 0.045) * (y < 0.5 ? 1.6 * g2(0, y - 0.5, 1, 0.03) + 0.2 : 1);
        b -= 0.012 * g2(x / k, y - 0.46, 0.01, 0.14);                       // esternón y línea alba
        for (let r = 0; r < 3; r++) b += 0.008 * g2(ax - 0.04, y - (0.34 - r * 0.08), 0.022, 0.024); // abdominales
        const len = Math.hypot(x, z) || 1, w = z / len;
        p.setXYZ(i, x + (x / len) * b * w, y, z + (z / len) * b * w / 0.72);
      }
      geo.computeVertexNormals();
      chest.geometry = geo;
    }
  }
  rig.weapon.visible = false;
  rig.axe.visible = false;
  rig.shield.visible = false;
  rig.shieldArm.visible = !!d.shield;
  rig.bow.visible = !!d.bow;
  if (d.bow) { rig.bow.rotation.set(0, Math.PI / 2, 0); rig.bow.position.set(0, 0, 0); } // arco en reposo, junto a la pierna
  // Bronce bruñido y brillante para los dioses.
  const bright = std(0xd8a060, { metalness: 1, roughness: 0.32, envMapIntensity: 1.6 });
  for (const m of [...P.helm, ...P.shoulders, ...P.greaves, ...(d.chest === 'metal' ? P.chest : [])]) m.material = bright;
  rig.shieldArm.traverse((o) => { if (o.isMesh && !o.userData.painted) o.material = bright; });
  const hold = (name, hand) => {
    const a = ATTR[name]();
    if (a.userData.staff) a.rotation.x = Math.PI / 2; // vertical con el antebrazo adelantado
    hand.add(a);
    return a;
  };
  if (d.right) rig.attr = hold(d.right, rig.handR);
  if (d.left) hold(d.left, rig.handL);
  if (d.head) {
    const before = new Set(rig.head.children);
    HEAD[d.head](rig.head);
    // Cabeza realista más pequeña que la procedural: los tocados se ajustan.
    if (rig.headScale) for (const c of rig.head.children) if (!before.has(c)) { c.scale.multiplyScalar(rig.headScale); c.position.multiplyScalar(rig.headScale); }
  }
  if (d.ravens) for (const s of [1, -1]) {
    const r = raven();
    r.position.set(s * 0.26, 0.76, -0.02);
    r.rotation.y = s * 0.3;
    rig.torso.add(r);
  }
  if (d.necklace) { // Brísingamen, el collar de Freyja
    const n = M(new THREE.TorusGeometry(0.12, 0.014, 6, 24), gold());
    n.rotation.x = Math.PI / 2 - 0.35; n.position.set(0, 0.66 * (rig.torsoScaleY ?? 1), 0.03);
    rig.torso.add(n);
  }
  if (d.onehand) rig.handR.visible = false; // Týr: la derecha se la quedó Fenrir
  if (d.owl) {
    const o = owl();
    o.position.set(0.3, 0.74, 0);
    rig.torso.add(o);
  }
  rig.materials = collectMaterials(rig.root);
  pose(rig, d, 0);
  return rig;
}

// Pose propia de cada dios; t > 0 añade respiración y balanceo (vivo).
export function pose(rig, d, t, alive = 0) {
  animateHumanoid(rig, { move: 0, phase: 0, frozen: !alive });
  const [ax, az, ex, bx, bz, fx] = d.pose;
  const b = Math.sin(t * 1.6) * alive, s = Math.sin(t * 0.7) * alive;
  rig.armR.rotation.set(ax + b * 0.04, 0, az + s * 0.03);
  rig.elbowR.rotation.set(ex - b * 0.05, 0, 0);
  rig.armL.rotation.set(bx - b * 0.04, 0, bz - s * 0.03);
  rig.elbowL.rotation.set(fx + b * 0.05, 0, 0);
  rig.torso.rotation.x = b * 0.02;
  rig.torso.scale.set(1 + b * 0.012, 1, 1 + b * 0.012);
  rig.hips.rotation.z = s * 0.03;
  if (rig.cape) rig.cape.rotation.x = 0.08 + Math.sin(t * 2.1) * 0.05 * alive;
}

