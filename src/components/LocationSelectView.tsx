import { useEffect, useRef } from 'react';
import type { BiomePalette, LocationDef, LocationId } from '../expansion/types';
import { LOCATION_BY_ID, WATER_TYPE_LABELS } from '../expansion/locations';
import { BIOME_THEMES } from '../expansion/biomeThemes';
import { FAMILY_COLORS, FAMILY_LABELS } from '../data/fish';
import { BAIT_BY_ID } from '../data/catalog';
import { PixelSprite } from './PixelSprite';

export interface LocationSelectViewProps {
  tide: number;
  locationIds: LocationId[];
  onSelectLocation: (id: LocationId) => void;
}

interface DifficultyMeta {
  label: string;
  bg: string;
  color: string;
}

function getDifficultyMeta(difficultyMod: number): DifficultyMeta {
  if (difficultyMod < 0.96) {
    return { label: 'Easy', bg: '#2ed573', color: '#062112' };
  }
  if (difficultyMod <= 1.04) {
    return { label: 'Standard', bg: '#3b9cff', color: '#07172b' };
  }
  if (difficultyMod <= 1.12) {
    return { label: 'Rough', bg: '#ffae26', color: '#291800' };
  }
  return { label: 'Abyssal', bg: 'var(--mult-red)', color: '#ffffff' };
}

function drawBiome(ctx: CanvasRenderingContext2D, c: BiomePalette) {
  ctx.imageSmoothingEnabled = false;
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const spark = (x: number, y: number, color: string) => {
    rect(x - 2, y, 5, 1, color);
    rect(x, y - 2, 1, 5, color);
    rect(x, y, 1, 1, '#fff');
  };
  const storm = c.id === 'storm_shoals';
  const wharf = c.id === 'gilded_wharf';
  const trench = c.id === 'midnight_trench';
  const bayou = c.id === 'misty_bayou';

  // Stepped sky bands and a low, broken horizon.
  rect(0, 0, 220, 44, c.skyTop);
  for (let i = 1; i <= 6; i++) {
    ctx.globalAlpha = i / 6;
    rect(0, 2 + i * 6, 220, 6, c.skyBottom);
  }
  ctx.globalAlpha = 1;
  if (!storm && !trench && !bayou) {
    const sunX = wharf ? 82 : 112;
    const sunY = wharf ? 35 : 19;
    const radius = wharf ? 13 : 9;
    for (let y = -radius; y <= radius; y++) {
      const dx = Math.round(Math.sqrt(radius ** 2 - y ** 2));
      rect(sunX - dx, sunY + y, 2 * dx + 1, 1, wharf ? '#ffec96' : '#fff9cc');
    }
  }
  if (!trench) {
    for (let i = 0; i < (storm ? 12 : 5); i++) {
      const x = (i * 59) % 228 - 14;
      const y = 10 + (i * 13) % 21;
      const top = storm ? c.cloudShadow : c.cloud;
      rect(x, y, 38, 3, storm ? c.farHill : c.cloudShadow);
      rect(x + 3, y - 3, 30, 4, top);
      rect(x + 9, y - 6, 16, 3, top);
      rect(x + 12, y - 8, 8, 2, top);
    }
  }
  for (let x = 0; x < 220; x += 4) {
    const h = 5 + Math.round(3 * Math.sin(x / 12) + 2 * Math.cos(x / 5));
    rect(x, 44 - h, 4, h, c.farHill);
  }
  rect(0, 44, 220, 30, c.waterTop);
  rect(0, 51, 220, 23, c.waterMid);
  rect(0, 65, 220, 9, c.waterDeep);
  for (let i = 0; i < 66; i++) {
    const x = i * 83 % 220;
    const y = 45 + i * 17 % 29;
    rect(x, y, 2 + i % 10, 1, i % 3 ? c.waterTop : c.waveHighlight);
    if (storm && i % 3 === 0) rect(x + 3, y - 1, 5, 1, c.waveHighlight);
  }

  switch (c.id) {
    case 'freshwater_creek':
      for (const x of [2, 15, 32, 46, 58, 73, 154, 172, 190, 202, 215]) {
        const y = 12 + x * 7 % 16;
        rect(x - 2, y + 6, 4, 44 - y - 6, c.dockWoodDark);
        for (let j = 0; j < 10; j++) {
          const r = j + 1 - (j > 0 && j % 3 === 0 ? 2 : 0);
          rect(x - r, y + j * 2, r * 2 + 1, 2, c.nearHill);
          rect(x - r, y + j * 2, 2, 2, c.accent);
        }
      }
      rect(18, 40, 11, 25, c.dockWoodDark);
      rect(19, 41, 5, 22, c.dockWood);
      rect(17, 39, 13, 3, '#ffd392');
      rect(16, 47, 14, 3, c.cloudShadow);
      rect(0, 55, 19, 5, c.dockWood);
      rect(12, 65, 25, 1, c.waveHighlight);
      break;
    case 'coral_atoll':
      // Vary the rock thickness along the arch and leave the lagoon visible through it.
      for (let i = -15; i <= 15; i++) {
        const y = 22 + Math.floor(i * i / 12);
        const h = 7 + Math.abs(i) + (i * i % 4);
        rect(157 + i * 2, y, 2, Math.min(h, 47 - y), c.nearHill);
        rect(157 + i * 2, y, 2, 3, c.farHill);
      }
      for (const x of [15, 24, 37, 180, 195, 211]) {
        const y = 27 + x % 9;
        rect(x, y, 4, 46 - y, c.nearHill);
        rect(x - 5, y + 4, 13, 4, c.nearHill);
        rect(x - 5, y + 1, 3, 4, c.accent);
        rect(x + 6, y - 2, 3, 7, c.accent);
      }
      for (const x of [43, 82, 114, 159, 201]) spark(x, 50 + x % 20, c.waveHighlight);
      break;
    case 'misty_bayou':
      for (const x of [16, 58, 164, 206]) {
        const y = 12 + x % 10;
        rect(x - 3, y, 6, 47 - y, c.nearHill);
        rect(x - 7, 42, 14, 5, c.nearHill);
        rect(x - 19, y - 3, 38, 8, c.nearHill);
        rect(x - 12, y - 7, 24, 5, c.nearHill);
        for (let j = -18; j <= 18; j += 3)
          rect(x + j, y, 2, 6 + (j * j + x) % 14, c.nearHill);
        rect(x + 11, y, 1, 17, c.dockWoodDark);
        rect(x + 8, y + 16, 7, 8, c.dockWoodDark);
        rect(x + 9, y + 17, 5, 5, c.lanternGlow);
        spark(x + 11, y + 19, '#ffeb99');
        rect(x + 8, 49, 7, 1, c.lanternGlow);
      }
      for (let i = 0; i < 24; i++) rect(i * 67 % 220, 23 + i * 13 % 32, 2, 1, c.accent);
      break;
    case 'gilded_wharf':
      rect(119, 40, 101, 5, c.nearHill);
      for (let x = 123; x < 220; x += 16) {
        rect(x, 44, 3, 9, c.nearHill);
        rect(x, 36, 2, 4, c.dockWoodDark);
        rect(x, 35, 2, 2, c.lanternGlow);
      }
      for (let i = 0; i < 5; i++)
        rect(146 - i, 15 + i * 5, 9 + 2 * i, 5, i % 2 ? '#d84942' : '#fff4d4');
      rect(143, 13, 15, 3, c.nearHill);
      rect(145, 6, 11, 7, c.nearHill);
      rect(147, 7, 7, 5, '#fff79e');
      rect(143, 5, 15, 2, c.nearHill);
      rect(147, 3, 7, 2, c.nearHill);
      for (let i = 0; i < 13; i++) {
        rect(68 + i * 7 % 17, 45 + i * 2, 19 - i, 1, c.waveHighlight);
        rect(143 + i * 5 % 9, 46 + i * 2, 10 - i % 7, 1, c.lanternGlow);
      }
      break;
    case 'midnight_trench':
    case 'storm_shoals':
      for (const x of [8, 25, 49, 77, 141, 161, 193, 210]) {
        const base = 46 + x % 10;
        const height = 18 + x * 11 % 23;
        for (let i = 0; i < height; i += 2) {
          const w = 2 + Math.floor(i / 3);
          const left = x - w + Math.floor(i / 6);
          rect(left, base - height + i, w * 2, 2, c.nearHill);
          rect(left, base - height + i, 2, 2, c.farHill);
        }
        rect(x - 10, base, 26, 1, c.waveHighlight);
      }
      if (trench) {
        for (const x of [34, 97, 112, 184]) {
          const y = 52 + x % 11;
          rect(x - 4, y, 9, 74 - y, c.nearHill);
          rect(x - 6, y, 13, 2, c.waveHighlight);
          for (let j = 1; j < 10; j++)
            rect(x - 3 + j * j % 7, y - j * 2, 2, 2, j % 3 ? c.vortexB : c.accent);
        }
        for (let i = 0; i < 55; i++) rect(i * 37 % 220, i * 23 % 71, 1, 1, c.accent);
      } else {
        for (let i = 0; i < 80; i++) {
          const x = i * 37 % 220, y = i * 17 % 69;
          rect(x, y, 1, 3, c.cloud);
          rect(x - 1, y + 3, 1, 2, c.cloud);
        }
      }
  }
}

function BiomeBanner({
  theme,
  waterLabel,
  difficulty,
}: {
  theme: BiomePalette;
  waterLabel: string;
  difficulty: DifficultyMeta;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawBiome(ctx, theme);
  }, [theme]);

  return (
    <div aria-hidden="true" style={{ position: 'relative', flexShrink: 0 }}>
      <canvas
        ref={ref}
        width={220}
        height={74}
        style={{ width: '100%', display: 'block', imageRendering: 'pixelated' }}
      />
      <span
        className="font-display"
        style={{
          position: 'absolute',
          top: '0.45rem',
          left: '0.45rem',
          fontSize: '0.62rem',
          padding: '0.2rem 0.42rem',
          background: 'rgba(7, 14, 22, 0.86)',
          color: '#f4f7fb',
          border: '2px solid #070e16',
          letterSpacing: '0.04em',
        }}
      >
        {waterLabel}
      </span>

      <span
        className="font-display"
        style={{
          position: 'absolute',
          top: '0.45rem',
          right: '0.45rem',
          fontSize: '0.62rem',
          padding: '0.2rem 0.42rem',
          background: difficulty.bg,
          color: difficulty.color,
          border: '2px solid #070e16',
          letterSpacing: '0.04em',
        }}
      >
        {difficulty.label}
      </span>
    </div>
  );
}

export function LocationSelectView({
  tide,
  locationIds,
  onSelectLocation,
}: LocationSelectViewProps) {
  const locations: LocationDef[] = locationIds
    .map((id) => LOCATION_BY_ID[id])
    .filter((loc): loc is LocationDef => Boolean(loc));

  return (
    <div
      className="pixel-scroll"
      style={{
        width: '100%',
        height: '100%',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        padding: '0.5rem 0.25rem',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '72rem',
          margin: 'auto',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: '0.75rem',
        }}
      >
        {/* Header Row */}
        <div
          className="pixel-panel"
          style={{
            padding: '0.6rem 0.95rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <PixelSprite id="ui_bobber" size={24} />
            <h2
              className="font-display"
              style={{ fontSize: '1.05rem', color: 'var(--text-main)' }}
            >
              Tide {tide} Waters
            </h2>
          </div>

          <span style={{ color: 'var(--text-muted)', fontSize: '1.05rem' }}>
            Choose a fishing ground
          </span>
        </div>

        {/* Location Cards (hug content, vertically centered) */}
        <div
          data-tour="location-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${Math.max(1, locations.length)}, minmax(0, 1fr))`,
            gap: '0.85rem',
            alignItems: 'stretch',
          }}
        >
          {locations.map((loc) => {
            const theme = BIOME_THEMES[loc.id];
            const difficulty = getDifficultyMeta(loc.difficultyMod);
            const waterLabel = WATER_TYPE_LABELS[loc.waterType];
            const demandColor = FAMILY_COLORS[loc.marketDemandFamily];
            const demandLabel = FAMILY_LABELS[loc.marketDemandFamily];

            return (
              <div
                key={loc.id}
                className="pixel-panel"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  minWidth: 0,
                }}
              >
                <BiomeBanner
                  theme={theme}
                  waterLabel={waterLabel}
                  difficulty={difficulty}
                />

                <div
                  style={{
                    flex: 1,
                    padding: '0.7rem 0.8rem 0.8rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.55rem',
                  }}
                >
                  {/* Title + 1-line description */}
                  <div>
                    <h3
                      className="font-display"
                      style={{
                        fontSize: '0.92rem',
                        color: 'var(--text-main)',
                        marginBottom: '0.2rem',
                      }}
                    >
                      {loc.name}
                    </h3>
                    <p
                      style={{
                        fontSize: '1.05rem',
                        color: 'var(--text-muted)',
                        lineHeight: 1.15,
                      }}
                    >
                      {loc.shortDesc}
                    </p>
                  </div>

                  {/* Favored Fish Families */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <span
                      className="font-display"
                      style={{ fontSize: '0.62rem', color: 'var(--text-dim)' }}
                    >
                      Favored Fish
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {loc.favoredFamilies.map((family) => (
                        <span
                          key={family}
                          className="pixel-surface"
                          style={{
                            padding: '0.15rem 0.48rem',
                            fontSize: '0.98rem',
                            color: FAMILY_COLORS[family],
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                          }}
                        >
                          <span
                            style={{
                              width: '0.42rem',
                              height: '0.42rem',
                              background: FAMILY_COLORS[family],
                              display: 'inline-block',
                            }}
                          />
                          {FAMILY_LABELS[family]}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Matched Baits (single label with ×1.5 Mult, no duplicate text line) */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <span
                      className="font-display"
                      style={{ fontSize: '0.62rem', color: 'var(--emerald)' }}
                    >
                      Matched Bait (×1.5 Mult)
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {loc.matchedBaits.map((baitId) => {
                        const bait = BAIT_BY_ID[baitId];
                        return (
                          <div
                            key={baitId}
                            className="pixel-surface"
                            title={bait?.shortDesc}
                            style={{
                              padding: '0.18rem 0.48rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              fontSize: '0.98rem',
                              color: 'var(--text-main)',
                            }}
                          >
                            <PixelSprite id={baitId} size={18} alt={bait?.name ?? baitId} />
                            <span>{bait ? bait.name : baitId}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Harbor Market Demand */}
                  <div
                    className="pixel-surface"
                    style={{
                      padding: '0.45rem 0.6rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      marginTop: 'auto',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <PixelSprite id="ui_coin" size={18} />
                      <div>
                        <div
                          className="font-display"
                          style={{ fontSize: '0.58rem', color: 'var(--text-dim)' }}
                        >
                          Harbor Demand
                        </div>
                        <div style={{ fontSize: '1.05rem', color: demandColor }}>
                          {demandLabel}
                        </div>
                      </div>
                    </div>
                    <span
                      className="font-display"
                      style={{ fontSize: '0.82rem', color: 'var(--gold)' }}
                    >
                      ×{loc.marketPriceMult.toFixed(2)}
                    </span>
                  </div>

                  {/* CTA */}
                  <button
                    type="button"
                    className="pixel-btn"
                    onClick={() => onSelectLocation(loc.id)}
                    style={{
                      width: '100%',
                      padding: '0.62rem 0.85rem',
                      fontSize: '0.82rem',
                      color: 'var(--emerald)',
                    }}
                  >
                    Head Out
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default LocationSelectView;
