// Cast, tempt, reel. Whatever you land becomes the bait for the next cast, from a worm up to a whale.
// One world throughout: the sea surface is y = 0 and the camera simply travels between the phases.
(() => {
  const { W, H, TAU, clamp, lerp, damp, rnd, pick, turn, toward, mix, sfx, fx, dot, path, mouse } = Lab;
  const Art = LiveBaitArt, { SPECIES, creature, swell } = Art;
  const WHALE = 7, GROW = 1.72, UNIT = 58, UP = -Math.PI / 2;
  const AIR_LEN = [0, 62, 84, 108, 150, 178, 225, 300];   // as bait, out of the water
  const REEL_LEN = [0, 92, 120, 148, 205, 225, 275, 540]; // on the line, coming up
  const BOAT = { x: 190, hand: { x: 236, y: -112 }, rod: 205 };
  const GRAV = 900, PULL_MAX = 250, POWER = 5.2;

  // How each fish takes a bait. nibs: false bites first. likes: what wins it over. lunge: speed. window: time to strike.
  const HABIT = [null,
    { nibs: [0, 0], stalk: 165, wind: 0.32, lunge: 640, window: 0.56, tip: 'Steer the bait near a bright fish. Click when the ring closes in. Clicking early scares it.' },
    { nibs: [1, 2], stalk: 165, wind: 0.34, lunge: 640, window: 0.52, tip: 'Perch nibble first. Sit through the taps and click on the hard bite.' },
    { nibs: [0, 1], stalk: 190, wind: 0.3, lunge: 680, window: 0.48, likes: 'moving', tip: 'Snapper chase things that run. Keep the bait moving.' },
    { nibs: [0, 0], stalk: 130, wind: 0.22, lunge: 960, window: 0.45, likes: 'still', tip: 'Barracuda strike at still bait. Hold it steady.' },
    { nibs: [0, 1], stalk: 300, wind: 0.26, lunge: 860, window: 0.43, orbit: true, tip: 'Tuna circle before they hit. Let them.' },
    { nibs: [1, 2], stalk: 210, wind: 0.36, lunge: 780, window: 0.4, orbit: true, tip: 'Sharks bump the bait to test it. Do not flinch.' },
    { nibs: [0, 0], stalk: 190, wind: 0.95, lunge: 520, window: 0.85, tip: 'Something enormous is down here. Wait for it to close its mouth.' },
  ];
  const HUNTER = { nibs: [0, 0], stalk: 165, wind: 0.36, lunge: 660 };
  const SPOT = {
    rings: { r: 92, call: 'Feeding fish' }, gulls: { r: 84, call: 'Feeding frenzy' },
    shadow: { r: 78, call: 'Something big' }, whale: { r: 190, call: 'The big one' },
  };

  Lab.add({
    name: 'Live Bait', tile: '#23497c', bg: '#8fd3e8',
    hint: 'Hold and pull back, then let go to cast. Hold again in the air to drop the bait.',
    create() {
      let t = 0, mode = 'aim', mt = 0, bait = 0, best = 0, skyK = 0, slow = 1, texts = [], told = {}, flash = 0, punch = 0;
      const cam = { x: 972, y: -177, z: 0.62 };
      // cast
      const rod = { a: -0.95, v: 0 }, bob = { x: 420, y: -200, px: 420, py: -200 };
      let pull = null, spots = [], lure = null, boatDip = 0, boatDipV = 0, lean = 0, crank = 0, swap = 0;
      // tempt
      let spot = null, landX = 1000, A = 500, pool = [], spawnT = 0, yankT = 0, biter = null;
      const hook = { x: W / 2, y: 200, vx: 0, vy: 0 };
      // reel
      let haul = null, leap = null, end = 0;

      const go = (m) => { mode = m; mt = 0; };
      const say = (str, x, y, size = 46, color = '#ffffff') => { const life = size < 40 ? 0.9 : 1.7; texts.push({ str, x, y, size, color, life, max: life }); };
      const tell = (key, text) => { if (!told[key]) { told[key] = true; Lab.hint(text, 9000); } };
      const hand = () => ({ x: BOAT.hand.x + lean * 18, y: BOAT.hand.y + boatY() });
      const boatY = () => swell(BOAT.x, t) + boatDip;
      const tip = () => { const h = hand(); return { x: h.x + Math.cos(rod.a) * BOAT.rod, y: h.y + Math.sin(rod.a) * BOAT.rod }; };
      const depthOf = (k) => 520 + k * 360;
      const size = (k) => UNIT * GROW ** (k - bait);
      const sizeOf = (p) => size(p.k) * (p.giant ? 6 : 1);

      // ================= cast =================
      const setSpots = () => {
        if (bait === WHALE - 1) spots = [{ type: 'whale', x: rnd(1200, 1550) }];
        else {
          const kinds = ['rings', 'gulls', bait + 2 < WHALE ? 'shadow' : 'rings'].sort(() => Math.random() - 0.5);
          spots = kinds.map((type, i) => ({ type, x: [rnd(660, 830), rnd(1080, 1300), rnd(1560, 1760)][i] }));
        }
        for (const s of spots) { s.x0 = s.x; s.ph = rnd(TAU); s.r = SPOT[s.type].r; s.in = 0; }
      };
      setSpots();

      const launchV = () => {
        const len = Math.hypot(pull.dx, pull.dy), a = clamp(Math.atan2(-pull.dy, -pull.dx), -1.35, -0.2), p = clamp(len, 0, PULL_MAX);
        return { p, a, vx: Math.cos(a) * p * POWER, vy: Math.sin(a) * p * POWER };
      };

      const aim = (dt) => {
        if (mouse.pressed) pull = { x: mouse.x, y: mouse.y, dx: 0, dy: 0, tick: 0 };
        let want = -0.95 + Math.sin(t * 1.4) * 0.03;
        if (pull) {
          pull.dx = mouse.x - pull.x; pull.dy = mouse.y - pull.y;
          // pulling the wrong way is no pull at all
          if (pull.dx > 0) pull.dx *= 0.15;
          const v = launchV();
          want = -0.95 - (v.p / PULL_MAX) * 1.55;
          lean = damp(lean, -v.p / PULL_MAX, 9, dt);
          if (Math.abs(v.p - pull.tick) > 22) { pull.tick = v.p; sfx.tone(150 + v.p * 1.1, 0.04, { type: 'triangle', vol: 0.12 }); }
          if (!mouse.down) {
            if (v.p > 45) { pull.v = v; go('whip'); rod.v = 17; sfx.noise(0.28, { freq: 500, to: 3200, vol: 0.34 }); return; }
            pull = null;
          }
        } else lean = damp(lean, 0, 5, dt);
        rod.v += ((want - rod.a) * 190 - rod.v * 17) * dt;
        rod.a += rod.v * dt;
      };
      const whip = (dt) => {
        lean = damp(lean, 0.7, 20, dt);
        rod.v += ((-0.35 - rod.a) * 420 - rod.v * 15) * dt;
        rod.a += rod.v * dt;
        if (rod.a > -1.25 || mt > 0.3) {
          const p = tip();
          lure = { x: p.x, y: p.y, vx: pull.v.vx, vy: pull.v.vy, a: 0, spin: 0, brake: 0 };
          pull = null;
          // ignore whatever the button is doing from the throw itself
          lure.armed = !mouse.down;
          go('fly');
          fx.ring(p.x, p.y, 70, '#ffffff', 0.35);
        }
      };
      const fly = (dt) => {
        lean = damp(lean, 0.25, 4, dt);
        rod.v += ((-0.6 - rod.a) * 130 - rod.v * 9) * dt;
        rod.a += rod.v * dt;
        if (!mouse.down) lure.armed = true;
        const thumb = mouse.down && lure.armed;
        lure.brake = damp(lure.brake, thumb ? 1 : 0, 18, dt);
        lure.vx -= lure.vx * (0.1 + 5.5 * lure.brake) * dt;
        lure.vy += GRAV * dt;
        lure.x += lure.vx * dt; lure.y += lure.vy * dt;
        lure.a += turn(lure.a, Math.atan2(lure.vy, lure.vx)) * 9 * dt;
        crank += lure.vx * 0.03 * dt;
        lure.spin += Math.abs(lure.vx) * dt;
        if (lure.spin > 34) { lure.spin = 0; sfx.tone(900 + lure.vx * 0.4, 0.018, { type: 'square', vol: 0.035 }); }
        if (thumb && Math.random() < 40 * dt) sfx.noise(0.05, { freq: 3000, vol: 0.05 });
        if (lure.x > 2120) lure.vx = Math.min(0, lure.vx);
        if (lure.y >= swell(lure.x, t)) splashdown();
      };
      const splashdown = () => {
        landX = lure.x;
        A = depthOf(bait);
        spot = spots.find((s) => Math.abs(s.x - landX) < s.r) ?? null;
        const dead = spot && Math.abs(spot.x - landX) < spot.r * 0.32, big = 0.7 + bait * 0.28;
        sfx.splash(big); fx.shake(3 + bait * 2.4);
        fx.burst(landX, 0, 26 + bait * 9, '#f2fdff', 300 + bait * 75, { dir: UP, spread: 0.75, g: 1000, r: 6 + bait, life: 1 });
        fx.ring(landX, 4, 90 + bait * 24, '#ffffff', 0.7);
        if (spot) { [0, dead ? 7 : 4, dead ? 12 : null].forEach((n, i) => n !== null && setTimeout(() => sfx.tone(392 * 2 ** (n / 12), 0.2, { type: 'triangle', vol: 0.24 }), i * 80)); fx.ring(landX, 4, 190, '#ffe27a', 0.9); }
        say(spot ? SPOT[spot.type].call + (dead ? ', right on top' : '') : 'Quiet water', landX, -150, 56, dead ? '#ffe27a' : '#ffffff');
        pool = []; biter = null; yankT = 0; spawnT = 0;
        hook.x = W / 2; hook.y = -A + 10; hook.vx = 0; hook.vy = 0;
        arena(dead);
        go('sink');
      };

      // ================= tempt =================
      const spawn = (k, prey, x, extra = {}) => {
        const dir = Math.random() < 0.5 ? 1 : -1, room = UNIT * GROW ** (k - bait);
        const p = { k, prey, giant: prey && k === WHALE, dir, x: x ?? (dir > 0 ? -room * 0.7 : W + room * 0.7), y: rnd(150, H - 110), a: dir > 0 ? 0 : Math.PI, v: rnd(65, 115), wag: rnd(9), mode: 'swim', timer: rnd(0.3), mouth: 0, phase: rnd(TAU), age: 0, want: 0, nibs: 0, spin: 0, now: 0, ...extra };
        pool.push(p);
        return p;
      };
      const arena = (dead) => {
        const next = bait + 1, type = spot?.type;
        if (type === 'whale' || next === WHALE) { spawn(WHALE, true, -560, { y: H + 120, dir: 1, a: -0.3, v: 110, timer: 2.2, rise: true }); return; }
        const n = type === 'gulls' ? 6 : type ? 4 : 2;
        for (let i = 0; i < n; i++) { const p = spawn(next, true, rnd(80, W - 80)); if (Math.abs(p.x - W / 2) < 170) p.x += p.x < W / 2 ? -170 : 170; }
        if (type === 'shadow') spawn(bait + 2, true, Math.random() < 0.5 ? 120 : W - 120, { special: true, timer: 0.8 });
        if (dead) { const p = pool.find((q) => q.prey); p.x = W / 2 + (p.x < W / 2 ? -190 : 190); p.y = 250; p.timer = told.reel ? 0 : 1.6; p.a = p.x < W / 2 ? 0 : Math.PI; p.dir = p.x < W / 2 ? 1 : -1; p.want = 0.4; }
      };
      const restock = () => {
        const next = bait + 1, type = spot?.type;
        if (next === WHALE) { if (!pool.length) arena(false); return; }
        const prey = pool.filter((p) => p.prey).length, big = pool.filter((p) => !p.prey && p.k > bait).length;
        if (prey < (type === 'gulls' ? 6 : type ? 4 : 2)) return void spawn(next, true);
        if (big < (type === 'gulls' ? 2 : bait ? 2 : 1) - (type === 'rings' && bait < 3 ? 1 : 0) || (!type && big < 2)) return void spawn(bait + 2 + (Math.random() < 0.2 ? 1 : 0), false);
        if (pool.length < 10 && bait > 0) spawn(Math.max(1, bait - (Math.random() < 0.4 ? 1 : 0)), false);
      };
      const toWorld = (x, y) => [landX - W / 2 + x, A + y];
      const steal = (p) => {
        biter = null;
        bait = Math.max(0, bait - 1);
        p.mode = 'leave'; p.v = 320; p.mouth = 0;
        flash = 1; punch = 0;
        const [x, y] = toWorld(hook.x, hook.y);
        say('Bait stolen', x, y - 60, 44, '#ffb3a8');
        sfx.lose(); sfx.noise(0.16, { freq: 480, vol: 0.45 }); fx.shake(13); fx.burst(x, y, 22, '#ffffff', 330);
        go('lost');
      };
      const strike = () => {
        const p = biter, [x, y] = toWorld(hook.x, hook.y), color = SPECIES[p.k].back;
        biter = null;
        pool.splice(pool.indexOf(p), 1);
        fx.stop(0.13); fx.shake(11 + p.k * 1.5); punch = 1;
        fx.ring(x, y, 210, '#ffffff', 0.5); fx.ring(x, y, 130, color, 0.7); fx.burst(x, y, 36, color, 480); fx.burst(x, y, 14, '#ffffff', 620, { life: 0.35 });
        sfx.noise(0.09, { freq: 2400, vol: 0.5 });
        [0, 4, 7].forEach((n, i) => setTimeout(() => sfx.tone(247 * 2 ** ((n + p.k) / 12), 0.2, { type: 'triangle', vol: 0.32 }), i * 55));
        say('Hooked', x, y - 90, 54, '#ffe27a');
        haul = { k: p.k, x: clamp(hook.x, 180, W - 180), y, from: y, vx: 0, vy: 260, wag: p.wag, a: p.a, len: REEL_LEN[p.k], face: Math.cos(p.a) < 0, tight: 0, hurt: 0, safe: 0, bolt: 'calm', timer: 1.3, dir: 1, won: 0, hunters: [], huntT: 2.6, jelly: [], tick: 0, shudder: 0 };
        for (let d = y - 620; d > 260; d -= rnd(300, 430)) haul.jelly.push({ x: rnd(140, W - 140), y: d, r: rnd(24, 36), ph: rnd(TAU), hue: pick(['#ff9ed2', '#b8a2ff', '#8fe8ff']) });
        go('reel');
        tell('reel', 'Hold to reel. Let go when the line turns red. Lean against the fish when it bolts.');
      };

      const tempt = (dt, live) => {
        yankT -= dt;
        if ((spawnT -= dt) < 0) { spawnT = 0.5; restock(); }
        if (live) {
          if (!biter) {
            const mx = W / 2 + (mouse.x - W / 2) / cam.z, my = clamp(H / 2 + (mouse.y - H / 2) / cam.z, 60, bait + 1 === WHALE ? 430 : H - 60);
            const px = clamp((mx - hook.x) * 9, -760, 760), py = clamp((my - hook.y) * 9, -760, 760);
            if (yankT < 0.35) { hook.vx = damp(hook.vx, px, 12, dt); hook.vy = damp(hook.vy, py, 12, dt); }
            hook.x += hook.vx * dt; hook.y = Math.max(40, hook.y + hook.vy * dt);
          } else {
            const m = sizeOf(biter) * (biter.giant ? 0.38 : 0.42);
            hook.x = biter.x + Math.cos(biter.a) * m; hook.y = biter.y + Math.sin(biter.a) * m; hook.vx = hook.vy = 0;
          }
          if (mouse.pressed) {
            if (biter) return strike();
            // a yank dodges hunters, but it also spooks anything lining up, so mashing never earns a bite
            for (const p of pool) if (['stalk', 'nib', 'wind'].includes(p.mode) && !p.giant && Math.hypot(p.x - hook.x, p.y - hook.y) < 270 + sizeOf(p) * 0.5) { p.mode = 'swim'; p.timer = 1.3; p.want = 0; if (p.prey) { const [x, y] = toWorld(p.x, p.y); fx.burst(x, y, 6, '#dff6ff', 160); } }
            if (yankT <= 0) { yankT = 0.5; hook.vy = -1050; hook.vx *= 0.3; sfx.noise(0.15, { freq: 900, to: 2600, vol: 0.2 }); const [x, y] = toWorld(hook.x, hook.y); fx.burst(x, y, 9, '#dff6ff', 230, { dir: Math.PI / 2, spread: 0.6 }); }
          }
        }
        const speed = Math.hypot(hook.vx, hook.vy);
        for (const p of [...pool]) {
          const s = sizeOf(p), hb = p.prey ? HABIT[p.k] : HUNTER, dx = hook.x - p.x, dy = hook.y - p.y, d = Math.hypot(dx, dy), to = Math.atan2(dy, dx), far = s * 0.5;
          p.timer -= dt; p.age += dt;
          let v = p.v, open = 0;
          const hungry = live && p.k > bait && !biter, cruise = (p.dir > 0 ? 0 : Math.PI) + Math.sin(t * 0.8 + p.phase) * 0.22;
          p.look = null;
          if (p.mode === 'swim' || p.mode === 'leave') {
            p.a += turn(p.a, p.rise ? to : cruise) * 3 * dt;
            p.want = Math.max(0, p.want - dt * 0.1);
            const ahead = Math.cos(turn(p.a, to)) > -0.15;
            if (p.mode === 'swim' && hungry && p.timer <= 0 && (ahead || p.rise) && d < (spot ? 270 : 220) + s * 0.6 + (p.rise ? 900 : 0)) {
              p.mode = 'stalk'; p.timer = 7; p.spin = 0; p.seen = 0.5;
              p.nibs = p.prey && spot?.type !== 'gulls' ? Math.round(rnd(hb.nibs[0] - 0.49, hb.nibs[1] + 0.49)) : 0;
              if (p.prey) sfx.tone(520, 0.08, { type: 'triangle', vol: 0.13, to: 700 }); else sfx.tone(92, 0.4, { type: 'sawtooth', vol: 0.11, to: 70 });
            }
            if (p.k <= bait && d < 140) { p.a += turn(p.a, to + Math.PI) * 6 * dt; v = 270; }
          } else if (!hungry && p !== biter) { p.mode = 'swim'; p.timer = 0.8; }
          else if (p.mode === 'stalk') {
            p.look = to;
            const keep = far + (p.giant ? 200 : 62), likes = p.prey ? hb.likes : null;
            const mood = likes === 'moving' ? (speed > 150 ? 1.25 : -0.12) : likes === 'still' ? (speed < 60 ? 1.15 : -0.6) : 1;
            if (d < 300 + far) p.want = clamp(p.want + mood * dt * (p.prey ? (spot?.type === 'gulls' ? 1.9 : 1.15) : 1.3), 0, 1);
            if (hb.orbit && p.prey && p.spin < 5.2) { const side = to + Math.PI / 2 - clamp((d - keep - 50) / 130, -0.8, 1.1); p.a += turn(p.a, side) * 7 * dt; v = hb.stalk; if (d < keep + 190) { p.spin += (v / Math.max(d, 60)) * dt; } open = 0.08; }
            else {
              p.a += turn(p.a, to) * 4.5 * dt; v = d < keep ? 20 : hb.stalk; open = 0.12;
              if (p.want >= 1 && d < keep + 60) { if (p.nibs > 0) { p.mode = 'nib'; p.timer = 0.5; p.hit = false; } else { p.mode = 'wind'; p.timer = hb.wind; if (!p.prey) sfx.tone(70, 0.3, { type: 'sawtooth', vol: 0.16, to: 110 }); } }
            }
            if (!p.giant && (d > 470 + s || p.timer < 0)) { p.mode = 'swim'; p.timer = 1; p.rise = p.giant; }
          } else if (p.mode === 'nib') {
            // a tap: in, touch, back off. Nothing to strike at.
            p.look = to; p.a += turn(p.a, to) * 8 * dt;
            v = p.hit ? -190 : 340; open = p.hit ? 0 : 0.35;
            if (!p.hit && d < far + 16) { p.hit = true; p.timer = 0.42; hook.vx += Math.cos(p.a) * 210; hook.vy += Math.sin(p.a) * 210; sfx.tone(360, 0.05, { type: 'square', vol: 0.1 }); const [x, y] = toWorld(hook.x, hook.y); fx.burst(x, y, 5, '#dff6ff', 130); }
            if (p.timer < 0) { p.nibs--; p.mode = 'stalk'; p.timer = 7; p.want = 0.45; }
          } else if (p.mode === 'wind') {
            p.look = to; p.a += turn(p.a, to) * 7 * dt;
            v = p.giant ? 30 : -80; open = 1;
            if (p.timer < 0) { p.mode = 'lunge'; p.timer = p.giant ? 0.9 : 0.34; sfx.noise(0.14, { freq: 700, vol: 0.18 }); }
          } else if (p.mode === 'lunge') {
            p.look = to; p.a += turn(p.a, to) * 2.5 * dt;
            v = hb.lunge; open = 1;
            const mx = p.x + Math.cos(p.a) * s * 0.42, my = p.y + Math.sin(p.a) * s * 0.42;
            if (Math.hypot(mx - hook.x, my - hook.y) < 20 + s * 0.13) {
              if (p.prey) { p.mode = 'bite'; p.timer = p.long = hb.window; biter = p; sfx.tone(190, 0.12, { type: 'square', vol: 0.24, to: 110 }); sfx.noise(0.06, { freq: 900, vol: 0.4 }); fx.stop(0.045); fx.shake(5); }
              else { steal(p); return; }
            } else if (p.timer < 0) { p.mode = 'swim'; p.timer = 1.1; p.want = 0.3; }
          } else if (p.mode === 'bite') { v = 70; if (p.timer < 0) { steal(p); return; } }
          p.seen = Math.max(0, (p.seen ?? 0) - dt);
          p.mouth = damp(p.mouth, open, 20, dt);
          p.now = damp(p.now || v, v, 12, dt);
          p.x += Math.cos(p.a) * p.now * dt;
          p.y += Math.sin(p.a) * p.now * dt;
          if (!p.rise && !p.giant) p.y = clamp(p.y, 50, H - 50);
          p.wag += (p.giant ? 2.2 : 4 + Math.abs(p.now) * 0.045) * dt;
        }
        pool = pool.filter((p) => p === biter || p.giant || (p.x > -sizeOf(p) - 90 && p.x < W + sizeOf(p) + 90));
      };

      // ================= reel =================
      const ox = () => lerp(250, landX - W / 2, clamp(haul.y / haul.from, 0, 1));
      const snap = (why) => {
        const x = haul.x + ox();
        say(why, x, haul.y - 120, 50, '#ffb3a8');
        sfx.snap(); sfx.lose(); fx.shake(16); fx.stop(0.08); fx.burst(x, haul.y - haul.len * 0.5, 24, '#ffffff', 420);
        haul.gone = true; haul.vy = 300;
        go('lost');
      };
      const reel = (dt) => {
        const h = haul, heavy = h.k / 7;
        h.safe -= dt; h.timer -= dt; h.won = Math.max(0, h.won - dt);
        // --- it bolts sideways; lean the other way to wear it out ---
        if (h.timer < 0) {
          if (h.bolt === 'calm') { h.bolt = 'warn'; h.timer = 0.42; h.dir = h.x < 320 ? 1 : h.x > W - 320 ? -1 : pick([-1, 1]); sfx.tone(260, 0.12, { type: 'square', vol: 0.09, to: 380 }); }
          else if (h.bolt === 'warn') { h.bolt = 'run'; h.timer = rnd(1, 1.4); h.fought = 0; sfx.noise(0.25, { freq: 600, vol: 0.28 }); }
          else {
            if (h.fought > 0.5) { h.won = 1.15; say('Tired out', h.x + ox() + 30, h.y - 70, 34, '#ffe27a'); sfx.tone(523, 0.14, { type: 'triangle', vol: 0.24, to: 784 }); fx.ring(h.x + ox(), h.y, 130, '#ffe27a', 0.5); }
            h.bolt = 'calm'; h.timer = rnd(1.5, 2.5) - heavy * 0.4;
          }
        }
        const run = h.bolt === 'run', against = run && (mouse.x - h.x) * h.dir < -90;
        if (against) h.fought += dt;
        let ax = clamp((mouse.x - h.x) * (5.2 - heavy * 1.8), -1100, 1100);
        if (run) ax += h.dir * (880 + heavy * 260);
        h.vx += (ax - h.vx * 2.6) * dt;
        h.x = clamp(h.x + h.vx * dt, 70, W - 70);

        const pulling = mouse.down, want = pulling ? -(305 + (h.won > 0 ? 200 : 0)) * (run && !against ? 0.45 : 1) : 85;
        h.vy = damp(h.vy, want, pulling ? 6 : 4, dt);
        h.y += h.vy * dt;
        let strain = pulling ? 0.34 + heavy * 0.1 : -0.95;
        if (pulling && run) strain = against ? 0.28 : 1.15;
        if (pulling && h.won > 0) strain = -0.35;
        h.tight = clamp(h.tight + strain * dt, 0, 1.01);
        h.shudder = damp(h.shudder, pulling ? h.tight : 0, 14, dt);
        h.tick += Math.max(0, -h.vy) * dt;
        crank += -h.vy * 0.05 * dt;
        if (h.tick > 24) { h.tick = 0; sfx.tick(); }
        if (h.tight > 0.66 && Math.random() < 13 * dt) { sfx.tone(rnd(170, 210) + h.tight * 260, 0.07, { type: 'sawtooth', vol: 0.05 + h.tight * 0.05 }); fx.shake(2.5); }

        const aim2 = run ? (h.dir > 0 ? 0.25 : Math.PI - 0.25) : UP + clamp(h.vx / 900, -0.6, 0.6) + Math.sin(t * 13) * 0.1;
        if (h.bolt !== 'calm') h.face = h.dir < 0; else if (Math.abs(h.vx) > 60) h.face = h.vx < 0;
        h.a += turn(h.a, aim2) * 8 * dt;
        h.wag += (run ? 27 : 15 - heavy * 5) * dt;
        if (Math.random() < (run ? 34 : 9) * dt) fx.burst(h.x + ox(), h.y, 1, '#cfeeff', 80, { g: -190, r: 7, life: 1 });

        const hit = (harm, kick, why) => {
          if (h.safe > 0) return;
          h.safe = 0.9; h.hurt += harm; h.vy = kick; h.tight = Math.min(0.85, h.tight + 0.15); flash = 0.7;
          fx.stop(0.09); fx.shake(14); fx.burst(h.x + ox(), h.y, 26, SPECIES[h.k].back, 430); sfx.noise(0.2, { freq: 420, vol: 0.5 });
          if (h.hurt >= 1) snap(why);
        };
        // --- hunters come through on a lane you can see first ---
        h.huntT -= dt;
        if (h.huntT < 0 && h.y > 520) {
          const ahead = pick([-215, -215, -20]), side = pick([-1, 1]);
          h.huntT = rnd(2.3, 3.3) - heavy * 0.5;
          h.hunters.push({ y: h.y + ahead, side, x: side < 0 ? -330 : W + 330, warn: 0.95, k: Math.min(h.k + 2, 6), len: 290, wag: 0 });
          sfx.tone(84, 0.55, { type: 'sawtooth', vol: 0.16, to: 62 });
          tell('hunt', 'Your catch is bait too. Stop reeling or hurry past when red eyes light up a lane.');
        }
        for (const q of h.hunters) {
          q.warn -= dt;
          if (q.warn > 0) continue;
          if (!q.went) { q.went = true; sfx.noise(0.4, { freq: 300, to: 1200, vol: 0.4 }); }
          q.x -= q.side * 1550 * dt; q.wag += 30 * dt;
          if (mode === 'reel' && Math.abs(q.y - h.y) < 44 + h.len * 0.13 && Math.abs(q.x - h.x) < 130) hit(0.5, 420, 'Eaten');
        }
        h.hunters = h.hunters.filter((q) => q.x > -700 && q.x < W + 700);
        for (const j of h.jelly) if (mode === 'reel' && !j.hit && Math.hypot(j.x + Math.sin(t + j.ph) * 26 - h.x, j.y - h.y) < j.r + 18 + h.len * 0.08) { j.hit = true; hit(0.25, 180, 'Line cut'); fx.ring(h.x + ox(), h.y, 120, j.hue, 0.5); sfx.tone(1400, 0.2, { type: 'sawtooth', vol: 0.1, to: 300 }); }
        if (mode !== 'reel') return;
        if (h.tight >= 1) return snap('Line snapped');
        if (h.y < 50) breach();
      };
      const breach = () => {
        const x = haul.x + ox(), k = haul.k;
        best = Math.max(best, k);
        sfx.splash(1.4); fx.shake(12 + k * 2); fx.stop(0.06);
        fx.burst(x, 0, 60 + k * 10, '#f4feff', 620 + k * 45, { dir: UP, spread: 0.7, g: 1100, r: 9, life: 1.3 });
        fx.ring(x, 0, 240, '#ffffff', 0.9);
        sfx.win();
        if (k === WHALE) { end = 0; go('finale'); say('Whale!', BOAT.x + 420, -520, 120, '#ffe27a'); Lab.hint('You are a very small person in a very small boat. Click to start again.', 15000); return; }
        say(SPECIES[k].name, x, -430, 92, mix(SPECIES[k].back, '#ffffff', 0.35));
        leap = { k, x, y: 0, x0: x, a: -1, n: 0, face: x > BOAT.x };
        go('leap');
      };
      const leaping = (dt) => {
        // hang at the top of the arc, where the catch looks its best
        const dur = 1.25;
        leap.n += (dt / dur) * (Math.abs(leap.n - 0.48) < 0.2 ? 0.55 : 1.25);
        const n = Math.min(1, leap.n), q = tip();
        leap.x = lerp(leap.x0, q.x, n * n * (3 - 2 * n)); leap.y = lerp(0, q.y + 70, n) - Math.sin(n * Math.PI) * 330;
        leap.a = -1.2 - n * 5.4;
        if (Math.random() < 34 * dt) fx.burst(leap.x, leap.y, 1, '#f4feff', 90, { g: 900 });
        lean = damp(lean, -0.7, 6, dt); rod.a = damp(rod.a, -1.25, 6, dt); rod.v = 0;
        if (n >= 1) {
          bait = leap.k; leap = null; haul = null; swap = 1;
          bob.x = bob.px = q.x; bob.y = bob.py = q.y + 50;
          boatDipV = 130 + bait * 55;
          sfx.tone(130, 0.2, { type: 'triangle', vol: 0.4, to: 70 }); fx.ring(q.x, q.y + 70, 130, SPECIES[bait].back, 0.5); fx.shake(4 + bait);
          setSpots(); go('aim');
          tell('swap', `That ${SPECIES[bait].name.toLowerCase()} is your bait now. Cast it somewhere interesting.`);
        }
      };
      const back = () => { haul = null; spot = null; lure = null; pull = null; pool = []; setSpots(); go('aim'); const q = tip(); bob.x = bob.px = q.x; bob.y = bob.py = q.y + 50; };

      // ================= every step =================
      const update = (real) => {
        slow = damp(slow, punch > 0.45 ? 0.3 : 1, 14, real);
        const dt = real * slow;
        t += dt; mt += dt;
        flash = Math.max(0, flash - real * 2.6); punch = Math.max(0, punch - real * 1.7); swap = Math.max(0, swap - dt * 1.6);
        skyK = damp(skyK, mode === 'finale' ? 1.5 : bait, 1.1, dt);
        boatDipV += (-boatDip * 60 - boatDipV * 5) * dt; boatDip += boatDipV * dt;
        for (const s of spots) { s.in = Math.min(1, s.in + dt * 1.5); s.x = s.x0 + Math.sin(t * 0.35 + s.ph) * 34; }
        for (const s of texts) { s.life -= real; s.y -= 26 * real; }
        texts = texts.filter((s) => s.life > 0);

        if (mode === 'aim') aim(dt);
        else if (mode === 'whip') whip(dt);
        else if (mode === 'fly') fly(dt);
        else if (mode === 'sink') {
          tempt(dt, false);
          const k = clamp(mt / 1.5, 0, 1);
          hook.y = lerp(-A + 10, 210, k * k * (3 - 2 * k)); hook.x = W / 2 + Math.sin(mt * 5) * 22 * (1 - k);
          if (Math.random() < 30 * dt) { const [x, y] = toWorld(hook.x, hook.y); fx.burst(x, y, 1, '#dff6ff', 70, { g: -260, r: 7, life: 1 }); }
          if (k >= 1) { hook.vx = hook.vy = 0; go('lure'); const k2 = bait + 1; tell('k' + k2, HABIT[k2].tip); if (bait === 1) tell('dark', HABIT[2].tip); }
        } else if (mode === 'lure') tempt(dt, true);
        else if (mode === 'reel') reel(dt);
        else if (mode === 'lost') {
          if (haul) { haul.y += haul.vy * dt; haul.a += turn(haul.a, 1.2) * 4 * dt; haul.wag += 24 * dt; for (const q of haul.hunters) { q.warn -= dt; if (q.warn <= 0) q.x -= q.side * 1550 * dt; } } else tempt(dt, false);
          if (mt > 1.15) back();
        } else if (mode === 'leap') leaping(dt);
        else if (mode === 'finale') {
          end += dt; lean = damp(lean, 0, 3, dt); rod.a = damp(rod.a, -1.1, 3, dt);
          if (end > 1.1 && end < 9 && Math.random() < 75 * dt) { const a = UP + rnd(-0.35, 0.35); fx.burst(whaleAt().x + 300, whaleAt().y - 120, 3, '#f4feff', 1050, { dir: a, spread: 0.12, g: 1100, r: 9, life: 1.8 }); if (Math.random() < 0.12) sfx.noise(0.5, { freq: 900, vol: 0.14 }); }
          if (end > 2 && mouse.pressed) { bait = best = 0; told = {}; haul = null; setSpots(); go('aim'); const q = tip(); bob.x = bob.px = q.x; bob.y = bob.py = q.y; Lab.hint('Hold and pull back, then let go to cast. Hold again in the air to drop the bait.'); }
        }

        // the bait swings under the rod
        if (mode === 'aim' || mode === 'whip') {
          const q = tip(), L = 62, vx = (bob.x - bob.px) * (1 - 1.1 * dt), vy = (bob.y - bob.py) * (1 - 1.1 * dt);
          bob.px = bob.x; bob.py = bob.y;
          bob.x += vx; bob.y += vy + 1500 * dt * dt;
          const dx = bob.x - q.x, dy = bob.y - q.y, d = Math.hypot(dx, dy) || 1;
          bob.x = q.x + (dx / d) * L; bob.y = q.y + (dy / d) * L;
        } else if (mode !== 'leap' && mode !== 'fly' && mode !== 'finale') { rod.v += ((-0.75 - (haul ? haul.tight * 0.3 : 0) - rod.a) * 90 - rod.v * 12) * dt; rod.a += rod.v * dt; }

        // --- camera ---
        let c = { x: 972, y: -177, z: 0.62 }, rate = 3.2;
        if (mode === 'aim' && pull) { c.x += 30; c.z = 0.6; }
        if (mode === 'fly') { c = { x: clamp(lure.x, 800, 1300), y: clamp(lure.y * 0.5 - 60, -330, -60), z: 0.74 }; }
        if (mode === 'sink') { c = { x: landX, y: lerp(0, A + H / 2, clamp(mt / 1.45, 0, 1) ** 1.5), z: 1 }; rate = 7; }
        if (mode === 'lure' || (mode === 'lost' && !haul)) { c = { x: landX + (hook.x - W / 2) * 0.05, y: A + H / 2 + (hook.y - H / 2) * 0.05, z: (biter ? 1.07 : 1) * (bait + 1 === WHALE ? 0.7 : 1) }; rate = biter ? 9 : 5; }
        if (mode === 'reel' || (mode === 'lost' && haul)) { const z = haul.k === WHALE ? 0.82 : 0.96; c = { x: ox() + W / 2 + (haul.x - W / 2) * 0.1, y: haul.y - 75, z: z + punch * 0.25 }; rate = 7; }
        if (mode === 'leap') { c = { x: lerp(760, 620, leap.n), y: -215, z: 0.74 }; rate = 4.5; }
        if (mode === 'finale') { c = { x: 640, y: -260, z: 0.6 }; rate = 2.2; }
        cam.x = damp(cam.x, c.x, rate, real); cam.y = damp(cam.y, c.y, rate, real); cam.z = damp(cam.z, c.z, rate, real);
      };
      const whaleAt = () => { const k = clamp(end / 1.3, 0, 1); return { x: 330, y: lerp(560, -20, 1 - (1 - k) ** 3) + Math.sin(t * 1.1) * 10 }; };

      // ================= drawing =================
      const baitOn = (g, k, x, y, a, len, o = {}) => {
        if (k === 0) { const s = o.worm ?? 1; g.strokeStyle = '#e8eef2'; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(x, y - 12 * s); g.lineTo(x, y + 12 * s); g.arc(x - 8 * s, y + 12 * s, 8 * s, 0, Math.PI); g.stroke(); Art.worm(g, x, y, t, s); return; }
        // hung by the lip, so the nose stays on the line
        creature(g, k, x - Math.cos(a) * len * 0.46, y - Math.sin(a) * len * 0.46, a, len, { wag: t * (o.fast ?? 13), ...o });
      };
      const line = (g, a, b, sag, color = 'rgb(255 255 255 / .85)', w = 2.5) => { g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + sag, b.x, b.y); g.stroke(); };

      const drawSpots = (g) => {
        for (const s of spots) {
          const k = s.in, near = pull ? 0.35 : 0;
          g.globalAlpha = k;
          if (s.type === 'shadow' || s.type === 'whale') {
            const L = s.type === 'whale' ? 620 : 270, a = Math.sin(t * 0.5 + s.ph) * 0.12;
            creature(g, s.type === 'whale' ? 7 : 6, s.x, s.type === 'whale' ? 190 : 92, a, L, { wag: t * 3, danger: true, alpha: 0.5 * k, flip: false });
            if (s.type === 'whale' && Math.sin(t * 1.1) > 0.75) fx.burst(s.x + 130, 0, 1, '#f4feff', 620, { dir: UP, spread: 0.14, g: 900, r: 8, life: 1.3 });
          } else for (let i = 0; i < (s.type === 'gulls' ? 6 : 5); i++) {
            const q = (t * 0.85 + i * 0.37) % 1, x = s.x + Math.sin(i * 2.4 + s.ph) * s.r * 0.72;
            g.globalAlpha = k * (1 - q); g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.beginPath(); g.ellipse(x, swell(x, t) + 9, 9 + q * 34, 3 + q * 7, 0, 0, TAU); g.stroke();
            if (i < 3) { const j = (t * 1.1 + i * 0.41 + s.ph) % 1.7; if (j < 0.6) { g.globalAlpha = k; creature(g, Math.min(bait + 1, 6), x + (j - 0.3) * 75, -Math.sin((j / 0.6) * Math.PI) * 48 + 7, (j - 0.3) * 2.8, 46, { wag: t * 22, flip: false }); } }
          }
          g.globalAlpha = k;
          if (s.type === 'gulls') for (let i = 0; i < 5; i++) { const a = t * 1.15 + (i / 5) * TAU, dive = Math.max(0, Math.sin(t * 1.4 + i * 1.9)) ** 6; Art.gull(g, s.x + Math.cos(a) * 112, -195 + Math.sin(a) * 38 + dive * 165, t + i, 0.9, '#ffffff'); }
          if (near) { g.globalAlpha = near * k; g.strokeStyle = '#ffe27a'; g.lineWidth = 7; g.beginPath(); g.ellipse(s.x, 9, s.r, 15, 0, 0, TAU); g.stroke(); }
          g.globalAlpha = 1;
        }
      };

      const drawPool = (g) => {
        for (const p of [...pool].sort((a, b) => sizeOf(b) - sizeOf(a))) {
          const s = sizeOf(p), danger = !p.prey && p.k > bait, [x, y] = toWorld(p.x, p.y), shake = p === biter ? rnd(-3, 3) : 0;
          const a = Math.min(1, p.age * 2.5) * (p.k <= bait ? 0.55 : 1);
          if (p.prey && p.mode !== 'swim' && p.mode !== 'leave' && p !== biter && !p.giant) {
            g.strokeStyle = `rgb(255 255 255 / ${0.25 + p.want * 0.6})`; g.lineWidth = 3.5; g.beginPath(); g.arc(x, y, s * 0.62 + 6, UP, UP + TAU * Math.max(0.02, p.want)); g.stroke();
          }
          if (p.special && p.mode === 'swim') { g.globalAlpha = 0.12 + Math.sin(t * 3) * 0.04; dot(g, x, y, s * 0.72, '#ffe27a'); g.globalAlpha = 1; }
          creature(g, p.giant ? 7 : Math.min(p.k, 6), x + shake, y + shake, p.a, s, { wag: p.wag, flex: clamp(Math.abs(p.now) / 130, 0.6, 1.5), mouth: p.mouth, danger, look: p.look, alpha: a, flash: p === biter ? 0.3 : 0 });
          if (p.seen > 0 && !p.giant) { const q = p.seen / 0.5; g.fillStyle = danger ? '#ff6b5e' : '#ffe27a'; g.save(); g.translate(x, y - s * 0.4 - 28); g.scale(1, 1 + Math.sin(q * Math.PI) * 0.4); g.beginPath(); g.roundRect(-4, -25, 8, 21, 4); g.fill(); dot(g, 0, 4, 4.8, g.fillStyle); g.restore(); }
        }
      };

      const drawReel = (g, v, up) => {
        const h = haul, off = ox(), x = h.x + off;
        for (const j of h.jelly) if (j.y > v.t - 90 && j.y < v.t + v.h + 90) { g.save(); if (j.hit) g.globalAlpha = 0.35; Art.jelly(g, j.x + Math.sin(t + j.ph) * 26 + off, j.y + Math.sin(t * 1.3 + j.ph) * 9, t + j.ph, j.r, j.hue); g.restore(); }
        for (const q of h.hunters) {
          if (q.warn > 0) {
            const k = 1 - q.warn / 0.95, e = q.side < 0 ? v.l + 64 : v.l + v.w - 64, blink = 0.55 + 0.45 * Math.sin(t * 32);
            const lane = g.createLinearGradient(e, 0, e - q.side * v.w, 0); lane.addColorStop(0, `rgb(255 70 60 / ${0.16 + k * 0.28})`); lane.addColorStop(1, 'rgb(255 70 60 / .05)');
            g.fillStyle = lane; g.fillRect(v.l, q.y - 46, v.w, 92);
            g.globalAlpha = blink; dot(g, e, q.y - 13, 10, '#ff4b3e'); dot(g, e - q.side * 30, q.y - 13, 10, '#ff4b3e'); g.globalAlpha = 1;
          } else creature(g, q.k, q.x + off, q.y, q.side < 0 ? 0 : Math.PI, q.len, { wag: q.wag, danger: true, mouth: Math.abs(q.x - h.x) < 420 ? 1 : 0.3, flex: 1.4 });
        }
        const m = { x: x + Math.cos(h.a) * h.len * 0.47, y: h.y + Math.sin(h.a) * h.len * 0.47 };
        if (!h.gone) {
          const j = h.shudder * 7, top = { x: lerp(m.x, lerp(m.x, up.x, 0.5), 1), y: Math.max(up.y, v.t - 40) };
          const red = mix('#ffffff', '#ff3b30', clamp((h.tight - 0.35) * 1.7, 0, 1)), at = h.y < 620 ? { x: lerp(top.x, up.x, clamp(1 - (h.y - 200) / 420, 0, 1)), y: top.y } : top;
          line(g, at, m, rnd(-j, j) + (mouse.down ? 0 : 20), red, lerp(5, 2.2, clamp(h.hurt, 0, 1)));
          // every hit leaves loose strands hanging off the line
          for (let i = 0; i < Math.round(h.hurt * 8); i++) { const k = 0.25 + i * 0.09, sx = lerp(m.x, at.x, k * 0.6), sy = lerp(m.y, at.y, k * 0.6); path(g, [{ x: sx, y: sy }, { x: sx + (i % 2 ? 11 : -11), y: sy + 11 + Math.sin(t * 9 + i) * 3 }], red, 1.8); }
        }
        if (h.bolt === 'warn' || h.bolt === 'run') { const k = h.bolt === 'warn' ? 0.5 : 1; for (let i = 0; i < 3; i++) { const q = (t * 3 + i / 3) % 1, px = x + h.dir * (h.len * 0.55 + 20 + i * 24 + q * 12); g.globalAlpha = k * (1 - i * 0.22); path(g, [{ x: px - h.dir * 9, y: h.y - 15 }, { x: px + h.dir * 5, y: h.y }, { x: px - h.dir * 9, y: h.y + 15 }], '#ffe27a', 6); g.globalAlpha = 1; } }
        if (!(h.safe > 0 && Math.sin(t * 45) > 0.2)) creature(g, h.k, x + (h.bolt === 'warn' ? rnd(-3, 3) : 0), h.y, h.a, h.len, { wag: h.wag, flex: h.bolt === 'run' ? 1.7 : 1.1, mouth: 0.35, flip: h.face, flash: h.won > 0 ? 0.18 + 0.1 * Math.sin(t * 14) : 0 });
      };

      const chain = (g, e) => {
        // the food chain, filled in as you climb it
        const y = e.t < -120 ? 24 : e.t + 54, gap = 62, x0 = W / 2 - gap * 3.5;
        g.fillStyle = 'rgb(8 26 48 / .34)'; g.beginPath(); g.roundRect(x0 - 38, y - 24, gap * 7 + 76, 48, 24); g.fill();
        for (let k = 0; k < 8; k++) {
          const x = x0 + k * gap, on = k <= bait, here = k === bait;
          if (here) { g.fillStyle = 'rgb(255 255 255 / .24)'; g.beginPath(); g.roundRect(x - 29, y - 19, 58, 38, 19); g.fill(); }
          g.save(); if (!on) g.globalAlpha = 0.5;
          if (k === 0) { g.translate(x, y); g.rotate(1.57); Art.worm(g, 0, -15, here ? t : 0, 0.72); }
          else creature(g, k, x, y + (here ? Math.sin(t * 4) * 2 : 0), 0, [0, 34, 36, 38, 46, 42, 45, 48][k] * (here ? 1 + swap * 0.5 : 1), { wag: here ? t * 9 : 1, danger: !on });
          g.restore();
        }
      };

      const draw = (g) => {
        const e = Lab.edge, v = { l: cam.x + (e.l - W / 2) / cam.z, t: cam.y + (e.t - H / 2) / cam.z, w: e.w / cam.z, h: e.h / cam.z };
        g.save();
        g.translate(W / 2, H / 2); g.scale(cam.z, cam.z); g.translate(-cam.x, -cam.y);
        const over = v.t < 260, up = tip(), load = mode === 'reel' ? 0.4 + haul.tight : mode === 'lure' && biter ? 0.8 : 0.1 + bait * 0.07;
        if (v.t < 20) Art.sky(g, v, skyK, t);
        if (mode === 'finale') { const w = whaleAt(); creature(g, 7, w.x, w.y, -0.04 + Math.sin(t * 1.1) * 0.015, 1180, { wag: t * 1.8, flip: false }); }
        if (over) {
          const lift = mode === 'finale' ? Math.min(0, whaleAt().y - 165) : 0;
          g.save(); g.translate(0, lift);
          const back2 = mode === 'aim' && pull ? launchV().p / PULL_MAX : 0;
          Art.boat(g, { x: BOAT.x, y: boatY(), tilt: Math.sin(t * 1.1) * 0.025 + boatDip * 0.0012 + lean * 0.03, hand: hand(), tip: up, bend: { x: -back2 * 20 - rod.v * 2.2, y: -34 * load - back2 * 52 }, lean, t: crank, look: 1 });
          g.restore();
          if (mode === 'aim' || mode === 'whip') {
            const hang = Math.atan2(up.y - bob.y, up.x - bob.x), L = AIR_LEN[bait] * (1 + swap * 0.25);
            line(g, up, bob, 0, 'rgb(255 255 255 / .9)', 3);
            baitOn(g, bait, bob.x, bob.y, hang, L, { worm: 1.7, flip: true });
          }
        }
        Art.sea(g, v, skyK, t);
        if (v.t + v.h > depthOf(0) + 300) { const k = clamp(bait, 0, 6), deep = depthOf(k) + H - 40; Art.bed(g, v, k, landX, deep, t); }
        if (over && mode !== 'finale' && mode !== 'leap') drawSpots(g);

        if (mode === 'aim' && pull) {
          const q = launchV();
          if (q.p > 45) { // only the first stretch: the drop is yours to judge
            const s = { x: BOAT.hand.x + 150, y: BOAT.hand.y - 135 };
            for (let i = 1; i < 17; i++) { const k = i * 0.075, x = s.x + q.vx * k, y = s.y + q.vy * k + (GRAV * k * k) / 2; if (y < 0) dot(g, x, y, 8 - i * 0.3, `rgb(255 255 255 / ${0.95 - i * 0.05})`); }
          }
        }
        if (mode === 'fly') {
          line(g, up, lure, lerp(70, -10, lure.brake), 'rgb(255 255 255 / .9)', 3);
          const gr = swell(lure.x, t); g.globalAlpha = 0.28; g.fillStyle = '#08243a'; g.beginPath(); g.ellipse(lure.x, gr + 9, 34, 7, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
          baitOn(g, bait, lure.x, lure.y, bait ? lure.a : 0, AIR_LEN[bait], { worm: 1.8, fast: 26, mouth: bait ? 0.4 : 0 });
          if (lure.brake > 0.3) for (let i = 0; i < 3; i++) path(g, [{ x: lure.x + 26 + i * 9, y: lure.y - 24 + i * 15 }, { x: lure.x + 50 + i * 9, y: lure.y - 32 + i * 15 }], 'rgb(255 255 255 / .75)', 4);
        }
        if (mode === 'sink' || mode === 'lure' || (mode === 'lost' && !haul)) {
          const [x, y] = toWorld(hook.x, hook.y);
          drawPool(g);
          if (mode !== 'lost') {
            line(g, { x: lerp(x, landX - 130, 0.4), y: Math.max(v.t - 20, 0) }, { x, y: y - 8 }, 0);
            if (biter) {
              const k = clamp(biter.timer / biter.long, 0, 1);
              g.strokeStyle = '#ffffff'; g.lineWidth = 9; g.beginPath(); g.arc(x, y, 34 + 78 * k, 0, TAU); g.stroke();
              g.strokeStyle = '#ffe27a'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 34, 0, TAU); g.stroke();
            } else {
              const sway = clamp(hook.vx / 900, -0.8, 0.8), a = UP + sway + Math.sin(t * 9) * 0.16;
              baitOn(g, bait, x, y, a, size(bait), { worm: 1.15, fast: 15 + Math.hypot(hook.vx, hook.vy) * 0.01, flip: hook.vx < 0 });
            }
          }
        }
        if (haul && (mode === 'reel' || mode === 'lost')) drawReel(g, v, up);
        if (mode === 'leap') { line(g, up, leap, -20); creature(g, leap.k, leap.x, leap.y, leap.a, lerp(REEL_LEN[leap.k], AIR_LEN[leap.k], leap.n) * (1 + Math.sin(leap.n * Math.PI) * 0.35), { wag: t * 24, flex: 1.6, mouth: 0.5, flip: leap.face }); }
        if (mode === 'finale') for (let i = 1; i < 7; i++) { const q = (end * 0.42 + i / 6) % 1, x = 330 + 300 + (i - 3.5) * 290 * q, y = whaleAt().y - 130 - Math.sin(q * Math.PI) * 560; if (end > 1.3) creature(g, i, x, y, q * 7 + i, 60 + i * 15, { wag: t * 22 }); }
        fx.draw(g);
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
        for (const s of texts) {
          const k = clamp((s.max - s.life) * 7, 0, 1), pop = 1 + Math.sin(k * Math.PI) * 0.22;
          g.save(); g.globalAlpha = clamp(s.life * 2.4, 0, 1) * k; g.translate(s.x, Math.max(s.y, v.t + (150 + s.size * 0.5) / cam.z)); g.scale((pop / cam.z) * 0.8, (pop / cam.z) * 0.8);
          g.font = `800 ${s.size}px "Segoe UI", system-ui, sans-serif`; g.strokeStyle = 'rgb(8 26 48 / .8)'; g.lineWidth = s.size * 0.17; g.strokeText(s.str, 0, 0); g.fillStyle = s.color; g.fillText(s.str, 0, 0); g.restore();
        }
        g.restore();
        if (flash) { g.fillStyle = `rgb(190 30 40 / ${flash * 0.34})`; g.fillRect(e.l, e.t, e.w, e.h); }
        chain(g, e);
      };
      return { update, draw, peek: () => ({ mode, bait, pool, hook, biter, size: (k) => size(k), sizeOf, haul, lure, spots, spot, rod, pull, tip, cam, mt, end, GRAV, jump(k) { bait = best = k; setSpots(); } }) };
    },
  });
})();
