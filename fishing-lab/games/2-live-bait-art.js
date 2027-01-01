// Everything Live Bait draws: the eight links of the food chain, the sky, the sea and the boat.
(() => {
  const { TAU, clamp, lerp, mix, dot, path } = Lab;
  const NIGHT = '#081a30';

  // h: half height as a share of length. peak: lower pushes the bulk toward the head.
  const SPECIES = [
    { name: 'Worm' },
    { name: 'Minnow', h: 0.1, peak: 0.66, back: '#f5b83d', belly: '#fff0b8', fin: '#e0912f', tail: 'fork', mark: 'stripe', dorsal: [[0.42, 0.56, 0.1]] },
    { name: 'Perch', h: 0.155, peak: 0.6, back: '#6fbf5b', belly: '#f4efb0', fin: '#f0803c', tail: 'fork', mark: 'bars', dorsal: [[0.26, 0.5, 0.15, 5], [0.56, 0.72, 0.1]] },
    { name: 'Snapper', h: 0.19, peak: 0.52, back: '#f0613f', belly: '#ffd3b0', fin: '#c23c34', tail: 'round', mark: 'spots', dorsal: [[0.25, 0.72, 0.13, 7]] },
    { name: 'Barracuda', h: 0.085, peak: 0.66, back: '#9a8fe0', belly: '#ece8ff', fin: '#6f5fc0', tail: 'fork', mark: 'blots', jaw: 1, dorsal: [[0.4, 0.5, 0.09], [0.72, 0.82, 0.08]] },
    { name: 'Tuna', h: 0.145, peak: 0.6, back: '#2f9be0', belly: '#eef7fb', fin: '#ffd23f', tail: 'moon', mark: 'finlets', dorsal: [[0.34, 0.46, 0.13], [0.56, 0.62, 0.13]] },
    { name: 'Shark', h: 0.14, peak: 0.6, back: '#9fb6c4', belly: '#f7fafb', fin: '#7f98a8', tail: 'shark', mark: 'gills', jaw: 1, dorsal: [[0.36, 0.54, 0.19], [0.78, 0.84, 0.05]] },
    { name: 'Whale', h: 0.165, peak: 0.5, blunt: 0.8, back: '#4d68a8', belly: '#dfe8f4', fin: '#3d5590', tail: 'fluke', mark: 'grooves', dorsal: [[0.66, 0.76, 0.05]] },
  ];

  const width = (s, u) => {
    let p = Math.sin(Math.PI * u ** s.peak) ** 0.85;
    if (s.blunt && u < 0.4) p = Math.max(p, s.blunt * Math.sqrt(clamp(1 - (1 - u / 0.2) ** 2, 0, 1)) * (u < 0.2 ? 1 : 0), u >= 0.2 ? s.blunt : 0);
    return Math.max(p || 0, u > 0.6 ? 0.17 : 0) * s.h;
  };

  /** A swimming creature with a bending spine. danger draws it as a dark shape with a lit edge. */
  const creature = (g, k, x, y, angle, len, { wag = 0, flex = 1, mouth = 0, danger = false, look = null, flip = Math.cos(angle) < 0, flash = 0, alpha = 1 } = {}) => {
    const s = SPECIES[k], N = k === 7 ? 40 : 18, top = [], bot = [];
    const tone = (c) => (danger ? mix(c, NIGHT, 0.9) : flash ? mix(c, '#ffffff', flash) : c);
    const bend = (u) => Math.sin(wag - u * 3.4) * len * 0.075 * u * u * flex * (k === 7 ? 0.7 : 1);
    const at = (u) => ({ x: len * (0.5 - u * 0.84), y: bend(u) });
    for (let i = 0; i <= N; i++) { const u = i / N, p = at(u), w = width(s, u) * len; top.push({ x: p.x, y: p.y - w }); bot.push({ x: p.x, y: p.y + w * (1 + mouth * (k === 7 ? 0.55 : 0.25) * Math.max(0, 1 - u / 0.3)) }); }
    const edge = (u) => { const f = u * N, i = Math.min(N - 1, Math.floor(f)); return { x: lerp(top[i].x, top[i + 1].x, f - i), y: lerp(top[i].y, top[i + 1].y, f - i) }; };
    const body = () => { g.beginPath(); top.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); for (let i = N; i >= 0; i--) g.lineTo(bot[i].x, bot[i].y); g.closePath(); };

    g.save();
    g.globalAlpha *= alpha;
    g.translate(x, y);
    g.rotate(angle);
    if (flip) g.scale(1, -1);

    // tail
    const end = at(1), pre = at(0.9);
    g.save();
    g.translate(end.x, end.y);
    g.rotate(Math.atan2(pre.y - end.y, pre.x - end.x) * 1.6 + Math.sin(wag - 4) * 0.22 * flex);
    g.fillStyle = tone(s.fin);
    const t = len * (k === 5 || k === 7 ? 0.19 : 0.15);
    g.beginPath();
    g.moveTo(len * 0.03, 0);
    if (s.tail === 'round') { g.quadraticCurveTo(-t * 0.3, -t * 0.95, -t, -t * 0.75); g.quadraticCurveTo(-t * 1.15, 0, -t, t * 0.75); g.quadraticCurveTo(-t * 0.3, t * 0.95, len * 0.03, 0); }
    else if (s.tail === 'moon') { g.quadraticCurveTo(-t * 0.1, -t * 0.9, -t * 0.85, -t * 1.25); g.quadraticCurveTo(-t * 0.25, 0, -t * 0.85, t * 1.25); g.quadraticCurveTo(-t * 0.1, t * 0.9, len * 0.03, 0); }
    else if (s.tail === 'shark') { g.quadraticCurveTo(-t * 0.3, -t * 0.8, -t * 1.3, -t * 1.45); g.quadraticCurveTo(-t * 0.5, -t * 0.1, -t * 0.7, t * 0.75); g.quadraticCurveTo(-t * 0.1, t * 0.4, len * 0.03, 0); }
    else if (s.tail === 'fluke') { const q = 0.35 + 0.65 * Math.abs(Math.cos(wag - 4)); g.quadraticCurveTo(-t * 0.2, -t * q, -t * 1.15, -t * 1.05 * q); g.quadraticCurveTo(-t * 0.55, 0, -t * 1.15, t * 0.8 * q); g.quadraticCurveTo(-t * 0.2, t * q, len * 0.03, 0); }
    else { g.lineTo(-t * 1.1, -t * 0.95); g.quadraticCurveTo(-t * 0.45, 0, -t * 1.1, t * 0.95); }
    g.fill();
    g.restore();

    // fins along the back, spiny or smooth
    g.fillStyle = tone(s.fin);
    for (const [a, b, h, spines] of s.dorsal) {
      const p = edge(a), q = edge(b), H = h * len;
      g.beginPath();
      g.moveTo(p.x, p.y + len * 0.02);
      if (spines) for (let i = 0; i <= spines; i++) { const r = edge(lerp(a, b, i / spines)), e = H * Math.sin(((i + 1) / (spines + 2)) * Math.PI); g.lineTo(r.x - len * 0.02, r.y - e); g.lineTo(r.x - len * 0.03, r.y - e * 0.6); }
      else { g.quadraticCurveTo(lerp(p.x, q.x, 0.4), p.y - H * 0.7, q.x - len * 0.03, lerp(p.y, q.y, 0.7) - H); g.quadraticCurveTo(q.x + len * 0.01, q.y - H * 0.4, q.x, q.y + len * 0.02); }
      g.fill();
    }
    const under = bot[Math.round(N * 0.62)];
    g.beginPath(); g.moveTo(under.x + len * 0.05, under.y - len * 0.02); g.lineTo(under.x - len * 0.06, under.y + len * 0.06); g.lineTo(under.x - len * 0.04, under.y - len * 0.02); g.fill();

    body();
    g.fillStyle = tone(s.back);
    g.fill();
    g.save();
    body();
    g.clip();
    // belly
    g.fillStyle = tone(s.belly);
    g.beginPath();
    for (let i = 0; i <= N; i++) { const p = at(i / N); g.lineTo(p.x, p.y + width(s, i / N) * len * (k === 7 ? 0.22 : 0.3)); }
    for (let i = N; i >= 0; i--) g.lineTo(bot[i].x, bot[i].y + len * 0.1);
    g.fill();
    if (!danger) {
      const dark = mix(s.back, NIGHT, 0.45);
      g.fillStyle = g.strokeStyle = dark;
      if (s.mark === 'bars') for (let i = 0; i < 6; i++) { const p = edge(0.28 + i * 0.11); g.globalAlpha = alpha * 0.55; g.beginPath(); g.moveTo(p.x - len * 0.022, p.y); g.lineTo(p.x + len * 0.022, p.y); g.lineTo(p.x, p.y + len * s.h * 1.35); g.fill(); }
      if (s.mark === 'spots' || s.mark === 'blots') for (let i = 0; i < 11; i++) { const u = 0.26 + i * 0.058, p = at(u); g.globalAlpha = alpha * 0.4; g.beginPath(); g.ellipse(p.x, p.y - width(s, u) * len * (i % 2 ? 0.55 : 0.1), len * 0.016, len * (s.mark === 'blots' ? 0.024 : 0.016), 0, 0, TAU); g.fill(); }
      if (s.mark === 'stripe') { g.globalAlpha = alpha * 0.5; g.lineWidth = len * 0.022; g.beginPath(); for (let i = 4; i <= N; i++) { const p = at(i / N); g.lineTo(p.x, p.y); } g.stroke(); }
      if (s.mark === 'gills') { g.globalAlpha = alpha * 0.5; g.lineWidth = len * 0.007; for (let i = 0; i < 4; i++) { const p = at(0.24 + i * 0.022); g.beginPath(); g.moveTo(p.x, p.y - len * 0.045); g.quadraticCurveTo(p.x - len * 0.012, p.y, p.x, p.y + len * 0.035); g.stroke(); } }
      if (s.mark === 'grooves') { g.globalAlpha = alpha * 0.25; g.lineWidth = len * 0.005; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(len * 0.5, len * (0.05 + i * 0.021)); g.quadraticCurveTo(len * 0.2, len * (0.07 + i * 0.022), -len * 0.05, len * (0.055 + i * 0.02)); g.stroke(); } }
      g.globalAlpha = alpha * 0.3;
      g.strokeStyle = '#fff';
      g.lineWidth = len * 0.018;
      g.beginPath();
      for (let i = Math.ceil(N * 0.1); i < N * 0.7; i++) g.lineTo(top[i].x, top[i].y + len * 0.028);
      g.stroke();
    }
    g.globalAlpha = alpha;
    g.restore();
    if (s.mark === 'finlets') { g.fillStyle = tone(s.fin); for (let i = 0; i < 5; i++) { const p = edge(0.68 + i * 0.055); g.beginPath(); g.moveTo(p.x + len * 0.012, p.y + 1); g.lineTo(p.x - len * 0.014, p.y - len * 0.026); g.lineTo(p.x - len * 0.01, p.y + 1); g.fill(); } }
    if (danger) { g.strokeStyle = 'rgb(140 190 230 / .5)'; g.lineWidth = Math.max(1.5, len * 0.009); g.beginPath(); top.forEach((p) => g.lineTo(p.x, p.y)); g.stroke(); }

    // mouth
    if (mouth > 0.03 || s.jaw) {
      const m = Math.max(mouth, 0.06), back = len * (k === 7 ? 0.27 : 0.3), gape = len * (k === 7 ? 0.085 : 0.11) * m, front = len * (k === 7 ? 0.495 : 0.51);
      g.fillStyle = '#4a0f1f';
      g.beginPath(); g.moveTo(back, len * 0.02); g.quadraticCurveTo(lerp(back, front, 0.5), -gape * 0.7, front, -gape); g.lineTo(front, gape * 1.15 + len * 0.01); g.quadraticCurveTo(lerp(back, front, 0.5), gape * 0.9, back, len * 0.02); g.fill();
      if (s.jaw || danger) { g.fillStyle = '#fff'; for (const d of [-1, 1]) for (let i = 0; i < 4; i++) { const f = 0.35 + i * 0.18, px = lerp(back, front, f), py = d * gape * f ** 0.8 * (d > 0 ? 1.1 : 1); g.beginPath(); g.moveTo(px - len * 0.016, py); g.lineTo(px, py - d * (gape * 0.45 + len * 0.006)); g.lineTo(px + len * 0.016, py); g.fill(); } }
    }
    // side fin flaps
    const fp = at(0.34);
    g.save();
    g.translate(fp.x, fp.y + width(s, 0.34) * len * 0.35);
    g.rotate(0.55 + Math.sin(wag * 0.6) * 0.3);
    g.fillStyle = tone(mix(s.fin, '#000000', 0.08));
    g.beginPath(); g.moveTo(len * 0.03, 0); g.quadraticCurveTo(-len * 0.05, -len * 0.05, -len * (k === 7 ? 0.2 : k >= 5 ? 0.15 : 0.11), len * 0.012); g.quadraticCurveTo(-len * 0.04, len * 0.035, len * 0.03, 0); g.fill();
    g.restore();
    // eye follows whatever it is thinking about
    const eu = k === 7 ? 0.31 : 0.15, ep = at(eu), ey = ep.y - width(s, eu) * len * (k === 7 ? 0.08 : 0.3), er = Math.max(1.6, len * (k === 7 ? 0.011 : k === 6 ? 0.018 : 0.03) * (1 + mouth * 0.25));
    dot(g, ep.x, ey, er * 1.1, danger ? '#ff4b3e' : '#ffffff');
    let lx = 0.35, ly = 0;
    if (look !== null) { const d = look - angle; lx = Math.cos(d) * 0.42; ly = Math.sin(d) * 0.42 * (flip ? -1 : 1); }
    dot(g, ep.x + lx * er, ey + ly * er, er * 0.58, danger ? '#3a0505' : '#0d1c28');
    g.restore();
  };

  const worm = (g, x, y, t, size = 1) => {
    const pts = [];
    for (let i = 0; i < 12; i++) pts.push({ x: x + Math.sin(t * 8 + i * 0.75) * (2 + i * 0.55) * size, y: y - 5 * size + i * 3.6 * size });
    path(g, pts, '#b94b4b', 10 * size);
    path(g, pts, '#f08a7b', 7 * size);
    for (let i = 2; i < 11; i += 3) dot(g, pts[i].x, pts[i].y, 1.8 * size, '#ffc2b3');
  };

  // ---------- sky, one time of day for each link in the chain ----------
  const SKIES = [
    ['#8fd3e8', '#fbe3bd', '#fff3cf'], ['#6cc4ec', '#d9f2f2', '#fffbe6'], ['#57b4ea', '#cfeef7', '#ffffff'], ['#64a9dc', '#ffe2b0', '#fff0c0'],
    ['#6f7fc4', '#ffb27d', '#ffe2a0'], ['#5a4b94', '#ff8c7a', '#ffc27d'], ['#172250', '#4b3f83', '#f3ecd2'], ['#0d1638', '#2c3a78', '#f6f1dc'],
  ];
  const skyAt = (k) => { const i = clamp(Math.floor(k), 0, 6), f = k - i; return [0, 1, 2].map((n) => mix(SKIES[i][n], SKIES[i + 1][n], f)); };
  const swell = (x, t) => Math.sin(x * 0.009 + t * 1.3) * 9 + Math.sin(x * 0.021 - t * 1.7) * 4;

  const sky = (g, v, k, t) => {
    const [hi, lo, sun] = skyAt(k), grad = g.createLinearGradient(0, Math.min(-700, v.t), 0, 0);
    grad.addColorStop(0, hi); grad.addColorStop(1, lo);
    g.fillStyle = grad; g.fillRect(v.l, v.t, v.w, 40 - v.t);
    const night = clamp(k - 4.6, 0, 1);
    if (night) for (let i = 0; i < 70; i++) { g.globalAlpha = night * (0.45 + 0.45 * Math.sin(t * 1.5 + i * 2)); dot(g, v.l + ((i * 397) % 2300), -130 - ((i * 211) % 900), 2 + (i % 3) * 0.8, '#fff'); }
    g.globalAlpha = 1;
    const sx = v.l + v.w * 0.7, sy = -470 + Math.abs(k - 2) * 62 - night * 190;
    g.globalAlpha = 0.18; dot(g, sx, sy, 150 + Math.sin(t) * 5, sun); g.globalAlpha = 0.28; dot(g, sx, sy, 112, sun); g.globalAlpha = 1; dot(g, sx, sy, 76, sun);
    g.fillStyle = mix('#ffffff', hi, 0.35 + night * 0.45);
    for (let i = 0; i < 7; i++) {
      const x = v.l * 0.8 + ((i * 433 + t * (9 + i * 2)) % 2900) - 350, y = -610 + ((i * 167) % 330), w = 120 + (i % 3) * 46;
      g.globalAlpha = 0.72; g.beginPath(); g.ellipse(x, y, w, 21, 0, 0, TAU); g.ellipse(x + w * 0.2, y - 19, w * 0.5, 25, 0, 0, TAU); g.ellipse(x - w * 0.3, y - 11, w * 0.4, 18, 0, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
    for (const [f, c, n] of [[0.75, 0.4, 5], [0.55, 0.6, 4]]) {
      g.fillStyle = mix(lo, mix(hi, '#1d3a5f', 0.5), c);
      for (let i = 0; i < n; i++) { const x = v.l * f + i * 620 + f * 260, w = 230 + (i * 97) % 160, h = 62 + (i * 53) % 70; g.beginPath(); g.moveTo(x - w, 30); g.quadraticCurveTo(x - w * 0.5, -h * 0.5, x - w * 0.1, -h); g.quadraticCurveTo(x + w * 0.35, -h * 0.9, x + w, 30); g.fill(); }
    }
  };

  const DEPTHS = [[0, '#2fa3c4'], [450, '#2487b8'], [1100, '#1b62a0'], [1800, '#173f7d'], [2500, '#122556'], [3300, '#0b1234'], [9000, '#070b22']];
  const water = (y) => { for (let i = 1; i < DEPTHS.length; i++) if (y < DEPTHS[i][0]) { const [a, c] = DEPTHS[i - 1], [b, d] = DEPTHS[i]; return mix(c, d, (y - a) / (b - a)); } return DEPTHS[6][1]; };

  const sea = (g, v, k, t) => {
    const night = clamp(k - 4.6, 0, 1), from = Math.max(v.t, -20), to = v.t + v.h;
    if (to < -20) return;
    const grad = g.createLinearGradient(0, from, 0, to), shade = (y) => mix(water(Math.max(0, y)), NIGHT, night * 0.45 * clamp(1 - y / 900, 0, 1));
    for (let i = 0; i <= 6; i++) grad.addColorStop(i / 6, shade(lerp(from, to, i / 6)));
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(v.l, to);
    if (v.t < 20) for (let x = v.l; x <= v.l + v.w + 16; x += 16) g.lineTo(x, swell(x, t)); else { g.lineTo(v.l, v.t); g.lineTo(v.l + v.w, v.t); }
    g.lineTo(v.l + v.w, to); g.fill();
    if (v.t < 20) {
      g.strokeStyle = mix('#eafcff', skyAt(k)[1], 0.3); g.lineWidth = 5; g.beginPath(); for (let x = v.l; x <= v.l + v.w + 16; x += 16) g.lineTo(x, swell(x, t)); g.stroke();
      g.strokeStyle = 'rgb(255 255 255 / .16)'; g.lineWidth = 4;
      for (let i = 0; i < 26; i++) { const x = v.l + ((i * 277 + t * 14) % (v.w + 120)) - 60, y = 34 + (i * 61) % 260; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 26, y - 8, x + 52, y); g.stroke(); }
    }
    // shafts of light fade with depth
    const light = clamp(1 - Math.max(0, v.t) / 1500, 0, 1) * (1 - night * 0.6);
    if (light && to > 300) for (let i = 0; i < 8; i++) {
      const x = v.l * 0.35 + i * 290 + Math.sin(t * 0.3 + i) * 40, x0 = x + Math.floor((v.l - x) / 2320 + 1) * 2320 - 250, w = 46 + (i * 37) % 80;
      const ray = g.createLinearGradient(0, 0, 0, 1700); ray.addColorStop(0, `rgb(255 255 235 / ${0.13 * light * (0.7 + 0.3 * Math.sin(t * 0.8 + i * 2))})`); ray.addColorStop(1, 'rgb(255 255 235 / 0)');
      g.fillStyle = ray; g.beginPath(); g.moveTo(x0, 12); g.lineTo(x0 + w, 12); g.lineTo(x0 + w * 2.6 - 420, 1700); g.lineTo(x0 - 420, 1700); g.fill();
    }
    // drifting specks in three layers, glowing once it is dark enough
    if (to > 60) for (let i = 0; i < 90; i++) {
      const z = 0.4 + (i % 3) * 0.3, H = v.h + 60, W = v.w + 60;
      const x = v.l + ((((i * 311 - v.l * z + Math.sin(t * 0.5 + i) * 20) % W) + W) % W) - 30, y = v.t + ((((i * 197 - v.t * z - t * 8 * z) % H) + H) % H) - 30;
      if (y < 20) continue;
      const deep = clamp((y - 1700) / 900, 0, 1);
      g.globalAlpha = (0.1 + 0.2 * z) * (1 + deep * (0.5 + Math.sin(t * 2 + i)));
      dot(g, x, y, 1.2 + z * 2.4, mix('#ffffff', '#7ff5e0', deep));
    }
    g.globalAlpha = 1;
    // far off shoals, only ever shapes
    if (to > 500) for (let i = 0; i < 4; i++) {
      const W = v.w + 700, x0 = v.l + ((((i * 530 + t * (16 + i * 7) - v.l * 0.4) % W) + W) % W) - 350, y0 = 520 + i * 620 + ((v.t - i * 620) * 0.3);
      if (y0 < v.t - 90 || y0 > to + 90) continue;
      g.globalAlpha = 0.16; g.fillStyle = '#06182c';
      for (let j = 0; j < 13; j++) { const x = x0 + ((j * 47) % 210) - 100, y = y0 + ((j * 31) % 110) - 55 + Math.sin(t * 2 + j) * 4; g.beginPath(); g.ellipse(x, y, 15, 5, 0, 0, TAU); g.moveTo(x - 12, y); g.lineTo(x - 23, y - 6); g.lineTo(x - 23, y + 6); g.fill(); }
      g.globalAlpha = 1;
    }
  };

  /** The sea bed under each fishing spot. Seven kinds, deeper and stranger as you go. */
  const bed = (g, v, kind, cx, y, t) => {
    if (v.t + v.h < y - 480) return;
    const base = water(y), far = mix(base, NIGHT, 0.35), near = mix(base, NIGHT, 0.68);
    const ground = (dy, color, amp, f) => { g.fillStyle = color; g.beginPath(); g.moveTo(v.l, v.t + v.h + 20); for (let x = v.l; x <= v.l + v.w + 30; x += 30) g.lineTo(x, y + dy + Math.sin(x * f) * amp + Math.sin(x * f * 2.7 + 1) * amp * 0.4); g.lineTo(v.l + v.w + 30, v.t + v.h + 20); g.fill(); };
    const weed = (x, h, color, w) => { const pts = []; for (let i = 0; i <= 8; i++) pts.push({ x: x + Math.sin(t * 1.1 + x * 0.02 + i * 0.5) * i * i * 0.5, y: y + 30 - (h * i) / 8 }); path(g, pts, color, w); };
    const each = (n, gap, fn) => { for (let i = 0; i < n; i++) fn(cx + (i - (n - 1) / 2) * gap + ((i * 73) % 50) - 25, i); };
    if (kind === 0 || kind === 1) each(26, 68, (x, i) => weed(x, 80 + (i * 47) % (kind ? 190 : 120), far, 11));
    if (kind === 3) each(13, 145, (x, i) => { weed(x, 300 + (i * 67) % 170, far, 15); for (let j = 2; j < 8; j++) { const q = x + Math.sin(t * 1.1 + x * 0.02 + j * 0.5) * j * j * 0.5; g.fillStyle = far; g.beginPath(); g.ellipse(q + (j % 2 ? 16 : -16), y + 30 - j * 40, 18, 6, j % 2 ? -0.5 : 0.5, 0, TAU); g.fill(); } });
    ground(10, far, 17, 0.006);
    if (kind === 2) each(13, 128, (x, i) => {
      const c = mix(['#e0657f', '#f0a04b', '#9d6bd6', '#3fb8a8'][i % 4], base, 0.52), h = 62 + (i * 41) % 76;
      if (i % 3 === 0) { dot(g, x, y + 22, h * 0.52, c); g.strokeStyle = mix(c, base, 0.45); g.lineWidth = 3; for (let j = 1; j < 4; j++) { g.beginPath(); g.arc(x, y + 22, h * 0.13 * j, Math.PI, TAU); g.stroke(); } }
      else for (let j = -2; j <= 2; j++) { const q = [{ x, y: y + 42 }, { x: x + j * 15, y: y - h * 0.35 }, { x: x + j * 25, y: y - h + Math.abs(j) * 18 }]; path(g, q, c, 13); dot(g, q[2].x, q[2].y, 9, mix(c, '#ffffff', 0.18)); }
    });
    if (kind === 4) {
      g.fillStyle = near; g.save(); g.translate(cx + 250, y + 24); g.rotate(-0.13);
      g.beginPath(); g.moveTo(-330, -120); g.lineTo(-250, -34); g.lineTo(190, -46); g.lineTo(275, -165); g.lineTo(235, 40); g.lineTo(-270, 62); g.fill();
      path(g, [{ x: -70, y: -30 }, { x: -96, y: -345 }], near, 15); path(g, [{ x: -185, y: -235 }, { x: 10, y: -252 }], near, 9); path(g, [{ x: 100, y: -40 }, { x: 128, y: -215 }], near, 13);
      for (const q of [[-96, -345, -250, -60], [-96, -345, 190, -50]]) path(g, [{ x: q[0], y: q[1] }, { x: q[2], y: q[3] }], near, 2.5);
      for (let i = 0; i < 5; i++) dot(g, -190 + i * 78, -2, 12, base); g.restore();
    }
    if (kind === 5) each(9, 205, (x, i) => {
      const h = 105 + (i * 83) % 190; g.fillStyle = near; g.beginPath(); g.moveTo(x - 58, y + 50); g.lineTo(x - 15, y - h); g.lineTo(x + 15, y - h); g.lineTo(x + 62, y + 50); g.fill();
      g.globalAlpha = 0.26; dot(g, x, y - h, 40 + Math.sin(t * 2 + i) * 5, '#ff8a3c'); g.globalAlpha = 1; dot(g, x, y - h + 2, 12, '#ffb45e');
      for (let j = 0; j < 5; j++) { const q = (t * 0.32 + j / 5 + i * 0.3) % 1; g.globalAlpha = (1 - q) * 0.35; dot(g, x + Math.sin(q * 9 + i) * 15, y - h - q * 210, 5 + q * 18, '#9fb4c8'); } g.globalAlpha = 1;
    });
    if (kind === 6) { const c = mix(base, '#dfe6ee', 0.32); for (let i = 0; i < 10; i++) { const x = cx - 420 + i * 82, h = 235 * Math.sin(((i + 1.4) / 12) * Math.PI); g.strokeStyle = c; g.lineWidth = 13; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y + 30); g.quadraticCurveTo(x - 62, y - h * 0.7, x + 26, y - h); g.stroke(); } each(22, 74, (x, i) => { g.globalAlpha = 0.55 + 0.45 * Math.sin(t * 1.4 + i * 1.7); dot(g, x, y - 8 - (i * 37) % 58, 4, '#7ff5e0'); g.globalAlpha = 1; }); }
    ground(44, near, 20, 0.0085);
    if (kind < 2) each(20, 88, (x, i) => weed(x + 30, 48 + (i * 29) % 74, near, 9));
  };

  /** Boat, angler and rod. Returns nothing; the rod tip is worked out by the game. */
  const boat = (g, { x, y, tilt, hand, tip, bend, lean, t, look }) => {
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    path(g, [{ x: -32, y: -50 }, { x: -16 + lean * 10, y: -100 }], '#24404c', 21); path(g, [{ x: 14, y: -50 }, { x: -6 + lean * 10, y: -100 }], '#24404c', 21);
    path(g, [{ x: -11 + lean * 12, y: -106 }, { x: -9 + lean * 24, y: -156 }], '#d9483b', 44);
    const hx = -5 + lean * 32, hy = -203;
    dot(g, hx, hy, 24, '#f2d6a2'); dot(g, hx + 9 + look * 3, hy - 2, 3.4, '#24404c'); g.fillStyle = '#c89a5c'; g.fillRect(hx + 18, hy, 12, 8);
    g.fillStyle = '#e0a93f'; g.beginPath(); g.ellipse(hx, hy - 15, 43, 8, -0.06, 0, TAU); g.fill(); g.beginPath(); g.roundRect(hx - 21, hy - 45, 42, 31, [13, 13, 2, 2]); g.fill(); g.fillStyle = '#b6402f'; g.fillRect(hx - 21, hy - 24, 42, 8);
    g.restore();
    path(g, [{ x: x - 12 + lean * 20, y: y - 146 }, { x: lerp(x, hand.x, 0.55), y: lerp(y - 140, hand.y, 0.5) + 16 }, hand], '#d9483b', 14); dot(g, hand.x, hand.y, 9.5, '#f2d6a2');
    // rod: a curve pulled over by whatever it is carrying
    const mx = lerp(hand.x, tip.x, 0.55) + bend.x, my = lerp(hand.y, tip.y, 0.55) + bend.y;
    g.lineCap = 'round';
    for (const [w, c, a] of [[9, '#4a2c1a', 1], [3, '#a8714a', 1]]) { g.globalAlpha = a; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(hand.x - (tip.x - hand.x) * 0.16, hand.y - (tip.y - hand.y) * 0.16); g.lineTo(hand.x, hand.y); g.quadraticCurveTo(mx, my, tip.x, tip.y); g.stroke(); }
    dot(g, hand.x + 5, hand.y + 15, 12, '#39464c'); dot(g, hand.x + 5 + Math.cos(t) * 11, hand.y + 15 + Math.sin(t) * 11, 4.5, '#e0a93f');
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    g.fillStyle = '#b6402f'; g.beginPath(); g.moveTo(-158, -60); g.lineTo(168, -72); g.quadraticCurveTo(138, 26, 86, 36); g.lineTo(-112, 36); g.quadraticCurveTo(-150, 18, -158, -60); g.fill();
    g.fillStyle = '#f7ead0'; g.beginPath(); g.moveTo(-160, -66); g.lineTo(172, -78); g.lineTo(167, -56); g.lineTo(-156, -45); g.fill();
    g.fillStyle = '#8c2f24'; g.fillRect(-142, -12, 268, 7);
    g.restore();
  };

  const gull = (g, x, y, t, s, color) => { const f = Math.sin(t * 7) * 13 * s; g.strokeStyle = color; g.lineWidth = 5 * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 27 * s, y - f); g.quadraticCurveTo(x - 11 * s, y - 11 * s, x, y); g.quadraticCurveTo(x + 11 * s, y - 11 * s, x + 27 * s, y - f); g.stroke(); dot(g, x, y + 1, 5 * s, color); };

  const jelly = (g, x, y, t, r, hue) => {
    const p = 1 + Math.sin(t * 2.4) * 0.1;
    g.globalAlpha = 0.2; dot(g, x, y, r * 1.75, hue); g.globalAlpha = 0.85;
    for (let i = -2; i <= 2; i++) { const pts = []; for (let j = 0; j < 7; j++) pts.push({ x: x + i * r * 0.32 + Math.sin(t * 2.6 + j * 0.8 + i) * 6, y: y + j * r * 0.32 }); path(g, pts, hue, 3.5); }
    g.fillStyle = mix(hue, '#ffffff', 0.35); g.beginPath(); g.ellipse(x, y, r * p, r * 0.85 / p, 0, Math.PI, TAU); g.quadraticCurveTo(x + r * 0.5, y + r * 0.28, x, y + r * 0.08); g.quadraticCurveTo(x - r * 0.5, y + r * 0.28, x - r * p, y); g.fill();
    g.globalAlpha = 1;
  };

  window.LiveBaitArt = { SPECIES, creature, worm, sky, sea, bed, boat, gull, jelly, swell, skyAt };
})();
