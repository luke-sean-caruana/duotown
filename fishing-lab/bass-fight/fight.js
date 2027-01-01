// Cast, tempt, hook, reel. The fight is acted out wherever the bass is hooked and comes to you as you win.
const sayEl = document.getElementById('say');
const say = (text) => { if (sayEl.textContent !== text) sayEl.textContent = text; };

/** A value that overshoots and settles, so nothing ever stops dead. */
const spring = (v = 0, k = 160, c = 13) => ({ v, d: 0, to: v, k, c, step(dt) { this.d += ((this.to - this.v) * this.k - this.d * this.c) * dt; this.v += this.d * dt; return this.v; }, set(v) { this.v = this.to = v; this.d = 0; } });
const near = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
const flip = (rate, t) => (Math.sin(t * rate * TAU) > 0 ? 1 : -1);

// idle, pull, cast, wait, fight, release, lost
let mode = 'idle', time = 0, clock = 0, scale = 1, slowTo = 1, hitStop = 0, shake = 0, lens = [], landed = 0;
const jolt = (n) => { shake = Math.max(shake, n); };

// ---------- controls ----------
const mouse = { x: W / 2, y: H / 2, down: false }, keys = new Set();
let steerBy = 'mouse';
/** Which way you are leaning on the rod: -1, 0 or 1. Keys win until the mouse moves again. */
function pullDir() {
  const k = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  if (k || steerBy === 'keys') return k;
  const m = (mouse.x / W - 0.5) * 2;
  return Math.abs(m) < 0.12 ? 0 : Math.sign(m);
}

// ---------- the bass in the water ----------
const swimmer = (x, z, size) => ({ home: [x, z], at: [x, -0.34, z], yaw: rnd(TAU), ph: rnd(TAU), size, mesh: null, due: rnd(0.1), pose: Bass.rest() });
// Small ones by the boat, big ones a long throw out.
const pool = [swimmer(-1.2, 4.7, 0.78), swimmer(1.9, 6.1, 0.9), swimmer(-2.4, 7.9, 1), swimmer(2.6, 10.2, 1.12), swimmer(-1.5, 12, 1.25)];
function stepPool(dt) {
  for (const f of pool) {
    const a = time * 0.36 + f.ph, x = f.home[0] + Math.sin(a) * 1.25, z = f.home[1] + Math.cos(a * 1.3) * 0.5, e = 1 - Math.exp(-1.3 * dt);
    const vx = (x - f.at[0]) * e, vz = (z - f.at[2]) * e;
    // The rest keep their heads down while one of them is fighting.
    f.at[0] += vx; f.at[2] += vz; f.at[1] += ((mode === 'fight' ? -1.15 : -0.34) + Math.sin(time + f.ph) * 0.05 - f.at[1]) * e;
    f.yaw += (near(f.yaw, Math.atan2(vx, vz)) - f.yaw) * (1 - Math.exp(-3 * dt));
    f.due -= dt;
    if (f.due < 0) {
      f.due = 1 / 12;
      Object.assign(f.pose, { yaw: f.yaw, wave: 0.38, phase: time * 6.5 + f.ph, roll: Math.sin(time * 0.8 + f.ph) * 0.1, jaw: 0.1, flap: time * 4 });
      f.mesh = Bass.build(f.pose, f.size);
    }
  }
}

// ---------- the one you are after ----------
let hero = null;
const pose = Bass.rest(), at = [0, -2, 6];
const S = { yaw: spring(0, 130, 15), pitch: spring(0, 150, 15), roll: spring(0, 120, 13), bend: spring(0, 420, 17), arch: spring(0, 260, 16), twist: spring(0, 200, 14), jaw: spring(0, 500, 26), gill: spring(0, 400, 22) };
let mesh = Bass.build(pose), heldAt = -1, tailWas = null, lastY = -1, splashWait = 0, hang = 0, waveTo = 0.35, pace = 5;
const hooked = () => V.add(at, mesh.mouth);
function pick(f) {
  pool.splice(pool.indexOf(f), 1);
  hero = f; at.splice(0, 3, ...f.at); lastY = at[1]; tailWas = null; heldAt = -1;
  for (const s of Object.values(S)) s.set(0);
  S.yaw.set(f.yaw); pose.phase = f.pose.phase;
}
function letGo() {
  if (!hero) return;
  hero.at = [...at]; hero.at[1] = Math.min(at[1], -0.4); hero.yaw = S.yaw.v; hero.due = 0; hero.mesh = mesh;
  pool.push(hero); hero = null; hang = 0;
}

// ---------- what it does on the line ----------
// `k` runs 0 to 1 through a move, `t` is seconds into it and D is the way it is heading, -1 or 1.
// `speed` is how fast it crosses your view. Height is in metres, so a move is the same jump at any distance.
const MOVES = {
  strike: { // straight up through the surface, mouth first
    time: 1.15, blend: 0.05, speed: 0.1, tension: 0.7,
    y: (k) => (k < 0.5 ? lerp(-1.5, 0.95, Math.sin(k * Math.PI)) : lerp(0.95, -0.45, ((k - 0.5) * 2) ** 2)),
    go(k, t, D) {
      S.pitch.to = k < 0.55 ? 88 * DEG : lerp(88, -5, (k - 0.55) / 0.45) * DEG; S.yaw.to = Math.PI + D * (0.35 - k * 1.5); S.roll.to = D * k * 1.1;
      S.jaw.to = t < 0.3 ? 1.25 : 0.55; S.gill.to = 1; waveTo = 0.3; S.bend.to = t > 0.3 ? flip(3.4, t) * 1.5 : 0.25; S.arch.to = k > 0.4 ? -0.7 : 0.5;
    },
  },
  run: { // bolting, just under the surface
    time: 1.7, blend: 0.3, speed: 0.36, tension: 1, heave: 1,
    y: (k, t) => -0.14 + Math.sin(t * 12.7) * 0.07,
    go(k, t, D) {
      S.yaw.to = D * lerp(100, 62, k) * DEG + (D < 0 ? TAU : 0); S.pitch.to = Math.sin(t * 9) * 0.14; S.roll.to = D * 0.45 + Math.sin(t * 7) * 0.25;
      S.bend.to = Math.sin(t * 13) * 0.35; S.arch.to = 0.1; S.jaw.to = 0.35; S.gill.to = 0.2; waveTo = 1.05; pace = 27;
    },
  },
  tailwalk: { // up on its tail, shaking its head to throw the hook
    time: 2.3, blend: 0.22, speed: 0.3, tension: 0.8, heave: 0.25,
    y: (k, t) => 0.42 + Math.abs(Math.sin(t * 6.4)) * 0.3,
    go(k, t, D) {
      const f = flip(2.7, t);
      S.pitch.to = (76 + 16 * Math.sin(t * 12)) * DEG; S.yaw.to = Math.PI + f * 0.75 + D * 0.25; S.roll.to = -f * 0.45; S.twist.to = f * 0.55;
      S.bend.to = f * 1.95; S.arch.to = Math.sin(t * 8.5) * 0.8; S.jaw.to = 0.75 + f * 0.35; S.gill.to = 1.15; waveTo = 0.55; pace = 24;
    },
  },
  dive: { // over it goes: tail in the air, straight down
    time: 1.05, blend: 0.16, speed: 0.2, tension: 1,
    y: (k) => (k < 0.3 ? lerp(from, 0.5, k / 0.3) : lerp(0.5, -2, ((k - 0.3) / 0.7) ** 1.3)),
    go(k, t, D) {
      S.pitch.to = lerp(20, -88, clamp(k * 2.4)) * DEG; S.yaw.to = D * 100 * DEG + (D < 0 ? TAU : 0); S.roll.to = D * 0.4; S.twist.to = 0;
      S.bend.to = D * 0.7; S.arch.to = k < 0.45 ? 1.5 : -0.3; S.jaw.to = 0.2; S.gill.to = 0; waveTo = 1; pace = 26;
    },
  },
  leap: { // the big one
    time: 1.55, blend: 0, speed: 0.42, tension: 0.45,
    y: (k) => -1.3 + Math.sin(clamp(k * 1.06) * Math.PI) * 2.7,
    go(k, t, D) {
      S.pitch.to = lerp(82, -70, smooth(k)) * DEG; S.yaw.to = Math.PI + D * lerp(-55, 35, k) * DEG; S.roll.to = D * smooth((k - 0.16) / 0.62) * TAU; S.twist.to = D * Math.sin(k * 9) * 0.8;
      const snap = k < 0.24 ? 0.4 : k < 0.42 ? -2.25 : k < 0.58 ? 2.35 : k < 0.74 ? -2.1 : 0.6;
      S.bend.to = snap * D; S.arch.to = k < 0.3 ? -0.6 : k < 0.5 ? 1.5 : k < 0.72 ? -1.4 : 0.3; S.jaw.to = 1.15; S.gill.to = 1; waveTo = 0.35; pace = 20;
      slowTo = k > 0.34 && k < 0.66 ? 0.42 : 1;
    },
  },
  thrash: { // side on and furious, going nowhere fast
    time: 1.9, blend: 0.25, speed: 0.17, tension: 1, heave: 1,
    y: (k, t) => -0.04 + Math.sin(t * 15) * 0.1,
    go(k, t, D) {
      S.pitch.to = -12 * DEG + Math.sin(t * 8) * 0.3; S.yaw.to = Math.PI - D * 1.35; S.jaw.to = 0.45; S.arch.to = 0.7 * Math.sin(t * 6); S.bend.to = flip(4.4, t) * 1.8; S.roll.to = D * 0.9 * Math.sin(t * 5);
      S.twist.to = Math.sin(t * 11) * 0.7; S.gill.to = 0.5; waveTo = 0.85; pace = 25;
    },
  },
  roll: { // wrapping itself up in the line
    time: 1.35, blend: 0.2, speed: 0.16, tension: 0.9, heave: 0.3,
    y: (k, t) => 0.06 + Math.sin(t * 14) * 0.13,
    go(k, t, D) {
      S.pitch.to = 14 * DEG; S.yaw.to = Math.PI - D * (0.95 + Math.sin(t * 6) * 0.25); S.roll.to = -D * smooth(k) * TAU * 2;
      S.bend.to = Math.sin(t * 15) * 1.3; S.arch.to = Math.cos(t * 12) * 0.8; S.twist.to = -D * 0.9; S.jaw.to = 0.7; S.gill.to = 0.7; waveTo = 0.5; pace = 22;
    },
  },
  lift: { // out of the water and in your face, still kicking
    time: Infinity, blend: 0.35, speed: 0, tension: 0.75,
    y: () => from,
    go(k, t) {
      hang = smooth(t / 0.55);
      const fight = Math.max(Math.exp(-t * 0.55), (Math.sin(t * 1.9) > 0.35 ? 0.72 : 0.14));
      S.pitch.to = 90 * DEG; S.yaw.to = Math.PI + Math.sin(t * 1.35) * (0.35 + 0.75 * Math.exp(-t * 0.4)); S.roll.to = Math.sin(t * 2.3) * 0.16; S.twist.to = Math.sin(t * 7) * fight * 0.5;
      S.bend.to = flip(2.5, t) * 1.75 * fight; S.arch.to = Math.sin(t * 5.1) * 0.75 * fight; S.jaw.to = 0.5 + 0.35 * Math.sin(t * 5); S.gill.to = 0.3 + 0.7 * Math.max(0, Math.sin(t * 5)); waveTo = 0.35 * fight; pace = 14;
    },
  },
};

// ---------- the tug of war ----------
// Baitroo's rules, with gentler numbers so a fight lasts long enough to enjoy.
const NEAR = 3.35, START = 22, GAIN = 3, COOLDOWN = 0.12, DRAIN = { against: 4.5, slack: 11, with: 16 };
const duel = { progress: 0, dir: 1, aside: 0, far: 6, z: 5, move: 'strike', t: 0, tired: 0, wait: 0, grace: 0, tug: 0, tugAt: -9, good: 0, bad: 0, next: [] };
let from = 0;
const strain = () => clamp(MOVES[duel.move].tension + (duel.good > 0 ? 0.08 : pullDir() === -duel.dir ? 0 : -0.12), 0, 1);
function enter(move, dir = duel.dir) {
  from = at[1]; slowTo = 1;
  Object.assign(duel, { move, dir, t: 0 });
  // Whole turns are dropped so the next roll starts from where this one ended up.
  for (const s of [S.roll, S.yaw]) { const n = Math.round((s.v - (s === S.yaw ? Math.PI : 0)) / TAU) * TAU; s.v -= n; s.to -= n; }
  S.twist.to = 0;
  if (move === 'leap') { at[1] = lastY = -1.3; S.pitch.set(80 * DEG); S.yaw.set(Math.PI - dir * 55 * DEG); S.roll.set(0); }
  if (move === 'strike') { S.pitch.set(85 * DEG); S.yaw.set(Math.PI + dir * 0.35); S.roll.set(0); S.bend.set(0); S.jaw.set(1); }
  if (move === 'lift') { landed++; setTimeout(() => sfx.won(), 400); }
}
/** Every move once, in a new order, so no fight repeats itself or leaves one out for long. */
function deal(after) {
  const moves = ['tailwalk', 'dive', 'thrash', 'roll', 'run'];
  for (let i = moves.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [moves[i], moves[j]] = [moves[j], moves[i]]; }
  if (moves[0] === after) moves.push(moves.shift());
  return moves;
}
function nextMove() {
  const { move, dir } = duel;
  if (move === 'strike') return enter('run');
  if (move === 'dive') { duel.grace = 0.35; return enter('leap', -dir); }
  if (!duel.next.length) duel.next = deal(move);
  const m = duel.next.shift();
  // It turns nearly every time, and always when it is running out of view.
  const turns = Math.random() < 0.8 || Math.abs(duel.aside) > 0.3 && Math.sign(duel.aside) === dir;
  if (turns) duel.grace = 0.35;
  enter(m, turns ? -dir : dir);
}
function hookIt(perfect) {
  const z = bait.p[2], start = START + (perfect ? 8 : 0);
  Object.assign(duel, { progress: start, aside: bait.p[0] / z, z, far: (z - start / 100 * NEAR) / (1 - start / 100), tired: 0, wait: 0, grace: 1.1, tug: 0, tugAt: -9, good: 0, bad: 0, next: [] });
  mode = 'fight'; at[1] = -1.5;
  enter('strike', bait.p[0] > 0 ? -1 : 1);
  hitStop = 0.09; jolt(9); eye.zoom.d += 2.4; rod.up.d += 9;
  splash(bait.p[0], z, 0.8); sfx.splash(0.9);
}
function pump() {
  if (duel.move === 'lift' || duel.wait > 0) return;
  duel.wait = COOLDOWN;
  if (pullDir() !== -duel.dir) {
    if (duel.grace > 0) return;
    duel.progress -= 0.6; duel.bad = 0.25; tone(160, 90, 0.1, 0.16, 'sawtooth'); return;
  }
  duel.progress += GAIN * (1 + duel.tired * 0.22); duel.tired = Math.min(1, duel.tired + 0.025);
  duel.aside *= 0.94; duel.good = 0.2;
  rod.up.d += 3.4; rod.crank += 2.2; eye.z.d += 0.25; sfx.click();
  S.bend.d += flip(3, time) * 9;
  const m = MOVES[duel.move];
  if (m.heave && time - duel.tugAt > 0.55) {
    // Every so often a pump drags its head right up out of the water.
    duel.tug = m.heave; duel.tugAt = time;
    if (Math.abs(at[1]) < 0.5) { splash(at[0], at[2], 0.4 * hero.size); sfx.splash(0.4); jolt(3); }
  }
}
function stepFight(dt) {
  const d = duel, m = MOVES[d.move], D = d.dir, k = clamp(d.t / m.time);
  d.t += dt;
  for (const key of ['wait', 'grace', 'good', 'bad']) d[key] = Math.max(0, d[key] - dt);
  d.tug = Math.max(0, d.tug - dt / 0.42);
  m.go(k, d.t, D);
  if (d.move === 'lift') { if (d.t > 0.9) say(`Largemouth bass, ${(hero.size ** 3 * 2.6).toFixed(1)} kg! Click to let it go.`); return liftAt(); }

  const pull = pullDir(), rate = d.grace > 0 ? (d.move === 'strike' ? 0 : 5) : pull === -D ? DRAIN.against * (1 - d.tired * 0.35) : pull === D ? DRAIN.with : DRAIN.slack;
  d.progress -= rate * dt;
  // It can only drag you so far to one side before the rod turns it.
  d.aside = clamp(d.aside + D * m.speed * (pull === -D ? 0.8 : 1.15) * dt * clamp(1.15 - Math.sign(d.aside) * D * Math.abs(d.aside) * 2.3, 0, 1), -0.5, 0.5);
  d.z += (lerp(d.far, NEAR, clamp(d.progress / 100)) - d.z) * (1 - Math.exp(-5 * dt));
  const h = Math.sin(d.tug * Math.PI) ** 0.7 * (m.heave ?? 0);
  if (h > 0.01) {
    S.pitch.to = lerp(S.pitch.to, 52 * DEG, h); S.yaw.to = lerp(S.yaw.to, Math.PI - D * 0.45, h * 0.8); S.jaw.to = lerp(S.jaw.to, 1.1, h); S.arch.to = lerp(S.arch.to, -0.9, h); S.gill.to = Math.max(S.gill.to, h);
  }
  const e = m.blend ? smooth(d.t / m.blend) : 1;
  at[0] = d.aside * d.z; at[2] = d.z; at[1] = lerp(from, m.y(k, d.t) * (d.move === 'dive' ? 1 : lerp(1, hero.size, 0.6)), e) + h * 0.3;

  if (d.move === 'run' && Math.random() < dt * 40) { ring(at[0], at[2], 0.55, 0.7, 0.7); spray([at[0], 0.02, at[2]], [-D * 1.2, 1.9, 0], 0.7, 2, 2.4); }
  if (pull !== -D && d.grace <= 0 && Math.random() < dt * 34) sfx.drag();
  if (d.progress >= 100) { d.progress = 100; enter('lift'); }
  else if (d.progress <= 0) lose();
  else if (d.t >= m.time) nextMove();
}
/** Hanging by the lip, swinging like a weight on a string. */
function liftAt() {
  const t = duel.t, side = Math.sign(duel.aside) || 1;
  const hook = [Math.sin(t * 2.1) * 0.34 * Math.exp(-t * 0.25) + side * 0.22 - pose.bend * 0.04, 1.88 + Math.sin(t * 9) * 0.05 * Math.exp(-t * 0.6) + Math.abs(pose.bend) * 0.03, 3.05];
  const p = V.sub(hook, mesh.mouth), start = [duel.aside * duel.z, from, duel.z];
  for (let i = 0; i < 3; i++) at[i] = lerp(start[i], p[i], hang);
}
function lose() {
  mode = 'lost'; clock = 0; slowTo = 1; say('It threw the hook.');
  tone(700, 90, 0.28, 0.2, 'sawtooth'); jolt(5); rod.up.d += 14; bait.out = false; bait.p = [...hooked()]; bait.v = [0, 4, -6];
  from = at[1];
}

// ---------- rod ----------
const REST = { grip: [0.15, -0.37, 0.8], up: 36 * DEG, az: -4 * DEG };
const rod = { grip: [...REST.grip], up: spring(REST.up, 210, 15), az: spring(REST.az, 150, 14), sag: [spring(0, 300, 15), spring(0, 300, 15), spring(0, 300, 15)], crank: 0, side: spring(1, 70, 11), hand: 1, pts: [], ghosts: [], tip: [0, 2, 2], butt: [0, 0, 1] };
const LONG = 2.25;
const aimOf = (up, az) => [Math.sin(az) * Math.cos(up), Math.sin(up), Math.cos(az) * Math.cos(up)];

// Over the shoulder and out. [time, rod angle, grip, camera yaw, pitch, roll, forward]; 180 is pointing straight back.
const CAST = [
  [0, 36, [0.15, -0.37, 0.8], 0, 0, 0, 0],
  [0.16, 20, [0.13, -0.42, 0.88], -0.02, -0.03, 0, 0.05],
  [0.62, 138, [0.25, -0.02, 0.56], 0.15, 0.1, -0.06, -0.16],
  [0.84, 160, [0.27, 0.05, 0.5], 0.18, 0.13, -0.08, -0.22],
  [0.94, 148, [0.26, 0.05, 0.54], 0.14, 0.11, -0.06, -0.12],
  [1.13, 34, [0.1, -0.13, 0.94], -0.05, -0.07, 0.04, 0.3],
  [1.27, -7, [0.07, -0.33, 1], -0.05, -0.09, 0.03, 0.34],
  [1.55, 14, [0.11, -0.38, 0.9], -0.02, -0.02, 0, 0.12],
  [2.0, 30, [0.15, -0.37, 0.8], 0, 0, 0, 0],
];
const WOUND = 0.84, RELEASE = 1.07;
function castAt(t) {
  let i = 0;
  while (i < CAST.length - 2 && t > CAST[i + 1][0]) i++;
  const a = CAST[i], b = CAST[i + 1], q = clamp((t - a[0]) / (b[0] - a[0]));
  // The throw gathers speed all the way through instead of easing off.
  const k = i === 4 ? q ** 1.7 : i === 5 ? 1 - (1 - q) ** 2 : smooth(q);
  return { up: lerp(a[1], b[1], k) * DEG, grip: V.lerp(a[2], b[2], k), yaw: lerp(a[3], b[3], k), pitch: lerp(a[4], b[4], k), roll: lerp(a[5], b[5], k), z: lerp(a[6], b[6], k) };
}
let cast = null, wasUp = REST.up;
const eye = { yaw: spring(0, 60, 13), pitch: spring(0, 60, 13), roll: spring(0, 90, 13), z: spring(0, 90, 15), zoom: spring(0, 120, 13) };
let focus = 1;

function stepRod(dt) {
  let pull = [0, 0, 0];
  if (mode === 'pull' || mode === 'cast') {
    cast = castAt(clock);
    const jitter = mode === 'pull' && aim.power > 0.85 ? Math.sin(time * 70) * 0.014 : 0;
    rod.up.set(cast.up + jitter); rod.grip = [...cast.grip]; rod.az.to = lerp(REST.az, 7 * DEG, clamp(clock / 0.6) * (clock < 1 ? 1 : 0));
    rod.az.step(dt);
    // The blank lags behind the hands, loading up and then springing through.
    const speed = (cast.up - wasUp) / Math.max(dt, 1e-3), dir = [0, Math.cos(cast.up), -Math.sin(cast.up)];
    pull = dir.map((v) => v * clamp(-speed * 0.045, -0.95, 0.95));
  } else if (mode === 'fight' || mode === 'release' || mode === 'wait') {
    const fighting = mode === 'fight', lifted = duel.move === 'lift' && mode !== 'wait', target = worldToHand(mode === 'wait' ? bait.p : at), lean = clamp(target[0] / target[2], -0.7, 0.7);
    const power = fighting ? strain() : mode === 'wait' ? biteAt.pull : 0;
    // The rod goes the way you lean on it. Left alone, it keeps clear of the fish.
    const push = fighting && !lifted ? pullDir() : 0;
    if (push) rod.hand = push; else if (Math.abs(lean) > 0.14) rod.hand = -Math.sign(lean);
    rod.side.to = rod.hand * (push ? 1.15 : 0.9); rod.side.step(dt);
    rod.up.to = (lifted ? 66 : mode === 'wait' ? 42 : duel.move === 'dive' ? 30 : duel.good > 0 ? 70 : 55) * DEG;
    rod.az.to = rod.side.v * 0.3 - lean * 0.35;
    const heave = rod.up.v / DEG - 50;
    const g = [0.04 + rod.side.v * 0.2, -0.34 + heave * 0.0035 + Math.sin(time * 33) * 0.006 * power, 0.78 - heave * 0.003];
    rod.grip = V.lerp(rod.grip, g, 1 - Math.exp(-10 * dt));
    rod.up.step(dt); rod.az.step(dt);
    const end = worldToHand(fighting ? hooked() : bait.p), line = V.norm(V.sub(end, rod.pts.at(-1) ?? [0, 0, 2]));
    pull = line.map((v) => v * (fighting || power ? 0.34 + 0.52 * power + Math.sin(time * 41) * 0.035 * power : 0.06));
    if (fighting) rod.crank += dt * (lifted ? 2 : pullDir() === -duel.dir ? 3 : -30);
  } else {
    rod.up.to = REST.up + Math.sin(time * 1.5) * 0.02; rod.az.to = REST.az;
    rod.grip = V.lerp(rod.grip, [REST.grip[0], REST.grip[1] + Math.sin(time * 1.5) * 0.008, REST.grip[2]], 1 - Math.exp(-7 * dt));
    rod.up.step(dt); rod.az.step(dt);
  }
  wasUp = rod.up.v;
  const D = aimOf(rod.up.v, rod.az.v), s = rod.sag.map((q, i) => { q.to = pull[i]; return q.step(dt); }), bent = Math.hypot(...s);
  const curve = (a) => V.add(V.add(rod.grip, D, a * LONG * (1 - 0.2 * bent * Math.max(0, a))), s, Math.max(0, a) ** 2.3 * LONG * 0.6);
  rod.pts = Array.from({ length: 41 }, (_, i) => curve(-0.13 + i / 40 * 1.13));
  rod.butt = curve(-0.13);
  rod.tip = handToWorld(rod.pts[40]);
  rod.ghosts.unshift(rod.pts); rod.ghosts.length = Math.min(rod.ghosts.length, 9);
}

/** A limb or rod drawn as overlapping discs that grow as they near your eye. */
function tube(pts, radius, colors, outline = true) {
  const show = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (a[2] < 0.16 && b[2] < 0.16) continue;
    const A = a[2] > 0.16 ? flatHand(a) : null, B = b[2] > 0.16 ? flatHand(b) : null, n = A && B ? clamp(Math.ceil(Math.hypot(A[0] - B[0], A[1] - B[1]) / 1.5), 1, 60) : 24;
    for (let j = 0; j < n; j++) { const c = V.lerp(a, b, j / n); if (c[2] > 0.16) { const p = flatHand(c); show.push([p[0], p[1], Math.min(70 * K, radius((i + j / n) / (pts.length - 1)) * HAND_F / c[2])]); } }
  }
  if (outline) for (const [x, y, r] of show) disc(x, y, r + 1.1, INK);
  for (const [x, y, r] of show) disc(x, y, r, colors[1]);
  for (const [x, y, r] of show) if (r > 1) disc(x + r * 0.32, y + r * 0.3, r * 0.62, colors[0]);
  for (const [x, y, r] of show) if (r > 0.9) disc(x - r * 0.34, y - r * 0.34, r * 0.4, colors[2]);
}
const CANE = ['#8a5526', '#c98f40', '#f4d68a'].map(rgb), CORK = ['#a87442', '#d9a868', '#f2d3a0'].map(rgb), COAT = ['#b9791a', '#f0b42c', '#ffe080'].map(rgb), SKIN = ['#b8714f', '#e0a078', '#f8cfae'].map(rgb), STEEL = ['#4d5f78', '#8a9cb4', '#dfe9f2'].map(rgb), WRAP = rgb('#a5362f');
function fist(p, r) {
  if (p[2] < 0.2) return;
  const q = flatHand(p), k = r * HAND_F / p[2];
  disc(q[0], q[1], k + 1.2, INK); disc(q[0], q[1], k, SKIN[1]); disc(q[0] + k * 0.25, q[1] + k * 0.3, k * 0.66, SKIN[0]); disc(q[0] - k * 0.2, q[1] - k * 0.22, k * 0.66, SKIN[1]);
  for (let i = 0; i < 4; i++) { const x = q[0] - k * 0.72 + i * k * 0.44, y = q[1] - k * 0.42 + Math.abs(i - 1.5) * k * 0.12; disc(x, y, k * 0.3, INK); disc(x, y, k * 0.3 - 1, SKIN[2]); }
}
function drawRod() {
  const quick = Math.abs(rod.ghosts.length > 2 ? rod.ghosts[0][40][1] - rod.ghosts[2][40][1] : 0) + Math.abs(rod.ghosts.length > 2 ? rod.ghosts[0][30][2] - rod.ghosts[2][30][2] : 0);
  if (quick > 0.25) {
    // The swing is faster than a frame, so sweep a pale fan through it.
    for (let g = 0; g < rod.ghosts.length - 1; g++) for (let j = 0; j < 5; j++) for (let i = 14; i <= 40; i++) {
      const c = V.lerp(rod.ghosts[g][i], rod.ghosts[g + 1][i], j / 5);
      if (c[2] > 0.2) { const p = flatHand(c); disc(p[0], p[1], clamp(1.6 * K / c[2], 0.8, 6), FOAM, 0.26 - g * 0.028); }
    }
  }
  const back = rod.up.v > 95 * DEG;
  // Both hands on the butt for the throw, then the left goes back to the reel.
  const both = mode === 'cast' || mode === 'pull' ? smooth(clock / 0.28) * (1 - smooth((clock - 1.3) / 0.35)) : 0;
  const seat = V.add(rod.pts[9], [0.02, -0.055, 0.01]), knob = V.add(seat, [Math.cos(rod.crank) * 0.075, Math.sin(rod.crank) * 0.075, 0]);
  const left = V.lerp(knob, rod.butt, both);
  tube([left, V.lerp(left, [-0.3, -0.62, 0.42], 0.5), [-0.3, -0.62, 0.42]], (u) => 0.046 + u * 0.02, COAT);
  tube(rod.pts.slice(0, 8), () => 0.017, CORK);
  tube(rod.pts.slice(7), (u) => 0.0125 * (1 - u) ** 0.8 + 0.0032, CANE);
  for (const i of [9, 14, 20, 26, 32, 37, 40]) if (rod.pts[i][2] > 0.2) { const p = flatHand(rod.pts[i]), r = Math.max(1, 0.011 * HAND_F / rod.pts[i][2] * (1 - i / 55)); disc(p[0], p[1], r, WRAP); disc(p[0], p[1] + r + 1, Math.max(0.8, r * 0.5), STEEL[2]); }
  if (seat[2] > 0.25) {
    const p = flatHand(seat), r = 0.042 * HAND_F / seat[2], k = flatHand(knob);
    disc(p[0], p[1], r + 1.2, INK); disc(p[0], p[1], r, STEEL[1]); disc(p[0], p[1], r * 0.66, STEEL[0]); disc(p[0] - r * 0.2, p[1] - r * 0.2, r * 0.3, STEEL[2]);
    for (let i = -1; i < 2; i++) stroke(p[0] + i, p[1], k[0] + i, k[1], INK);
  }
  fist(left, 0.043);
  const elbow = back ? [0.5, -0.42, 0.34] : [0.42, -0.62, 0.42];
  tube([rod.grip, V.lerp(rod.grip, elbow, 0.5), elbow], (u) => 0.047 + u * 0.022, COAT);
  fist(rod.grip, 0.049);
}
function drawBait(p) {
  const q = project(p);
  if (q[2] < 0.3) return;
  const k = clamp(0.085 * cam.f / q[2], 2, 15 * K), a = mode === 'cast' && bait.out ? time * 24 : Math.sin(time * 3) * 0.3, c = Math.cos(a), s = Math.sin(a);
  for (const [d, r, col] of [[0, 1, INK], [0, 0.72, WHITE], [-0.55, 0.66, rgb('#ec3747')]]) disc(q[0] + d * k * c, q[1] + d * k * s, k * r, col);
}
function drawLine() {
  const end = mode === 'fight' ? hooked() : bait.p, flying = mode === 'cast' && bait.out;
  const k = flying ? clamp(bait.k) : 1, loose = mode === 'fight' ? 1 - strain() : flying ? 0.7 : bait.out ? 1 : 0;
  let last = null;
  const hum = mode === 'fight' ? Math.sin(time * 90) * 0.012 : 0;
  for (let i = 0; i <= 44; i++) {
    const u = i / 44, p = V.lerp(rod.tip, end, u), belly = 4 * u * (1 - u);
    p[1] -= belly * loose * 0.45 - belly * hum;
    if (flying) { const loop = (1 - k) * belly * 0.55; p[0] += Math.sin(u * 17 - time * 30) * loop * 0.7; p[1] += Math.cos(u * 17 - time * 30) * loop + belly * 0.35; }
    if (p[1] < 0 && !flying && u < 0.97) { if (last && end[1] < -0.1) break; p[1] = Math.max(p[1], 0); }
    const c = toCam(p);
    if (c[2] < 0.2) { last = null; continue; }
    const q = flat(c);
    if (last) { stroke(last[0], last[1] + 1, q[0], q[1] + 1, INK, 0.5); stroke(last[0], last[1], q[0], q[1], WHITE); }
    last = q;
  }
}

// ---------- casting ----------
const CLOSE = 3.9, LONGEST = 13, FULL_PULL = 1.1, TAP = 0.18;
const aim = { held: 0, power: 0, spot: [0, 0, 6], tap: null };
const bait = { p: [0, 1, 2], v: [0, 0, 0], from: [0, 0, 0], to: [0, 0, 6], k: 0, out: false, bob: spring(0, 130, 7), drift: 0 };
/** Where a point on the screen meets the sea, when you are standing still. */
function seaAt(x, y) {
  const down = (y - H / 2) / HAND_F, tilt = 12.3 * DEG, drop = Math.sin(tilt) + down * Math.cos(tilt), ahead = Math.cos(tilt) - down * Math.sin(tilt);
  const z = clamp(drop > 0.02 ? 1.5 * ahead / drop : LONGEST, CLOSE, LONGEST);
  return [(x - W / 2) / HAND_F * z, 0, z];
}
const snout = (f) => [f.at[0] + Math.sin(f.yaw) * 0.75 * f.size, f.at[2] + Math.cos(f.yaw) * 0.75 * f.size];
/** What the bait would land on: 2 for right on the nose, 1 for close by. */
function reading([x, , z]) {
  let best = 0;
  for (const f of pool) {
    const s = snout(f);
    if (Math.hypot(s[0] - x, s[1] - z) < 0.55 + z * 0.025) return 2;
    if (Math.hypot(f.at[0] - x, f.at[2] - z) < 1.5) best = 1;
  }
  return best;
}
function press() {
  wake();
  if (mode === 'idle') { mode = 'pull'; clock = 0; aim.held = 0; aim.power = 0; aim.tap = steerBy === 'mouse' ? [mouse.x, mouse.y] : null; sfx.creak(); say('Let go to cast'); }
  else if (mode === 'cast' && bait.out && bait.k < 0.9) { bait.to = [bait.p[0], 0, Math.max(CLOSE, bait.p[2])]; bait.from = [...bait.p]; bait.k = 0; bait.time = 0.3; bait.high = 0; noise(0.1, 2400, 900, 0.2); }
  else if (mode === 'wait') strike();
  else if (mode === 'fight') { if (duel.move !== 'lift') pump(); else if (duel.t > 0.9) { mode = 'release'; clock = 0; from = at[1]; release0 = [...at]; hang = 0; say(''); } }
}
function unpress() {
  if (mode !== 'pull') return;
  if (aim.held < TAP && aim.tap) aim.spot = seaAt(...aim.tap);
  mode = 'cast'; bait.out = false; say('');
}
function stepPull(dt) {
  aim.held += dt;
  // Past a full pull it eases back, so an overshoot can be corrected.
  const swing = aim.held / FULL_PULL % 2;
  aim.power = swing <= 1 ? swing : 2 - swing;
  clock = WOUND * aim.power ** 0.75;
  const k = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  if (k) { steerBy = 'keys'; mouse.x = clamp(mouse.x + k * W * 0.5 * dt, W * 0.05, W * 0.95); }
  const z = lerp(CLOSE, LONGEST, aim.power ** 1.15);
  aim.spot = [clamp((mouse.x - W / 2) / HAND_F, -0.72, 0.72) * z, 0, z];
}
function stepCast(dt) {
  const before = clock;
  // However short the pull, the rod still goes right back before it comes forward.
  clock += dt * (clock < WOUND ? 3.4 : 1);
  if (before < 0.95 && clock >= 0.95) sfx.whoosh();
  if (!bait.out && clock >= RELEASE) {
    bait.out = true; bait.from = [...rod.tip]; bait.to = [...aim.spot]; bait.k = 0; eye.zoom.d += 1.4;
    bait.time = 0.44 + aim.spot[2] * 0.045; bait.high = 0.2 + aim.spot[2] * 0.05;
  }
  if (bait.out) {
    bait.k = Math.min(1, bait.k + dt / bait.time);
    const k = bait.k;
    bait.p = V.lerp(bait.from, bait.to, 1 - (1 - k) ** 1.35); bait.p[1] = lerp(bait.from[1], 0, k ** 1.5) + Math.sin(k * Math.PI) * bait.high;
    if (k >= 1) land();
  }
}
function land() {
  const hit = reading(bait.to);
  mode = 'wait'; clock = 0; splash(bait.to[0], bait.to[2], 0.35); sfx.splash(0.3);
  Object.assign(biteAt, { stage: 'quiet', t: 0, pull: 0, keen: hit, nibbles: hit === 2 ? 0 : Math.floor(rnd(0, 2.6)) });
  say(hit === 2 ? 'Right on the nose!' : 'Wait for a hard bite');
}
function packUp() { if (mode !== 'wait') return; letGo(); mode = 'idle'; bait.out = false; say(''); }

// ---------- tempting a bite ----------
const biteAt = { stage: 'quiet', t: 0, keen: 0, nibbles: 0, pull: 0, window: 0.75 };
const stage = (name) => { biteAt.stage = name; biteAt.t = 0; };
function strike() {
  const b = biteAt;
  if (b.stage === 'bite') { hookIt(b.t < 0.32); say(b.t < 0.32 ? 'Perfect hook!' : 'Fish on!'); return; }
  // Too soon. Far off it only stirs the water; up close it gives the game away.
  bait.bob.d += 5; ring(bait.p[0], bait.p[2], 0.4, 0.6); sfx.slap(); rod.up.d += 4;
  if (['look', 'nibble', 'wind'].includes(b.stage)) { stage('spooked'); splash(at[0], at[2], 0.3); say('Too soon. That was only a nibble.'); }
}
function stepWait(dt) {
  const b = biteAt;
  b.t += dt;
  const k = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  bait.drift += (k * 0.9 - bait.drift) * (1 - Math.exp(-5 * dt));
  bait.to[0] = clamp(bait.to[0] + bait.drift * dt, -0.6 * bait.to[2], 0.6 * bait.to[2]);
  if (Math.abs(bait.drift) > 0.2 && Math.random() < dt * 9) ring(bait.to[0], bait.to[2], 0.3, 0.5, 0.5);
  bait.p = [bait.to[0], 0.03 + Math.sin(time * 4) * 0.02 + bait.bob.step(dt) * 0.12, bait.to[2]];
  b.pull = b.stage === 'bite' ? 0.75 : Math.max(0, b.pull - dt * 4);
  if (b.stage === 'quiet') {
    if (b.t < (b.keen === 2 ? 0.1 : b.keen ? 0.5 : 1)) return;
    const d = (f) => Math.hypot(f.at[0] - bait.p[0], f.at[2] - bait.p[2]);
    pick(pool.reduce((a, f) => (d(f) < d(a) ? f : a))); stage('come');
  }
  const dx = bait.p[0] - at[0], dz = bait.p[2] - at[2], gap = Math.hypot(dx, dz), face = Math.atan2(dx, dz);
  const swim = (speed, deep) => { const e = Math.min(1, speed * dt / Math.max(gap, 0.01)); at[0] += dx * e; at[2] += dz * e; at[1] += (deep - at[1]) * (1 - Math.exp(-4 * dt)); };
  S.jaw.to = 0.1; S.gill.to = 0.2; S.bend.to = 0; S.arch.to = 0; S.roll.to = 0; S.twist.to = 0; S.pitch.to = 0.1;
  if (b.stage !== 'spooked') S.yaw.to = near(S.yaw.v, face);
  if (b.stage === 'come') {
    waveTo = 0.7; pace = 15;
    swim(b.keen === 2 ? 3.6 : 1.7 + gap * 0.5, -0.4);
    if (gap < 1.15) { stage('look'); b.look = b.keen === 2 ? 0.05 : rnd(0.5, 1.3); }
  } else if (b.stage === 'look') {
    waveTo = 0.35; pace = 8; S.pitch.to = 0.25; S.bend.to = Math.sin(time * 2.5) * 0.4;
    if (gap > 1.3) swim(1.4, -0.35);
    // A bait on the move is harder to resist.
    if (b.t > b.look * (Math.abs(bait.drift) > 0.3 ? 0.5 : 1)) stage(b.nibbles > 0 ? 'nibble' : 'wind');
  } else if (b.stage === 'nibble') {
    waveTo = 0.5; pace = 12; swim(gap > 0.85 ? 2 : 0, -0.22); S.jaw.to = 0.4;
    if (b.t > 0.34 && !b.tapped) { b.tapped = true; bait.bob.d -= 7; b.pull = 0.25; ring(bait.p[0], bait.p[2], 0.45, 0.6); tone(520, 420, 0.06, 0.16); }
    if (b.t > 0.75) { b.tapped = false; b.nibbles--; stage(b.nibbles > 0 ? 'nibble' : 'look'); b.look = rnd(0.25, 0.7); }
  } else if (b.stage === 'wind') {
    waveTo = 0.9; pace = 20; swim(1.5, -1.15); S.pitch.to = 60 * DEG * smooth(b.t / 0.4); S.jaw.to = 0.6;
    if (b.t > 0.48) { stage('bite'); say('Click!'); splash(bait.p[0], bait.p[2], 0.5); sfx.splash(0.55); jolt(4); tone(300, 900, 0.14, 0.3, 'square'); }
  } else if (b.stage === 'bite') {
    at[0] = bait.p[0] + Math.sin(time * 30) * 0.05; at[2] = bait.p[2]; at[1] = -0.85; S.pitch.to = 70 * DEG; S.jaw.to = 0.3; S.bend.to = flip(5, time) * 1.4; bait.p[1] = -0.12;
    if (Math.random() < dt * 30) spray([at[0], 0.02, at[2]], [0, 1.6, 0], 0.8, 2, 2.2);
    if (b.t > b.window) { say('Too slow. It spat it out.'); stage('spooked'); }
  } else if (b.stage === 'spooked') {
    S.yaw.to = near(S.yaw.v, face + Math.PI); waveTo = 1.1; pace = 24;
    at[0] -= dx / Math.max(gap, 0.2) * 2.6 * dt; at[2] = Math.max(CLOSE, at[2] - dz / Math.max(gap, 0.2) * 2.6 * dt); at[1] += (-0.6 - at[1]) * 4 * dt;
    if (b.t > 0.9) { letGo(); Object.assign(b, { keen: 0, nibbles: Math.floor(rnd(0, 2.6)), tapped: false }); stage('quiet'); say('Wait for a hard bite'); }
  }
}
let release0 = [0, 0, 0];
function stepRelease(dt) {
  clock += dt;
  const k = clock / 0.95, side = Math.sign(duel.aside) || 1;
  at[0] = lerp(release0[0], side * 1.1, k); at[2] = lerp(release0[2], 5.4, k); at[1] = release0[1] + 2.2 * k - 4.2 * k * k;
  S.pitch.to = lerp(90, -60, clamp(k * 1.3)) * DEG; S.yaw.to = Math.PI - side * 120 * DEG * k; S.roll.to = side * 2.2 * k; S.bend.to = flip(3, clock) * 1.7; S.jaw.to = 0.2; S.arch.to = 0.8;
  if (k > 1.1) { letGo(); mode = 'idle'; bait.out = false; }
}
function stepLost(dt) {
  clock += dt;
  at[0] += duel.dir * 2.2 * dt; at[2] += 1.2 * dt; at[1] = Math.min(at[1], from) - clock * 2.4 * dt; waveTo = 1.1; pace = 28;
  S.pitch.to = -0.5; S.yaw.to = near(S.yaw.v, duel.dir * 70 * DEG); S.roll.to = 0; S.bend.to = 0; S.arch.to = 0.3; S.jaw.to = 0.2; S.twist.to = 0;
  if (clock > 1.5) { letGo(); mode = 'idle'; }
}

// ---------- every frame ----------
function stepHero(dt) {
  for (const [name, s] of Object.entries(S)) pose[name] = s.step(dt);
  pose.jaw = Math.max(0, pose.jaw); pose.gill = clamp(pose.gill, 0, 1.4);
  pose.wave += (waveTo - pose.wave) * (1 - Math.exp(-8 * dt));
  pose.phase += pace * dt; pose.flap += pace * 0.7 * dt; pose.fins = mode === 'wait' ? 0.6 : 1;
  const wild = mode === 'fight' || mode === 'release';

  // Drawn at 24 frames a second, like hand animation, while it travels smoothly.
  const frame = Math.floor(time * 24);
  if (frame !== heldAt) {
    const gap = clamp((frame - heldAt) / 24, 1 / 24, 0.2);
    heldAt = frame;
    mesh = Bass.build(pose, hero.size);
    const tail = V.add(at, mesh.tail), tv = tailWas ? V.sub(tail, tailWas).map((v) => clamp(v / gap, -7, 7)) : [0, 0, 0];
    tailWas = tail;
    if (wild) {
      const fast = V.len(tv);
      for (const p of [tail, V.add(at, mesh.head), at]) {
        if (Math.abs(p[1]) < 0.3 && fast > 1.6) { spray([p[0], 0.04, p[2]], [tv[0] * 0.3, 1.2 + fast * 0.42, tv[2] * 0.2], 0.9, Math.min(7, Math.round(fast * 0.9)), 3); if (Math.random() < 0.35) ring(p[0], p[2], 0.8, 0.7); }
        else if (p[1] > 0.3 && Math.random() < 0.75) spray(p, V.add([0, 0, 0], tv, 0.35), 0.5, 1 + Math.round(fast * 0.35), 1.9);
      }
      if (fast > 4.5 && Math.abs(tail[1]) < 0.35 && Math.random() < 0.3) sfx.slap();
    }
  }
  // Anything that breaks the surface pays for it in water.
  splashWait -= dt;
  const vy = (at[1] - lastY) / Math.max(dt, 1e-4);
  if (wild && lastY * at[1] < 0 && Math.abs(vy) > 1.4 && splashWait < 0) {
    const p = clamp(Math.abs(vy) / 4.5, 0.45, 1.45), close = clamp(1.5 - at[2] / 12, 0.45, 1);
    splash(at[0], at[2], p * lerp(1, hero.size, 0.5)); sfx.splash(p * 0.75 * close); jolt(p * 7 * close); splashWait = 0.16;
    if (at[2] < 4.1 && p > 0.7) for (let i = 0; i < 9; i++) lens.push({ x: rnd(W), y: rnd(H * 0.8), r: rnd(2, 7) * K, life: rnd(0.5, 1.1), v: rnd(10, 50) * K });
  }
  lastY = at[1];
}
/** How far to zoom in so that a fish this far away still fills its share of the view. */
const zoomFor = (z) => clamp((z / 4.3) ** 0.78, 1, 2.4);
function stepCamera(dt) {
  const c = mode === 'pull' || mode === 'cast' ? castAt(clock) : null, busy = mode === 'fight' && !hang, watching = busy || mode === 'wait' || mode === 'lost';
  const look = mode === 'fight' || mode === 'lost' ? at : bait.p, side = Math.atan2(look[0], look[2]);
  const want = watching ? zoomFor(mode === 'fight' ? duel.z / hero.size ** 0.7 : look[2]) : c && bait.out ? lerp(1, zoomFor(bait.to[2]), bait.k * 0.5) : 1;
  focus += (want - focus) * (1 - Math.exp(-(busy ? 5 : 3.2) * dt));
  eye.yaw.to = c ? c.yaw + (bait.out ? side * 0.35 : 0) : watching ? side * (1 - 0.5 / focus) : mode === 'fight' ? side * 0.12 : 0;
  eye.pitch.to = c ? c.pitch : busy ? clamp(at[1], -0.4, 1.3) * 0.42 / duel.z : 0;
  eye.roll.to = c ? c.roll : busy ? -rod.az.v * 0.07 : 0;
  eye.z.to = c ? c.z : busy ? 0.2 : 0;
  eye.zoom.to = busy ? (duel.move === 'leap' ? 0.14 : 0.05) : 0;
  if (c) for (const s of [eye.yaw, eye.pitch, eye.roll, eye.z]) { s.k = 240; s.c = 24; } else for (const s of [eye.yaw, eye.pitch, eye.roll, eye.z]) { s.k = 50; s.c = 11; }
  for (const s of Object.values(eye)) s.step(dt);
  shake *= Math.exp(-7 * dt);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
  cam.sx = Math.round(Math.sin(time * 83) * shake * K * calm); cam.sy = Math.round(Math.cos(time * 71) * shake * K * calm);
  cam.f = HAND_F * focus * (1 + eye.zoom.v * calm);
  // The horizon stays put as the view closes in.
  cam.yaw = eye.yaw.v; cam.pitch = -Math.atan(Math.tan(12.3 * DEG) * HAND_F / cam.f) + eye.pitch.v; cam.roll = eye.roll.v * calm; cam.at = [0, 1.5 + Math.sin(time * 1.1) * 0.02, eye.z.v];
  aimCamera();
}
function step(real) {
  if (hitStop > 0) { hitStop -= real; return; }
  scale += (slowTo - scale) * (1 - Math.exp(-14 * real));
  const dt = real * scale;
  time += dt;
  if (mode === 'idle') say(landed ? 'Hold for distance, let go to cast' : 'Hold to pull back, let go to cast. Longer goes further.');
  else if (mode === 'pull') stepPull(dt);
  else if (mode === 'cast') stepCast(dt);
  else if (mode === 'wait') stepWait(dt);
  else if (mode === 'fight') { stepFight(dt); if (mode === 'fight' && duel.move !== 'strike' && duel.move !== 'lift') say(duel.progress < 50 && landed < 2 ? 'Lean away from it with A and D or the mouse. Click to reel.' : ''); }
  else if (mode === 'release') stepRelease(dt);
  else if (mode === 'lost') stepLost(dt);
  stepPool(dt);
  if (hero) stepHero(dt);
  if (!bait.out) {
    const want = V.add(rod.tip, [0, -0.5, 0]);
    for (let i = 0; i < 3; i++) { bait.v[i] += ((want[i] - bait.p[i]) * 90 - bait.v[i] * 5) * dt; bait.p[i] += bait.v[i] * dt; }
    const d = V.sub(bait.p, rod.tip), l = V.len(d);
    if (l > 0.65 && mode !== 'lost') bait.p = V.add(rod.tip, d, 0.65 / l);
  }
  stepCamera(dt);
  stepRod(dt);
  stepWater(dt);
  for (const l of lens) { l.life -= dt; l.y += l.v * dt; }
  lens = lens.filter((l) => l.life > 0);
}

// ---------- picture ----------
const GOLDEN = rgb('#ffcf3a'), GREEN = rgb('#86dc39'), RED = rgb('#ec3747');
function seaRing(x, z, r, c, a = 1, n = 30, spin = 0) {
  for (let i = 0; i < n; i++) { const q = i / n * TAU + spin, p = project([x + Math.cos(q) * r, 0, z + Math.sin(q) * r]); if (p[2] > 0.3 && i % 3) { px(p[0], p[1] + 1, INK, a * 0.6); px(p[0], p[1], c, a); } }
}
function drawAim() {
  if (mode !== 'pull' || aim.held < TAP) return;
  const [x, , z] = aim.spot, c = [WHITE, GOLDEN, GREEN][reading(aim.spot)];
  for (let i = 1; i < 12; i++) { const k = i / 12, p = project([x * k, Math.sin(k * Math.PI) * (0.3 + z * 0.08), lerp(2.2, z, k)]); if (i % 2) { px(p[0], p[1] + 1, INK, 0.6); px(p[0], p[1], c); } }
  seaRing(x, z, 0.35 + z * 0.045, c, 1, 42, time);
  const p = project([x, 0, z]); px(p[0], p[1], c); px(p[0] - 1, p[1], c); px(p[0] + 1, p[1], c);
}
function drawBite() {
  if (mode !== 'wait' || biteAt.stage !== 'bite') return;
  const q = project([bait.to[0], 0, bait.to[2]]), r = lerp(30, 7, clamp(biteAt.t / biteAt.window)) * K * 2, c = biteAt.t < 0.32 ? GREEN : GOLDEN;
  for (let i = 0; i < 60; i++) { const a = i / 60 * TAU; px(q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r * 0.55, c); px(q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r * 0.55 + 1, INK, 0.6); }
  const y = q[1] - 26 - Math.abs(Math.sin(time * 16)) * 3;
  for (let j = -1; j < 11; j++) for (let i = -1; i < 4; i++) px(q[0] - 1 + i, y + j, INK);
  for (let j = 0; j < 10; j++) if (j !== 6 && j !== 7) for (let i = 0; i < 3; i++) px(q[0] - 1 + i, y + j, c);
}
function drawDuel() {
  if (mode !== 'fight' || duel.move === 'strike' || duel.move === 'lift') return;
  // Chevrons point the way to lean.
  const p = project([at[0], 0.3, at[2]]), way = -duel.dir, right = pullDir() === way, late = duel.t > MOVES[duel.move].time - 0.3;
  const c = right ? GREEN : late && flip(8, time) > 0 ? WHITE : duel.grace > 0 ? WHITE : RED, long = Bass.LEN * hero.size * cam.f / at[2] * 0.5;
  const x0 = clamp(p[0] + way * (long + 9), 14, W - 14), y0 = clamp(p[1], 22, H - 26);
  for (let n = 0; n < 3; n++) { const o = (n * 6 + (time * 14) % 6) * way; for (let j = -4; j <= 4; j++) for (let w = 0; w < 2; w++) { const x = x0 + o - way * Math.abs(j) + w; px(x, y0 + j + 1, INK, 0.8); px(x, y0 + j, c); } }
  // The line: empty and it is gone, full and it is yours.
  const w = Math.round(W * 0.36), x = Math.round((W - w) / 2), y = 6, full = Math.round(w * clamp(duel.progress / 100));
  for (let j = -1; j < 6; j++) for (let i = -1; i <= w; i++) px(x + i, y + j, INK);
  const fill = duel.bad > 0 ? RED : duel.progress < 18 ? (flip(4, time) > 0 ? RED : GOLDEN) : duel.progress > 75 ? GREEN : GOLDEN;
  for (let j = 0; j < 5; j++) for (let i = 0; i < w; i++) px(x + i, y + j, i < full ? (j === 0 ? WHITE : fill) : SEA[7]);
}
function draw() {
  drawWorld(time);
  drawRings();
  const fish = pool.filter((f) => f.mesh).map((f) => [f.at, f.mesh]);
  if (hero) fish.push([at, mesh]);
  fish.sort((a, b) => b[0][2] - a[0][2]);
  const split = hero ? at[2] : 5;
  for (const f of fish) if (f[0] !== at) Bass.draw(f[1], f[0], time);
  drawDrops(false, split);
  if (hero) {
    if (at[1] > 0.3) {
      // Its shadow on the water, tighter the higher it gets.
      const q = project([at[0], 0, at[2]]), r = cam.f / q[2] * hero.size * lerp(0.62, 0.42, clamp(at[1]));
      for (let y = -r * 0.24; y <= r * 0.24; y++) { const w = r * Math.sqrt(1 - (y / (r * 0.24 + 0.01)) ** 2); for (let x = -w; x < w; x++) px(q[0] + x, q[1] + y, DEEP, 0.55); }
    }
    Bass.draw(mesh, at, time);
  }
  if (mode !== 'release' && mode !== 'lost') drawLine();
  if (mode !== 'fight' && mode !== 'release') drawBait(bait.p);
  if (mode === 'fight' && hooked()[1] > 0) { const q = project(hooked()); disc(q[0], q[1], 1.6 + K, INK); disc(q[0], q[1], 0.6 + K, RED); }
  drawDrops(true, split);
  drawRod();
  drawAim(); drawBite(); drawDuel();
  for (const l of lens) { disc(l.x, l.y, l.r, MIST, 0.3); disc(l.x - l.r * 0.3, l.y - l.r * 0.3, l.r * 0.35, WHITE, 0.7); }
  present();
}

// ---------- input ----------
const track = (e) => { const r = view.getBoundingClientRect(); mouse.x = clamp((e.clientX - r.left) / r.width) * W; mouse.y = clamp((e.clientY - r.top) / r.height) * H; steerBy = 'mouse'; };
addEventListener('pointermove', track);
view.addEventListener('pointerdown', (e) => { if (e.button) return; track(e); press(); });
addEventListener('pointerup', unpress);
addEventListener('pointercancel', unpress);
view.addEventListener('contextmenu', (e) => { e.preventDefault(); packUp(); });
addEventListener('keydown', (e) => {
  if (['Space', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) steerBy = 'keys';
  if (e.code === 'Space') { press(); aim.tap = null; }
  if (e.code === 'KeyR') packUp();
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space') unpress(); });
addEventListener('blur', () => { keys.clear(); unpress(); });
const toggle = (id, fn) => document.getElementById(id).addEventListener('click', (e) => { const on = e.target.getAttribute('aria-pressed') !== 'true'; e.target.setAttribute('aria-pressed', on); e.target.blur(); fn(on); });
let half = 1;
toggle('slow', (on) => { half = on ? 0.3 : 1; });
toggle('mute', (on) => { muted = on; if (out) out.gain.value = on ? 0 : 0.45; });
document.getElementById('again').addEventListener('click', (e) => { e.target.blur(); packUp(); });

aimCamera();
step(1 / 120); // there is nothing to draw until everything has been placed once
let last = performance.now();
function loop(now) {
  let dt = clamp((now - last) / 1000, 0, 0.05) * half;
  last = now;
  for (; dt > 1e-6; dt -= 1 / 120) step(Math.min(dt, 1 / 120));
  draw();
  requestAnimationFrame(loop);
}
// ?still leaves the clock to whoever is checking frames.
if (!location.search.includes('still')) requestAnimationFrame(loop);
