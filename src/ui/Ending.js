import { REALM, travelTo } from '../realms/realm.js';

// Pantalla final: los tres mundos completados.
export function showEnding(game) {
  if (document.querySelector('.ending')) return;
  game.endingOpen = true;
  try { localStorage.setItem('mythos.completed', '1'); } catch { /* nada */ }
  try { document.exitPointerLock(); } catch { /* nada */ }
  const E = REALM.ending;
  const el = document.createElement('div');
  el.className = 'ending';
  el.innerHTML = `
    <div class="en-flash"></div>
    <div class="en-in">
      <div class="en-k l1">ΜΥΘΟΣ · FABVLA · SAGA</div>
      <h1 class="l2">Has completado el juego</h1>
      <div class="en-sub l3">Treinta y nueve dioses de tres mundos vuelven a respirar</div>
      <blockquote class="l4">«${E.text}»<cite>${E.who}, ${E.epithet.toLowerCase()}</cite></blockquote>
      <div class="en-worlds l5">
        <div><b>ΜΥΘΟΣ</b><span>Grecia</span><i>Los trece del Olimpo y la gorgona Euríale</i></div>
        <div><b>FABVLA</b><span>Roma</span><i>Los trece del Capitolio y las puertas de Jano</i></div>
        <div><b>SAGA</b><span>El Norte</span><i>Los trece de Asgard, y el Ragnarök aplazado</i></div>
      </div>
      <div class="en-stats l6">${game.obols} óbolos · ${game.discoveredRegions.size} tierras descubiertas</div>
      <div class="en-credits l7">Con los mitos de Homero, Hesíodo, Ovidio, Virgilio y Snorri Sturluson<br>Hecho con Three.js y Rapier</div>
      <div class="en-btns l8"><button class="keep">Seguir explorando</button><button class="again">Empezar de nuevo en Grecia</button></div>
    </div>`;
  document.body.appendChild(el);
  el.querySelector('.keep').addEventListener('click', () => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 600);
    game.endingOpen = false;
    game.input.requestLock();
  });
  el.querySelector('.again').addEventListener('click', () => travelTo('greek'));
}
