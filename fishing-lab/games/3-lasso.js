// Draw a loop around the fish. Close it and the rope cinches.
(() => {
  const { W, H, TAU, clamp, lerp, rnd, turn, dist, cross, sfx, fx, dot, path, fish, mouse } = Lab;
  const ROPE = 1350;
  const PONDS = [
    { carp: 4 }, { carp: 5, puff: 1 }, { carp: 4, dart: 3, puff: 1 }, { carp: 5, puff: 3 },
    { dart: 6, pike: 1 }, { carp: 5, dart: 4, puff: 2, pike: 1 }, { carp: 6, dart: 5, puff: 3, pike: 2 },
  ];
  const TYPE = {
    carp: { len: 66, v: 70, color: '#ff9f43' }, dart: { len: 46, v: 165, color: '#ffe66d' },
    puff: { len: 50, v: 28, color: '#b0578d' }, pike: { len: 128, v: 120, color: '#2f4858' },
  };
  const inside = (p, poly) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
    }
    return hit;
  };
  const length = (pts) => pts.reduce((s, p, i) => (i ? s + dist(p, pts[i - 1]) : 0), 0);

  Lab.add({
    name: 'Lasso', tile: '#2e6b4f', bg: '#4fa37c',
    hint: 'Hold and draw a loop around the fish. Leave the spiky ones out, and keep the rope away from pike.',
    create() {
      let pond = 0, pool, rope = [], nets = [], t = 0, cut = false, clearT = 0, frays = [];
      const fill = () => {
        pool = [];
        for (const [type, n] of Object.entries(PONDS[Math.min(pond, PONDS.length - 1)])) {
          for (let i = 0; i < n; i++) pool.push({ type, ...TYPE[type], x: rnd(140, W - 140), y: rnd(120, H - 120), a: rnd(TAU), wag: rnd(9), noise: rnd(99), scare: 0, age: -rnd(0.5), puffed: 0 });
        }
      };
      fill();

      const dropRope = (pts) => { if (pts.length > 1) frays.push({ pts, life: 0.35 }); };

      const close = (loop) => {
        const c = loop.reduce((s, p) => ({ x: s.x + p.x / loop.length, y: s.y + p.y / loop.length }), { x: 0, y: 0 });
        const got = pool.filter((p) => inside(p, loop));
        const spike = got.find((p) => p.type === 'puff');
        if (spike) {
          spike.puffed = 1;
          dropRope(loop);
          sfx.snap(); fx.shake(10); fx.burst(spike.x, spike.y, 26, '#ffffff', 420);
          for (const p of got) { p.scare = 1.2; p.a = Math.atan2(p.y - spike.y, p.x - spike.x); }
          return;
        }
        if (!got.length) { dropRope(loop); return; }
        pool = pool.filter((p) => !got.includes(p));
        nets.push({ loop, c, got: got.map((p) => ({ ...p, x0: p.x, y0: p.y })), k: 0, done: false });
        sfx.noise(0.25, { freq: 500, to: 2400, vol: 0.25 });
        got.forEach((_, i) => setTimeout(() => sfx.tone(330 * 2 ** ((i * 2) / 12), 0.16, { type: 'triangle', vol: 0.28 }), i * 60));
        fx.stop(0.04 + got.length * 0.012);
      };

      const update = (dt) => {
        t += dt;
        // --- rope ---
        if (mouse.pressed) { rope = [{ x: mouse.x, y: mouse.y }]; cut = false; }
        if (mouse.down && !cut && rope.length) {
          const last = rope[rope.length - 1], now = { x: mouse.x, y: mouse.y }, gap = dist(last, now);
          if (gap > 9) {
            const n = Math.ceil(gap / 24), from = last;
            for (let i = 1; i <= n && rope.length; i++) {
              const a = rope[rope.length - 1], b = { x: lerp(from.x, now.x, i / n), y: lerp(from.y, now.y, i / n) };
              let closed = false;
              for (let j = 0; j < rope.length - 4; j++) {
                const hit = cross(a, b, rope[j], rope[j + 1]);
                if (hit) { const loop = [hit, ...rope.slice(j + 1)]; if (length(loop) > 130) { close(loop); rope = [b]; closed = true; } break; }
              }
              if (!closed) rope.push(b);
            }
            let over = length(rope) - ROPE;
            while (over > 0 && rope.length > 2) { over -= dist(rope[0], rope[1]); rope.shift(); }
          }
        } else if (!mouse.down && rope.length) {
          // near enough counts: letting go close to the start ties it off
          if (!cut && rope.length > 8 && dist(rope[0], rope[rope.length - 1]) < 70) close(rope); else dropRope(rope);
          rope = [];
        }

        // --- fish ---
        const near = mouse.down && rope.length ? mouse : null;
        for (const p of pool) {
          p.age += dt;
          p.scare = Math.max(0, p.scare - dt);
          p.puffed = Math.max(0, p.puffed - dt * 0.7);
          let want = p.a + Math.sin(t * 0.9 + p.noise) * 1.1;
          if (p.type === 'dart' && Math.sin(t * 1.7 + p.noise * 5) > 0.93) p.scare = Math.max(p.scare, 0.3);
          if (near && p.type !== 'puff' && p.type !== 'pike') { if (dist(p, near) < 85) { want = Math.atan2(p.y - near.y, p.x - near.x); p.scare = Math.max(p.scare, 0.12); } }
          if (p.type === 'pike' && near && dist(p, near) < 330) want = Math.atan2(near.y - p.y, near.x - p.x);
          const m = 90;
          if (p.x < m || p.x > W - m || p.y < m || p.y > H - m) want = Math.atan2(H / 2 - p.y, W / 2 - p.x);
          p.a += turn(p.a, want) * (p.scare ? 7 : 2.2) * dt;
          const v = p.v * (p.scare ? 2.1 : 1), old = { x: p.x, y: p.y };
          p.x = clamp(p.x + Math.cos(p.a) * v * dt, 20, W - 20);
          p.y = clamp(p.y + Math.sin(p.a) * v * dt, 20, H - 20);
          p.wag += (3 + v * 0.06) * dt;
          if (p.type === 'pike' && rope.length > 2 && !cut) {
            const nose = { x: p.x + Math.cos(p.a) * p.len * 0.5, y: p.y + Math.sin(p.a) * p.len * 0.5 };
            for (let j = 0; j < rope.length - 1; j++) {
              const hit = cross(old, nose, rope[j], rope[j + 1]);
              if (!hit) continue;
              cut = true; dropRope(rope); rope = [];
              sfx.snap(); fx.shake(7); fx.burst(hit.x, hit.y, 18, '#fff3d6', 300);
              break;
            }
          }
        }

        for (const n of nets) {
          n.k += dt / 0.42;
          if (n.k >= 1 && !n.done) { n.done = true; sfx.splash(0.5 + n.got.length * 0.12); fx.shake(3 + n.got.length * 2); fx.burst(n.c.x, n.c.y, 10 + n.got.length * 8, '#e8fff4', 260 + n.got.length * 40); fx.ring(n.c.x, n.c.y, 70 + n.got.length * 25); }
        }
        nets = nets.filter((n) => n.k < 1.9);
        for (const f of frays) f.life -= dt;
        frays = frays.filter((f) => f.life > 0);

        if (!pool.some((p) => p.type === 'carp' || p.type === 'dart')) {
          if (!clearT) sfx.win();
          if ((clearT += dt) > 1.4) { clearT = 0; pond++; fill(); rope = []; }
        }
      };

      const draw = (g) => {
        const e = Lab.edge;
        g.fillStyle = '#3f8f6b'; g.fillRect(e.l, e.t, e.w, e.h);
        g.fillStyle = '#4fa37c'; g.beginPath(); g.ellipse(W / 2, H / 2, W * 0.56, H * 0.6, 0, 0, TAU); g.fill();
        for (let i = 0; i < 9; i++) {
          const x = (i * 331 + 60) % W, y = i % 2 ? 26 + (i * 13) % 30 : H - 30 - (i * 17) % 30, r = 28 + (i * 11) % 20;
          g.fillStyle = '#2f7a55'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, i, i + 5.7); g.fill();
        }
        for (const p of pool) {
          const grow = clamp(p.age * 2.5, 0, 1);
          if (!grow) continue;
          g.globalAlpha = 0.16; dot(g, p.x + 8, p.y + 14, p.len * 0.3 * grow, '#06251a'); g.globalAlpha = 1;
          if (p.type === 'puff') {
            const r = (20 + p.puffed * 16 + Math.sin(t * 3 + p.noise) * 1.5) * grow;
            g.strokeStyle = '#4d1c3c'; g.lineWidth = 4;
            for (let i = 0; i < 14; i++) { const a = p.a + (i / 14) * TAU; g.beginPath(); g.moveTo(p.x + Math.cos(a) * r * 0.8, p.y + Math.sin(a) * r * 0.8); g.lineTo(p.x + Math.cos(a) * r * 1.5, p.y + Math.sin(a) * r * 1.5); g.stroke(); }
            dot(g, p.x, p.y, r, p.color);
            for (const s of [-0.5, 0.5]) { dot(g, p.x + Math.cos(p.a + s) * r * 0.65, p.y + Math.sin(p.a + s) * r * 0.65, 5, '#fff'); dot(g, p.x + Math.cos(p.a + s) * r * 0.72, p.y + Math.sin(p.a + s) * r * 0.72, 2.6, '#102028'); }
          } else fish(g, p.x, p.y, p.a, p.len * grow, p.color, { top: true, wag: p.wag, fat: p.type === 'pike' ? 0.75 : 1.1, teeth: p.type === 'pike' });
        }
        const draws = (pts, shut) => { const q = shut ? [...pts, pts[0]] : pts; path(g, q, '#7a5230', 9); path(g, q, '#ffe9bf', 5); };
        for (const f of frays) { g.globalAlpha = f.life / 0.35; draws(f.pts); }
        g.globalAlpha = 1;
        if (rope.length) {
          draws([...rope, { x: mouse.x, y: mouse.y }]);
          if (rope.length > 8) { g.strokeStyle = 'rgb(255 255 255 / .8)'; g.lineWidth = 3; g.beginPath(); g.arc(rope[0].x, rope[0].y, 15 + Math.sin(t * 8) * 3, 0, TAU); g.stroke(); }
        }
        for (const n of nets) {
          const k = clamp(n.k, 0, 1) ** 2, out = clamp(n.k - 1, 0, 1), up = out * out * 1100, keep = 0.16;
          const sq = (p) => ({ x: lerp(p.x, n.c.x, k * (1 - keep)), y: lerp(p.y, n.c.y, k * (1 - keep)) - up });
          for (const f of n.got) { const q = sq({ x: f.x0, y: f.y0 }); fish(g, q.x, q.y, f.a + Math.sin(t * 30 + f.noise) * 0.4, f.len, f.color, { top: true, wag: t * 40 + f.noise }); }
          draws(n.loop.map(sq), true);
          if (out) path(g, [{ x: n.c.x, y: n.c.y - up }, { x: n.c.x, y: e.t }], '#ffe9bf', 5);
        }
        fx.draw(g);
      };
      return { update, draw, peek: () => ({ pool, pond, rope, nets, clearT }) };
    },
  });
})();
