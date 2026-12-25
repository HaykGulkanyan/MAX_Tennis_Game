/**
 * Sponsors: five made-up brands and their contracts. A contract pays when you
 * sign and every week, and a bonus when you reach its goal. Running out of
 * time costs nothing: the contract just ends, and can be signed again.
 */

import type { Career } from '../career/career';

export type Goal = { kind: 'wins' | 'aces' | 'perfect' | 'winners' | 'titles'; n: number } | { kind: 'rank'; n: number };

export type Contract = {
  id: string;
  brand: string;
  title: string;
  blurb: string;
  goal: Goal;
  weeks: number;
  signing: number;
  weekly: number;
  bonus: number;
  /** An item only this contract gives. */
  item?: string;
  /** Reputation needed before they call. */
  reputation: number;
  /** Another contract to finish first. */
  after?: string;
};

export const BRANDS: Record<string, { name: string; makes: string; color: string }> = {
  volt: { name: 'Volt', makes: 'Rackets', color: '#d8f224' },
  northline: { name: 'Northline', makes: 'Clothing', color: '#6ea8ff' },
  solaris: { name: 'Solaris', makes: 'Sports drinks', color: '#ff9d3c' },
  kinetic: { name: 'Kinetic', makes: 'Shoes', color: '#ff6b8a' },
  apex: { name: 'Apex Strings', makes: 'Strings', color: '#5fd6b4' },
};

export const CONTRACTS: Contract[] = [
  { id: 'volt-1', brand: 'volt', title: 'Plug in', blurb: 'Show us you can win.', goal: { kind: 'wins', n: 4 }, weeks: 4, signing: 100, weekly: 40, bonus: 250, reputation: 0 },
  { id: 'volt-2', brand: 'volt', title: 'Full charge', blurb: 'Three trophies, and our best frame is yours. Nobody can buy it.', goal: { kind: 'titles', n: 3 }, weeks: 12, signing: 400, weekly: 100, bonus: 1000, item: 'racket-volt-pro', reputation: 20, after: 'volt-1' },
  { id: 'north-1', brand: 'northline', title: 'First layer', blurb: 'Lift a trophy in our colours.', goal: { kind: 'titles', n: 1 }, weeks: 6, signing: 120, weekly: 40, bonus: 300, reputation: 5 },
  { id: 'north-2', brand: 'northline', title: 'North face of the rankings', blurb: 'Climb into the world top 50.', goal: { kind: 'rank', n: 50 }, weeks: 12, signing: 400, weekly: 120, bonus: 900, item: 'outfit-northline-tour', reputation: 20, after: 'north-1' },
  { id: 'solaris-1', brand: 'solaris', title: 'Sunny side', blurb: 'Fast points for thirsty people.', goal: { kind: 'aces', n: 10 }, weeks: 5, signing: 80, weekly: 50, bonus: 300, reputation: 5 },
  { id: 'solaris-2', brand: 'solaris', title: 'Heatwave', blurb: 'Win and keep winning. We bring the ice.', goal: { kind: 'wins', n: 15 }, weeks: 10, signing: 500, weekly: 150, bonus: 1200, item: 'outfit-solaris', reputation: 35, after: 'solaris-1' },
  { id: 'kinetic-1', brand: 'kinetic', title: 'Quick feet', blurb: 'Finish points on the run.', goal: { kind: 'winners', n: 30 }, weeks: 6, signing: 150, weekly: 60, bonus: 450, item: 'outfit-kinetic', reputation: 10 },
  { id: 'apex-1', brand: 'apex', title: 'Clean contact', blurb: 'Perfect timing is all we care about.', goal: { kind: 'perfect', n: 60 }, weeks: 8, signing: 200, weekly: 70, bonus: 600, item: 'racket-apex', reputation: 15 },
];

export const contractById = (id: string) => CONTRACTS.find((c) => c.id === id);
export const MAX_CONTRACTS = 2;

/** The running count a goal is measured on; contracts remember where it stood when signed. */
export function counter(career: Career, goal: Goal): number {
  const r = career.record;
  switch (goal.kind) {
    case 'wins': return r.wins;
    case 'aces': return r.aces;
    case 'perfect': return r.perfectShots;
    case 'winners': return r.winners;
    case 'titles': return r.tournamentsWon;
    case 'rank': return 0;
  }
}

export function describeGoal(goal: Goal): string {
  switch (goal.kind) {
    case 'wins': return `Win ${goal.n} matches`;
    case 'aces': return `Serve ${goal.n} aces`;
    case 'perfect': return `Hit ${goal.n} perfect shots`;
    case 'winners': return `Hit ${goal.n} winners`;
    case 'titles': return goal.n === 1 ? 'Win a tournament' : `Win ${goal.n} tournaments`;
    case 'rank': return `Reach world number ${goal.n} or better`;
  }
}
