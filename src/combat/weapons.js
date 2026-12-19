// Arsenal del héroe. Cada golpe del combo: duración, daño, empuje, animación,
// aturdimiento y si rompe la guardia (los espartos no pueden bloquearlo).
export const WEAPONS = {
  sword: {
    slot: 1, name: 'Xiphos', label: 'Espada', icon: '†', range: 2.5, arc: 120, moveSpeed: 1.2, needs: ['espada'],
    combo: [
      { dur: 0.4, dmg: 12, kb: 6, variant: 0 },
      { dur: 0.4, dmg: 12, kb: 6, variant: 1 },
      { dur: 0.62, dmg: 24, kb: 11, variant: 2, stun: 0.5 },
    ],
  },
  axe: {
    slot: 2, name: 'Labrys', label: 'Hacha doble', icon: 'ᛉ', range: 2.9, arc: 200, moveSpeed: 0.6, needs: ['labrys'],
    combo: [
      { dur: 0.8, dmg: 30, kb: 12, variant: 3, guardBreak: true, stun: 0.6 },
      { dur: 0.95, dmg: 45, kb: 16, variant: 2, guardBreak: true, stun: 1.0 },
    ],
  },
  bow: { slot: 3, name: 'Toxon', label: 'Arco', icon: '⟫', needs: ['arco'] },
  shield: {
    slot: 4, name: 'Aspis', label: 'Escudo', icon: '◉', range: 2.2, arc: 110, moveSpeed: 1.5, needs: ['escudo'],
    combo: [{ dur: 0.45, dmg: 6, kb: 20, variant: 4, stun: 1.4, guardBreak: true }],
  },
  // Sin arma: a puñetazos. Poco daño, pero también rompen rocas y talan (despacio).
  fist: {
    slot: 0, name: 'Pygmē', label: 'Puños', icon: '✊', range: 1.7, arc: 90, moveSpeed: 1.3,
    combo: [
      { dur: 0.3, dmg: 4, kb: 3, variant: 0 },
      { dur: 0.3, dmg: 4, kb: 3, variant: 1 },
      { dur: 0.45, dmg: 8, kb: 6, variant: 2, stun: 0.2 },
    ],
  },
  // Fabricadas: solo aparecen cuando las tienes.
  pick: {
    slot: 5, name: 'Skapane', label: 'Pico', icon: '⛏', range: 2.4, arc: 80, moveSpeed: 0.9, needs: ['pico_piedra', 'pico_bronce'],
    combo: [{ dur: 0.62, dmg: 9, kb: 4, variant: 3 }],
  },
  shovel: {
    slot: 5, name: 'Ame', label: 'Pala', icon: '⚒', range: 2.2, arc: 70, moveSpeed: 0.9, needs: ['pala_piedra', 'pala_bronce'],
    combo: [{ dur: 0.6, dmg: 7, kb: 5, variant: 3 }],
  },
  hatchet: {
    slot: 5, name: 'Pelekys', label: 'Hacha', icon: '🪓', range: 2.4, arc: 110, moveSpeed: 1.0, needs: ['hacha_piedra', 'hacha_bronce'],
    combo: [{ dur: 0.5, dmg: 14, kb: 6, variant: 3 }, { dur: 0.55, dmg: 16, kb: 8, variant: 2 }],
  },
  spear: {
    slot: 6, name: 'Dory', label: 'Lanza', icon: '↗', range: 3.4, arc: 55, moveSpeed: 1.1, needs: ['lanza'],
    combo: [
      { dur: 0.42, dmg: 16, kb: 7, variant: 0 },
      { dur: 0.42, dmg: 16, kb: 7, variant: 1 },
      { dur: 0.65, dmg: 30, kb: 14, variant: 2, stun: 0.6, guardBreak: true },
    ],
  },
  dagger: {
    slot: 6, name: 'Encheiridion', label: 'Daga', icon: '†', range: 2.0, arc: 100, moveSpeed: 1.35, needs: ['daga_obsidiana'],
    combo: [
      { dur: 0.26, dmg: 11, kb: 3, variant: 0 },
      { dur: 0.26, dmg: 11, kb: 3, variant: 1 },
      { dur: 0.3, dmg: 13, kb: 4, variant: 0 },
      { dur: 0.42, dmg: 20, kb: 8, variant: 2, stun: 0.3 },
    ],
  },
  club: {
    slot: 6, name: 'Ropalon', label: 'Clava', icon: '❙', range: 2.7, arc: 160, moveSpeed: 0.75, needs: ['clava'],
    combo: [
      { dur: 0.72, dmg: 26, kb: 18, variant: 3, guardBreak: true, stun: 0.8 },
      { dur: 0.88, dmg: 38, kb: 24, variant: 2, guardBreak: true, stun: 1.2 },
    ],
  },
};
export const WEAPON_ORDER = ['fist', 'sword', 'axe', 'bow', 'shield', 'pick', 'hatchet', 'shovel', 'club', 'spear', 'dagger'];

// Durabilidad (golpes que conectan, flechas disparadas, golpes parados con el
// escudo). Al llegar a 0 el arma se rompe y hay que volver a fabricarla.
export const DURABILITY = {
  espada: 260, labrys: 220, arco: 200, escudo: 80,
  pico_piedra: 90, pico_bronce: 240, pala_piedra: 90, pala_bronce: 240, hacha_piedra: 90, hacha_bronce: 240,
  clava: 150, lanza: 110, daga_obsidiana: 130,
};
// Teclas 5 y 6: cada pulsación pasa a la siguiente que tengas de su grupo.
export const WEAPON_GROUPS = { 5: ['pick', 'hatchet', 'shovel'], 6: ['club', 'spear', 'dagger'] };

// Otros mundos: mismas teclas y golpes, otras armas (nombre y objeto que piden).
import { REALM, IS_GREEK } from '../realms/realm.js';
if (!IS_GREEK) {
  for (const [id, w] of Object.entries(REALM.weapons ?? {})) Object.assign(WEAPONS[id], w);
  Object.assign(DURABILITY, REALM.durability);
}
