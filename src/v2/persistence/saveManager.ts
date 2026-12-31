// Public v2 persistence facade — implemented in full by Wave 2D.

import { createV2Game } from '../engine/index';
import type { V2GameState } from '../types/state';

export function loadV2GameState(): V2GameState {
  return createV2Game();
}

export function saveV2GameState(_state: V2GameState): boolean {
  return true;
}

export function resetV2Save(): void {}

export function exportV2SaveJson(state: V2GameState): string {
  return JSON.stringify(state);
}
