/**
 * One-shot visual effects, handed from the game's events to the scene. A plain
 * queue rather than store state: hits and bounces come many times a second and
 * must never re-render React.
 */

export type Fx =
  | { kind: 'bounce'; x: number; z: number }
  | { kind: 'hit'; x: number; y: number; z: number; power: number; perfect: boolean };

const queue: Fx[] = [];

export function emitFx(fx: Fx): void {
  // Nobody is drawing (a hidden tab): keep only the newest few.
  if (queue.length > 24) queue.shift();
  queue.push(fx);
}

export function takeFx(): Fx | undefined {
  return queue.shift();
}

export function clearFx(): void {
  queue.length = 0;
}

/** Someone who asked their system for less motion gets no confetti or camera flights. */
export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
