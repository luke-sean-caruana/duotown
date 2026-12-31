import { BIOME_THEMES } from '../expansion/biomeThemes';
import type { LocationId } from '../expansion/types';
import type { VfxBurstEvent } from '../systems/types';
import { rarityColors } from './palette';

const density: Record<LocationId, number> = {
  freshwater_creek: 32, coral_atoll: 38, misty_bayou: 30,
  midnight_trench: 45, gilded_wharf: 36, storm_shoals: 92,
};

// Stable phases keep the field continuous across redraws and resizes.
const seeds = Array.from({ length: 180 }, () => ({
  u: Math.random(), v: Math.random(), speed: 0.65 + Math.random() * 0.7,
  phase: Math.random() * Math.PI * 2,
}));
const wrap = (x: number, span: number) => x - Math.floor(x / span) * span;

export function drawWeather(
  ctx: CanvasRenderingContext2D, location: LocationId, boss: boolean, seconds: number,
) {
  const { width: w, height: h } = ctx.canvas;
  const theme = BIOME_THEMES[location];
  const count = Math.min(seeds.length, Math.ceil(density[location] *
    Math.min(1.5, w * h / (420 * 236)) * (boss ? 1.18 : 1)));

  if (location === 'storm_shoals') {
    const flash = (seconds % 13) - 8;
    if (flash > 0 && flash < 0.45) {
      ctx.globalAlpha = 0.085 * Math.sin(Math.PI * flash / 0.45);
      ctx.fillStyle = theme.waveHighlight;
      ctx.fillRect(0, 0, w, h);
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
        ctx.fillStyle = i % 5 ? '#fff2a2' : theme.accent;
        ctx.fillRect(drift, fall, i % 5 ? 1 : 3, 1);
        if (!(i % 5)) ctx.fillRect(drift + 1, fall + Math.sign(wave), 2, 1);
        break;
      }
      case 'coral_atoll': {
        if (i % 3 === 0) {
          ctx.fillStyle = theme.skyBottom;
          ctx.fillRect(drift, y, 2, 1);
          break;
        }
        const x = Math.floor(u * w + wave * 2);
        const sea = Math.floor((0.28 + v * 0.7) * h);
        ctx.globalAlpha = light ** 3;
        ctx.fillStyle = theme.waterTop;
        ctx.fillRect(x - 3, sea, 7, 1);
        ctx.fillStyle = theme.waveHighlight;
        ctx.fillRect(x - 1, sea, 3, 1);
        if (light > 0.85) ctx.fillRect(x, sea - 2, 1, 5);
        break;
      }
      case 'misty_bayou': {
        if (i % 4 === 0) {
          const x = Math.floor(wrap(u * (w + 54) + t * 5, w + 54)) - 54;
          const low = Math.floor(h * (0.6 + v * 0.35) + wave * 2);
          ctx.fillStyle = theme.waveHighlight;
          ctx.globalAlpha = 0.045 + light * 0.05;
          ctx.fillRect(x, low, 52, 2);
          ctx.fillRect(x + 12, low - 2, 29, 2);
          ctx.fillRect(x + 25, low + 2, 17, 1);
          break;
        }
        const x = Math.round(drift + wave * 4);
        ctx.fillStyle = theme.lanternGlow;
        ctx.globalAlpha = light * 0.16;
        ctx.fillRect(x - 2, y - 2, 5, 5);
        ctx.globalAlpha = light;
        ctx.fillRect(x - 1, y - 1, 3, 3);
        ctx.fillStyle = '#fff7ae';
        ctx.fillRect(x, y, 1, 1);
        break;
      }
      case 'midnight_trench': {
        const x = Math.floor(u * w + wave * 5);
        ctx.fillStyle = i % 3 ? theme.waveHighlight : theme.vortexC;
        if (i % 4 === 0) {
          ctx.globalAlpha = 0.16 * light;
          ctx.fillRect(x - 1, rise - 1, 4, 4);
          ctx.globalAlpha = 0.5 + light * 0.5;
          ctx.fillRect(x, rise, 2, 2);
        } else ctx.fillRect(x, rise, 1, 1);
        break;
      }
      case 'gilded_wharf': {
        if (i % 3) {
          ctx.fillStyle = i % 2 ? theme.accent : theme.lanternGlow;
          ctx.fillRect(drift, rise, 1, 2);
        } else {
          const arc = wrap(t + phase, 1);
          ctx.globalAlpha = Math.sin(arc * Math.PI) * 0.75;
          ctx.fillStyle = '#d9faff';
          ctx.fillRect(Math.floor(u * w + arc * 11),
            Math.floor(h * (0.4 + v * 0.6) - 36 * arc * (1 - arc)), 2, 1);
        }
        break;
      }
      case 'storm_shoals': {
        const x = Math.floor(wrap(u * w - t * 66, w));
        const top = Math.floor(wrap(v * (h + 10) + t * 198, h + 10)) - 10;
        ctx.fillStyle = i % 3 ? '#a4ceff' : theme.waveHighlight;
        ctx.globalAlpha = 0.25 + 0.3 * u;
        for (let j = 0; j < (speed > 1 ? 3 : 2); j++)
          ctx.fillRect(x - j, top + j * 3, 1, 3);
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
    const t = reduced ? 0 : p.age;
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
