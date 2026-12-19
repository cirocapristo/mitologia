import { questMarker } from './questMarkers.js';

// Misiones de Roma: mismos tipos de paso que las griegas (ver game/Quests.js).
// Las claves de región son las internas (zeus = Júpiter, apollo = Vesta…).
export default function romanQuests({ foes }) {
  const QUESTS = [
    {
      god: 'zeus', title: 'Júpiter Óptimo Máximo',
      intro: 'Sube al Capitolio, a mi templo. Desde allí Roma juraba, triunfaba y despeñaba traidores por la Roca Tarpeya. Veremos si eres de los primeros o de los últimos.',
      reward: 'Favor de Júpiter: +40 de vigor', apply: (pl) => { pl.maxStamina += 40; pl.stamina = pl.maxStamina; },
      steps: [
        { type: 'reach', spot: 'olympus', radius: 14, goal: 'Sube al templo de Júpiter en el Capitolio',
          onDone: (g) => g.hud.toast('Los auspicios', 'Un augur mira el vuelo de las aves. «Malas señales: vienen las harpías de Celeno.»', 6) },
        { type: 'defend', spot: 'olympus', radius: 24, time: 60, waves: foes('Harpy', 2, 12), every: 18, goal: 'Defiende el Capitolio de las harpías' },
        { type: 'riddle', spot: 'olympus', radius: 18, goal: 'Responde a Júpiter en su templo',
          question: '«¿Quién salvó el Capitolio cuando los galos subían de noche?»', options: ['Las ocas de Juno', 'Los perros de guardia', 'Rómulo en persona'], answer: 0,
          right: '«Las ocas sagradas graznaron y despertaron a Manlio. Los perros dormían. Desde entonces, cada año, a los perros les va peor en la procesión.»' },
      ],
    },
    {
      god: 'hera', title: 'Las ocas del Capitolio',
      intro: 'Mis ocas sagradas salvaron Roma; las plumas que pierden son mías. Tráeme cinco. Y luego guarda mi santuario: los latrones creen que una diosa no vigila de noche.',
      reward: 'Favor de Juno: +30 de vida máxima', apply: (pl) => { pl.maxHp += 30; pl.hp = pl.maxHp; },
      steps: [
        { type: 'collect', items: { pluma_oca: 5 }, goal: 'Recoge plumas de oca en los prados de Juno' },
        { type: 'reach', spot: 'argos', radius: 6, night: true, take: { pluma_oca: 5 }, goal: 'Lleva las plumas al santuario de Juno Moneta (de noche)',
          onDone: (g) => g.hud.toast('Juno Moneta: «la que avisa»', 'En su templo se acuñaba la moneda: de ahí viene «moneda». Y ahí llegan los ladrones.', 6) },
        { type: 'kill', kind: 'bandit', n: 3, spawn: { at: 'argos', make: foes('bandit', 3, 9), near: 30 }, goal: 'Echa a los latrones del santuario' },
      ],
    },
    {
      god: 'poseidon', title: 'Quos ego…',
      intro: 'Juno soltó los vientos de Eolo contra la flota de Eneas sin pedirme permiso. En MI mar. Llévame cinco conchas a la cala y aguanta: los vientos aún no saben que han perdido.',
      reward: 'Caballos de Neptuno: +12% de velocidad', apply: (pl) => { pl.stats.speed *= 1.12; },
      steps: [
        { type: 'collect', items: { concha: 5 }, goal: 'Recoge conchas en la playa' },
        { type: 'reach', spot: 'cove', radius: 9, take: { concha: 5 }, goal: 'Ofrece las conchas en la cala de Neptuno',
          onDone: (g) => g.hud.toast('«¡Quos ego…!»', 'Neptuno empieza la amenaza y no la termina: Virgilio la dejó a medias y así se quedó.', 6) },
        { type: 'defend', spot: 'cove', radius: 22, time: 45, waves: foes('Harpy', 2, 10), every: 15, goal: 'Aguanta en la orilla mientras amaina' },
      ],
    },
    {
      god: 'demeter', title: 'Cereales',
      intro: 'De mi nombre viene «cereal». Tráeme trigo, cinco espigas, y luego ve a la boca del Averno: mi hija Proserpina está abajo y quiero saber si come.',
      reward: '3 pociones de salud y 10 óbolos', apply: (pl, g) => { g.inventory.add('salud', 3); g.obols += 10; },
      steps: [
        { type: 'collect', items: { trigo: 5 }, goal: 'Recoge trigo en los campos de Ceres' },
        { type: 'reach', spot: 'hadesGate', radius: 9, goal: 'Llama a Proserpina en la boca del Averno',
          onDone: (g) => g.hud.toast('Una voz desde la grieta', '«Seis granos de granada. Dile a mi madre que vuelvo en primavera.»', 6) },
        { type: 'choice', question: 'Proserpina tiene hambre. ¿Qué le dejas?', options: [
          { text: 'Una espiga de trigo', needs: { trigo: 1 }, say: ['Proserpina sonríe', '«Sabe a casa.» Ceres lo notará.'], bonus: { text: '+ una ambrosía', apply: (pl, g) => g.inventory.add('nectar', 1) } },
          { text: 'Nada: que no coma nada más de abajo', say: ['Sensato', 'Con seis granos ya hubo bastante lío.'] },
        ] },
      ],
    },
    {
      god: 'athena', title: 'La lechuza de Minerva',
      intro: 'Mi lechuza vigila desde lo alto de mi templo. Encuéntrala. Después demuéstrame que piensas antes de golpear, y luego que sabes golpear: fórjate un scutum.',
      reward: 'Égida de Minerva: parada más fácil y el escudo absorbe más', apply: (pl) => { pl.stats.aegis = true; },
      steps: [
        { type: 'reach', spot: 'owl', radius: 3.5, goal: 'Encuentra la lechuza en lo alto del templo de Minerva' },
        { type: 'riddle', spot: 'acropolis', radius: 25, goal: 'Responde a Minerva ante su templo',
          question: '«¿Cuál de estos inventos protegía mejor a un legionario en formación?»', options: ['La testudo (la tortuga)', 'La falange', 'El carro de guerra'], answer: 0,
          right: '«Escudos arriba y a los lados, como un caparazón. La falange es cosa de griegos; los carros, de bárbaros con prisa.»' },
        { type: 'collect', items: { scutum: 1 }, goal: 'Fabrica un scutum en el taller (T)' },
      ],
    },
    {
      god: 'apollo', title: 'El fuego que no se apaga',
      intro: 'Mi fuego ardió mil años en el Foro. Si se apagaba, era un desastre para Roma. Tráeme leña y laurel, y no dejes que nada lo apague esta noche.',
      reward: 'Hogar de Vesta: regeneras vida poco a poco y el mapa entero revelado',
      apply: (pl, g) => { pl.stats.regen += 1; g.map.revealAll(); },
      steps: [
        { type: 'collect', items: { madera: 5, laurel: 3 }, take: { madera: 5, laurel: 3 }, goal: 'Reúne leña (5 maderas) y 3 hojas de laurel' },
        { type: 'defend', spot: 'delphi', radius: 20, time: 50, waves: foes('shade', 2, 10), every: 16, goal: 'Guarda el fuego de Vesta de los lémures' },
        { type: 'riddle', spot: 'delphi', radius: 12, goal: 'Responde a Vesta junto a su fuego',
          question: '«¿Cuántos años servía una vestal antes de poder marcharse?»', options: ['Treinta', 'Cinco', 'Toda la vida'], answer: 0,
          right: '«Diez aprendiendo, diez sirviendo, diez enseñando. Luego podían casarse. Casi ninguna quiso.»' },
      ],
    },
    {
      god: 'artemis', title: 'El rey del bosque',
      intro: 'En mi lago de Nemi el sacerdote es un esclavo fugado que mató al anterior. Duerme con la espada en la mano, porque el siguiente vendrá a por él. Antes, limpia mi bosque de lobos.',
      reward: 'Puntería de Diana: +50% daño con arco', apply: (pl) => { pl.stats.bow *= 1.5; },
      steps: [
        { type: 'kill', kind: 'Wolf', n: 3, spawn: { at: 'artemis_spring', make: foes('Wolf', 3, 25), near: 90 }, goal: 'Caza lobos en el bosque de Diana' },
        { type: 'reach', spot: 'artemis_spring', radius: 7, night: true, goal: 'Ve al lago de Nemi (de noche)',
          onDone: (g) => g.hud.toast('El espejo de Diana', 'La luna se refleja entera en el lago. Junto al árbol sagrado espera el rex Nemorensis, espada en mano.', 6) },
        { type: 'choice', question: 'El rey del bosque te mira. «¿Vienes a por mi puesto?»', options: [
          { text: 'No: dejar una ofrenda y marcharte', say: ['El rey baja la espada', '«Entonces dormiré esta noche.» Diana aprueba la piedad.'], bonus: { text: '+20 de vida máxima', apply: (pl) => { pl.maxHp += 20; pl.hp = pl.maxHp; } } },
          { text: 'Retarle por la rama sagrada', say: ['Así se hacía en Nemi', 'Pero el rey tiene amigos en el bosque…'],
            then: [{ type: 'kill', kind: 'bandit', n: 3, spawn: { at: 'artemis_spring', make: foes('bandit', 3, 8), near: 40 }, goal: 'Vence a los guardias del rey del bosque' }],
            bonus: { text: '+ 25 óbolos', apply: (pl, g) => { g.obols += 25; } } },
        ] },
      ],
    },
    {
      god: 'ares', title: 'Hijos de la loba',
      intro: 'Soy el padre de Rómulo y Remo. Una loba los amamantó en la cueva del Lupercal. Ve allí y aguanta como un legionario. Luego hazte con un gladius: con los puños no se funda una ciudad.',
      reward: 'Furia de Marte: +20% de daño cuerpo a cuerpo', apply: (pl) => { pl.stats.melee *= 1.2; },
      steps: [
        { type: 'reach', spot: 'lupercal', radius: 8, goal: 'Busca la cueva del Lupercal',
          onDone: (g) => g.hud.toast('El Lupercal', 'Huellas de loba y de dos niños descalzos. Y algo más reciente: lémures, que no saben que Roma ya está fundada.', 5) },
        { type: 'kill', kind: 'spartos', n: 5, spawn: { at: 'lupercal', make: foes('spartos', 5, 8), near: 40 }, goal: 'Acaba con los lémures del Lupercal' },
        { type: 'collect', items: { gladius: 1 }, goal: 'Forja un gladius en el taller (T)' },
      ],
    },
    {
      god: 'aphrodite', title: 'La madre de Eneas',
      intro: 'Soy la madre de Eneas y, por él, abuela de Roma entera. Mi hijo está en la costa buscando algo que perdió en Troya. Ayúdale y luego tráeme mirto, que es mi planta.',
      reward: 'Gracia de Venus: regeneras vida poco a poco', apply: (pl) => { pl.stats.regen += 1.2; },
      steps: [
        { type: 'talk', to: 'npc:eneas', goal: 'Habla con Eneas en la costa', line: ['Eneas', '«Saqué a mi padre a hombros de Troya en llamas, con los penates en sus manos. Los perdí en el naufragio.»'] },
        { type: 'collect', items: { penates: 1 }, spot: 'shell', place: 'penates', goal: 'Encuentra los penates de Troya donde nació Venus' },
        { type: 'collect', items: { mirto: 5 }, goal: 'Recoge mirto para Venus' },
      ],
    },
    {
      god: 'hephaestus', title: 'Las armas de Eneas',
      intro: 'Venus me pidió que forjara las armas de Eneas y lo hice: en su escudo grabé toda la historia de Roma antes de que pasara. Ahora mis autómatas se han rebelado en la fragua. Arréglalo y aprende a trabajar el hierro.',
      reward: 'Fragua de Vulcano: tus armas se desgastan la mitad', apply: (pl) => { pl.stats.wear = (pl.stats.wear ?? 1) * 0.5; },
      steps: [
        { type: 'reach', spot: 'anvil', radius: 10, goal: 'Ve a la fragua de Vulcano' },
        { type: 'kill', kind: 'automaton', n: 3, spawn: { at: 'anvil', make: foes('automaton', 3, 7), near: 35 }, goal: 'Apaga a los autómatas rebeldes' },
        { type: 'collect', items: { hierro: 6 }, take: { hierro: 6 }, goal: 'Lleva 6 de hierro a Vulcano (rompe rocas)' },
      ],
    },
    {
      god: 'hermes', title: 'Las dos caras',
      intro: 'Mis puertas se abren en la guerra y se cierran en la paz. Augusto presumía de haberlas cerrado. Ve a mi arco y responde a mis dos caras: una mira atrás y otra adelante.',
      reward: 'Bendición de Jano: +15% de velocidad y 20 óbolos', apply: (pl, g) => { pl.stats.speed *= 1.15; g.obols += 20; },
      steps: [
        { type: 'collect', items: { verbena: 3 }, goal: 'Recoge verbena (la hierba de los embajadores)' },
        { type: 'riddle', spot: 'janus', radius: 9, take: { verbena: 3 }, goal: 'La cara que mira atrás, en las puertas de Jano',
          question: '«¿Qué mes lleva mi nombre?»', options: ['Enero (Ianuarius)', 'Junio', 'Marzo'], answer: 0,
          right: '«Enero: la puerta del año. Junio es de Juno y marzo de Marte. Y el año empezaba en marzo, por cierto, hasta que llegué yo.»' },
        { type: 'riddle', spot: 'janus', radius: 9, goal: 'La cara que mira adelante',
          question: '«Abiertas o cerradas: ¿cómo deben estar mis puertas para que haya paz?»', options: ['Cerradas', 'Abiertas', 'Entornadas'], answer: 0,
          right: '«Cerradas, para que la paz no se escape. En mil años pasó tres veces. Ahora ábrelas tú… por última vez.»' },
      ],
    },
    {
      god: 'dionysus', title: 'Bacanal',
      intro: 'El Senado prohibió mis fiestas y persiguió a siete mil de mis fieles. ¡Siete mil! Tráeme uvas y monta una bacanal decente en mi claro. Si viene alguien a cortarla, que se arrepienta.',
      reward: 'Fervor de Baco: +25 de vigor y 3 vinos', apply: (pl, g) => { pl.maxStamina += 25; g.inventory.add('vino', 3); },
      steps: [
        { type: 'collect', items: { uvas: 6, hiedra: 2 }, take: { uvas: 6, hiedra: 2 }, goal: 'Reúne 6 racimos de uvas y 2 de hiedra' },
        { type: 'reach', spot: 'bacanal', radius: 9, night: true, goal: 'Prepara la bacanal en el claro de Baco (de noche)' },
        { type: 'defend', spot: 'bacanal', radius: 20, time: 45, waves: foes('bandit', 2, 10), every: 15, goal: '¡Que no corten la fiesta!' },
      ],
    },
    {
      god: 'hades', title: 'Facilis descensus Averno',
      intro: 'Bajar es fácil; volver, no. Eneas entró en mi reino con una rama dorada que la Sibila le hizo buscar. Haz lo mismo, paga al barquero y escucha a los muertos.',
      reward: 'Bendición de Plutón: +40 de vida máxima y 20 óbolos', apply: (pl, g) => { pl.maxHp += 40; pl.hp = pl.maxHp; g.obols += 20; },
      steps: [
        { type: 'collect', items: { rama_dorada: 1 }, spot: 'bough', place: 'rama_dorada', goal: 'Busca la rama dorada en el bosque del Averno' },
        { type: 'pay', spot: 'hadesGate', radius: 8, n: 3, night: true, goal: 'Paga 3 óbolos a Caronte en el Averno (de noche)' },
        { type: 'kill', kind: 'shade', n: 4, spawn: { at: 'hadesGate', make: foes('shade', 4, 6), near: 40 }, goal: 'Los lémures no te quieren de vuelta: abre paso' },
      ],
    },
  ];

  const SIDE = [
    {
      npc: 'eneas', title: 'Arma virumque',
      intro: 'Canto las armas y al hombre… bueno, Virgilio canta. Yo solo intento llegar al Lacio. Los latrones han asaltado a mis troyanos en la costa: necesito un pilum y alguien que lo sepa lanzar.',
      reward: '25 óbolos y una ambrosía', apply: (pl, g) => { g.obols += 25; g.inventory.add('nectar', 1); },
      done: 'Algún día mis descendientes fundarán Roma. Rómulo, se llamará. Espero que se lleve bien con su hermano.',
      steps: [
        { type: 'collect', items: { pilum: 1 }, goal: 'Forja un pilum en el taller (T)' },
        { type: 'kill', kind: 'bandit', n: 4, spawn: { at: 'cove', make: foes('bandit', 4, 10), near: 45 }, goal: 'Echa a los latrones de la playa' },
      ],
    },
    {
      npc: 'sibila', title: 'Los libros sibilinos',
      intro: 'Le ofrecí nueve libros de profecías a Tarquinio. Le pareció caro. Quemé tres y le pedí lo mismo por seis. Quemé otros tres. Compró los últimos tres por el precio de nueve. ¿Tú qué harías?',
      reward: '+20% de daño con todo y 2 ambrosías', apply: (pl, g) => { pl.stats.melee *= 1.1; pl.stats.bow *= 1.1; g.inventory.add('nectar', 2); },
      done: 'Apolo me dio tantos años como granos de arena cabían en mi mano. Olvidé pedir juventud. No lo olvides tú.',
      steps: [
        { type: 'choice', question: '«Nueve libros por 30 óbolos. ¿Los compras?»', options: [
          { text: 'Pagar los 30 óbolos ahora', obols: 30, say: ['La Sibila se sorprende', '«Más listo que un rey.» Te deja leer los nueve.'], bonus: { text: '+ 15 de vida máxima', apply: (pl) => { pl.maxHp += 15; pl.hp = pl.maxHp; } } },
          { text: 'Regatear, como Tarquinio', say: ['La Sibila quema tres libros', '«Ahora seis por el mismo precio. Ve a buscar la rama de sus sombras y hablamos.»'],
            then: [{ type: 'kill', kind: 'shade', n: 3, spawn: { at: 'hadesGate', make: foes('shade', 3, 6), near: 40 }, goal: 'Acaba con las sombras que leen por encima de tu hombro' }] },
        ] },
        { type: 'talk', to: 'npc:sibila', goal: 'Vuelve con la Sibila', line: ['La Sibila', '«Las profecías no se leen: se descifran. Y siempre tarde.»'] },
      ],
    },
    {
      npc: 'cincinato', title: 'El arado y la espada',
      intro: 'Me sacaron del arado para hacerme dictador. Salvé Roma en dieciséis días y volví a mi campo. Ahora los jabalíes me destrozan el trigo. Esto ya no lo arregla el Senado.',
      reward: 'Armadura de legionario (lorica hamata) y 15 óbolos', apply: (pl, g) => { g.inventory.add('lorica_hamata', 1); g.obols += 15; },
      done: 'El poder se devuelve. Pocos lo hacen. Por eso hay ciudades en Estados Unidos que se llaman como yo.',
      steps: [
        { type: 'kill', kind: 'Boar', n: 1, spawn: { at: 'cincinnatus', make: foes('Boar', 1, 12), near: 50 }, goal: 'Mata al jabalí que destroza los campos' },
        { type: 'collect', items: { trigo: 4 }, take: { trigo: 4 }, goal: 'Ayuda con la cosecha: 4 espigas de trigo' },
      ],
    },
  ];

  const spots = ({ near }) => ({
    lupercal: near('ares', 110, 0.85),
    janus: near('hermes', 80),
    bacanal: near('dionysus', 90),
    bough: near('hades', 130),
    cincinnatus: near('demeter', 90),
  });

  const markers = (q, { scene }) => {
    const S = q.spots;
    questMarker(scene, S.lupercal, 'arch', 0xff7040);
    questMarker(scene, S.janus, 'arch', 0xffd070);
    questMarker(scene, S.bacanal, 'ring', 0xc060ff);
    questMarker(scene, S.bough, 'stone', 0xffd040);
    questMarker(scene, S.argos, 'cairn', 0xffc070);
  };

  return { QUESTS, SIDE, spots, markers };
}
