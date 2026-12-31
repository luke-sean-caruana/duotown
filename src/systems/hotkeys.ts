// Configurable keyboard hotkey storage, conflict handling, and label formatting.

export const HOTKEYS_STORAGE_KEY = 'baitro_hotkeys_v2';
const LEGACY_HOTKEYS_STORAGE_KEY = 'baitro_hotkeys_v1';

export type HotkeyActionId =
  | 'reelPump'
  | 'pullLeft'
  | 'pullRight'
  | 'castHook'
  | 'useChum'
  | 'bet1'
  | 'bet2'
  | 'bet3'
  | 'openAquarium'
  | 'toggleMute';

export interface HotkeyBinding {
  primary: string; // KeyboardEvent.code (e.g. 'Space', 'KeyA', 'ArrowLeft')
  alt?: string | null; // Optional secondary key
}

export type HotkeyMap = Record<HotkeyActionId, HotkeyBinding>;

export interface HotkeyActionDef {
  id: HotkeyActionId;
  label: string;
  category: 'reeling' | 'fishing' | 'shortcuts';
  conflictGroup: 'reeling' | 'idle' | 'global';
  supportsAlt: boolean;
}

export const DEFAULT_HOTKEYS: HotkeyMap = {
  reelPump: { primary: 'Space', alt: 'MouseLeft' },
  pullLeft: { primary: 'KeyA', alt: 'ArrowLeft' },
  pullRight: { primary: 'KeyD', alt: 'ArrowRight' },
  castHook: { primary: 'Space', alt: null },
  useChum: { primary: 'KeyC', alt: null },
  bet1: { primary: 'Digit1', alt: null },
  bet2: { primary: 'Digit2', alt: null },
  bet3: { primary: 'Digit3', alt: null },
  openAquarium: { primary: 'KeyB', alt: null },
  toggleMute: { primary: 'KeyM', alt: null },
};

/** Fixed V2 reeling action keys checked for conflicts in Baitro II settings. */
export const V2_RESERVED_REEL_KEYS: Readonly<Record<string, string>> = {
  KeyW: 'Depth Up (W)',
  ArrowUp: 'Depth Up (↑)',
  KeyS: 'Depth Down (S)',
  ArrowDown: 'Depth Down (↓)',
  ShiftLeft: 'Brake (Shift)',
  ShiftRight: 'Brake (Shift)',
  KeyQ: 'Anchor (Q)',
  KeyE: 'Sonar (E)',
  KeyR: 'Harpoon (R)',
  KeyF: 'Parry (F)',
};

export const HOTKEY_DEFS: HotkeyActionDef[] = [
  {
    id: 'reelPump',
    label: 'Reel Pump (Tap)',
    category: 'reeling',
    conflictGroup: 'reeling',
    supportsAlt: true,
  },
  {
    id: 'pullLeft',
    label: 'Pull Left (Hold)',
    category: 'reeling',
    conflictGroup: 'reeling',
    supportsAlt: true,
  },
  {
    id: 'pullRight',
    label: 'Pull Right (Hold)',
    category: 'reeling',
    conflictGroup: 'reeling',
    supportsAlt: true,
  },
  {
    id: 'castHook',
    label: 'Cast Line / Set Hook',
    category: 'fishing',
    conflictGroup: 'idle',
    supportsAlt: false,
  },
  {
    id: 'useChum',
    label: 'Throw Chum',
    category: 'fishing',
    conflictGroup: 'idle',
    supportsAlt: false,
  },
  {
    id: 'bet1',
    label: 'Standard Cast ×1',
    category: 'fishing',
    conflictGroup: 'idle',
    supportsAlt: false,
  },
  {
    id: 'bet2',
    label: 'Power Cast ×2',
    category: 'fishing',
    conflictGroup: 'idle',
    supportsAlt: false,
  },
  {
    id: 'bet3',
    label: 'Trophy Cast ×3',
    category: 'fishing',
    conflictGroup: 'idle',
    supportsAlt: false,
  },
  {
    id: 'openAquarium',
    label: 'Open Aquarium',
    category: 'shortcuts',
    conflictGroup: 'idle',
    supportsAlt: false,
  },
  {
    id: 'toggleMute',
    label: 'Mute Sound Effects',
    category: 'shortcuts',
    conflictGroup: 'global',
    supportsAlt: false,
  },
];

export const HOTKEY_DEF_BY_ID: Record<HotkeyActionId, HotkeyActionDef> =
  HOTKEY_DEFS.reduce(
    (acc, def) => {
      acc[def.id] = def;
      return acc;
    },
    {} as Record<HotkeyActionId, HotkeyActionDef>,
  );

const RESERVED_SYSTEM_CODES = new Set([
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
]);

const SPECIAL_KEY_LABELS: Record<string, string> = {
  Space: 'Space',
  MouseLeft: 'LMB',
  MouseMiddle: 'MMB',
  MouseRight: 'RMB',
  Mouse4: 'MB4',
  Mouse5: 'MB5',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ShiftLeft: 'Shift',
  ShiftRight: 'Shift',
  ControlLeft: 'Ctrl',
  ControlRight: 'Ctrl',
  AltLeft: 'Alt',
  AltRight: 'Alt',
  Tab: 'Tab',
  Enter: 'Enter',
  NumpadEnter: 'Enter',
  Backspace: 'Backspace',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
};

export function mouseEventToCode(button: number): string {
  if (button === 0) return 'MouseLeft';
  if (button === 1) return 'MouseMiddle';
  if (button === 2) return 'MouseRight';
  if (button === 3) return 'Mouse4';
  if (button === 4) return 'Mouse5';
  return `Mouse${button + 1}`;
}

export function isMouseCode(code: string | null | undefined): boolean {
  return Boolean(code && code.startsWith('Mouse'));
}

export function formatKeyCode(code: string | null | undefined): string {
  if (!code) return 'None';
  if (SPECIAL_KEY_LABELS[code]) return SPECIAL_KEY_LABELS[code];
  const mouseMatch = /^Mouse(\d+)$/.exec(code);
  if (mouseMatch) return `MB${mouseMatch[1]}`;
  if (code.startsWith('Key') && code.length === 4) return code.slice(3);
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (code.startsWith('Numpad')) {
    const rest = code.slice(6);
    return `Num ${rest}`;
  }
  return code.replace(/^Key/, '').replace(/^Digit/, '');
}

export function formatBindingPair(binding: HotkeyBinding): string {
  const primary = formatKeyCode(binding.primary);
  if (!binding.alt) return primary;
  return `${primary} / ${formatKeyCode(binding.alt)}`;
}

export function matchesHotkey(code: string, binding: HotkeyBinding): boolean {
  return code === binding.primary || (Boolean(binding.alt) && code === binding.alt);
}

export function resetHotkeys(): HotkeyMap {
  return {
    reelPump: { ...DEFAULT_HOTKEYS.reelPump },
    pullLeft: { ...DEFAULT_HOTKEYS.pullLeft },
    pullRight: { ...DEFAULT_HOTKEYS.pullRight },
    castHook: { ...DEFAULT_HOTKEYS.castHook },
    useChum: { ...DEFAULT_HOTKEYS.useChum },
    bet1: { ...DEFAULT_HOTKEYS.bet1 },
    bet2: { ...DEFAULT_HOTKEYS.bet2 },
    bet3: { ...DEFAULT_HOTKEYS.bet3 },
    openAquarium: { ...DEFAULT_HOTKEYS.openAquarium },
    toggleMute: { ...DEFAULT_HOTKEYS.toggleMute },
  };
}

export function areHotkeysDefault(map: HotkeyMap): boolean {
  return HOTKEY_DEFS.every((def) => {
    const cur = map[def.id];
    const base = DEFAULT_HOTKEYS[def.id];
    return cur.primary === base.primary && (cur.alt ?? null) === (base.alt ?? null);
  });
}

function groupsConflict(
  a: HotkeyActionDef['conflictGroup'],
  b: HotkeyActionDef['conflictGroup'],
): boolean {
  return a === 'global' || b === 'global' || a === b;
}

export function findV2ActionConflict(
  actionId: HotkeyActionId,
  code: string,
): string | null {
  const def = HOTKEY_DEF_BY_ID[actionId];
  if (!def || !groupsConflict(def.conflictGroup, 'reeling')) return null;
  return V2_RESERVED_REEL_KEYS[code] ?? null;
}

export interface RebindHotkeyOptions {
  includeV2Actions?: boolean;
}

export function rebindHotkey(
  map: HotkeyMap,
  actionId: HotkeyActionId,
  slot: 'primary' | 'alt',
  newCode: string,
  options?: RebindHotkeyOptions,
): {
  nextMap: HotkeyMap;
  swappedFrom?: HotkeyActionId;
  rejectedReason?: string;
  v2Conflict?: string;
} {
  if (!newCode) {
    return { nextMap: map, rejectedReason: 'Key could not be read.' };
  }
  if (newCode === 'Escape') {
    return { nextMap: map, rejectedReason: 'Escape is reserved for menus.' };
  }
  if (RESERVED_SYSTEM_CODES.has(newCode)) {
    return { nextMap: map, rejectedReason: 'System key cannot be bound.' };
  }

  const targetDef = HOTKEY_DEF_BY_ID[actionId];
  if (slot === 'alt' && !targetDef.supportsAlt) {
    return {
      nextMap: map,
      rejectedReason: 'This action only uses one key.',
    };
  }

  const v2Conflict = findV2ActionConflict(actionId, newCode) ?? undefined;
  if (options?.includeV2Actions && v2Conflict) {
    return {
      nextMap: map,
      rejectedReason: `Conflicts with ${v2Conflict}. Choose another key.`,
      v2Conflict,
    };
  }

  const nextMap: HotkeyMap = {} as HotkeyMap;
  for (const def of HOTKEY_DEFS) {
    nextMap[def.id] = {
      primary: map[def.id].primary,
      alt: map[def.id].alt ?? null,
    };
  }

  const current = nextMap[actionId];

  // No-op if unchanged
  if (slot === 'primary' && current.primary === newCode) {
    return { nextMap: map };
  }
  if (slot === 'alt' && current.alt === newCode) {
    return { nextMap: map };
  }

  // Handle self-overlap between primary and alt cleanly
  if (slot === 'alt' && current.primary === newCode) {
    nextMap[actionId] = { primary: current.primary, alt: null };
    return { nextMap };
  }
  if (slot === 'primary' && current.alt === newCode) {
    nextMap[actionId] = { primary: newCode, alt: null };
    return { nextMap };
  }

  const oldCode = slot === 'primary' ? current.primary : (current.alt ?? null);
  let swappedFrom: HotkeyActionId | undefined;

  for (const def of HOTKEY_DEFS) {
    if (def.id === actionId) continue;
    if (!groupsConflict(targetDef.conflictGroup, def.conflictGroup)) continue;

    const other = nextMap[def.id];
    if (other.primary === newCode) {
      if (slot === 'primary' && oldCode) {
        other.primary = oldCode;
        // Avoid duplicating an alt on the swapped action
        if (other.alt === oldCode) {
          other.alt = null;
        }
        swappedFrom = def.id;
      } else if (other.alt) {
        // Promote the conflicting action's secondary key to primary
        other.primary = other.alt;
        other.alt = null;
        swappedFrom = def.id;
      } else {
        return {
          nextMap: map,
          rejectedReason: `Already bound to ${def.label}. Rebind that action first.`,
        };
      }
    } else if (other.alt === newCode) {
      other.alt = null;
      swappedFrom = def.id;
    }
  }

  if (slot === 'primary') {
    nextMap[actionId] = { primary: newCode, alt: current.alt ?? null };
  } else {
    nextMap[actionId] = { primary: current.primary, alt: newCode };
  }

  return { nextMap, swappedFrom, v2Conflict };
}

export function clearAltHotkey(
  map: HotkeyMap,
  actionId: HotkeyActionId,
): HotkeyMap {
  const def = HOTKEY_DEF_BY_ID[actionId];
  if (!def.supportsAlt || !map[actionId].alt) return map;
  return {
    ...map,
    [actionId]: {
      primary: map[actionId].primary,
      alt: null,
    },
  };
}

export function loadHotkeys(): HotkeyMap {
  const fallback = resetHotkeys();
  try {
    const currentRaw = window.localStorage.getItem(HOTKEYS_STORAGE_KEY);
    const isLegacy = !currentRaw;
    const raw =
      currentRaw ?? window.localStorage.getItem(LEGACY_HOTKEYS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<
      Record<HotkeyActionId, Partial<HotkeyBinding>>
    >;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const merged = resetHotkeys();
    for (const def of HOTKEY_DEFS) {
      const entry = parsed[def.id];
      if (!entry || typeof entry !== 'object') continue;
      if (
        typeof entry.primary === 'string' &&
        entry.primary.length > 0 &&
        entry.primary !== 'Escape' &&
        !RESERVED_SYSTEM_CODES.has(entry.primary)
      ) {
        merged[def.id].primary = entry.primary;
      }
      if (def.supportsAlt) {
        if (entry.alt === null) {
          merged[def.id].alt = null;
        } else if (
          typeof entry.alt === 'string' &&
          entry.alt.length > 0 &&
          entry.alt !== 'Escape' &&
          !RESERVED_SYSTEM_CODES.has(entry.alt) &&
          entry.alt !== merged[def.id].primary
        ) {
          merged[def.id].alt = entry.alt;
        }
      } else {
        merged[def.id].alt = null;
      }
    }
    // Upgrade untouched v1 reelPump default to include Left Mouse secondary pump
    if (
      isLegacy &&
      merged.reelPump.primary === 'Space' &&
      merged.reelPump.alt === null &&
      merged.pullLeft.primary !== 'MouseLeft' &&
      merged.pullLeft.alt !== 'MouseLeft' &&
      merged.pullRight.primary !== 'MouseLeft' &&
      merged.pullRight.alt !== 'MouseLeft' &&
      merged.toggleMute.primary !== 'MouseLeft'
    ) {
      merged.reelPump.alt = 'MouseLeft';
    }
    // Migrate old default openAquarium=KeyA off Pull Left [A] to KeyB when KeyB is free
    if (
      merged.openAquarium.primary === 'KeyA' &&
      merged.pullLeft.primary === 'KeyA' &&
      !HOTKEY_DEFS.some(
        (d) =>
          d.id !== 'openAquarium' &&
          groupsConflict(d.conflictGroup, 'idle') &&
          matchesHotkey('KeyB', merged[d.id]),
      )
    ) {
      merged.openAquarium.primary = 'KeyB';
    }
    return merged;
  } catch {
    return fallback;
  }
}

export function saveHotkeys(map: HotkeyMap): void {
  try {
    window.localStorage.setItem(HOTKEYS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore private-mode or quota errors
  }
}
