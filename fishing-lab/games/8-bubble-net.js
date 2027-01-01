// You never touch a fish. They flee from you, so chase the whole school into the net.
// Holding lays a wall of bubbles they won't cross, which is how humpbacks do it.
(() => {
  const { W, H, TAU, clamp, damp, rnd, turn, dist, sfx, fx, dot, path, fish, mouse, mix } = Lab;

  Lab.add({
    name: 'Bubble Net', tile: '#2a5f8f', bg: '#2d7fa8',
    hint: 'Fish flee from you. Drive the school into the net. Hold to lay a wall of bubbles they will not cross.',
    create() {
      let level = 0, t = 0, pool, pen, me = { x: 200, y: 360, vx: 0, vy: 0, a: 0, wag: 0 }, bubbles = [], air = 1, layT = 0, doneT = 0, pike, tick = 0;
      const PENS = [[1090, 360, Math.PI], [200, 190, 0.5], [640, 560, -Math.PI / 2], [1100, 180, 2.6], [190, 540, -0.5]];

      const begin = () => {
        const [x, y, gate] = PENS[level % PENS.length];
        pen = { x, y, gate, r: 128, half: Math.max(0.6, 0.85 - level * 0.05) };
        const cx = W - x, cy = H / 2 + (H / 2 - y) * 0.4;
        pool = Array.from({ length: Math.min(28 + level * 5, 48) }, () => ({ x: cx + rnd(-130, 130), y: clamp(cy + rnd(-110, 110), 50, H - 50), vx: rnd(-40, 40), vy: rnd(-40, 40), a: rnd(TAU), wag: rnd(9), in: false, tint: rnd() }));
        pike = level > 0 ? { x: W / 2, y: H / 2, a: 0, wag: 0, full: 2.5 } : null;
        bubbles = []; doneT = 0; air = 1;
      };
      begin();
      const total = () => pool.length;

      const update = (dt) => {
        t += dt;
        // --- you ---
        const dx = mouse.x - me.x, dy = mouse.y - me.y, d = Math.hypot(dx, dy), sp = clamp(d * 5, 0, 470);
        me.vx = damp(me.vx, d > 4 ? (dx / d) * sp : 0, 7, dt); me.vy = damp(me.vy, d > 4 ? (dy / d) * sp : 0, 7, dt);
        me.x += me.vx * dt; me.y += me.vy * dt;
        const pd = dist(me, pen), keep = pen.r + 34;
        if (pd < keep) { me.x = pen.x + ((me.x - pen.x) / pd) * keep; me.y = pen.y + ((me.y - pen.y) / pd) * keep; }
        const v = Math.hypot(me.vx, me.vy);
        if (v > 25) me.a += turn(me.a, Math.atan2(me.vy, me.vx)) * 9 * dt;
        me.wag += (2 + v * 0.02) * dt;

        // --- bubbles ---
        layT -= dt;
        if (mouse.down && air > 0 && !doneT) {
          air = Math.max(0, air - dt / 3.2);
          if (layT <= 0) { layT = 0.055; bubbles.push({ x: me.x - Math.cos(me.a) * 42, y: me.y - Math.sin(me.a) * 42, life: 4.5, r: rnd(12, 19), s: rnd(TAU) }); if (Math.random() < 0.5) sfx.tone(rnd(420, 900), 0.06, { vol: 0.07, to: 1300 }); }
        } else if (!mouse.down) air = Math.min(1, air + dt / 2.6);
        for (const b of bubbles) b.life -= dt;
        bubbles = bubbles.filter((b) => b.life > 0);

        // --- school (half rate is plenty) ---
        if (++tick % 2 === 0) school(dt * 2);

        // --- pike eats stragglers ---
        if (pike && !doneT) {
          pike.full -= dt;
          const free = pool.filter((p) => !p.in);
          let goal = null, best = 1e9;
          for (const p of free) { const q = dist(p, pike); if (q < best) { best = q; goal = p; } }
          const scared = dist(me, pike) < 170;
          const want = scared ? Math.atan2(pike.y - me.y, pike.x - me.x) : goal ? Math.atan2(goal.y - pike.y, goal.x - pike.x) : pike.a;
          pike.a += turn(pike.a, want) * (scared ? 5 : 2.6) * dt;
          const s = scared ? 300 : pike.full > 0 ? 45 : 175;
          pike.x = clamp(pike.x + Math.cos(pike.a) * s * dt, 30, W - 30); pike.y = clamp(pike.y + Math.sin(pike.a) * s * dt, 30, H - 30);
          const q = dist(pike, pen); if (q < pen.r + 50) { pike.x = pen.x + ((pike.x - pen.x) / q) * (pen.r + 50); pike.y = pen.y + ((pike.y - pen.y) / q) * (pen.r + 50); }
          pike.wag += s * 0.06 * dt;
          if (goal && pike.full <= 0 && best < 40) { pool.splice(pool.indexOf(goal), 1); pike.full = 3; sfx.noise(0.12, { freq: 500, vol: 0.4 }); fx.burst(goal.x, goal.y, 12, '#ffd3c4', 240); fx.shake(4); }
        }

        const inside = pool.filter((p) => p.in).length;
        if (!doneT && inside >= Math.ceil(total() * 0.8)) { doneT = 0.001; sfx.win(); fx.stop(0.08); fx.shake(12); fx.ring(pen.x, pen.y, 260); }
        if (!doneT && pool.length < 10) { sfx.lose(); begin(); }
        if (doneT && (doneT += dt) > 1.7) { level++; begin(); }
      };

      const school = (dt) => {
        for (const p of pool) {
          let ax = 0, ay = 0, cx = 0, cy = 0, mx = 0, my = 0, n = 0;
          for (const q of pool) {
            if (q === p || q.in !== p.in) continue;
            const dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
            if (d2 > 28000) continue;
            const d = Math.sqrt(d2) || 1;
            n++; cx += dx; cy += dy; mx += q.vx; my += q.vy;
            if (d < 30) { ax -= (dx / d) * (30 - d) * 26; ay -= (dy / d) * (30 - d) * 26; }
          }
          if (n) { ax += (cx / n) * 2.3 + (mx / n - p.vx) * 1.5; ay += (cy / n) * 2.3 + (my / n - p.vy) * 1.5; }
          const push = (x, y, range, force) => { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1; if (d < range) { const k = (1 - d / range) * force; ax += (dx / d) * k; ay += (dy / d) * k; return true; } return false; };
          let scared = false;
          if (!p.in) {
            scared = push(me.x, me.y, 185, 1900);
            if (pike && pike.full <= 0.3) push(pike.x, pike.y, 110, 900);
            for (const b of bubbles) push(b.x, b.y, 48, 2600);
            // left alone, they are wary of the net
            if (!scared) push(pen.x, pen.y, pen.r + 120, 260);
            else {
              // startled near the opening, they bolt through it
              const gx = pen.x + Math.cos(pen.gate) * pen.r, gy = pen.y + Math.sin(pen.gate) * pen.r;
              if (Math.hypot(p.x - gx, p.y - gy) < 170) { const d = Math.hypot(p.x - pen.x, p.y - pen.y) || 1; ax += ((pen.x - p.x) / d) * 900; ay += ((pen.y - p.y) / d) * 900; }
            }
          }
          const m = 75;
          if (p.x < m) ax += (m - p.x) * 18; if (p.x > W - m) ax -= (p.x - W + m) * 18;
          if (p.y < m) ay += (m - p.y) * 18; if (p.y > H - m) ay -= (p.y - H + m) * 18;
          ax += Math.cos(t * 0.6 + p.tint * 2) * 28; ay += Math.sin(t * 0.8 + p.tint * 2) * 28;

          const was = Math.hypot(p.x - pen.x, p.y - pen.y);
          p.vx += ax * dt; p.vy += ay * dt;
          const v = Math.hypot(p.vx, p.vy) || 1, max = p.in ? 60 : scared ? 330 : 120, cap = v > max ? damp(v, max, 6, dt) : Math.max(v, 35);
          p.vx *= cap / v; p.vy *= cap / v;
          p.x += p.vx * dt; p.y += p.vy * dt;
          const dx = p.x - pen.x, dy = p.y - pen.y, d = Math.hypot(dx, dy) || 1, at = Math.abs(turn(pen.gate, Math.atan2(dy, dx)));
          if (p.in) { if (d > pen.r - 20) { p.x = pen.x + (dx / d) * (pen.r - 20); p.y = pen.y + (dy / d) * (pen.r - 20); p.vx -= (dx / d) * 70; p.vy -= (dy / d) * 70; } }
          else if (d < pen.r) {
            if (at < pen.half) { if (d < pen.r - 22) { p.in = true; sfx.tone(500 + 20 * pool.filter((q) => q.in).length, 0.07, { type: 'triangle', vol: 0.13 }); fx.ring(p.x, p.y, 26, '#ffffff', 0.3); } }
            else if (was >= pen.r - 4) { p.x = pen.x + (dx / d) * (pen.r + 1); p.y = pen.y + (dy / d) * (pen.r + 1); const vn = (p.vx * dx + p.vy * dy) / d; if (vn < 0) { p.vx -= (1.6 * vn * dx) / d; p.vy -= (1.6 * vn * dy) / d; } }
          }
          p.a += turn(p.a, Math.atan2(p.vy, p.vx)) * 12 * dt;
          p.wag += (5 + cap * 0.07) * dt;
          p.x = clamp(p.x, 12, W - 12); p.y = clamp(p.y, 12, H - 12);
        }
      };

      const draw = (g) => {
        const e = Lab.edge;
        g.fillStyle = '#2d7fa8'; g.fillRect(e.l, e.t, e.w, e.h);
        g.strokeStyle = 'rgb(255 255 255 / .1)'; g.lineWidth = 3;
        for (let i = 0; i < 30; i++) { const x = ((i * 283 + t * 10) % (e.w + 80)) + e.l - 40, y = e.t + ((i * 167) % e.h); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 18, y - 8, x + 36, y); g.stroke(); }
        // net
        const lift = doneT ? clamp((doneT - 0.35) / 1.1, 0, 1) ** 2 : 0, sc = 1 + lift * 0.5, shut = doneT ? clamp(doneT * 5, 0, 1) : 0, half = pen.half * (1 - shut);
        g.save(); g.globalAlpha = 1 - lift; g.translate(pen.x, pen.y); g.scale(sc, sc); g.translate(-pen.x, -pen.y);
        dot(g, pen.x, pen.y, pen.r, '#236a8f');
        g.save(); g.beginPath(); g.arc(pen.x, pen.y, pen.r, 0, TAU); g.clip(); g.strokeStyle = 'rgb(255 240 207 / .28)'; g.lineWidth = 1.5; g.beginPath();
        for (let i = -pen.r * 2; i < pen.r * 2; i += 22) { g.moveTo(pen.x + i, pen.y - pen.r); g.lineTo(pen.x + i + pen.r * 2, pen.y + pen.r); g.moveTo(pen.x + i + pen.r * 2, pen.y - pen.r); g.lineTo(pen.x + i, pen.y + pen.r); } g.stroke(); g.restore();
        const small = (p) => fish(g, p.x, p.y, p.a, 30, mix('#ffe29a', '#ff9d6c', p.tint), { top: true, wag: p.wag, fat: 1.1 });
        for (const p of pool) if (p.in) small(p);
        g.strokeStyle = '#fff0cf'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.arc(pen.x, pen.y, pen.r, pen.gate + half, pen.gate + TAU - half); g.stroke();
        for (let i = 0; i <= 12; i++) { const a = pen.gate + half + (i / 12) * (TAU - half * 2); dot(g, pen.x + Math.cos(a) * pen.r, pen.y + Math.sin(a) * pen.r, i % 12 ? 7 : 13, '#e8553f'); }
        g.restore();

        for (const b of bubbles) { const k = Math.min(1, b.life), r = b.r * (0.6 + 0.4 * k) + Math.sin(t * 6 + b.s) * 2; g.globalAlpha = k * 0.85; g.strokeStyle = '#e8fbff'; g.lineWidth = 3; g.beginPath(); g.arc(b.x, b.y, r, 0, TAU); g.stroke(); dot(g, b.x - r * 0.3, b.y - r * 0.3, r * 0.25, '#fff'); g.globalAlpha = 1; }
        for (const p of pool) if (!p.in) small(p);
        if (pike) fish(g, pike.x, pike.y, pike.a, 120, '#33414d', { top: true, wag: pike.wag, fat: 0.8, teeth: true });
        // whale
        g.globalAlpha = 0.15; dot(g, me.x + 10, me.y + 20, 40, '#04202e'); g.globalAlpha = 1;
        fish(g, me.x, me.y, me.a, 136, '#3d5a80', { top: true, wag: me.wag, fat: 1.35 });
        if (air < 1) { g.strokeStyle = air > 0.02 ? '#ffffff' : '#ff6b5e'; g.lineWidth = 5; g.beginPath(); g.arc(me.x, me.y, 82, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(air, 0.02)); g.stroke(); }
        fx.draw(g);
      };
      return { update, draw, peek: () => ({ pool, pen, me, pike, level, doneT, bubbles }) };
    },
  });
})();
