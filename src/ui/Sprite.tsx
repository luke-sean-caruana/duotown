import { getSpriteDataUrl, type SpriteId } from '../art/spriteCache';

export function Sprite({ id, size, alt = '' }: { id: SpriteId; size: number; alt?: string }) {
  return <img className="sprite" src={getSpriteDataUrl(id)} alt={alt} width={size} height={size} draggable={false} />;
}
