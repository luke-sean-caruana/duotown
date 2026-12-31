// BAITRO II: THE DROWNED LEDGER — cast of Duotown, the Dread formatter, and reactive barks.
// Pure data + pure functions. Nothing here touches engine state directly.

import type { FactionId, HatId, NpcId, RodId, StoryFlag, DreadTier, V2BossRuleId } from '../types/ids';
import type { LastRunSummary, StoryBeatLine } from '../types/state';

// ---------------------------------------------------------------------------
// Cast
// ---------------------------------------------------------------------------

export interface NpcDef {
  id: NpcId;
  name: string;
  title: string;
  faction: FactionId | null;
  spriteId: string;
  /** One-line voice note for writers and the guide tab. */
  voice: string;
}

export const NPCS: Record<NpcId, NpcDef> = {
  vane: {
    id: 'vane',
    name: 'Harbormaster Vane',
    title: 'Keeper of the Syndicate Ledger',
    faction: 'syndicate',
    spriteId: 'npc_vane',
    voice: 'Polite as a receipt. Counts everything, forgives nothing.',
  },
  marrow: {
    id: 'marrow',
    name: 'Old Marrow',
    title: 'Bait & Tackle, Est. Before You',
    faction: null,
    spriteId: 'npc_marrow',
    voice: 'Wheezing salesman. Sells cursed things with a wink and no refunds.',
  },
  oona: {
    id: 'oona',
    name: 'Sister Oona',
    title: 'Cantor of the Salt Chapel',
    faction: 'choir',
    spriteId: 'npc_oona',
    voice: 'Serene, damp, and certain the deep is singing about you.',
  },
  finch: {
    id: 'finch',
    name: 'Finch',
    title: 'Smuggler, Cartographer, Liar',
    faction: 'smugglers',
    spriteId: 'npc_finch',
    voice: 'Fast talker. Every map is real until you need it.',
  },
  mags: {
    id: 'mags',
    name: 'Mags',
    title: 'Landlady of the Gutted Gull',
    faction: null,
    spriteId: 'npc_mags',
    voice: 'Dry, kind, tired. Pours drinks and bad news in equal measure.',
  },
  the_ink: {
    id: 'the_ink',
    name: 'The Ink',
    title: 'Marginalia of the Drowned Ledger',
    faction: null,
    spriteId: 'npc_the_ink',
    voice: 'Crimson, intimate, patient. Writes in the margins you did not leave.',
  },
};

export const NPC_IDS: NpcId[] = ['vane', 'marrow', 'oona', 'finch', 'mags', 'the_ink'];

export const FACTION_NAMES: Record<FactionId, string> = {
  syndicate: 'The Syndicate',
  smugglers: 'The Smugglers',
  choir: 'The Choog Choir',
};

/** Each starting rod is an Origin: a reason you owe the sea. */
export const ORIGIN_FLAG_BY_ROD: Record<RodId, StoryFlag> = {
  bamboo: 'origin_heir',
  deep_carbon: 'origin_diver',
  gacha_angler: 'origin_surveyor',
  high_roller: 'origin_broker',
};

export const ORIGIN_TITLE_BY_ROD: Record<RodId, string> = {
  bamboo: 'The Dockside Heir',
  deep_carbon: 'The Bell Diver',
  gacha_angler: 'The Trench Surveyor',
  high_roller: 'The Margin Broker',
};

export type BossArchetype = 'rival' | 'beast';

export const BOSS_NAMES: Record<V2BossRuleId, string> = {
  snag: 'Barnacle Pete',
  murk: 'Old Foggy',
  undertow: 'Riptide Rita',
  famine: 'Famine Jack',
  kraken_tax: 'Baron Tentacle',
  heavy_swell: 'Captain Swellbeard',
  rust_hook: 'Tetanus Ned',
  leviathan: 'the Choog Sovereign',
  ledger_audit: 'the Auditor',
  last_light: 'Last Light',
  abyssal_angler: 'the Abyssal Angler',
};

export const BOSS_ARCHETYPES: Record<V2BossRuleId, BossArchetype> = {
  snag: 'rival',
  murk: 'rival',
  undertow: 'rival',
  famine: 'rival',
  kraken_tax: 'beast',
  heavy_swell: 'rival',
  rust_hook: 'rival',
  leviathan: 'beast',
  ledger_audit: 'rival',
  last_light: 'beast',
  abyssal_angler: 'beast',
};

export function isRivalBoss(bossId?: V2BossRuleId): boolean {
  return bossId !== undefined && BOSS_ARCHETYPES[bossId] === 'rival';
}

// ---------------------------------------------------------------------------
// Dread
// ---------------------------------------------------------------------------

export const DREAD_TIER_THRESHOLDS: readonly [number, number, number] = [25, 50, 75];

export const DREAD_TIER_NAMES: Record<DreadTier, string> = {
  0: 'Steady',
  1: 'Uneasy',
  2: 'Haunted',
  3: 'Drowned',
};

export function clampDread(dread: number): number {
  if (!Number.isFinite(dread)) return 0;
  return Math.max(0, Math.min(100, Math.round(dread)));
}

export function dreadTierFor(dread: number): DreadTier {
  const d = clampDread(dread);
  if (d >= DREAD_TIER_THRESHOLDS[2]) return 3;
  if (d >= DREAD_TIER_THRESHOLDS[1]) return 2;
  if (d >= DREAD_TIER_THRESHOLDS[0]) return 1;
  return 0;
}

/** FNV-1a. Used so text mutation is deterministic without consuming RNG streams. */
export function hashText(text: string, salt = 0): number {
  let h = (0x811c9dc5 ^ salt) >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

type Swap = readonly [RegExp, string];

const SWAPS_T1: Swap[] = [
  [/\bwater\b/gi, 'black water'],
  [/\bquiet\b/gi, 'too quiet'],
  [/\bsmiles\b/gi, 'grins'],
  [/\bsmile\b/gi, 'grin'],
  [/\bfog\b/gi, 'thick fog'],
  [/\bfriend\b/gi, '"friend"'],
];

const SWAPS_T2: Swap[] = [
  [/\bcoins\b/gi, 'teeth'],
  [/\bmorning\b/gi, 'mourning'],
  [/\bsea\b/gi, 'deep'],
  [/\bharbor\b/gi, 'harbor-mouth'],
  [/\bledger\b/gi, 'Ledger'],
  [/\bsinging\b/gi, 'singing your name'],
];

const SWAPS_T3: Swap[] = [
  [/\bLedger\b/g, 'LEDGER'],
  [/\bdebt\b/gi, 'DEBT'],
  [/\bhome\b/gi, 'home (drowned)'],
  [/\bsafe\b/gi, 'safe (no)'],
];

function matchCase(source: string, replacement: string): string {
  if (source.length > 0 && source[0] === source[0].toUpperCase() && source[0] !== source[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function applySwaps(text: string, swaps: Swap[]): string {
  let out = text;
  for (const [re, rep] of swaps) {
    out = out.replace(re, (m) => (rep === rep.toUpperCase() || rep[0] === rep[0].toUpperCase() ? rep : matchCase(m, rep)));
  }
  return out;
}

const PROTECTED_WORDS = new Set(['LEDGER', 'DEBT', 'Ledger', 'drowned', 'Choog']);

function redactLongestWord(sentence: string): string {
  const words = sentence.split(/\s+/).filter(Boolean);
  if (words.length < 3) return sentence;
  let best = -1;
  let bestLen = 0;
  words.forEach((w, i) => {
    const bare = w.replace(/[^A-Za-z]/g, '');
    if (PROTECTED_WORDS.has(bare)) return;
    if (bare.length > bestLen) {
      best = i;
      bestLen = bare.length;
    }
  });
  if (best < 0 || bestLen < 5) return sentence;
  const target = words[best];
  const trailing = target.match(/[^A-Za-z]+$/)?.[0] ?? '';
  const leading = target.match(/^[^A-Za-z]+/)?.[0] ?? '';
  words[best] = `${leading}${'▓'.repeat(Math.min(5, bestLen))}${trailing}`;
  return words.join(' ');
}

/** "Act III: " style headings stay readable at every tier. */
const ACT_HEADER = /^Act [IVX]+:\s*/;

/**
 * Dread-mutated text formatter. Deterministic for a given (text, tier, salt).
 * Tier 0 returns the text unchanged. Higher tiers swap words, stutter, and redact.
 * A leading Act header is never altered.
 */
export function mutateByDread(text: string, tier: DreadTier, salt = 0): string {
  if (tier <= 0 || text.trim().length === 0) return text;
  const header = text.match(ACT_HEADER)?.[0] ?? '';
  const body = text.slice(header.length);
  let out = applySwaps(body, SWAPS_T1);
  if (tier >= 2) {
    out = applySwaps(out, SWAPS_T2);
    const h = hashText(body, salt);
    if (h % 2 === 0) {
      out = out.replace(/^(\W*)([A-Za-z]+)/, (_m, pre: string, w: string) => `${pre}${w}—${w.toLowerCase()}`);
    }
  }
  if (tier >= 3) {
    out = applySwaps(out, SWAPS_T3);
    const parts = out.match(/[^.!?]+[.!?]*\s*/g) ?? [out];
    out = parts
      .map((p, i) => ((hashText(p, salt + i) & 1) === 0 ? redactLongestWord(p.trimEnd()) + (p.match(/\s*$/)?.[0] ?? '') : p))
      .join('');
  }
  return header + out;
}

// ---------------------------------------------------------------------------
// Barks
// ---------------------------------------------------------------------------

export type BarkTopic = 'origin' | 'hat' | 'dread' | 'debt' | 'memory';

export type DebtBand = 'clear' | 'owing' | 'drowning';

export type MemoryBucket = 'first_voyage' | 'won' | 'lost_early' | 'lost_late';

export interface NpcBarkContext {
  originId: RodId;
  hatId: HatId | null;
  dread: number;
  /** Outstanding principal. */
  debtOwed: number;
  /** Amount due at the next audit; drives the "drowning" band. */
  debtDue?: number;
  money?: number;
  lastRun: LastRunSummary | null;
  flags?: StoryFlag[];
}

export interface NpcBark {
  npcId: NpcId;
  speakerName: string;
  topic: BarkTopic;
  text: string;
  isInk: boolean;
}

export const ORIGIN_BARKS: Record<NpcId, Record<RodId, string>> = {
  vane: {
    bamboo: "Your grandfather's bamboo. His signature is still wet in my book.",
    deep_carbon: 'A diver. You know how deep the interest goes, then.',
    gacha_angler: 'Surveyors chart everything except their own liabilities.',
    high_roller: 'A broker. How nice to meet someone who reads the fine print.',
  },
  marrow: {
    bamboo: 'Bamboo! Sold your grandfather that rod. Cheaper than his coffin.',
    deep_carbon: 'Carbon rod, wet boots. You came up from somewhere bad.',
    gacha_angler: "Surveyor's rod, eh? Sounding deep water? I've got a drawer you'll love.",
    high_roller: 'Gold trim. Lovely. Pays for itself, until it does not.',
  },
  oona: {
    bamboo: 'The reed remembers the hand before yours. So does the Choir.',
    deep_carbon: 'You have heard them below. Do not pretend you have not.',
    gacha_angler: 'You map the waves. We map the voices under them.',
    high_roller: 'Gold sinks fastest, child. The deep is patient with brokers.',
  },
  finch: {
    bamboo: "Heir to a debt and a stick. Classic Duotown inheritance.",
    deep_carbon: 'Diver! Good lungs. Useful for jobs I cannot mention.',
    gacha_angler: 'A fellow surveyor! My maps are better. Mostly true, too.',
    high_roller: "A broker. You'll want the vault map. Everyone does.",
  },
  mags: {
    bamboo: 'You have his jaw. Hope you did not get his luck.',
    deep_carbon: 'Dry off before you sit. The stools are older than you.',
    gacha_angler: 'Charts on my bar again. Buy a drink or roll them.',
    high_roller: 'Tip like a broker and I will forget your face.',
  },
  the_ink: {
    bamboo: 'Your grandfather wrote here too. His hand shook at the end.',
    deep_carbon: 'You held your breath once and saw my pages. Remember?',
    gacha_angler: 'You chart the sea. I chart you. We are colleagues.',
    high_roller: 'Every broker signs twice. Once for coin, once for me.',
  },
};

export const HAT_BARKS: Record<NpcId, Partial<Record<HatId, string>>> = {
  vane: {
    gilded_tricorne: "Baron Tentacle's tricorne. Stolen goods are still taxable.",
    rusty_cap: 'Pete was behind on dues. I suppose the cap settles it.',
  },
  marrow: {
    tinfoil_bucket: "Ned's bucket! Keeps the voices out. Mostly. Resale value: none.",
    straw_sunhat: 'Straw sunhat. Famine Jack wore that to every funeral.',
  },
  oona: {
    choog_crown: 'You wear the Crown. The Choir will want it back. Gently.',
    lantern_beanie: 'Old Foggy lit that beanie for lost souls. Now it lights you.',
  },
  finch: {
    storm_souwester: "Rita's sou'wester? She owes me for that. You owe me now.",
    diving_helm: "Swellbeard's helm. Fence it to me before it fogs up.",
  },
  mags: {
    rusty_cap: 'That cap smells like Pete. That is not a compliment.',
    straw_sunhat: 'Sunhat in this fog. Optimism is free. Barely.',
    storm_souwester: 'Sensible hat. First sensible thing you have done.',
  },
  the_ink: {
    choog_crown: 'Heavy, is it not? It was made for a bigger skull.',
    tinfoil_bucket: 'Foil does not stop me. I am not a signal. I am a signature.',
    lantern_beanie: 'A light on your head. Easier to find you.',
    diving_helm: 'Glass between us. How quaint.',
    gilded_tricorne: 'Gold on your brow. I have already priced it.',
  },
};

export const DREAD_BARKS: Record<NpcId, Record<DreadTier, string>> = {
  vane: {
    0: 'Steady hands, steady payments. I approve of both.',
    1: 'You look tired. Tired people misplace decimals.',
    2: 'Your signature has changed. It leans toward the water now.',
    3: 'Your page is wet from the inside. That is not my concern.',
  },
  marrow: {
    0: 'Fresh bait, fresh face. Let us keep both that way.',
    1: 'You flinched at the eel tank. They noticed.',
    2: 'Something followed you in. Wipe your feet, both of you.',
    3: 'I am closing early. Take what you want. Do not come back.',
  },
  oona: {
    0: 'The Choir hums softly today. You cannot hear it yet.',
    1: 'You heard a note last night. It was yours.',
    2: 'Your voice is joining the chord. Do not fight harmony.',
    3: 'You are nearly in tune, child. One more verse.',
  },
  finch: {
    0: 'Nice and calm. Bad for business, good for you.',
    1: 'You keep checking over your shoulder. Smart. Keep doing it.',
    2: 'I do not deal with people who talk to the water.',
    3: 'No maps for you. Where you are going, there are no maps.',
  },
  mags: {
    0: 'Same as usual? Good. Usual is good.',
    1: 'You have not blinked since you sat down, love.',
    2: 'You ordered for two. There is one of you. I think.',
    3: 'Drink is on the house. I would rather not touch your coins.',
  },
  the_ink: {
    0: 'Quiet hands. I can wait.',
    1: 'There you are. I was writing about you.',
    2: 'Your thoughts leave stains. I collect stains.',
    3: 'Hold still. I am almost done with your name.',
  },
};

export const DEBT_BARKS: Record<NpcId, Record<DebtBand, string>> = {
  vane: {
    clear: 'Paid in full. How disappointing. The Ledger misses you already.',
    owing: 'A balance remains. Balances, like tides, always return.',
    drowning: 'You are underwater on paper. Soon, elsewhere.',
  },
  marrow: {
    clear: 'Debt-free! Spend it here before the sea gets ideas.',
    owing: 'I can carry you a week. With interest. My interest.',
    drowning: 'Cash only today. Vane has been asking about you.',
  },
  oona: {
    clear: 'Free of the Ledger. The Choir offers a different kind of debt.',
    owing: 'Coin is a thin rope. The Choir weaves thicker ones.',
    drowning: 'Vane counts your coins. We count your breaths. Fewer is fine.',
  },
  finch: {
    clear: 'Clean books? Suspicious. I like you less now.',
    owing: 'Owing Vane is normal. Owing me is a lifestyle.',
    drowning: 'I know a way out of your debt. It is a boat. Mine.',
  },
  mags: {
    clear: 'Square with Vane? I will put that on the wall.',
    owing: 'Pay Vane first. I can wait. He cannot. Will not.',
    drowning: 'Eat something. Vane does not take collateral from corpses. Yet.',
  },
  the_ink: {
    clear: 'Paid? Coin was never the currency.',
    owing: 'Every unpaid mark is a door. I live in doors.',
    drowning: 'Sign one more line. Just one. I will make it hurt less.',
  },
};

export const MEMORY_BARKS: Record<NpcId, Record<MemoryBucket, string>> = {
  vane: {
    first_voyage: 'A new account. The Ledger opens a fresh page for you.',
    won: 'Back again? Last time you paid. Lightning rarely signs twice.',
    lost_early: 'You defaulted at Tide {tide}. I kept the page warm.',
    lost_late: 'Tide {tide}, so close. Your previous estate still owes me.',
  },
  marrow: {
    first_voyage: 'Never seen you. Everyone says that. I mean it.',
    won: 'The one who got out! And you came back. Idiot. Welcome.',
    lost_early: 'Lost your shirt by Tide {tide}? Buy a new one. I sell those.',
    lost_late: 'Heard {killer} nearly sank you. Nearly is a bargain.',
  },
  oona: {
    first_voyage: 'The tide brought a new voice. We have been expecting it.',
    won: 'You left the harbor once. The harbor did not leave you.',
    lost_early: 'You drowned at Tide {tide}. The Choir kept your note.',
    lost_late: '{killer} sang over you. A lovely verse. Shall we finish it?',
  },
  finch: {
    first_voyage: 'Fresh face, fresh debts. Want a map? First lie is free.',
    won: 'You beat the Ledger once. Teach me, then forget I asked.',
    lost_early: 'Sank at Tide {tide}? Good news: I salvaged your tackle box.',
    lost_late: '{killer} got you at Tide {tide}. I sold your boat. Sorry.',
  },
  mags: {
    first_voyage: 'New in town? First drink is free. The rest are not.',
    won: 'Look who came back. Your tab survived even if you nearly did not.',
    lost_early: 'Tide {tide}. Rough. Your stool is still warm.',
    lost_late: 'They dragged your boat in after {killer}. I kept your mug.',
  },
  the_ink: {
    first_voyage: 'A blank page. My favorite smell.',
    won: 'You closed the book once. Books reopen.',
    lost_early: 'Tide {tide}. A short entry. I underlined it.',
    lost_late: 'I still have the last thing you said to {killer}.',
  },
};

export function debtBandFor(debtOwed: number, debtDue = 0, money = Number.POSITIVE_INFINITY): DebtBand {
  if (debtOwed <= 0) return 'clear';
  if (debtDue > 0 && money < debtDue) return 'drowning';
  return 'owing';
}

export function memoryBucketFor(lastRun: LastRunSummary | null): MemoryBucket {
  if (!lastRun) return 'first_voyage';
  if (lastRun.won) return 'won';
  return lastRun.endedAtTide <= 4 ? 'lost_early' : 'lost_late';
}

export function fillTemplate(text: string, lastRun: LastRunSummary | null): string {
  const tide = lastRun ? String(lastRun.endedAtTide) : '?';
  const killer = lastRun?.killerBossId ? BOSS_NAMES[lastRun.killerBossId] : 'the sea';
  const filled = text.replace(/\{tide\}/g, tide).replace(/\{killer\}/g, killer);
  return filled.length > 0 ? filled[0].toUpperCase() + filled.slice(1) : filled;
}

function finishBark(npcId: NpcId, topic: BarkTopic, raw: string, ctx: NpcBarkContext): NpcBark {
  const tier = dreadTierFor(ctx.dread);
  const isInk = npcId === 'the_ink';
  const filled = topic === 'memory' ? fillTemplate(raw, ctx.lastRun) : raw;
  return {
    npcId,
    speakerName: NPCS[npcId].name,
    topic,
    text: isInk ? filled : mutateByDread(filled, tier, hashText(npcId)),
    isInk,
  };
}

/** Every bark this NPC could say right now, with selection weights. */
export function collectBarks(npcId: NpcId, ctx: NpcBarkContext): Array<{ bark: NpcBark; weight: number }> {
  const out: Array<{ bark: NpcBark; weight: number }> = [];
  const tier = dreadTierFor(ctx.dread);
  const band = debtBandFor(ctx.debtOwed, ctx.debtDue ?? 0, ctx.money);

  out.push({ bark: finishBark(npcId, 'origin', ORIGIN_BARKS[npcId][ctx.originId], ctx), weight: 1 });
  out.push({ bark: finishBark(npcId, 'dread', DREAD_BARKS[npcId][tier], ctx), weight: tier >= 2 ? 4 : 1 });
  out.push({ bark: finishBark(npcId, 'debt', DEBT_BARKS[npcId][band], ctx), weight: band === 'drowning' ? 4 : 1 });
  out.push({
    bark: finishBark(npcId, 'memory', MEMORY_BARKS[npcId][memoryBucketFor(ctx.lastRun)], ctx),
    weight: ctx.lastRun ? 2 : 1,
  });
  const hatLine = ctx.hatId ? HAT_BARKS[npcId][ctx.hatId] : undefined;
  if (hatLine) out.push({ bark: finishBark(npcId, 'hat', hatLine, ctx), weight: 3 });
  return out;
}

/** A bark on a specific topic, or null if this NPC has nothing to say about it (e.g. an unremarked hat). */
export function getNpcBark(npcId: NpcId, ctx: NpcBarkContext, topic: BarkTopic): NpcBark | null {
  return collectBarks(npcId, ctx).find((c) => c.bark.topic === topic)?.bark ?? null;
}

/**
 * Weighted pick across all applicable topics. Pass the narrative stream's `next` as rng.
 * Pass the topic this NPC used last as `lastTopic` so it never repeats back to back.
 */
export function pickNpcBark(npcId: NpcId, ctx: NpcBarkContext, rng: () => number, lastTopic?: BarkTopic): NpcBark {
  const pool = collectBarks(npcId, ctx).filter((c) => c.bark.topic !== lastTopic);
  const total = pool.reduce((s, c) => s + c.weight, 0);
  let roll = rng() * total;
  for (const c of pool) {
    roll -= c.weight;
    if (roll < 0) return c.bark;
  }
  return pool[pool.length - 1].bark;
}

export function barkToBeatLine(bark: NpcBark): StoryBeatLine {
  return { speaker: bark.npcId, speakerName: bark.speakerName, text: bark.text, isInk: bark.isInk || undefined };
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
