import * as THREE from 'three';

// Reescribe las UV de una geometría proyectando en el plano dominante de cada
// normal (triplanar "barato"). Así la textura tiene escala real en metros y
// continúa entre bloques vecinos. `scale` = metros que ocupa una repetición.
export function worldUV(geometry, scale = 2, offset = { x: 0, y: 0, z: 0 }) {
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + offset.x, y = pos.getY(i) + offset.y, z = pos.getZ(i) + (offset.z ?? 0);
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    if (ax >= ay && ax >= az) uv.setXY(i, z / scale, y / scale);
    else if (ay >= az) uv.setXY(i, x / scale, z / scale);
    else uv.setXY(i, x / scale, y / scale);
  }
  uv.needsUpdate = true;
  return geometry;
}

export function shadowed(obj, cast = true, receive = true) {
  obj.traverse((o) => {
    if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; }
  });
  return obj;
}

// Desplaza los vértices de una esfera con ruido: rocas y follaje orgánico.
export function lumpy(geometry, amount, rand) {
  const p = geometry.attributes.position;
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, 1 + (rand() - 0.5) * amount);
    const k = seen.get(key);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  geometry.computeVertexNormals();
  return geometry;
}
