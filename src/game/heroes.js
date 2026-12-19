// Héroes elegibles al empezar. Cada uno: aspecto (look) para humanoid('hero', look),
// una pequeña ventaja (mods) y un guiño mitológico en la descripción.
const H = { black: 0x141010, dark: 0x24160e, auburn: 0x5a2a14, red: 0x7a3216, blond: 0xb08a4a, fair: 0xd0b070 };

export const HEROES = [
  {
    id: 'teseo', name: 'Teseo', epithet: 'Rey de Atenas',
    text: 'Salió del Laberinto siguiendo un ovillo. Por el camino a Atenas limpió el istmo de bandidos: Sinis, Escirón, Procusto…',
    perkText: '+20% de daño contra el Minotauro y otros jefes',
    look: { model: 'teseo', skin: 0xa8765a, cloth: 0x7a2318, cape: 0x5a1410, hair: 'curls', hairColor: H.dark, beard: 'short' },
    mods: { boss: 1.2 },
  },
  {
    id: 'atalanta', name: 'Atalanta', epithet: 'La de pies veloces',
    text: 'Criada por una osa enviada por Ártemis. Primera sangre en la cacería de Calidón. Solo perdió una carrera… por tres manzanas de oro.',
    perkText: '+10% de velocidad · +15% de daño con el arco',
    look: { model: 'atalanta', skin: 0xb48462, cloth: 0x3e5a2a, cape: 0x2a3a1c, hair: 'braid', hairColor: H.blond, beard: 'none', female: true },
    mods: { speed: 1.1, bow: 1.15 },
  },
  {
    id: 'heracles', name: 'Heracles', epithet: 'Gloria de Hera',
    text: 'Doce trabajos para expiar una locura que no eligió. Estranguló dos serpientes en la cuna. Su nombre honra a quien más le odiaba.',
    perkText: '+30 de vida máxima · algo más lento',
    look: { model: 'heracles', skin: 0x9a6a4c, cloth: 0x5a3a1e, cape: 0x3a2412, hair: 'curls', hairColor: H.black, beard: 'full', build: 1.16 },
    mods: { hp: 30, speed: 0.96 },
  },
  {
    id: 'aquiles', name: 'Aquiles', epithet: 'Hijo de Tetis',
    text: 'Eligió una vida corta y gloriosa. Su madre lo sumergió en la Estigia sujetándolo por… mejor no hablemos de eso.',
    perkText: '+15% de daño cuerpo a cuerpo · −10 de vida',
    look: { model: 'aquiles', skin: 0xc09070, cloth: 0x1e3a6a, cape: 0x14284a, hair: 'long', hairColor: H.fair, beard: 'none' },
    mods: { melee: 1.15, hp: -10 },
  },
  {
    id: 'odiseo', name: 'Odiseo', epithet: 'El de muchos ardides',
    text: 'Diez años de guerra y diez de regreso. Ante el cíclope se llamó «Nadie». Lleva el pilos de los marinos.',
    perkText: 'El vigor se recupera un 25% más rápido · los enemigos te ven más tarde',
    look: { model: 'odiseo', skin: 0xa0704e, cloth: 0x2a5a5a, cape: 0x1c3a3a, hair: 'pilos', hairColor: H.red, beard: 'full' },
    mods: { stamina: 1.25, stealth: 0.8 },
  },
  {
    id: 'hipolita', name: 'Hipólita', epithet: 'Reina de las amazonas',
    text: 'Hija de Ares. Su cinturón dorado fue el noveno trabajo de Heracles; Hera se encargó de que la cosa acabara mal.',
    perkText: '+8% de daño · +5% de velocidad',
    look: { model: 'hipolita', skin: 0xa87454, cloth: 0x8a3a12, cape: 0x5a220a, hair: 'braid', hairColor: H.black, beard: 'none', female: true, belt: true },
    mods: { melee: 1.08, speed: 1.05 },
  },
  {
    id: 'perseo', name: 'Perseo', epithet: 'Matador de la Gorgona',
    text: 'Hijo de Dánae y de una lluvia de oro. Talarias de Hermes en los tobillos; nunca miró a Medusa a los ojos.',
    perkText: 'Planeas un 25% más lejos · +5% de velocidad',
    look: { model: 'perseo', skin: 0xb07c5a, cloth: 0xd8cfb8, cape: 0x8a7a5a, hair: 'short', hairColor: H.dark, beard: 'none', talaria: true },
    mods: { glide: 1.25, speed: 1.05 },
  },
  {
    id: 'jason', name: 'Jasón', epithet: 'Capitán del Argo',
    text: 'Pelias temía a un hombre con una sola sandalia. Jasón perdió una cruzando un río, llevando a una anciana que resultó ser Hera.',
    perkText: '+15 de vida · +10% de vigor máximo',
    look: { model: 'jason', skin: 0xa87858, cloth: 0x4a2a5a, cape: 0x2e1a3a, hair: 'long', hairColor: H.auburn, beard: 'short', oneSandal: true },
    mods: { hp: 15, maxStamina: 1.1 },
  },
  {
    id: 'medea', name: 'Medea', epithet: 'Nieta de Helios',
    text: 'Sacerdotisa de Hécate en la Cólquide. Durmió al dragón del vellocino y devolvió la juventud a un carnero en un caldero.',
    perkText: 'Regeneras vida poco a poco · −10% de daño cuerpo a cuerpo',
    look: { model: 'medea', skin: 0xb88a68, cloth: 0x2a1a3e, cape: 0x4a0e2a, hair: 'bun', hairColor: H.black, beard: 'none', female: true },
    mods: { regen: 0.6, melee: 0.9 },
  },
  {
    id: 'orfeo', name: 'Orfeo', epithet: 'El cantor tracio',
    text: 'Su lira amansaba fieras y piedras. Bajó al Hades por Eurídice y volvió solo, por mirar atrás un instante.',
    perkText: 'Los enemigos te ven mucho más tarde · −10 de vida',
    look: { model: 'orfeo', skin: 0xc4987a, cloth: 0xe0d8c4, cape: 0x3a6a8a, hair: 'long', hairColor: H.dark, beard: 'none', lyre: true },
    mods: { stealth: 0.6, hp: -10 },
  },
  {
    id: 'diomedes', name: 'Diomedes', epithet: 'Señor de Argos',
    text: 'Con Atenea a su lado hirió a Afrodita y al mismísimo Ares en la llanura de Troya. Y los dos se fueron llorando al Olimpo.',
    perkText: '+10% de daño · el bloqueo perfecto es más fácil',
    look: { model: 'diomedes', skin: 0x9c6c4c, cloth: 0x6a6a2a, cape: 0x3a3a14, hair: 'curls', hairColor: H.auburn, beard: 'short', build: 1.06 },
    mods: { melee: 1.1, parry: 0.08 },
  },
];

export const CLOTH_COLORS = [null, 0x7a2318, 0x1e3a6a, 0x3e5a2a, 0x4a2a5a, 0xd8cfb8, 0x1a1a1e, 0x8a6a1a];

export function heroById(id) {
  return HEROES.find((h) => h.id === id) ?? HEROES[0];
}
