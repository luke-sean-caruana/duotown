import { afterEach, describe, expect, it, vi } from 'vitest';
import { FISH_LIST } from '../../fishing/fish';
import { stubLocalStorage } from '../../test/helpers';
import { isWritten, JOURNAL_KEY, loadJournal, newPages, NOTES, saveJournal } from '../journal';

afterEach(() => vi.unstubAllGlobals());

describe('the journal', () => {
  it('starts with only the common fish written', () => {
    for (const { id, rarity } of FISH_LIST) {
      expect(isWritten([], id), id).toBe(rarity === 'common');
      expect(NOTES[id].where && NOTES[id].habits, id).toBeTruthy();
    }
  });

  it('adds only what is new, in page order', () => {
    expect(newPages(['lionfish'], ['swordfish', 'bass', 'lionfish', 'reed_pike'])).toEqual(['reed_pike', 'swordfish']);
  });

  it('is kept between runs, and ignores a broken save', () => {
    const store = stubLocalStorage();
    expect(loadJournal()).toEqual([]);
    saveJournal(['swordfish', 'reed_pike']);
    expect(loadJournal()).toEqual(['reed_pike', 'swordfish']);
    for (const [broken, left] of [['{oops', []], ['null', []], ['["king_crab","lionfish"]', ['lionfish']]] as const) {
      store.set(JOURNAL_KEY, broken);
      expect(loadJournal(), broken).toEqual(left);
    }
  });
});
