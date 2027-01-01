// Shared plumbing for every attempt: loop, mouse, sound, particles, fish drawing.
// Plain scripts on purpose, so index.html works by double-clicking it.
(() => {
  const W = 1280, H = 720, TAU = Math.PI * 2, STEP = 1 / 120;
  const $ = (id) => document.getElementById(id);
  const calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- maths ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
  const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
  /** Move `a` toward `b` by at most `max`. */
  const toward = (a, b, max) => a + clamp(b - a, -max, max);
  const mix = (c1, c2, t) => {
    const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    const a = p(c1), b = p(c2);
    return '#' + a.map((v, i) => Math.round(lerp(v, b[i], clamp(t, 0, 1))).toString(16).padStart(2, '0')).join('');
  };
  /** Distance from point p to segment ab, plus the closest point. */
  const segDist = (p, a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const x = a.x + dx * t, y = a.y + dy * t;
    return { d: Math.hypot(p.x - x, p.y - y), x, y, t };
  };
  /** Where segments ab and cd cross, or null. */
  const cross = (a, b, c, d) => {
    const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y;
    const q = rx * sy - ry * sx;
    if (!q) return null;
    const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / q, u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / q;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + rx * t, y: a.y + ry * t } : null;
  };

  // ---------- sound ----------
  let ac = null, out = null, muted = false;
  const wake = () => {
    if (!ac) {
      try {
        ac = new AudioContext();
        out = ac.createGain();
        out.gain.value = muted ? 0 : 0.5;
        out.connect(ac.destination);
      } catch { return; }
    }
    if (ac.state === 'suspended') ac.resume();
  };
  const envelope = (vol, dur) => {
    const g = ac.createGain(), t = ac.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(out);
    return g;
  };
  const tone = (freq, dur = 0.15, { type = 'sine', vol = 0.3, to = freq } = {}) => {
    if (!ac || muted) return;
    const o = ac.createOscillator(), t = ac.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    o.connect(envelope(vol, dur));
    o.start(t);
    o.stop(t + dur);
  };
  let hiss = null;
  const noise = (dur = 0.2, { freq = 1200, vol = 0.3, type = 'bandpass', to = freq } = {}) => {
    if (!ac || muted) return;
    if (!hiss) {
      hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = hiss.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), t = ac.currentTime;
    s.buffer = hiss;
    s.loop = true;
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    s.connect(f);
    f.connect(envelope(vol, dur));
    s.start(t, Math.random());
    s.stop(t + dur);
  };
  const sfx = {
    tone, noise,
    splash: (v = 1) => noise(0.35, { freq: 1600, to: 350, vol: 0.45 * v }),
    tick: () => tone(1500, 0.025, { type: 'square', vol: 0.05 }),
    snap: () => { tone(900, 0.25, { type: 'sawtooth', vol: 0.22, to: 90 }); noise(0.08, { freq: 3500, vol: 0.5 }); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.25, { type: 'triangle', vol: 0.3 }), i * 70)),
    lose: () => [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.22, { type: 'triangle', vol: 0.25 }), i * 110)),
  };

  // ---------- feel ----------
  let parts = [], rings = [], shakeAmt = 0, freeze = 0;
  const fx = {
    burst(x, y, n, color, speed = 260, o = {}) {
      for (let i = 0; i < n; i++) {
        const a = o.dir === undefined ? rnd(TAU) : o.dir + rnd(-1, 1) * (o.spread ?? 0.5);
        const s = speed * rnd(0.3, 1), life = rnd(0.5, 1) * (o.life ?? 0.6);
        parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: o.g ?? 0, life, max: life, r: rnd(2, o.r ?? 6), color });
      }
      if (parts.length > 700) parts.splice(0, parts.length - 700);
    },
    ring(x, y, r = 60, color = '#ffffff', life = 0.6) { rings.push({ x, y, r, color, life, max: life }); },
    shake(n) { if (!calmMotion) shakeAmt = Math.max(shakeAmt, n); },
    /** Freeze the action for a beat so a hit lands. */
    stop(t) { freeze = Math.max(freeze, t); },
    draw(g) {
      for (const r of rings) {
        const k = 1 - r.life / r.max;
        g.globalAlpha = 1 - k;
        g.strokeStyle = r.color;
        g.lineWidth = 4 * (1 - k) + 1;
        g.beginPath();
        g.arc(r.x, r.y, r.r * (1 - (1 - k) ** 3), 0, TAU);
        g.stroke();
      }
      for (const p of parts) {
        g.globalAlpha = Math.min(1, (p.life / p.max) * 2);
        g.fillStyle = p.color;
        g.beginPath();
        g.arc(p.x, p.y, p.r * (0.4 + (0.6 * p.life) / p.max), 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
    },
  };
  const stepFx = (dt) => {
    for (const p of parts) {
      p.life -= dt;
      p.vy += p.g * dt;
      p.vx *= 1 - 1.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const r of rings) r.life -= dt;
    parts = parts.filter((p) => p.life > 0);
    rings = rings.filter((r) => r.life > 0);
    shakeAmt = damp(shakeAmt, 0, 9, dt);
  };

  // ---------- drawing ----------
  const dot = (g, x, y, r, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, Math.max(0, r), 0, TAU);
    g.fill();
  };
  const path = (g, pts, color, width) => {
    if (pts.length < 2) return;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.stroke();
  };
  /** One fish. top: seen from above. mouth: 0..1 open. teeth: looks dangerous. */
  const fish = (g, x, y, angle, len, color, { wag = 0, fat = 1, top = false, mouth = 0, teeth = false, ko = false } = {}) => {
    const h = len * 0.2 * fat, dark = mix(color, '#0b2530', 0.3), light = mix(color, '#ffffff', 0.38);
    const sway = Math.sin(wag) * 0.45;
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    if (!top && Math.cos(angle) < 0) g.scale(1, -1);
    g.fillStyle = dark;
    g.save();
    g.translate(-len * 0.32, 0);
    g.rotate(sway);
    g.beginPath();
    g.moveTo(len * 0.06, 0);
    g.lineTo(-len * 0.2, -h * (top ? 0.7 : 1.05));
    g.quadraticCurveTo(-len * 0.1, 0, -len * 0.2, h * (top ? 0.7 : 1.05));
    g.fill();
    g.restore();
    g.beginPath();
    if (top) {
      g.moveTo(len * 0.16, 0); g.lineTo(-len * 0.06, -h * 1.75); g.lineTo(-len * 0.08, 0);
      g.lineTo(-len * 0.06, h * 1.75); g.fill();
    } else {
      g.moveTo(len * 0.14, -h * 0.8); g.quadraticCurveTo(-len * 0.08, -h * 1.9, -len * 0.18, -h * 0.5); g.fill();
    }
    const body = () => {
      g.beginPath();
      g.moveTo(len * 0.5, 0);
      g.bezierCurveTo(len * 0.3, -h * 1.35, -len * 0.12, -h * 1.15, -len * 0.37, -sway * h * 0.3);
      g.bezierCurveTo(-len * 0.12, h * 1.15, len * 0.3, h * 1.35, len * 0.5, 0);
    };
    body();
    g.fillStyle = color;
    g.fill();
    g.save();
    body();
    g.clip();
    g.fillStyle = light;
    if (top) { g.globalAlpha *= 0.55; g.fillRect(-len * 0.4, -h * 0.14, len * 0.72, h * 0.28); }
    else { g.beginPath(); g.ellipse(len * 0.06, h * 1.05, len * 0.42, h * 0.75, 0, 0, TAU); g.fill(); }
    g.restore();
    if (mouth > 0.02) {
      g.fillStyle = '#3b0f1a';
      g.beginPath();
      g.moveTo(len * 0.2, h * 0.1);
      g.lineTo(len * 0.53, -h * 0.95 * mouth);
      g.lineTo(len * 0.53, h * 0.95 * mouth);
      g.fill();
      if (teeth) {
        g.fillStyle = '#fff';
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
          const k = 0.45 + i * 0.22, px = lerp(len * 0.2, len * 0.53, k), py = s * h * 0.95 * mouth * k;
          g.beginPath(); g.moveTo(px - len * 0.03, py); g.lineTo(px, py - s * h * 0.35 * mouth); g.lineTo(px + len * 0.03, py); g.fill();
        }
      }
    }
    const eye = (ex, ey) => {
      const r = Math.max(1.5, len * 0.045);
      if (ko) { path(g, [{ x: ex - r, y: ey - r }, { x: ex + r, y: ey + r }], '#102028', 2); path(g, [{ x: ex - r, y: ey + r }, { x: ex + r, y: ey - r }], '#102028', 2); return; }
      dot(g, ex, ey, r, '#fff');
      dot(g, ex + r * 0.3, ey, r * 0.55, teeth ? '#c1121f' : '#102028');
    };
    if (top) { eye(len * 0.3, -h * 0.55); eye(len * 0.3, h * 0.55); } else eye(len * 0.25, -h * 0.38);
    g.restore();
  };

  // ---------- running ----------
  const mouse = { x: W / 2, y: H / 2, down: false, pressed: false };
  const games = [];
  let current = null, game = null, acc = 0, last = 0, moved = 0, hintTimer = 0;
  const canvas = $('view'), g = canvas.getContext('2d');

  const view = () => {
    const w = innerWidth, h = innerHeight, s = Math.min(w / W, h / H);
    return { w, h, s, ox: (w - W * s) / 2, oy: (h - H * s) / 2 };
  };
  const step = (dt) => {
    if (freeze > 0) { freeze -= dt; return; }
    game.update(dt);
    stepFx(dt);
    mouse.pressed = false;
  };
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (game && !Lab.manual) {
      for (acc += dt; acc >= STEP && game; acc -= STEP) step(STEP);
      if (game) render();
    }
    requestAnimationFrame(frame);
  };
  const render = () => {
    const v = view(), dpr = devicePixelRatio || 1;
    const cw = Math.round(v.w * dpr), ch = Math.round(v.h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = current.bg;
    g.fillRect(0, 0, cw, ch);
    const sh = () => (Math.random() - 0.5) * shakeAmt * 2;
    g.setTransform(v.s * dpr, 0, 0, v.s * dpr, (v.ox + sh()) * dpr, (v.oy + sh()) * dpr);
    // The part of the world that is visible, including any letterbox area.
    Lab.edge = { l: -v.ox / v.s - 20, t: -v.oy / v.s - 20, w: v.w / v.s + 40, h: v.h / v.s + 40 };
    game.draw(g);
  };
  const hint = (text, ms = 12000) => {
    moved = 0;
    $('hint').textContent = text;
    $('hint').classList.remove('gone');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => $('hint').classList.add('gone'), ms);
  };
  const open = (i) => {
    current = games[i];
    if (!current) return;
    parts = []; rings = []; shakeAmt = freeze = acc = moved = 0;
    mouse.down = mouse.pressed = false;
    game = current.create();
    document.body.classList.add('playing');
    document.activeElement?.blur();
    $('bar').hidden = $('hint').hidden = false;
    hint(current.hint);
  };
  const close = () => {
    const i = games.indexOf(current);
    current = game = null;
    document.body.classList.remove('playing');
    $('bar').hidden = $('hint').hidden = true;
    $('list').children[i]?.focus();
  };

  const place = (e) => {
    const v = view();
    mouse.x = clamp((e.clientX - v.ox) / v.s, 0, W);
    mouse.y = clamp((e.clientY - v.oy) / v.s, 0, H);
  };
  const press = () => {
    wake();
    mouse.down = mouse.pressed = true;
    if (++moved === 4) $('hint').classList.add('gone');
  };
  const start = () => {
    games.forEach((gm, i) => {
      const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span');
      n.textContent = i + 1;
      s.textContent = gm.name;
      b.append(n, s);
      b.style.background = gm.tile;
      b.onclick = () => { wake(); open(i); };
      $('list').append(b);
    });
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); place(e); press(); });
    addEventListener('pointermove', place);
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { mouse.down = false; });
    addEventListener('blur', () => { mouse.down = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) { if (game && e.code === 'Space') e.preventDefault(); return; }
      if (/^[1-9]$/.test(e.key) && games[e.key - 1]) { wake(); open(e.key - 1); }
      else if (!game) return;
      else if (e.key === 'Escape') close();
      else if (e.key.toLowerCase() === 'r') open(games.indexOf(current));
      else if (e.code === 'Space') { e.preventDefault(); press(); }
    });
    addEventListener('keyup', (e) => { if (game && e.code === 'Space') { e.preventDefault(); mouse.down = false; } });
    $('back').onclick = close;
    $('again').onclick = () => open(games.indexOf(current));
    $('sound').onclick = () => {
      muted = !muted;
      if (out) out.gain.value = muted ? 0 : 0.5;
      $('sound').textContent = muted ? 'Sound off' : 'Sound on';
      $('sound').blur();
    };
    requestAnimationFrame(frame);
  };

  window.Lab = {
    W, H, TAU, clamp, lerp, damp, rnd, pick, dist, turn, toward, mix, segDist, cross,
    sfx, fx, dot, path, fish, mouse, games, start, open, render, hint,
    add: (gm) => games.push(gm),
    edge: { l: 0, t: 0, w: W, h: H },
    // Test hooks: with manual on, nothing moves until tick() is called.
    manual: false, tick: () => step(STEP), get game() { return game; },
  };
})();
