import * as THREE from 'three';
import { ITEMS } from './items.js';
import { REGION_BY_ID, K } from '../world/regions.js';
import { rng } from '../world/noise.js';
import { Spartos } from '../actors/Spartos.js';
import { Harpy } from '../actors/Harpy.js';
import { Wolf } from '../actors/Wolf.js';
import { ItemDrop } from '../combat/ItemDrop.js';
import { Assets } from '../world/assets.js';
import { Boar } from '../actors/Boar.js';
import { Cyclops } from '../actors/Cyclops.js';
import { REALM, REALM_ID, IS_GREEK } from '../realms/realm.js';
import romanQuests from '../realms/questsRoman.js';
import norseQuests from '../realms/questsNorse.js';

// ============================================================================
// Misiones por pasos. Cada misión (de un dios o de un personaje) es una cadena
// de pasos; al cumplir el último se vuelve con quien la encargó.
//
// Tipos de paso:
//   reach    llegar a un lugar (opcional: solo de noche, quitar objetos al llegar)
//   collect  reunir objetos (uno o varios tipos); take: se entregan al cumplirlo
//   kill     abatir criaturas; spawn: aparecen al acercarse a un lugar (emboscada)
//   talk     hablar con un personaje o un dios (give: entregarle objetos)
//   defend   aguantar X segundos en un lugar mientras llegan oleadas
//   riddle   acertijo con tres respuestas (teclas 1-3)
//   choice   decisión con consecuencias (puede añadir pasos o cambiar el premio)
//   pay      pagar óbolos en un lugar
//   stars    reconocer una constelación nueva de noche
//   judgment ofrecer la manzana de oro (Afrodita)
// Cualquier paso admite: time (contrarreloj), say (texto al empezar),
// onStart / onDone (efectos), fail (texto si se agota el tiempo).
// ============================================================================

function ring(n, r, c, a0 = 0.3) {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + a0; return [c.x + Math.cos(a) * r, c.z + Math.sin(a) * r]; });
}

// Fábrica de enemigos para emboscadas y oleadas.
const foes = (kind, n, r = 7) => (g, c) => ring(n, r, c, Math.random() * 6).map(([x, z]) => {
  if (kind === 'Harpy') return new Harpy(g, x, z);
  if (kind === 'Wolf') return new Wolf(g, x, z);
  if (kind === 'Boar') return new Boar(g, x, z);
  if (kind === 'Cyclops') return new Cyclops(g, x, z);
  return new Spartos(g, x, z, { emerge: kind !== 'bandit', variant: kind });
});

const KIND_NAME = { Harpy: 'Harpías', shade: 'Sombras', Minotaur: 'Asterión', Boar: 'Jabalí de Calidón', Wolf: 'Lobos', automaton: 'Autómatas', bandit: 'Piratas tirrenos', spartos: 'Espartos', Cyclops: 'Polifemo' };
if (!IS_GREEK) Object.assign(KIND_NAME, REALM.enemies);
// Variantes del guerrero que cuentan aparte en las misiones.
const VARIANTS = ['shade', 'bandit', 'automaton', 'draugr', 'ember'];

// ---------------------------------------------------------------------------
// Misiones de los dioses (se aceptan y se entregan en su altar)
// ---------------------------------------------------------------------------
const QUESTS = [
  {
    god: 'zeus', title: 'El trono vacío',
    intro: 'Sube a la cima del Olimpo. A pie: Belerofonte lo intentó a lomos de Pegaso y acabó cojo y solo. Allí arriba sabrás qué quiero.',
    reward: 'Bendición de Zeus: +40 de vigor', apply: (pl) => { pl.maxStamina += 40; pl.stamina = pl.maxStamina; },
    steps: [
      { type: 'reach', spot: 'olympus', radius: 14, goal: 'Llega a la cima del Olimpo',
        onDone: (g) => g.hud.toast('El trono está vacío', 'En el respaldo hay marcas de garras. Y el cielo se oscurece: las hijas de la tormenta vienen a por él.', 6) },
      { type: 'defend', spot: 'olympus', radius: 24, time: 60, waves: foes('Harpy', 2, 12), every: 18, goal: 'Defiende el trono de las harpías',
        onDone: (g) => g.hud.toast('La tormenta amaina', 'Zeus te habla desde el trueno: «Ahora mira arriba, de noche. Yo puse ahí a mis hijos y a mis enemigos.»', 6) },
      { type: 'stars', goal: 'De noche, reconoce una constelación en el cielo (mírala fijamente)' },
    ],
  },
  {
    god: 'hera', title: 'Los ojos de Argos',
    intro: 'Argos, mi guardián de cien ojos, vigilaba a Ío por mí. Hermes lo durmió con su flauta y lo mató. Recoge cinco plumas de mis pavos reales y llévalas a su tumba, de noche, que es cuando lo mataron.',
    reward: 'Favor de Hera: +30 de vida máxima', apply: (pl) => { pl.maxHp += 30; pl.hp = pl.maxHp; },
    steps: [
      { type: 'collect', items: { pluma: 5 }, goal: 'Reúne plumas de pavo real' },
      { type: 'reach', spot: 'argos', radius: 6, night: true, take: { pluma: 5 }, goal: 'Lleva las plumas a la tumba de Argos (de noche)',
        onDone: (g) => g.hud.toast('Los cien ojos se abren', 'Las plumas se clavan en la tierra… y miran todas a la vez hacia el bosque. Algo se acerca.', 5) },
      { type: 'kill', kind: 'Wolf', n: 3, spawn: { at: 'argos', make: foes('Wolf', 3, 9), near: 30 }, goal: 'Los lobos rondan la tumba' },
    ],
  },
  {
    god: 'poseidon', title: 'Ofrenda salada',
    intro: 'Cinco conchas de mi costa, arrojadas al mar en mi cala. Y no toques a mis hijos: tengo muchos, y todos son rencorosos como yo.',
    reward: 'Corcel de Poseidón: +12% de velocidad', apply: (pl) => { pl.stats.speed *= 1.12; },
    steps: [
      { type: 'collect', items: { concha: 5 }, goal: 'Recoge conchas en la playa' },
      { type: 'reach', spot: 'cove', radius: 9, take: { concha: 5 }, goal: 'Arroja las conchas al mar en la cala de Poseidón',
        onDone: (g) => g.hud.toast('El mar hierve', '«Veamos si aguantas en mi orilla mientras mis olas te ponen a prueba.»', 5) },
      { type: 'defend', spot: 'cove', radius: 22, time: 45, waves: foes('Harpy', 2, 10), every: 15, goal: 'Aguanta en la orilla' },
    ],
  },
  {
    god: 'demeter', title: 'La hija perdida',
    intro: 'Hades se llevó a mi hija Perséfone al Inframundo. Solo las amapolas me dejan dormir. Tráeme cinco, y luego ve a la puerta de abajo a llamarla.',
    reward: '3 pociones de salud y 10 óbolos', apply: (pl, g) => { g.inventory.add('salud', 3); g.obols += 10; },
    steps: [
      { type: 'collect', items: { amapola: 5 }, goal: 'Recoge amapolas en los prados' },
      { type: 'reach', spot: 'hadesGate', radius: 9, goal: 'Llama a Perséfone en la puerta del Inframundo',
        onDone: (g) => g.hud.toast('Una voz desde la grieta', '«Comí seis granos de granada. Ahora tengo que pasar aquí medio año… por eso llega el invierno.»', 6) },
      { type: 'choice', question: 'Perséfone te pide ayuda. ¿Qué haces?', options: [
        { text: 'Prometer que volverá en primavera', say: ['Perséfone sonríe', '«Dile a mi madre que el trigo crecerá cuando yo suba.»'] },
        { text: 'Intentar sacarla a la fuerza', say: ['Hades se enfada', 'Las sombras salen de la grieta a por ti.'],
          then: [{ type: 'kill', kind: 'shade', n: 5, spawn: { at: 'hadesGate', make: foes('shade', 5, 6), near: 60 }, goal: 'Las sombras de Hades te persiguen' }],
          bonus: { text: '+ una ambrosía por tu valor', apply: (pl, g) => g.inventory.add('nectar', 1) } },
      ] },
    ],
  },
  {
    god: 'athena', title: 'La de ojos de lechuza',
    intro: 'Mi lechuza vigila desde lo alto de mi templo. Encuéntrala. Luego ve al gran Partenón, junto al altar de Zeus, y demuestra que no solo tienes brazos.',
    reward: 'Égida: parada más fácil y el escudo absorbe más', apply: (pl) => { pl.stats.aegis = true; },
    steps: [
      { type: 'reach', spot: 'owl', radius: 3.5, goal: 'Encuentra la lechuza en lo alto de la acrópolis' },
      { type: 'riddle', spot: 'parthenon', radius: 30, goal: 'Responde a Atenea ante el Partenón (junto al altar de Zeus)',
        question: '«¿Qué regalé a los atenienses para ganar la ciudad a Poseidón?»', options: ['Un olivo', 'Un manantial', 'Un caballo'], answer: 0,
        right: '«El olivo: aceite, madera y sombra. Poseidón dio agua salada. Ganó la sensatez.»' },
      { type: 'collect', items: { escudo: 1 }, goal: 'Fabrica un aspis (escudo) en el taller (T)' },
    ],
  },
  {
    god: 'apollo', title: 'Lo que sabe la Pitia',
    intro: 'La Pitia masca laurel para que yo hable por su boca. Llévale tres hojas a Delfos y escucha su oráculo. Responde bien: no repito.',
    reward: 'Visión de Apolo: el mapa entero revelado y +25% daño con arco',
    apply: (pl, g) => { pl.stats.bow *= 1.25; g.map.revealAll(); },
    steps: [
      { type: 'collect', items: { laurel: 3 }, goal: 'Recoge laurel en las laderas de Delfos' },
      { type: 'riddle', spot: 'delphi', radius: 9, take: { laurel: 3 }, goal: 'Escucha el primer oráculo en Delfos',
        question: '«¿Quién es el más sabio de los hombres?»', options: ['Sócrates', 'Pericles', 'Ulises'], answer: 0,
        right: '«…porque es el único que sabe que no sabe nada.»' },
      { type: 'riddle', spot: 'delphi', radius: 9, goal: 'Escucha el segundo oráculo',
        question: '«Si Creso cruza el río Halis, destruirá un gran imperio.» ¿Cuál?', options: ['El de los persas', 'El suyo propio', 'El de los egipcios'], answer: 1,
        right: '«Creso no preguntó cuál. Los oráculos dicen la verdad; los hombres oyen lo que quieren.»' },
    ],
  },
  {
    god: 'artemis', title: 'La fuente de Acteón',
    intro: 'Los lobos están diezmando a mis ciervos. Caza tres. Luego ve de noche a mi fuente del bosque: allí el cazador Acteón me vio bañarme y lo convertí en ciervo. Algo sucio ronda el agua.',
    reward: 'Puntería de Ártemis: +50% daño con arco', apply: (pl) => { pl.stats.bow *= 1.5; },
    steps: [
      { type: 'kill', kind: 'Wolf', n: 3, spawn: { at: 'artemis_spring', make: foes('Wolf', 3, 25), near: 90 }, goal: 'Caza lobos en el bosque de Ártemis' },
      { type: 'reach', spot: 'artemis_spring', radius: 7, night: true, goal: 'Ve a la fuente de Acteón (de noche)',
        onDone: (g) => g.hud.toast('Plumas sucias en el agua', 'Las harpías beben de la fuente sagrada. Ártemis no perdona eso.', 5) },
      { type: 'kill', kind: 'Harpy', n: 4, spawn: { at: 'artemis_spring', make: foes('Harpy', 4, 10), near: 40 }, goal: 'Limpia la fuente de harpías' },
    ],
  },
  {
    god: 'ares', title: 'Cosecha de dientes',
    intro: 'Cadmo sembró dientes de dragón y brotaron guerreros. Ve a su campo, siembra estos y entierra lo que salga. Y luego aguanta: los dientes nunca vienen solos.',
    reward: 'Furia de Ares: +25% daño cuerpo a cuerpo', apply: (pl) => { pl.stats.melee *= 1.25; },
    steps: [
      { type: 'reach', spot: 'ares_field', radius: 8, goal: 'Siembra los dientes en el campo de Cadmo',
        onDone: (g) => g.hud.toast('La tierra se abre', 'Brotan guerreros armados. Truco de Cadmo: tira una piedra (G) a uno y se pelearán entre ellos.', 6) },
      { type: 'kill', kind: 'spartos', n: 5, spawn: { at: 'ares_field', make: foes('spartos', 5, 6), near: 50 }, goal: 'Entierra a los sembrados' },
      { type: 'defend', spot: 'ares_field', radius: 22, time: 50, waves: foes('spartos', 3, 9), every: 16, goal: 'Aguanta en el campo de Cadmo' },
    ],
  },
  {
    god: 'hephaestus', title: 'La fragua rebelde',
    intro: 'Mis autómatas de bronce se han rebelado y me han echado de mi propio yunque, en el borde del cráter. Recupéralo. Y luego tráeme cobre y estaño: hay que fundir bronce nuevo.',
    reward: 'Armas forjadas por Hefesto: +15% daño y +20 vida', apply: (pl) => { pl.stats.melee *= 1.15; pl.maxHp += 20; pl.hp = pl.maxHp; },
    steps: [
      { type: 'reach', spot: 'anvil', radius: 10, goal: 'Llega al yunque de Hefesto en el borde del cráter' },
      { type: 'kill', kind: 'automaton', n: 3, spawn: { at: 'anvil', make: foes('automaton', 3, 7), near: 60 }, goal: 'Desmonta a los autómatas rebeldes' },
      { type: 'collect', items: { cobre: 3, estano: 1 }, goal: 'Consigue cobre y estaño (pica rocas)' },
    ],
  },
  {
    god: 'hermes', title: 'La lira robada',
    intro: 'El día que nací robé cincuenta vacas a Apolo. Está furioso. Lo arreglaremos con un regalo: busca un caparazón de tortuga en la playa, ponle cuerdas y llévale la lira antes de que venga a buscarme él.',
    reward: 'Talaria: +15% velocidad y planeo más rápido', apply: (pl) => { pl.stats.speed *= 1.15; pl.stats.glide *= 1.35; },
    steps: [
      { type: 'collect', items: { caparazon: 1 }, spot: 'tortuga', place: 'caparazon', goal: 'Encuentra el caparazón de tortuga en la playa' },
      { type: 'collect', items: { cuerda: 3 }, goal: 'Consigue 3 cuerdas (fibra en el taller, T)' },
      { type: 'talk', to: 'god:apollo', time: 240, give: { caparazon: 1, cuerda: 3 }, prompt: 'Regalar la lira a Apolo', goal: 'Lleva la lira al altar de Apolo',
        line: ['Apolo pulsa las cuerdas', 'Suena tan bien que se olvida de las vacas. Desde hoy la lira es suya y las vacas de Hermes.'],
        fail: ['Demasiado tarde', 'Apolo ha encontrado las vacas antes. Hermes te ha robado un óbolo para pagar los daños.'], failTo: 'restart' },
    ],
  },
  {
    god: 'dionysus', title: 'Los piratas de Tirreno',
    intro: 'Unos piratas me secuestraron una vez creyendo que era un príncipe. Han vuelto. Antes, haz vino: seis racimos, dos ánforas. Luego lleva una copa a Ariadna, que está triste en su playa… y cuidado con los barcos.',
    reward: '3 vinos y 2 kykeones', apply: (pl, g) => { g.inventory.add('vino', 3); g.inventory.add('kykeon', 2); },
    steps: [
      { type: 'collect', items: { uvas: 6 }, goal: 'Vendimia: recoge uvas en los viñedos' },
      { type: 'collect', items: { vino: 2 }, goal: 'Prepara 2 vinos en el zurrón (I)' },
      { type: 'talk', to: 'npc:ariadna', give: { vino: 1 }, prompt: 'Ofrecer vino a Ariadna', goal: 'Lleva una copa de vino a Ariadna',
        line: ['Ariadna brinda por Dioniso', '«…¡Mira, velas negras en el horizonte! ¡Los piratas!»'] },
      { type: 'kill', kind: 'bandit', n: 4, spawn: { at: 'npc:ariadna', make: foes('bandit', 4, 12), near: 50 }, goal: 'Echa a los piratas tirrenos',
        onDone: (g) => g.hud.toast('¡Al agua!', 'Los piratas que quedan saltan al mar… y salen convertidos en delfines. Dioniso se ríe desde algún sitio.', 6) },
    ],
  },
  {
    god: 'hades', title: 'El óbolo de Caronte',
    intro: 'Algunas sombras se escapan de mi reino sin pagar al barquero. Ve de noche a la puerta, paga tú a Caronte para cruzar y devuélvelas a todas.',
    reward: 'Pase de Caronte: morir ya no cuesta óbolos', apply: (pl) => { pl.stats.charon = true; },
    steps: [
      { type: 'pay', spot: 'hadesGate', radius: 8, n: 3, night: true, goal: 'Paga 3 óbolos a Caronte en la puerta del Inframundo (de noche)',
        onDone: (g) => g.hud.toast('Caronte acepta', 'Muerde las monedas, una a una. Desde la barca se ven sombras escapando hacia los prados.', 5) },
      { type: 'kill', kind: 'shade', n: 6, spawn: { at: 'hadesGate', make: foes('shade', 3, 10), near: 60, waves: 2 }, goal: 'Devuelve las sombras fugitivas' },
      { type: 'choice', question: 'Una última sombra te suplica: «Soy Eurídice. Orfeo vino a por mí y miró atrás.»', options: [
        { text: 'Devolverla al Hades, como manda la ley', say: ['Eurídice baja la cabeza', 'Hades asiente: «Las leyes del Inframundo no tienen excepciones. Ni para la música.»'] },
        { text: 'Dejarla ir a buscar a Orfeo', say: ['Eurídice se desvanece hacia el sol', 'Hades lo ve. No dice nada… pero te cobrará el doble cuando llegue tu hora.'],
          bonus: { text: '+ Orfeo te deja una lira: regeneras vida poco a poco', apply: (pl) => { pl.stats.regen += 0.6; } } },
      ] },
    ],
  },
  {
    god: 'aphrodite', title: 'Para la más bella',
    intro: 'En el jardín de las Hespérides hay una manzana de oro. Ponte guapo, tráemela… o dásela a quien creas más bella. Ya sabes cómo acabó la última vez.',
    reward: 'Depende de a quién elijas', apply: () => {},
    steps: [
      { type: 'collect', items: { mirto: 3 }, goal: 'Trenza una corona: recoge mirto en el valle de Afrodita' },
      { type: 'collect', items: { manzana: 1 }, spot: 'hesperides', guard: { make: foes('Wolf', 3, 10), near: 35 }, goal: 'Consigue la manzana de oro del jardín de las Hespérides' },
      { type: 'judgment', goal: 'Ofrece la manzana de oro a Hera, Atenea o Afrodita' },
    ],
  },
];

// ---------------------------------------------------------------------------
// Encargos de personajes repartidos por la isla
// ---------------------------------------------------------------------------
const SIDE = [
  {
    npc: 'fineo', title: 'La mesa de Fineo',
    intro: 'Cada vez que me sirven la comida bajan las harpías y se la llevan. Los Argonautas me libraron una vez con un cebo: pon dos racimos de uvas en mi mesa y espera.',
    reward: '25 óbolos y 2 pociones de salud', apply: (pl, g) => { g.obols += 25; g.inventory.add('salud', 2); },
    done: 'Por fin como tranquilo. A cambio, una profecía gratis: las Rocas Cianeas se cierran. Rema rápido.',
    steps: [
      { type: 'collect', items: { uvas: 2 }, goal: 'Consigue 2 racimos de uvas para el cebo' },
      { type: 'talk', to: 'npc:fineo', give: { uvas: 2 }, prompt: 'Poner el cebo en la mesa', goal: 'Pon el cebo en la mesa de Fineo',
        line: ['¡Ahí vienen!', 'Se oye un batir de alas sucias. Fineo se esconde bajo la mesa.'] },
      { type: 'kill', kind: 'Harpy', n: 4, spawn: { at: 'npc:fineo', make: foes('Harpy', 4, 9), near: 60 }, goal: 'Espanta a las harpías' },
    ],
  },
  {
    npc: 'sisifo', title: 'Cuesta arriba',
    intro: 'Ayúdame a subir esta piedra a lo alto de la loma. Solo una vez. Esta vez seguro que se queda arriba.',
    reward: '1 óbolo', apply: (pl, g) => { g.obols += 1; },
    done: 'Gracias. Mañana lo volvemos a intentar. Hay que imaginarse a Sísifo feliz.',
    steps: [
      { type: 'reach', spot: 'sisifo_cima', radius: 6, goal: 'Sube la piedra de Sísifo a la cima de la loma',
        onDone: (g) => g.hud.toast('La piedra llega arriba…', '…y vuelve a rodar hasta abajo. Claro.', 4) },
      { type: 'talk', to: 'npc:sisifo', goal: 'Baja a hablar con Sísifo', line: ['Sísifo, encantado', '«¡Casi! Otra vez. Ahora le he cogido el truco.»'] },
      { type: 'reach', spot: 'sisifo_cima', radius: 6, goal: 'Súbela otra vez',
        onDone: (g) => g.hud.toast('Arriba de nuevo…', '…y abajo de nuevo. Zeus se lo puso así por burlarse de la Muerte. Literalmente: la encadenó.', 5) },
    ],
  },
  {
    npc: 'tantalo', title: 'Hambre eterna',
    intro: 'Tengo el agua al cuello y la fruta sobre la cabeza, y nunca alcanzo ni una cosa ni la otra. Tráeme tres racimos de uvas. Desde abajo, por favor.',
    reward: '2 kykeones', apply: (pl, g) => { g.inventory.add('kykeon', 2); },
    done: 'Casi… casi las tenía.',
    onDone: (g) => g.hud.toast('Tántalo alarga la mano…', 'Las uvas se apartan solas. Ofreció a su hijo como banquete a los dioses: no lo perdonan.', 5),
    steps: [
      { type: 'collect', items: { uvas: 3 }, goal: 'Trae 3 racimos de uvas' },
      { type: 'choice', question: 'Tántalo te mira con ojos de hambre. «¿Y un poco de agua?»', options: [
        { text: 'Darle además una poción de salud', needs: { salud: 1 }, say: ['El agua se retira', 'En cuanto se acerca a los labios, la poción se evapora. Tántalo llora.'], bonus: { text: '+ 10 óbolos (Tántalo era rey: le quedan monedas)', apply: (pl, g) => { g.obols += 10; } } },
        { text: 'Solo las uvas', say: ['Tántalo suspira', '«Lo entiendo. Yo tampoco me lo daría.»'] },
      ] },
    ],
  },
  {
    npc: 'dedalo', title: 'Las alas de Ícaro',
    intro: 'Le hice alas de cera y plumas a mi hijo. «Ni muy alto, que el sol derrite la cera; ni muy bajo, que el mar moja las plumas.» No me hizo caso. Busca dónde cayó y tráeme lo que quede.',
    reward: 'Alas de Dédalo: planeas un 25% más lejos', apply: (pl) => { pl.stats.glide *= 1.25; },
    done: 'Ni muy alto, ni muy bajo. Acuérdate tú, al menos.',
    steps: [
      { type: 'reach', spot: 'icaro', radius: 8, goal: 'Busca en la costa dónde cayó Ícaro',
        onDone: (g) => g.hud.toast('Plumas en la orilla', 'Flotan sobre el agua, pegadas con cera fundida. Ese mar se llama ahora Icario.', 5) },
      { type: 'collect', items: { plumas_cera: 1 }, spot: 'icaro', place: 'plumas_cera', goal: 'Recoge las plumas con cera' },
      { type: 'collect', items: { cuerda: 2, madera: 4 }, goal: 'Para unas alas nuevas: 2 cuerdas y 4 de madera' },
    ],
  },
  {
    npc: 'ariadna', title: 'Lo que dejó Teseo',
    intro: 'Le di a Teseo un ovillo para salir del laberinto y me dejó dormida en esta playa. Mi hermano el toro sigue rondando la isla. Teje un hilo nuevo, por si acaso, y acaba con él. Suele aparecer cuando menos lo esperas.',
    reward: '30 óbolos y una ambrosía', apply: (pl, g) => { g.obols += 30; g.inventory.add('nectar', 1); },
    done: 'Asterión no eligió nacer así. Pero tampoco eligió no comerse a catorce atenienses al año.',
    steps: [
      { type: 'collect', items: { cuerda: 1 }, goal: 'Haz un ovillo: 1 cuerda (taller, T)' },
      { type: 'kill', kind: 'Minotaur', n: 1, goal: 'Acaba con Asterión, el Minotauro' },
    ],
  },
  {
    npc: 'meleagro', title: 'La cacería de Calidón',
    intro: 'Ártemis soltó un jabalí monstruoso porque mi padre olvidó su sacrificio. Atalanta le hizo la primera herida; yo me quedé la piel y empezó una guerra. Mata a ese jabalí… y piensa bien a quién das la piel.',
    reward: '20 óbolos y 3 pociones de salud', apply: (pl, g) => { g.obols += 20; g.inventory.add('salud', 3); },
    done: 'Mi vida dura lo que un tizón en el fuego. Mi madre lo guarda en un cofre. Espero que no se enfade nunca.',
    steps: [
      { type: 'kill', kind: 'Boar', n: 1, goal: 'Mata al jabalí de Calidón' },
      { type: 'choice', question: '¿A quién le das la piel del jabalí?', options: [
        { text: 'A Atalanta: hizo la primera herida', say: ['Atalanta la acepta', 'Los tíos de Meleagro se enfadan… pero tú has sido justo.'], bonus: { text: '+15% daño con arco (Atalanta te enseña)', apply: (pl) => { pl.stats.bow *= 1.15; } } },
        { text: 'A Meleagro: él la mató', say: ['Meleagro sonríe', 'Nadie se enfada esta vez. De momento.'], bonus: { text: '+ 15 óbolos más', apply: (pl, g) => { g.obols += 15; } } },
      ] },
    ],
  },
  {
    npc: 'pandora', title: 'La tinaja',
    intro: 'Zeus me dio una tinaja y me dijo que no la abriera nunca. La escondí en el bosque. Ve a comprobar que sigue cerrada. Y si no… no mires dentro.',
    reward: '2 pociones de salud y un néctar', apply: (pl, g) => { g.inventory.add('salud', 2); g.inventory.add('nectar', 1); },
    done: 'Si alguien pregunta, la tinaja la abrió Epimeteo.',
    steps: [
      { type: 'reach', spot: 'pithos', radius: 5, goal: 'Comprueba la tinaja de Pandora',
        onDone: (g) => g.hud.toast('¡La tapa estaba suelta!', 'Salen males volando: enfermedad, envidia, vejez… y sombras.', 5) },
      { type: 'kill', kind: 'shade', n: 4, spawn: { at: 'pithos', make: foes('shade', 4, 5), near: 40 }, goal: 'Acaba con los males de la tinaja' },
      { type: 'collect', items: { elpis: 1 }, spot: 'pithos', place: 'elpis', goal: 'Al fondo queda algo: recógelo' },
    ],
  },
];

// Roma y el Norte: sus propias misiones (mismos tipos de paso).
const REALM_QUESTS = { roman: romanQuests, norse: norseQuests }[REALM_ID]?.({ foes, ring, Assets, THREE });

const JUDGMENT = IS_GREEK ? {
  hera: { text: 'Hera te ofrece un reino', reward: '+40 de vida máxima', apply: (pl) => { pl.maxHp += 40; pl.hp = pl.maxHp; } },
  athena: { text: 'Atenea te ofrece la victoria', reward: '+20% daño y Égida', apply: (pl) => { pl.stats.melee *= 1.2; pl.stats.aegis = true; } },
  aphrodite: { text: 'Afrodita te ofrece el amor', reward: 'Regeneras vida poco a poco', apply: (pl) => { pl.stats.regen += 1.2; } },
} : {};

export class Quests {
  constructor(game) {
    this.game = game;
    // Copia por partida: las decisiones pueden añadir pasos.
    this.list = (REALM_QUESTS ? [...REALM_QUESTS.QUESTS, ...REALM_QUESTS.SIDE] : [...QUESTS, ...SIDE]).map((q) => ({ ...q, steps: q.steps.map((s) => ({ ...s })), state: 'available', step: 0, progress: 0, timer: 0 }));
    this.byGod = Object.fromEntries(this.list.filter((q) => q.god).map((q) => [q.god, q]));
    this.byNpc = Object.fromEntries(this.list.filter((q) => q.npc).map((q) => [q.npc, q]));
    this.tracked = null;
    this.riddleOpen = null;
    this.spots = {};
  }

  // Lugares de las misiones: los del mundo y unos cuantos propios.
  init() {
    const g = this.game, P = g.props, T = g.terrain, rand = rng(777);
    this.spots = { ...P.spots };
    const near = (id, r, ny = 0.9) => P.findSpot(rand, ny, 3, 300, REGION_BY_ID[id].center, r * K) ?? P.findSpot(rand, 0.8, 3, 300, REGION_BY_ID[id].center, r * 1.6 * K);
    const coast = (id) => {
      const c = REGION_BY_ID[id].center;
      for (let t = 0; t < 4000; t++) {
        const a = rand() * Math.PI * 2, d = rand() * 260 * K, x = c[0] + Math.cos(a) * d, z = c[1] + Math.sin(a) * d;
        const y = T.heightAt(x, z);
        if (y > 0.7 && y < 2.2 && T.normalAt(x, z).y > 0.9) return { x, y, z };
      }
      return near(id, 120);
    };
    this.spots.argos = near('hera', 110);
    this.spots.cove = coast('poseidon');
    this.spots.ares_field = near('ares', 100, 0.93);
    this.spots.artemis_spring = near('artemis', 110);
    this.spots.tortuga = coast('hermes');
    if (REALM_QUESTS) {
      // Lugares propios de Roma o del Norte (y sus señales en el mundo).
      Object.assign(this.spots, REALM_QUESTS.spots?.({ near, coast, P, T, rand }) ?? {});
      REALM_QUESTS.markers?.(this, { scene: g.renderer.scene, M: Assets.materials });
      return;
    }
    this.markers();
  }

  // Señales en el mundo para los lugares nuevos.
  markers() {
    const scene = this.game.renderer.scene, M = Assets.materials;
    const put = (s, obj) => { if (!s) return; obj.position.set(s.x, s.y, s.z); obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(obj); };
    // Tumba de Argos: estela de mármol con un ojo pintado.
    const st = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.9, 0.22), M.marble);
    slab.position.y = 0.9;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.22, 16, 1, false, 0, Math.PI), M.marble);
    top.rotation.set(Math.PI / 2, 0, Math.PI / 2); top.position.y = 1.85;
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshStandardMaterial({ color: 0x1f5a6a, roughness: 0.6 }));
    eye.position.set(0, 1.4, 0.115);
    st.add(slab, top, eye);
    put(this.spots.argos, st);
    // Fuente de Acteón: pila de piedra con agua.
    const sp = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.35, 8, 28), M.rock);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.15;
    const water = new THREE.Mesh(new THREE.CircleGeometry(2.1, 28), new THREE.MeshStandardMaterial({ color: 0x1a3a40, roughness: 0.05, metalness: 0.3 }));
    water.rotation.x = -Math.PI / 2; water.position.y = 0.22;
    sp.add(rim, water);
    put(this.spots.artemis_spring, sp);
    // Campo de Cadmo: surcos de tierra removida.
    const fld = new THREE.Group();
    const dirt = new THREE.MeshStandardMaterial({ color: 0x4a3422, roughness: 1 });
    for (let i = -3; i <= 3; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(9, 0.25, 0.6), dirt); f.position.set(0, 0.05, i * 1.3); fld.add(f); }
    put(this.spots.ares_field, fld);
  }

  // ---------- Ayudas ----------

  cur(q) { return q.steps[q.step]; }

  giverName(q) {
    return q.npc ? this.game.npcs.get(q.npc).name : REGION_BY_ID[q.god].god;
  }

  giverPos(q) {
    return q.npc ? this.game.npcs.get(q.npc) : this.altarOf(q.god);
  }

  altarOf(god) {
    return this.game.props.altars.find((a) => a.region.id === god);
  }

  // Un lugar por nombre: 'npc:id', 'god:id' o un punto con nombre.
  place(ref) {
    if (!ref) return null;
    if (ref.startsWith('npc:')) return this.game.npcs.get(ref.slice(4));
    if (ref.startsWith('god:')) return this.altarOf(ref.slice(4));
    return this.spots[ref] ?? this.game.props.spots[ref]; // (el Partenón se crea más tarde)
  }

  targetName(ref) {
    if (ref.startsWith('npc:')) return this.game.npcs.get(ref.slice(4)).name;
    if (ref.startsWith('god:')) return REGION_BY_ID[ref.slice(4)].god;
    return '';
  }

  has(items) {
    return Object.entries(items ?? {}).every(([id, n]) => this.game.inventory.count(id) >= n);
  }

  take(items) {
    for (const [id, n] of Object.entries(items ?? {})) this.game.inventory.remove(id, n);
  }

  // Objetivo actual en el mundo (para mapa y brújula).
  targetOf(q) {
    if (q.state === 'ready') return this.giverPos(q);
    if (q.state !== 'active') return null;
    const s = this.cur(q);
    switch (s.type) {
      case 'reach': case 'riddle': case 'defend': case 'pay': return this.place(s.spot);
      case 'choice': return s.spot ? this.place(s.spot) : null;
      case 'talk': return this.place(s.to);
      case 'kill': return s.spawn ? this.place(s.spawn.at) : null;
      case 'collect': return s.spot ? this.place(s.spot) : { region: Object.keys(s.items)[0] };
      case 'judgment': return this.game.inventory.count('manzana') ? null : this.spots.hesperides;
      default: return null;
    }
  }

  goalText(q) {
    if (q.state === 'ready') return q.npc ? `Vuelve con ${this.giverName(q)}` : `Vuelve al altar de ${REGION_BY_ID[q.god].god}`;
    const s = this.cur(q);
    if (!s) return '';
    const n = q.steps.length > 1 ? `(${q.step + 1}/${q.steps.length}) ` : '';
    let t = s.goal ?? (s.type === 'choice' ? `Decide: ${s.question}` : '');
    if (s.type === 'collect') t += ' · ' + Object.entries(s.items).map(([id, k]) => `${ITEMS[id].name} ${Math.min(this.game.inventory.count(id), k)}/${k}`).join(' · ');
    if (s.type === 'kill') t += ` · ${KIND_NAME[s.kind] ?? s.kind} ${q.progress}/${s.n}`;
    if (s.type === 'defend' && q.holding) t = `${s.goal} · ${Math.ceil(q.timer)} s`;
    if (s.time && s.type !== 'defend') t += ` · ${Math.ceil(q.timer)} s`;
    return n + t;
  }

  // ---------- Avance de pasos ----------

  start(q) {
    q.state = 'active';
    q.step = 0;
    this.startStep(q);
    this.tracked = q;
  }

  startStep(q) {
    const g = this.game, s = this.cur(q);
    q.progress = 0;
    q.timer = s.time ?? 0;
    q.holding = false;
    q.waveT = 0;
    s.spawned = false;
    s.onStart?.(g, q, s);
    // Objetos de misión en el mundo (no desaparecen hasta que los recoges).
    if (s.place && !this.game.inventory.count(s.place)) {
      const p = this.place(s.spot);
      if (p) { const d = new ItemDrop(g, s.place, { x: p.x, y: p.y + 0.6, z: p.z }); d.persist = true; g.pickups.push(d); }
    }
    if (s.type === 'stars') q.starsAt = Object.keys(g.flags).filter((k) => k.startsWith('star_')).length;
    if (s.type === 'collect') this.checkCollect(q);
  }

  advance(q) {
    const g = this.game, s = this.cur(q);
    s.onDone?.(g, q, s);
    if (s.take) this.take(s.take);
    if (q.step < q.steps.length - 1) {
      q.step++;
      this.startStep(q);
      if (q.state !== 'active') return;
      g.hud.floatText?.(g.player.pos, 'Nuevo objetivo');
      this.tracked = q;
    } else {
      this.complete(q);
    }
    this.refresh();
  }

  complete(q) {
    q.state = 'ready';
    this.game.hud.toast('Objetivo cumplido', `${q.title} · ${q.npc ? 'vuelve con' : 'vuelve al altar de'} ${this.giverName(q)}`, 3.5);
  }

  // Entrega final con quien encargó la misión.
  finish(q, name) {
    const g = this.game;
    const last = q.steps[q.steps.length - 1];
    if (last.type === 'collect' && !last.take) this.take(last.items);
    q.state = 'done';
    q.apply(g.player, g);
    q.bonus?.apply(g.player, g);
    const reward = q.reward + (q.bonus ? ` ${q.bonus.text}` : '');
    if (q.npc) {
      g.hud.toast(`${name}: «${q.done}»`, reward, 5);
      q.onDone?.(g, q);
    } else if (q.god === 'poseidon' && g.flags.killedPolyphemus) {
      g.hud.toast('Poseidón cumple, de mala gana', 'Cegaste a su hijo Polifemo. Pregúntale a Odiseo cuánto tarda en olvidar.', 6);
    } else {
      g.hud.toast(`${name} te concede su favor`, reward, 4.5);
    }
    g.onQuestDone(q);
    if (this.tracked === q) this.tracked = this.list.find((x) => x.state === 'active' || x.state === 'ready') ?? null;
  }

  // Hablar con alguien que es el objetivo de un paso «talk».
  talkTo(ref) {
    const g = this.game;
    for (const q of this.list) {
      if (q.state !== 'active') continue;
      const s = this.cur(q);
      if (s.type !== 'talk' || s.to !== ref) continue;
      if (!this.has(s.give)) {
        const need = Object.entries(s.give).map(([id, n]) => `${n} ${ITEMS[id].name.toLowerCase()}`).join(', ');
        g.hud.toast(this.targetName(ref), `Te falta: ${need}.`, 3);
        return true;
      }
      this.take(s.give);
      if (s.line) g.hud.toast(s.line[0], s.line[1], 5);
      this.tracked = q;
      this.advance(q);
      return true;
    }
    return false;
  }

  // Texto del aviso junto a un altar.
  altarPrompt(a) {
    const g = this.game, god = a.region.id, q = this.byGod[god];
    for (const x of this.list) if (x.state === 'active' && this.cur(x).type === 'talk' && this.cur(x).to === 'god:' + god) return this.cur(x).prompt ?? `Hablar con ${a.region.god}`;
    if (g.inventory.count('manzana') && JUDGMENT[god] && this.byGod.aphrodite.state === 'active' && this.cur(this.byGod.aphrodite).type === 'judgment') return `Ofrecer la manzana de oro a ${a.region.god}`;
    return q.state === 'available' ? `Hablar con ${a.region.god}` : q.state === 'ready' ? `Entregar a ${a.region.god}` : `Altar de ${a.region.god}`;
  }

  // Interacción con un altar.
  interact(altar) {
    const g = this.game, god = altar.region.id, q = this.byGod[god];
    const name = altar.region.god;
    if (this.talkTo('god:' + god)) { this.refresh(); return; }

    // Juicio de Paris: ofrecer la manzana de oro.
    const ap = this.byGod.aphrodite;
    if (JUDGMENT[god] && g.inventory.count('manzana') && ap.state === 'active' && this.cur(ap).type === 'judgment') {
      g.inventory.remove('manzana');
      ap.state = 'done';
      const j = JUDGMENT[god];
      j.apply(g.player, g);
      const others = Object.keys(JUDGMENT).filter((k) => k !== god).map((k) => REGION_BY_ID[k].god).join(' y ');
      g.hud.toast(j.text, `${j.reward}. ${others} no lo olvidarán. Paris tampoco lo hizo bien.`, 6);
      g.onQuestDone(ap);
      if (this.tracked === ap) this.tracked = this.list.find((x) => x.state === 'active' || x.state === 'ready') ?? null;
      this.refresh();
      return;
    }

    if (q.state === 'available') {
      if (god === 'artemis' && g.curseT > 0) {
        g.hud.toast('Ártemis te da la espalda', 'Has herido a su cierva. Un antídoto de moly quizá ayude.', 4);
        return;
      }
      this.start(q);
      g.hud.dialog(name, altar.region.greek, q.title, q.intro, `${q.reward} · ${q.steps.length} pasos`);
    } else if (q.state === 'ready') {
      this.finish(q, name);
    } else if (q.state === 'active') {
      this.tracked = q;
      g.hud.toast(`${name} espera`, this.goalText(q), 2.5);
    } else {
      g.hud.toast(name, 'Ya tienes su favor.', 2);
    }
    this.refresh();
  }

  // Hablar con un personaje.
  interactNpc(npc) {
    const g = this.game, q = this.byNpc[npc.id];
    if (this.talkTo('npc:' + npc.id)) { this.refresh(); return; }
    if (!q) { g.hud.toast(npc.name, npc.line ?? '', 3); return; }
    if (q.state === 'available') {
      this.start(q);
      g.hud.dialog(npc.name, npc.epithet, q.title, q.intro, `${q.reward} · ${q.steps.length} pasos`);
    } else if (q.state === 'ready') {
      this.finish(q, npc.name);
    } else if (q.state === 'active') {
      this.tracked = q;
      g.hud.toast(npc.name, this.goalText(q), 2.5);
    } else {
      g.hud.toast(npc.name, q.done, 3);
    }
    this.refresh();
  }

  onKill(e) {
    const v = e.variant;
    const kind = e.constructor.name === 'Spartos' ? (VARIANTS.includes(v) ? v : 'spartos') : e.constructor.name;
    for (const q of this.list) {
      if (q.state !== 'active') continue;
      const s = this.cur(q);
      if (s.type === 'kill' && s.kind === kind && ++q.progress >= s.n) this.advance(q);
    }
    this.refresh();
  }

  checkCollect(q) {
    const s = this.cur(q);
    if (q.state === 'active' && s.type === 'collect' && this.has(s.items)) this.advance(q);
  }

  onInventoryChanged() {
    for (const q of this.list) {
      if (q.state === 'active') this.checkCollect(q);
      // Si el último paso era reunir objetos y los gastas antes de entregar, vuelves a ese paso.
      const last = q.steps[q.steps.length - 1];
      if (q.state === 'ready' && last.type === 'collect' && !this.has(last.items)) { q.state = 'active'; q.step = q.steps.length - 1; }
    }
    this.refresh();
  }

  // Respuesta a un acertijo o a una decisión (teclas 1-3).
  answer(i) {
    const o = this.riddleOpen;
    if (!o) return;
    const { q, s } = o, g = this.game;
    if (i >= s.options.length) return;
    this.riddleOpen = null;
    g.hud.riddle(null);
    if (s.type === 'riddle') {
      if (i === s.answer) {
        g.hud.toast('Respuesta correcta', s.right, 5);
        this.advance(q);
      } else {
        q.cooldown = 8;
        g.hud.toast('Silencio', 'El vapor se disipa. Vuelve a intentarlo dentro de un rato.', 4);
      }
    } else {
      const opt = s.options[i];
      if (opt.needs && !this.has(opt.needs)) {
        q.cooldown = 2;
        g.hud.toast('No puedes', `Te falta: ${Object.entries(opt.needs).map(([id, n]) => `${n} ${ITEMS[id].name.toLowerCase()}`).join(', ')}.`, 3);
        return;
      }
      if (opt.obols && g.obols < opt.obols) {
        q.cooldown = 2;
        g.hud.toast('No te llega', `Hacen falta ${opt.obols} óbolos y llevas ${g.obols}.`, 3);
        return;
      }
      if (opt.obols) g.obols -= opt.obols;
      this.take(opt.needs);
      if (opt.say) g.hud.toast(opt.say[0], opt.say[1], 6);
      if (opt.bonus) q.bonus = opt.bonus;
      if (opt.then) q.steps.splice(q.step + 1, 0, ...opt.then.map((x) => ({ ...x })));
      this.advance(q);
    }
    this.refresh();
  }

  // Compatibilidad con el HUD/entrada antiguos.
  answerRiddle(i) { this.answer(i); }

  update(dt) {
    const g = this.game, p = g.player.pos;
    const night = (g.daynight?.nightK ?? 0) > 0.5;
    const near = (ref, r) => { const s = this.place(ref); return s && Math.hypot(p.x - s.x, p.z - s.z) < r && p.y > (s.y ?? -99) - 6; };
    const nag = (q, title, text) => { if ((q.nagT ?? 0) <= 0) { q.nagT = 6; g.hud.toast(title, text, 3.5); } };
    for (const q of this.list) {
      if (q.state !== 'active') continue;
      const s = this.cur(q);
      q.nagT = (q.nagT ?? 0) - dt;
      q.cooldown = Math.max(0, (q.cooldown ?? 0) - dt);
      // Contrarreloj.
      if (s.time && s.type !== 'defend') {
        q.timer -= dt;
        if (q.timer <= 0) {
          const [a, b] = s.fail ?? ['Demasiado tarde', 'Se acabó el tiempo. Vuelve a empezar este paso.'];
          g.hud.toast(a, b, 5);
          g.obols = Math.max(0, g.obols - 1);
          if (s.failTo === 'restart') { q.state = 'available'; q.steps = q.steps.map((x) => ({ ...x })); if (this.tracked === q) this.tracked = null; }
          else this.startStep(q);
          this.refresh();
          continue;
        }
      }
      // Emboscadas: los enemigos aparecen al acercarse.
      if (s.spawn && !s.spawned && near(s.spawn.at, s.spawn.near ?? 40)) {
        s.spawned = true;
        s.waveLeft = (s.spawn.waves ?? 1) - 1;
        s.spawn.make(g, this.place(s.spawn.at));
        g.hud.floatText(p, '¡Emboscada!');
      }
      if (s.type === 'kill' && s.spawned && s.waveLeft > 0 && q.progress >= (s.n / (s.spawn.waves ?? 1)) * ((s.spawn.waves ?? 1) - s.waveLeft)) {
        s.waveLeft--;
        s.spawn.make(g, this.place(s.spawn.at));
        g.hud.floatText(p, '¡Vienen más!');
      }
      if (s.guard && !s.guarded && near(s.spot, s.guard.near ?? 35)) { s.guarded = true; s.guard.make(g, this.place(s.spot)); g.hud.floatText(p, '¡Guardianes!'); }
      switch (s.type) {
        case 'reach':
          if (near(s.spot, s.radius)) {
            if (s.night && !night) { nag(q, 'Aún no', 'Esto hay que hacerlo de noche. Espera a que anochezca (o descansa junto a una hoguera).'); break; }
            if (s.take && !this.has(s.take)) { nag(q, 'Te falta algo', this.goalText(q)); break; }
            this.advance(q);
          }
          break;
        case 'pay':
          if (near(s.spot, s.radius)) {
            if (s.night && !night) { nag(q, 'Caronte no está', 'La barca solo llega de noche.'); break; }
            if (g.obols < s.n) { nag(q, 'Caronte extiende la mano', `Necesitas ${s.n} óbolos. Tienes ${g.obols}.`); break; }
            g.obols -= s.n;
            this.advance(q);
          }
          break;
        case 'riddle': case 'choice':
          if (!this.riddleOpen && q.cooldown <= 0 && (!s.spot || near(s.spot, s.radius ?? 9))) {
            if (s.take && !this.has(s.take)) { nag(q, 'Te falta algo', this.goalText(q)); break; }
            this.riddleOpen = { q, s };
            const who = q.npc ? this.giverName(q) : REGION_BY_ID[q.god].god;
            const header = s.header ?? (s.type === 'choice' ? `Decisión · ${q.title}` : s.spot === 'delphi' && IS_GREEK ? undefined : `${q.god ? REGION_BY_ID[q.god].greek : (this.game.npcs.get(q.npc)?.name ?? '')} · Pregunta de ${who}`);
            g.hud.riddle({ header, question: s.question, options: s.options.map((o) => (o.text ?? o)) });
          }
          break;
        case 'defend': {
          const inside = near(s.spot, s.radius);
          if (!q.holding && inside) {
            q.holding = true; q.timer = s.time; q.waveT = 0;
            g.hud.toast('¡Aguanta!', `${s.goal}: ${s.time} segundos sin alejarte.`, 3.5);
          }
          if (!q.holding) break;
          if (!near(s.spot, s.radius + 18)) {
            q.holding = false;
            g.hud.toast('Has abandonado la posición', 'Vuelve y aguanta desde el principio.', 3.5);
            break;
          }
          q.timer -= dt;
          q.waveT -= dt;
          if (q.waveT <= 0) { q.waveT = s.every ?? 15; s.waves(g, this.place(s.spot)); }
          if (q.timer <= 0) { q.holding = false; this.advance(q); }
          break;
        }
        case 'stars':
          if (Object.keys(g.flags).filter((k) => k.startsWith('star_')).length > q.starsAt) {
            g.hud.toast('Zeus asiente desde el cielo', 'Sabes leer las estrellas como los marinos y los pastores. Vuelve a su altar.', 5);
            this.advance(q);
          }
          break;
      }
    }
    if (this.riddleOpen) {
      for (let i = 0; i < 3; i++) if (g.input.wasPressed('weapon' + (i + 1))) this.answer(i);
      const o = this.riddleOpen;
      if (o && o.s.spot && !near(o.s.spot, (o.s.radius ?? 9) + 4)) {
        this.riddleOpen = null;
        g.hud.riddle(null);
      }
    }
    this.refresh(true);
    // Haz de luz sobre los altares con algo que hacer (azul: entregar o hablar).
    for (const a of g.props.altars) {
      const q = this.byGod[a.region.id];
      const talk = this.list.some((x) => x.state === 'active' && this.cur(x).type === 'talk' && this.cur(x).to === 'god:' + a.region.id);
      a.beam.visible = q.state === 'available' || q.state === 'ready' || talk;
      a.beam.material.color.set(q.state === 'ready' || talk ? 0x9ff0ff : 0xffd36a);
    }
  }

  // ¿Alguna misión activa espera a que sea de noche?
  wantsNight() {
    return this.list.some((q) => q.state === 'active' && this.cur(q).night);
  }

  refresh(quiet = false) {
    const q = this.tracked;
    const key = q ? q.state + this.goalText(q) : '';
    if (quiet && this._last === key) return;
    this._last = key;
    this.game.hud.questTracker(q ? { god: (q.npc ? 'Encargo · ' : '') + this.giverName(q), title: q.title, goal: this.goalText(q), ready: q.state === 'ready' } : null,
      this.list.filter((x) => x.god && x.state === 'done').length, Object.keys(this.byGod).length,
      this.list.filter((x) => x.npc && x.state === 'done').length, Object.keys(this.byNpc).length);
  }
}
