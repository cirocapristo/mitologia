import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from './core/Game.js';
import { Assets } from './world/assets.js';

await RAPIER.init();
const game = new Game(document.body);
game.hud.showStart(true, 'CARGANDO…');
await Assets.load(game.renderer.renderer, (p) => game.hud.showStart(true, `CARGANDO… ${Math.round(p * 100)}%`));
game.renderer.setSky(Assets.sky);
game.build();
game.hud.showStart(true, 'PREPARANDO EL MUNDO…');
if (!location.hash.includes('nowarm')) await game.warmUp();
game.hud.showStart(false, 'HAZ CLIC PARA JUGAR');
game.openSelect();
game.start();

// Acceso desde la consola del navegador para depurar.
window.game = game;
