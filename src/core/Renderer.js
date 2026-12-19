import * as THREE from 'three';
import { syncRealHumans } from '../actors/realHuman.js';
import { CONFIG } from '../config.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

// Oclusión ambiental (GTAO) a media resolución, a partir de la profundidad que
// ya deja el render principal: no vuelve a dibujar la escena, reconstruye las
// normales de la profundidad. Oscurece rincones, grietas y contactos con el suelo.
class AOPass extends GTAOPass {
  render(renderer, writeBuffer, readBuffer, dt, mask) {
    const d = readBuffer.depthTexture;
    this.gtaoMaterial.uniforms.tDepth.value = d;
    this.pdMaterial.uniforms.tDepth.value = d;
    super.render(renderer, writeBuffer, readBuffer, dt, mask);
  }

  setSize(w, h) {
    super.setSize(Math.max(1, Math.round(w * 0.5)), Math.max(1, Math.round(h * 0.5)));
  }
}

// ---------- Atmósfera ----------
// Niebla propia para todos los materiales: exponencial con caída por altura
// (los valles se llenan de calima, las cumbres quedan limpias) y dispersión
// cálida hacia el sol. Sustituye a los fragmentos de niebla de three.
const SUN_DIR = new THREE.Vector3(-45, 80, 35).normalize();
const SUN_H = new THREE.Vector3(-45, 22, 35).normalize(); // el sol "a ras de horizonte" para la calima
const v3 = (v) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;
// La calima brilla cálida hacia el sol. La dirección y la fuerza salen de la
// propia luz direccional (sol de día, luna de noche), así sigue al ciclo del
// día sin uniformes nuevos: en los materiales sin luces se usa la fija.
const FOG_TINT = `
  #if defined( FOG_HAS_DIRLIGHT ) && NUM_DIR_LIGHTS > 0
    vec3 fsW = (vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz;
    vec3 fsH = normalize(vec3(fsW.x, fsW.y * 0.3, fsW.z));
    float fsK = clamp(dot(directionalLights[0].color, vec3(0.2126, 0.7152, 0.0722)) / 2.6, 0.0, 1.0);
    vec3 fsC = mix(vec3(1.7, 0.95, 0.55), vec3(1.45, 1.17, 0.82), clamp(fsW.y * 3.0, 0.0, 1.0));
    float sunAmt = pow(max(dot(fogDir, fsH), 0.0), 5.0) * fsK;
    vec3 fogCol = fogColor * mix(vec3(1.0), fsC, sunAmt);
  #else
    float sunAmt = pow(max(dot(fogDir, ${v3(SUN_H)}), 0.0), 5.0);
    vec3 fogCol = fogColor * mix(vec3(1.0), vec3(1.45, 1.17, 0.82), sunAmt);
  #endif`;
THREE.ShaderChunk.lights_pars_begin = '#define FOG_HAS_DIRLIGHT\n' + THREE.ShaderChunk.lights_pars_begin;

// Sombras de nubes: manchas grandes que cruzan el paisaje con el viento.
// Solo atenúan la luz directa (sol), no la del cielo, como las de verdad.
// uCloud = (desplazamiento x, desplazamiento z, fuerza). Fuerza 0 = sin efecto,
// que es lo que leen los materiales a los que no se les ha añadido el uniforme.
export const cloudUniform = { value: new THREE.Vector3(0, 0, 0) };
THREE.ShaderChunk.lights_fragment_end += `
  #ifdef CLOUD_SHADOWS
  {
    vec3 cwp = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
    vec2 cq = (cwp.xz + uCloud.xy) * 0.0045;
    float cn = 0.0, ca = 0.6;
    for (int i = 0; i < 3; i++) {
      vec2 ci = floor(cq), cf = fract(cq); cf = cf * cf * (3.0 - 2.0 * cf);
      float c00 = fract(sin(dot(ci, vec2(127.1, 311.7))) * 43758.5), c10 = fract(sin(dot(ci + vec2(1, 0), vec2(127.1, 311.7))) * 43758.5);
      float c01 = fract(sin(dot(ci + vec2(0, 1), vec2(127.1, 311.7))) * 43758.5), c11 = fract(sin(dot(ci + vec2(1, 1), vec2(127.1, 311.7))) * 43758.5);
      cn += ca * mix(mix(c00, c10, cf.x), mix(c01, c11, cf.x), cf.y);
      cq = cq * 2.03 + 17.0; ca *= 0.45;
    }
    float cs = 1.0 - smoothstep(0.52, 0.68, cn) * uCloud.z;
    reflectedLight.directDiffuse *= cs;
    reflectedLight.directSpecular *= cs;
  }
  #endif`;
const CLOUD_TYPES = new Set(['MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial']);
// Añade el uniforme (compartido) a los materiales iluminados de la escena,
// respetando su onBeforeCompile y su clave de caché de programa.
export function installCloudShadows(scene) {
  scene.traverse((o) => {
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) {
      if (!CLOUD_TYPES.has(m.type) || m.userData.cloud) continue;
      m.userData.cloud = true;
      const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey.call(m);
      m.onBeforeCompile = function (sh, r) {
        prev.call(this, sh, r);
        sh.uniforms.uCloud = cloudUniform;
        sh.fragmentShader = '#define CLOUD_SHADOWS\nuniform vec3 uCloud;\n' + sh.fragmentShader;
      };
      m.customProgramCacheKey = () => prevKey + '|cloud';
      m.needsUpdate = true;
    }
  });
}
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying vec3 vFogView;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vFogView = mvPosition.xyz;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying vec3 vFogView;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  vec3 fogRay = (vec4(vFogView, 0.0) * viewMatrix).xyz; // del ojo al punto, en coordenadas de mundo
  float fogDist = length(fogRay);
  vec3 fogDir = fogRay / max(fogDist, 1e-3);
  #ifdef FOG_EXP2
    const float FK = 0.0065;
    float fy = fogRay.y * FK;
    float fh = exp(-FK * max(cameraPosition.y - 8.0, 0.0)) * (abs(fy) > 1e-3 ? (1.0 - exp(-fy)) / fy : 1.0);
    float fogFactor = 1.0 - exp(-fogDist * fogDensity * (0.3 + 0.95 * fh));
  #else
    float fogFactor = smoothstep(fogNear, fogFar, fogDist);
  #endif
  ${FOG_TINT}
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogCol, clamp(fogFactor, 0.0, 1.0));
#endif`;

// Cúpula de cielo: el HDR, oscurecido/desaturado según la región y fundido
// con el color de la niebla cerca del horizonte (sin corte entre mar y cielo).
function skyDome(hdr, fogColor) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tSky: { value: hdr }, fogColor: { value: fogColor }, uMul: { value: 0.9 }, uSat: { value: 1 }, uBow: { value: 0 },
      uAnti: { value: new THREE.Vector3(0.78, -0.14, -0.61).normalize() }, uStorm: { value: 0 },
      // Ciclo del día (DayNight.js).
      uSunDir: { value: SUN_DIR.clone() }, uDay: { value: 1 }, uDusk: { value: 0 }, uNight: { value: 0 },
      uCel: { value: new THREE.Matrix3() }, uMoonDir: { value: new THREE.Vector3(0, -1, 0) }, uMoonLit: { value: 0 }, uTime: { value: 0 }, uCap: { value: 4 },
    },
    vertexShader: `varying vec3 vDir;
      void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `#include <common>
      uniform sampler2D tSky; uniform vec3 fogColor; uniform float uMul, uSat, uBow, uStorm; uniform vec3 uAnti; varying vec3 vDir;
      uniform vec3 uSunDir, uMoonDir; uniform float uDay, uDusk, uNight, uMoonLit, uTime, uCap; uniform mat3 uCel;
      vec3 hue(float h) { return clamp(abs(fract(h + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
      float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float vn(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
      }
      // Estrellas tenues procedimentales: una por celda (si toca), con centelleo.
      float starField(vec3 s, float freq, float dens) {
        vec3 p = s * freq, i = floor(p);
        float h = h31(i);
        if (h < 1.0 - dens) return 0.0;
        vec3 sp = i + 0.25 + 0.5 * vec3(h31(i + 7.1), h31(i + 3.3), h31(i + 5.7));
        float d = length(p - sp);
        float mag = pow(h31(i + 11.0), 6.0);
        float tw = 0.75 + 0.25 * sin(uTime * (2.0 + h * 6.0) + h * 40.0);
        return smoothstep(0.09, 0.0, d) * (0.25 + 2.5 * mag) * tw;
      }
      void main() {
        vec3 fogDir = normalize(vDir);
        // Las nubes del cielo derivan despacio (giro lento del HDR alrededor de la vertical).
        float dr = uTime * 0.0035;
        vec3 sDir = vec3(fogDir.x * cos(dr) - fogDir.z * sin(dr), fogDir.y, fogDir.x * sin(dr) + fogDir.z * cos(dr));
        vec3 c = texture2D(tSky, equirectUv(sDir)).rgb;
        // El sol pintado en el HDR se recorta: el sol de verdad se mueve (abajo).
        float l0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c *= min(1.0, uCap / max(l0, 1e-4)) * uMul;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, uSat);
        // Atardecer / amanecer: horizonte anaranjado hacia el sol, cénit violáceo.
        if (uDusk > 0.001) {
          vec3 sh = normalize(vec3(uSunDir.x, 0.0, uSunDir.z));
          float toward = max(dot(normalize(vec3(fogDir.x, 0.0, fogDir.z)), sh), 0.0);
          float hor = 1.0 - smoothstep(-0.05, 0.5, fogDir.y);
          vec3 glow = mix(vec3(1.0, 0.36, 0.12), vec3(1.0, 0.68, 0.38), smoothstep(0.0, 0.3, fogDir.y)) * (0.25 + 1.1 * pow(toward, 3.0));
          c = mix(c, c * vec3(0.62, 0.55, 0.85), uDusk * 0.55);
          c += glow * hor * uDusk * (0.6 + l);
        }
        // Noche: azul profundo, estrellas, Vía Láctea y el halo de la luna.
        if (uNight > 0.001) {
          vec3 s = uCel * fogDir; // a coordenadas celestes (giran con la hora)
          vec3 n = mix(vec3(0.010, 0.016, 0.034), vec3(0.0015, 0.0025, 0.008), smoothstep(-0.1, 0.8, fogDir.y));
          // Plano galáctico: polo norte galáctico (AR 192,9°, Dec 27,1°).
          vec3 gp = vec3(-0.8676, -0.1981, 0.4560);
          float g = dot(s, gp);
          float band = exp(-g * g * 22.0);
          float neb = vn(s * 9.0) * 0.55 + vn(s * 23.0) * 0.3 + vn(s * 57.0) * 0.15;
          float dust = smoothstep(0.45, 0.75, vn(s * 14.0 + 3.0)) * exp(-g * g * 90.0); // la grieta oscura del Cisne
          vec3 milky = vec3(0.55, 0.6, 0.75) * band * smoothstep(0.3, 0.85, neb) * (1.0 - dust * 0.8) * 0.06;
          float st = starField(s, 160.0, 0.06) + starField(s, 330.0, 0.05 + band * 0.12) * 0.5;
          vec3 starsC = vec3(st) * mix(vec3(1.0, 0.95, 0.9), vec3(0.88, 0.94, 1.1), h31(floor(s * 160.0)));
          // La luna llena apaga las estrellas débiles y aclara el cielo.
          float md = max(dot(fogDir, uMoonDir), 0.0);
          vec3 moonHalo = vec3(0.5, 0.58, 0.75) * (pow(md, 900.0) * 0.6 + pow(md, 40.0) * 0.05 + pow(md, 4.0) * 0.012) * uMoonLit;
          float horizonFade = smoothstep(-0.02, 0.18, fogDir.y);
          vec3 nightC = n * (1.0 + uMoonLit * 2.5) + (milky * (1.0 - uMoonLit * 0.7) + starsC * (1.0 - uMoonLit * 0.45)) * horizonFade * (1.0 - uStorm) + moonHalo * (1.0 - uStorm * 0.7);
          c = mix(c, nightC, uNight);
        }
        // Disco del sol y su resplandor (el bloom hace el resto).
        float sd = dot(fogDir, uSunDir);
        float above = smoothstep(-0.03, 0.01, uSunDir.y);
        vec3 sunCol = mix(vec3(1.0, 0.5, 0.2), vec3(1.0, 0.92, 0.8), smoothstep(0.0, 0.35, uSunDir.y));
        c += sunCol * (smoothstep(0.99994, 0.99997, sd) * 40.0 + pow(max(sd, 0.0), 300.0) * 1.2 + pow(max(sd, 0.0), 12.0) * 0.12) * above * (1.0 - uStorm * 0.95);
        // Tormenta: cielo cubierto, gris plomizo (más oscuro arriba).
        c = mix(c, vec3(l * 0.55 + 0.05) * vec3(0.92, 0.96, 1.05) * (1.0 - fogDir.y * 0.35), uStorm * 0.85);
        // Arcoíris de Iris: a 42° del punto antisolar, rojo fuera y violeta dentro;
        // el secundario a 51° (colores invertidos) y entre ambos la banda oscura
        // de Alejandro. Dentro del arco principal el cielo es algo más claro.
        if (uBow > 0.001) {
          float ang = degrees(acos(clamp(dot(fogDir, uAnti), -1.0, 1.0)));
          float t1 = (ang - 40.4) / 2.2, t2 = (ang - 50.2) / 3.2;
          float up = smoothstep(-0.02, 0.12, fogDir.y);
          vec3 bow = vec3(0.0);
          if (t1 > 0.0 && t1 < 1.0) bow += hue((1.0 - t1) * 0.78) * pow(sin(t1 * 3.14159), 1.5);
          if (t2 > 0.0 && t2 < 1.0) bow += hue(t2 * 0.78) * pow(sin(t2 * 3.14159), 1.5) * 0.35;
          float inside = 1.0 - smoothstep(38.0, 40.6, ang);
          float alex = smoothstep(42.4, 43.5, ang) * (1.0 - smoothstep(49.0, 50.2, ang));
          c *= 1.0 + uBow * up * (inside * 0.08 - alex * 0.07);
          c += bow * uBow * up * (0.16 + l * 0.35);
        }
        // Calima hacia el sol (dirección real del sol en el cielo).
        vec3 fsH = normalize(vec3(uSunDir.x, uSunDir.y * 0.3, uSunDir.z));
        vec3 fsC = mix(vec3(1.7, 0.95, 0.55), vec3(1.45, 1.17, 0.82), clamp(uSunDir.y * 3.0, 0.0, 1.0));
        float sunAmt = pow(max(dot(fogDir, fsH), 0.0), 5.0) * uDay;
        vec3 fogCol = fogColor * mix(vec3(1.0), fsC, sunAmt);
        float haze = exp(-max(fogDir.y + 0.015, 0.0) * 10.0);
        c = mix(c, fogCol, haze * 0.94);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(2000, 48, 24), mat);
  m.frustumCulled = false;
  m.renderOrder = -1000;
  return m;
}

// Luminancia media del HDR justo encima del horizonte (para que la niebla
// tenga el mismo brillo que el cielo con el que se funde).
function horizonLuminance(hdr) {
  const { data, width, height } = hdr.image;
  const half = data instanceof Uint16Array;
  const val = (i) => (half ? THREE.DataUtils.fromHalfFloat(data[i]) : data[i]);
  const stride = data.length / (width * height);
  let best = 0;
  for (const f of [0.44, 0.47, 0.53, 0.56]) {
    const row = Math.floor(height * f);
    let sum = 0;
    for (let x = 0; x < width; x += 4) {
      const i = (row * width + x) * stride;
      sum += val(i) * 0.2126 + val(i + 1) * 0.7152 + val(i + 2) * 0.0722;
    }
    best = Math.max(best, sum / (width / 4));
  }
  return best;
}

// Etalonado final (ya en sRGB): contraste suave, sombras algo frías y luces
// cálidas, un poco más de saturación y viñeta. Aspecto "de película".
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.24 } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uVignette; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.03);                                 // saturación (natural)
      c = mix(c, c * vec3(0.93, 0.98, 1.06), 1.0 - smoothstep(0.0, 0.45, l)); // sombras frías
      c = mix(c, c * vec3(1.05, 1.0, 0.93), smoothstep(0.5, 1.0, l));        // luces cálidas
      c = c * c * (3.0 - 2.0 * c) * 0.25 + c * 0.75;             // curva S suave
      vec2 d = vUv - 0.5;
      c *= 1.0 - uVignette * smoothstep(0.25, 0.8, dot(d, d) * 2.2);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

// Render con iluminación basada en imagen (cielo HDR), sol con sombras suaves,
// tonemapping fílmico y niebla atmosférica exponencial.
export class Renderer {
  constructor(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // Resolución dinámica: baja la resolución interna si la GPU no llega a 60 fps
    // y la sube cuando hay margen. Clave en gráficas integradas.
    this.maxScale = Math.min(devicePixelRatio, 1.25);
    this.minScale = 0.5;
    this.scale = Math.min(1, this.maxScale);
    this.avgMs = 16.7;
    this.goodTime = 0;
    this.renderer.setPixelRatio(this.scale);
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.localClippingEnabled = true; // estatuas que se vuelven carne
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.78;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fb6cc);
    this.scene.fog = new THREE.FogExp2(0xb4c2cf, 0.0042);

    this.camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, innerWidth / innerHeight, 0.1, 3000);

    // Sol cálido. El cielo HDR aporta la luz ambiental y los reflejos.
    this.sun = new THREE.DirectionalLight(0xffe7c4, 3.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const s = this.sun.shadow.camera;
    s.left = -32; s.right = 32; s.top = 32; s.bottom = -32; s.near = 1; s.far = 220;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.sunOffset = new THREE.Vector3(-45, 80, 35);
    this.scene.add(this.sun, this.sun.target);

    // Posprocesado: escena en HDR -> bloom -> tonemapping -> etalonado.
    const rt = new THREE.WebGLRenderTarget(innerWidth * this.scale, innerHeight * this.scale, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture() });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.setPixelRatio(this.scale);
    this.composer.setSize(innerWidth, innerHeight);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.ao = new AOPass(this.scene, this.camera, innerWidth, innerHeight, { depthTexture: rt.depthTexture });
    this.ao.updateGtaoMaterial({ radius: 2.6, distanceExponent: 1.4, thickness: 3, scale: 1.6, samples: 12, distanceFallOff: 1 });
    this.ao.updatePdMaterial({ samples: 12, rings: 2, radius: 6 });
    this.ao.blendIntensity = 1;
    this.composer.addPass(this.ao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.32, 0.55, 1.05);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);

    addEventListener('resize', () => this.resize());
  }

  // Sombras de nubes en todos los materiales iluminados (los nuevos se
  // recogen en la siguiente pasada; DayNight la llama cada pocos segundos).
  installClouds() { this.cloudU = cloudUniform; installCloudShadows(this.scene); }

  setSky(hdr) {
    this.scene.background = null;
    this.scene.environment = hdr;
    this.scene.environmentIntensity = 0.6;
    this.dome = skyDome(hdr, this.scene.fog.color);
    this.dome.material.uniforms.uCap.value = Math.max(0.8, horizonLuminance(hdr) * 1.6);
    this.scene.add(this.dome);
    // Brillo de la calima = brillo del cielo en el horizonte (colores de región ~0.6 lineal).
    this.fogScale = THREE.MathUtils.clamp((horizonLuminance(hdr) * 0.9) / 0.6, 0.7, 3);
    this.scene.fog.color.multiplyScalar(this.fogScale);
  }

  adapt(frameDt) {
    this.avgMs += (frameDt * 1000 - this.avgMs) * 0.05;
    this.goodTime = this.avgMs < 17.6 ? this.goodTime + frameDt : 0;
    let next = this.scale;
    if (this.avgMs > 20 && this.ao.enabled && this.scale <= 0.8) {
      // Antes de bajar más la resolución, se sacrifica la oclusión ambiental.
      this.ao.enabled = false;
      this.avgMs = 16.7;
    } else if (this.avgMs > 20 && this.scale > this.minScale) {
      next = Math.max(this.minScale, this.scale - 0.1);
      if (this.raisedAt && this.raisedAt > performance.now() - 3000) this.maxScale = this.scale - 0.05; // subir no compensó
      this.avgMs = 16.7;
    } else if (this.goodTime > 3 && this.scale < this.maxScale) {
      next = Math.min(this.maxScale, this.scale + 0.05);
      this.raisedAt = performance.now();
      this.goodTime = 0;
    }
    if (next !== this.scale) {
      this.scale = next;
      this.renderer.setPixelRatio(next);
      this.composer.setPixelRatio(next);
      this.composer.setSize(innerWidth, innerHeight);
    }
    // Si ni a la resolución mínima llega, se apaga el bloom (lo más caro del posprocesado).
    if (this.scale <= this.minScale && this.avgMs > 22) this.bloom.enabled = false;
  }

  // Transición suave de niebla al cambiar de región.
  setAtmosphere(color, density, dt) {
    const k = Math.min(1, dt * 0.8);
    const fs = this.fogScale ?? 1;
    // Clima (Weather.js): w = tormenta 0..1, flash = relámpago, bow = arcoíris.
    const W = this.weather ?? { w: 0, flash: 0, bow: 0 }, w = W.w;
    // Ciclo del día (DayNight.js): fogMul tiñe la calima (cálida al alba, azul de noche).
    const S = this.skyState;
    this._target ??= new THREE.Color();
    this._storm ??= new THREE.Color(0.36, 0.39, 0.44);
    this._target.copy(color).lerp(this._storm, w * 0.7).multiplyScalar(fs);
    if (S) this._target.multiply(S.fogMul);
    this.scene.fog.color.lerp(this._target, k);
    this.scene.fog.density += (density + w * 0.0045 + (this.skyState?.fogAdd ?? 0) - this.scene.fog.density) * k;
    // Regiones sombrías (Hades, la fragua) oscurecen el cielo y la luz
    // (medido sin la tormenta, que ya oscurece por su cuenta).
    this._base ??= this.scene.fog.color.clone();
    const c = this._base.lerp(this._target.copy(color).multiplyScalar(fs), k);
    const lum = (c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722) / fs;
    const dim = THREE.MathUtils.clamp((lum - 0.08) / 0.4, 0.2, 1);
    this.dim = dim;
    const light = S ? S.lightI : 1, envK = S ? S.envK : 1, skyK = S ? S.skyK : 1;
    if (S) this.sun.color.copy(S.lightColor);
    this.sun.intensity = 3.2 * light * (0.45 + 0.55 * dim) * (1 - 0.72 * w) + W.flash * 6;
    this.sun.shadow.intensity = (1 - 0.65 * w) * (S ? S.shadowK : 1);
    this.scene.environmentIntensity = 0.6 * envK * (0.55 + 0.45 * dim) * (1 - 0.4 * w) + W.flash * 1.6;
    this.renderer.toneMappingExposure = 0.78 * (S ? S.exposure : 1);
    if (this.dome) {
      const u = this.dome.material.uniforms;
      u.uMul.value = (0.9 * dim * (1 - 0.35 * w)) * skyK + W.flash * 1.5;
      u.uSat.value = (0.35 + 0.65 * dim) * (1 - 0.5 * w);
      u.uStorm.value = w;
      u.uBow.value = W.bow;
    }
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
    this.composer.setSize(innerWidth, innerHeight);
  }

  followSun(focus) {
    // Se ajusta a la rejilla de texels de la sombra para evitar que "tiemble".
    const texel = (this.sun.shadow.camera.right * 2) / this.sun.shadow.mapSize.x;
    const snap = (v) => Math.round(v / texel) * texel;
    this.sun.target.position.set(snap(focus.x), snap(focus.y), snap(focus.z));
    this.sun.position.copy(this.sun.target.position).add(this.sunOffset); // DayNight mueve sunOffset
  }

  render() {
    syncRealHumans(this.camera); // huesos de los humanos realistas ← pivotes animados
    if (this.dome) this.dome.position.copy(this.camera.position);
    this.composer.render();
  }
}
