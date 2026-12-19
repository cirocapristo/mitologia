import * as THREE from 'three';

// Señales sencillas para los lugares de las misiones de Roma y del Norte:
// se ven de lejos sin cargar el iGPU (pocas piezas, materiales compartidos).
const mats = {};
const mat = (k, o) => mats[k] ??= new THREE.MeshStandardMaterial(o);
const stone = () => mat('stone', { color: 0x9a948a, roughness: 0.95 });
const brick = () => mat('brick', { color: 0xa8563a, roughness: 0.9 });
const dark = () => mat('darkstone', { color: 0x4a4a4e, roughness: 0.9 });
const glow = (c) => mat('glow' + c, { color: c, emissive: c, emissiveIntensity: 1.6, roughness: 0.6 });

const add = (g, geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };

const BUILD = {
  // Arco de dos pilares (puertas de Jano, entrada de cueva…).
  arch(g, c = 0xffc870) {
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.8, 4.2, 0.8), brick(), s * 1.8, 2.1, 0);
    add(g, new THREE.BoxGeometry(4.6, 0.7, 1), brick(), 0, 4.5, 0);
    add(g, new THREE.SphereGeometry(0.22, 8, 6), glow(c), 0, 5.1, 0);
  },
  // Montón de piedras con una llama (hogar, túmulo, ofrenda).
  cairn(g, c = 0xff8a30) {
    for (let i = 0; i < 7; i++) add(g, new THREE.DodecahedronGeometry(0.45 - i * 0.04, 0), stone(), Math.cos(i * 2.4) * 0.5 * (i < 5), 0.3 + i * 0.28, Math.sin(i * 2.4) * 0.5 * (i < 5));
    add(g, new THREE.ConeGeometry(0.18, 0.5, 6), glow(c), 0, 2.4, 0);
  },
  // Piedra alta con la cabeza encendida (mojón de camino, piedra de juramento).
  stone(g, c = 0x9ad0ff) {
    add(g, new THREE.BoxGeometry(0.9, 2.8, 0.45), dark(), 0, 1.4, 0).rotation.y = 0.3;
    add(g, new THREE.SphereGeometry(0.16, 8, 6), glow(c), 0, 3, 0);
  },
  // Círculo de piedras bajas.
  ring(g, c = 0xd0ffd0) {
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; add(g, new THREE.BoxGeometry(0.6, 1.3, 0.4), stone(), Math.cos(a) * 3, 0.65, Math.sin(a) * 3).rotation.y = -a; }
    add(g, new THREE.SphereGeometry(0.2, 8, 6), glow(c), 0, 0.6, 0);
  },
};

export function questMarker(scene, spot, kind, color) {
  if (!spot) return null;
  const g = new THREE.Group();
  BUILD[kind](g, color);
  g.position.set(spot.x, spot.y - 0.1, spot.z);
  scene.add(g);
  return g;
}
