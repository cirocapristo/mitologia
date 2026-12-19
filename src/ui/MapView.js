import { drawGodMedallion } from './godSymbols.js';
import * as THREE from 'three';
import { REGIONS, regionWeights } from '../world/regions.js';
import { CONFIG } from '../config.js';

const RES = 1024;         // resolución de la imagen del mapa
const FG = 192;           // celdas de la niebla de guerra por lado
const ZONE_ICON = { ares: '⚔', strofades: 'ψ', polifemo: '◉', cerinea: '✧', aqueronte: '☠', fragua: '⚒', hermai: 'ψ' };

// Mapa estilo pergamino generado del terreno, con niebla de guerra.
// Se usa a la vez como minimapa (esquina) y como mapa completo (tecla M).
export class MapView {
  constructor(game, miniCanvas, fullCanvas) {
    this.game = game;
    this.size = game.terrain.size;
    this.base = this.#renderBase();
    this.fog = document.createElement('canvas');
    this.fog.width = this.fog.height = RES;
    const f = this.fog.getContext('2d');
    f.fillStyle = '#2b2218';
    f.fillRect(0, 0, RES, RES);
    this.mini = miniCanvas;
    this.full = fullCanvas;
    this.revealT = 0;
    this.seenGrid = new Uint8Array(FG * FG); // copia en JS de la niebla para consultas rápidas
  }

  seen(x, z) {
    const gx = Math.floor(((x + this.size / 2) / this.size) * FG), gz = Math.floor(((z + this.size / 2) / this.size) * FG);
    return gx >= 0 && gz >= 0 && gx < FG && gz < FG && this.seenGrid[gz * FG + gx] === 1;
  }

  toMap(x, z) {
    return [((x + this.size / 2) / this.size) * RES, ((z + this.size / 2) / this.size) * RES];
  }

  #renderBase() {
    const T = this.game.terrain;
    const c = document.createElement('canvas');
    c.width = c.height = RES;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(RES, RES);
    const n = new THREE.Vector3(), light = new THREE.Vector3(-1, 1.4, -1).normalize();
    const w = [], col = new THREE.Color(), tmp = new THREE.Color();
    const regionCols = REGIONS.map((r) => new THREE.Color(r.map));
    for (let py = 0; py < RES; py++) {
      for (let px = 0; px < RES; px++) {
        const x = (px / RES - 0.5) * this.size, z = (py / RES - 0.5) * this.size;
        const h = T.heightAt(x, z);
        T.normalAt(x, z, n);
        if (h < 0.2) {
          // Mar: más oscuro cuanto más hondo.
          col.set('#5f8f9c').lerp(tmp.set('#2d5566'), Math.min(1, -h / 12));
        } else {
          regionWeights(x, z, w);
          col.setRGB(0, 0, 0);
          regionCols.forEach((rc, i) => { col.r += rc.r * w[i]; col.g += rc.g * w[i]; col.b += rc.b * w[i]; });
          if (h < 2.6) col.lerp(tmp.set('#e2d2a2'), 0.7);
          if (n.y < 0.75) col.lerp(tmp.set('#8a7d6c'), 0.6);
          const sl = CONFIG.world.snowLine;
          if (h > sl - 8) col.lerp(tmp.set('#f1f1ee'), Math.min(1, (h - sl + 8) / 10));
          const shade = 0.55 + 0.65 * Math.max(0, n.dot(light));
          col.multiplyScalar(shade);
        }
        // Tono de pergamino.
        col.lerp(tmp.set('#d9c8a0'), 0.18);
        const k = (py * RES + px) * 4;
        img.data[k] = Math.min(255, col.r * 255);
        img.data[k + 1] = Math.min(255, col.g * 255);
        img.data[k + 2] = Math.min(255, col.b * 255);
        img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // Caminos.
    ctx.strokeStyle = 'rgba(92, 62, 30, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 2]);
    for (const path of T.roads.paths) {
      ctx.beginPath();
      path.pts.forEach((q, i) => {
        const [mx, mz] = this.toMap(q.x, q.z);
        if (i % 3 === 0 || i === path.pts.length - 1) i ? ctx.lineTo(mx, mz) : ctx.moveTo(mx, mz);
      });
      ctx.stroke();
    }
    ctx.setLineDash([]);
    return c;
  }

  // Revela la zona alrededor del héroe.
  reveal(x, z, radius = 75) {
    const [mx, mz] = this.toMap(x, z);
    const r = (radius / this.size) * RES;
    const f = this.fog.getContext('2d');
    f.globalCompositeOperation = 'destination-out';
    const g = f.createRadialGradient(mx, mz, r * 0.5, mx, mz, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    f.fillStyle = g;
    f.beginPath();
    f.arc(mx, mz, r, 0, Math.PI * 2);
    f.fill();
    const cell = this.size / FG, rr = radius * 0.8;
    for (let gz = Math.floor((z - rr + this.size / 2) / cell); gz <= (z + rr + this.size / 2) / cell; gz++) {
      for (let gx = Math.floor((x - rr + this.size / 2) / cell); gx <= (x + rr + this.size / 2) / cell; gx++) {
        if (gx < 0 || gz < 0 || gx >= FG || gz >= FG) continue;
        const cx = (gx + 0.5) * cell - this.size / 2, cz = (gz + 0.5) * cell - this.size / 2;
        if (Math.hypot(cx - x, cz - z) < rr) this.seenGrid[gz * FG + gx] = 1;
      }
    }
  }

  revealAll() {
    const f = this.fog.getContext('2d');
    f.clearRect(0, 0, RES, RES);
    this.seenGrid.fill(1);
  }

  update(dt) {
    const p = this.game.player.pos;
    this.revealT -= dt;
    if (this.revealT <= 0) {
      this.revealT = 0.3;
      this.reveal(p.x, p.z, 150);
    }
  }

  // Marcadores comunes a ambos mapas.
  #markers(ctx, scale, ox, oy, { labels }) {
    const g = this.game;
    const seen = (x, z) => this.seen(x, z);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of g.props.temples) {
      if (!seen(t.x, t.z)) continue;
      const [mx, mz] = this.toMap(t.x, t.z);
      ctx.fillStyle = t.inscription ? '#7a1f14' : '#3b2a18';
      ctx.font = `${Math.round(14 * Math.max(1, scale * 0.6))}px serif`;
      ctx.fillText('Π', ox + mx * scale, oy + mz * scale);
    }
    // Altares de los dioses (dorado si hay algo que hacer).
    // Cada dios con su símbolo (rayo, tridente…), siempre visible para orientarse;
    // más tenue si aún no has estado allí. Borde: dorado = por hacer,
    // turquesa = para entregar, apagado = misión cumplida.
    for (const a of g.props.altars) {
      const [mx, mz] = this.toMap(a.x, a.z);
      const q = g.quests?.byGod[a.region.id];
      const state = !seen(a.x, a.z) ? 'unknown' : q?.state === 'done' ? 'done' : q?.state === 'ready' ? 'ready' : 'todo';
      const r = labels ? Math.round(ctx.canvas.width * 0.024) : Math.round(11 * Math.max(1, scale * 0.6));
      const x = ox + mx * scale, y = oy + mz * scale;
      drawGodMedallion(ctx, a.region.symbol ?? a.region.id, x, y, r, state);
      if (labels) {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `600 ${Math.round(r * 0.75)}px serif`;
        ctx.lineWidth = r * 0.22; ctx.strokeStyle = 'rgba(20,12,4,0.85)'; ctx.lineJoin = 'round';
        ctx.strokeText(a.region.god, x, y + r * 1.75);
        ctx.fillStyle = state === 'unknown' ? '#cdb98a' : '#f4dfa6';
        ctx.fillText(a.region.god, x, y + r * 1.75);
      }
    }
    for (const z of g.encounters.zones) {
      if (!z.visited) continue;
      const [mx, mz] = this.toMap(z.x, z.z);
      ctx.fillStyle = '#7a1f14';
      ctx.font = `${Math.round(16 * Math.max(1, scale * 0.6))}px serif`;
      ctx.fillText(ZONE_ICON[z.id] ?? '✦', ox + mx * scale, oy + mz * scale);
      if (labels) {
        ctx.font = 'italic 13px serif';
        ctx.fillStyle = '#2b1d10';
        ctx.fillText(z.name, ox + mx * scale, oy + mz * scale + 16);
      }
    }
    if (labels) {
      ctx.font = '600 17px serif';
      for (const r of REGIONS) {
        if (!g.discoveredRegions.has(r.id)) continue;
        const [x, z] = r.center;
        const [mx, mz] = this.toMap(x, z);
        ctx.fillStyle = 'rgba(43,29,16,0.85)';
        ctx.fillText(r.name.toUpperCase(), ox + mx * scale, oy + mz * scale - 24);
      }
    }
    // Aldeas.
    for (const v of g.props.villages ?? []) {
      if (!seen(v.x, v.z)) continue;
      const [mx, mz] = this.toMap(v.x, v.z);
      ctx.fillStyle = '#6a4a2a';
      ctx.font = `${Math.round(12 * Math.max(1, scale * 0.6))}px serif`;
      ctx.fillText('⌂', ox + mx * scale, oy + mz * scale);
    }
    // Personajes con encargos: «!» (disponible) o «?» (para entregar).
    for (const n of g.npcs?.list ?? []) {
      const st = g.quests?.byNpc[n.id]?.state;
      if (st !== 'available' && st !== 'ready') continue;
      if (!seen(n.x, n.z)) continue;
      const [mx, mz] = this.toMap(n.x, n.z);
      ctx.font = `bold ${Math.round(15 * Math.max(1, scale * 0.6))}px serif`;
      ctx.fillStyle = st === 'ready' ? '#1a7a8a' : '#b8861a';
      ctx.fillText(st === 'ready' ? '?' : '!', ox + mx * scale, oy + mz * scale);
      if (labels) { ctx.font = '11px serif'; ctx.fillStyle = '#2b1d10'; ctx.fillText(n.name, ox + mx * scale, oy + mz * scale + 13); }
    }
    // Objetivo de la historia: rombo violeta.
    const so = g.story?.target();
    if (so) {
      const [mx, mz] = this.toMap(so.x, so.z);
      const pulse = 1 + Math.sin(performance.now() / 260) * 0.2;
      ctx.save();
      ctx.translate(ox + mx * scale, oy + mz * scale);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = '#c8a8ff';
      ctx.lineWidth = 3;
      ctx.strokeRect(-8 * pulse, -8 * pulse, 16 * pulse, 16 * pulse);
      ctx.restore();
    }
    // Objetivo de la misión seguida: rombo pulsante.
    const t = g.quests?.tracked && g.quests.targetOf(g.quests.tracked);
    if (t && t.x !== undefined) {
      const [mx, mz] = this.toMap(t.x, t.z);
      const pulse = 1 + Math.sin(performance.now() / 200) * 0.2;
      ctx.save();
      ctx.translate(ox + mx * scale, oy + mz * scale);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = '#ffe28a';
      ctx.lineWidth = 3;
      ctx.strokeRect(-7 * pulse, -7 * pulse, 14 * pulse, 14 * pulse);
      ctx.restore();
    }
    return t;
  }

  #arrow(ctx, x, y, yaw, size) {
    // yaw 0 = mirando a +z (sur, abajo en el mapa).
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-yaw + Math.PI);
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.65, size * 0.75);
    ctx.lineTo(0, size * 0.35);
    ctx.lineTo(-size * 0.65, size * 0.75);
    ctx.closePath();
    ctx.fillStyle = '#b3261e';
    ctx.strokeStyle = '#fff4dc';
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawMini() {
    // El lienzo tiene más píxeles que su tamaño en pantalla (nitidez); se dibuja en
    // unidades de pantalla.
    const c = this.mini, ctx = c.getContext('2d');
    const W = 280;
    ctx.setTransform(c.width / W, 0, 0, c.width / W, 0, 0);
    const p = this.game.player.pos;
    const viewMeters = 380;
    const scale = (W / viewMeters) * (this.size / RES); // px de minimapa por px de mapa
    const [mx, mz] = this.toMap(p.x, p.z);
    const ox = W / 2 - mx * scale, oy = W / 2 - mz * scale;
    ctx.clearRect(0, 0, W, W);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.base, ox, oy, RES * scale, RES * scale);
    ctx.drawImage(this.fog, ox, oy, RES * scale, RES * scale);
    const t = this.#markers(ctx, scale, ox, oy, { labels: false });
    this.#arrow(ctx, W / 2, W / 2, this.game.player.yaw, 10);
    if (t && t.x !== undefined) {
      // Si el objetivo cae fuera del minimapa, flecha en el borde.
      const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
      const R = W / 2 - 12;
      if ((d / viewMeters) * W > R) {
        const ex = W / 2 + (dx / d) * R, ey = W / 2 + (dz / d) * R;
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(Math.atan2(dz, dx) + Math.PI / 2);
        ctx.fillStyle = '#ffe28a';
        ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 5); ctx.lineTo(-6, 5); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#ffe28a';
        ctx.font = '11px serif';
        ctx.fillText(`${Math.round(d)} m`, W / 2 + (dx / d) * (R - 20), W / 2 + (dz / d) * (R - 20));
      }
    }
    // Norte.
    ctx.font = '600 13px serif';
    ctx.fillStyle = '#f1e8d2';
    ctx.fillText('N', W / 2, 12);
  }

  drawFull() {
    const c = this.full, ctx = c.getContext('2d');
    const W = 1000;
    ctx.setTransform(c.width / W, 0, 0, c.width / W, 0, 0);
    const scale = W / RES;
    ctx.clearRect(0, 0, W, W);
    ctx.drawImage(this.base, 0, 0, W, W);
    ctx.drawImage(this.fog, 0, 0, W, W);
    this.#markers(ctx, scale, 0, 0, { labels: true });
    const p = this.game.player.pos;
    const [mx, mz] = this.toMap(p.x, p.z);
    this.#arrow(ctx, mx * scale, mz * scale, this.game.player.yaw, 12);
  }
}
