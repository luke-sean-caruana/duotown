import { useMemo } from 'react';
import { getV2SpriteDataUrl, hasV2Sprite, type SpriteFrame } from '../art/spriteCache';
import type { Edition } from '../types/ids';

const SPRITE_ALIASES: Record<string, string> = {
  boss_vane_audit: 'boss_ledger_audit',
  boss_drowned_ledger: 'boss_last_light',
};

function resolveSpriteId(id: string): string {
  if (hasV2Sprite(id)) return id;
  const alias = SPRITE_ALIASES[id];
  if (alias && hasV2Sprite(alias)) return alias;
  return id;
}

export interface V2SpriteProps {
  id: string;
  size?: number;
  frame?: SpriteFrame;
  edition?: Edition;
  flipX?: boolean;
  alt?: string;
  className?: string;
  title?: string;
}

export function V2Sprite({
  id,
  size = 32,
  frame = 0,
  edition = 'standard',
  flipX = false,
  alt = '',
  className = '',
  title,
}: V2SpriteProps) {
  const dataUrl = useMemo(() => {
    const resolved = resolveSpriteId(id);
    return getV2SpriteDataUrl(resolved, frame) ?? getV2SpriteDataUrl('ui_hook', 0);
  }, [id, frame]);

  const editionClass =
    edition === 'foil'
      ? 'v2-edition-foil'
      : edition === 'holo'
        ? 'v2-edition-holo'
        : edition === 'polychrome'
          ? 'v2-edition-polychrome'
          : '';

  return (
    <span
      className={`v2-sprite-wrap ${editionClass} ${className}`.trim()}
      style={{ width: size, height: size }}
      title={title}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={alt}
          width={size}
          height={size}
          draggable={false}
          className="v2-sprite-img"
          style={flipX ? { transform: 'scaleX(-1)' } : undefined}
        />
      ) : (
        <span className="v2-sprite-fallback" style={{ width: size, height: size }}>
          ?
        </span>
      )}
    </span>
  );
}
