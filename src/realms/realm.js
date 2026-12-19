// Mundos del juego: Grecia → Roma → el Norte. Cada uno es una isla generada con
// su propia forma, clima, trece dioses, armas y materiales. Al salvar a los
// trece se abre un portal al siguiente; tras el Norte, el final.
//
// Solo datos (sin imports del motor): lo leen config, regiones, objetos…
// Se cambia de mundo recargando la página (cada isla se genera al arrancar).
import { ROMAN } from './roman.js';
import { NORSE } from './norse.js';

export const REALM_ORDER = ['greek', 'roman', 'norse'];
const KEY = 'mythos.realm';

function pick() {
  try {
    const q = new URLSearchParams(location.search).get('realm');
    if (q && REALM_ORDER.includes(q)) return q;
    const s = localStorage.getItem(KEY);
    if (s && REALM_ORDER.includes(s)) return s;
  } catch { /* sin almacenamiento */ }
  return 'greek';
}

export const REALM_ID = pick();
export const IS_GREEK = REALM_ID === 'greek';

const GREEK = {
  id: 'greek', name: 'Grecia', title: 'ΜΥΘΟΣ', adj: 'griego',
  world: { offset: 0, rotate: 0, mirror: false, snowLine: 120, fjords: 0 },
  portal: {
    who: 'Zeus', epithet: 'Padre de dioses y hombres', title: 'La puerta de Occidente',
    text: 'Los trece estamos libres. Pero la mirada de Euríale cruzó el mar: al oeste, en el Lacio, unos que se hacen llamar como nosotros con otros nombres también son piedra. Júpiter, dicen que se llama el que se parece a mí. Abro una puerta. Crúzala.',
    dest: 'Roma', sub: 'El Lacio, donde todos los caminos acaban',
  },
};

export const REALMS = { greek: GREEK, roman: ROMAN, norse: NORSE };
export const REALM = REALMS[REALM_ID];
export const NEXT_REALM = REALM_ORDER[REALM_ORDER.indexOf(REALM_ID) + 1] ?? null;

// Viaja a otro mundo: se guarda y se recarga (empiezas de cero en la isla nueva).
export function travelTo(id) {
  try {
    localStorage.setItem(KEY, id);
    const u = new URL(location.href);
    u.searchParams.delete('realm');
    location.replace(u.toString());
  } catch { location.reload(); }
}

// Transforma un punto del diseño griego a la isla de este mundo (espejo/giro).
export function realmXZ(x, z) {
  const w = REALM.world;
  if (w.mirror) x = -x;
  if (w.rotate) {
    const c = Math.cos(w.rotate), s = Math.sin(w.rotate);
    [x, z] = [x * c - z * s, x * s + z * c];
  }
  return [x, z];
}
