import * as THREE from 'three';
import { flattenSite, clearSiteGrass } from './Parthenon.js';
import { RAPIER } from '../physics/Physics.js';
import { CONFIG } from '../config.js';
import { Assets } from './assets.js';
import { fbm } from './noise.js';
import { regionWeights, blend, blendScalar, REGION_BY_ID, REGIONS, K } from './regions.js';
import { buildRoads } from './Roads.js';
import { REALM } from '../realms/realm.js';

const RW = REALM.world, O = RW.offset ?? 0; // cada mundo, otra costa y otras lomas

// Color de las flores silvestres por región (amapolas de Deméter, asfódelos…).
const FLOWER = { demeter: [0.85, 0.08, 0.06], aphrodite: [1, 0.45, 0.65], hades: [0.95, 0.95, 0.9], hera: [1, 0.85, 0.35], dionysus: [0.5, 0.2, 0.65] };
const FLOWER_DEFAULT = [0.95, 0.93, 0.85];

// Isla procedural: una única rejilla de alturas que comparten el collider
// (heightfield de Rapier), la malla visual y la hierba (vía textura de datos).
export class Terrain {
  constructor(game) {
    const { size, resolution: N, spawn } = CONFIG.world;
    this.size = size;
    this.N = N;
    this.step = size / N;
    const S = N + 1;

    // --- Alturas ---
    this.heights = new Float32Array(S * S); // [ix * S + iz] (orden de Rapier: z rápido)
    for (let ix = 0; ix < S; ix++) {
      for (let iz = 0; iz < S; iz++) {
        const x = -size / 2 + ix * this.step, z = -size / 2 + iz * this.step;
        this.heights[ix * S + iz] = shape(x, z, size, spawn);
      }
    }
    flattenSite(this); // explanada del Partenón

    // --- Caminos: se trazan sobre el relieve y se excavan en él ---
    const hc = REGION_BY_ID.hephaestus.center, ac = REGION_BY_ID.athena.center;
    this.waypoints = [{ x: spawn.x, z: spawn.z, id: 'spawn' }, ...REGIONS.filter((r) => !r.isle).map((r) => {
      let x = r.center[0] + (r.altarAt?.[0] ?? 0), z = r.center[1] + (r.altarAt?.[1] ?? 0);
      for (let k = 1; k > 0.3 && this.heightAt(x, z) < 3; k -= 0.03) { x = (r.center[0] + (r.altarAt?.[0] ?? 0)) * k; z = (r.center[1] + (r.altarAt?.[1] ?? 0)) * k; }
      return { x, z, id: r.id };
    })];
    this.roads = buildRoads(this, this.waypoints, (x, z) =>
      Math.hypot(x - hc[0], z - hc[1]) < VOLCANO_RIM + 20 || Math.hypot(x - ac[0], z - ac[1]) < 66);
    this.roadTexture = new THREE.DataTexture(this.roads.mask, this.roads.maskRes, this.roads.maskRes, THREE.RedFormat, THREE.UnsignedByteType);
    this.roadTexture.magFilter = this.roadTexture.minFilter = THREE.LinearFilter;
    this.roadTexture.needsUpdate = true;

    // --- Física ---
    const body = game.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const collider = game.physics.world.createCollider(
      RAPIER.ColliderDesc.heightfield(N, N, this.heights, { x: size, y: 1, z: size }).setFriction(0.9),
      body,
    );
    game.physics.register(collider, this, 'ground');

    // --- Malla visual ---
    const geo = new THREE.PlaneGeometry(size, size, N, N);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.heightAt(p.getX(i), p.getZ(i)));
    geo.computeVertexNormals();

    // Pesos de mezcla por vértice: hierba / roca (pendiente) / arena (costa).
    const n = geo.attributes.normal;
    const splat = new Float32Array(p.count * 3);
    const tint = new Float32Array(p.count * 3);
    const rockTint = new Float32Array(p.count * 3);
    this.grassMask = new Float32Array(S * S);
    this.lush = new Float32Array(S * S);
    const w = [], col = [0, 0, 0];
    this.flowers = new Float32Array(S * S);
    this.flowerCol = new Float32Array(S * S * 3);
    const snowLine = CONFIG.world.snowLine;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ny = n.getY(i);
      regionWeights(x, z, w);
      let rock = fade(0.86, 0.68, ny);
      let sand = fade(2.6, 1.2, y) * (1 - rock);
      const grass = Math.max(0, 1 - rock - sand);
      splat.set([grass, rock, sand], i * 3);
      tint.set(blend(w, 'tint', col), i * 3);
      rockTint.set(blend(w, 'rockTint', col), i * 3);
      // PlaneGeometry: fila = z, columna = x.
      const ix = i % S, iz = Math.floor(i / S);
      const snow = fade(snowLine - 8, snowLine + 4, y);
      const lush = blendScalar(w, 'lush');
      const k = ix * S + iz;
      this.grassMask[k] = grass * Math.min(1, 0.1 + lush * 2.2) * (1 - snow); // tierras quemadas: casi sin hierba
      this.lush[k] = lush;
      this.flowers[k] = blendScalar(w, 'flowers');
      const fc = [0, 0, 0];
      REGIONS.forEach((r, j) => { const c = FLOWER[r.id] ?? FLOWER_DEFAULT; for (let q = 0; q < 3; q++) fc[q] += c[q] * w[j]; });
      this.flowerCol.set(fc, k * 3);
    }
    clearSiteGrass(this);
    geo.setAttribute('splat', new THREE.BufferAttribute(splat, 3));
    geo.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    geo.setAttribute('rockTint', new THREE.BufferAttribute(rockTint, 3));

    // La isla se parte en losas que comparten los vértices: cada losa tiene su
    // propio índice y su esfera envolvente, así que la cámara solo dibuja las que
    // ve (con 3 km de isla, el terreno entero pasa de 700 000 triángulos).
    const mat = terrainMaterial(this), C = 10, idx = geo.index.array;
    this.mesh = new THREE.Group();
    for (let cz = 0; cz < C; cz++) for (let cx = 0; cx < C; cx++) {
      const x0 = Math.floor((cx * N) / C), x1 = Math.floor(((cx + 1) * N) / C);
      const z0 = Math.floor((cz * N) / C), z1 = Math.floor(((cz + 1) * N) / C);
      const ind = new Uint32Array((x1 - x0) * (z1 - z0) * 6);
      let o = 0, ymin = Infinity, ymax = -Infinity;
      for (let iz = z0; iz < z1; iz++) for (let ix = x0; ix < x1; ix++) {
        const q = (iz * N + ix) * 6; // PlaneGeometry: 6 índices por cuadro, fila a fila
        for (let k = 0; k < 6; k++) ind[o++] = idx[q + k];
      }
      for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) { const y = p.getY(iz * S + ix); ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); }
      const g = new THREE.BufferGeometry();
      for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
      g.setIndex(new THREE.BufferAttribute(ind, 1));
      const bx0 = p.getX(x0), bx1 = p.getX(x1), bz0 = p.getZ(z0 * S), bz1 = p.getZ(z1 * S);
      g.boundingBox = new THREE.Box3().setFromPoints([new THREE.Vector3(bx0, ymin, bz0), new THREE.Vector3(bx1, ymax, bz1)]);
      g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      this.mesh.add(m);
    }
    game.renderer.scene.add(this.mesh);

    // Textura de datos (altura, máscara de hierba) para la hierba en GPU.
    const data = new Float32Array(S * S * 4);
    const fdata = new Float32Array(S * S * 4);
    for (let ix = 0; ix < S; ix++) for (let iz = 0; iz < S; iz++) {
      const k = (iz * S + ix) * 4; // textura: x = columna, y = fila
      data[k] = this.heights[ix * S + iz];
      data[k + 1] = this.grassMask[ix * S + iz];
      data[k + 2] = this.lush[ix * S + iz];
      data[k + 3] = this.flowers[ix * S + iz];
      fdata.set([this.flowerCol[(ix * S + iz) * 3], this.flowerCol[(ix * S + iz) * 3 + 1], this.flowerCol[(ix * S + iz) * 3 + 2], 1], k);
    }
    this.dataTexture = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.FloatType);
    this.dataTexture.needsUpdate = true;
    this.flowerTexture = new THREE.DataTexture(fdata, S, S, THREE.RGBAFormat, THREE.FloatType);
    this.flowerTexture.needsUpdate = true;

    // Volcán de Hefesto: cráter con lava.
    this.volcano = { x: hc[0], z: hc[1], r: VOLCANO_RIM, lavaY: this.heightAt(hc[0], hc[1]) + 12 };
  }

  // Altura interpolada en (x, z). Fuera de la rejilla: fondo marino.
  heightAt(x, z) {
    const S = this.N + 1;
    const fx = (x + this.size / 2) / this.step, fz = (z + this.size / 2) / this.step;
    if (fx < 0 || fz < 0 || fx >= this.N || fz >= this.N) return -20;
    const ix = Math.floor(fx), iz = Math.floor(fz);
    const tx = fx - ix, tz = fz - iz;
    const h = this.heights;
    const a = h[ix * S + iz], b = h[(ix + 1) * S + iz], c = h[ix * S + iz + 1], d = h[(ix + 1) * S + iz + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }

  // Altura exacta de la malla dibujada (triángulos de PlaneGeometry, diagonal
  // (ix, iz+1)–(ix+1, iz)), para pegar calcos al suelo sin que se hundan.
  surfaceAt(x, z) {
    const S = this.N + 1;
    const fx = (x + this.size / 2) / this.step, fz = (z + this.size / 2) / this.step;
    if (fx < 0 || fz < 0 || fx >= this.N || fz >= this.N) return -20;
    const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz, h = this.heights;
    const a = h[ix * S + iz], d = h[(ix + 1) * S + iz], b = h[ix * S + iz + 1], c = h[(ix + 1) * S + iz + 1];
    return tx + tz <= 1 ? a + (d - a) * tx + (b - a) * tz : c + (b - c) * (1 - tx) + (d - c) * (1 - tz);
  }

  normalAt(x, z, out = new THREE.Vector3()) {
    const e = this.step;
    return out.set(
      this.heightAt(x - e, z) - this.heightAt(x + e, z), 2 * e,
      this.heightAt(x, z - e) - this.heightAt(x, z + e),
    ).normalize();
  }

  roadAt(x, z) {
    return this.roads.at(x, z);
  }

  grassAt(x, z) {
    const S = this.N + 1;
    const ix = Math.round((x + this.size / 2) / this.step), iz = Math.round((z + this.size / 2) / this.step);
    if (ix < 0 || iz < 0 || ix > this.N || iz > this.N) return 0;
    return this.grassMask[ix * S + iz];
  }
}

// Forma de la isla: costa irregular y, dentro, el relieve de cada región
// mezclado según su influencia.
function shape(x, z, size, spawn) {
  const R = size * 0.42;
  const ang = Math.atan2(z, x);
  let coast = R * (0.85 + 0.25 * fbm(Math.cos(ang) * 2 + 5 + O, Math.sin(ang) * 2 + 5 - O, 3));
  if (RW.fjords) {
    // Fiordos: entradas de mar largas y estrechas (salvo en la playa de llegada).
    const sa = Math.atan2(spawn.z, spawn.x);
    let da = Math.abs(ang - sa); da = Math.min(da, Math.PI * 2 - da);
    const keep = fade(0.3, 0.55, da);
    const f = Math.pow(Math.max(0, Math.sin(ang * 11 + fbm(Math.cos(ang) * 3 + O, Math.sin(ang) * 3, 2) * 4)), 10);
    coast -= R * 0.42 * f * keep * (0.6 + 0.4 * fbm(Math.cos(ang) * 6, Math.sin(ang) * 6 + O, 2));
  }
  const r = Math.hypot(x, z) / coast;
  const land = fade(1.05, 0.7, r);

  const w = regionWeights(x, z);
  const hills = fbm(x * 0.006 + 3 + O, z * 0.006 - 7 - O * 0.7, 5);
  const B = 4 + hills * 16;
  let h = 0;
  for (let i = 0; i < REGIONS.length; i++) {
    if (w[i] < 0.003) continue;
    h += w[i] * regionHeight(REGIONS[i], x, z, B, hills);
  }

  // Accidentes propios que no se diluyen con las regiones vecinas.
  h += volcanoShape(x, z) + mesaShape(x, z);

  const dSpawn = Math.hypot(x - spawn.x, z - spawn.z);
  const flat = fade(70, 25, dSpawn);
  h = h * (1 - flat) + (6 + hills * 3) * flat;

  return Math.max(land * h + (1 - land) * -14, isleShape(x, z));
}

// Isla de Sarpedón: islote de acantilados oscuros con una loma central (la guarida).
export function isleShape(x, z) {
  const c = REGION_BY_ID.gorgons.center;
  const d = Math.hypot(x - c[0], z - c[1]);
  if (d > 140) return -99;
  const dn = d + fbm(x * 0.03 + 9, z * 0.03 - 4, 3) * 22;
  const rock = fbm(x * 0.06, z * 0.06, 3) * 4;
  return -14 + 30 * fade(98, 78, dn) + 10 * fade(45, 10, dn) + rock * fade(100, 60, dn);
}

function regionHeight(reg, x, z, B, hills) {
  const d = Math.hypot(x - reg.center[0], z - reg.center[1]);
  switch (reg.terrain) {
    case 'olympus': {
      // La montaña de los dioses: altísima, con aristas rocosas.
      const k = Math.max(0, 1 - d / (330 * K));
      const ridge = 1 - Math.abs(fbm(x * 0.008 - 11, z * 0.008 + 4, 4) * 2 - 1);
      return B + 150 * Math.pow(k, 1.7) + ridge * 40 * k + fbm(x * 0.03, z * 0.03, 3) * 12 * k + cliffs(k * 4.5 + ridge * 0.4, 14);
    }
    case 'plains': return 2.5 + hills * 8;
    case 'coast': return 1.2 + hills * 9;
    case 'forest': return B + fbm(x * 0.02 - 5, z * 0.02 + 8, 4) * 14;
    case 'basin': return 2 + hills * 6;
    case 'mesa': return B * 0.8;
    case 'parnassus': {
      // Las Fedríades: los acantilados "resplandecientes" sobre Delfos.
      const k = Math.max(0, 1 - d / (220 * K));
      return B + 45 * Math.pow(k, 1.4) + cliffs(k * 3 + fbm(x * 0.01, z * 0.01, 2) * 0.5, 11);
    }
    case 'volcano': return B * 0.4;
    case 'terraces': {
      const t = fbm(x * 0.011 + 40, z * 0.011 - 9, 4) * 6;
      return B * 0.7 + (Math.floor(t) + fade(0.3, 0.7, t - Math.floor(t))) * 6;
    }
    case 'vineyard': return 3 + hills * 14;
    default: return B;
  }
}

// Volcán de Hefesto: cono con cráter.
export const VOLCANO_RIM = 45;
function volcanoShape(x, z) {
  const c = REGION_BY_ID.hephaestus.center;
  const d = Math.hypot(x - c[0], z - c[1]);
  if (d > 200) return 0;
  const cone = (dd) => 115 * Math.pow(1 - dd / 200, 1.25);
  const rough = fbm(x * 0.05, z * 0.05, 2) * 6 * (1 - d / 200);
  if (d < VOLCANO_RIM) return cone(VOLCANO_RIM) - (VOLCANO_RIM - d) * 0.95 + rough;
  return cone(d) + rough;
}

// Acrópolis de Atenea: meseta de cima plana con paredes casi verticales.
function mesaShape(x, z) {
  const c = REGION_BY_ID.athena.center;
  const d = Math.hypot(x - c[0], z - c[1]) + fbm(x * 0.04, z * 0.04, 2) * 8;
  return 28 * fade(60, 50, d);
}

// Escalones de acantilado: tramos casi llanos separados por paredes casi
// verticales (para escalar).
function cliffs(t, stepH) {
  const i = Math.floor(t), f = t - i;
  return (i + fade(0.82, 0.93, f)) * stepH;
}

// smoothstep al estilo GLSL (borde0, borde1, x); admite bordes invertidos.
function fade(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// Humedad del suelo (la mueve Weather.js).
export const wetUniforms = { uWet: { value: 0 }, uRain: { value: 0 }, uTime: { value: 0 }, uSky: { value: new THREE.Color() } };

function terrainMaterial(T) {
  const M = Assets.textures;
  const mat = new THREE.MeshStandardMaterial({ map: M.grass.map, roughness: 0.95, metalness: 0 });
  const rt = RW.road ?? [1.08, 1.0, 0.9]; // calzadas romanas: piedra gris
  mat.defines = { SNOW: CONFIG.world.snowLine.toFixed(1), ROAD_TINT: `vec3(${rt.map((v) => v.toFixed(3)).join(',')})` };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.rockMap = { value: M.rock.map };
    shader.uniforms.sandMap = { value: M.terrain.map };
    shader.uniforms.pathMap = { value: M.path.map };
    shader.uniforms.roadMap = { value: T.roadTexture };
    shader.uniforms.uSize = { value: T.size };
    shader.uniforms.rockNor = { value: M.rock.normalMap };
    shader.uniforms.grassNor = { value: M.grass.normalMap };
    shader.uniforms.pathNor = { value: M.path.normalMap };
    Object.assign(shader.uniforms, wetUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 splat;
        attribute vec3 tint;
        attribute vec3 rockTint;
        varying vec3 vTint;
        varying vec3 vRockTint;
        varying vec3 vSplat;
        varying vec3 vWPos;
        varying vec3 vWNor;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSplat = splat;
        vTint = tint;
        vRockTint = rockTint;
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWNor = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D rockMap;
        uniform sampler2D sandMap;
        uniform sampler2D pathMap;
        uniform sampler2D roadMap;
        uniform float uSize;
        uniform sampler2D rockNor;
        uniform sampler2D grassNor;
        uniform sampler2D pathNor;
        uniform float uWet, uRain, uTime;
        uniform vec3 uSky;
        float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
        }
        varying vec3 vTint;
        varying vec3 vRockTint;
        varying vec3 vSplat;
        varying vec3 vWPos;
        varying vec3 vWNor;`)
      .replace('#include <map_fragment>', `
        // Dos escalas de hierba para romper la repetición.
        vec3 cg = mix(texture2D(map, vWPos.xz * 0.22).rgb, texture2D(map, mat2(0.8, -0.6, 0.6, 0.8) * vWPos.xz * 0.037).rgb, 0.35 + smoothstep(20.0, 140.0, length(vWPos - cameraPosition)) * 0.45) * vTint;
        // Roca triplanar sencilla (en acantilados la proyección vertical se estira).
        vec3 an = abs(vWNor);
        an /= (an.x + an.y + an.z);
        // De lejos se mezcla una escala mayor (y girada) para que no se vea la cuadrícula.
        float camD = length(vWPos - cameraPosition);
        float farK = smoothstep(20.0, 140.0, camD);
        const mat2 ROT = mat2(0.8, -0.6, 0.6, 0.8);
        vec3 crFine = texture2D(rockMap, vWPos.zy * 0.14).rgb * an.x
                + texture2D(rockMap, vWPos.xz * 0.14).rgb * an.y
                + texture2D(rockMap, vWPos.xy * 0.14).rgb * an.z;
        vec3 crBig = texture2D(rockMap, ROT * vWPos.zy * 0.033).rgb * an.x
                + texture2D(rockMap, ROT * vWPos.xz * 0.033).rgb * an.y
                + texture2D(rockMap, ROT * vWPos.xy * 0.033).rgb * an.z;
        vec3 cr = mix(crFine, crBig, 0.3 + farK * 0.5);
        vec3 cs = texture2D(sandMap, vWPos.xz * 0.1).rgb * vec3(1.15, 1.05, 0.85);
        vec3 ground = cg * vSplat.x + cr * vRockTint * vSplat.y + cs * vSplat.z;
        // Bajo la hierba de cerca, el suelo es sombra de la mata (no tierra clara).
        ground *= mix(1.0, 0.78, vSplat.x * (1.0 - smoothstep(10.0, 20.0, camD)));
        // Variación de color a gran escala (manchas de tierra, zonas más secas).
        float big = texture2D(sandMap, vWPos.xz * 0.004).g;
        ground *= 0.82 + big * 0.36;
        // Caminos de tierra con piedras; bordes irregulares.
        float road = texture2D(roadMap, (vWPos.xz + uSize * 0.5) / uSize).r;
        float edgeN = texture2D(pathMap, vWPos.xz * 0.06).g;
        road = smoothstep(0.3, 0.7, road + (edgeN - 0.45) * 0.55);
        vec3 cp = texture2D(pathMap, vWPos.xz * 0.3).rgb * ROAD_TINT;
        ground = mix(ground, cp, road);
        // Arena mojada y espuma en la orilla.
        float wet = smoothstep(1.1, 0.25, vWPos.y) * vSplat.z;
        ground *= mix(1.0, 0.6, wet);
        float foam = smoothstep(0.45, 0.05, abs(vWPos.y - 0.12)) * smoothstep(0.3, 0.7, texture2D(sandMap, vWPos.xz * 0.5).r);
        ground = mix(ground, vec3(0.92, 0.94, 0.95), foam * 0.6);
        // Nieve en las cumbres, solo donde la pendiente la sostiene.
        float snow = smoothstep(SNOW - 8.0, SNOW + 4.0, vWPos.y + (cg.g - 0.4) * 6.0) * smoothstep(0.55, 0.8, vWNor.y);
        diffuseColor.rgb *= mix(ground, vec3(0.7, 0.72, 0.76), snow);
        // Lluvia: el suelo se oscurece y brilla; en lo llano y en los caminos se
        // forman charcos que reflejan el cielo (y se rizan mientras llueve).
        float wetK = uWet * (1.0 - snow) * (1.0 - smoothstep(0.25, 1.1, wet) * 0.0);
        float flatK = smoothstep(0.93, 0.985, vWNor.y);
        float pn = vnoise(vWPos.xz * 0.21) * 0.6 + vnoise(vWPos.xz * 0.63 + 17.0) * 0.4;
        float pud = smoothstep(0.62, 0.67, pn + road * 0.06) * clamp(road * 1.3 + (1.0 - vSplat.x) * 0.8, 0.0, 1.0) * flatK * smoothstep(0.35, 0.9, uWet) * (1.0 - snow);
        diffuseColor.rgb *= mix(1.0, 0.66, wetK) * mix(1.0, 0.5, pud);
        // Relieve fino: normales de las texturas proyectadas (hierba, roca, camino).
        vec2 nG = texture2D(grassNor, vWPos.xz * 0.22).xy * 2.0 - 1.0;
        vec2 nP = texture2D(pathNor, vWPos.xz * 0.3).xy * 2.0 - 1.0;
        vec2 nRy = texture2D(rockNor, vWPos.xz * 0.14).xy * 2.0 - 1.0;
        vec2 nRx = texture2D(rockNor, vWPos.zy * 0.14).xy * 2.0 - 1.0;
        vec2 nRz = texture2D(rockNor, vWPos.xy * 0.14).xy * 2.0 - 1.0;
        vec3 pert = vec3(nG.x, 0.0, nG.y) * vSplat.x * 0.5
                  + (vec3(nRy.x, 0.0, nRy.y) * an.y + vec3(0.0, nRx.y, nRx.x) * an.x + vec3(nRz.x, nRz.y, 0.0) * an.z) * vSplat.y * 1.1
                  + vec3(nP.x, 0.0, nP.y) * road * 0.8;
        pert *= (1.0 - snow * 0.7) * mix(1.0, 0.35, farK);
        vec3 detailNormal = normalize(vWNor + pert);
        if (pud > 0.01) {
          // Ondas de las gotas: anillos que se abren en celdas al azar.
          vec2 cell = floor(vWPos.xz * 1.6), f = fract(vWPos.xz * 1.6) - 0.5;
          float ph = fract(uTime * 0.9 + fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5));
          float ring = sin((length(f) - ph * 0.5) * 60.0) * (1.0 - ph) * smoothstep(0.5, 0.0, length(f));
          vec3 rip = vec3(f.x, 0.0, f.y) * ring * uRain * 0.6;
          detailNormal = normalize(mix(detailNormal, normalize(vWNor + rip), pud));
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.42, wetK);
        roughnessFactor = mix(roughnessFactor, 0.03, pud);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // Reflejo del cielo en los charcos (Fresnel: más espejo cuanto más rasante).
        {
          vec3 V = normalize(cameraPosition - vWPos);
          float fr = 0.04 + 0.96 * pow(1.0 - max(dot(detailNormal, V), 0.0), 5.0);
          totalEmissiveRadiance += uSky * fr * pud * 0.5;
          diffuseColor.rgb *= 1.0 - fr * pud * 0.7;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize((viewMatrix * vec4(detailNormal, 0.0)).xyz);`);
  };
  return mat;
}
