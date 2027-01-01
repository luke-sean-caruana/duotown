// The fish is towing you. Ride the swell to catch it up: heavy on the way down, light on the way up.
(() => {
  const { W, H, TAU, clamp, lerp, damp, rnd, pick, turn, sfx, fx, dot, path, fish, mouse } = Lab;
  const COLORS = ['#ffb03b', '#ff6f59', '#8be28b', '#e59bff', '#ffe45c'];

  Lab.add({
    name: 'Wave Rider', tile: '#b4552d', bg: '#ffb98a',
    hint: 'Hold while going down a wave, let go to fly off the next one. Catch up with the fish.',
    create() {
      let t = 0, knots = [{ x: -900, y: 440 }, { x: -500, y: 520 }], me, prey, caught = 0, cam = { x: 0, y: 0, z: 1 }, clean = 0, jump = null, ground = true, airT = 0;

      const grow = (to) => {
        while (knots[knots.length - 1].x < to) {
          const last = knots[knots.length - 1], crest = last.y > 460;
          knots.push({ x: last.x + rnd(230, 390), y: crest ? rnd(330, 410) : rnd(515, 590) });
        }
        while (knots.length > 4 && knots[2].x < me.x - 2200) knots.shift();
      };
      const sea = (x) => {
        let i = 1;
        while (i < knots.length - 1 && knots[i].x < x) i++;
        const a = knots[i - 1], b = knots[i], k = clamp((x - a.x) / (b.x - a.x), 0, 1);
        return lerp(a.y, b.y, (1 - Math.cos(k * Math.PI)) / 2);
      };
      const slope = (x) => (sea(x + 2) - sea(x - 2)) / 4;
      me = { x: 0, y: 300, vx: 520, vy: 0, a: 0 };
      grow(4000);
      const newPrey = (x) => ({ x, y: 0, lift: 0, liftV: 0, v: 1100, len: 84 + Math.min(caught, 6) * 9, color: pick(COLORS), wag: 0, hop: 1 });
      prey = newPrey(520);

      const update = (dt) => {
        t += dt;
        grow(Math.max(me.x, prey.x) + 3200);

        // --- you ---
        me.vy += (mouse.down ? 3100 : 880) * dt;
        const gap = prey.x - me.x;
        if (gap > 760) me.vx += (gap - 760) * 1.5 * dt; // the line goes tight and hauls you along
        me.x += me.vx * dt;
        me.y += me.vy * dt;
        const floor = sea(me.x);
        if (me.y >= floor) {
          const s = slope(me.x), n = Math.hypot(1, s), tx = 1 / n, ty = s / n;
          const sp = Math.hypot(me.vx, me.vy), along = me.vx * tx + me.vy * ty;
          if (!ground && airT > 0.28) {
            if (along / sp > 0.94 && s > 0.1) {
              clean = Math.min(clean + 1, 8);
              me.boost = 0.25;
              sfx.tone(392 * 2 ** ((clean * 2) / 12), 0.2, { type: 'triangle', vol: 0.28 });
              fx.burst(me.x, floor, 22, '#fff6df', 420, { dir: Math.PI + Math.atan(s), spread: 0.5, g: 300 });
              fx.ring(me.x, floor, 90, '#fff6df', 0.4);
            } else { if (along / sp < 0.75) { clean = 0; sfx.splash(0.9); fx.shake(7); fx.burst(me.x, floor, 26, '#ffffff', 380, { dir: -Math.PI / 2, spread: 1.1, g: 800 }); } else sfx.splash(0.3); }
          }
          const keep = ground ? along : lerp(sp, along, 0.85);
          const v = Math.max(190, Math.min(along, keep));
          me.vx = v * tx; me.vy = v * ty; me.y = floor;
          ground = true; airT = 0;
          const push = (me.boost ?? 0) > 0 ? 520 : 0;
          me.boost = Math.max(0, (me.boost ?? 0) - dt);
          me.vx += (push - me.vx * 0.13) * dt;
          if (Math.random() < v * 0.05 * dt) fx.burst(me.x - 14, floor, 2, '#ffffff', 150, { dir: -2.4, g: 500, r: 4 });
        } else {
          airT += dt;
          if (me.y < floor - 5) ground = false;
          me.vx -= me.vx * 0.02 * dt;
        }
        me.vx = Math.min(me.vx, 1500);
        me.a += turn(me.a, ground ? Math.atan(slope(me.x)) : Math.atan2(me.vy, me.vx) * 0.8) * 14 * dt;

        // --- fish ---
        const target = gap > 1150 ? 380 : 470 + Math.min(caught, 8) * 20 + Math.sin(t * 0.7) * 50;
        prey.v = damp(prey.v, target, 1.6, dt);
        prey.x += prey.v * dt;
        prey.hop -= dt;
        if (prey.hop < 0 && prey.lift >= 0) { prey.hop = rnd(1.5, 3); prey.liftV = -rnd(380, 560); sfx.splash(0.25); fx.burst(prey.x, sea(prey.x), 10, '#ffffff', 260, { dir: -Math.PI / 2, g: 800 }); }
        prey.liftV += 950 * dt;
        prey.lift = Math.min(0, prey.lift + prey.liftV * dt);
        if (prey.lift === 0) prey.liftV = 0;
        prey.y = sea(prey.x) + 8 + prey.lift;
        prey.wag += 22 * dt;

        if (!jump && gap < 62 && prey.v < 1000) {
          caught++;
          jump = { ...prey, k: 0 };
          prey = newPrey(prey.x + 650);
          me.vx += 120;
          sfx.win(); sfx.splash(1.2); fx.stop(0.1); fx.shake(14);
          fx.burst(me.x + 30, me.y - 20, 46, jump.color, 560, { g: 600 }); fx.ring(me.x + 30, me.y - 20, 190);
        }
        if (jump && (jump.k += dt / 0.9) > 1) jump = null;

        // --- camera pulls back with speed and height ---
        const high = Math.max(0, 300 - me.y), z = clamp(1.02 - high * 0.0009 - (me.vx - 500) * 0.00022, 0.55, 1);
        cam.z = damp(cam.z, z, 3, dt);
        cam.x = me.x - 250 / cam.z;
        cam.y = damp(cam.y, Math.min(0, (me.y - 250) * 0.55), 6, dt);
      };

      const draw = (g) => {
        const e = Lab.edge;
        g.fillStyle = '#ffb98a'; g.fillRect(e.l, e.t, e.w, e.h);
        g.fillStyle = '#ffd0a1'; g.fillRect(e.l, 330, e.w, e.h);
        dot(g, 930, 250, 105, '#fff1cc');
        for (let i = 0; i < 6; i++) { const x = ((((i * 420 - cam.x * 0.12) % 2400) + 2400) % 2400) - 400, y = 90 + (i * 67) % 190; g.fillStyle = 'rgb(255 255 255 / .5)'; g.beginPath(); g.ellipse(x, y, 92, 15, 0, 0, TAU); g.ellipse(x + 30, y - 13, 46, 15, 0, 0, TAU); g.fill(); }
        g.save();
        // scale around the lower part of the screen so the sea stays put when zooming out
        g.translate(0, 560); g.scale(cam.z, cam.z); g.translate(-cam.x, -560 - cam.y);
        const l = cam.x + e.l / cam.z - 30, r = l + e.w / cam.z + 60, deep = 560 + cam.y + 400 / cam.z + e.h;
        const swell = (dy, color) => { g.fillStyle = color; g.beginPath(); g.moveTo(l, deep); for (let x = l; x <= r; x += 12) g.lineTo(x, sea(x) + dy); g.lineTo(r, deep); g.fill(); };
        swell(0, '#fff6df'); swell(9, '#1f8a9c'); swell(70, '#1a7488'); swell(150, '#155d73');

        const s = prey, dir = Math.atan(slope(prey.x)) + (prey.lift < 0 ? prey.liftV / 1000 : 0);
        const hand = { x: me.x + 14, y: me.y - 46 }, sag = Math.max(0, 1 - (prey.x - me.x) / 760) * 130;
        g.strokeStyle = '#fff'; g.lineWidth = 2.5 / cam.z; g.beginPath(); g.moveTo(hand.x, hand.y); g.quadraticCurveTo((hand.x + s.x) / 2, (hand.y + s.y) / 2 + sag, s.x - s.len * 0.3, s.y); g.stroke();
        fish(g, s.x, s.y - 12, dir, s.len, s.color, { wag: s.wag, fat: 1.1 });
        if (jump) fish(g, me.x + 40, me.y - 60 - Math.sin(jump.k * Math.PI) * 190, jump.k * 12, jump.len, jump.color, { wag: t * 30, ko: true });

        g.save(); g.translate(me.x, me.y); g.rotate(me.a);
        const duck = mouse.down ? 9 : 0;
        g.fillStyle = '#7b2d26'; g.beginPath(); g.ellipse(0, -5, 42, 7, 0, 0, TAU); g.fill();
        path(g, [{ x: -12, y: -8 }, { x: -7, y: -24 + duck }, { x: 0, y: -44 + duck * 1.6 }], '#20343c', 9);
        path(g, [{ x: 12, y: -8 }, { x: 8, y: -25 + duck }, { x: 0, y: -44 + duck * 1.6 }], '#20343c', 9);
        path(g, [{ x: -1, y: -62 + duck * 1.6 }, { x: 0, y: -42 + duck * 1.6 }], '#d9483b', 18);
        path(g, [{ x: 0, y: -58 + duck * 1.6 }, { x: 18, y: -48 + duck }], '#d9483b', 7);
        dot(g, 2, -80 + duck * 1.6, 11, '#f2d6a2'); g.fillStyle = '#e0a93f'; g.fillRect(-13, -88 + duck * 1.6, 29, 5); g.fillRect(-7, -97 + duck * 1.6, 17, 10);
        g.restore();
        fx.draw(g);
        g.restore();
      };
      return { update, draw, peek: () => ({ me, prey, caught, slope, sea, ground, clean }) };
    },
  });
})();
