/**
 * The portrait queue and cache behind ui/portraits.tsx: which looks have been
 * drawn, which are waiting, and a hook to ask for one.
 *
 * The newest batch is drawn first, in page order. Everything one render asks
 * for lands in the same batch, so a page draws top to bottom; and whatever the
 * player opens next (an unlock, a card they picked) jumps ahead of what is
 * still waiting from before.
 */

import { useEffect, useSyncExternalStore } from 'react';

import type { Avatar } from '../game/avatar';

export type Framing = 'bust' | 'full';

export type Job = { key: string; color: string; avatar: Avatar; framing: Framing };
type Waiting = Job & { batch: number };

const cache = new Map<string, string>();
/** Waiting jobs in request order. */
let waiting: Waiting[] = [];
/** The current batch: requests in the same tick share it. */
let batch = 0;
let batchOpen = false;
/** The job the studio is drawing now. */
let active: Job | null = null;
const listeners = new Set<() => void>();
/** Bumped whenever the cache or queue changes, for useSyncExternalStore. */
let version = 0;

function notify() {
  version += 1;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function keyOf(color: string, avatar: Avatar, framing: Framing): string {
  return `${framing}|${color}|${JSON.stringify(avatar)}`;
}

function promote() {
  if (active || waiting.length === 0) return;
  // The newest batch, and the earliest request within it.
  const newest = Math.max(...waiting.map((j) => j.batch));
  const next = waiting.find((j) => j.batch === newest)!;
  waiting = waiting.filter((j) => j !== next);
  const { batch: _batch, ...job } = next;
  active = job;
}

function request(color: string, avatar: Avatar, framing: Framing): void {
  const key = keyOf(color, avatar, framing);
  if (cache.has(key) || active?.key === key) return;
  if (!batchOpen) {
    batchOpen = true;
    batch += 1;
    queueMicrotask(() => {
      batchOpen = false;
    });
  }
  waiting = waiting.filter((j) => j.key !== key);
  waiting.push({ key, color, avatar, framing, batch });
  promote();
  notify();
}

/** A portrait of this look as an image URL, or null while it is being drawn. */
export function usePortrait(color: string, avatar: Avatar, framing: Framing = 'bust'): string | null {
  useSyncExternalStore(subscribe, () => version);
  const key = keyOf(color, avatar, framing);
  useEffect(() => {
    request(color, avatar, framing);
  }, [color, avatar, framing]);
  return cache.get(key) ?? null;
}

/** How long the studio canvas stays alive after its last portrait. */
const IDLE_MS = 4000;
let idleUntil = 0;

/** The job to draw now, if any. */
export function activeJob(): Job | null {
  return active;
}

/** Store a finished portrait and move the queue on. */
export function finishJob(url: string): void {
  if (active) cache.set(active.key, url);
  active = null;
  promote();
  idleUntil = Date.now() + IDLE_MS;
  // Let the studio close once it has been idle long enough.
  window.setTimeout(notify, IDLE_MS + 50);
  notify();
}

/** Whether the studio should keep its canvas: work queued, or recently busy. */
export function studioAwake(): boolean {
  return active !== null || Date.now() < idleUntil;
}

export function useStudioVersion(): number {
  return useSyncExternalStore(subscribe, () => version);
}
