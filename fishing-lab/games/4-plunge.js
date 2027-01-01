// Dodge everything on the way down, grab everything on the way up, catch it all when it rains.
// The mouse only ever moves you left and right.
(() => {
  const { W, H, TAU, clamp, lerp, damp, rnd, sfx, fx, dot, path, fish, mouse, mix } = Lab;
  const DEEP = 6200, GAP = 30, COLORS = ['#ffd166', '#ff8c5a', '#7bd88f', '#5cc8ff', '#c792ea', '#f26d8f'];

  Lab.add({
    name: 'Plunge', tile: '#4b3a86', bg: '#2b2a63',
    hint: 'Steer left and right. Dodge fish going down, grab them coming up, then catch them in the boat. Hold to go faster.',
    create() {
      let t = 0, mode, hook, pool, ledges, tail, camY = -360, camOff, air, launchT, boat = W / 2, waitT, combo = 0, trail = [];

      const begin = () => {
        mode = 'ready'; waitT = 0.5; combo = 0;
        hook = { x: W / 2, y: 20, vx: 0, vy: 0, hurt: 0 };
        tail = []; air = []; trail = []; camOff = 300;
        pool = []; ledges = [];
        let side = Math.random() < 0.5 ? 1 : -1;
        for (let y = 1000; y < DEEP - 200; y += rnd(520, 760)) { ledges.push({ y, side, w: rnd(330, 620), h: rnd(46, 76) }); side = Math.random() < 0.8 ? -side : side; }
        for (let y = 480; y < DEEP; y += rnd(62, 104)) {
          const k = y / DEEP, dir = Math.random() < 0.5 ? 1 : -1;
          pool.push({ x: rnd(80, W - 80), y, dir, v: rnd(50, 130) * (1 + k * 0.9), len: rnd(44, 62) + k * 34, color: COLORS[Math.min(5, Math.floor(k * 6 + rnd(-0.5, 0.5)))] ?? COLORS[0], wag: rnd(9) });
        }
      };
      begin();

      const inLedge = (p, pad = 0) => ledges.find((l) => Math.abs(p.y - l.y) < l.h / 2 + pad && (l.side < 0 ? p.x < l.w + pad : p.x > W - l.w - pad));
      const turnBack = () => { mode = 'up'; fx.shake(8); fx.stop(0.09); fx.ring(hook.x, hook.y, 120); sfx.tone(180, 0.3, { type: 'triangle', vol: 0.35, to: 420 }); };
      const grab = (f) => {
        pool.splice(pool.indexOf(f), 1);
        const last = tail[tail.length - 1] ?? hook;
        tail.push({ ...f, x: f.x, y: Math.max(f.y, last.y) });
        fx.burst(f.x, f.y, 8, f.color, 200); fx.ring(f.x, f.y, 46, f.color, 0.35);
        sfx.tone(262 * 2 ** ([0, 2, 4, 7, 9][tail.length % 5] / 12 + Math.floor((tail.length % 15) / 5)), 0.13, { type: 'triangle', vol: 0.25 });
      };
      const shed = (from) => {
        const lost = tail.splice(from);
        if (!lost.length) return;
        for (const f of lost) { pool.push({ ...f, dir: Math.random() < 0.5 ? 1 : -1, v: 220, free: 1.2 }); fx.burst(f.x, f.y, 5, f.color, 240); }
        sfx.noise(0.2, { freq: 400, vol: 0.45 }); fx.shake(9);
      };

      const update = (dt) => {
        t += dt;
        boat = mode === 'rain' ? Lab.toward(boat, mouse.x, 1500 * dt) : boat;
        if (mode === 'ready') { hook.x = damp(hook.x, mouse.x, 8, dt); boat = hook.x; if ((waitT -= dt) < 0) { mode = 'down'; sfx.splash(); fx.burst(hook.x, 0, 20, '#ffffff', 320, { g: 700, dir: -Math.PI / 2, spread: 1 }); } }

        if (mode === 'down' || mode === 'up') {
          const fast = mouse.down ? 1.7 : 1, goal = mode === 'down' ? 450 * fast : -520 * fast;
          hook.vy = damp(hook.vy, goal, 5, dt);
          hook.vx = damp(hook.vx, clamp((mouse.x - hook.x) * 8, -950, 950), 16, dt);
          hook.x = clamp(hook.x + hook.vx * dt, 15, W - 15);
          hook.y += hook.vy * dt;
          trail.push({ x: hook.x, y: hook.y });
          if (trail.length > 900) trail.shift();
          for (const f of pool) {
            f.x += f.dir * f.v * dt;
            if (f.x < 40 || f.x > W - 40) f.dir = f.x < 40 ? 1 : -1;
            f.wag += f.v * 0.08 * dt;
            f.free = Math.max(0, (f.free ?? 0) - dt);
            if (f.free) f.y += 60 * dt;
          }
          const hit = pool.find((f) => !f.free && Math.abs(f.y - hook.y) < 60 && Math.hypot(f.x - hook.x, f.y - hook.y) < f.len * 0.34 + (mode === 'up' ? 24 : 9));
          const rock = inLedge(hook, 8);
          if (mode === 'down') {
            if (hit) { grab(hit); turnBack(); } else if (rock || hook.y > DEEP) turnBack();
          } else {
            if (hit) grab(hit);
            if (rock) {
              if (hook.hurt <= 0) { hook.hurt = 0.5; shed(Math.floor(tail.length * 0.6)); sfx.tone(110, 0.2, { type: 'square', vol: 0.2 }); }
              hook.x += rock.side < 0 ? 900 * dt : -900 * dt;
            }
            hook.hurt -= dt;
            let lead = hook;
            tail.forEach((f, i) => {
              const gap = i ? GAP : 34;
              f.y += 90 * dt;
              const dx = f.x - lead.x, dy = f.y - lead.y, d = Math.hypot(dx, dy) || 1;
              f.x = lead.x + (dx / d) * gap; f.y = lead.y + (dy / d) * gap;
              f.wag += 16 * dt;
              lead = f;
            });
            const i = tail.findIndex((f) => inLedge(f, -6));
            if (i >= 0) shed(i);
            if (hook.y < 0) {
              fx.burst(hook.x, 0, 50, '#ffffff', 560, { g: 900, dir: -Math.PI / 2, spread: 0.9 }); sfx.splash(1.4); fx.shake(14);
              mode = 'rain'; launchT = 0.1; boat = hook.x;
              let x = hook.x;
              air = tail.map((f) => { x = x + rnd(-330, 330); if (x < 90) x = 180 - x; if (x > W - 90) x = 2 * (W - 90) - x; return { ...f, to: x, state: 'wait', spin: rnd(-9, 9), a: 0 }; });
              if (!air.length) begin();
            }
          }
        }

        if (mode === 'rain') {
          launchT -= dt;
          const next = air.find((f) => f.state === 'wait');
          if (next && launchT <= 0) {
            launchT = clamp(0.42 - air.length * 0.006, 0.2, 0.42);
            const flight = 1.95, gr = 900;
            Object.assign(next, { state: 'fly', x: hook.x, y: 0, vx: (next.to - hook.x) / flight, vy: (-gr * flight) / 2 });
            sfx.tone(300, 0.15, { vol: 0.12, to: 800 }); fx.burst(hook.x, 0, 6, '#ffffff', 300, { g: 700, dir: -Math.PI / 2 });
          }
          for (const f of air) {
            if (f.state !== 'fly') continue;
            f.vy += 900 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.spin * dt; f.wag += 20 * dt;
            if (f.vy > 0 && f.y > -34 && Math.abs(f.x - boat) < 92) { f.state = 'in'; combo++; fx.ring(f.x, -34, 60, f.color, 0.4); fx.burst(f.x, -34, 8, f.color, 220, { dir: -Math.PI / 2 }); sfx.tone(392 * 2 ** ((Math.min(combo, 14) * 2) / 12 / 1.4), 0.14, { type: 'triangle', vol: 0.3 }); }
            else if (f.y > 6) { f.state = 'miss'; combo = 0; sfx.splash(0.6); fx.burst(f.x, 0, 12, '#ffffff', 260, { g: 700, dir: -Math.PI / 2 }); }
          }
          if (air.every((f) => f.state === 'in' || f.state === 'miss')) { mode = 'rest'; waitT = 1.1; if (air.some((f) => f.state === 'in')) sfx.win(); }
        }
        if (mode === 'rest' && (waitT -= dt) < 0) { const x = boat; begin(); hook.x = x; }

        camOff = damp(camOff, mode === 'down' ? 210 : mode === 'up' ? 430 : 590, 2.5, dt);
        camY = damp(camY, (mode === 'down' || mode === 'up' ? hook.y : 0) - camOff, mode === 'rain' || mode === 'ready' ? 5 : 14, dt);
      };

      const draw = (g) => {
        const e = Lab.edge, k = clamp(camY / DEEP, 0, 1);
        g.fillStyle = mix('#3b6fb5', '#15123a', k * 1.15); g.fillRect(e.l, e.t, e.w, e.h);
        g.save();
        g.translate(0, -camY);
        const top = camY + e.t, bottom = top + e.h, seen = (y) => y > top - 90 && y < bottom + 90;
        if (top < 0) { g.fillStyle = '#f6c98f'; g.fillRect(e.l, top, e.w, -top); dot(g, W * 0.78, -330, 62, '#fff0cf'); }
        g.fillStyle = 'rgb(255 255 255 / .12)';
        for (let i = 0; i < 260; i++) { const y = 40 + i * 25; if (seen(y)) { g.beginPath(); g.arc((i * 379) % W, y, 2 + (i % 4), 0, TAU); g.fill(); } }
        for (const l of ledges) {
          if (!seen(l.y)) continue;
          const x0 = l.side < 0 ? e.l : e.l + e.w, tip = l.side < 0 ? l.w : W - l.w;
          g.fillStyle = '#0d0b26'; g.beginPath(); g.moveTo(x0, l.y - l.h * 0.9); g.lineTo(tip - l.side * -14, l.y - l.h / 2); g.lineTo(tip, l.y); g.lineTo(tip - l.side * -22, l.y + l.h / 2); g.lineTo(x0, l.y + l.h * 1.1); g.fill();
        }
        g.fillStyle = '#0d0b26'; g.fillRect(e.l, DEEP + 14, e.w, 900);
        for (const f of pool) if (seen(f.y)) fish(g, f.x, f.y, f.dir > 0 ? 0 : Math.PI, f.len, f.color, { wag: f.wag });
        if (mode !== 'rain' && mode !== 'rest') {
          path(g, mode === 'ready' ? [{ x: boat, y: -40 }, hook] : [{ x: lerp(hook.x, boat, 0.15), y: Math.min(hook.y, top) }, hook], 'rgb(255 255 255 / .7)', 2.5);
          for (let i = tail.length - 1; i >= 0; i--) { const f = tail[i], lead = tail[i - 1] ?? hook; fish(g, f.x, f.y, Math.atan2(lead.y - f.y, lead.x - f.x), f.len, f.color, { wag: f.wag }); }
          const flip = mode === 'up' && hook.hurt > 0 && Math.sin(t * 50) > 0 ? '#ff5a4f' : '#ffffff';
          g.strokeStyle = flip; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(hook.x, hook.y - 20); g.lineTo(hook.x, hook.y + 2); g.arc(hook.x - 9, hook.y + 2, 9, 0, Math.PI * 0.95); g.stroke();
        }
        for (const f of air) if (f.state === 'fly') fish(g, f.x, f.y, f.a, f.len, f.color, { wag: f.wag });
        if (top < 60) {
          g.save(); g.translate(boat, -6 + Math.sin(t * 2.2) * 3);
          const inBoat = air.filter((f) => f.state === 'in');
          inBoat.slice(-24).forEach((f, i) => fish(g, -66 + (i % 8) * 19, -24 - Math.floor(i / 8) * 13, -0.5 + (i % 3) * 0.5, f.len * 0.75, f.color));
          g.fillStyle = '#d9483b'; g.beginPath(); g.moveTo(-104, -32); g.lineTo(104, -32); g.quadraticCurveTo(88, 16, 52, 18); g.lineTo(-52, 18); g.quadraticCurveTo(-88, 16, -104, -32); g.fill();
          g.fillStyle = '#fff0cf'; g.fillRect(-104, -36, 208, 8);
          g.restore();
          g.fillStyle = 'rgb(59 111 181 / .75)'; g.fillRect(e.l, 0, e.w, 22);
        }
        fx.draw(g);
        g.restore();
      };
      return { update, draw, peek: () => ({ mode, hook, tail, air, pool, ledges, boat, inLedge }) };
    },
  });
})();
