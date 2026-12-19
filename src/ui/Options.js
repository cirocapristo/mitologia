import { CONFIG } from '../config.js';

// Opciones (desde la pantalla de pausa). Se guardan en el navegador.
const KEY = 'mythos.settings.v1';
const DEFAULTS = { volume: 0.8, sens: 1, invertY: false, fov: 55, quality: 'auto', clock: true };
const BASE_SENS = CONFIG.camera.sensitivity;

export function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...DEFAULTS }; }
}

// Aplica los ajustes al juego (se puede llamar en cualquier momento).
export function applySettings(game, s) {
  game.settings = s;
  CONFIG.camera.sensitivity = BASE_SENS * s.sens;
  CONFIG.camera.invertY = s.invertY;
  CONFIG.camera.fov = s.fov;
  CONFIG.camera.aimFov = Math.round(s.fov * 0.76);
  const w = game.weather;
  if (w?.out) w.out.gain.setTargetAtTime(s.volume, w.ctx.currentTime, 0.05);
  const r = game.renderer;
  // Calidad: «auto» deja que la resolución se adapte sola a la gráfica.
  const q = { auto: [Math.min(devicePixelRatio, 1.25), 0.5, true, true, 2048], alta: [Math.min(devicePixelRatio, 1.5), 0.75, true, true, 2048], media: [1, 0.6, false, true, 2048], baja: [0.8, 0.5, false, false, 1024] }[s.quality];
  r.maxScale = q[0]; r.minScale = q[1];
  if (r.scale > r.maxScale) { r.scale = r.maxScale; r.renderer.setPixelRatio(r.scale); r.composer.setPixelRatio(r.scale); r.composer.setSize(innerWidth, innerHeight); }
  r.ao.enabled = q[2]; r.bloom.enabled = q[3];
  if (r.sun.shadow.mapSize.x !== q[4]) { r.sun.shadow.mapSize.set(q[4], q[4]); r.sun.shadow.map?.dispose(); r.sun.shadow.map = null; }
  const clock = game.hud?.el.root.querySelector('.clock');
  if (clock) clock.style.display = s.clock ? '' : 'none';
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* sin espacio */ }
}

export class Options {
  constructor(game, overlay) {
    this.game = game;
    const box = document.createElement('div');
    box.className = 'options hidden';
    box.innerHTML = `
      <h2>Opciones</h2>
      <label>Volumen <input type="range" data-k="volume" min="0" max="1" step="0.05"><b></b></label>
      <label>Sensibilidad del ratón <input type="range" data-k="sens" min="0.3" max="2.5" step="0.05"><b></b></label>
      <label>Campo de visión <input type="range" data-k="fov" min="45" max="75" step="1"><b></b></label>
      <label>Invertir eje vertical <input type="checkbox" data-k="invertY"></label>
      <label>Mostrar la hora <input type="checkbox" data-k="clock"></label>
      <label>Calidad gráfica
        <select data-k="quality">
          <option value="auto">Automática (recomendada)</option><option value="alta">Alta</option>
          <option value="media">Media (sin oclusión)</option><option value="baja">Baja (portátiles)</option>
        </select></label>
      <div class="ob"><span class="back">Volver</span></div>`;
    overlay.appendChild(box);
    this.box = box;
    // Que los clics en el panel no reanuden el juego.
    for (const ev of ['click', 'mousedown', 'pointerdown']) box.addEventListener(ev, (e) => e.stopPropagation());
    const fmt = { volume: (v) => `${Math.round(v * 100)} %`, sens: (v) => `×${(+v).toFixed(2)}`, fov: (v) => `${v}°` };
    box.querySelectorAll('[data-k]').forEach((el) => {
      const k = el.dataset.k;
      const show = () => { const b = el.parentElement.querySelector('b'); if (b) b.textContent = fmt[k](game.settings[k]); };
      if (el.type === 'checkbox') el.checked = game.settings[k]; else el.value = game.settings[k];
      show();
      el.addEventListener('input', () => {
        const v = el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? el.value : +el.value;
        applySettings(game, { ...game.settings, [k]: v });
        show();
      });
    });
    box.querySelector('.back').addEventListener('click', () => this.toggle(false));
    const btn = document.createElement('div');
    btn.className = 'optbtn';
    btn.textContent = 'OPCIONES';
    btn.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(true); });
    overlay.querySelector(':scope > div').appendChild(btn);
    this.btn = btn;
  }

  toggle(on) {
    this.box.classList.toggle('hidden', !on);
    this.btn.parentElement.classList.toggle('hidden', on);
  }
}
