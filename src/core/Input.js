// Entrada unificada: teclado, ratón (pointer lock) y mando.
// Las acciones son abstractas para poder remapear sin tocar la lógica.
const KEYMAP = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space'],
  dodge: ['ShiftLeft', 'ShiftRight'], // toque = esquiva, mantener = correr
  stone: ['KeyG'],
  interact: ['KeyE'],
  weapon1: ['Digit1', 'Numpad1'],
  weapon2: ['Digit2', 'Numpad2'],
  weapon3: ['Digit3', 'Numpad3'],
  weapon4: ['Digit4', 'Numpad4'],
  weapon5: ['Digit5', 'Numpad5'],
  weapon6: ['Digit6', 'Numpad6'],
  build: ['KeyB'],
  workshop: ['KeyT'],
  close: ['Escape'],
  rotate: ['KeyR'],
  demolish: ['KeyX'],
  map: ['KeyM', 'Tab'],
  inventory: ['KeyI'],
  potion: ['KeyQ'],
  help: ['KeyH'],
  pegasus: ['KeyF'],
  descend: ['KeyC', 'ControlLeft'],
  debug: ['F1'],
};
const MOUSEMAP = { attack: 0, aim: 2 };
const PADMAP = { jump: 0, dodge: 1, attack: 2, stone: 3, aim: 6, interact: 4, map: 8, weaponNext: 5 };

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.move = { x: 0, y: 0 };   // x = derecha, y = adelante
    this.look = { x: 0, y: 0 };   // delta acumulado de cámara (radianes)
    this.locked = false;

    addEventListener('keydown', (e) => {
      if (['Space', 'F1', 'Tab'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      this.pressed.add(e.code);
    });
    addEventListener('keyup', (e) => {
      this.down.delete(e.code);
      this.released.add(e.code);
    });
    addEventListener('blur', () => this.down.clear());

    canvas.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      const code = 'Mouse' + e.button;
      this.down.add(code);
      this.pressed.add(code);
    });
    addEventListener('mouseup', (e) => {
      const code = 'Mouse' + e.button;
      this.down.delete(code);
      this.released.add(code);
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.wheel = 0;
    addEventListener('wheel', (e) => {
      if (this.locked) this.wheel += Math.sign(e.deltaY);
    }, { passive: true });
    addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.look.x += e.movementX;
      this.look.y += e.movementY;
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) this.down.clear();
    });

    this._pad = {};
    this._padPrev = {};
    this.padLook = { x: 0, y: 0 };
  }

  requestLock() {
    this.canvas.requestPointerLock?.();
  }

  // Llamar una vez por paso de lógica, antes de consultar acciones.
  poll() {
    const pad = navigator.getGamepads?.().find((p) => p);
    this._padPrev = this._pad;
    this._pad = {};
    let px = 0, py = 0;
    this.padLook.x = this.padLook.y = 0;
    if (pad) {
      const dz = (v) => (Math.abs(v) > 0.18 ? v : 0);
      px = dz(pad.axes[0]);
      py = -dz(pad.axes[1]);
      this.padLook.x = dz(pad.axes[2]);
      this.padLook.y = dz(pad.axes[3]);
      for (const [action, b] of Object.entries(PADMAP)) this._pad[action] = !!pad.buttons[b]?.pressed;
      this._pad.attack ||= !!pad.buttons[7]?.pressed; // RT también ataca/dispara
    }
    const kx = (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0);
    const ky = (this.isDown('forward') ? 1 : 0) - (this.isDown('back') ? 1 : 0);
    this.move.x = kx || px;
    this.move.y = ky || py;
    const len = Math.hypot(this.move.x, this.move.y);
    if (len > 1) { this.move.x /= len; this.move.y /= len; }
  }

  // Devuelve y vacía el movimiento de ratón acumulado (se lee por frame).
  consumeLook() {
    const l = { x: this.look.x, y: this.look.y };
    this.look.x = this.look.y = 0;
    return l;
  }

  #codes(action) {
    const out = KEYMAP[action] ? [...KEYMAP[action]] : [];
    if (!KEYMAP[action] && !(action in MOUSEMAP) && !(action in PADMAP)) throw new Error('Acción desconocida: ' + action);
    if (action in MOUSEMAP) out.push('Mouse' + MOUSEMAP[action]);
    return out;
  }

  isDown(action) {
    return this.#codes(action).some((k) => this.down.has(k)) || !!this._pad[action];
  }

  wasPressed(action) {
    return this.#codes(action).some((k) => this.pressed.has(k)) || (!!this._pad[action] && !this._padPrev[action]);
  }

  wasReleased(action) {
    return this.#codes(action).some((k) => this.released.has(k)) || (!this._pad[action] && !!this._padPrev[action]);
  }

  // Devuelve y vacía los pasos de rueda acumulados (+1 abajo, -1 arriba).
  consumeWheel() {
    const w = this.wheel;
    this.wheel = 0;
    return w + (this.wasPressed('weaponNext') ? 1 : 0);
  }

  endStep() {
    this.pressed.clear();
    this.released.clear();
  }
}
