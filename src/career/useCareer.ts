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
import {
  completeSceneMission,
  finishScene,
  recordStoryMatch,
  seeChapterCard,
  startMission,
} from '../story/story';
import type { MissionSummary, StoryStep } from '../story/story';
import type { Effects } from '../story/types';
import { MATCH_ENERGY, afterFreeMatch, deliver, readThread, reply, rest, spendEnergy, train, travel } from '../world/world';
import type { TrainingGain } from '../world/world';
import { enterEvent, recordTourMatch, settleTour, sign, sponsorNews, withdraw } from '../tour/tour';
import type { Contract } from '../tour/sponsors';
import type { Location } from '../story/types';
import type { Venue } from '../game/venues';

export type MatchKind = 'free' | 'showdown' | 'tour' | 'story';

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
  /** Sponsor contracts completed by the match just played. */
  lastDeals: Contract[];
  /** Where you are on the city map; null for the map itself. */
  place: Location | null;
  /** The match being played: a free one, the Sunday Showdown, a tour tournament's, or a story mission's. */
  matchKind: MatchKind;
  /** The story part of the last rewards, if they came from a mission. */
  lastMission: MissionSummary | null;
  /** What the story does after the rewards screen: another round, or the outro. */
  storyStep: StoryStep | null;
  /** The hand-saved careers, by slot. */
  slots: (Career | null)[];

  /** Copy the career into a slot; false if the browser refused. */
  saveSlot: (slot: number) => boolean;
  /** Go back to a slot's career; false if there is nothing readable in it. */
  loadSlot: (slot: number) => boolean;
  deleteSlot: (slot: number) => void;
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
  /** Start or continue a story mission; false if it cannot be played now. */
  beginMission: (id: string) => boolean;
  setMatchKind: (kind: MatchKind) => void;
  /** A scene was watched: save its choices. Not for replays. */
  sceneWatched: (sceneId: string, effects: Effects[]) => void;
  /** A scene-only mission is over: reward it. */
  finishSceneMission: (id: string) => void;
  seeChapter: () => void;
  clearStoryStep: () => void;
  /** Sleep until tomorrow. */
  rest: () => void;
  travel: (city: Venue) => void;
  /** Finish a training drill; quality 0-1. */
  train: (drillId: string, quality: number, coach: boolean) => { gains: TrainingGain[]; tired: boolean };
  readThread: (from: string) => void;
  reply: (messageId: string, choice: number) => void;
  setPlace: (place: Location | null) => void;
  enterEvent: (eventId: string) => void;
  withdraw: () => void;
  sign: (contractId: string) => void;
};

const saves = new SaveManager();

/** What follows from any change: ranking credits, sponsor bonuses, then the news about them. */
const settle = (career: Career) => deliver(settleTour(career));

export const useCareer = create<CareerState>((set, get) => {
  /** Apply a change and save it. Unchanged careers are not rewritten. */
  const commit = (changed: Career) => {
    if (changed === get().career) return;
    // Whatever changed, the phone may have something to say about it.
    const next = settle(changed);
    set({ career: next, saved: saves.save(next) });
  };

  return {
    career: null,
    loadStatus: 'unloaded',
    saved: true,
    lastRewards: null,
    lastResult: null,
    opponentId: null,
    lastDeals: [],
    place: null,
    matchKind: 'free',
    lastMission: null,
    storyStep: null,
    slots: saves.slots(),

    saveSlot: (slot) => {
      const c = get().career;
      const ok = c !== null && saves.saveSlot(slot, c);
      set({ slots: saves.slots() });
      return ok;
    },
    loadSlot: (slot) => {
      const found = saves.slots()[slot - 1];
      if (!found) return false;
      const career = settle(found);
      set({
        career,
        saved: saves.save(career),
        loadStatus: 'ok',
        lastRewards: null,
        lastResult: null,
        opponentId: null,
        lastMission: null,
        lastDeals: [],
        storyStep: null,
        place: null,
      });
      return true;
    },
    deleteSlot: (slot) => {
      saves.deleteSlot(slot);
      set({ slots: saves.slots() });
    },

    load: () => {
      const result = saves.load();
      set({
        loadStatus: result.status,
        // A save from before the phone existed catches up on its messages.
        career: result.status === 'ok' || result.status === 'recovered' ? settle(result.career) : null,
      });
    },
    create: (input) => {
      const career = settle(newCareer(input));
      set({
        career,
        saved: saves.save(career),
        loadStatus: 'ok',
        lastRewards: null,
        lastResult: null,
        lastMission: null,
        lastDeals: [],
        storyStep: null,
        place: null,
      });
      return career;
    },
    remove: () => {
      saves.delete();
      set({
        career: null,
        loadStatus: 'none',
        lastRewards: null,
        lastResult: null,
        opponentId: null,
        lastMission: null,
        lastDeals: [],
        storyStep: null,
        place: null,
      });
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
      /** Save it, and add what sponsors paid for it to the rewards. */
      const finish = (career: Career, rewards: Rewards): Rewards => {
        commit(career);
        const news = sponsorNews(c, get().career ?? career);
        set({ lastDeals: news.contracts });
        return news.unlocks.length ? { ...rewards, unlocks: [...rewards.unlocks, ...news.unlocks] } : rewards;
      };
      const { matchKind } = get();
      const story = matchKind === 'story' ? recordStoryMatch(c, result) : null;
      if (story) {
        const total = finish(spendEnergy(story.career, MATCH_ENERGY), story.rewards);
        set({ lastRewards: total, lastResult: result, lastMission: story.summary, storyStep: story.step });
        return total;
      }
      const tour = matchKind === 'tour' ? recordTourMatch(c, result) : null;
      if (tour) {
        const total = finish(spendEnergy(tour.career, MATCH_ENERGY), tour.rewards);
        set({ lastRewards: total, lastResult: result, lastMission: tour.summary, storyStep: null });
        return total;
      }
      const played = applyMatchResult(c, result);
      const { career, rewards } = afterFreeMatch(played.career, result, played.rewards, matchKind === 'showdown');
      const total = finish(career, rewards);
      set({ lastRewards: total, lastResult: result, lastMission: null, storyStep: null });
      return total;
    },
    clearRewards: () => set({ lastRewards: null, lastResult: null, lastMission: null, lastDeals: [] }),
    beginMission: (id) => {
      const c = get().career;
      if (!c) return false;
      const next = startMission(c, id);
      if (next === c && c.story.active?.missionId !== id) return false;
      commit(next);
      set({ storyStep: null });
      return true;
    },
    setMatchKind: (matchKind) => set({ matchKind }),
    sceneWatched: (sceneId, effects) => {
      const c = get().career;
      if (c) commit(finishScene(c, sceneId, effects));
    },
    finishSceneMission: (id) => {
      const c = get().career;
      if (!c) return;
      const done = completeSceneMission(c, id);
      if (!done) return;
      commit(done.career);
      set({ lastRewards: done.rewards, lastResult: null, lastMission: done.summary, storyStep: { kind: 'outro' } });
    },
    seeChapter: () => {
      const c = get().career;
      if (c) commit(seeChapterCard(c));
    },
    clearStoryStep: () => set({ storyStep: null }),
    rest: () => {
      const c = get().career;
      if (c) commit(rest(c));
    },
    travel: (city) => {
      const c = get().career;
      if (c) commit(travel(c, city));
    },
    train: (drillId, quality, coach) => {
      const c = get().career;
      if (!c) return { gains: [], tired: false };
      const { career, gains, tired } = train(c, drillId, quality, coach);
      commit(career);
      return { gains, tired };
    },
    readThread: (from) => {
      const c = get().career;
      if (c) commit(readThread(c, from));
    },
    reply: (messageId, choice) => {
      const c = get().career;
      if (c) commit(reply(c, messageId, choice));
    },
    setPlace: (place) => set({ place }),
    enterEvent: (eventId) => {
      const c = get().career;
      if (c) commit(enterEvent(c, eventId));
    },
    withdraw: () => {
      const c = get().career;
      if (c) commit(withdraw(c));
    },
    sign: (contractId) => {
      const c = get().career;
      if (c) commit(sign(c, contractId));
    },
  };
});

/** Load once at start-up, outside React, so the first render already knows. */
if (typeof window !== 'undefined') useCareer.getState().load();
