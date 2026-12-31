import { BIOME_THEMES } from '../expansion/biomeThemes';
import type { LocationId } from '../expansion/types';
import type { VfxBurstEvent } from '../systems/types';
import { rarityColors } from './palette';

const density: Record<LocationId, number> = {
  freshwater_creek: 32, coral_atoll: 38, misty_bayou: 30,
  midnight_trench: 45, gilded_wharf: 36, storm_shoals: 92,
};

// Stable phases keep the field continuous across redraws and resizes.
const seeds = Array.from({ length: 260 }, () => ({
  u: Math.random(), v: Math.random(), speed: 0.65 + Math.random() * 0.7,
  phase: Math.random() * Math.PI * 2,
}));
const wrap = (x: number, span: number) => x - Math.floor(x / span) * span;

export function drawWeather(
  ctx: CanvasRenderingContext2D,
  location: LocationId,
  boss: boolean,
  seconds: number,
  reduced = false,
) {
  const { width: w, height: h } = ctx.canvas;
  const theme = BIOME_THEMES[location];
  const count = Math.min(seeds.length, Math.ceil(density[location] *
    Math.min(2.2, w / 420) * (boss ? 1.18 : 1) * (reduced ? 0.45 : 1)));

  if (location === 'storm_shoals' && !reduced) {
    const flash = (seconds % 13) - 8;
    if (flash > 0 && flash < 0.45) {
      const glow = 0.11 * Math.sin(Math.PI * flash / 0.45);
      ctx.fillStyle = theme.waveHighlight;
      const band = Math.ceil(h * 0.28 / 12);
      for (let j = 0; j < 12; j++) {
        ctx.globalAlpha = glow * (1 - j / 12) ** 2;
        ctx.fillRect(0, j * band, w, band);
      }
    }
  }

  for (let i = 0; i < count; i++) {
    const { u, v, speed, phase } = seeds[i];
    const t = seconds * speed * (boss ? 1.16 : 1);
    const wave = Math.sin(t * 1.6 + phase);
    const light = 0.5 + 0.5 * Math.sin(t * 2.8 + phase);
    const drift = Math.floor(wrap(u * w + t * 9, w));
    const rise = Math.floor(wrap(v * h - t * 12, h));
    const y = Math.floor(v * h + wave * 3);
    ctx.globalAlpha = 0.35 + light * 0.55;

    if (boss && i % 12 === 0) {
      const edge = Math.floor(3 + u * w * 0.055 + wave * 2);
      ctx.fillStyle = i % 24 ? '#ff465c' : '#ffcf52';
      ctx.fillRect(i % 36 ? edge : w - edge, rise, 1, 3);
      continue;
    }
    switch (location) {
      case 'freshwater_creek': {
        const fall = Math.floor(wrap(v * h + t * 4 + wave * 3, h));
        if (i % 5) {
          ctx.fillStyle = '#fff2a2';
          ctx.fillRect(drift, fall, 1, 1);
          if (light > 0.75) {
            ctx.globalAlpha = (light - 0.75) * 0.45;
            ctx.fillRect(drift - 1, fall - 1, 3, 3);
          }
        } else {
          const tilt = Math.round(wave);
          const x = drift + Math.round(wave * 5);
          const span = Math.round(2 * Math.cos(t * 1.3 + phase));
          ctx.fillStyle = theme.accent;
          ctx.fillRect(x - span, fall - tilt, 2, 1);
          ctx.fillRect(x, fall, 2, 1);
          ctx.fillStyle = '#d5ef83';
          ctx.fillRect(x + span, fall + tilt, 1, 1);
        }
        break;
      }
      case 'coral_atoll': {
        const sea = Math.floor((0.28 + v * 0.7) * h);
        if (i % 3 === 0) {
          const spray = wrap(t * 0.85 + phase, 1);
          const x = Math.floor(u * w + spray * 7);
          const top = sea - Math.round(32 * spray * (1 - spray));
          ctx.fillStyle = theme.waveHighlight;
          ctx.globalAlpha = 0.85 * Math.sin(Math.PI * spray);
          ctx.fillRect(x, top, 1, 1);
          if (spray < 0.4) ctx.fillRect(x - 2, top + 3, 1, 1);
          break;
        }
        const x = Math.floor(u * w + wave * 4);
        const span = 4 + Math.round(3 * light);
        ctx.globalAlpha = 0.36 * light ** 2;
        ctx.fillStyle = '#56ffeb';
        ctx.fillRect(x - span, sea, 2 * span, 1);
        ctx.fillRect(x + span, sea - 1, 4, 1);
        ctx.fillRect(x - span - 3, sea + 1, 3, 1);
        ctx.globalAlpha = light ** 4;
        ctx.fillStyle = theme.waveHighlight;
        ctx.fillRect(x - 1, sea, 3, 1);
        if (light > 0.95) ctx.fillRect(x, sea - 1, 1, 3);
        break;
      }
      case 'misty_bayou': {
        if (i % 4 === 0) {
          const x = Math.floor(wrap(u * (w + 54) + t * 3, w + 54)) - 54;
          const low = Math.floor(h * (0.6 + v * 0.35) + wave * 2);
          ctx.fillStyle = theme.waveHighlight;
          ctx.globalAlpha = 0.035 + light * 0.045;
          for (let j = 0; j < 9; j++) {
            const lift = Math.round(2 * Math.sin(t * 0.5 + j * 0.6 + phase));
            ctx.fillRect(x + j * 6, low + lift, 6, 1 + Math.min(j, 8 - j));
          }
          break;
        }
        const x = Math.round(drift + wave * 4);
        ctx.fillStyle = theme.lanternGlow;
        ctx.globalAlpha = light * 0.12;
        ctx.fillRect(x - 3, y - 1, 7, 3);
        ctx.fillRect(x - 1, y - 3, 3, 7);
        ctx.globalAlpha = light * 0.46;
        ctx.fillRect(x - 1, y - 1, 3, 3);
        ctx.globalAlpha = light;
        ctx.fillStyle = '#fff7ae';
        ctx.fillRect(x, y, 1, 1);
        break;
      }
      case 'midnight_trench': {
        const x = Math.floor(u * w + wave * 5);
        ctx.fillStyle = i % 3 ? theme.waveHighlight : '#be9bff';
        if (i % 4 === 0) {
          ctx.globalAlpha = 0.14 * light;
          ctx.fillRect(x - 2, rise - 1, 5, 3);
          for (let j = 1; j <= 5; j++) {
            ctx.globalAlpha = (6 - j) * 0.026 * light;
            const curl = Math.round(2 * Math.sin(t + phase + j * 0.7));
            ctx.fillRect(x + curl, rise + j * 2, 2, 2);
          }
          ctx.globalAlpha = 0.3 + light * 0.55;
          ctx.fillRect(x, rise, 2, 2);
        } else {
          ctx.fillRect(x, rise, 1, 1);
          if (light > 0.93) {
            ctx.globalAlpha = 0.28;
            ctx.fillRect(x - 1, rise, 3, 1);
            ctx.fillRect(x, rise - 1, 1, 3);
          }
        }
        break;
      }
      case 'gilded_wharf': {
        if (i % 3) {
          ctx.fillStyle = i % 2 ? theme.accent : theme.lanternGlow;
          const x = drift + Math.round(wave * 4);
          ctx.fillRect(x, rise, 1, 2);
          ctx.globalAlpha = light * 0.18;
          ctx.fillRect(x - 1, rise + 2, 1, 2);
        } else {
          const arc = wrap(t + phase, 1);
          ctx.globalAlpha = Math.sin(arc * Math.PI) * 0.75;
          ctx.fillStyle = '#ffe4a1';
          const x = Math.floor(u * w + arc * 11);
          const top = Math.floor(h * (0.4 + v * 0.6) - 36 * arc * (1 - arc));
          ctx.fillRect(x - 1, top, 3, 1);
          if (arc > 0.4 && arc < 0.6) ctx.fillRect(x, top - 1, 1, 3);
        }
        break;
      }
      case 'storm_shoals': {
        // Each streak ends at its own waterline, then expands into a ripple.
        const water = Math.floor(h * (0.3 + v * 0.68));
        const cycle = water / 198 + 0.22;
        const age = wrap(t + phase, cycle);
        const distance = water - age * 198;
        const x = Math.floor(wrap(u * w + Math.max(0, distance) / 3, w));
        if (distance > 0) {
          ctx.fillStyle = i % 3 ? '#c5d9f2' : theme.waveHighlight;
          ctx.globalAlpha = 0.25 + 0.3 * light;
          const tip = Math.floor(age * 198);
          for (let j = 0; j < (speed > 1 ? 3 : 2); j++)
            ctx.fillRect(x + j, tip - j * 3 - 2, 1, 3);
        } else {
          const progress = (age - water / 198) / 0.22;
          const radius = 1 + Math.floor(progress * 4);
          ctx.globalAlpha = 0.46 * (1 - progress);
          ctx.fillStyle = theme.waveHighlight;
          ctx.fillRect(x - radius, water, 1, 1);
          ctx.fillRect(x + radius, water, 1, 1);
          ctx.fillRect(x - radius + 1, water - 1, 2 * radius - 1, 1);
          ctx.fillRect(x - radius + 1, water + 1, 2 * radius - 1, 1);
        }
        break;
      }
    }
  }
  ctx.globalAlpha = 1;
}

const styles = {
  score: ['#75dfff', 10, ''], mult: ['#ff6868', 12, 'MULT'],
  xmult: ['#c698ff', 16, '×MULT'], coin: ['#ffcc40', 9, ''],
  pearl: ['#f6dfff', 9, ''], confetti: ['#ffbd49', 32, ''],
  splash: ['#74eaff', 18, ''], snap: ['#ff584f', 14, 'SNAP!'],
} as const;

interface Particle {
  kind: VfxBurstEvent['kind'];
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  color: string;
  life: number;
  age: number;
  label?: string;
}

export function spawnBurstParticles(event: VfxBurstEvent, w: number, h: number): Particle[] {
  const { kind, rarity } = event;
  const [base, count, fallback] = styles[kind];
  const color = event.color ?? (kind === 'confetti' && rarity ? rarityColors[rarity] : base);
  const x = Math.round((event.x ?? 0.5) * w);
  const y = Math.round((event.y ?? 0.5) * h);
  const particles: Particle[] = [];
  const fountain = ['splash', 'coin', 'pearl', 'confetti'].includes(kind);
  for (let i = 0; i < count; i++) {
    const angle = fountain ? Math.PI * (1.1 + Math.random() * 0.8) : Math.PI * 2 * i / count;
    const speed = (30 + Math.random() * 65) * (kind === 'confetti' ? 1.5 : 1);
    particles.push({
      kind, x, y, age: 0, color: i % 4 ? color : '#fffde7',
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      gravity: fountain ? 190 : 75,
      life: (kind === 'confetti' ? 0.9 : 0.35) + Math.random() * 0.35,
    });
  }
  const label = event.label ?? fallback;
  if (label) particles.push({ kind, x, y, age: 0, color, label, vx: 0, vy: -24, gravity: 0, life: 1.05 });
  return particles;
}

export function drawBursts(ctx: CanvasRenderingContext2D, particles: Particle[], dt: number, reduced: boolean) {
  let live = 0;
  for (const p of particles) {
    p.age += dt;
    if (p.age >= p.life || (reduced && !p.label)) continue;
    particles[live++] = p;
    const t = reduced && p.label ? p.age * 0.5 : p.age;
    const x = Math.round(p.x + p.vx * t);
    const y = Math.round(p.y + p.vy * t + p.gravity * t * t / 2);
    ctx.globalAlpha = Math.min(1, (p.life - p.age) * 5);
    ctx.fillStyle = p.color;
    if (p.label) {
      const { width, height } = ctx.canvas;
      ctx.font = 'bold 12px Silkscreen, monospace';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#101528';
      const half = Math.min(width / 2, Math.ceil(ctx.measureText(p.label).width / 2) + 3);
      const left = Math.max(half, Math.min(width - half, x));
      const baseline = Math.max(13, Math.min(height - 4, y - 6));
      ctx.strokeText(p.label, left, baseline, width - 6);
      ctx.fillText(p.label, left, baseline, width - 6);
    } else if (p.kind === 'coin' || p.kind === 'pearl') {
      const radius = p.kind === 'coin' && Math.sin(t * 20) < 0 ? 0 : 1;
      ctx.fillRect(x - radius, y - 1, radius * 2 + 1, 3);
      ctx.fillRect(x, y - 2, 1, 5);
      ctx.fillStyle = '#fffce4';
      ctx.fillRect(x, y - 1, 1, 1);
    } else if (p.kind === 'confetti') {
      ctx.fillRect(x, y, Math.sin(t * 17 + p.vx) > 0 ? 3 : 1, 3);
    } else if (p.kind === 'snap') {
      for (let i = 0; i < 4; i++)
        ctx.fillRect(x + Math.round(p.vx * i / 70), y + Math.round(p.vy * i / 70), 1, 1);
    } else {
      ctx.fillRect(x, y, 2, p.kind === 'splash' ? 3 : 2);
    }
  }
  particles.length = live;
  ctx.globalAlpha = 1;
}
