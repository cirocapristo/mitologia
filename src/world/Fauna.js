import * as THREE from 'three';
import { regionAt } from './regions.js';

// Vida pequeña alrededor del héroe: mariposas que revolotean sobre la hierba
// (y huyen si te acercas) y bandadas de pájaros que planean en lo alto.
// Todo instanciado y reciclado en una caja que sigue al jugador: coste fijo.
//
// Entre las mariposas, muy de vez en cuando, una dorada: Psique (ψυχή), que en
// griego quiere decir a la vez «alma» y «mariposa».

const NB = 48, BOX = 26;
const PALETTE = [0xf4f1e6, 0xf4f1e6, 0xf2d24a, 0xe88a2a, 0x7aa4e8, 0xc9e06a, 0xe8e2f8];

function wingTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  // Ala derecha (la izquierda es la misma, reflejada por la UV): anterior y posterior.
  const wing = (fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(0, 30); g.bezierCurveTo(30, -6, 118, -4, 124, 18); g.bezierCurveTo(110, 30, 60, 32, 0, 32); g.fill();
    g.beginPath();
    g.moveTo(0, 32); g.bezierCurveTo(50, 34, 96, 44, 84, 60); g.bezierCurveTo(60, 66, 20, 52, 0, 34); g.fill();
  };
  wing('#ffffff');
  // Borde oscuro, nervios y dos ocelos.
  g.globalCompositeOperation = 'source-atop';
  g.strokeStyle = 'rgba(30,20,10,0.85)'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(0, 30); g.bezierCurveTo(30, -6, 118, -4, 124, 18); g.stroke();
  g.lineWidth = 1.2; g.strokeStyle = 'rgba(40,30,20,0.5)';
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(2, 31); g.lineTo(30 + i * 17, 6 + i * 3 + (i > 3 ? 20 : 0)); g.stroke(); }
  for (const [x, y, r] of [[96, 14, 6], [62, 48, 5]]) {
    g.fillStyle = 'rgba(25,20,15,0.9)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(x - 1, y - 1, r * 0.35, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function butterflyGeometry() {
  // Dos alas (x > 0 y x < 0) que giran sobre el cuerpo (eje z) en el shader.
  const pos = [], uv = [], side = [], idx = [];
  for (const s of [-1, 1]) {
    const o = pos.length / 3;
    pos.push(0, 0, 0.05, s * 0.09, 0, 0.05, s * 0.09, 0, -0.05, 0, 0, -0.05);
    uv.push(0, 1, 1, 1, 1, 0, 0, 0);
    side.push(s, s, s, s);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

function birdGeometry() {
  // Silueta de ave planeadora: cuerpo y dos alas en flecha (aleteo en el shader).
  const pos = [
    0, 0, 0.35, 0, 0, -0.3, 0.06, 0, 0, // cuerpo
    0, 0, 0.12, 0.9, 0, -0.08, 0, 0, -0.12, // ala derecha
    0, 0, 0.12, -0.9, 0, -0.08, 0, 0, -0.12, // ala izquierda
    0, 0, -0.22, 0.12, 0, -0.42, -0.12, 0, -0.42, // cola
  ];
  const side = [0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1));
  g.computeVertexNormals();
  return g;
}

// Aleteo en el vertex shader: cada ala gira sobre el cuerpo según su fase.
function flapMaterial(base, { speed, amp, glide = 0 }) {
  const m = base;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = flapTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float side;
        attribute float aPhase;
        uniform float uTime;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float ph = uTime * ${speed.toFixed(2)} * (0.85 + fract(aPhase * 3.7) * 0.3) + aPhase * 6.2831;
          // Planeo a ratos: el aleteo se detiene con las alas algo alzadas.
          float g = ${glide.toFixed(2)} > 0.0 ? smoothstep(0.2, 0.6, sin(uTime * 0.35 + aPhase * 9.0)) * ${glide.toFixed(2)} : 0.0;
          float a = mix(sin(ph) * ${amp.toFixed(2)} + 0.25, 0.12, g) * abs(side);
          float x = transformed.x;
          transformed.x = x * cos(a);
          transformed.y += abs(x) * sin(a);
        }`);
  };
  return m;
}
const flapTime = { value: 0 };

export class Fauna {
  constructor(game) {
    this.game = game;
    const scene = game.renderer.scene;

    // ---- Mariposas ----
    const bg = butterflyGeometry();
    const ig = bg;
    this.phase = new Float32Array(NB).map(() => Math.random());
    ig.setAttribute('aPhase', new THREE.InstancedBufferAttribute(this.phase, 1));
    const bmat = flapMaterial(new THREE.MeshStandardMaterial({ map: wingTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 }), { speed: 17, amp: 1.05 });
    this.bfly = new THREE.InstancedMesh(ig, bmat, NB);
    this.bfly.frustumCulled = false;
    this.bfly.castShadow = false;
    this.flies = [];
    for (let i = 0; i < NB; i++) {
      this.flies.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), seed: Math.random() * 100, alive: false, psyche: false });
      this.bfly.setColorAt(i, new THREE.Color(PALETTE[i % PALETTE.length]));
    }
    scene.add(this.bfly);

    // ---- Pájaros ----
    const NBIRD = 22;
    const big = birdGeometry();
    big.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(NBIRD).map(() => Math.random()), 1));
    const birdMat = flapMaterial(new THREE.MeshStandardMaterial({ color: 0x2a2622, side: THREE.DoubleSide, roughness: 0.9 }), { speed: 7, amp: 0.7, glide: 1 });
    this.birds = new THREE.InstancedMesh(big, birdMat, NBIRD);
    this.birds.frustumCulled = false;
    this.flock = [];
    for (let i = 0; i < NBIRD; i++) {
      const f = i < 12 ? 0 : 1; // dos bandadas
      this.flock.push({ f, r: 18 + Math.random() * 26, ph: Math.random() * 6.28, sp: 0.12 + Math.random() * 0.05, h: Math.random() * 10, s: 0.7 + Math.random() * 0.5 });
    }
    this.flockC = [new THREE.Vector3(), new THREE.Vector3()];
    this.flockInit = false;
    scene.add(this.birds);
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.sc = new THREE.Vector3();
    this._bp = new THREE.Vector3();
  }

  spawnFly(f, i, pp) {
    const T = this.game.terrain;
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * 6.28, r = 6 + Math.random() * (BOX - 6);
      const x = pp.x + Math.cos(a) * r, z = pp.z + Math.sin(a) * r;
      // Solo sobre hierba (prados) y fuera de tierras quemadas.
      if (T.grassAt(x, z) < 0.3 || T.heightAt(x, z) < 1) continue;
      f.p.set(x, T.heightAt(x, z) + 0.4 + Math.random() * 1.1, z);
      f.v.set(0, 0, 0);
      f.alive = true;
      // Psique: una entre muchas, dorada.
      const was = f.psyche;
      f.psyche = Math.random() < 0.006;
      if (f.psyche || was) this.bfly.setColorAt(i, new THREE.Color(f.psyche ? 0xffc83a : PALETTE[i % PALETTE.length]));
      if (this.bfly.instanceColor) this.bfly.instanceColor.needsUpdate = true;
      return;
    }
    f.alive = false;
  }

  update(dt) {
    const t = performance.now() / 1000;
    flapTime.value = t;
    const g = this.game, pp = g.player.pos, T = g.terrain;
    const rid = regionAt(pp.x, pp.z).region.id;
    const lively = rid !== 'hades' && rid !== 'hephaestus' && rid !== 'gorgons';

    // Mariposas: vuelo errático (giros bruscos, subidas y bajadas) cerca del suelo.
    for (let i = 0; i < NB; i++) {
      const f = this.flies[i];
      if (lively && (!f.alive || f.p.distanceToSquared(pp) > BOX * BOX * 1.3)) this.spawnFly(f, i, pp);
      if (!f.alive || !lively) { this.m.makeScale(0, 0, 0); this.bfly.setMatrixAt(i, this.m); continue; }
      const s = f.seed;
      const wx = Math.sin(t * 1.3 + s) + Math.sin(t * 3.1 + s * 2.3) * 0.6;
      const wz = Math.cos(t * 1.1 + s * 1.7) + Math.cos(t * 2.7 + s) * 0.6;
      f.v.x += (wx * 1.6 - f.v.x) * dt * 2;
      f.v.z += (wz * 1.6 - f.v.z) * dt * 2;
      const ground = T.heightAt(f.p.x, f.p.z);
      const want = ground + 0.5 + (Math.sin(t * 0.9 + s) * 0.5 + 0.5) * 1.1;
      f.v.y += ((want - f.p.y) * 2 + Math.sin(t * 9 + s) * 1.5 - f.v.y) * dt * 3;
      // Huyen del héroe: se apartan y suben.
      const dx = f.p.x - pp.x, dz = f.p.z - pp.z, d2 = dx * dx + dz * dz;
      if (d2 < 6) { const d = Math.sqrt(d2) + 0.01; f.v.x += (dx / d) * 9 * dt; f.v.z += (dz / d) * 9 * dt; f.v.y += 6 * dt; }
      f.p.addScaledVector(f.v, dt);
      if (f.p.y < ground + 0.15) f.p.y = ground + 0.15;
      const yaw = Math.atan2(f.v.x, f.v.z);
      this.q.setFromEuler(this.e.set(-0.25, yaw, Math.sin(t * 2 + s) * 0.2));
      this.sc.setScalar(f.psyche ? 1.35 : 0.85 + (s % 1) * 0.4);
      this.m.compose(f.p, this.q, this.sc);
      this.bfly.setMatrixAt(i, this.m);
    }
    this.bfly.instanceMatrix.needsUpdate = true;

    // Pájaros: dos bandadas que planean en círculos sobre la zona, sin prisa
    // por seguirte (el centro va a la zaga del jugador).
    if (!this.flockInit) { this.flockC[0].set(pp.x + 40, 0, pp.z - 30); this.flockC[1].set(pp.x - 60, 0, pp.z + 50); this.flockInit = true; }
    this.flockC.forEach((c, k) => {
      const tx = pp.x + (k ? -55 : 45), tz = pp.z + (k ? 40 : -35);
      c.x += (tx - c.x) * dt * 0.05; c.z += (tz - c.z) * dt * 0.05;
      c.y = Math.max(T.heightAt(c.x, c.z), 0) + 38 + k * 14;
    });
    this.flock.forEach((b, i) => {
      const c = this.flockC[b.f];
      const a = b.ph + t * b.sp * (b.f ? -1 : 1);
      const x = c.x + Math.cos(a) * b.r, z = c.z + Math.sin(a) * b.r, y = c.y + b.h + Math.sin(t * 0.4 + b.ph) * 3;
      const sg = b.f ? -1 : 1, yaw = Math.atan2(-Math.sin(a) * sg, Math.cos(a) * sg);
      this.q.setFromEuler(this.e.set(0, yaw, 0.3 * sg, 'YXZ')); // ladeado hacia dentro del círculo
      this.sc.setScalar(b.s);
      this.m.compose(this._bp.set(x, y, z), this.q, this.sc);
      this.birds.setMatrixAt(i, this.m);
    });
    this.birds.instanceMatrix.needsUpdate = true;
    this.birds.visible = lively;
  }
}
