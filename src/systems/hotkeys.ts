// Configurable keyboard hotkey storage, conflict handling, and label formatting.

export const HOTKEYS_STORAGE_KEY = 'baitro_hotkeys_v2';
const LEGACY_HOTKEYS_STORAGE_KEY = 'baitro_hotkeys_v1';

export type HotkeyActionId =
  | 'reelPump'
  | 'pullLeft'
  | 'pullRight'
  | 'castHook'
  | 'journal'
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
  journal: { primary: 'KeyJ', alt: null },
  toggleMute: { primary: 'KeyM', alt: null },
};

/** Keys with a fixed job while reeling, which nothing else may take. */
const RESERVED_REEL_KEYS: Readonly<Record<string, string>> = {
  KeyW: 'Depth Up (W)',
  ArrowUp: 'Depth Up (↑)',
  KeyS: 'Depth Down (S)',
  ArrowDown: 'Depth Down (↓)',
  ShiftLeft: 'Brake (Shift)',
  ShiftRight: 'Brake (Shift)',
};

export const HOTKEY_DEFS: HotkeyActionDef[] = [
  {
    id: 'reelPump',
    label: 'Reel',
    category: 'reeling',
    conflictGroup: 'reeling',
    supportsAlt: true,
  },
  {
    id: 'pullLeft',
    label: 'Pull left (hold)',
    category: 'reeling',
    conflictGroup: 'reeling',
    supportsAlt: true,
  },
  {
    id: 'pullRight',
    label: 'Pull right (hold)',
    category: 'reeling',
    conflictGroup: 'reeling',
    supportsAlt: true,
  },
  {
    id: 'castHook',
    label: 'Cast, strike and sell',
    category: 'fishing',
    conflictGroup: 'idle',
    supportsAlt: false,
  },
  {
    id: 'journal',
    label: 'Journal',
    category: 'shortcuts',
    conflictGroup: 'global',
    supportsAlt: false,
  },
  {
    id: 'toggleMute',
    label: 'Mute sound effects',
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
    journal: { ...DEFAULT_HOTKEYS.journal },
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

export function rebindHotkey(
  map: HotkeyMap,
  actionId: HotkeyActionId,
  slot: 'primary' | 'alt',
  newCode: string,
): {
  nextMap: HotkeyMap;
  swappedFrom?: HotkeyActionId;
  rejectedReason?: string;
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

  const reserved = groupsConflict(targetDef.conflictGroup, 'reeling') && RESERVED_REEL_KEYS[newCode];
  if (reserved) {
    return { nextMap: map, rejectedReason: `Conflicts with ${reserved}. Choose another key.` };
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

  return { nextMap, swappedFrom };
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
