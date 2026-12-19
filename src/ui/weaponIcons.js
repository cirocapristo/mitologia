import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { xiphos, labrysModel, recurveBow, aspis, EMBLEM, shieldField, pickModel, heraclesClub, shovelModel, hatchetModel, spearModel, daggerModel } from '../actors/weapons.js';
import { itemModel, hasItemModel } from '../actors/craftModels.js';
import { pieceModel, PIECE_ORDER } from '../world/Building.js';
import { ITEMS } from '../game/items.js';
import { WEAPONS } from '../combat/weapons.js';
import { REALM_MODELS } from '../actors/realmWeapons.js';

// Iconos del HUD hechos con los propios modelos 3D de las armas: se fotografían
// una vez en un lienzo aparte (con un estudio de luz) y se guardan como imagen.
function studio(size) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(size, size);
  r.setPixelRatio(1);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight(0xfff2dc, 2.2);
  key.position.set(1.5, 2, 3);
  scene.add(key, new THREE.AmbientLight(0xffffff, 0.35));
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 20);

  const shoot = (obj, rot, dist) => {
    const g = new THREE.Group();
    g.add(obj);
    obj.rotation.set(...rot);
    scene.add(g);
    // Encuadre automático: centrar la caja del arma y alejar la cámara lo justo.
    const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    g.position.sub(c);
    const R = Math.max(s.x, s.y) * 0.5 * (dist ?? 1.12);
    cam.position.set(0, 0, R / Math.tan(THREE.MathUtils.degToRad(15)));
    cam.lookAt(0, 0, 0);
    r.setClearColor(0x000000, 0);
    r.render(scene, cam);
    const url = r.domElement.toDataURL('image/png');
    scene.remove(g);
    return url;
  };

  return { r, pm, shoot };
}

export function renderWeaponIcons(heroModel, size = 160) {
  const { r, pm, shoot } = studio(size);
  const icons = {
    pick: shoot(pickModel(1), [0, 0, -Math.PI / 4]),
    pick2: shoot(pickModel(2), [0, 0, -Math.PI / 4]),
    shovel: shoot(shovelModel(1), [0, 0, -Math.PI / 4]),
    shovel2: shoot(shovelModel(2), [0, 0, -Math.PI / 4]),
    hatchet: shoot(hatchetModel(1), [0, 0, -Math.PI / 4]),
    hatchet2: shoot(hatchetModel(2), [0, 0, -Math.PI / 4]),
    club: shoot(heraclesClub(), [0, 0, -Math.PI / 4]),
    spear: shoot(spearModel(), [0, 0, -Math.PI / 4]),
    dagger: shoot(daggerModel(), [0, 0, -Math.PI / 4]),
    sword: shoot(xiphos(0.62), [0, 0, -Math.PI / 4]),
    axe: shoot(labrysModel(1), [0, 0, -Math.PI / 5]),
    bow: shoot(recurveBow(), [0, 0, -Math.PI / 4]),
    shield: shoot(aspis(EMBLEM[heroModel] ?? 'lambda', shieldField(EMBLEM[heroModel] ?? 'lambda')), [Math.PI / 2, 0, 0], 1.05),
  };
  // Roma y el Norte: el icono de cada tecla es el arma de ese mundo.
  for (const [w, def] of Object.entries(WEAPONS)) {
    const id = def.needs?.[0];
    if (!id || !REALM_MODELS[id]) continue;
    icons[w] = shoot(REALM_MODELS[id](), w === 'shield' ? [Math.PI / 2, 0, 0] : w === 'bow' ? [0, 0, -Math.PI / 4] : [0, 0, -Math.PI / 4], 1.05);
  }
  pm.dispose();
  r.dispose();
  r.forceContextLoss();
  return icons;
}

// Materiales y objetos fabricados (zurrón) y piezas de construcción (barra B).
export function renderCraftIcons(size = 96) {
  const { r, pm, shoot } = studio(size);
  const items = {};
  for (const id of Object.keys(ITEMS)) if (hasItemModel(id)) {
    const rot = id.startsWith('flecha') ? [0, Math.PI / 2, Math.PI / 4] : /^(pico|pala|hacha|lanza|daga)/.test(id) || id === 'clava' || (REALM_MODELS[id] && !['scutum', 'escudo_redondo', 'arco_tejo'].includes(id)) ? [0, 0, -Math.PI / 4] : ['scutum', 'escudo_redondo'].includes(id) ? [Math.PI / 2, 0, 0] : [0.5, 0.6, 0];
    items[id] = shoot(itemModel(id), rot, 1.05);
  }
  const pieces = {};
  for (const t of PIECE_ORDER) pieces[t] = shoot(pieceModel(t), [0.45, -0.6, 0], 1.0);
  pm.dispose();
  r.dispose();
  r.forceContextLoss();
  return { items, pieces };
}
