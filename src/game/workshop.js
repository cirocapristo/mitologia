import { ITEMS } from './items.js';
import { REALM, IS_GREEK } from '../realms/realm.js';

// Taller: recetas con forma en una cuadrícula de 3×3, como una mesa de trabajo.
// La forma vale en cualquier sitio de la cuadrícula (se recorta a su caja) y
// también reflejada. «.» = casilla vacía. Letras → material (en key).
export const SHAPED = [
  { out: 'palo', n: 4, key: { M: 'madera' }, rows: ['M', 'M'], hint: 'Dos troncos, uno encima de otro.' },
  { out: 'cuerda', n: 1, key: { F: 'fibra' }, rows: ['FFF'], hint: 'Tres fibras en fila.' },
  { out: 'teja', n: 4, key: { A: 'arcilla' }, rows: ['AA', 'AA'], hint: 'Un cuadrado de arcilla.' },
  { out: 'pico_piedra', key: { P: 'pedernal', S: 'palo' }, rows: ['PPP', '.S.', '.S.'], hint: 'Como un pico: la cabeza arriba, el mango abajo.' },
  { out: 'pico_bronce', key: { B: 'bronce', S: 'palo' }, rows: ['BBB', '.S.', '.S.'] },
  { out: 'pala_piedra', key: { P: 'pedernal', S: 'palo' }, rows: ['P', 'S', 'S'], hint: 'La hoja arriba y dos palos en columna.' },
  { out: 'pala_bronce', key: { B: 'bronce', S: 'palo' }, rows: ['B', 'S', 'S'] },
  { out: 'hacha_piedra', key: { P: 'pedernal', S: 'palo' }, rows: ['PP', 'PS', '.S'], hint: 'La cabeza en esquina y el mango.' },
  { out: 'hacha_bronce', key: { B: 'bronce', S: 'palo' }, rows: ['BB', 'BS', '.S'] },
  { out: 'clava', key: { M: 'madera', C: 'cuerda' }, rows: ['M', 'M', 'C'], hint: 'Dos troncos y la cuerda para la empuñadura.' },
  { out: 'bronce', n: 2, key: { C: 'cobre', E: 'estano' }, rows: ['CCC', '.E.'], hint: 'Tres de cobre y uno de estaño debajo: la aleación del bronce.' },
  { out: 'lanza', key: { B: 'bronce', S: 'palo' }, rows: ['..B', '.S.', 'S..'], hint: 'En diagonal: la punta arriba.' },
  { out: 'daga_obsidiana', key: { O: 'obsidiana', S: 'palo' }, rows: ['O', 'S'], hint: 'Una lasca de obsidiana sobre un palo.' },
  { out: 'espada', key: { B: 'bronce', S: 'palo' }, rows: ['B', 'B', 'S'], hint: 'Dos de bronce y la empuñadura.' },
  { out: 'labrys', key: { B: 'bronce', S: 'palo' }, rows: ['B.B', 'BSB', '.S.'], hint: 'Dos hojas de bronce a los lados del mango.' },
  { out: 'arco', key: { S: 'palo', C: 'cuerda' }, rows: ['.SC', 'S.C', '.SC'], hint: 'Palos en arco a un lado, la cuerda al otro.' },
  { out: 'escudo', key: { M: 'madera', B: 'bronce' }, rows: ['MMM', 'MBM', '.M.'], hint: 'Tablas de madera y el umbo de bronce en el centro.' },
  { out: 'xiphos_forjado', key: { O: 'obsidiana', B: 'bronce', S: 'palo' }, rows: ['O', 'B', 'S'], hint: 'Filo de obsidiana sobre bronce: tu espada, mejorada para siempre.' },
  { out: 'arco_compuesto', key: { S: 'palo', C: 'cuerda', R: 'resina' }, rows: ['.SC', 'SRC', '.SC'], hint: 'Palos en arco a un lado, la cuerda tensa al otro.' },
  { out: 'flecha_obsidiana', n: 6, key: { O: 'obsidiana', S: 'palo', F: 'fibra' }, rows: ['O', 'S', 'F'], hint: 'Punta, asta y plumas (fibra), de arriba abajo.' },
  { out: 'flecha_ignea', n: 5, key: { R: 'resina', S: 'palo', F: 'fibra' }, rows: ['R', 'S', 'F'] },
  { out: 'flecha_hidra', n: 5, key: { P: 'pedernal', H: 'hiedra', S: 'palo' }, rows: ['P', 'H', 'S'] },
];

// Otros mundos: fuera las armas griegas, dentro las de Roma o las del Norte.
if (!IS_GREEK) {
  for (let i = SHAPED.length - 1; i >= 0; i--) if (REALM.dropRecipes.includes(SHAPED[i].out)) SHAPED.splice(i, 1);
  SHAPED.push(...REALM.recipes);
}

const W = 3;

// Recorta la cuadrícula (array de 9: id o null) a la caja de lo ocupado.
function trim(grid) {
  let x0 = W, y0 = W, x1 = -1, y1 = -1;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (grid[y * W + x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const out = [];
  for (let y = y0; y <= y1; y++) { const row = []; for (let x = x0; x <= x1; x++) row.push(grid[y * W + x]); out.push(row); }
  return out;
}

function shapeOf(r) {
  return r.rows.map((row) => [...row].map((ch) => (ch === '.' ? null : r.key[ch])));
}

const same = (a, b) => a.length === b.length && a.every((row, y) => row.length === b[y].length && row.every((v, x) => v === b[y][x]));

// ¿Qué sale con esta cuadrícula? Devuelve la receta o null.
export function matchGrid(grid) {
  const g = trim(grid);
  if (!g) return null;
  const mirror = g.map((row) => [...row].reverse());
  for (const r of SHAPED) {
    const s = shapeOf(r);
    if (same(s, g) || same(s, mirror)) return r;
  }
  return null;
}

// Para el libro de recetas: la forma colocada en la cuadrícula de 3×3 (centrada).
export function recipeGrid(r) {
  const s = shapeOf(r), grid = Array(9).fill(null);
  const oy = Math.floor((W - s.length) / 2), ox = Math.floor((W - s[0].length) / 2);
  s.forEach((row, y) => row.forEach((v, x) => { grid[(y + oy) * W + x + ox] = v; }));
  return grid;
}

export function recipeNeeds(r) {
  const need = {};
  for (const row of r.rows) for (const ch of row) if (ch !== '.') need[r.key[ch]] = (need[r.key[ch]] ?? 0) + 1;
  return need;
}

export { ITEMS };
