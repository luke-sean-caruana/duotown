// The fish tugs a rhythm down the line. Tug the same one back.
(() => {
  const { W, H, TAU, clamp, lerp, damp, rnd, pick, sfx, fx, dot, path, fish, mouse, mix } = Lab;
  const SLOTS = 8, LATE = 0.14, SCALE = [0, 3, 5, 7, 10, 12, 15];
  // x marks a tug on each half beat
  const EASY = ['x...x...', 'x...x.x.', 'x.x.x...', 'x.x...x.'];
  const MID = ['x.xxx...', 'x.x.xxx.', 'xxx.x...', 'x..x..x.', 'x.x..xx.'];
  const HARD = ['x..xx.x.', 'xx.xx.x.', '.xx.xx.x', 'x.xx.xx.', 'xxx.xxx.', '..xx.xxx'];
  const COLORS = ['#ffcf56', '#ff7f6b', '#8ee08e', '#d69cff', '#7fd6ff'];

  Lab.add({
    name: 'Pluck', tile: '#8c2f39', bg: '#241a33',
    hint: 'Watch and listen while the fish tugs. Then click the same rhythm back.',
    create() {
      let level = 0, half = 0.31, phase = 'rest', clock = -half * 4, slot = -1, notes = [], near = 0, show = 0, col, len, good = 0, slip = 0, wave = [], t = 0, rod = 0, tug = 0, winT = 0, lastBeat = -99;

      const fresh = () => { col = COLORS[level % COLORS.length]; len = 110 + Math.min(level, 5) * 22; near = 0; show = 0; half = Math.max(0.235, 0.31 - level * 0.014); };
      const compose = () => {
        const book = near < 0.3 && level < 2 ? EASY : near < 0.65 || level < 1 ? (level > 2 ? HARD : MID) : level < 1 ? MID : HARD;
        let n = Math.floor(rnd(1, 4));
        notes = [...pick(book)].flatMap((c, i) => { if (c !== 'x') return []; n = clamp(n + pick([-2, -1, 1, 1, 2]), 0, SCALE.length - 1); return [{ i, pitch: 220 * 2 ** (SCALE[n] / 12), heard: false, state: 'due' }]; });
      };
      fresh();
      compose();

      const pluck = (at, pitch, size) => { wave.push({ at, age: 0, size, f: 20 + pitch / 18 }); };
      const note = (pitch, mine) => { sfx.tone(pitch * (mine ? 2 : 1), 0.38, { type: 'triangle', vol: 0.34 }); sfx.tone(pitch * (mine ? 4 : 2), 0.12, { vol: 0.1 }); };
      const miss = () => { slip++; near = Math.max(0, near - 0.035); sfx.tone(95, 0.16, { type: 'sawtooth', vol: 0.16, to: 70 }); fx.shake(4); };

      const update = (dt) => {
        t += dt;
        clock += dt;
        rod = damp(rod, 0, 9, dt); tug = damp(tug, 0, 9, dt);
        show = damp(show, near, 7, dt);
        for (const w of wave) w.age += dt;
        wave = wave.filter((w) => w.age < 0.7);

        // soft pulse underneath, so the beat is never in doubt
        const beat = Math.floor((clock + half * 64) / (half * 2));
        if (beat !== lastBeat) { lastBeat = beat; sfx.tone(beat % 4 ? 82 : 110, 0.11, { vol: 0.34, to: 45 }); if (phase === 'play') sfx.noise(0.03, { freq: 6000, vol: 0.1, type: 'highpass' }); }

        if (phase === 'win') {
          winT += dt;
          if (winT > half * 8) { level++; fresh(); compose(); phase = 'rest'; clock = -half * 4; lastBeat = -99; }
          return;
        }
        if (phase === 'rest' && clock >= 0) phase = 'call';

        if (phase === 'call') {
          for (const n of notes) if (!n.heard && clock >= n.i * half) { n.heard = true; note(n.pitch, false); pluck(0.95, n.pitch, 1); tug = 1; }
          if (clock >= SLOTS * half - LATE) { phase = 'play'; good = slip = 0; clock -= SLOTS * half; lastBeat = Math.floor((clock + half * 64) / (half * 2)); }
        }
        if (phase === 'play') {
          if (mouse.pressed) {
            rod = 1;
            const hit = notes.filter((n) => n.state === 'due' && Math.abs(clock - n.i * half) < LATE).sort((a, b) => Math.abs(clock - a.i * half) - Math.abs(clock - b.i * half))[0];
            if (hit) {
              hit.state = 'hit'; good++;
              near += 0.24 / notes.length;
              const tight = Math.abs(clock - hit.i * half) < 0.06;
              note(hit.pitch, true); pluck(0.05, hit.pitch, tight ? 1.5 : 1);
              const p = at(slotAt(hit.i));
              fx.burst(p.x, p.y, tight ? 18 : 8, tight ? '#ffffff' : col, tight ? 340 : 200); fx.ring(p.x, p.y, tight ? 80 : 46, tight ? '#ffffff' : col, 0.4);
            } else { miss(); pluck(0.05, 90, 0.5); }
          }
          for (const n of notes) if (n.state === 'due' && clock > n.i * half + LATE) { n.state = 'lost'; miss(); }
          if (clock >= SLOTS * half - LATE) {
            if (good === notes.length && !slip) { near += 0.06; sfx.tone(880, 0.3, { vol: 0.14, to: 1320 }); }
            clock -= SLOTS * half; lastBeat = Math.floor((clock + half * 64) / (half * 2));
            if (near >= 0.99) { phase = 'win'; winT = 0; sfx.win(); sfx.splash(1.3); fx.stop(0.1); fx.shake(16); const p = at(1); fx.burst(p.x, p.y, 60, col, 620, { g: 600 }); fx.ring(p.x, p.y, 220); }
            else { compose(); phase = 'call'; }
          }
        }
      };

      const slotAt = (i) => 0.1 + (i / SLOTS) * 0.86;
      const ends = () => ({ a: { x: 250, y: 250 - rod * 34 }, b: { x: lerp(1120, 640, show) + tug * 46, y: lerp(470, 430, show) + tug * 14 } });
      const at = (k) => {
        const { a, b } = ends();
        let off = 0;
        for (const w of wave) off += Math.sin(w.age * w.f * 4) * Math.exp(-w.age * 6) * w.size * 34 * Math.sin(k * Math.PI) * Math.exp(-((k - w.at) ** 2) / (0.02 + w.age * 2));
        return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) + off };
      };

      const draw = (g) => {
        const e = Lab.edge, mine = phase === 'play', glow = Math.exp(-(((clock % (half * 2)) + half * 2) % (half * 2)) * 6);
        g.fillStyle = mine ? '#3a2340' : '#241a33'; g.fillRect(e.l, e.t, e.w, e.h);
        dot(g, 930, 150, 62 + glow * 5, '#f7e3b5');
        g.fillStyle = mine ? '#54315a' : '#33305a'; g.fillRect(e.l, 400, e.w, e.h);
        g.fillStyle = 'rgb(247 227 181 / .32)';
        for (let i = 0; i < 9; i++) { const w = 130 - i * 9 + Math.sin(t * 2 + i) * 14; g.fillRect(930 - w / 2, 414 + i * 26, w, 5); }
        const { b } = ends();
        for (let i = 0; i < 3; i++) { g.strokeStyle = `rgb(255 255 255 / ${0.16 + glow * 0.12})`; g.lineWidth = 2; g.beginPath(); g.ellipse(b.x, b.y + 8, 60 + i * 38 + glow * 12, 13 + i * 8, 0, 0, TAU); g.stroke(); }

        // angler on a rock
        g.fillStyle = '#120d1c'; g.beginPath(); g.ellipse(90, 600, 200, 130, 0, 0, TAU); g.fill();
        path(g, [{ x: 104, y: 482 }, { x: 110, y: 424 }], '#4b3a5e', 30); path(g, [{ x: 110, y: 420 }, { x: 106 - rod * 8, y: 372 }], '#d9483b', 38);
        dot(g, 110 - rod * 12, 334, 21, '#f2d6a2'); g.fillStyle = '#e0a93f'; g.fillRect(82 - rod * 12, 317, 58, 8); g.fillRect(94 - rod * 12, 299, 33, 20);
        const { a } = ends();
        g.strokeStyle = '#c79a5b'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(122, 398); g.quadraticCurveTo(180, 290 - rod * 20, a.x, a.y); g.stroke();

        // the line is the whole interface
        if (phase !== 'win') {
          const pts = [];
          for (let i = 0; i <= 90; i++) pts.push(at(i / 90));
          path(g, pts, '#ffffff', 3);
          for (let i = 0; i < SLOTS; i += 2) { const p = at(slotAt(i)); dot(g, p.x, p.y, 5, 'rgb(255 255 255 / .55)'); }
          for (const n of notes) {
            const p = at(slotAt(n.i));
            if (!n.heard) continue;
            if (n.state === 'due') { dot(g, p.x, p.y, 19, '#241a33'); dot(g, p.x, p.y, 15, col); }
            else if (n.state === 'lost') { g.globalAlpha = 0.5; dot(g, p.x, p.y + 10, 9, '#7a6c86'); g.globalAlpha = 1; }
          }
          if (phase === 'call' || mine) {
            const p = at(clamp(slotAt(clock / half), 0, 1));
            g.strokeStyle = mine ? '#ffffff' : mix(col, '#ffffff', 0.3); g.lineWidth = 5; g.beginPath(); g.arc(p.x, p.y, 25, 0, TAU); g.stroke();
          }
          fish(g, b.x + len * 0.28, b.y + 26 - tug * 30, Math.PI + 0.25 - tug * 0.5, len, mine ? mix(col, '#241a33', 0.35) : col, { wag: t * 7 + tug * 9, fat: 1.15, mouth: 0.25 + tug * 0.4 });
          g.globalAlpha = 0.72; g.fillStyle = mine ? '#54315a' : '#33305a'; g.fillRect(b.x - len, b.y + 36, len * 2.4, len * 0.45); g.globalAlpha = 1;
        } else {
          const k = clamp(winT / 0.9, 0, 1);
          fish(g, lerp(b.x, 150, k), lerp(b.y, 440, k) - Math.sin(k * Math.PI) * 300, Math.PI + k * 7, len, col, { wag: t * 30, fat: 1.15 });
        }
        fx.draw(g);
      };
      return { update, draw, peek: () => ({ phase, clock, notes, half, near, level }) };
    },
  });
})();
