// Hooked fish hang off your rod like a wrecking ball. Swing one up and let go to land it in the crate.
(() => {
  const { W, H, TAU, clamp, lerp, rnd, pick, turn, toward, segDist, sfx, fx, dot, path, fish, mouse } = Lab;
  const SEA = 480, ROPE = 185, GRAV = 1500, COLORS = ['#ffcf56', '#ff7f6b', '#8ee08e', '#d69cff', '#ff9ec2'];

  Lab.add({
    name: 'Sling', tile: '#8a3b5e', bg: '#a8dde0',
    hint: 'Dip the hook onto a fish. Swing it with the mouse, then click to let go and land it in the crate.',
    create() {
      let t = 0, landed = 0, pool = [], loose = [], held = null, grabT = 0;
      const tip = { x: 400, y: 260 }, bob = { x: 400, y: 440, vx: 0, vy: 0 };
      const crate = { x: 1010, y: 330, w: 150, h: 95, to: { x: 1010, y: 330 }, bump: 0, stack: [] };
      const spawn = (x) => pool.push({ x: x ?? -60, y: rnd(SEA + 45, 640), dir: pick([-1, 1]), v: rnd(45, 105), len: rnd(62, 92), color: pick(COLORS), wag: rnd(9) });
      for (let i = 0; i < 6; i++) spawn(rnd(80, 640));

      const walls = () => {
        const l = crate.x - crate.w / 2, r = crate.x + crate.w / 2, top = crate.y, bot = crate.y + crate.h;
        return [[{ x: l, y: top }, { x: l + 12, y: bot }], [{ x: r, y: top - 115 }, { x: r - 12, y: bot }]];
      };
      const nextCrate = () => {
        landed++;
        crate.to = { x: rnd(890, 1170), y: rnd(210, 400) };
        crate.sway = landed > 3 ? Math.min(90, (landed - 3) * 18) : 0;
        crate.w = Math.max(112, 150 - landed * 4);
      };

      const update = (dt) => {
        t += dt;
        grabT -= dt;
        // --- rod tip ---
        const go = { x: clamp(mouse.x, 50, 660), y: clamp(mouse.y, 50, SEA - 30) }, far = Math.hypot(go.x - tip.x, go.y - tip.y);
        const reach = Math.min(far * 16 * dt, 2100 * dt);
        if (far > 0.5) { tip.x += ((go.x - tip.x) / far) * reach; tip.y += ((go.y - tip.y) / far) * reach; }

        // --- whatever is on the end of the line ---
        const wet = bob.y > SEA, old = { x: bob.x, y: bob.y };
        bob.vy += (wet ? (held ? 300 : 900) : GRAV) * dt;
        const drag = wet ? 3.2 : held ? 0.12 : 0.9;
        bob.vx -= bob.vx * drag * dt; bob.vy -= bob.vy * drag * dt;
        bob.x += bob.vx * dt; bob.y += bob.vy * dt;
        const dx = bob.x - tip.x, dy = bob.y - tip.y, d = Math.hypot(dx, dy);
        if (d > ROPE) {
          bob.x = tip.x + (dx / d) * ROPE; bob.y = tip.y + (dy / d) * ROPE;
          bob.vx = (bob.x - old.x) / dt; bob.vy = (bob.y - old.y) / dt;
          const sp = Math.hypot(bob.vx, bob.vy), max = 1750;
          if (sp > max) { bob.vx *= max / sp; bob.vy *= max / sp; }
        }
        if (wet !== bob.y > SEA && Math.hypot(bob.vx, bob.vy) > 120) { sfx.splash(held ? 0.6 : 0.2); fx.burst(bob.x, SEA, held ? 18 : 5, '#ffffff', 280, { dir: -Math.PI / 2, spread: 0.9, g: 900 }); }

        for (const p of pool) {
          p.x += p.dir * p.v * dt; p.wag += p.v * 0.1 * dt;
          if (p.x < 30) p.dir = 1; if (p.x > 670) p.dir = -1;
        }
        if (!held && grabT <= 0 && bob.y > SEA) {
          const hit = pool.find((p) => Math.hypot(p.x - bob.x, p.y - bob.y) < p.len * 0.36 + 10);
          if (hit) {
            pool.splice(pool.indexOf(hit), 1);
            held = { ...hit, a: hit.dir > 0 ? 0 : Math.PI, kick: 0.6 };
            fx.stop(0.05); fx.ring(bob.x, bob.y, 80); sfx.tone(240, 0.14, { type: 'square', vol: 0.14, to: 480 });
          }
        }
        if (held) {
          held.wag += 15 * dt;
          held.a += turn(held.a, Math.atan2(tip.y - bob.y, tip.x - bob.x)) * 16 * dt;
          if (mouse.pressed) {
            loose.push({ ...held, x: bob.x, y: bob.y, vx: bob.vx, vy: bob.vy, spin: clamp(bob.vx * 0.008, -9, 9), age: 0 });
            held = null; grabT = 0.3;
            sfx.noise(0.2, { freq: 700, to: 2600, vol: 0.22 });
            fx.ring(bob.x, bob.y, 50, '#ffffff', 0.3);
          }
        }

        // --- thrown fish ---
        for (const f of loose) {
          f.age += dt;
          const before = f.y;
          f.vy += GRAV * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.spin * dt; f.wag += 25 * dt;
          const r = f.len * 0.24;
          for (const [a, b] of walls()) {
            const s = segDist(f, a, b);
            if (s.d < r && s.d > 0) {
              const nx = (f.x - s.x) / s.d, ny = (f.y - s.y) / s.d, vn = f.vx * nx + f.vy * ny;
              f.x = s.x + nx * r; f.y = s.y + ny * r;
              if (vn < 0) { f.vx -= 1.5 * vn * nx; f.vy -= 1.5 * vn * ny; f.spin = -f.spin * 0.6; if (vn < -90) { sfx.tone(150, 0.1, { type: 'square', vol: 0.18, to: 90 }); fx.shake(4); fx.burst(s.x, s.y, 7, '#ffffff', 200); } }
            }
          }
          if (Math.abs(f.x - crate.x) < crate.w / 2 - 6 && f.y > crate.y + 34 && before <= crate.y + 64 && f.vy > 0) {
            f.dead = true;
            crate.stack.push({ color: f.color, len: f.len, a: rnd(-0.5, 0.5), x: rnd(-34, 34) });
            if (crate.stack.length > 9) crate.stack.shift();
            crate.bump = 1;
            sfx.win(); sfx.noise(0.1, { freq: 300, vol: 0.5 }); fx.stop(0.07); fx.shake(9);
            fx.burst(crate.x, crate.y, 36, f.color, 460, { dir: -Math.PI / 2, spread: 0.9, g: 900 }); fx.ring(crate.x, crate.y + 20, 150);
            crate.wait = 0.5;
          } else if (f.y > SEA + 30) {
            f.dead = true;
            sfx.splash(0.9); fx.burst(f.x, SEA, 24, '#ffffff', 380, { dir: -Math.PI / 2, spread: 0.8, g: 900 });
            if (f.x < 850) pool.push({ ...f, y: rnd(SEA + 60, 620), dir: f.vx > 0 ? 1 : -1, v: 140 });
          }
        }
        loose = loose.filter((f) => !f.dead);
        if (pool.length < 5) spawn();

        if (crate.wait > 0 && (crate.wait -= dt) <= 0) nextCrate();
        crate.bump = Math.max(0, crate.bump - dt * 3);
        const sway = Math.sin(t * 1.3) * (crate.sway ?? 0);
        crate.x = toward(crate.x, clamp(crate.to.x + sway, 880, 1180), 420 * dt); crate.y = toward(crate.y, crate.to.y, 420 * dt);
      };

      const draw = (g) => {
        const e = Lab.edge;
        g.fillStyle = '#a8dde0'; g.fillRect(e.l, e.t, e.w, e.h);
        for (let i = 0; i < 5; i++) { const x = ((i * 330 + t * 8) % 1700) - 200; g.fillStyle = 'rgb(255 255 255 / .6)'; g.beginPath(); g.ellipse(x, 80 + (i * 59) % 130, 86, 14, 0, 0, TAU); g.ellipse(x - 20, 68 + (i * 59) % 130, 42, 15, 0, 0, TAU); g.fill(); }
        // crane post and crate
        const c = crate, drop = Math.sin(c.bump * Math.PI) * 12, l = c.x - c.w / 2, r = c.x + c.w / 2, y = c.y + drop;
        g.fillStyle = '#54433a'; g.fillRect(c.x - 9, y + c.h, 18, SEA - y);
        c.stack.forEach((s, i) => fish(g, c.x + s.x, y + c.h - 16 - i * 7, s.a, Math.min(78, s.len), s.color));
        g.fillStyle = 'rgb(179 116 66 / .82)'; g.beginPath(); g.moveTo(l, y + 26); g.lineTo(r, y + 26); g.lineTo(r - 12, y + c.h); g.lineTo(l + 12, y + c.h); g.fill();
        for (const [a, b] of walls()) path(g, [{ x: a.x, y: a.y + drop }, { x: b.x, y: b.y + drop }], '#6f4426', 11);
        path(g, [{ x: l + 12, y: y + c.h }, { x: r - 12, y: y + c.h }], '#6f4426', 11);

        g.fillStyle = '#3b9aa6'; g.fillRect(e.l, SEA, e.w, e.h);
        g.fillStyle = '#318693'; g.fillRect(e.l, SEA + 110, e.w, e.h);
        g.strokeStyle = '#e6fbfa'; g.lineWidth = 5; g.beginPath(); for (let x = e.l; x < e.l + e.w; x += 14) g.lineTo(x, SEA + Math.sin(x * 0.02 + t * 2) * 4); g.stroke();
        for (const p of pool) fish(g, p.x, p.y, p.dir > 0 ? 0 : Math.PI, p.len, p.color, { wag: p.wag });

        // pier and angler
        g.fillStyle = '#6f4426'; g.fillRect(e.l, 438, 150 - e.l, 20); g.fillRect(40, 450, 16, 300); g.fillRect(112, 450, 16, 300);
        path(g, [{ x: 66, y: 436 }, { x: 74, y: 398 }], '#20343c', 15); path(g, [{ x: 76, y: 396 }, { x: 78, y: 366 }], '#d9483b', 26); dot(g, 82, 338, 15, '#f2d6a2'); g.fillStyle = '#e0a93f'; g.fillRect(62, 327, 40, 6); g.fillRect(70, 314, 23, 14);
        const load = held ? 1 : 0.2, kx = clamp((bob.x - tip.x) * 0.25, -50, 50) * load;
        g.strokeStyle = '#3a2417'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(88, 380); g.quadraticCurveTo(lerp(88, tip.x, 0.55) - kx, Math.min(tip.y, 380) - 60 * load - 30, tip.x, tip.y); g.stroke();
        const slack = Math.max(0, ROPE - Math.hypot(bob.x - tip.x, bob.y - tip.y));
        g.strokeStyle = '#20343c'; g.lineWidth = 2; g.beginPath(); g.moveTo(tip.x, tip.y); g.quadraticCurveTo((tip.x + bob.x) / 2, (tip.y + bob.y) / 2 + slack * 0.6, bob.x, bob.y); g.stroke();

        if (held) {
          // a short look ahead: where it goes if you let go now
          if (bob.y < SEA) for (let i = 1; i <= 9; i++) { const k = i * 0.055; dot(g, bob.x + bob.vx * k, bob.y + bob.vy * k + (GRAV * k * k) / 2, 5 - i * 0.35, `rgb(32 52 60 / ${0.6 - i * 0.055})`); }
          fish(g, bob.x - Math.cos(held.a) * held.len * 0.4, bob.y - Math.sin(held.a) * held.len * 0.4, held.a, held.len, held.color, { wag: held.wag, mouth: 0.4 });
        } else { g.strokeStyle = '#20343c'; g.lineWidth = 4; g.beginPath(); g.arc(bob.x - 6, bob.y, 7, 0, Math.PI); g.stroke(); dot(g, bob.x, bob.y - 4, 5, '#d9483b'); }
        for (const f of loose) fish(g, f.x, f.y, f.a, f.len, f.color, { wag: f.wag, mouth: 0.6 });
        fx.draw(g);
      };
      return { update, draw, peek: () => ({ tip, bob, held, crate, landed, pool, loose }) };
    },
  });
})();
