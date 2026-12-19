import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { loadHumans, HUMAN_IDS } from '../actors/realHuman.js';

// Carga de recursos (texturas PBR CC0 de Poly Haven) y materiales compartidos.
// Convención de carpetas: public/assets/textures/<nombre>/{diff,nor,arm}.jpg
// arm = AO (R) + Roughness (G) + Metalness (B), como lo espera three.js.
const BASE = import.meta.env.BASE_URL + 'assets/';

export const Assets = {
  sky: null,
  materials: {},
  textures: {},

  async load(renderer, onProgress) {
    const aniso = renderer.capabilities.getMaxAnisotropy();
    const tl = new THREE.TextureLoader();
    let done = 0;
    const total = 9 * 3 + 1 + 2 * 4 + HUMAN_IDS.length;
    const tick = (x) => (onProgress?.(++done / total), x);

    const set = async (name) => {
      const [map, normalMap, arm] = await Promise.all(
        ['diff', 'nor', 'arm'].map((n) => tl.loadAsync(`${BASE}textures/${name}/${n}.jpg`).then(tick)),
      );
      map.colorSpace = THREE.SRGBColorSpace;
      for (const t of [map, normalMap, arm]) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = aniso;
      }
      return { map, normalMap, aoMap: arm, roughnessMap: arm, metalnessMap: arm };
    };

    // Rocas escaneadas (Poly Haven), simplificadas a ~1.600 triángulos:
    // public/assets/models/<nombre>/{mesh.bin, mesh.json, diff, nor, arm}.
    const model = async (name) => {
      const dir = `${BASE}models/${name}/`;
      const [info, buf, maps] = await Promise.all([
        fetch(dir + 'mesh.json').then((r) => r.json()).then(tick),
        fetch(dir + 'mesh.bin').then((r) => r.arrayBuffer()),
        Promise.all(['diff', 'nor', 'arm'].map((n) => tl.loadAsync(`${dir}${n}.jpg`).then(tick))),
      ]);
      const v = info.verts, f = new Float32Array(buf, 0, v * 8);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(f.slice(0, v * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(f.slice(v * 3, v * 6), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(f.slice(v * 6, v * 8), 2));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, v * 32, info.index), 1));
      const [map, normalMap, arm] = maps;
      map.colorSpace = THREE.SRGBColorSpace;
      for (const t of maps) t.anisotropy = aniso;
      return { geometry: g, material: new THREE.MeshStandardMaterial({ map, normalMap, aoMap: arm, roughnessMap: arm, roughness: 1, metalness: 0 }) };
    };

    const [sky, rock, grass, marble, wood, metal, terrain, path, pineBark, brownBark, boulder, flatStone] = await Promise.all([
      new HDRLoader().loadAsync(`${BASE}hdri/sky.hdr`).then(tick),
      set('rock_face_03'),
      set('leafy_grass'),
      set('marble_rock_01'),
      set('brown_planks_09'),
      set('metal_plate'),
      set('aerial_grass_rock'),
      set('path'), // dry_ground_rocks: tierra seca con piedras para los caminos
      set('pine_bark'),
      set('bark_brown_02'),
      model('rock_07'),
      model('rock_09'),
      loadHumans(BASE, () => tick()), // humanos realistas (MakeHuman, CC0)
    ]);
    this.models = { boulder, flatStone };

    sky.mapping = THREE.EquirectangularReflectionMapping;
    this.sky = sky;

    const std = (maps, opts = {}) =>
      new THREE.MeshStandardMaterial({ ...maps, roughness: 1, metalness: 0, ...opts });

    this.textures = { rock, grass, marble, wood, metal, terrain, path, pineBark, brownBark };
    this.materials = {
      rock: std(rock, { normalScale: new THREE.Vector2(1.5, 1.5) }),
      grass: std(grass, { color: 0xd8e6b0 }),
      marble: std(marble, { color: 0xf2ece0 }),
      wood: std(wood),
      // Bronce bruñido: solo el relieve de la textura; color y brillo propios
      // (el albedo de metal_plate es gris oscuro y lo dejaba casi negro).
      bronze: new THREE.MeshStandardMaterial({ normalMap: metal.normalMap, normalScale: new THREE.Vector2(0.35, 0.35), roughnessMap: metal.roughnessMap, color: 0xc8925a, metalness: 1, roughness: 0.55, envMapIntensity: 1.5 }),
      bronzeLit: new THREE.MeshStandardMaterial({ normalMap: metal.normalMap, color: 0xd29b5c, metalness: 1, roughness: 0.4, emissive: 0xff7a1a, emissiveIntensity: 0.6 }),
      terrain: std(terrain, { color: 0xc8c8b0 }),
    };
    return this;
  },
};

// Versión ligera de la roca escaneada (~1/7 de los triángulos) para verla de
// lejos. Se calcula una vez, en segundo plano; mientras tanto se usa la buena.
let _rockLow = null;
export function boulderLow() {
  _rockLow ??= import('three/addons/modifiers/SimplifyModifier.js').then(({ SimplifyModifier }) => {
    const g = Assets.models.boulder.geometry;
    return new SimplifyModifier().modify(g, Math.floor(g.attributes.position.count * 0.85));
  }).then((low) => { low.computeVertexNormals(); return low; }).catch((e) => { console.warn('Sin LOD de roca', e); return null; });
  return _rockLow;
}
