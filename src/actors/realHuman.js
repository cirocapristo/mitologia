import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { skinTexture, tiled } from './sculpt.js';
import { analyseBody, dress } from './garments.js';

// Humanos realistas: modelos MakeHuman (MPFB, recursos CC0) generados con
// tools/gen_humans.py. No traen animaciones: cada hueso del esqueleto sigue
// al pivote equivalente del rig procedural (rig.legL, rig.elbowR…), así que
// todas las animaciones de animateHumanoid() y las poses de los dioses siguen
// funcionando igual. Ropa, armaduras y armas procedurales se conservan.

export const HUMAN_IDS = ['teseo', 'atalanta', 'heracles', 'aquiles', 'odiseo', 'hipolita', 'perseo', 'jason', 'medea', 'orfeo', 'diomedes', 'zeus', 'joven', 'diosa', 'hombre', 'viejo', 'anciana', 'gigante'];
const cache = new Map();

export async function loadHumans(base, onTick) {
  const loader = new GLTFLoader();
  await Promise.all(HUMAN_IDS.map((id) => loader.loadAsync(`${base}humans/${id}.glb`).then((g) => {
    cache.set(id, g);
    onTick?.();
  }).catch((e) => console.warn('No se pudo cargar el humano', id, e))));
}

export const hasHuman = (id) => cache.has(id);

// Para torsos sobre otro cuerpo (centauro, gorgona con cola de serpiente):
// los muslos se encogen a nada y todo lo que cuelga de ellos desaparece
// dentro del caballo o de la cola. La sincronización solo copia rotaciones,
// así que la escala se mantiene.
export function hideRealLegs(rig) {
  for (const b of rig.realState?.bones ?? []) if (/^thigh/.test(b.name)) b.scale.setScalar(0.001);
}

// ---------- Sincronización pivotes → huesos (una vez por fotograma) ----------
const live = new Set();
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion();

function inScene(o) {
  while (o.parent) o = o.parent;
  return o.isScene;
}

// Las mallas con huesos no se recortan solas (sus cajas no siguen la pose), así
// que se hace aquí, por personaje: fuera de cámara o lejos, el modelo entero se
// oculta y ni se sincroniza; las sombras, solo de cerca (el mapa de sombras
// cubre unos 30 m alrededor del héroe).
const FAR = 150, SHADOW = 34;
const _frustum = new THREE.Frustum(), _pv = new THREE.Matrix4(), _sph = new THREE.Sphere(), _c = new THREE.Vector3();
export function syncRealHumans(camera) {
  if (camera) _frustum.setFromProjectionMatrix(_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const R of live) {
    if (!R.root.visible || !inScene(R.root)) {
      if (!R.root.parent && ++R.idle > 600) live.delete(R); // actor destruido
      continue;
    }
    R.idle = 0;
    if (camera) {
      R.root.getWorldPosition(_c);
      const s = R.root.getWorldScale(_p).y;
      const d = _c.distanceTo(camera.position);
      _sph.center.copy(_c); _sph.center.y += 0.1 * s; _sph.radius = 1.4 * s;
      const vis = d < FAR * Math.max(1, s * 0.7) && _frustum.intersectsSphere(_sph);
      // Fuera de vista pero cerca, todavía puede proyectar sombra dentro del encuadre.
      const shadow = d < SHADOW * Math.max(1, s * 0.6);
      const show = vis || shadow;
      if (R.model.visible !== show) R.model.visible = show;
      if (R.shadow !== shadow) { R.shadow = shadow; for (const m of R.meshes) m.castShadow = shadow && m.userData.castShadow0 !== false; }
      if (!show) continue;
    }
    syncRig(R);
  }
}

function syncRig(R) {
  R.root.updateMatrixWorld(true);
  const { bones, pivots, pre, parentIdx, targets, local } = R;
  for (let i = 0; i < bones.length; i++) {
    if (local[i]) {
      bones[i].quaternion.copy(local[i]);
      targets[i].multiplyQuaternions(targets[parentIdx[i]], local[i]);
      continue;
    }
    pivots[i].matrixWorld.decompose(_p, _q, _s);
    targets[i].multiplyQuaternions(_q, pre[i]);
    const pi = parentIdx[i];
    if (pi >= 0) _qi.copy(targets[pi]);
    else { bones[i].parent.matrixWorld.decompose(_p, _qi, _s); }
    bones[i].quaternion.copy(_qi.invert().multiply(targets[i]));
  }
}

// ---------- Materiales ----------
const matCache = new Map();

// Recolorea una textura de pelo conservando el sombreado y la transparencia.
function recolor(tex, hex) {
  const img = tex.image, w = img.width, h = img.height;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, w, h), a = d.data;
  let sum = 0, n = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 100) { sum += a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11; n++; }
  const avg = sum / (n || 1) || 1, col = new THREE.Color(hex);
  // El color objetivo va en sRGB; se escala por la luminancia relativa de cada píxel.
  const tr = col.r * 255, tg = col.g * 255, tb = col.b * 255;
  for (let i = 0; i < a.length; i += 4) {
    const l = 0.55 + 0.45 * Math.min(2.2, (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) / avg); // sombreado suave, sin quemar brillos
    a[i] = Math.min(255, tr * l); a[i + 1] = Math.min(255, tg * l); a[i + 2] = Math.min(255, tb * l);
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = tex.flipY;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function materialFor(id, src, kind, look) {
  const key = `${id}|${src.name}|${kind === 'hair' || kind === 'brow' ? look.hairColor ?? '' : ''}|${kind === 'skin' ? `${look.skin ?? ''}/${look.skinTint ?? ''}` : ''}`;
  if (matCache.has(key)) return matCache.get(key);
  let m;
  if (kind === 'skin') {
    // Piel: algo de subsuperficie (sheen rojizo) y poros finos.
    const pores = tiled(skinTexture(), 40, 40);
    const tint = new THREE.Color(1, 1, 1).lerp(new THREE.Color(look.skin ?? 0xc8a088).multiplyScalar(1.6), look.skinTint ?? 0.18);
    m = new THREE.MeshPhysicalMaterial({
      map: src.map, color: tint, roughness: 0.52, metalness: 0, bumpMap: pores, bumpScale: 0.12,
      sheen: 0.25, sheenColor: 0xff9078, sheenRoughness: 0.45, specularIntensity: 0.45,
    });
  } else if (kind === 'eyes') {
    m = new THREE.MeshPhysicalMaterial({ map: src.map, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
  } else {
    // Pelo, cejas y pestañas: tarjetas con transparencia recortada (sin problemas de orden).
    const map = look.hairColor != null && src.map?.image ? recolor(src.map, look.hairColor) : src.map;
    m = new THREE.MeshStandardMaterial({ map, roughness: kind === 'hair' ? 0.55 : 0.8, metalness: 0, alphaTest: kind === 'hair' ? 0.4 : 0.3, side: THREE.DoubleSide });
  }
  m.name = src.name;
  matCache.set(key, m);
  return m;
}

// ---------- Barba: capas (shells) sobre la piel de la cara ----------
let _beardTex = null;
function beardTexture() {
  if (_beardTex) return _beardTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.lineCap = 'round';
  g.fillStyle = 'rgba(90,90,90,1)'; // fondo medio: el mipmap no se queda en nada
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, v = 150 + Math.random() * 105 | 0;
    g.strokeStyle = `rgba(${v},${v},${v},1)`;
    g.lineWidth = 1 + Math.random() * 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 3, y + 3 + Math.random() * 5);
    g.stroke();
  }
  _beardTex = new THREE.CanvasTexture(c);
  _beardTex.wrapS = _beardTex.wrapT = THREE.RepeatWrapping;
  _beardTex.colorSpace = THREE.SRGBColorSpace;
  return _beardTex;
}

function makeBeard(body, eyes, style, color) {
  const g = body.geometry, P = g.attributes.position, N = g.attributes.normal;
  eyes.geometry.computeBoundingBox();
  const eb = eyes.geometry.boundingBox, ey = (eb.min.y + eb.max.y) / 2, ez = eb.max.z;
  const full = style === 'full';
  const inBeard = (i) => {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), ax = Math.abs(x), dy = ey - y;
    if (z < ez - (full ? 0.12 : 0.1) || ax > 0.085) return false;
    if (dy < 0.045 || dy > (full ? 0.18 : 0.155)) return false;
    if (full && z < ez - 0.085 && dy > 0.145) return false;               // sin barba en el cuello
    if (dy < 0.062 && ax < 0.024) return false;                         // nariz
    if (dy < 0.075 && ax > 0.052) return false;                          // pómulos
    if (ax < 0.024 && dy > 0.069 && dy < 0.09) return false;             // labios
    if (!full && z < ez - 0.07 && dy > 0.13) return false;               // barba corta: sin cuello
    return true;
  };
  const idx = g.index.array, keep = [];
  for (let t = 0; t < idx.length; t += 3) if (inBeard(idx[t]) && inBeard(idx[t + 1]) && inBeard(idx[t + 2])) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  if (!keep.length) return [];
  const used = [...new Set(keep)], remap = new Map(used.map((v, i) => [v, i]));
  // Densidad: 0 en el contorno, 1 a unos pasos dentro (la barba se difumina, sin borde duro).
  const nv = used.length, ecount = new Map(), nb = Array.from({ length: nv }, () => []);
  for (let t = 0; t < keep.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = remap.get(keep[t + e]), b = remap.get(keep[t + (e + 1) % 3]), key = a < b ? a * nv + b : b * nv + a;
    ecount.set(key, (ecount.get(key) ?? 0) + 1);
  }
  const hop = new Float32Array(nv).fill(99), queue = [];
  for (const [key, c] of ecount) {
    const a = Math.floor(key / nv), b = key % nv;
    nb[a].push(b); nb[b].push(a);
    if (c === 1) for (const v of [a, b]) if (hop[v]) { hop[v] = 0; queue.push(v); }
  }
  for (let q = 0; q < queue.length; q++) for (const j of nb[queue[q]]) if (hop[j] > hop[queue[q]] + 1) { hop[j] = hop[queue[q]] + 1; queue.push(j); }
  const out = [];
  const layers = full ? 6 : 4;
  for (let k = 0; k < layers; k++) {
    const geo = new THREE.BufferGeometry();
    const off = 0.0012 + k * (full ? 0.0024 : 0.0013);
    const pos = new Float32Array(used.length * 3);
    used.forEach((v, i) => {
      pos[i * 3] = P.getX(v) + N.getX(v) * off;
      pos[i * 3 + 1] = P.getY(v) + N.getY(v) * off - (full ? k * 0.0012 : 0);
      pos[i * 3 + 2] = P.getZ(v) + N.getZ(v) * off;
    });
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    for (const a of ['normal', 'uv', 'skinIndex', 'skinWeight']) {
      const src = g.attributes[a], arr = new src.array.constructor(used.length * src.itemSize);
      used.forEach((v, i) => { for (let c = 0; c < src.itemSize; c++) arr[i * src.itemSize + c] = src.array[v * src.itemSize + c]; });
      geo.setAttribute(a, new THREE.BufferAttribute(arr, src.itemSize, src.normalized));
    }
    geo.setIndex(keep.map((v) => remap.get(v)));
    const col = new Float32Array(nv * 4);
    for (let i = 0; i < nv; i++) {
      const d = Math.min(1, hop[i] / 4);
      const sh = 0.85 + 0.15 * (k / layers); // las puntas, algo más claras
      col.set([sh, sh, sh, d * d * (3 - 2 * d) * (1 - k * 0.06)], i * 4);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    const tex = tiled(beardTexture(), 34, 34);
    // Color liso (sin moteado); la textura solo recorta. Capa 0: sombra de barba
    // casi continua; las demás, mechones cada vez más ralos.
    const mat = new THREE.MeshStandardMaterial({ color, vertexColors: true, alphaMap: tex, alphaTest: k === 0 ? 0.3 : 0.5 + k * (0.35 / layers), roughness: 0.9, side: THREE.DoubleSide });
    const m = new THREE.SkinnedMesh(geo, mat);
    m.bind(body.skeleton, body.bindMatrix);
    m.frustumCulled = false;
    m.castShadow = k === 0;
    out.push(m);
  }
  return out;
}

// ---------- Pilos: gorro cónico de fieltro de los marineros (Odiseo) ----------
let _felt = null;
function feltTexture() {
  if (_felt) return _felt;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#8a7350';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = Math.random() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v * 0.9 | 0},${v * 0.7 | 0},${Math.random() * 0.08})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 2);
  }
  // Manchas de sal y sol de veinte años de viaje.
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, r = 10 + Math.random() * 30;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${Math.random() < 0.5 ? '40,30,15' : '220,205,170'},0.12)`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  _felt = new THREE.CanvasTexture(c);
  _felt.colorSpace = THREE.SRGBColorSpace;
  _felt.wrapS = _felt.wrapT = THREE.RepeatWrapping;
  return _felt;
}

function pilos() {
  const tex = feltTexture();
  const mat = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 1.5, roughness: 0.95, side: THREE.DoubleSide });
  // Perfil de huevo apuntado: abombado sobre el cráneo, punta roma algo caída.
  const prof = [[0.118, -0.012], [0.122, 0.012], [0.121, 0.045], [0.114, 0.08], [0.1, 0.115], [0.08, 0.15], [0.058, 0.182], [0.036, 0.208], [0.018, 0.226], [0.006, 0.234], [0, 0.236]];
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 32);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), t = Math.max(0, (y - 0.12) / 0.12);
    p.setZ(i, p.getZ(i) - t * t * 0.025);           // la punta cae hacia atrás
    p.setX(i, p.getX(i) * 1.0); p.setZ(i, p.getZ(i) * (y < 0.06 ? 1.06 : 1)); // cráneo algo más largo que ancho
  }
  geo.computeVertexNormals();
  const hat = new THREE.Group();
  const cap = new THREE.Mesh(geo, mat);
  // Borde vuelto (el fieltro enrollado).
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.009, 8, 40), mat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.008;
  rim.scale.set(1, 1.06, 1);
  for (const m of [cap, rim]) { m.castShadow = true; m.receiveShadow = true; hat.add(m); }
  return hat;
}

// ---------- Conversión de un rig procedural en humano realista ----------
const LIMB_PIVOT = { thigh: 'leg', calf: 'knee', foot: 'foot', ball: 'foot', upperarm: 'arm', lowerarm: 'elbow', hand: 'hand' };
const FINGERS = /^(index|middle|ring|pinky|thumb)_0(\d)_/;

export function realify(rig, id, look) {
  const gltf = cache.get(id);
  if (!gltf) return rig;
  const model = SkeletonUtils.clone(gltf.scene);
  const skinMat = rig.armL.children[0].material;

  // 1. Ocultar el cuerpo procedural (piel, cara, pelo, manos, pies); la ropa queda.
  // look.keepHead (cíclope, minotauro): cuerpo real con la cabeza esculpida del monstruo.
  const inHead = (o) => { for (; o; o = o.parent) if (o === rig.head) return true; return false; };
  rig.root.traverse((o) => { if (o.isMesh && o.material === skinMat && !(look.keepHead && inHead(o))) o.visible = false; });
  const keepHead = new Set([...rig.parts.helm, ...rig.parts.crest]);
  if (!look.keepHead) for (const c of [...rig.head.children]) if (!keepHead.has(c)) c.visible = false;
  // Brazaletes de cuero: hechos para el antebrazo procedural, flotarían.
  for (const e of [rig.elbowL, rig.elbowR]) for (const c of e.children) if (c.isMesh && c.material !== skinMat && c !== rig.shieldArm) c.visible = false;
  for (const k of [rig.kneeL, rig.kneeR]) for (const c of k.children) {
    let skin = false;
    c.traverse((o) => { if (o.material === skinMat) skin = true; });
    if (skin && c.isGroup) c.visible = false;
  }

  // 2. Materiales y piezas del modelo.
  let body = null, eyes = null;
  const hair = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false; // las cajas de una malla con huesos no siguen la pose
    // Por el nombre del material: Human.body, Human.low-poly (ojos), Human.eyebrowNNN…
    const n = (o.material.name || o.name).toLowerCase();
    const kind = n.endsWith('.body') ? 'skin' : n.includes('low-poly') || n.includes('high-poly') ? 'eyes' : n.includes('brow') || n.includes('lash') ? 'brow' : 'hair';
    o.material = materialFor(id, o.material, kind, look);
    if (kind === 'skin') body = o;
    if (kind === 'eyes') eyes = o;
    if (kind === 'hair') hair.push(o);
    if (kind === 'eyes') o.castShadow = false;
  });

  // 3. Esqueleto en reposo (raíz del rig en el origen, pies en y = -footY).
  model.position.y = -rig.footY;
  rig.root.add(model);
  rig.root.updateMatrixWorld(true);
  const B = {};
  model.traverse((o) => { if (o.isBone) B[o.name] = o; });
  const pos = (n) => B[n].getWorldPosition(new THREE.Vector3());
  const P0 = {};
  for (const n in B) P0[n] = pos(n);
  // Lado de cada hueso: el pivote "L" del rig procedural está en x negativa.
  const sideOf = (n) => (P0[n].x < 0 ? 'L' : 'R');

  // Brazos: del A-pose de MakeHuman a colgando junto al cuerpo.
  const adj = {};
  for (const s of ['l', 'r']) {
    const ua = P0['upperarm_' + s], la = P0['lowerarm_' + s];
    const dir = la.clone().sub(ua).normalize();
    const down = new THREE.Vector3(Math.sign(ua.x) * 0.1, -1, 0.02).normalize();
    adj[s] = new THREE.Quaternion().setFromUnitVectors(dir, down);
  }

  // 4. Recolocar los pivotes en las articulaciones reales.
  const pelvis = P0.pelvis;
  rig.hips.position.copy(pelvis);
  rig.baseHipY = pelvis.y;
  rig.torso.position.set(0, 0, 0);
  const neckRel = P0.neck_01.clone().sub(pelvis);
  rig.neck.position.copy(neckRel);
  // La cabeza del rig procedural tiene el origen en el centro del cráneo (ahí
  // van casco, diademas, coronas…): se coloca igual sobre la cabeza real.
  let skull = P0.head.clone().add(new THREE.Vector3(0, 0.09, 0.02)), headScale = 1;
  if (eyes && body) {
    eyes.geometry.computeBoundingBox();
    const eb = eyes.geometry.boundingBox, ey = (eb.min.y + eb.max.y) / 2, ez = eb.max.z;
    skull = new THREE.Vector3(0, ey + 0.012 - rig.footY, ez - 0.085);
    // Ancho real del cráneo a la altura de los ojos (para encajar el casco).
    const p = body.geometry.attributes.position;
    let wmax = 0;
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - ey - 0.02) < 0.01 && p.getZ(i) > ez - 0.2) wmax = Math.max(wmax, Math.abs(p.getX(i)));
    if (wmax > 0.04) headScale = THREE.MathUtils.clamp((wmax + 0.012) / 0.104, 0.7, 1.1);
  }
  rig.head.position.copy(skull.sub(P0.neck_01));
  if (!look.keepHead) for (const c of keepHead) c.scale.multiplyScalar(headScale), c.position.multiplyScalar(headScale);
  // La cabeza real (con ojos, cejas y pelo) se encoge dentro de la del monstruo.
  if (look.keepHead) { B.head.scale.setScalar(0.001); eyes = null; }
  rig.headScale = headScale;
  for (const s of ['l', 'r']) {
    const S = sideOf('thigh_' + s);
    rig['leg' + S].position.copy(P0['thigh_' + s].clone().sub(pelvis));
    rig['knee' + S].position.copy(P0['calf_' + s].clone().sub(P0['thigh_' + s]));
    // Tobillo: pivote propio para que el pie se apoye plano y despegue de punta.
    const foot = new THREE.Group();
    foot.position.copy(P0['foot_' + s].clone().sub(P0['calf_' + s]));
    rig['knee' + S].add(foot);
    rig['foot' + S] = foot;
    const A = sideOf('upperarm_' + s);
    rig['arm' + A].position.copy(P0['upperarm_' + s].clone().sub(pelvis));
    rig['elbow' + A].position.copy(P0['lowerarm_' + s].clone().sub(P0['upperarm_' + s]).applyQuaternion(adj[s]));
    const palm = P0['middle_01_' + s].clone().sub(P0['hand_' + s]).multiplyScalar(0.75);
    rig['hand' + A].position.copy(P0['hand_' + s].clone().sub(P0['lowerarm_' + s]).add(palm).applyQuaternion(adj[s]));
  }

  // 5. Ajustar la ropa procedural (pensada para otro torso) al cuerpo real.
  const R = rig.torsoR, ua = Math.abs(P0.upperarm_l.x);
  const sY = neckRel.y / 0.72;
  // Medidas del torso real a la altura del pecho (en la malla, pies en y = 0).
  let sX = THREE.MathUtils.clamp((ua - 0.035) / (R * 1.12), 0.7, 1.2), sZ = sX, cz = 0;
  if (body) {
    const p = body.geometry.attributes.position, y0 = pelvis.y + rig.footY + neckRel.y * 0.62;
    let w = 0, zmin = 1, zmax = -1;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getY(i) - y0) > 0.025 || Math.abs(p.getX(i)) > 0.2) continue;
      w = Math.max(w, Math.abs(p.getX(i)));
      zmin = Math.min(zmin, p.getZ(i)); zmax = Math.max(zmax, p.getZ(i));
    }
    if (w > 0.08) {
      sX = (w * 1.07) / (R * 1.17);
      sZ = ((zmax - zmin) / 2 * 1.12) / (R * 0.78);
      cz = (zmax + zmin) / 2 - pelvis.z;
    }
  }
  for (const c of rig.torso.children) {
    if (c === rig.armL || c === rig.armR || c === rig.neck) continue;
    if (c.position.y > 0) c.position.y *= sY;
    c.position.x *= sX;
    c.position.z *= sX;
  }
  rig.torsoScaleY = sY;
  // La ropa procedural del torso se sustituye por prendas hechas sobre la piel.
  for (const m of [...rig.parts.chest, ...rig.parts.shoulders]) m.visible = false;
  if (rig.skirt) rig.skirt.visible = false;
  for (const c of rig.torso.children) if (c.userData.pteryx || c.userData.belt) c.visible = false;

  // 6. Mapa hueso → pivote y orientación de reposo corregida.
  const bones = [], pivots = [], pre = [], parentIdx = [], local = [];
  const index = new Map();
  const walk = (b) => {
    const n = b.name;
    let piv = rig.hips;
    let a = null, curl = 0, k = 0;
    if (/^spine|^clavicle/.test(n)) piv = rig.torso;
    else if (n === 'neck_01') piv = rig.neck;
    else if (n === 'head') piv = rig.head;
    else {
      const base = n.replace(/_[lr]$/, ''), s = n.slice(-1);
      const fm = n.match(FINGERS);
      if (LIMB_PIVOT[base]) piv = rig[LIMB_PIVOT[base] + sideOf(n)];
      else if (fm) { piv = rig['hand' + sideOf(n)]; k = +fm[2]; curl = fm[1] === 'thumb' ? 0.25 : 0.55; }
      if (/^(upperarm|lowerarm|hand)_|^(index|middle|ring|pinky|thumb)_/.test(n)) a = adj[s];
    }
    const w0 = b.getWorldQuaternion(new THREE.Quaternion());
    const q = a ? a.clone().multiply(w0) : w0;
    // Dedos: no siguen a un pivote; se doblan sobre su propio eje respecto al padre.
    local.push(k ? b.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), curl * (k === 1 ? 0.7 : 1))) : null);
    index.set(b, bones.length);
    parentIdx.push(index.has(b.parent) ? index.get(b.parent) : -1);
    bones.push(b);
    pivots.push(piv);
    pre.push(q);
    for (const c of b.children) if (c.isBone) walk(c);
  };
  walk(B.Root ?? B.pelvis);

  // 7. El modelo cuelga de las caderas (rodar, morir y botar al andar lo mueven entero).
  rig.hips.attach(model);

  // 8. Barba, gorro (Odiseo) y pelo bajo el casco.
  if (body && eyes && look.beard && look.beard !== 'none' && !look.female) {
    const col = new THREE.Color(look.hairColor ?? 0x24160e);
    for (const m of makeBeard(body, eyes, look.beard, col)) body.parent.add(m);
  }
  if (body) {
    const I = analyseBody(body);
    const M = (n) => P0[n].clone().setY(P0[n].y + rig.footY);
    const D = dress(I, M, look);
    const add = (m) => { if (m) body.parent.add(m); return m; };
    add(D.tunic); add(D.cuirass); add(D.skirt); add(D.pteruges); add(D.belt);
    D.sandals.forEach(add);
    rig.parts.chest = D.cuirass ? [D.cuirass] : [];
    rig.parts.shoulders = [];
    rig.parts.tunic = D.tunic ? [D.tunic] : [];
    rig.parts.pteruges = [D.pteruges];
    rig.skirt = D.skirt;
    rig.tunicMat = D.tunicMat;
  }
  rig.parts.hair = [...hair];
  if (look.hair === 'pilos') {
    const hat = pilos();
    hat.position.set(0, 0.012, -0.012);
    hat.rotation.x = -0.12;
    hat.scale.setScalar(headScale);
    rig.head.add(hat);
    rig.parts.hair = [hat]; // el pelo de debajo no se ve (ni al quitarse el casco)
    for (const h of hair) h.visible = false;
  }

  rig.real = id;
  rig.lids = null;
  const meshes = [];
  model.traverse((o) => { if (o.isMesh) { o.userData.castShadow0 = o.castShadow; meshes.push(o); } });
  const st = { root: rig.root, model, meshes, shadow: true, bones, pivots, pre, parentIdx, local, targets: bones.map(() => new THREE.Quaternion()), idle: 0 };
  rig.realState = st;
  live.add(st);
  syncRig(st);
  return rig;
}
