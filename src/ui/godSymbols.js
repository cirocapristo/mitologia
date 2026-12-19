// Símbolos de los dioses para el mapa, dibujados con trazos (sin emojis),
// en un medallón de bronce. Coordenadas en unidades de -1 a 1.
const S = {
  // Zeus: el rayo.
  zeus(c) { c.beginPath(); c.moveTo(0.25, -0.95); c.lineTo(-0.45, 0.1); c.lineTo(0.02, 0.1); c.lineTo(-0.3, 0.95); c.lineTo(0.5, -0.2); c.lineTo(0.03, -0.2); c.lineTo(0.38, -0.95); c.closePath(); c.fill(); },
  // Poseidón: el tridente.
  poseidon(c) {
    c.lineWidth = 0.14; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, -0.55); c.lineTo(0, 0.95); c.stroke();
    c.beginPath(); c.moveTo(-0.5, -0.75); c.lineTo(-0.5, -0.4); c.quadraticCurveTo(-0.5, -0.2, 0, -0.2); c.quadraticCurveTo(0.5, -0.2, 0.5, -0.4); c.lineTo(0.5, -0.75); c.stroke();
    for (const x of [-0.5, 0, 0.5]) { c.beginPath(); c.moveTo(x - 0.13, -0.62); c.lineTo(x, -0.95); c.lineTo(x + 0.13, -0.62); c.fill(); }
  },
  // Deméter: espiga de trigo.
  demeter(c) {
    c.lineWidth = 0.1; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, -0.9); c.lineTo(0, 0.95); c.stroke();
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { c.save(); c.translate(0, -0.65 + i * 0.3); c.rotate(s * 0.6); c.beginPath(); c.ellipse(s * 0.16, 0, 0.17, 0.08, 0, 0, 7); c.fill(); c.restore(); }
    c.beginPath(); c.ellipse(0, -0.85, 0.07, 0.15, 0, 0, 7); c.fill();
  },
  // Afrodita: la concha de la que nació.
  aphrodite(c) {
    c.beginPath(); c.moveTo(0, 0.7); c.lineTo(-0.85, -0.1); c.quadraticCurveTo(0, -1.2, 0.85, -0.1); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(240,220,170,0.85)'; c.lineWidth = 0.06;
    for (const a of [-0.55, -0.27, 0, 0.27, 0.55]) { c.beginPath(); c.moveTo(0, 0.65); c.lineTo(Math.sin(a) * 0.85, 0.65 - Math.cos(a) * 1.25); c.stroke(); }
    c.fillRect(-0.28, 0.62, 0.56, 0.22);
  },
  // Ártemis: arco con flecha.
  artemis(c) {
    c.lineWidth = 0.11; c.lineCap = 'round';
    c.beginPath(); c.arc(-0.55, 0, 0.95, -1.05, 1.05); c.stroke();
    c.lineWidth = 0.04; c.beginPath(); c.moveTo(-0.07, -0.82); c.lineTo(-0.07, 0.82); c.stroke();
    c.lineWidth = 0.08; c.beginPath(); c.moveTo(-0.6, 0); c.lineTo(0.7, 0); c.stroke();
    c.beginPath(); c.moveTo(0.95, 0); c.lineTo(0.62, -0.16); c.lineTo(0.62, 0.16); c.fill();
  },
  // Hades: el bidente.
  hades(c) {
    c.lineWidth = 0.14; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, -0.3); c.lineTo(0, 0.95); c.stroke();
    c.beginPath(); c.moveTo(-0.38, -0.7); c.lineTo(-0.38, -0.4); c.quadraticCurveTo(-0.38, -0.25, 0, -0.25); c.quadraticCurveTo(0.38, -0.25, 0.38, -0.4); c.lineTo(0.38, -0.7); c.stroke();
    for (const x of [-0.38, 0.38]) { c.beginPath(); c.moveTo(x - 0.13, -0.6); c.lineTo(x, -0.95); c.lineTo(x + 0.13, -0.6); c.fill(); }
  },
  // Atenea: la lechuza.
  athena(c) {
    c.beginPath(); c.ellipse(0, 0.2, 0.55, 0.72, 0, 0, 7); c.fill();
    c.beginPath(); c.moveTo(-0.5, -0.3); c.lineTo(-0.55, -0.85); c.lineTo(-0.2, -0.5); c.lineTo(0.2, -0.5); c.lineTo(0.55, -0.85); c.lineTo(0.5, -0.3); c.fill();
    c.fillStyle = 'rgba(245,225,170,0.95)';
    for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 0.22, -0.18, 0.19, 0, 7); c.fill(); }
    c.fillStyle = '#1a120a';
    for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 0.22, -0.18, 0.08, 0, 7); c.fill(); }
  },
  // Apolo: la lira.
  apollo(c) {
    c.lineWidth = 0.13; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-0.15, 0.75); c.quadraticCurveTo(-0.8, 0.6, -0.55, -0.15); c.quadraticCurveTo(-0.35, -0.6, -0.65, -0.85); c.stroke();
    c.beginPath(); c.moveTo(0.15, 0.75); c.quadraticCurveTo(0.8, 0.6, 0.55, -0.15); c.quadraticCurveTo(0.35, -0.6, 0.65, -0.85); c.stroke();
    c.beginPath(); c.moveTo(-0.55, -0.55); c.lineTo(0.55, -0.55); c.stroke();
    c.beginPath(); c.ellipse(0, 0.72, 0.32, 0.14, 0, 0, 7); c.fill();
    c.lineWidth = 0.035; for (const x of [-0.2, 0, 0.2]) { c.beginPath(); c.moveTo(x, -0.55); c.lineTo(x, 0.62); c.stroke(); }
  },
  // Hermes: el caduceo.
  hermes(c) {
    c.lineWidth = 0.1; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, -0.7); c.lineTo(0, 0.95); c.stroke();
    c.beginPath(); c.arc(0, -0.8, 0.12, 0, 7); c.fill();
    c.lineWidth = 0.08;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, 0.75); for (let t = 0; t <= 1; t += 0.05) c.lineTo(s * Math.sin(t * Math.PI * 2.5) * 0.32, 0.75 - t * 1.25); c.stroke(); }
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, -0.6); c.quadraticCurveTo(s * 0.5, -0.95, s * 0.8, -0.65); c.quadraticCurveTo(s * 0.45, -0.6, 0, -0.5); c.fill(); }
  },
  // Hefesto: martillo sobre yunque.
  hephaestus(c) {
    c.beginPath(); c.moveTo(-0.8, 0.35); c.lineTo(0.85, 0.35); c.quadraticCurveTo(0.6, 0.45, 0.4, 0.55); c.lineTo(0.3, 0.85); c.lineTo(-0.35, 0.85); c.lineTo(-0.45, 0.55); c.quadraticCurveTo(-0.65, 0.45, -0.8, 0.35); c.fill();
    c.save(); c.rotate(-0.6);
    c.fillRect(-0.06, -0.75, 0.12, 0.85);
    c.fillRect(-0.32, -0.95, 0.64, 0.26);
    c.restore();
  },
  // Ares: yelmo corintio con cimera.
  ares(c) {
    c.beginPath(); c.moveTo(-0.55, 0.85); c.lineTo(-0.6, -0.1); c.quadraticCurveTo(-0.55, -0.6, 0, -0.62); c.quadraticCurveTo(0.55, -0.6, 0.6, -0.1); c.lineTo(0.55, 0.85); c.lineTo(0.2, 0.85); c.lineTo(0.12, 0.25); c.lineTo(-0.12, 0.25); c.lineTo(-0.2, 0.85); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(-0.7, -0.45); c.quadraticCurveTo(0, -1.25, 0.7, -0.45); c.quadraticCurveTo(0, -0.85, -0.7, -0.45); c.fill();
    c.fillStyle = 'rgba(245,225,170,0.9)'; c.fillRect(-0.42, -0.08, 0.3, 0.1); c.fillRect(0.12, -0.08, 0.3, 0.1);
  },
  // Dioniso: racimo de uvas.
  dionysus(c) {
    const rows = [[-0.42, -0.14, 0.14, 0.42], [-0.28, 0, 0.28], [-0.14, 0.14], [0]];
    rows.forEach((r, i) => r.forEach((x) => { c.beginPath(); c.arc(x, -0.3 + i * 0.27, 0.15, 0, 7); c.fill(); }));
    c.lineWidth = 0.08; c.beginPath(); c.moveTo(0, -0.45); c.lineTo(0.1, -0.9); c.stroke();
    c.beginPath(); c.moveTo(0.1, -0.75); c.quadraticCurveTo(0.6, -1.0, 0.8, -0.55); c.quadraticCurveTo(0.4, -0.5, 0.1, -0.75); c.fill();
  },
  // Hera: pluma de pavo real (el «ojo» de Argos).
  hera(c) {
    c.lineWidth = 0.06; c.beginPath(); c.moveTo(0, 0.95); c.lineTo(0, -0.4); c.stroke();
    c.beginPath(); c.ellipse(0, -0.35, 0.48, 0.6, 0, 0, 7); c.fill();
    c.fillStyle = 'rgba(245,225,170,0.95)'; c.beginPath(); c.ellipse(0, -0.3, 0.26, 0.33, 0, 0, 7); c.fill();
    c.fillStyle = '#1a3a5a'; c.beginPath(); c.ellipse(0, -0.26, 0.13, 0.17, 0, 0, 7); c.fill();
  },
  // Gorgonas: cabeza de serpientes (por si se muestra la isla).
  gorgons(c) {
    c.beginPath(); c.arc(0, 0.1, 0.42, 0, 7); c.fill();
    c.lineWidth = 0.09; c.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; c.beginPath(); c.moveTo(Math.cos(a) * 0.4, 0.1 + Math.sin(a) * 0.4); c.quadraticCurveTo(Math.cos(a + 0.4) * 0.75, 0.1 + Math.sin(a + 0.4) * 0.75, Math.cos(a) * 0.9, 0.1 + Math.sin(a) * 0.9); c.stroke(); }
  },

  // ---------- Roma ----------
  // Vesta: la llama del hogar sobre su altar.
  vesta(c) {
    c.beginPath(); c.moveTo(0, -0.95); c.quadraticCurveTo(0.5, -0.4, 0.32, 0.05); c.quadraticCurveTo(0.2, 0.3, 0, 0.3); c.quadraticCurveTo(-0.2, 0.3, -0.32, 0.05); c.quadraticCurveTo(-0.45, -0.3, -0.12, -0.55); c.quadraticCurveTo(-0.05, -0.25, 0.05, -0.3); c.quadraticCurveTo(0.15, -0.6, 0, -0.95); c.fill();
    c.fillRect(-0.55, 0.4, 1.1, 0.16); c.fillRect(-0.35, 0.56, 0.7, 0.3); c.fillRect(-0.6, 0.82, 1.2, 0.13);
  },
  // Jano: dos perfiles espalda con espalda.
  janus(c) {
    for (const s of [-1, 1]) {
      c.beginPath(); c.moveTo(0, -0.8); c.quadraticCurveTo(s * 0.45, -0.85, s * 0.5, -0.4); c.lineTo(s * 0.68, -0.1); c.lineTo(s * 0.5, -0.02); c.quadraticCurveTo(s * 0.55, 0.2, s * 0.42, 0.3); c.quadraticCurveTo(s * 0.5, 0.45, s * 0.3, 0.55); c.lineTo(s * 0.25, 0.9); c.lineTo(0, 0.9); c.closePath(); c.fill();
    }
    c.fillStyle = '#f2e2b4'; c.fillRect(-0.02, -0.8, 0.04, 1.7);
  },
  // Marte: lanza y escudo redondo.
  mars(c) {
    c.beginPath(); c.arc(-0.12, 0.15, 0.55, 0, 7); c.fill();
    c.fillStyle = '#f2e2b4'; c.beginPath(); c.arc(-0.12, 0.15, 0.17, 0, 7); c.fill(); c.fillStyle = '#3a2410';
    c.lineWidth = 0.1; c.lineCap = 'round'; c.beginPath(); c.moveTo(-0.65, 0.9); c.lineTo(0.62, -0.62); c.stroke();
    c.beginPath(); c.moveTo(0.9, -0.92); c.lineTo(0.5, -0.66); c.lineTo(0.68, -0.48); c.closePath(); c.fill();
  },
  // ---------- El Norte ----------
  // Odín: el valknut, tres triángulos entrelazados.
  valknut(c) {
    c.lineWidth = 0.1; c.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const ox = Math.cos(i * 2.094 - 1.57) * 0.22, oy = Math.sin(i * 2.094 - 1.57) * 0.22 + 0.08;
      c.beginPath();
      for (let k = 0; k < 3; k++) { const a = k * 2.094 - 1.57; c.lineTo(ox + Math.cos(a) * 0.62, oy + Math.sin(a) * 0.62); }
      c.closePath(); c.stroke();
    }
  },
  // Freyr: el jabalí Gullinbursti.
  boar(c) {
    c.beginPath(); c.ellipse(0, 0.05, 0.62, 0.36, 0, 0, 7); c.fill();
    c.beginPath(); c.moveTo(0.5, -0.12); c.lineTo(0.95, 0.05); c.lineTo(0.5, 0.28); c.fill();
    c.beginPath(); c.moveTo(0.3, -0.25); c.lineTo(0.38, -0.5); c.lineTo(0.48, -0.22); c.fill();
    for (const x of [-0.4, -0.15, 0.2, 0.42]) c.fillRect(x - 0.05, 0.3, 0.1, 0.42);
    for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(-0.5 + i * 0.16, -0.24); c.lineTo(-0.44 + i * 0.16, -0.48); c.lineTo(-0.38 + i * 0.16, -0.24); c.fill(); }
  },
  // Njörðr: un barco.
  ship(c) {
    c.beginPath(); c.moveTo(-0.95, 0.15); c.quadraticCurveTo(0, 0.85, 0.95, 0.15); c.lineTo(0.75, 0.25); c.quadraticCurveTo(0, 0.6, -0.75, 0.25); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(-0.95, 0.15); c.quadraticCurveTo(-1, -0.25, -0.72, -0.3); c.lineTo(-0.75, 0.25); c.fill();
    c.fillRect(-0.04, -0.85, 0.08, 1.1);
    c.beginPath(); c.moveTo(-0.5, -0.75); c.lineTo(0.5, -0.75); c.lineTo(0.42, 0.1); c.lineTo(-0.42, 0.1); c.closePath(); c.globalAlpha *= 0.7; c.fill();
  },
  // Freyja: Brísingamen.
  necklace(c) {
    c.lineWidth = 0.07; c.beginPath(); c.arc(0, -0.3, 0.7, 0.15, Math.PI - 0.15); c.stroke();
    for (let i = 0; i < 7; i++) { const a = 0.35 + i * 0.4; c.beginPath(); c.arc(Math.cos(a) * 0.7, -0.3 + Math.sin(a) * 0.7, 0.1, 0, 7); c.fill(); }
    c.beginPath(); c.moveTo(0, 0.45); c.lineTo(0.2, 0.68); c.lineTo(0, 0.95); c.lineTo(-0.2, 0.68); c.closePath(); c.fill();
  },
  // Skaði: copo de nieve.
  snowflake(c) {
    c.lineWidth = 0.09; c.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      c.save(); c.rotate(i * Math.PI / 3);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -0.9); c.moveTo(0, -0.55); c.lineTo(-0.2, -0.75); c.moveTo(0, -0.55); c.lineTo(0.2, -0.75); c.stroke();
      c.restore();
    }
  },
  // Hel: rostro mitad vivo, mitad muerto.
  hel(c) {
    c.beginPath(); c.arc(0, 0, 0.78, 0, 7); c.fill();
    c.fillStyle = '#f2e2b4'; c.beginPath(); c.arc(0, 0, 0.66, -Math.PI / 2, Math.PI / 2); c.fill();
    c.beginPath(); c.arc(-0.3, -0.15, 0.12, 0, 7); c.fill();
    c.fillStyle = '#3a2410'; c.beginPath(); c.arc(0.3, -0.15, 0.12, 0, 7); c.fill();
    c.fillRect(0.15, 0.3, 0.32, 0.07);
  },
  // Týr: su runa, la flecha hacia arriba.
  tyr(c) {
    c.lineWidth = 0.15; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(0, 0.9); c.lineTo(0, -0.8); c.moveTo(-0.55, -0.25); c.lineTo(0, -0.85); c.lineTo(0.55, -0.25); c.stroke();
  },
  // Baldr: el sol.
  sun(c) {
    c.beginPath(); c.arc(0, 0, 0.42, 0, 7); c.fill();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.beginPath(); c.moveTo(Math.cos(a - 0.12) * 0.55, Math.sin(a - 0.12) * 0.55); c.lineTo(Math.cos(a) * 0.92, Math.sin(a) * 0.92); c.lineTo(Math.cos(a + 0.12) * 0.55, Math.sin(a + 0.12) * 0.55); c.fill(); }
  },
  // Heimdallr: el Gjallarhorn.
  horn(c) {
    c.beginPath(); c.moveTo(-0.85, -0.6); c.quadraticCurveTo(0.1, 0.9, 0.85, -0.1); c.lineTo(0.75, -0.45); c.quadraticCurveTo(0.1, 0.4, -0.75, -0.75); c.closePath(); c.fill();
    c.lineWidth = 0.06; for (const t of [0.3, 0.55]) { c.beginPath(); c.arc(-0.85 + t * 1.6, -0.3 + t * 0.45, 0.14, 0, 7); c.stroke(); }
  },
  // Loki: dos serpientes entrelazadas (Urnes).
  snake(c) {
    c.lineWidth = 0.13; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-0.7, 0.8); c.bezierCurveTo(0.9, 0.4, -0.9, -0.3, 0.6, -0.75); c.stroke();
    c.beginPath(); c.moveTo(0.7, 0.8); c.bezierCurveTo(-0.9, 0.4, 0.9, -0.3, -0.6, -0.75); c.stroke();
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 0.65, -0.78, 0.17, 0.11, s * 0.4, 0, 7); c.fill(); }
  },
  // Þórr: Mjölnir.
  mjolnir(c) {
    c.beginPath(); c.moveTo(-0.75, -0.75); c.lineTo(0.75, -0.75); c.lineTo(0.62, -0.15); c.lineTo(-0.62, -0.15); c.closePath(); c.fill();
    c.fillRect(-0.1, -0.15, 0.2, 0.85);
    c.beginPath(); c.arc(0, 0.82, 0.13, 0, 7); c.fill();
  },
  // Iðunn: la manzana.
  apple(c) {
    c.beginPath(); c.moveTo(0, -0.35); c.bezierCurveTo(0.95, -0.85, 1.0, 0.75, 0, 0.8); c.bezierCurveTo(-1.0, 0.75, -0.95, -0.85, 0, -0.35); c.fill();
    c.lineWidth = 0.08; c.beginPath(); c.moveTo(0, -0.35); c.lineTo(0.08, -0.75); c.stroke();
    c.beginPath(); c.ellipse(0.32, -0.68, 0.22, 0.09, -0.4, 0, 7); c.fill();
  },
  // Frigg: el huso.
  spindle(c) {
    c.lineWidth = 0.08; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, -0.95); c.lineTo(0, 0.95); c.stroke();
    c.beginPath(); c.ellipse(0, -0.15, 0.32, 0.55, 0, 0, 7); c.fill();
    c.beginPath(); c.ellipse(0, 0.62, 0.32, 0.1, 0, 0, 7); c.fill();
    c.strokeStyle = '#f2e2b4'; c.lineWidth = 0.04;
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-0.3, -0.5 + i * 0.18); c.lineTo(0.3, -0.42 + i * 0.18); c.stroke(); }
  },
};

// Medallón con el símbolo. state: 'todo' (algo que hacer), 'ready', 'done', 'unknown'.
export function drawGodMedallion(ctx, id, x, y, r, state = 'todo') {
  const draw = S[id];
  if (!draw) return;
  const ring = state === 'ready' ? '#3fc0d0' : state === 'done' ? '#8a7a5a' : '#e0b24a';
  const face = state === 'done' ? '#d9ccaa' : '#f2e2b4';
  ctx.save();
  ctx.globalAlpha = state === 'unknown' ? 0.55 : 1;
  ctx.translate(x, y);
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = r * 0.35; ctx.shadowOffsetY = r * 0.1;
  ctx.fillStyle = face; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = Math.max(1.5, r * 0.16); ctx.strokeStyle = ring; ctx.stroke();
  ctx.lineWidth = Math.max(0.6, r * 0.05); ctx.strokeStyle = '#5a3e18'; ctx.beginPath(); ctx.arc(0, 0, r * 0.84, 0, 7); ctx.stroke();
  ctx.scale(r * 0.62, r * 0.62);
  ctx.fillStyle = '#3a2410'; ctx.strokeStyle = '#3a2410';
  draw(ctx);
  ctx.restore();
}
