import type { MiniBossId, V2BossRuleId } from '../types/ids';

const RIVAL_BOSS_IDS = new Set<V2BossRuleId>([
  'snag',
  'murk',
  'undertow',
  'famine',
  'heavy_swell',
  'rust_hook',
  'ledger_audit',
]);

const SEA_MONSTER_IDS = new Set<V2BossRuleId>([
  'kraken_tax',
  'leviathan',
  'last_light',
  'abyssal_angler',
]);

export function getBossArchetype(bossId: V2BossRuleId): 'rival' | 'beast' {
  return RIVAL_BOSS_IDS.has(bossId) ? 'rival' : 'beast';
}

export function getBossArchetypeLabel(
  bossId: V2BossRuleId,
  miniBossId?: MiniBossId | null,
  explicitArchetype?: string,
): 'Elite Challenger' | 'Sea Monster' | 'Rival Angler' {
  if (miniBossId) return 'Elite Challenger';
  if (explicitArchetype === 'beast' || SEA_MONSTER_IDS.has(bossId)) return 'Sea Monster';
  return 'Rival Angler';
}

/**
 * Ensures any dynamic catalog, boss, or guide text uses pure nautical terminology
 * (Base x Surge, waters / each stop, Haul Goal) with zero poker terms.
 */
export function toNauticalCopy(text: string): string {
  return text
    .replace(/\bScore\s*[×x]\s*Mult\b/g, 'Base × Surge')
    .replace(/\bMult\b/g, 'Surge')
    .replace(/\bmult\b/g, 'surge')
    .replace(/\bclearing a blind\b/gi, 'clearing waters')
    .replace(/\bin the current blind\b/gi, 'in these waters')
    .replace(/\bfor the entire blind\b/gi, 'for these waters')
    .replace(/\bfor the whole blind\b/gi, 'for these waters')
    .replace(/\buntil the blind ends\b/gi, 'until clearing waters')
    .replace(/\bon the next blind\b/gi, 'in the next waters')
    .replace(/\bin this blind\b/gi, 'in these waters')
    .replace(/\bthis blind\b/gi, 'these waters')
    .replace(/\bnext blind\b/gi, 'next waters')
    .replace(/\bper blind\b/gi, 'each stop')
    .replace(/\beach blind\b/gi, 'each stop')
    .replace(/\bmid-blind\b/gi, 'mid-haul')
    .replace(/\bBlinds\b/g, 'Waters')
    .replace(/\bblinds\b/g, 'waters')
    .replace(/\bBlind\b/g, 'Waters')
    .replace(/\bblind\b/g, 'waters');
}
