import { questMarker } from './questMarkers.js';

// Misiones del Norte. Claves de región internas: zeus = Odín, hera = Frigg,
// poseidon = Njörðr, demeter = Freyr, athena = Týr, apollo = Baldr, artemis = Skaði,
// ares = Þórr, aphrodite = Freyja, hephaestus = Loki, hermes = Heimdallr,
// dionysus = Iðunn, hades = Hel.
export default function norseQuests({ foes }) {
  const QUESTS = [
    {
      god: 'zeus', title: 'Nueve noches en el árbol',
      intro: 'Me colgué nueve noches del árbol del mundo, herido por mi propia lanza, para aprender las runas. Di un ojo por beber del pozo de Mímir. Tú no tienes que dar tanto: sube a mi trono y responde.',
      reward: 'Sabiduría de Odín: +40 de vigor y el mapa entero revelado', apply: (pl, g) => { pl.maxStamina += 40; pl.stamina = pl.maxStamina; g.map.revealAll(); },
      steps: [
        { type: 'collect', items: { pluma_cuervo: 2 }, goal: 'Recoge 2 plumas de los cuervos de Odín' },
        { type: 'reach', spot: 'olympus', radius: 14, goal: 'Sube a Hliðskjálf, el trono desde el que Odín ve los nueve mundos',
          onDone: (g) => g.hud.toast('Huginn y Muninn', '«Pensamiento» y «Memoria» se posan a tu lado. Odín teme cada día que Pensamiento no vuelva. Teme más por Memoria.', 6) },
        { type: 'riddle', spot: 'olympus', radius: 18, goal: 'Responde a Odín, como el gigante Vafþrúðnir',
          question: '«¿Qué le dijo Odín al oído a su hijo Baldr, muerto en la pira?»', options: ['Nadie lo sabe', 'Su nombre secreto', 'Que volvería'], answer: 0,
          right: '«Esa pregunta gané al gigante más sabio: nadie lo sabe salvo yo. Es trampa, sí. Soy el dios de los ahorcados y de los tramposos.»' },
      ],
    },
    {
      god: 'hera', title: 'El juramento de todas las cosas',
      intro: 'Soñé que mi hijo Baldr moría. Hice jurar a todas las cosas que no le harían daño: el fuego, el agua, el hierro, las piedras, las enfermedades… Teje conmigo el lino y comprueba que nada falta.',
      reward: 'Favor de Frigg: +30 de vida máxima', apply: (pl) => { pl.maxHp += 30; pl.hp = pl.maxHp; },
      steps: [
        { type: 'collect', items: { lino: 5 }, take: { lino: 5 }, goal: 'Recoge lino para el huso de Frigg' },
        { type: 'reach', spot: 'argos', radius: 6, night: true, goal: 'Ve de noche a Fensalir, el salón de los pantanos',
          onDone: (g) => g.hud.toast('Una anciana pregunta', '«¿Todas las cosas han jurado?» Frigg responde: «Todas menos un brote de muérdago, demasiado joven.» La anciana sonríe… y desaparece.', 7) },
        { type: 'kill', kind: 'Wolf', n: 3, spawn: { at: 'argos', make: foes('Wolf', 3, 9), near: 30 }, goal: 'Los lobos de Loki rondan Fensalir' },
      ],
    },
    {
      god: 'poseidon', title: 'Los pies más bonitos',
      intro: 'Skaði eligió marido mirando solo los pies. Quería a Baldr y le tocaron los míos, que huelen a sal. Ella odia el mar y yo la montaña: duramos nueve noches en cada sitio. Tráeme conchas a Nóatún y protege mi puerto.',
      reward: 'Vientos de Njörðr: +12% de velocidad', apply: (pl) => { pl.stats.speed *= 1.12; },
      steps: [
        { type: 'collect', items: { concha: 5 }, goal: 'Recoge conchas en la playa' },
        { type: 'reach', spot: 'cove', radius: 9, take: { concha: 5 }, goal: 'Ofrece las conchas en Nóatún, el puerto de los barcos' },
        { type: 'defend', spot: 'cove', radius: 22, time: 45, waves: foes('bandit', 2, 10), every: 15, goal: 'Defiende el puerto de los saqueadores' },
      ],
    },
    {
      god: 'demeter', title: 'La espada que lucha sola',
      intro: 'Di mi espada, la que lucha sola, por casarme con la giganta Gerðr. En el Ragnarök pelearé con un asta de ciervo. Mientras, mi jabalí de oro se ha escapado con unos salvajes. Ah, y tráeme cebada: alguien tiene que hacer cerveza.',
      reward: '3 pociones de salud y 10 óbolos', apply: (pl, g) => { g.inventory.add('salud', 3); g.obols += 10; },
      steps: [
        { type: 'collect', items: { cebada: 5 }, take: { cebada: 5 }, goal: 'Recoge cebada en los campos de Freyr' },
        { type: 'kill', kind: 'Boar', n: 1, spawn: { at: 'gullin', make: foes('Boar', 1, 14), near: 60 }, goal: 'Encuentra a Gullinbursti, el jabalí de cerdas de oro',
          onDone: (g) => g.hud.toast('No era Gullinbursti', 'Era un jabalí corriente, y bastante enfadado. Gullinbursti brilla en la oscuridad; este solo apestaba.', 6) },
        { type: 'kill', kind: 'bandit', n: 3, spawn: { at: 'gullin', make: foes('bandit', 3, 10), near: 50 }, goal: 'Los saqueadores que lo soltaron vuelven a por él' },
      ],
    },
    {
      god: 'athena', title: 'La mano en la boca del lobo',
      intro: 'Los dioses ataron al lobo Fenrir con Gleipnir: un lazo hecho del ruido de los pasos de un gato, la barba de una mujer y el aliento de un pez. Él no se fiaba, y alguien tuvo que poner la mano en su boca como garantía. Fui yo.',
      reward: 'Valor de Týr: parada más fácil y el escudo absorbe más', apply: (pl) => { pl.stats.aegis = true; },
      steps: [
        { type: 'riddle', spot: 'acropolis', radius: 25, goal: 'Responde a Týr en la piedra del Thing',
          question: '«¿Por qué ya no hay ruido de pasos de gato ni barba de mujer?»', options: ['Se gastaron en Gleipnir', 'Nunca existieron', 'Loki los robó'], answer: 0,
          right: '«Se usaron todos para atar al lobo. Por eso los gatos andan en silencio. Las barbas… bueno, alguna queda.»' },
        { type: 'collect', items: { escudo_redondo: 1 }, goal: 'Fabrica un escudo redondo en el taller (T)' },
        { type: 'kill', kind: 'Wolf', n: 4, spawn: { at: 'acropolis', make: foes('Wolf', 4, 14), near: 50 }, goal: 'Los cachorros de Fenrir vienen a vengarse' },
      ],
    },
    {
      god: 'apollo', title: 'El muérdago',
      intro: 'Todos me tiran cosas porque nada me hace daño: es su juego favorito. Pero mi madre dice que un brote de muérdago no juró. Recógelo todo antes de que lo encuentre quien no debe.',
      reward: 'Luz de Baldr: regeneras vida poco a poco', apply: (pl) => { pl.stats.regen += 1.2; },
      steps: [
        { type: 'collect', items: { muerdago: 4 }, take: { muerdago: 4 }, goal: 'Recoge todo el muérdago de Breiðablik' },
        { type: 'talk', to: 'npc:hod', goal: 'Avisa a Höðr, el hermano ciego de Baldr', line: ['Höðr', '«Un hombre amable me ofreció una ramita para que yo también jugara… ¿Era muérdago? Me dijo que se llamaba Loki.»'] },
        { type: 'defend', spot: 'delphi', radius: 20, time: 45, waves: foes('ember', 2, 10), every: 16, goal: 'Protege a Baldr de los hijos de Muspel que manda Loki' },
      ],
    },
    {
      god: 'artemis', title: 'Hacer reír a Skaði',
      intro: 'Los dioses mataron a mi padre. Como compensación pedí marido y que me hicieran reír. Loki lo consiguió atándose una cabra a… mejor no te lo cuento. Antes de reírme, demuestra que sabes cazar en la nieve.',
      reward: 'Puntería de Skaði: +50% daño con arco', apply: (pl) => { pl.stats.bow *= 1.5; },
      steps: [
        { type: 'kill', kind: 'Wolf', n: 3, spawn: { at: 'artemis_spring', make: foes('Wolf', 3, 25), near: 90 }, goal: 'Caza lobos en Þrymheimr' },
        { type: 'collect', items: { arco_tejo: 1 }, goal: 'Fabrica un arco de tejo en el taller (T)' },
        { type: 'reach', spot: 'artemis_spring', radius: 7, night: true, goal: 'Ve al claro helado de noche y mira las auroras',
          onDone: (g) => g.hud.toast('Skaði se ríe', 'No sabes por qué. Quizá por cómo resbalas en el hielo. Pero cuenta.', 5) },
      ],
    },
    {
      god: 'ares', title: 'El martillo',
      intro: 'Una vez el gigante Þrymr me robó el martillo y pidió a Freyja en matrimonio. Me vestí de novia, con velo, y me comí un buey entero en el banquete. Cuando sacaron el martillo para bendecir la boda… En fin. Fórjate uno y demuestra que lo mereces.',
      reward: 'Fuerza de Þórr: +20% de daño cuerpo a cuerpo', apply: (pl) => { pl.stats.melee *= 1.2; },
      steps: [
        { type: 'collect', items: { martillo: 1 }, goal: 'Forja un martillo de guerra en el taller (T)' },
        { type: 'reach', spot: 'bilskirnir', radius: 10, goal: 'Ve a la cueva del trol, al norte de Bilskirnir' },
        { type: 'kill', kind: 'Cyclops', n: 1, spawn: { at: 'bilskirnir', make: foes('Cyclops', 1, 6), near: 40 }, goal: 'Derriba al trol de las montañas' },
      ],
    },
    {
      god: 'aphrodite', title: 'Brísingamen',
      intro: 'Pasé cuatro noches con cuatro enanos para conseguir mi collar, Brísingamen. Loki me lo robó convertido en pulga mientras dormía. Heimdallr se lo quitó peleando como foca. Tráeme ámbar: haré otro, por si acaso.',
      reward: 'Gracia de Freyja: regeneras vida y +20 de vida máxima', apply: (pl) => { pl.stats.regen += 0.8; pl.maxHp += 20; pl.hp = pl.maxHp; },
      steps: [
        { type: 'collect', items: { ambar: 6 }, take: { ambar: 6 }, goal: 'Recoge ámbar en las playas (lágrimas de Freyja, dicen)' },
        { type: 'reach', spot: 'shell', radius: 9, night: true, goal: 'Lleva el ámbar a la orilla de Fólkvangr de noche',
          onDone: (g) => g.hud.toast('Las lágrimas de Freyja', 'Lloró oro rojo buscando a su marido por los mundos. En el mar se volvió ámbar.', 6) },
        { type: 'choice', question: 'Freyja te ofrece elegir. ¿Qué pides?', options: [
          { text: 'Su capa de plumas de halcón', say: ['Freyja asiente', 'Con ella Loki voló hasta el país de los gigantes.'], bonus: { text: 'Planeas un 30% más lejos', apply: (pl) => { pl.stats.glide *= 1.3; } } },
          { text: 'Un sitio en Fólkvangr cuando caigas', say: ['Freyja sonríe', '«Ella elige primero a los caídos; Odín, después.»'], bonus: { text: '+ 2 Manzanas de Iðunn', apply: (pl, g) => g.inventory.add('nectar', 2) } },
        ] },
      ],
    },
    {
      god: 'hephaestus', title: 'Atado con las tripas de su hijo',
      intro: 'Sí, soy Loki. Me tienen atado bajo una serpiente que gotea veneno; mi mujer, Sigyn, lo recoge en un cuenco, y cuando lo vacía la tierra tiembla. Libérame de… vale, no. Pero ayúdame con los hijos de Muspel, que se han vuelto locos.',
      reward: 'Astucia de Loki: tus armas se desgastan la mitad', apply: (pl) => { pl.stats.wear = (pl.stats.wear ?? 1) * 0.5; },
      steps: [
        { type: 'reach', spot: 'anvil', radius: 10, goal: 'Ve a las brasas de Muspelheim' },
        { type: 'kill', kind: 'ember', n: 3, spawn: { at: 'anvil', make: foes('ember', 3, 7), near: 35 }, goal: 'Apaga a los hijos de Muspel' },
        { type: 'collect', items: { acero: 2 }, take: { acero: 2 }, goal: 'Forja 2 barras de acero y entrégaselas (taller, T)' },
      ],
    },
    {
      god: 'hermes', title: 'Gjallarhorn',
      intro: 'Oigo crecer la hierba y la lana de las ovejas. Necesito menos sueño que un pájaro. Cuando llegue el Ragnarök soplaré el Gjallarhorn y lo oirán los nueve mundos. Ayúdame a vigilar el puente esta noche.',
      reward: 'Oído de Heimdallr: +15% de velocidad y 20 óbolos', apply: (pl, g) => { pl.stats.speed *= 1.15; g.obols += 20; },
      steps: [
        { type: 'reach', spot: 'bifrost', radius: 9, goal: 'Ve al extremo del puente Bifröst' },
        { type: 'defend', spot: 'bifrost', radius: 20, time: 50, waves: foes('draugr', 2, 10), every: 16, goal: 'Vigila el puente con Heimdallr' },
        { type: 'riddle', spot: 'bifrost', radius: 12, goal: 'Responde a Heimdallr',
          question: '«¿De qué está hecho el Bifröst?»', options: ['Fuego, aire y agua: es el arcoíris', 'Hielo de Niflheim', 'Huesos de Ymir'], answer: 0,
          right: '«El rojo es fuego: quema a los gigantes que intentan cruzarlo. Aun así, en el Ragnarök se romperá.»' },
      ],
    },
    {
      god: 'dionysus', title: 'Las manzanas que no envejecen',
      intro: 'Loki me sacó de Asgard con engaños y un gigante águila me raptó con mis manzanas. En una tarde, los dioses se volvieron viejos y grises. Recoge manzanas de mi huerto y aguanta: el águila Þjazi vuelve.',
      reward: 'Juventud de Iðunn: +25 de vigor y 3 aguamieles', apply: (pl, g) => { pl.maxStamina += 25; g.inventory.add('vino', 3); },
      steps: [
        { type: 'collect', items: { manzana_idunn: 5 }, take: { manzana_idunn: 5 }, goal: 'Recoge manzanas doradas en el huerto de Iðunn' },
        { type: 'reach', spot: 'orchard', radius: 9, goal: 'Llévalas al cesto de Iðunn' },
        { type: 'defend', spot: 'orchard', radius: 20, time: 45, waves: foes('Harpy', 2, 10), every: 15, goal: 'Defiende el huerto de las aves de Þjazi' },
      ],
    },
    {
      god: 'hades', title: 'Que todo llore',
      intro: 'Baldr está en mi salón. Lo devolveré si todas las cosas del mundo lloran por él. Todas lloraron, menos una giganta en una cueva, Þökk, que dijo «ni vivo ni muerto me sirve de nada». Era Loki, claro. Baja y escucha a mis muertos.',
      reward: 'Bendición de Hel: +40 de vida máxima y 20 óbolos', apply: (pl, g) => { pl.maxHp += 40; pl.hp = pl.maxHp; g.obols += 20; },
      steps: [
        { type: 'collect', items: { flor_hel: 4 }, take: { flor_hel: 4 }, goal: 'Recoge flores de Helheim' },
        { type: 'pay', spot: 'hadesGate', radius: 8, n: 3, night: true, goal: 'Paga 3 óbolos a Móðguðr en el puente de Gjöll (de noche)' },
        { type: 'kill', kind: 'shade', n: 4, spawn: { at: 'hadesGate', make: foes('shade', 4, 6), near: 40 }, goal: 'Las almas de Helheim no te dejan salir' },
      ],
    },
  ];

  const SIDE = [
    {
      npc: 'volva', title: 'La profecía de la vidente',
      intro: '¿Queréis saber más, o qué? Lo vi todo: el lobo que se traga el sol, el barco hecho con uñas de muertos, el mundo hundiéndose en el mar… y volviendo a salir, verde. Tráeme hierbas para el trance.',
      reward: '+10% daño con todo y 2 Manzanas de Iðunn', apply: (pl, g) => { pl.stats.melee *= 1.1; pl.stats.bow *= 1.1; g.inventory.add('nectar', 2); },
      done: 'Después del fin, dos humanos, Líf y Lífþrasir, saldrán de un bosque donde se escondieron. Todo empezará otra vez. Como tú.',
      steps: [
        { type: 'collect', items: { brezo: 3, bayas: 3 }, take: { brezo: 3, bayas: 3 }, goal: 'Reúne 3 de brezo y 3 de bayas para el trance' },
        { type: 'riddle', spot: 'npc:volva', radius: 8, goal: 'Escucha a la vidente',
          question: '«¿Qué barco llevará a los muertos al último combate?»', options: ['Naglfar, hecho de uñas de muertos', 'Skíðblaðnir, el de Freyr', 'Hringhorni, el de Baldr'], answer: 0,
          right: '«Naglfar. Por eso se cortan las uñas a los muertos: para que tarde más en terminarse.»' },
      ],
    },
    {
      npc: 'sigurd', title: 'El tesoro de Fáfnir',
      intro: 'Maté al dragón Fáfnir desde un foso, clavándole la espada en la tripa. Me quemé el dedo asando su corazón, me lo chupé, y desde entonces entiendo a los pájaros. Me dicen que su oro está maldito. Y que los draugar lo guardan.',
      reward: 'Cota de Sigurðr y 25 óbolos', apply: (pl, g) => { g.inventory.add('cota_sigurd', 1); g.obols += 25; },
      done: 'El anillo Andvaranaut trae desgracia a quien lo lleva. Quédatelo tú. No, en serio, quédatelo.',
      steps: [
        { type: 'collect', items: { ulfberht: 1 }, goal: 'Forja una espada vikinga en el taller (T)' },
        { type: 'kill', kind: 'draugr', n: 4, spawn: { at: 'haugr', make: foes('draugr', 4, 8), near: 40 }, goal: 'Acaba con los draugar del túmulo' },
        { type: 'collect', items: { anillo: 1 }, spot: 'haugr', place: 'anillo', goal: 'Recoge el anillo del túmulo' },
      ],
    },
    {
      npc: 'hod', title: 'La venganza de Váli',
      intro: 'Yo lancé el muérdago. No veía nada; Loki guiaba mi mano. Odín tuvo un hijo, Váli, solo para vengarse de mí: creció en un día. Dicen que viene esta noche. No quiero huir, pero tampoco quiero morir sin entender.',
      reward: '30 óbolos y 3 pociones de salud', apply: (pl, g) => { g.obols += 30; g.inventory.add('salud', 3); },
      done: 'Después del fin, Baldr y yo volveremos juntos. Eso dice la vidente. Ojalá él también lo sepa.',
      steps: [
        { type: 'choice', question: 'Höðr pregunta: «¿Qué debo hacer?»', options: [
          { text: 'Esconderle hasta que pase la noche', say: ['Höðr se esconde', 'Pero alguien viene igualmente…'],
            then: [{ type: 'defend', spot: 'npc:hod', radius: 16, time: 40, waves: foes('draugr', 2, 10), every: 14, goal: 'Protege a Höðr toda la noche' }] },
          { text: 'Decirle que la culpa fue de Loki', say: ['Höðr asiente', '«Entonces que lo sepa Odín.» Ve a contarlo.'],
            then: [{ type: 'talk', to: 'god:zeus', goal: 'Cuéntale a Odín la verdad', line: ['Odín', '«Lo sé. Lo sé todo. Saberlo no cambia nada.»'] }] },
        ] },
        { type: 'talk', to: 'npc:hod', goal: 'Vuelve con Höðr', line: ['Höðr', '«Gracias. Sea lo que sea que haya pasado, lo he oído contigo al lado.»'] },
      ],
    },
  ];

  const spots = ({ near }) => ({
    gullin: near('demeter', 110),
    bilskirnir: near('ares', 120, 0.85),
    bifrost: near('hermes', 80),
    orchard: near('dionysus', 80),
    haugr: near('ares', 90),
  });

  const markers = (q, { scene }) => {
    const S = q.spots;
    questMarker(scene, S.bifrost, 'stone', 0xff70d0);
    questMarker(scene, S.orchard, 'ring', 0xffd060);
    questMarker(scene, S.haugr, 'cairn', 0x70b0ff);
    questMarker(scene, S.bilskirnir, 'arch', 0x9ad0ff);
    questMarker(scene, S.argos, 'ring', 0xc0d8ff);
  };

  return { QUESTS, SIDE, spots, markers };
}
