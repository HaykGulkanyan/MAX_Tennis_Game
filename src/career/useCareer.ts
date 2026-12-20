/**
 * The career as React sees it: the pure rules in career.ts behind a small
 * store that saves after every change. Nothing calls SaveManager directly, so
 * there is no way to change the career and forget to save it.
 */

import { create } from 'zustand';

import {
  applyMatchResult,
  buyItem,
  clearNewPlayers,
  equipRacket,
  newCareer,
  upgradeAttribute,
  wearOutfit,
} from './career';
import type { Career, MatchResult, NewCareerInput, Rewards, ShopResult } from './career';
import { SaveManager } from './save';
import type { LoadResult } from './save';
import type { AttributeKey } from '../game/rules';

export type CareerState = {
  career: Career | null;
  /** How the last load went, so the menu can explain a recovered save. */
  loadStatus: LoadResult['status'] | 'unloaded';
  /** False if the last save was refused (storage full or blocked). */
  saved: boolean;
  /** The rewards of the match just played, for the rewards screen. */
  lastRewards: Rewards | null;
  /** The last match result, kept beside its rewards. */
  lastResult: MatchResult | null;
  /** Roster id of the opponent picked for the next career match. */
  opponentId: string | null;

  load: () => void;
  create: (input: NewCareerInput) => Career;
  remove: () => void;
  upgrade: (key: AttributeKey) => void;
  buy: (itemId: string) => ShopResult;
  equipRacket: (itemId: string) => void;
  wearOutfit: (itemId: string) => void;
  markCollectionSeen: () => void;
  setOpponent: (id: string | null) => void;
  recordMatch: (result: MatchResult) => Rewards | null;
  clearRewards: () => void;
};

const saves = new SaveManager();

export const useCareer = create<CareerState>((set, get) => {
  /** Apply a change and save it. Unchanged careers are not rewritten. */
  const commit = (next: Career) => {
    if (next === get().career) return;
    set({ career: next, saved: saves.save(next) });
  };

  return {
    career: null,
    loadStatus: 'unloaded',
    saved: true,
    lastRewards: null,
    lastResult: null,
    opponentId: null,

    load: () => {
      const result = saves.load();
      set({
        loadStatus: result.status,
        career: result.status === 'ok' || result.status === 'recovered' ? result.career : null,
      });
    },
    create: (input) => {
      const career = newCareer(input);
      set({ career, saved: saves.save(career), loadStatus: 'ok', lastRewards: null, lastResult: null });
      return career;
    },
    remove: () => {
      saves.delete();
      set({ career: null, loadStatus: 'none', lastRewards: null, lastResult: null, opponentId: null });
    },
    upgrade: (key) => {
      const c = get().career;
      if (c) commit(upgradeAttribute(c, key));
    },
    buy: (itemId) => {
      const c = get().career;
      if (!c) return { ok: false, reason: 'unknown' };
      const result = buyItem(c, itemId);
      if (result.ok) commit(result.career);
      return result;
    },
    equipRacket: (itemId) => {
      const c = get().career;
      if (c) commit(equipRacket(c, itemId));
    },
    wearOutfit: (itemId) => {
      const c = get().career;
      if (c) commit(wearOutfit(c, itemId));
    },
    markCollectionSeen: () => {
      const c = get().career;
      if (c) commit(clearNewPlayers(c));
    },
    setOpponent: (opponentId) => set({ opponentId }),
    recordMatch: (result) => {
      const c = get().career;
      if (!c) return null;
      const { career, rewards } = applyMatchResult(c, result);
      commit(career);
      set({ lastRewards: rewards, lastResult: result });
      return rewards;
    },
    clearRewards: () => set({ lastRewards: null, lastResult: null }),
  };
});

/** Load once at start-up, outside React, so the first render already knows. */
if (typeof window !== 'undefined') useCareer.getState().load();
