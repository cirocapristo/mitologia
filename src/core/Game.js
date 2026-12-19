import * as THREE from 'three';
import { Aurora } from '../world/Aurora.js';
import { ItemDrop } from '../combat/ItemDrop.js';
import { CONFIG } from '../config.js';
import { Input } from './Input.js';
import { Renderer } from './Renderer.js';
import { CameraRig } from './CameraRig.js';
import { Effects } from './Effects.js';
import { Physics } from '../physics/Physics.js';
import { Terrain } from '../world/Terrain.js';
import { Sea } from '../world/Sea.js';
import { Props } from '../world/Props.js';
import { Grass } from '../world/Grass.js';
import { Encounters } from '../world/encounters.js';
import { Player } from '../actors/Player.js';
import { Spartos } from '../actors/Spartos.js';
import { Pickup } from '../combat/Pickup.js';
import { Hud } from '../ui/Hud.js';
import { MapView } from '../ui/MapView.js';
import { regionAt, blendColor, blendScalar } from '../world/regions.js';
import { Chests } from '../world/Chests.js';
import { Gatherables } from '../world/Gatherables.js';
import { Lava } from '../world/Lava.js';
import { Inventory } from '../game/Inventory.js';
import { Quests } from '../game/Quests.js';
import { ITEMS } from '../game/items.js';
import { HEROES, CLOTH_COLORS } from '../game/heroes.js';
import { Pegasus } from '../actors/Pegasus.js';
import { renderWeaponIcons } from '../ui/weaponIcons.js';
import { Fauna } from '../world/Fauna.js';
import { Parthenon } from '../world/Parthenon.js';
import { Ambience } from '../world/Ambience.js';
import { Options, applySettings, loadSettings } from '../ui/Options.js';
import { DayNight } from '../world/DayNight.js';
import { Weather } from '../world/Weather.js';
import { Building } from '../world/Building.js';
import { renderCraftIcons } from '../ui/weaponIcons.js';
import { Workshop } from '../ui/Workshop.js';
import { NPCs } from '../world/NPCs.js';
import { Story } from '../game/Story.js';
import { Decor } from '../world/Decor.js';
import { Nature } from '../world/Nature.js';
import { RegionDecor } from '../world/RegionDecor.js';
import { REALM, REALM_ID, IS_GREEK } from '../realms/realm.js';

// Núcleo: física a paso fijo, render interpolado, y las reglas del juego
// (botín, muerte, efectos de combate, detalles mitológicos).
export class Game {
  constructor(container) {
    this.renderer = new Renderer(container);
    this.input = new Input(this.renderer.renderer.domElement);
    this.physics = new Physics();
    this.cameraRig = new CameraRig(this.renderer.camera, this);
    this.hud = new Hud(document.getElementById('ui'), this.renderer.camera);
    applySettings(this, loadSettings()); // opciones guardadas (volumen, ratón, calidad…)
    this.options = new Options(this, this.hud.el.start);
    this.effects = new Effects(this.renderer.scene);
    this.debug = CONFIG.debug;

    this.actors = new Set();
    this.projectiles = [];
    this.pickups = [];
    this.obols = 3;
    this.flags = {};
    this.hitStopT = 0;
    this.respawnDelay = 0;
    this.accumulator = 0;
    this.lastTime = 0;
    this.fps = 60;
    this.paused = true;
    this.mapOpen = false;
    this.discoveredRegions = new Set();
    this.region = null;
    this.curseT = 0;
    this._fogColor = new THREE.Color();
    this.ITEMS = ITEMS;
    this.interactable = null;

    this.hud.onStart(() => this.input.requestLock());
    document.addEventListener('pointerlockchange', () => {
      this.paused = !this.input.locked;
      if (this.workshop?.open) return; // en el taller se usa el ratón: sin pantalla de pausa
      if (this.endingOpen || this.story?.portal?.entering) return; // final / viaje: tienen su propia pantalla
      this.hud.showStart(this.paused, this.started ? 'PAUSA · HAZ CLIC PARA SEGUIR' : undefined);
      if (!this.paused && !this.started) {
        this.started = true;
        this.story.begin();
      }
    });
  }

  // Precompila los shaders de todo lo que puede aparecer (cada material nuevo
  // cuesta una compilación; hacerla al jugar provoca tirones de segundos).
  // Se crea un ejemplar de cada enemigo con cada adorno, se compila y se borra.
  async warmUp() {
    const { Wolf } = await import('../actors/Wolf.js');
    const { Centaur } = await import('../actors/Centaur.js');
    const { Harpy } = await import('../actors/Harpy.js');
    const { Cyclops } = await import('../actors/Cyclops.js');
    const { Minotaur } = await import('../actors/Minotaur.js');
    const { Boar } = await import('../actors/Boar.js');
    const { Gorgon } = await import('../actors/Gorgon.js');
    const { adorn } = await import('../actors/regionGear.js');
    const { REGIONS } = await import('../world/regions.js');
    const x = this.spawnPoint.x, z = this.spawnPoint.z + 6;
    const temp = [
      new Wolf(this, x, z), new Wolf(this, x, z, null, { alpha: true }), new Centaur(this, x, z), new Harpy(this, x, z),
      new Spartos(this, x, z, { emerge: false }), new Spartos(this, x, z, { emerge: false, variant: 'shade' }),
      new Spartos(this, x, z, { emerge: false, variant: 'automaton' }), new Spartos(this, x, z, { emerge: false, variant: 'bandit' }),
      new Cyclops(this, x, z), new Minotaur(this, x, z), new Boar(this, x, z), new Gorgon(this, x, z),
    ];
    REGIONS.forEach((r, i) => adorn(temp[i % temp.length], r.id));
    for (const a of temp) { a.adorned = null; a.sync(1); }
    const stone = new THREE.Mesh(this.nature.stoneGeo, this.nature.stoneMat);
    stone.position.set(x, -50, z);
    this.renderer.scene.add(stone);
    const cam = this.renderer.camera;
    cam.position.set(x, this.spawnPoint.y + 3, z + 12);
    cam.lookAt(x, this.spawnPoint.y, z);
    // Síncrono: cada shader cuesta 20-80 ms; compileAsync se queda esperando sin necesidad.
    this.renderer.renderer.compile(this.renderer.scene, cam);
    this.renderer.render(); // y una pasada real: sombras y posprocesado
    for (const a of temp) a.destroy();
    stone.removeFromParent();
  }

  build() {
    const { spawn } = CONFIG.world;
    this.terrain = new Terrain(this);
    this.sea = new Sea(this.renderer.scene, this.terrain);
    this.props = new Props(this, this.terrain);
    this.grass = new Grass(this.renderer.scene, this.terrain);
    this.lava = new Lava(this.renderer.scene, this.terrain);
    this.inventory = new Inventory(this);
    this.npcs = new NPCs(this);
    this.quests = new Quests(this);
    this.quests.init();
    this.gatherables = new Gatherables(this);
    this.chests = new Chests(this);
    this.story = new Story(this);

    this.spawnPoint = { x: spawn.x, y: this.terrain.heightAt(spawn.x, spawn.z) + 1.2, z: spawn.z };
    this.player = new Player(this, this.spawnPoint.x, this.spawnPoint.y, this.spawnPoint.z);
    this.player.yaw = Math.PI; // mirando al norte, hacia el Olimpo
    this.player.applyArmor();
    this.pegasus = new Pegasus(this);
    this.cameraRig.snapTo(this.spawnPoint);

    this.encounters = new Encounters(this);
    this.decor = new Decor(this);
    if (IS_GREEK) this.parthenon = new Parthenon(this); // cerca del altar de Zeus (solo en Grecia)
    this.nature = new Nature(this);
    this.regionDecor = new RegionDecor(this);
    this.fauna = new Fauna(this); // mariposas y pájaros
    this.weather = new Weather(this); // tormentas de Zeus y arcoíris de Iris
    this.daynight = new DayNight(this); // sol, luna, estrellas y constelaciones
    if (REALM_ID === 'norse') this.aurora = new Aurora(this); // auroras boreales de noche
    this.ambience = new Ambience(this); // sonido ambiente, luciérnagas, lechuza, delfines, huellas…
    this.building = new Building(this); // construir a la griega (B)
    this.workshop = new Workshop(this, this.hud.el.root); // taller de 3×3 (T)
    this.player.motor.controller.setCharacterMass?.(80);
    this.map = new MapView(this, this.hud.el.mini, this.hud.el.mapCanvas);
    this.quests.refresh();
    this.physics.step(); // inicializa estructuras de consulta antes del primer frame
    for (const a of this.actors) a.snapshot();
  }

  // Pantalla de elección de héroe, antes de entrar en el mundo.
  openSelect() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('mythos.hero')) ?? {}; } catch { /* sin guardado */ }
    const i = Math.max(0, HEROES.findIndex((h) => h.id === saved.id));
    const state = { i, cloth: saved.cloth ?? null, cape: saved.cape ?? null };
    const apply = () => this.player.setHero(HEROES[state.i], { cloth: state.cloth, cape: state.cape });
    apply();
    this.selecting = true;
    this.selectYaw = 0;
    this.hud.openSelect(HEROES, CLOTH_COLORS, state, apply, () => {
      this.selecting = false;
      this.hud.setWeaponIcons(renderWeaponIcons(HEROES[state.i].look.model));
      // Iconos 3D de materiales, herramientas, flechas y piezas de construcción.
      const ci = renderCraftIcons();
      for (const [id, url] of Object.entries(ci.items)) if (ITEMS[id]) ITEMS[id].img = url;
      this.building.icons = ci.pieces;
      this.hud._game = this;
      this.hud.refreshWeapons(this);
      localStorage.setItem('mythos.hero', JSON.stringify({ id: HEROES[state.i].id, cloth: state.cloth, cape: state.cape }));
      this.input.requestLock();
      setTimeout(() => this.hud.toast(...(REALM.welcome ?? ['Sin armas', 'Llegas a la isla con las manos vacías. Golpea árboles y rocas a puñetazos para sacar madera, piedra y pedernal, y fabrica tus armas en el taller (T).']), 9), 4000);
    });
  }

  // Cámara de retrato durante la selección: de frente, con el héroe a la derecha.
  selectCamera(dt) {
    this.selectYaw += this.hud.selectDrag;
    this.selectT = (this.selectT ?? 0) + dt;
    this.hud.selectDrag = 0;
    const pp = this.player.object3d.position, cam = this.renderer.camera;
    const a = this.player.yaw + this.selectYaw + Math.sin(this.selectT * 0.3) * 0.35;
    const fx = Math.sin(a), fz = Math.cos(a), rx = fz, rz = -fx; // delante y derecha de la cámara
    const side = -0.65; // desplazar el encuadre: héroe a la derecha de la pantalla
    cam.position.set(pp.x + fx * 2.8 + rx * side, pp.y + 0.4, pp.z + fz * 2.8 + rz * side);
    cam.lookAt(pp.x + rx * side, pp.y + 0.1, pp.z + rz * side);
  }

  start() {
    this.renderer.renderer.setAnimationLoop((t) => this.frame(t));
  }

  frame(timeMs) {
    const time = timeMs / 1000;
    const frameDt = Math.min(time - (this.lastTime || time), 0.25);
    this.lastTime = time;
    if (frameDt > 0) this.fps += (1 / frameDt - this.fps) * 0.05;

    const { fixedDt, maxSubSteps } = CONFIG.physics;
    // Menús (mapa, zurrón, diálogos): paran la simulación pero siguen leyendo teclas.
    const hud = this.hud, inp = this.input;
    const ws = this.workshop;
    const menuBefore = this.mapOpen || hud.invOpen || hud.dialogOpen || ws.open;
    if (ws.open && inp.pressed.size) {
      if (inp.wasPressed('workshop') || inp.wasPressed('close') || inp.wasPressed('inventory')) ws.toggle(false);
      inp.pressed.clear();
      inp.released.clear();
    } else if (!this.paused && inp.pressed.size) {
      if (inp.wasPressed('workshop') && !hud.dialogOpen && !this.mapOpen && !this.player.dead) {
        if (hud.invOpen) hud.toggleInventory(false, this);
        if (this.building.active) this.building.toggle(false);
        ws.toggle(true);
      } else if (hud.dialogOpen) {
        if (inp.wasPressed('interact') || inp.wasPressed('jump') || inp.wasPressed('attack')) hud.closeDialog();
      } else if (inp.wasPressed('map') && !hud.invOpen) {
        this.mapOpen = !this.mapOpen;
        hud.showMap(this.mapOpen);
      } else if (inp.wasPressed('inventory') && !this.mapOpen) {
        hud.toggleInventory(!hud.invOpen, this);
      } else if (hud.invOpen) {
        hud.inventoryInput(this);
      }
      if (menuBefore || this.mapOpen || hud.invOpen || hud.dialogOpen || ws.open) {
        inp.pressed.clear(); // que no se "cuelen" pulsaciones al juego
        inp.released.clear();
      }
    }
    if (!this.paused && !this.mapOpen && !hud.invOpen && !hud.dialogOpen && !ws.open) {
      this.accumulator += frameDt;
      let steps = 0;
      while (this.accumulator >= fixedDt && steps < maxSubSteps) {
        for (const a of this.actors) a.snapshot();
        this.fixedUpdate(fixedDt);
        this.accumulator -= fixedDt;
        steps++;
      }
      if (steps === maxSubSteps) this.accumulator = 0;
    }

    const alpha = this.paused ? 1 : this.accumulator / fixedDt;
    for (const a of this.actors) a.sync(alpha);
    for (const p of this.projectiles) p.sync(alpha);
    for (const p of this.pickups) p.sync(alpha);

    const pp = this.player.object3d.position;
    const menu = this.paused || this.mapOpen || hud.invOpen || hud.dialogOpen || ws.open;
    const look = menu ? (this.input.consumeLook(), { x: 0, y: 0 }) : this.input.consumeLook();
    this.updateRegion(frameDt);
    this.cameraRig.update(frameDt, look, this.input.padLook, pp, this.player.aiming);
    if (this.selecting) this.selectCamera(frameDt);
    if (this.player.buffs.drunk > 0) {
      // Vino puro: el mundo se tambalea un poco.
      const k = Math.min(1, this.player.buffs.drunk / 5);
      this.renderer.camera.rotation.z += Math.sin(time * 1.3) * 0.06 * k;
      this.renderer.camera.position.y += Math.sin(time * 0.9) * 0.15 * k;
    }
    const cp = this.renderer.camera.position;
    this.props.update(cp);
    this.decor.update(cp);
    this.nature.sync();
    this.regionDecor.update(frameDt, this.renderer.camera.position);
    this.fauna.update(frameDt);
    this.weather.update(frameDt);
    this.daynight.update(frameDt);
    this.aurora?.update(frameDt);
    this.ambience.update(frameDt);
    this.parthenon?.update();
    this.gatherables.update(frameDt, cp);
    this.chests.update(frameDt, cp);
    this.npcs.update(frameDt, cp);
    this.lava.update(time);
    this.pegasus.sync(time);
    this.effects.update(frameDt);
    this.grass.update(time, pp);
    this.sea.update(time, (this.renderer.dim ?? 1) * (this.daynight.seaK ?? 1));
    this.renderer.followSun(pp);
    this.renderer.render();
    if (frameDt > 0 && !this.paused) this.renderer.adapt(frameDt);
    this.hud.update(frameDt, this);
    if (this.debug) {
      const info = this.renderer.renderer.info.render;
      this.hud.setDebug(`fps ${this.fps.toFixed(0)} · res ${(this.renderer.scale * 100).toFixed(0)}%\n` +
        `draw ${info.calls} · tris ${(info.triangles / 1000).toFixed(0)}k\n` +
        `pos ${pp.x.toFixed(1)} ${pp.y.toFixed(1)} ${pp.z.toFixed(1)} · actores ${this.actors.size}`);
    } else this.hud.setDebug('');
  }

  fixedUpdate(dt) {
    this.input.poll();
    if (this.input.wasPressed('debug')) this.debug = !this.debug;

    // Hit-stop: congela la simulación unos instantes para que los golpes "pesen".
    // No se vacían las pulsaciones, así no se pierde ninguna entrada.
    if (this.hitStopT > 0) {
      this.hitStopT -= dt;
      return;
    }

    if (this.input.wasPressed('pegasus') && !this.player.riding && !this.player.dead) this.pegasus.call();
    for (const a of [...this.actors]) a.update(dt);
    // Daño continuo (flechas ígneas y de la Hidra).
    for (const a of this.actors) {
      const d = a.dot;
      if (!d) continue;
      if (a.dead || (d.left -= dt) <= 0) { a.dot = null; continue; }
      if ((d.tick -= dt) <= 0) {
        d.tick = 0.5;
        const inv = a.invuln; a.invuln = 0;
        a.takeDamage({ amount: Math.max(1, Math.round(d.dps * 0.5)), from: d.from, kind: d.kind });
        a.invuln = inv;
        this.effects.sparks(new THREE.Vector3(a.pos.x, a.pos.y + (a.height ?? 1.6) * 0.6, a.pos.z), d.color, d.kind === 'fire' ? 6 : 3);
      }
    }
    this.pegasus.update(dt);
    for (const p of this.projectiles) p.update(dt);
    for (const p of this.pickups) p.update(dt);
    this.nature.update(dt);
    this.physics.step();
    for (const a of this.actors) a.afterStep(dt);
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.pickups = this.pickups.filter((p) => p.alive);
    this.encounters.update(dt);
    this.map.update(dt);
    this.quests.update(dt);
    this.story.update(dt);
    this.building.update(dt);
    this.updateInteraction();
    if (this.input.wasPressed('potion')) this.inventory.use('salud') || this.hud.floatText(this.player.pos, this.inventory.count('salud') ? '' : 'No te quedan pociones');
    if (this.input.wasPressed('help')) this.hud.el.help.classList.toggle('hidden');
    this.curseT = Math.max(0, this.curseT - dt);

    const pl = this.player;
    if (!pl.dead && pl.pos.y < -6) pl.takeDamage({ amount: 9999, kind: 'fall' }); // ahogado / caída
    if (!pl.dead && this.lava.inside(pl.pos)) {
      pl.takeDamage({ amount: 9999, kind: 'lava' });
      this.hud.toast('La fragua de Hefesto', 'Ni Aquiles habría salido de ahí. Y eso que a él lo metieron en fuego de pequeño.', 5);
    }
    if (pl.dead && pl.deadT > this.respawnDelay) {
      const s = this.respawnPoint();
      pl.revive(s.x, s.y, s.z);
    }
    this.input.endStep();
  }

  // Reapareces en el altar descubierto más cercano.
  respawnPoint() {
    const p = this.player.pos;
    let best = this.spawnPoint, bd = Math.hypot(p.x - best.x, p.z - best.z);
    for (const a of this.props.altars) {
      if (!this.discoveredRegions.has(a.region.id)) continue;
      const d = Math.hypot(p.x - a.x, p.z - a.z);
      if (d < bd) { bd = d; best = { x: a.x + Math.sin(Math.atan2(-a.x, -a.z)) * 6, y: 0, z: a.z + Math.cos(Math.atan2(-a.x, -a.z)) * 6 }; }
    }
    return { x: best.x, y: this.terrain.heightAt(best.x, best.z) + 1.5, z: best.z };
  }

  // Lo más cercano con lo que se puede interactuar (E).
  updateInteraction() {
    const pl = this.player, p = pl.pos;
    let target = null, text = '';
    if (!pl.dead && !pl.climbing && !pl.riding) {
      const nd = this.gatherables.nearest(p);
      if (nd) { target = { kind: 'gather', nd }; text = `Recoger ${ITEMS[nd.item].name.toLowerCase()}`; }
      const ch = this.chests.nearest(p);
      if (ch) { target = { kind: 'chest', ch }; text = ch.armor ? 'Abrir el cofre ornamentado' : 'Abrir el cofre'; }
      for (const a of this.props.altars) {
        if (Math.hypot(a.x - p.x, a.z - p.z) > 6.5) continue;
        target = { kind: 'altar', a };
        text = this.quests.altarPrompt(a);
      }
      const st = this.nature.nearestStone(p);
      if (st && !target) { target = { kind: 'stone', st }; text = 'Coger la piedra'; }
      const npc = this.npcs.nearest(p);
      if (npc) { target = { kind: 'npc', npc }; text = `Hablar con ${npc.name}`; }
      const relic = this.story.nearestRelic(p);
      if (relic) { target = { kind: 'relic', relic }; text = relic.take; }
      if (this.pegasus.canMount(p) && !target) { target = { kind: 'pegasus' }; text = 'Montar a Pegaso'; }
      if (!target && this.daynight.canSleep() && this.building.fireNear?.(p, 3.5)) { target = { kind: 'sleep' }; text = 'Dormir junto al fuego hasta el alba'; }
      // De día, si una misión pide noche: descansar junto al fuego hasta que anochezca.
      if (!target && !this.daynight.canSleep() && this.quests.wantsNight() && this.building.fireNear?.(p, 3.5)) { target = { kind: 'dusk' }; text = 'Descansar junto al fuego hasta el anochecer'; }
    }
    this.hud.prompt(text);
    if (target && this.input.wasPressed('interact')) {
      if (target.kind === 'gather') this.gatherables.pick(target.nd);
      else if (target.kind === 'stone') this.nature.takeStone(target.st);
      else if (target.kind === 'chest') this.chests.open(target.ch);
      else if (target.kind === 'pegasus') this.pegasus.mount();
      else if (target.kind === 'sleep') this.daynight.sleep();
      else if (target.kind === 'dusk') this.daynight.restUntilNight();
      else if (target.kind === 'npc') this.quests.interactNpc(target.npc);
      else if (target.kind === 'relic') this.story.take(target.relic);
      else this.quests.interact(target.a);
    }
  }

  onInventoryChanged() {
    this.hud.refreshWeapons(this);
    this.workshop?.render();
    if (this.inventory && this.flags && !this.flags.wsHint && ['madera', 'piedra', 'fibra'].some((id) => this.inventory.has(id))) {
      this.flags.wsHint = true;
      this.hud.toast('¡Materiales!', 'Pulsa T para abrir el taller: pon los materiales en la cuadrícula y fabrica herramientas y armas. B para construir.', 6);
    }
    if (this.building?.active) this.hud.showBuild(true, this.building);
    if (this.player && !this.player.owns(this.player.weapon)) this.player.fallbackWeapon();
    this.hud.refreshDurability?.(this);
  }

  onGoldenApple() {
    this.hud.toast('Τῇ καλλίστῃ', '«Para la más bella». Hera, Atenea y Afrodita la quieren. Elige mejor que Paris.', 6);
  }

  onQuestDone(q) {
    // El dios que te concede su favor deja de ser piedra.
    if (q?.god) this.props.awaken(q.god);
    const p = this.player.pos;
    this.effects.shockwave(new THREE.Vector3(p.x, p.y - 0.8, p.z), 5);
    this.effects.sparks(new THREE.Vector3(p.x, p.y + 1, p.z), 0xffd36a, 30);
    if (this.quests.list.every((q) => q.state === 'done')) {
      this.hud.toast(...(IS_GREEK ? ['Favor de todo el Olimpo', 'Trece dioses de acuerdo en algo. Eso no pasaba desde la Titanomaquia.']
        : REALM_ID === 'roman' ? ['Favor de todo el Panteón', 'SPQR: el Senado y el pueblo de Roma… y sus trece dioses.']
          : ['Favor de los Æsir y los Vanir', 'Por una vez, ni Loki tiene nada que objetar.']), 8);
    }
  }

  // Región actual: cartel al entrar por primera vez y niebla propia.
  updateRegion(dt) {
    const cp = this.renderer.camera.position;
    const { region, weight, weights } = regionAt(cp.x, cp.z);
    this.renderer.setAtmosphere(blendColor(weights, 'fog', this._fogColor), blendScalar(weights, 'fogDensity'), dt);
    const pp = this.player.pos;
    const here = regionAt(pp.x, pp.z);
    if (here.weight > 0.65 && here.region !== this.region) {
      this.region = here.region;
      if (!this.discoveredRegions.has(here.region.id)) {
        this.discoveredRegions.add(here.region.id);
        if (this.started) this.hud.toast(here.region.name, here.region.sub, 4.5);
      }
    }
  }

  hitStop(t) {
    this.hitStopT = Math.max(this.hitStopT, t);
  }

  get activeBoss() {
    for (const a of this.actors) {
      if (a.isBoss && !a.dead && a.state !== 'idle' && !a.sleeping && a.distTo(this.player) < 50) return a;
    }
    return null;
  }

  spawnProjectile(p) {
    this.projectiles.push(p);
  }

  onProjectileHit(proj, target, hit) {
    const v = proj.vel;
    const len = Math.hypot(v.x, v.z) || 1;
    const dir = { x: v.x / len, z: v.z / len };
    const point = new THREE.Vector3(hit.point.x, hit.point.y, hit.point.z);
    if (proj.kind === 'spear') {
      if (target.takeDamage({ amount: proj.damage, from: proj.owner, dir, knockback: 9, kind: 'melee', part: hit.part, stun: 0.6 })) {
        this.effects.sparks(point, 0xffd27a, 12);
        this.hitStop(0.08);
        this.cameraRig.shake(0.25);
      }
      return;
    }
    if (proj.kind === 'arrow') {
      if (target.takeDamage({ amount: proj.damage, from: proj.owner, dir, knockback: 3, kind: 'arrow', part: hit.part })) {
        this.effects.sparks(point, hit.part === 'eye' ? 0xff4030 : 0xffd27a);
        // Fuego / veneno de la Hidra: daño durante unos segundos.
        if (proj.dot && !target.dead) {
          target.dot = { ...proj.dot, left: proj.dot.t, tick: 0, from: proj.owner };
          this.hud.floatText(target.pos, proj.dot.kind === 'fire' ? '¡Arde!' : 'Envenenado');
        }
      }
      return;
    }
    // Piedra: casi no hace daño… salvo para sembrar discordia entre los sembrados.
    if (target instanceof Spartos && !target.dead && target.emerge === 0) {
      let other = null, best = 14;
      for (const a of this.actors) {
        if (a !== target && a instanceof Spartos && !a.dead && a.emerge === 0) {
          const d = a.distTo(target);
          if (d < best) { best = d; other = a; }
        }
      }
      if (other) {
        target.grudge = other;
        other.grudge = target;
        target.setState('chase');
        other.setState('chase');
        this.hud.floatText(target.pos, '¿¡Quién ha sido!?');
        if (!this.flags.cadmo) {
          this.flags.cadmo = true;
          this.hud.toast('Como en Tebas', '…y los sembrados se dieron muerte unos a otros.', 5);
        }
        return;
      }
    }
    target.takeDamage({ amount: proj.damage, from: proj.owner, dir, knockback: 1, kind: 'stone' });
  }

  // Herir a la cierva de Ártemis: desaparece y la diosa maldice tus flechas.
  onHindHurt(hind) {
    const p = hind.pos;
    this.effects.sparks(new THREE.Vector3(p.x, p.y + 0.6, p.z), 0xffe08a, 24);
    hind.destroy();
    this.curseT = 120;
    this.hud.toast('Ártemis lo ha visto', 'Por menos que esto, un rey tuvo que sacrificar a su hija.', 6);
  }

  onCyclopsEyeHit() {
    if (this.flags.outis) return;
    this.flags.outis = true;
    this.hud.toast('«Οὖτίς με κτείνει»', '¡Nadie me está matando! ¡Nadie!', 5);
  }

  onEnemyKilled(e) {
    const p = e.pos;
    const [lo, hi] = e.drops.obol;
    const n = lo + Math.floor(Math.random() * (hi - lo + 1));
    for (let i = 0; i < n; i++) this.pickups.push(new Pickup(this, 'obol', { x: p.x, y: p.y + 0.5, z: p.z }));
    if (Math.random() < e.drops.ambrosia) this.pickups.push(new Pickup(this, 'ambrosia', { x: p.x, y: p.y + 0.5, z: p.z }));
    if (e.isBoss && e.name === 'Polifemo') this.hud.toast(`${e.name} ha caído`, 'Hoy no habrá vino para nadie en esta cueva', 5);
    if (e.isBoss && e.name === 'Caco') this.hud.toast('Caco ha caído', 'Hércules lo estranguló en su cueva. Tú también has cumplido. Los bueyes, contentos.', 5);
    if (e.isBoss && e.name === 'Trol de las montañas') this.hud.toast('El trol ha caído', 'Con un estruendo de piedra. Dicen que si les da el sol se quedan así para siempre.', 5);
    // Roma y el Norte: pieles para curtir (cuero de escudos y armaduras).
    if (REALM.hideDrops) {
      const k = e.constructor.name === 'Spartos' ? e.variant : e.constructor.name.toLowerCase();
      if (REALM.hideDrops.includes(k) && Math.random() < 0.5) this.pickups.push(new ItemDrop(this, 'cuero', { x: p.x, y: p.y + 0.5, z: p.z }));
    }
    if (e.isBoss && e.name === 'Polifemo') this.flags.killedPolyphemus = true;
    if (e.name === 'Asterión') {
      this.hud.toast('Asterión ha caído', '«¿Lo creerás, Ariadna? El minotauro apenas se defendió.»', 5);
      if (!this.inventory.count('ovillo')) this.inventory.add('ovillo');
    }
    this.quests.onKill(e);
    this.story.onKill(e);
  }

  collect(kind) {
    if (kind === 'obol') this.obols++;
    if (kind === 'ambrosia') {
      this.player.heal(30);
      this.hud.floatText(this.player.pos, '+30 · Ambrosía');
    }
  }

  onPlayerDeath() {
    this.hud.prompt('');
    if (this.player.stats.charon) {
      this.respawnDelay = 2;
      this.hud.toast('Caronte te reconoce', 'Hades le ha dicho que te deje pasar gratis. Que no se acostumbre.', 3);
    } else if (this.obols > 0) {
      this.obols--;
      this.respawnDelay = 2.5;
      this.hud.toast('Caronte cobra su óbolo', 'Pagas al barquero… y regresas de la orilla.', 3);
    } else {
      this.respawnDelay = 6;
      this.hud.toast('No llevas óbolo', 'Sin pago, el barquero te deja vagando junto al Aqueronte…', 6);
    }
  }
}
