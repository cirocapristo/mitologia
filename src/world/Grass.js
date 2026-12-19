import * as THREE from 'three';
import { rng } from './noise.js';

// Hierba "infinita": un mosaico de briznas centrado en el jugador. Cada brizna
// se recoloca en el vertex shader (módulo del tamaño del mosaico) y toma su
// altura y máscara del terreno leyendo una textura de datos. Coste fijo.
export class Grass {
  constructor(scene, terrain, { tile = 40, count = 26000, seed = 5 } = {}) {
    const rand = rng(seed);
    const clump = clumpGeometry(rand);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = clump.index;
    for (const k of ['position', 'normal', 'color', 'aInfo']) geo.setAttribute(k, clump.attributes[k]);
    const offsets = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      offsets.set([rand() * tile, rand() * tile, 0.22 + rand() * rand() * 0.5, rand() * Math.PI * 2], i * 4);
    }
    geo.setAttribute('iOffset', new THREE.InstancedBufferAttribute(offsets, 4));
    geo.instanceCount = count;

    this.uniforms = {
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector2() },
      uTile: { value: tile },
      uData: { value: terrain.dataTexture },
      uFlower: { value: terrain.flowerTexture },
      uRoad: { value: terrain.roadTexture },
      uWorld: { value: new THREE.Vector3(terrain.size, terrain.N, 0) },
    };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.62, metalness: 0 });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 iOffset;
          attribute vec4 aInfo;
          uniform float uTime, uTile;
          uniform vec2 uCenter;
          uniform vec3 uWorld;
          uniform sampler2D uData;
          uniform sampler2D uFlower;
          uniform sampler2D uRoad;
          varying float vTip;
          varying float vPetal;
          vec4 terrainSample(vec2 xz) {
            vec2 f = (xz + uWorld.x * 0.5) / uWorld.x * uWorld.y;
            ivec2 i = ivec2(floor(f));
            vec2 t = fract(f);
            vec4 a = texelFetch(uData, i, 0), b = texelFetch(uData, i + ivec2(1, 0), 0);
            vec4 c = texelFetch(uData, i + ivec2(0, 1), 0), d = texelFetch(uData, i + ivec2(1, 1), 0);
            return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
          }`)
        .replace('#include <begin_vertex>', `
          vec2 base = uCenter - uTile * 0.5;
          vec2 xz = base + mod(iOffset.xy - base, uTile);
          vec4 hs = terrainSample(xz);
          float blade = aInfo.x, t = aInfo.y, br = aInfo.z;
          float r1 = fract(iOffset.w * 13.71), r2 = fract(iOffset.w * 5.37), r3 = fract(iOffset.w * 29.3 + br * 7.0);
          float dist = length(xz - uCenter);
          float edge = 1.0 - smoothstep(uTile * 0.3, uTile * 0.5, dist);
          float h = iOffset.z * smoothstep(0.35, 0.8, hs.g) * edge * step(1.5, hs.r) * (0.75 + hs.b * 0.7);
          float road = texture2D(uRoad, (xz + uWorld.x * 0.5) / uWorld.x).r;
          h *= 1.0 - smoothstep(0.15, 0.55, road);
          // Flores silvestres (del color de la región) solo en algunas matas.
          bool flower = fract(iOffset.w * 7.13) < hs.a * 0.4;
          if (blade > 6.5 && !flower) h = 0.0;
          // De lejos, matas de cuatro briznas (más anchas, para que cubran igual).
          float far = smoothstep(10.0, 16.0, dist);
          if (blade > 3.5 && blade < 6.5 && far > 0.5) h = 0.0;
          // Color por región: seca y dorada (Deméter) o verde y densa (Ártemis).
          vColor.rgb *= mix(vec3(1.2, 1.05, 0.7), vec3(0.8, 1.05, 0.66), hs.b);
          vColor.rgb *= 0.72 + r1 * 0.38;
          vColor.rgb *= vec3(1.0 + (r2 - 0.5) * 0.16, 1.0, 1.0 - (r2 - 0.5) * 0.22);
          // Briznas secas (más en tierras áridas): pajizas de la mitad para arriba.
          if (blade < 6.5 && r3 < 0.1 + (1.0 - hs.b) * 0.32) vColor.rgb = mix(vColor.rgb, vec3(0.62, 0.52, 0.3), 0.75 * smoothstep(0.15, 0.7, t));
          vPetal = aInfo.w;
          if (aInfo.w > 0.5) {
            vec2 fi = (xz + uWorld.x * 0.5) / uWorld.x * uWorld.y;
            vColor.rgb = texelFetch(uFlower, ivec2(floor(fi)), 0).rgb * (1.05 + br * 0.2);
          }
          vTip = t;
          float s = sin(iOffset.w), co = cos(iOffset.w);
          vec3 p = position * h;
          p.xz *= 1.0 + far * 0.6;
          vec3 transformed = vec3(p.x * co - p.z * s, p.y, p.x * s + p.z * co);
          // Viento: ráfagas que barren la pradera y un temblor propio de cada brizna.
          float bend = t * t * h;
          float gust = sin(uTime * 0.55 + xz.x * 0.045 + xz.y * 0.03) * 0.5 + 0.5;
          float sway = sin(uTime * 2.0 + xz.x * 0.7 + xz.y * 0.5 + br * 2.0) * (0.25 + gust * 0.9);
          transformed.x += (sway * 0.35 + gust * 0.25) * bend;
          transformed.z += (sway * 0.15 + gust * 0.12) * bend;
          transformed.y -= gust * 0.08 * bend;
          transformed += vec3(xz.x, hs.r - 0.03, xz.y);`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          { float s0 = sin(iOffset.w), c0 = cos(iOffset.w); objectNormal = vec3(objectNormal.x * c0 - objectNormal.z * s0, objectNormal.y, objectNormal.x * s0 + objectNormal.z * c0); }`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vTip;\nvarying float vPetal;')
        // Normal redondeada horneada, igual por las dos caras (si no, el reverso sale negro).
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);')
        // Oclusión en la base de la mata y algo de brillo en las hojas.
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(0.0, 0.45, vTip));
          roughnessFactor = mix(0.85, 0.5, vTip);`)
        // Translucidez: a contraluz las briznas y los pétalos dejan pasar el sol.
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec3 vdir = normalize((vec4(-vViewPosition, 0.0) * viewMatrix).xyz);
          float back = pow(max(dot(-vdir, vec3(-0.70, 0.43, 0.54)), 0.0), 3.0);
          totalEmissiveRadiance += diffuseColor.rgb * (vTip * vTip * back * 0.4 + vPetal * 0.1);`);
    };
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
  }

  update(time, center) {
    this.uniforms.uTime.value = time;
    this.uniforms.uCenter.value.set(center.x, center.z);
  }
}

// Mata de hierba (coste fijo por instancia): 7 briznas curvas que se abren
// desde el centro, cada una con su inclinación, giro, largo y tono, y una flor
// (seis pétalos sobre un tallo) que solo se despliega en las matas floridas.
// Medidas para 1 m de alto; el shader escala cada mata.
// aInfo = (índice de brizna [7 = flor], altura relativa t, azar, es pétalo)
function clumpGeometry(rand) {
  const pos = [], nrm = [], col = [], info = [], idx = [];
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const add = (p, n, c, inf) => { pos.push(p.x, p.y, p.z); nrm.push(n.x, n.y, n.z); col.push(...c); info.push(...inf); return pos.length / 3 - 1; };
  const SEG = 3, NB = 7;
  for (let b = 0; b <= NB; b++) {
    const flower = b === NB;
    const a = (b / NB) * Math.PI * 2 + rand() * 0.9, r0 = flower ? 0 : 0.015 + rand() * 0.03;
    const lean = flower ? 0.08 : 0.2 + rand() * 0.5, len = flower ? 1.15 : 0.5 + rand() * 0.55;
    const twist = (rand() - 0.5) * 1.6, w0 = flower ? 0.012 : 0.026 + rand() * 0.02, rr = rand();
    const dir = v3(Math.cos(a), 0, Math.sin(a));
    // Tono propio: de la base (sombra, tierra) a la punta (más clara y seca).
    const tint = [0.9 + rand() * 0.2, 0.92 + rand() * 0.16, 0.8 + rand() * 0.3];
    let first = -1;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      // Eje curvo: sube y se va venciendo hacia fuera (más en la punta).
      const c = v3(0, t * len, 0).addScaledVector(dir, r0 + lean * t * t * len);
      const ang = a + Math.PI / 2 + twist * t, side = v3(Math.cos(ang), 0, Math.sin(ang));
      const hw = (i === SEG && !flower ? 0 : w0 * (1 - t * 0.7)) * 0.5;
      // Normal redondeada: cara de la brizna + algo hacia fuera y hacia arriba.
      const face = v3().crossVectors(side, v3(0, 1, 0).addScaledVector(dir, lean * 2 * t)).normalize();
      if (face.dot(dir) < 0) face.negate();
      const n1 = face.clone().multiplyScalar(0.55).addScaledVector(side, -0.35).add(v3(0, 0.6, 0)).normalize();
      const n2 = face.clone().multiplyScalar(0.55).addScaledVector(side, 0.35).add(v3(0, 0.6, 0)).normalize();
      const base = [0.06, 0.1, 0.03], tip = flower ? [0.28, 0.36, 0.13] : [0.4, 0.48, 0.18];
      const cc = base.map((v, k) => (v + (tip[k] - v) * Math.pow(t, 0.7)) * tint[k]);
      const l = add(c.clone().addScaledVector(side, -hw), n1, cc, [b, t, rr, 0]);
      add(c.clone().addScaledVector(side, hw), n2, cc, [b, t, rr, 0]);
      if (i) idx.push(l - 2, l - 1, l, l, l - 1, l + 1);
      if (first < 0) first = l;
    }
    if (flower) {
      // Corola: seis pétalos en abanico alrededor del extremo del tallo.
      const top = v3(0, len, 0).addScaledVector(dir, lean * len), up = v3(0, 1, 0);
      const ci = add(top, up, [1, 1, 1], [NB, 1, rr, 1]);
      const ring = [];
      for (let k = 0; k <= 12; k++) {
        const ph = (k / 12) * Math.PI * 2, petal = k % 2 ? 0.045 : 0.075;
        ring.push(add(top.clone().add(v3(Math.cos(ph) * petal, 0.012 + (k % 2 ? 0 : 0.01), Math.sin(ph) * petal)), up, [1, 1, 1], [NB, 1, rr, 1]));
      }
      for (let k = 0; k < 12; k++) idx.push(ci, ring[k + 1], ring[k]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  g.setIndex(idx);
  return g;
}
