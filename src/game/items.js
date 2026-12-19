// Objetos del inventario. kind: herb (hierba), loot (material de misión),
// potion (consumible), relic (objeto único).
export const ITEMS = {
  amapola: { name: 'Amapola', icon: '✿', color: '#d0302a', kind: 'herb', desc: 'La flor de Deméter. La usó para dormir su pena cuando perdió a Perséfone.' },
  mirto: { name: 'Mirto', icon: '❦', color: '#5e8a4a', kind: 'herb', desc: 'Sagrado para Afrodita. Ella se escondió tras un arbusto de mirto al salir del mar.' },
  asfodelo: { name: 'Asfódelo', icon: '❀', color: '#e8e6da', kind: 'herb', desc: 'Lo único que crece en los prados donde vagan las sombras sin gloria.' },
  laurel: { name: 'Laurel', icon: '☘', color: '#4f7a2e', kind: 'herb', desc: 'Dafne prefirió ser árbol antes que de Apolo. Él se quedó con sus hojas.' },
  moly: { name: 'Moly', icon: '⚘', color: '#f1eee6', kind: 'herb', desc: 'Raíz negra, flor blanca como la leche. Hermes se la dio a Odiseo contra Circe.' },
  hiedra: { name: 'Hiedra', icon: '❧', color: '#3d6a38', kind: 'herb', desc: 'Corona del tirso de Dioniso y de sus ménades.' },
  uvas: { name: 'Uvas', icon: '⁘', color: '#6a2a6e', kind: 'loot', desc: 'De los viñedos de Dioniso. Dulces, de momento.' },
  concha: { name: 'Concha', icon: '◒', color: '#f0d8c8', kind: 'loot', desc: 'Huele a sal. Poseidón las acepta como ofrenda.' },
  bronce: { name: 'Bronce', icon: '◆', color: '#c98a4a', kind: 'material', desc: 'Cobre y estaño fundidos juntos. En la región de Hefesto el volcán lo funde solo; en el taller lo haces tú.' },
  caparazon: { name: 'Caparazón de tortuga', icon: '⬢', color: '#8a7040', kind: 'relic', desc: 'Hermes, recién nacido, le puso cuerdas a uno y se inventó la lira.' },
  plumas_cera: { name: 'Plumas con cera', icon: '≋', color: '#e8dcc0', kind: 'relic', desc: 'Lo que quedó de las alas de Ícaro. La cera aún huele a sol.' },
  elpis: { name: 'Elpis', icon: '✧', color: '#a0e0ff', kind: 'relic', desc: 'La esperanza: lo único que quedó en el fondo de la tinaja de Pandora.' },
  espada: { name: 'Xiphos', icon: '†', color: '#d8d0c0', kind: 'tool', desc: 'Espada corta de bronce. Se gasta con el uso: si se rompe, fabrica otra en el taller (2 de bronce y un palo). Tecla 1.' },
  labrys: { name: 'Labrys', icon: 'ᛉ', color: '#d8d0c0', kind: 'tool', desc: 'Hacha doble de bronce, la de los palacios de Creta. Lenta y brutal. Tecla 2.' },
  arco: { name: 'Toxon', icon: '⟫', color: '#a07040', kind: 'tool', desc: 'Arco de madera y cuerda. Cada flecha lo gasta un poco. Tecla 3.' },
  escudo: { name: 'Aspis', icon: '◉', color: '#c8a060', kind: 'tool', desc: 'Escudo redondo de madera con umbo de bronce. Cada golpe parado lo desgasta. Sin él no puedes bloquear. Tecla 4.' },
  cobre: { name: 'Cobre', icon: '◆', color: '#b8673a', kind: 'material', desc: 'Pepitas de cobre con manchas verdes de malaquita. Sale al romper rocas con el pico, sobre todo en montañas y en la región de Hefesto. Con estaño hace bronce.' },
  estano: { name: 'Estaño', icon: '◆', color: '#7a7470', kind: 'material', desc: 'Casiterita: piedrecitas negras y pesadas. Más rara que el cobre; aparece en rocas de las montañas y junto a los ríos. Una parte de estaño endurece el cobre.' },
  pluma: { name: 'Pluma de pavo real', icon: '◉', color: '#2a8a8a', kind: 'loot', desc: 'Tiene un ojo pintado: uno de los cien de Argos.' },
  granada: { name: 'Granada', icon: '●', color: '#a3202a', kind: 'loot', desc: 'Seis granos bastaron para atar a Perséfone al Inframundo. ¿Seguro que tienes hambre?' },
  manzana: { name: 'Manzana de oro', icon: '❂', color: '#ffd36a', kind: 'relic', desc: 'Lleva grabado «Τῇ καλλίστῃ»: «para la más bella». Eris la lanzó en una boda. Acabó en una guerra.' },
  ovillo: { name: 'Ovillo de Ariadna', icon: '◎', color: '#e8c070', kind: 'relic', desc: 'El hilo que sacó a Teseo del laberinto. Úsalo para volver al altar descubierto más cercano.' },
  ojo_grayas: { name: 'Ojo de las Grayas', icon: '◉', color: '#b8d8c8', kind: 'relic', desc: 'Las tres hermanas grises compartían un solo ojo y un solo diente. Sin él no ven nada; con él, tú sabes dónde se esconden las Gorgonas.' },
  escudo_espejo: { name: 'Escudo bruñido de Atenea', icon: '◐', color: '#e8e4d8', kind: 'relic', desc: 'Pulido como un espejo. Perseo miró a Medusa solo en su reflejo. Bloquea (clic dcho.) la mirada de la Gorgona y se la devolverás.' },
  harpe: { name: 'Harpe de Hermes', icon: '☾', color: '#c8d0e0', kind: 'relic', desc: 'Hoz de adamante, el metal que ni los dioses rompen. Con ella Crono castró a Urano y Perseo decapitó a Medusa. Hiere a los inmortales.' },
  salud: { name: 'Poción de salud', icon: '⚱', color: '#e04a3a', kind: 'potion', desc: 'Cura 50 de vida. (Q para beber rápido)' },
  nectar: { name: 'Néctar', icon: '⚱', color: '#f0c040', kind: 'potion', desc: 'La bebida de los dioses: vigor infinito durante 45 s.' },
  kykeon: { name: 'Kykeón', icon: '⚱', color: '#c8b070', kind: 'potion', desc: 'La bebida de los misterios de Eleusis. Más fuerza durante 60 s. Lo que viste en Eleusis no se cuenta.' },
  antidoto: { name: 'Antídoto de moly', icon: '⚱', color: '#e6e6f0', kind: 'potion', desc: 'Rompe maldiciones y encantamientos. Ni Circe pudo con él.' },
  vino: { name: 'Vino', icon: '⚱', color: '#7a1a3a', kind: 'potion', desc: 'Cura 30. Los griegos lo mezclaban con agua; beberlo puro era de bárbaros… y de cíclopes.' },
};

// ---------- Materiales, herramientas y munición (talar, picar, fabricar) ----------
Object.assign(ITEMS, {
  madera: { name: 'Madera', icon: '▬', color: '#a07448', kind: 'material', desc: 'Troncos de un árbol talado. Argos construyó la nave Argo con pinos del Pelión… y una viga de roble de Dodona que hablaba.' },
  palo: { name: 'Palos', icon: '/', color: '#b08a5a', kind: 'material', desc: 'Para mangos, astas y vallas.' },
  fibra: { name: 'Fibra de corteza', icon: '≋', color: '#c8b078', kind: 'material', desc: 'El líber de la corteza: se trenza en cuerda.' },
  cuerda: { name: 'Cuerda', icon: '§', color: '#b09a6a', kind: 'material', desc: 'Trenzada a mano. Las Moiras hilan, miden y cortan el hilo de cada vida; esta solo ata cosas.' },
  resina: { name: 'Resina de pino', icon: '◖', color: '#d88a1a', kind: 'material', desc: 'Pegajosa y arde bien. Con ella se calafateaban las naves y se encendían las antorchas.' },
  piedra: { name: 'Piedra', icon: '⬣', color: '#9a9488', kind: 'material', desc: 'Deucalión y Pirra repoblaron el mundo tirando piedras por encima del hombro. Tú, de momento, construye.' },
  pedernal: { name: 'Pedernal', icon: '◆', color: '#6a5e52', kind: 'material', desc: 'Se talla en lascas afiladas y saca chispas. Prometeo trajo el fuego en un tallo de cañaheja; tú tendrás que conformarte con esto.' },
  obsidiana: { name: 'Obsidiana', icon: '◆', color: '#2a2030', kind: 'material', desc: 'Cristal negro del volcán de Hefesto. Su filo es más fino que el de cualquier bronce.' },
  marmol: { name: 'Mármol', icon: '⬢', color: '#eeeae0', kind: 'material', desc: 'Piedra de templos. Solo se arranca con un pico de bronce.' },
  pico_piedra: { name: 'Pico de pedernal', icon: '⛏', color: '#8a8070', kind: 'tool', tier: 1, desc: 'Arranca piedra y pedernal de las rocas. Equípalo con el 5.' },
  pico_bronce: { name: 'Pico de bronce', icon: '⛏', color: '#d29b5c', kind: 'tool', tier: 2, desc: 'Pica el doble de rápido y saca mármol de las rocas. Equípalo con el 5.' },
  clava: { name: 'Clava de Heracles', icon: '❙', color: '#7a5a3a', kind: 'tool', desc: 'Un acebuche arrancado de raíz, como el que Heracles se cortó en Nemea. Lenta, pero derriba a cualquiera y rompe guardias. Equípala con el 6.' },
  xiphos_forjado: { name: 'Xiphos forjado', icon: '†', color: '#e8c890', kind: 'tool', desc: 'Tu espada, refundida en bronce nuevo y afilada con pedernal: +35% de daño.' },
  arco_compuesto: { name: 'Arco compuesto', icon: '⟫', color: '#c89a5a', kind: 'tool', desc: 'Madera, tendón y resina: tus flechas vuelan más lejos y hacen un 30% más de daño.' },
  pala_piedra: { name: 'Pala de pedernal', icon: '⚒', color: '#8a8070', kind: 'tool', tier: 1, desc: 'Saca arcilla del suelo sin hacer agujeros (Gea no lo permitiría). Equípala con el 5.' },
  pala_bronce: { name: 'Pala de bronce', icon: '⚒', color: '#d29b5c', kind: 'tool', tier: 2, desc: 'Saca el doble de arcilla. Equípala con el 5.' },
  hacha_piedra: { name: 'Hacha de pedernal', icon: '🪓', color: '#8a8070', kind: 'tool', tier: 1, desc: 'Tala en 3 golpes y es más ligera que la labrys. Equípala con el 5.' },
  hacha_bronce: { name: 'Hacha de bronce', icon: '🪓', color: '#d29b5c', kind: 'tool', tier: 2, desc: 'Tala en 2 golpes. Equípala con el 5.' },
  lanza: { name: 'Dory (lanza)', icon: '↗', color: '#c8b088', kind: 'tool', desc: 'La lanza del hoplita: llega lejos y atraviesa la guardia. Aquiles tenía una de fresno del Pelión que solo él podía blandir. Equípala con el 6.' },
  daga_obsidiana: { name: 'Daga de obsidiana', icon: '†', color: '#3a2a4a', kind: 'tool', desc: 'Corta como ninguna y es rapidísima, aunque llega poco. Equípala con el 6.' },
  arcilla: { name: 'Arcilla', icon: '●', color: '#b06a44', kind: 'material', desc: 'Prometeo modeló a los primeros hombres con arcilla y agua. Tú harás tejas.' },
  teja: { name: 'Tejas', icon: '◠', color: '#c0623e', kind: 'material', desc: 'Barro cocido, para los tejados.' },
  flecha_obsidiana: { name: 'Flechas de obsidiana', icon: '➶', color: '#4a3a5a', kind: 'ammo', dmg: 1.8, desc: 'Punta de cristal volcánico: casi el doble de daño. R con el arco para cambiar de flecha.' },
  flecha_ignea: { name: 'Flechas ígneas', icon: '➶', color: '#ff7a2a', kind: 'ammo', dmg: 1.1, dot: { kind: 'fire', dps: 7, t: 4, color: 0xff7a2a }, desc: 'Estopa con resina, encendida al disparar. Quema al enemigo unos segundos. R con el arco para cambiar.' },
  flecha_hidra: { name: 'Flechas de la Hidra', icon: '➶', color: '#6ac040', kind: 'ammo', dmg: 1, dot: { kind: 'poison', dps: 5, t: 8, color: 0x7ad040 }, desc: 'Heracles mojó sus flechas en la sangre de la Hidra de Lerna. Una de ellas acabó matando a Quirón, que era inmortal. R para cambiar.' },
});

export const RECIPES = [
  { out: 'salud', needs: { amapola: 2 } },
  { out: 'nectar', needs: { laurel: 1, mirto: 1 } },
  { out: 'kykeon', needs: { amapola: 1, hiedra: 1, uvas: 1 } },
  { out: 'antidoto', needs: { moly: 2 } },
  { out: 'vino', needs: { uvas: 3 } },
];

// Qué hierba crece en cada región (y objetos de misión que aparecen en el mundo).
export const GATHER_SPAWNS = [
  { item: 'amapola', region: 'demeter', n: 18 },
  { item: 'amapola', region: 'hera', n: 6 },
  { item: 'mirto', region: 'aphrodite', n: 14 },
  { item: 'asfodelo', region: 'hades', n: 12 },
  { item: 'granada', region: 'hades', n: 5 },
  { item: 'laurel', region: 'apollo', n: 14 },
  { item: 'moly', region: 'hermes', n: 10 },
  { item: 'hiedra', region: 'dionysus', n: 12 },
  { item: 'uvas', region: 'dionysus', n: 14 },
  { item: 'concha', region: 'poseidon', n: 12, beach: true },
  { item: 'bronce', region: 'hephaestus', n: 10, steep: true },
  { item: 'pluma', region: 'hera', n: 9 },
  { item: 'laurel', region: 'artemis', n: 5 },
  { item: 'mirto', region: 'athena', n: 5 },
];

// ---------- Armaduras ----------
// slot: casco | coraza | grebas · def: defensa · perk: efecto especial
// look: aspecto en el héroe (material de la pieza y color de la cimera).
export const ARMOR = {
  linotorax: {
    name: 'Linotórax gastado', icon: '▣', color: '#e8dcc0', slot: 'coraza', def: 2, look: 'linen',
    perk: 'speed', perkText: '+5% de velocidad',
    desc: 'Capas de lino encoladas. Ligero y fresco. Alejandro llevaba uno; este ha visto días peores.',
  },
  coraza_bronce: {
    name: 'Coraza anatómica', icon: '▣', color: '#d29b5c', slot: 'coraza', def: 6, look: 'bronze',
    desc: 'Bronce martillado con la forma de un torso de atleta. Promete más músculos de los que hay debajo.',
  },
  leon_nemea: {
    name: 'Piel del León de Nemea', icon: '▣', color: '#c8964a', slot: 'coraza', def: 8, look: 'lion',
    perk: 'nemea', perkText: 'Los golpes fuertes hacen un 30% menos',
    desc: 'Ninguna arma podía atravesarla. Heracles lo estranguló y la desolló con sus propias garras.',
  },
  coraza_aquiles: {
    name: 'Coraza de Aquiles', icon: '▣', color: '#ffd36a', slot: 'coraza', def: 11, look: 'gold',
    perk: 'achilles', perkText: '+15% de daño. Con las grebas de Aquiles… cuidado con la espalda',
    desc: 'Forjada por Hefesto en una noche, a petición de Tetis. Ayax y Odiseo se la disputaron.',
  },
  casco_bronce: {
    name: 'Casco de bronce', icon: '◓', color: '#d29b5c', slot: 'casco', def: 3, look: 'bronze', crest: 0x9c1c14,
    desc: 'Un casco corintio sencillo. Abolladura incluida.',
  },
  casco_esparta: {
    name: 'Casco espartano', icon: '◓', color: '#c07a3a', slot: 'casco', def: 5, look: 'bronze', crest: 0xb81810,
    perk: 'sparta', perkText: '+15 de vida máxima',
    desc: '«Vuelve con él o sobre él». Ellos se referían al escudo, pero el casco también ayuda.',
  },
  kynee: {
    name: 'Yelmo de Hades', icon: '◓', color: '#5a5a70', slot: 'casco', def: 4, look: 'iron', crest: 0x101014,
    perk: 'kynee', perkText: 'Los enemigos te detectan a la mitad de distancia',
    desc: 'La κυνέη. Hace invisible a quien la lleva. Perseo la tomó prestada para lo de Medusa.',
  },
  casco_atenea: {
    name: 'Casco de Atenea', icon: '◓', color: '#d8dce0', slot: 'casco', def: 6, look: 'silver', crest: 0x1f3f8a,
    perk: 'athena', perkText: 'La ventana de parada es más amplia',
    desc: 'Alto, con cimera azul. La diosa nació ya con él puesto, de la cabeza de Zeus.',
  },
  grebas_bronce: {
    name: 'Grebas de bronce', icon: '‖', color: '#d29b5c', slot: 'grebas', def: 2, look: 'bronze',
    desc: 'Protegen las espinillas. Se ajustan solas al bronce: van a presión.',
  },
  grebas_aqueas: {
    name: 'Grebas aqueas', icon: '‖', color: '#e0b070', slot: 'grebas', def: 3, look: 'bronze',
    perk: 'achaean', perkText: 'El vigor se recupera un 25% más rápido',
    desc: '«Los aqueos de hermosas grebas», canta Homero una y otra vez. Ahora sabes por qué.',
  },
  grebas_aquiles: {
    name: 'Grebas de Aquiles', icon: '‖', color: '#ffd36a', slot: 'grebas', def: 4, look: 'gold',
    perk: 'achilles_legs', perkText: 'Parte de la panoplia de Aquiles',
    desc: 'Estaño labrado por Hefesto. Cubren casi todo. Casi.',
  },
};
for (const [id, a] of Object.entries(ARMOR)) ITEMS[id] = { ...a, kind: 'armor' };

// ---------- Otros mundos: objetos, pociones, hierbas y armaduras propias ----------
import { REALM, IS_GREEK } from '../realms/realm.js';
if (!IS_GREEK) {
  Object.assign(ITEMS, REALM.items);
  for (const [id, a] of Object.entries(REALM.armor ?? {})) { ARMOR[id] = a; ITEMS[id] = { ...a, kind: 'armor' }; }
  for (const [id, r] of Object.entries(REALM.rename ?? {})) Object.assign(ITEMS[id], r);
  RECIPES.length = 0;
  RECIPES.push(...REALM.potions);
  GATHER_SPAWNS.length = 0;
  GATHER_SPAWNS.push(...REALM.gather);
}
