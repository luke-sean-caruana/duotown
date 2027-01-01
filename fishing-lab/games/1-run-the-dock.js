// The fight is about where you stand. Run along the dock to keep the line clear of the rocks,
// reel while the fish is calm, let go when it bolts.
(() => {
  const { W, H, TAU, clamp, damp, rnd, pick, turn, toward, mix, segDist, sfx, fx, dot, path, fish, mouse } = Lab;
  const DOCK = 628, COLORS = ['#f4a63a', '#e8654f', '#f2d04b', '#c78bd6', '#ef86a0'];

  Lab.add({
    name: 'Run the Dock', tile: '#1f6f78', bg: '#2f8f95',
    hint: 'Move to run along the dock. Hold to reel, let go when the fish bolts, and keep the line off the rocks.',
    create() {
      let level = 0, rocks, f, me = { x: W / 2, v: 0 }, line, t = 0, state, stateT, clicks = 0, touching = null, pull = 0;

      const begin = () => {
        rocks = [];
        const n = Math.min(4 + level, 7);
        for (let tries = 0; rocks.length < n && tries < 400; tries++) {
          const r = { x: rnd(150, W - 150), y: rnd(210, 470), r: rnd(36, 58), spin: rnd(TAU) };
          if (rocks.every((o) => Lab.dist(o, r) > o.r + r.r + 105)) rocks.push(r);
        }
        f = { x: rnd(300, W - 300), y: 110, vx: 0, vy: 0, a: -Math.PI / 2, len: 74 + Math.min(level, 6) * 13, color: pick(COLORS),
          mode: 'calm', timer: 1, tired: 0, wag: 0, goal: { x: W / 2, y: 120 } };
        line = { L: 520, hp: 1 };
        state = 'fight';
        stateT = 0;
      };
      begin();

      const chooseRun = () => {
        // Bolt for the far side of a rock, seen from where you are standing.
        const r = pick(rocks), a = Math.atan2(r.y - DOCK, r.x - me.x);
        f.goal = { x: clamp(r.x + Math.cos(a) * (r.r + 90) + rnd(-50, 50), 70, W - 70), y: clamp(r.y + Math.sin(a) * (r.r + 90), 60, 480) };
      };

      const update = (dt) => {
        t += dt;
        stateT += dt;
        const want = clamp((mouse.x - me.x) * 9, -680, 680);
        me.v = damp(me.v, want, 14, dt);
        me.x = clamp(me.x + me.v * dt, 40, W - 40);
        const tip = { x: me.x, y: DOCK };

        if (state !== 'fight') {
          if (state === 'lost') { f.vy -= 500 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += turn(f.a, Math.atan2(f.vy, f.vx)) * 6 * dt; f.wag += 25 * dt; }
          if (stateT > 1.3) { if (state === 'won') level++; begin(); }
          return;
        }

        // --- fish ---
        f.timer -= dt;
        if (f.timer <= 0) {
          if (f.mode === 'calm') { f.mode = 'warn'; f.timer = 0.4; chooseRun(); sfx.tone(300, 0.12, { type: 'square', vol: 0.08, to: 420 }); }
          else if (f.mode === 'warn') { f.mode = 'run'; f.timer = rnd(0.95, 1.45) * (1 - f.tired * 0.4); sfx.splash(0.8); fx.burst(f.x, f.y, 14, '#d8f3ee', 260); }
          else { f.mode = 'calm'; f.timer = rnd(1, 1.7) + f.tired; f.tired = Math.min(1, f.tired + 0.14); f.goal = { x: rnd(120, W - 120), y: rnd(80, 300) }; }
        }
        const run = f.mode === 'run', heading = Math.atan2(f.goal.y - f.y, f.goal.x - f.x);
        const power = run ? (760 + level * 35) * (1 - f.tired * 0.45) : f.mode === 'warn' ? 0 : 150;
        let ax = Math.cos(heading) * power, ay = Math.sin(heading) * power;

        // --- line ---
        const dx = tip.x - f.x, dy = tip.y - f.y, d = Math.hypot(dx, dy);
        if (mouse.down) {
          const before = line.L;
          line.L = Math.max(d - 70, line.L - (run ? 60 : 200) * dt);
          line.L = Math.min(line.L, d + 30);
          clicks += before - line.L;
          if (clicks > 15) { clicks = 0; sfx.tick(); }
        } else line.L = Math.max(line.L, d);
        pull = mouse.down ? clamp((d - line.L) / 70, 0, 1) : 0;
        const force = pull * (run ? 380 : 500) + (mouse.down ? 0 : 25);
        ax += (dx / d) * force;
        ay += (dy / d) * force;
        f.vx += (ax - f.vx * 1.9) * dt;
        f.vy += (ay - f.vy * 1.9) * dt;
        f.x = clamp(f.x + f.vx * dt, 40, W - 40);
        f.y = Math.max(45, f.y + f.vy * dt);
        for (const r of rocks) {
          const q = Math.hypot(f.x - r.x, f.y - r.y), min = r.r + f.len * 0.22;
          if (q < min) { f.x = r.x + ((f.x - r.x) / q) * min; f.y = r.y + ((f.y - r.y) / q) * min; }
        }
        const sp = Math.hypot(f.vx, f.vy);
        const face = pull > 0.5 && !run ? Math.atan2(dy, dx) + Math.sin(t * 9) * 0.35 : Math.atan2(f.vy, f.vx);
        f.a += turn(f.a, face) * (run ? 12 : 5) * dt;
        f.wag += (6 + sp * 0.07) * dt;
        if (run && Math.random() < 30 * dt) fx.burst(f.x, f.y, 1, '#d8f3ee', 90);

        // --- damage: rubbing on rock, or hauling against a bolt ---
        touching = null;
        for (const r of rocks) {
          const s = segDist(r, tip, f);
          if (s.d < r.r - 3) touching = { x: r.x + ((s.x - r.x) / (s.d || 1)) * r.r, y: r.y + ((s.y - r.y) / (s.d || 1)) * r.r };
        }
        let harm = 0;
        if (touching) {
          harm += mouse.down ? 1 : 0.25;
          if (Math.random() < 40 * dt) { fx.burst(touching.x, touching.y, 2, '#ffe08a', 220, { life: 0.3, r: 3 }); sfx.noise(0.05, { freq: 2600, vol: 0.12 }); }
        }
        if (run && mouse.down) { harm += 1.25; fx.shake(3); if (Math.random() < 14 * dt) sfx.tone(rnd(160, 230), 0.09, { type: 'sawtooth', vol: 0.07 }); }
        line.hp = clamp(line.hp + (harm ? -harm : 0.14) * dt, 0, 1);

        if (line.hp <= 0) {
          state = 'lost'; stateT = 0; f.vx *= 1.5; f.vy = -300;
          sfx.snap(); fx.shake(14); fx.stop(0.08); fx.burst((tip.x + f.x) / 2, (tip.y + f.y) / 2, 20, '#ffffff', 320);
        } else if (f.y > DOCK - 62 || d < 72) {
          state = 'won'; stateT = 0; f.from = { x: f.x, y: f.y };
          sfx.splash(); sfx.win(); fx.shake(8); fx.stop(0.07); fx.burst(f.x, f.y, 30, '#e9fbf7', 420, { g: 500 }); fx.ring(f.x, f.y, 120);
        }
      };

      const draw = (g) => {
        const e = Lab.edge;
        g.strokeStyle = 'rgb(255 255 255 / .13)';
        g.lineWidth = 3;
        for (let i = 0; i < 26; i++) {
          const x = ((i * 397 + t * 9) % (e.w + 80)) + e.l - 40, y = e.t + ((i * 173) % (DOCK - e.t));
          g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 16, y - 7, x + 32, y); g.stroke();
        }
        for (const r of rocks) {
          dot(g, r.x, r.y + 5, r.r + 10 + Math.sin(t * 2 + r.spin) * 2, '#7cc4c2');
          g.beginPath();
          for (let i = 0; i < 9; i++) { const a = r.spin + (i / 9) * TAU, q = r.r * (i % 2 ? 0.92 : 1.04); g.lineTo(r.x + Math.cos(a) * q, r.y + Math.sin(a) * q); }
          g.fillStyle = '#39464c'; g.fill();
          dot(g, r.x - r.r * 0.2, r.y - r.r * 0.25, r.r * 0.55, '#56666c');
        }
        // dock
        g.fillStyle = '#8a5a3b'; g.fillRect(e.l, DOCK + 6, e.w, e.h);
        g.fillStyle = '#a8714a';
        for (let x = Math.floor(e.l / 64) * 64; x < e.l + e.w; x += 64) g.fillRect(x, DOCK + 6, 60, e.h);
        g.fillStyle = '#6b432a'; g.fillRect(e.l, DOCK, e.w, 9);

        let fxp = f.x, fyp = f.y, fa = f.a;
        if (state === 'won') {
          const k = clamp(stateT / 0.6, 0, 1);
          fxp = Lab.lerp(f.from.x, me.x + 70, k); fyp = Lab.lerp(f.from.y, 680, k) - Math.sin(k * Math.PI) * 190; fa = f.a + k * 7;
        }
        if (state === 'fight') {
          const slack = mouse.down ? (1 - pull) * 20 : 46, mx = (me.x + f.x) / 2, my = (DOCK + f.y) / 2;
          const hurt = 1 - line.hp, jit = pull * f.len * 0.02 + hurt * 5;
          g.strokeStyle = mix('#ffffff', '#ff3b30', hurt * 1.3);
          g.lineWidth = 4.5 - hurt * 3;
          g.beginPath();
          g.moveTo(me.x, DOCK - 8);
          g.quadraticCurveTo(mx + slack * Math.sin(t * 2) + rnd(-jit, jit), my + rnd(-jit, jit), f.x + Math.cos(f.a) * f.len * 0.45, f.y + Math.sin(f.a) * f.len * 0.45);
          g.stroke();
          if (f.mode === 'warn') { g.strokeStyle = '#ffdf5e'; g.lineWidth = 5; g.beginPath(); g.arc(f.x, f.y, f.len * (0.6 + f.timer), 0, TAU); g.stroke(); }
        }
        const shiver = f.mode === 'warn' && state === 'fight' ? rnd(-4, 4) : 0;
        fish(g, fxp + shiver, fyp, fa, f.len, f.mode === 'run' && state === 'fight' ? mix(f.color, '#ff3b30', 0.45) : f.color, { top: true, wag: f.wag });
        fx.draw(g);
        // angler, from above
        const bob = Math.sin(t * 18) * Math.min(1, Math.abs(me.v) / 300) * 4;
        g.save();
        g.translate(me.x, 672 + bob);
        g.rotate(clamp(me.v / 2600, -0.25, 0.25));
        path(g, [{ x: 12, y: 0 }, { x: 0, y: DOCK - 680 }], '#2b1a10', 5);
        dot(g, 0, 8, 25, '#d9483b'); dot(g, 0, 2, 17, '#f2d6a2'); dot(g, 0, 2, 10, '#e0b970');
        g.restore();
      };
      return { update, draw, peek: () => ({ f, me, line, rocks, state, level, touching }) };
    },
  });
})();
